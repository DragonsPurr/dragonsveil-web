import type { ShopProduct } from '@/app/lib/shop-types';

/**
 * Shipping rates per destination country.
 *
 * Site-wide rates come from `STRIPE_SHIPPING_RATES_<COUNTRY>` (e.g. STRIPE_SHIPPING_RATES_US).
 * Canada also falls back to the older `STRIPE_DEFAULT_SHIPPING_RATES`.
 * A product can override them with metadata `shipping_rates_<country>` (e.g. shipping_rates_us);
 * its older `shipping_rates` key means Canada. The first cart item with its own rates for the
 * destination wins; otherwise the site-wide rates for that country are used.
 */

/** Stripe Checkout allows at most 5 shipping options. */
export const MAX_SHIPPING_OPTIONS = 5;

type Env = Record<string, string | undefined>;

export function parseIdList(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Two-letter ISO country codes from a comma-separated list, uppercased and de-duplicated. */
export function parseCountryList(value: string | null | undefined): string[] {
  const countries = parseIdList(value)
    .map((c) => c.toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  return [...new Set(countries)];
}

/** Countries checkout ships to (SHOP_SHIP_TO_COUNTRIES, default CA). */
export function shipToCountries(env: Env): string[] {
  const countries = parseCountryList(env.SHOP_SHIP_TO_COUNTRIES);
  return countries.length > 0 ? countries : ['CA'];
}

/** Per-country shipping rate overrides from Stripe product metadata. */
export function productShippingRates(metadata: Record<string, string> | null | undefined): Record<string, string[]> {
  const rates: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(metadata ?? {})) {
    const match = /^shipping_rates_([a-z]{2})$/i.exec(key);
    if (!match) continue;
    const ids = parseIdList(value);
    if (ids.length > 0) rates[match[1].toUpperCase()] = ids;
  }
  if (!rates.CA) {
    const legacy = parseIdList(metadata?.shipping_rates);
    if (legacy.length > 0) rates.CA = legacy;
  }
  return rates;
}

/** Site-wide rates for one country. */
export function siteShippingRates(country: string, env: Env): string[] {
  const rates = parseIdList(env[`STRIPE_SHIPPING_RATES_${country}`]);
  if (rates.length === 0 && country === 'CA') return parseIdList(env.STRIPE_DEFAULT_SHIPPING_RATES);
  return rates;
}

/** The rates offered for a cart shipped to `country`. Empty means checkout can't ship there. */
export function resolveShippingRates(
  country: string,
  cartProducts: Pick<ShopProduct, 'shippingRatesByCountry'>[],
  env: Env
): string[] {
  const own = cartProducts.find((p) => (p.shippingRatesByCountry[country]?.length ?? 0) > 0);
  const rates = own ? own.shippingRatesByCountry[country] : siteShippingRates(country, env);
  return rates.slice(0, MAX_SHIPPING_OPTIONS);
}
