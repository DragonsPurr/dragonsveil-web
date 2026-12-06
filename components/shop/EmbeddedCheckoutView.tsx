'use client';

import { useCart } from '@/components/shop/CartProvider';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

let stripePromise: Promise<Stripe | null> | null = null;
function getStripePromise(publishableKey: string) {
  stripePromise ??= loadStripe(publishableKey);
  return stripePromise;
}

export type ShipToCountry = { code: string; name: string };

type State =
  | { status: 'choosing' }
  | { status: 'loading' }
  | { status: 'ready'; clientSecret: string }
  | { status: 'error'; error: string };

type EmbeddedCheckoutViewProps = {
  publishableKey: string;
  /** Countries the shop ships to. With more than one, the customer picks before paying. */
  countries: ShipToCountry[];
};

export function EmbeddedCheckoutView({ publishableKey, countries }: EmbeddedCheckoutViewProps) {
  const { lines, ready } = useCart();
  const singleCountry = countries.length === 1 ? countries[0].code : null;
  const [country, setCountry] = useState<string | null>(singleCountry);
  const [state, setState] = useState<State>(singleCountry ? { status: 'loading' } : { status: 'choosing' });
  // Each country gets its own Checkout Session (its shipping rates and allowed addresses differ).
  const startedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || lines.length === 0 || !country || !publishableKey) return;
    if (startedFor.current === country) return;
    startedFor.current = country;
    setState({ status: 'loading' });

    const items = lines.map((l) => ({ priceId: l.priceId, quantity: l.quantity }));
    fetch('/api/shop/checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, country }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
        if (startedFor.current !== country) return; // The customer switched country meanwhile.
        if (!res.ok || !data.clientSecret) {
          setState({ status: 'error', error: data.error ?? 'Could not start checkout.' });
          return;
        }
        setState({ status: 'ready', clientSecret: data.clientSecret });
      })
      .catch(() => {
        if (startedFor.current === country) {
          setState({ status: 'error', error: 'Could not reach the checkout service.' });
        }
      });
  }, [ready, lines, publishableKey, country]);

  const changeCountry = () => {
    startedFor.current = null;
    setCountry(null);
    setState({ status: 'choosing' });
  };

  if (!publishableKey) {
    return (
      <p className="dp-body-text" role="alert">
        Checkout is not configured yet.
      </p>
    );
  }

  if (ready && lines.length === 0 && state.status !== 'ready') {
    return (
      <div className="space-y-4">
        <p className="dp-body-text">Your cart is empty.</p>
        <Link href="/shop" className="dp-link font-cinzel text-lg">
          Continue shopping
        </Link>
      </div>
    );
  }

  if (state.status === 'choosing' || !country) {
    return (
      <fieldset className="space-y-4">
        <legend className="font-cinzel text-xl text-white mb-2">Where are we shipping to?</legend>
        <p className="dp-body-text text-gray-300">
          Shipping rates depend on the destination, so choose a country before paying.
        </p>
        <div className="flex flex-wrap gap-3">
          {countries.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => setCountry(c.code)}
              className="rounded-md border border-red-700 bg-red-900/40 px-5 py-2 font-cinzel text-lg text-white hover:bg-red-800/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {c.name}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  const countryName = countries.find((c) => c.code === country)?.name ?? country;
  const countryBar =
    countries.length > 1 ? (
      <p className="dp-body-text mb-4">
        Shipping to <strong className="text-white">{countryName}</strong>.{' '}
        <button type="button" onClick={changeCountry} className="dp-link font-cinzel">
          Change country
        </button>
      </p>
    ) : null;

  if (state.status === 'error') {
    return (
      <div className="space-y-4">
        {countryBar}
        <div
          className="rounded-lg border border-red-700 bg-red-900/40 px-4 py-3 font-cormorant_garamond text-lg text-red-100"
          role="alert"
        >
          {state.error}
        </div>
        <Link href="/shop/cart" className="dp-link font-cinzel text-lg">
          Review your cart
        </Link>
      </div>
    );
  }

  if (state.status === 'loading') {
    return (
      <div>
        {countryBar}
        <p className="dp-body-text text-gray-400">Preparing secure checkout…</p>
      </div>
    );
  }

  return (
    <div>
      {countryBar}
      <div id="checkout" className="rounded-lg overflow-hidden bg-white">
        {/* key: a new session needs a fresh Embedded Checkout instance. */}
        <EmbeddedCheckoutProvider
          key={state.clientSecret}
          stripe={getStripePromise(publishableKey)}
          options={{ clientSecret: state.clientSecret }}
        >
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    </div>
  );
}
