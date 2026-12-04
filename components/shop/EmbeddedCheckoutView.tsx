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

type State =
  | { status: 'loading' }
  | { status: 'ready'; clientSecret: string }
  | { status: 'error'; error: string };

export function EmbeddedCheckoutView({ publishableKey }: { publishableKey: string }) {
  const { lines, ready } = useCart();
  const [state, setState] = useState<State>({ status: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (!ready || lines.length === 0 || started.current || !publishableKey) return;
    started.current = true;

    const items = lines.map((l) => ({ priceId: l.priceId, quantity: l.quantity }));
    fetch('/api/shop/checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
        if (!res.ok || !data.clientSecret) {
          setState({ status: 'error', error: data.error ?? 'Could not start checkout.' });
          return;
        }
        setState({ status: 'ready', clientSecret: data.clientSecret });
      })
      .catch(() => setState({ status: 'error', error: 'Could not reach the checkout service.' }));
  }, [ready, lines, publishableKey]);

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

  if (state.status === 'error') {
    return (
      <div className="space-y-4">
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
    return <p className="dp-body-text text-gray-400">Preparing secure checkout…</p>;
  }

  return (
    <div id="checkout" className="rounded-lg overflow-hidden bg-white">
      <EmbeddedCheckoutProvider
        stripe={getStripePromise(publishableKey)}
        options={{ clientSecret: state.clientSecret }}
      >
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
