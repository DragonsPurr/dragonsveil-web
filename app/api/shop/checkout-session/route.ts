import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { parseCheckoutItems, parseIdList, planCheckout } from '@/app/lib/checkout';
import { loadCatalogue } from '@/app/lib/shop';
import { formatStripeError, getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';

export const dynamic = 'force-dynamic';

function shipToCountries(): Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] {
  const list = parseIdList(process.env.SHOP_SHIP_TO_COUNTRIES ?? 'CA').map((c) => c.toUpperCase());
  return (list.length > 0 ? list : ['CA']) as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[];
}

export async function POST(request: NextRequest) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: 'Checkout is not configured.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const items = parseCheckoutItems(body);
  if (!items) {
    return NextResponse.json({ error: 'Your cart is empty or invalid.' }, { status: 400 });
  }

  const catalogue = await loadCatalogue();
  if (!catalogue.ok) {
    return NextResponse.json({ error: catalogue.error }, { status: 502 });
  }

  const plan = planCheckout(
    items,
    catalogue.products,
    parseIdList(process.env.STRIPE_DEFAULT_SHIPPING_RATES)
  );
  if (!plan.ok) {
    return NextResponse.json({ error: plan.error }, { status: 409 });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || request.nextUrl.origin;

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      ui_mode: 'embedded_page',
      line_items: plan.lineItems,
      automatic_tax: { enabled: true },
      shipping_address_collection: { allowed_countries: shipToCountries() },
      ...(plan.shippingRateIds.length > 0
        ? { shipping_options: plan.shippingRateIds.map((shipping_rate) => ({ shipping_rate })) }
        : {}),
      billing_address_collection: 'auto',
      phone_number_collection: { enabled: false },
      metadata: { brand: getShopBrand() },
      payment_intent_data: { metadata: { brand: getShopBrand() } },
      return_url: `${origin}/shop/checkout/complete?session_id={CHECKOUT_SESSION_ID}`,
    });

    if (!session.client_secret) {
      return NextResponse.json({ error: 'Could not start checkout.' }, { status: 502 });
    }
    return NextResponse.json({ clientSecret: session.client_secret });
  } catch (err) {
    console.error('checkout-session create failed', err);
    return NextResponse.json(
      { error: formatStripeError(err, 'Could not start checkout.') },
      { status: 502 }
    );
  }
}
