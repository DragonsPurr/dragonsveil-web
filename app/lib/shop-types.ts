/** Client-safe shop types (no Stripe SDK imports). */

export type ShopProduct = {
  id: string;
  handle: string;
  name: string;
  description: string | null;
  images: string[];
  category: string | null;
  priceId: string;
  unitAmount: number;
  currency: string;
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
  image: string | null;
  unitAmount: number;
  currency: string;
  quantity: number;
  maxQuantity: number;
};

export const MAX_LINE_QUANTITY = 10;
export const MAX_CART_LINES = 20;
