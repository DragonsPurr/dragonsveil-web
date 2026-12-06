import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type Stripe from 'stripe';
import { getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';
import { formatMoney } from '@/app/lib/shop-pricing';
import type { ShopCategoryNavItem, ShopPriceOption, ShopProduct } from '@/app/lib/shop-types';
import { productShippingRates } from '@/app/lib/shipping';

export { formatMoney } from '@/app/lib/shop-pricing';
export type { ShopCategoryNavItem, ShopPriceOption, ShopProduct } from '@/app/lib/shop-types';

/**
 * Catalogue lives in Stripe. Product metadata used by this site:
 *   brand            required — must equal SHOP_BRAND (default "dragonsveil")
 *   handle           optional — URL slug; defaults to a slug of the product name
 *   category         optional — category slug, e.g. "masks" (shown title-cased in the nav)
 *   one_of_a_kind    optional — "true" caps quantity at 1 and archives the product once sold
 * Every active one-time price of a product is offered (e.g. one price per size). The dropdown
 * label comes from the price's description (`nickname`, "Price description" in the Dashboard),
 * else the price's `size` metadata, else the amount. Prices in another currency than the
 * default price are ignored.
 *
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

function isSellablePrice(price: Stripe.Price | null | undefined): price is Stripe.Price & { unit_amount: number } {
  return Boolean(price && price.active && price.type === 'one_time' && price.unit_amount != null);
}

function priceLabel(price: Stripe.Price): string | null {
  return price.nickname?.trim() || price.metadata?.size?.trim() || null;
}

/**
 * Maps a Stripe product to the shop's shape, or null when it is not for sale on this brand.
 * `prices` are the product's active prices; without them only the expanded default price is used.
 */
export function toShopProduct(
  product: Stripe.Product,
  brand: string,
  prices?: Stripe.Price[]
): ShopProduct | null {
  if (!product.active) return null;
  if ((product.metadata?.brand ?? '') !== brand) return null;

  const defaultPrice = product.default_price;
  const defaultId = typeof defaultPrice === 'string' ? defaultPrice : defaultPrice?.id;
  const expandedDefault = defaultPrice && typeof defaultPrice !== 'string' ? defaultPrice : null;

  const candidates = [...(prices ?? []), ...(expandedDefault ? [expandedDefault] : [])];
  const byId = new Map<string, Stripe.Price & { unit_amount: number }>();
  for (const price of candidates) {
    if (isSellablePrice(price) && !byId.has(price.id)) byId.set(price.id, price);
  }
  const sellable = [...byId.values()];
  if (sellable.length === 0) return null;

  const preferred = (defaultId ? byId.get(defaultId) : undefined) ?? sellable.reduce((a, b) => (b.unit_amount < a.unit_amount ? b : a));
  const currency = preferred.currency;
  const inCurrency = sellable
    .filter((p) => p.currency === currency)
    .sort((a, b) => a.unit_amount - b.unit_amount || (priceLabel(a) ?? '').localeCompare(priceLabel(b) ?? ''));

  const options: ShopPriceOption[] = inCurrency.map((price) => ({
    priceId: price.id,
    label: inCurrency.length > 1 ? (priceLabel(price) ?? formatMoney(price.unit_amount, currency)) : priceLabel(price),
    unitAmount: price.unit_amount,
    currency,
  }));

  const handle = product.metadata?.handle?.trim() || slugify(product.name) || product.id;

  return {
    id: product.id,
    handle,
    name: product.name,
    description: product.description ?? null,
    images: product.images ?? [],
    category: product.metadata?.category?.trim() || null,
    priceId: preferred.id,
    unitAmount: preferred.unit_amount,
    currency,
    prices: options,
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
  const stripe = getStripe();
  const brandProducts: Stripe.Product[] = [];
  for await (const product of stripe.products.list({ active: true, limit: 100 })) {
    if (product.metadata?.brand === brand) brandProducts.push(product);
  }
  if (brandProducts.length === 0) return [];

  // The account is shared, so this lists other brands' prices too; only ours are kept.
  const wanted = new Set(brandProducts.map((p) => p.id));
  const pricesByProduct = new Map<string, Stripe.Price[]>();
  for await (const price of stripe.prices.list({ active: true, type: 'one_time', limit: 100 })) {
    const productId = typeof price.product === 'string' ? price.product : price.product.id;
    if (!wanted.has(productId)) continue;
    pricesByProduct.set(productId, [...(pricesByProduct.get(productId) ?? []), price]);
  }

  const products: ShopProduct[] = [];
  for (const product of brandProducts) {
    const mapped = toShopProduct(product, brand, pricesByProduct.get(product.id) ?? []);
    if (mapped) products.push(mapped);
  }
  products.sort((a, b) => a.name.localeCompare(b.name));
  return products;
}

// Errors throw out of the cached function, so failures are never cached.
const fetchCachedCatalogue = unstable_cache(fetchCatalogueFromStripe, ['shop-catalogue-v2'], {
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
