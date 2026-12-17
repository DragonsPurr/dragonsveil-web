/**
 * Art types a portfolio item can be filed under. Shared by the Sanity schema, `/api/portfolio` and
 * the gallery filters, so adding one here adds it everywhere. `value` is what Sanity stores: don't
 * change it once items use it, only the `title`.
 */
export const PORTFOLIO_MEDIUMS = [
  { value: 'canvas-wall-art', title: 'Canvas/Wall Art' },
  { value: 'masquerade-masks', title: 'Masquerade Masks' },
  { value: 'jewelry', title: 'Jewelry' },
  { value: 'miscellaneous', title: 'Miscellaneous' },
] as const;

export type PortfolioMedium = (typeof PORTFOLIO_MEDIUMS)[number]['value'];

export function isPortfolioMedium(value: string): value is PortfolioMedium {
  return PORTFOLIO_MEDIUMS.some((medium) => medium.value === value);
}
