import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type Stripe from 'stripe';
import { getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';
import type { ShopCategoryNavItem, ShopProduct } from '@/app/lib/shop-types';
import { productShippingRates } from '@/app/lib/shipping';

export { formatMoney } from '@/app/lib/shop-pricing';
export type { ShopCategoryNavItem, ShopProduct } from '@/app/lib/shop-types';

/**
 * Catalogue lives in Stripe. Product metadata used by this site:
 *   brand            required — must equal SHOP_BRAND (default "dragonsveil")
 *   handle           optional — URL slug; defaults to a slug of the product name
 *   category         optional — category slug, e.g. "masks" (shown title-cased in the nav)
 *   one_of_a_kind    optional — "true" caps quantity at 1 and archives the product once sold
 *   shipping_rates_<country>  optional — comma-separated shr_ IDs for this item shipped to that
 *                    country, e.g. shipping_rates_us. The older `shipping_rates` key means Canada.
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
  error: 'The shop is not open yet. Please check back soon.',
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
    shippingRatesByCountry: productShippingRates(product.metadata),
  };
}

/** Cache tag for the brand catalogue; the Stripe webhook expires it on product/price changes. */
export const CATALOGUE_CACHE_TAG = 'shop-catalogue';
/** Upper bound on staleness if a webhook is missed. */
const CATALOGUE_TTL_SECONDS = 60;

const LOAD_FAILED: ShopError = {
  ok: false,
  code: 'api_error',
  error: 'The shop could not be loaded right now. Please try again shortly.',
};

/** Reads every sellable product for this brand straight from Stripe. Throws on API errors. */
async function fetchCatalogueFromStripe(brand: string): Promise<ShopProduct[]> {
  const products: ShopProduct[] = [];
  for await (const product of getStripe().products.list({
    active: true,
    limit: 100,
    expand: ['data.default_price'],
  })) {
    const mapped = toShopProduct(product, brand);
    if (mapped) products.push(mapped);
  }
  products.sort((a, b) => a.name.localeCompare(b.name));
  return products;
}

// Errors throw out of the cached function, so failures are never cached.
const fetchCachedCatalogue = unstable_cache(fetchCatalogueFromStripe, ['shop-catalogue-v1'], {
  tags: [CATALOGUE_CACHE_TAG],
  revalidate: CATALOGUE_TTL_SECONDS,
});

async function loadCatalogueWith(
  fetcher: (brand: string) => Promise<ShopProduct[]>
): Promise<ShopProductsResult> {
  if (!isStripeConfigured()) return MISSING_CONFIG;
  try {
    const products = await fetcher(getShopBrand());
    return { ok: true, products, count: products.length };
  } catch (err) {
    console.error('shop catalogue load failed', err);
    return LOAD_FAILED;
  }
}

/** Sellable products for this brand, from the short-lived data cache. Use for browsing pages. */
export const loadCatalogue = cache(() => loadCatalogueWith(fetchCachedCatalogue));

/** Sellable products read fresh from Stripe, bypassing the cache. Use when charging money. */
export function loadFreshCatalogue(): Promise<ShopProductsResult> {
  return loadCatalogueWith(fetchCatalogueFromStripe);
}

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
