'use client';

import type { ShopProduct } from '@/app/lib/shop-types';
import { useCart } from '@/components/shop/CartProvider';
import Link from 'next/link';
import { useState } from 'react';

type ProductPurchaseProps = {
  product: ShopProduct;
};

export function ProductPurchase({ product }: ProductPurchaseProps) {
  const { addProduct, lines, ready } = useCart();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  const inCart = lines.find((l) => l.priceId === product.priceId);
  const soldOutForCart = product.oneOfAKind && Boolean(inCart);

  const handleClick = () => {
    setError(null);
    const result = addProduct(product, 1);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAdded(true);
  };

  return (
    <div className="pt-4 border-t border-red-900/60 space-y-3">
      {product.oneOfAKind ? (
        <p className="font-cormorant_garamond text-lg text-gray-300 italic">One of a kind — only one available.</p>
      ) : null}
      <button
        type="button"
        onClick={handleClick}
        disabled={!ready || soldOutForCart}
        className="dp-form-button"
      >
        {soldOutForCart ? 'In your cart' : 'Add to cart'}
      </button>
      {added || inCart ? (
        <p className="font-cormorant_garamond text-lg text-gray-300" role="status">
          {inCart ? 'In your cart.' : 'Added.'}{' '}
          <Link href="/shop/cart" className="dp-link">
            View cart
          </Link>{' '}
          or{' '}
          <Link href="/shop/checkout" className="dp-link">
            check out
          </Link>
          .
        </p>
      ) : null}
      {error ? (
        <p className="text-red-400 font-cormorant_garamond text-base" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
