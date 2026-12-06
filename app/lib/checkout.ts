import type Stripe from 'stripe';
import { MAX_CART_LINES, MAX_LINE_QUANTITY, type ShopProduct } from '@/app/lib/shop-types';

export type CheckoutRequestItem = { priceId: string; quantity: number };

export { parseIdList } from '@/app/lib/shipping';

export function parseCheckoutItems(body: unknown): CheckoutRequestItem[] | null {
  if (!body || typeof body !== 'object') return null;
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_CART_LINES) return null;

  const parsed: CheckoutRequestItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const { priceId, quantity } = item as { priceId?: unknown; quantity?: unknown };
    if (typeof priceId !== 'string' || !priceId.startsWith('price_')) return null;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) return null;
    parsed.push({ priceId, quantity });
  }
  return parsed;
}

/**
 * The destination country the customer chose. When the shop ships to a single country the
 * field may be left out. Returns null for a missing or unsupported country.
 */
export function parseShipToCountry(body: unknown, allowed: string[]): string | null {
  const value = body && typeof body === 'object' ? (body as { country?: unknown }).country : undefined;
  if (value === undefined) return allowed.length === 1 ? allowed[0] : null;
  if (typeof value !== 'string') return null;
  const country = value.toUpperCase();
  return allowed.includes(country) ? country : null;
}

export type CheckoutPlan =
  | {
      ok: true;
      lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
      /** The products in the cart, in cart order (shipping rates are chosen from these). */
      products: ShopProduct[];
      currency: string;
    }
  | { ok: false; error: string };

/** Validate cart items against the live catalogue (never trust client prices). */
export function planCheckout(items: CheckoutRequestItem[], catalogue: ShopProduct[]): CheckoutPlan {
  const byPrice = new Map(catalogue.map((p) => [p.priceId, p]));
  const merged = new Map<string, number>();

  for (const item of items) {
    if (!byPrice.has(item.priceId)) {
      return { ok: false, error: 'An item in your cart is no longer available.' };
    }
    merged.set(item.priceId, (merged.get(item.priceId) ?? 0) + item.quantity);
  }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  const products: ShopProduct[] = [];
  const currencies = new Set<string>();

  for (const [priceId, quantity] of merged) {
    const product = byPrice.get(priceId)!;
    const max = product.oneOfAKind ? 1 : MAX_LINE_QUANTITY;
    if (quantity > max) {
      return {
        ok: false,
        error: product.oneOfAKind
          ? `${product.name} is one of a kind — only one is available.`
          : `You can order up to ${MAX_LINE_QUANTITY} of ${product.name}.`,
      };
    }
    currencies.add(product.currency);
    lineItems.push({ price: priceId, quantity });
    products.push(product);
  }

  if (currencies.size !== 1) {
    return { ok: false, error: 'Items in your cart use different currencies.' };
  }

  return {
    ok: true,
    lineItems,
    products,
    currency: [...currencies][0],
  };
}
