import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { parseCheckoutItems, parseShipToCountry, planCheckout } from '@/app/lib/checkout';
import { resolveShippingRates, shipToCountries } from '@/app/lib/shipping';
import { loadFreshCatalogue } from '@/app/lib/shop';
import { getShopBrand, getStripe, isStripeConfigured } from '@/app/lib/stripe';

export const dynamic = 'force-dynamic';

type AllowedCountry = Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry;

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

  const country = parseShipToCountry(body, shipToCountries(process.env));
  if (!country) {
    return NextResponse.json({ error: 'Please choose a country we ship to.' }, { status: 400 });
  }

  const catalogue = await loadFreshCatalogue();
  if (!catalogue.ok) {
    return NextResponse.json({ error: catalogue.error }, { status: 502 });
  }

  const plan = planCheckout(items, catalogue.products);
  if (!plan.ok) {
    return NextResponse.json({ error: plan.error }, { status: 409 });
  }

  // Never fall back to free shipping: a country without rates is a configuration error.
  const shippingRateIds = resolveShippingRates(country, plan.products, process.env);
  if (shippingRateIds.length === 0) {
    console.error(`checkout-session: no shipping rates configured for ${country}`);
    return NextResponse.json(
      { error: 'Checkout is temporarily unavailable. Please try again later.' },
      { status: 503 }
    );
  }

  const brand = getShopBrand();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || request.nextUrl.origin;

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      ui_mode: 'embedded_page',
      line_items: plan.lineItems,
      automatic_tax: { enabled: true },
      // Only addresses in the chosen country are accepted, so only its rates can apply.
      shipping_address_collection: { allowed_countries: [country as AllowedCountry] },
      shipping_options: shippingRateIds.map((shipping_rate) => ({ shipping_rate })),
      // Always collect a full billing address. With 'auto', Stripe asks only for what the card
      // needs (often just a ZIP code for US cards), so US orders had no billing address.
      billing_address_collection: 'required',
      phone_number_collection: { enabled: false },
      metadata: { brand, ship_to_country: country },
      payment_intent_data: { description: plan.description, metadata: { brand } },
      return_url: `${origin}/shop/checkout/complete?session_id={CHECKOUT_SESSION_ID}`,
    });

    if (!session.client_secret) {
      return NextResponse.json({ error: 'Could not start checkout.' }, { status: 502 });
    }
    return NextResponse.json({ clientSecret: session.client_secret });
  } catch (err) {
    console.error('checkout-session create failed', err);
    return NextResponse.json(
      { error: 'Could not start checkout. Please try again.' },
      { status: 502 }
    );
  }
}
