import type Stripe from 'stripe';
import { MAX_CART_LINES, MAX_LINE_QUANTITY, type ShopProduct } from '@/app/lib/shop-types';

export type CheckoutRequestItem = { priceId: string; quantity: number };

/** Stripe Checkout allows at most 5 shipping options. */
const MAX_SHIPPING_OPTIONS = 5;

export function parseIdList(value: string | null | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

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

export type CheckoutPlan =
  | {
      ok: true;
      lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
      shippingRateIds: string[];
      currency: string;
    }
  | { ok: false; error: string };

/**
 * Validate cart items against the live catalogue (never trust client prices) and pick shipping rates.
 * Shipping: the first cart item with its own `shipping_rates` metadata wins (oversized pieces like
 * canvases need their own rates); otherwise the site-wide default rates are used.
 */
export function planCheckout(
  items: CheckoutRequestItem[],
  catalogue: ShopProduct[],
  defaultShippingRateIds: string[]
): CheckoutPlan {
  const byPrice = new Map(catalogue.map((p) => [p.priceId, p]));
  const merged = new Map<string, number>();

  for (const item of items) {
    if (!byPrice.has(item.priceId)) {
      return { ok: false, error: 'An item in your cart is no longer available.' };
    }
    merged.set(item.priceId, (merged.get(item.priceId) ?? 0) + item.quantity);
  }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  const currencies = new Set<string>();
  let shippingRateIds: string[] | null = null;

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

    if (!shippingRateIds && product.shippingRateIds.length > 0) {
      shippingRateIds = product.shippingRateIds;
    }
  }

  if (currencies.size !== 1) {
    return { ok: false, error: 'Items in your cart use different currencies.' };
  }

  return {
    ok: true,
    lineItems,
    shippingRateIds: (shippingRateIds ?? defaultShippingRateIds).slice(0, MAX_SHIPPING_OPTIONS),
    currency: [...currencies][0],
  };
}
