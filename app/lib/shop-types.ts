/** Client-safe shop types (no Stripe SDK imports). */

/** One purchasable price of a product, e.g. a size. */
export type ShopPriceOption = {
  priceId: string;
  /** From the price's description (nickname) or `size` metadata; null when the product has one price. */
  label: string | null;
  unitAmount: number;
  currency: string;
};

export type ShopProduct = {
  id: string;
  handle: string;
  name: string;
  description: string | null;
  images: string[];
  category: string | null;
  /** The default option (the product's default price when it is sellable, else the cheapest). */
  priceId: string;
  unitAmount: number;
  currency: string;
  /** Every sellable price in the default price's currency, cheapest first. One entry for most products. */
  prices: ShopPriceOption[];
  /** One-off pieces: quantity is capped at 1 and the product is archived after it sells. */
  oneOfAKind: boolean;
  /** Stripe shipping rate IDs specific to this product, by destination country (e.g. oversized canvases). */
  shippingRatesByCountry: Record<string, string[]>;
};

export type ShopCategoryNavItem = {
  id: string;
  name: string;
  handle: string;
};

export type CartLine = {
  priceId: string;
  productId: string;
  handle: string;
  name: string;
  /** The chosen option's label, e.g. a size. Missing in carts saved before sizes existed. */
  optionLabel?: string | null;
  image: string | null;
  unitAmount: number;
  currency: string;
  quantity: number;
  maxQuantity: number;
};

export const MAX_LINE_QUANTITY = 10;
export const MAX_CART_LINES = 20;
