/** Fixed locale so server and client render identical currency strings (avoids hydration mismatch). */
const SHOP_PRICE_LOCALE = 'en-CA';

/** Currencies Stripe treats as zero-decimal (amounts are already in major units). */
const ZERO_DECIMAL = new Set([
  'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga', 'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf',
]);

/** Format a Stripe amount (smallest currency unit, e.g. cents) for display. */
export function formatMoney(
  minorAmount: number | null | undefined,
  currencyCode: string | null | undefined
): string | null {
  if (minorAmount == null || !currencyCode) return null;
  const currency = currencyCode.toLowerCase();
  const major = ZERO_DECIMAL.has(currency) ? minorAmount : minorAmount / 100;
  return new Intl.NumberFormat(SHOP_PRICE_LOCALE, {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(major);
}

/** "$90.00" for one price, "From $90.00" when the product's options cost different amounts. */
export function formatProductPrice(product: {
  unitAmount: number;
  currency: string;
  prices?: Array<{ unitAmount: number }>;
}): string | null {
  const amounts = product.prices?.length ? product.prices.map((p) => p.unitAmount) : [product.unitAmount];
  const lowest = Math.min(...amounts);
  const formatted = formatMoney(lowest, product.currency);
  if (!formatted) return null;
  return amounts.some((a) => a !== lowest) ? `From ${formatted}` : formatted;
}
