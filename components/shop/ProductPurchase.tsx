'use client';

import { formatMoney } from '@/app/lib/shop-pricing';
import type { ShopProduct } from '@/app/lib/shop-types';
import { useCart } from '@/components/shop/CartProvider';
import Link from 'next/link';
import { useId, useState } from 'react';

type ProductPurchaseProps = {
  product: ShopProduct;
};

export function ProductPurchase({ product }: ProductPurchaseProps) {
  const { addProduct, lines, ready } = useCart();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [priceId, setPriceId] = useState(product.priceId);
  const selectId = useId();

  const options = product.prices;
  const option = options.find((o) => o.priceId === priceId) ?? options[0];
  const hasChoice = options.length > 1;

  const inCart = lines.find((l) => l.priceId === option?.priceId);
  const soldOutForCart = product.oneOfAKind && lines.some((l) => l.productId === product.id);

  const handleClick = () => {
    setError(null);
    const result = addProduct(product, option, 1);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAdded(true);
  };

  const selectedPrice = option ? formatMoney(option.unitAmount, option.currency) : null;

  return (
    <div className="pt-4 border-t border-red-900/60 space-y-3">
      {product.oneOfAKind ? (
        <p className="font-cormorant_garamond text-lg text-gray-300 italic">One of a kind — only one available.</p>
      ) : null}

      {hasChoice ? (
        <div className="max-w-sm">
          <label htmlFor={selectId} className="dp-form-label">
            Size
          </label>
          <div className="relative">
            <select
              id={selectId}
              value={option?.priceId}
              onChange={(event) => {
                setPriceId(event.target.value);
                setAdded(false);
                setError(null);
              }}
              className="dp-form-input appearance-none cursor-pointer pr-10 hover:border-(--dv-light-purple) focus:outline-hidden focus:border-(--dv-light-purple) focus:ring-2 focus:ring-(--dv-light-purple)/40"
            >
              {options.map((o) => (
                <option key={o.priceId} value={o.priceId} className="bg-black text-white">
                  {o.label} — {formatMoney(o.unitAmount, o.currency)}
                </option>
              ))}
            </select>
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-(--dv-light-purple)"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={handleClick}
        disabled={!ready || soldOutForCart || !option}
        className="dp-form-button"
      >
        {soldOutForCart ? 'In your cart' : hasChoice && selectedPrice ? `Add to cart — ${selectedPrice}` : 'Add to cart'}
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
