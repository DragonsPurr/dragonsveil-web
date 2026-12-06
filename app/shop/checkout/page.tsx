import { shipToCountries } from '@/app/lib/shipping';
import { EmbeddedCheckoutView, type ShipToCountry } from '@/components/shop/EmbeddedCheckoutView';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your order.',
  robots: { index: false },
};

const regionNames = new Intl.DisplayNames(['en-CA'], { type: 'region' });

export default function CheckoutPage() {
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  const countries: ShipToCountry[] = shipToCountries(process.env).map((code) => ({
    code,
    name: regionNames.of(code) ?? code,
  }));

  return (
    <div className="container mx-auto w-full">
      <p className="mb-4">
        <Link href="/shop/cart" className="dp-link font-cinzel text-lg">
          ← Back to cart
        </Link>
      </p>
      <h1 className="dp-page-header">Checkout</h1>
      <EmbeddedCheckoutView publishableKey={publishableKey} countries={countries} />
    </div>
  );
}
