import { CartView } from '@/components/shop/CartView';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Cart',
  description: 'Review items in your cart.',
};

export default function CartPage() {
  return (
    <div className="container mx-auto w-full">
      <h1 className="dp-page-header">Cart</h1>
      <CartView />
    </div>
  );
}
