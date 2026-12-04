import 'server-only';
import Stripe from 'stripe';

let client: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

/** Server-side Stripe client. Throws if STRIPE_SECRET_KEY is missing. */
export function getStripe(): Stripe {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not set.');
  }
  client = new Stripe(key, { appInfo: { name: 'dragonsveil-web' } });
  return client;
}

/** The Stripe account is shared across Dragon's Purr brands; only products tagged for this site are sold here. */
export function getShopBrand(): string {
  return process.env.SHOP_BRAND?.trim() || 'dragonsveil';
}

export function formatStripeError(err: unknown, fallback: string): string {
  if (err instanceof Stripe.errors.StripeError) {
    return err.message || fallback;
  }
  return fallback;
}
