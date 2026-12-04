import { formatMoney } from '@/app/lib/shop-pricing';
import { getStripe, isStripeConfigured } from '@/app/lib/stripe';
import { ClearCartOnMount } from '@/components/shop/ClearCartOnMount';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Order complete',
  robots: { index: false },
};

type CompletePageProps = {
  searchParams: Promise<{ session_id?: string }>;
};

export default async function CheckoutCompletePage({ searchParams }: CompletePageProps) {
  const { session_id: sessionId } = await searchParams;
  if (!sessionId || !sessionId.startsWith('cs_') || !isStripeConfigured()) {
    redirect('/shop');
  }

  let session;
  try {
    session = await getStripe().checkout.sessions.retrieve(sessionId);
  } catch {
    redirect('/shop');
  }

  if (session.status === 'open') {
    redirect('/shop/checkout');
  }

  const paid = session.status === 'complete';
  const email = session.customer_details?.email;
  const total = formatMoney(session.amount_total, session.currency);

  return (
    <div className="container mx-auto w-full max-w-3xl">
      {paid ? <ClearCartOnMount /> : null}
      <h1 className="dp-page-header">{paid ? 'Thank you!' : 'Checkout expired'}</h1>
      {paid ? (
        <div className="space-y-4 dp-body-text">
          <p>
            Your order is confirmed{total ? ` — ${total} total` : ''}.
            {email ? (
              <>
                {' '}A receipt is on its way to <span className="text-white">{email}</span>.
              </>
            ) : null}
          </p>
          <p>We&apos;ll email you tracking details as soon as your order ships.</p>
        </div>
      ) : (
        <p className="dp-body-text">
          This checkout session has expired. Your cart is still saved — you can try again.
        </p>
      )}
      <p className="mt-8">
        <Link href={paid ? '/shop' : '/shop/cart'} className="dp-link font-cinzel text-lg">
          {paid ? '← Back to shop' : '← Back to cart'}
        </Link>
      </p>
    </div>
  );
}
