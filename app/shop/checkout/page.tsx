import { EmbeddedCheckoutView } from '@/components/shop/EmbeddedCheckoutView';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your order.',
  robots: { index: false },
};

export default function CheckoutPage() {
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';

  return (
    <div className="container mx-auto w-full">
      <p className="mb-4">
        <Link href="/shop/cart" className="dp-link font-cinzel text-lg">
          ← Back to cart
        </Link>
      </p>
      <h1 className="dp-page-header">Checkout</h1>
      <EmbeddedCheckoutView publishableKey={publishableKey} />
    </div>
  );
}
