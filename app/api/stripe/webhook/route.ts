import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';

export const dynamic = 'force-dynamic';

/**
 * Stripe webhook. Subscribe this endpoint to:
 *   checkout.session.completed
 *   checkout.session.async_payment_succeeded
 * When a paid session contains a one-of-a-kind product, that product is archived so it
 * drops off the shop. Order emails/receipts are handled by Stripe (enable customer emails
 * for successful payments in Dashboard → Settings → Customer emails).
 */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!isStripeConfigured() || !secret) {
    return NextResponse.json({ error: 'Webhook not configured.' }, { status: 503 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature.' }, { status: 400 });
  }

  const stripe = getStripe();
  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object;
    if (session.payment_status === 'paid' && session.metadata?.brand === getShopBrand()) {
      await archiveSoldOneOfAKindProducts(stripe, session.id);
    }
  }

  return NextResponse.json({ received: true });
}

async function archiveSoldOneOfAKindProducts(stripe: Stripe, sessionId: string) {
  const lineItems = await stripe.checkout.sessions.listLineItems(sessionId, {
    limit: 100,
    expand: ['data.price.product'],
  });

  for (const item of lineItems.data) {
    const product = item.price?.product;
    if (!product || typeof product === 'string' || 'deleted' in product) continue;
    if (product.metadata?.one_of_a_kind === 'true' && product.active) {
      await stripe.products.update(product.id, { active: false });
    }
  }
}
