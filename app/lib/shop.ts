import 'server-only';
import { cache } from 'react';
import type Stripe from 'stripe';
import { formatStripeError, getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';
import type { ShopCategoryNavItem, ShopProduct } from '@/app/lib/shop-types';
import { parseIdList } from '@/app/lib/checkout';

export { formatMoney } from '@/app/lib/shop-pricing';
export type { ShopCategoryNavItem, ShopProduct } from '@/app/lib/shop-types';

/**
 * Catalogue lives in Stripe. Product metadata used by this site:
 *   brand            required — must equal SHOP_BRAND (default "dragonsveil")
 *   handle           optional — URL slug; defaults to a slug of the product name
 *   category         optional — category slug, e.g. "masks" (shown title-cased in the nav)
 *   one_of_a_kind    optional — "true" caps quantity at 1 and archives the product once sold
 *   shipping_rates   optional — comma-separated shr_ IDs offered when this item is in the cart
 */

type ShopError = { ok: false; error: string; code: 'missing_config' | 'api_error' };

export type ShopProductsResult = { ok: true; products: ShopProduct[]; count: number } | ShopError;

export type ShopProductResult =
  | { ok: true; product: ShopProduct }
  | { ok: false; error: string; code: 'missing_config' | 'not_found' | 'api_error' };

export type ShopCategoryResult =
  | { ok: true; category: ShopCategoryNavItem }
  | { ok: false; error: string; code: 'missing_config' | 'not_found' | 'api_error' };

const MISSING_CONFIG: ShopError = {
  ok: false,
  code: 'missing_config',
  error: 'The shop is not configured yet. Add STRIPE_SECRET_KEY to the environment.',
};

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function titleCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function toShopProduct(product: Stripe.Product, brand: string): ShopProduct | null {
  if (!product.active) return null;
  if ((product.metadata?.brand ?? '') !== brand) return null;

  const price = product.default_price;
  if (!price || typeof price === 'string') return null;
  if (!price.active || price.type !== 'one_time' || price.unit_amount == null) return null;

  const handle = product.metadata?.handle?.trim() || slugify(product.name) || product.id;

  return {
    id: product.id,
    handle,
    name: product.name,
    description: product.description ?? null,
    images: product.images ?? [],
    category: product.metadata?.category?.trim() || null,
    priceId: price.id,
    unitAmount: price.unit_amount,
    currency: price.currency,
    oneOfAKind: product.metadata?.one_of_a_kind === 'true',
    shippingRateIds: parseIdList(product.metadata?.shipping_rates),
  };
}

/** All sellable products for this brand. Cached per request. */
export const loadCatalogue = cache(async (): Promise<ShopProductsResult> => {
  if (!isStripeConfigured()) return MISSING_CONFIG;

  try {
    const stripe = getStripe();
    const brand = getShopBrand();
    const products: ShopProduct[] = [];

    for await (const product of stripe.products.list({
      active: true,
      limit: 100,
      expand: ['data.default_price'],
    })) {
      const mapped = toShopProduct(product, brand);
      if (mapped) products.push(mapped);
    }

    products.sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, products, count: products.length };
  } catch (err) {
    return {
      ok: false,
      code: 'api_error',
      error: formatStripeError(err, 'Failed to load products.'),
    };
  }
});

export async function listShopProducts(categoryHandle?: string): Promise<ShopProductsResult> {
  const result = await loadCatalogue();
  if (!result.ok || !categoryHandle) return result;
  const products = result.products.filter((p) => p.category === categoryHandle);
  return { ok: true, products, count: products.length };
}

export async function retrieveShopProduct(handle: string): Promise<ShopProductResult> {
  const result = await loadCatalogue();
  if (!result.ok) return result;
  const product = result.products.find((p) => p.handle === handle);
  if (!product) return { ok: false, code: 'not_found', error: 'Product not found.' };
  return { ok: true, product };
}

export async function listShopCategories(): Promise<ShopCategoryNavItem[]> {
  const result = await loadCatalogue();
  if (!result.ok) return [];

  const categories = new Map<string, ShopCategoryNavItem>();
  for (const product of result.products) {
    if (!product.category || categories.has(product.category)) continue;
    categories.set(product.category, {
      id: product.category,
      handle: product.category,
      name: titleCase(product.category),
    });
  }
  return [...categories.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function retrieveShopCategoryByHandle(handle: string): Promise<ShopCategoryResult> {
  const result = await loadCatalogue();
  if (!result.ok) return result;
  const categories = await listShopCategories();
  const category = categories.find((c) => c.handle === handle);
  if (!category) return { ok: false, code: 'not_found', error: 'Category not found.' };
  return { ok: true, category };
}
