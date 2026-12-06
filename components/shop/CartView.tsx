'use client';

import { formatMoney } from '@/app/lib/shop-pricing';
import { useCart } from '@/components/shop/CartProvider';
import { CartQuantityControls } from '@/components/shop/CartQuantityControls';
import Image from 'next/image';
import Link from 'next/link';

export function CartView() {
  const { lines, ready, subtotal, currency, setQuantity } = useCart();

  if (!ready) {
    return <p className="dp-body-text text-gray-400">Loading your cart…</p>;
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <p className="dp-body-text">Your cart is empty.</p>
        <Link href="/shop" className="dp-link font-cinzel text-lg">
          Continue shopping
        </Link>
      </div>
    );
  }

  const subtotalLabel = formatMoney(subtotal, currency);

  return (
    <div className="space-y-8">
      <ul className="divide-y divide-red-900/50">
        {lines.map((line) => (
          <li
            key={line.priceId}
            className="py-6 grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-4 items-start"
          >
            <div className="w-[120px] aspect-square rounded-lg overflow-hidden bg-gray-800/60">
              {line.image ? (
                <Image src={line.image} alt={line.optionLabel ? `${line.name} (${line.optionLabel})` : line.name} width={120} height={120} className="object-cover w-full h-full" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm">No image</div>
              )}
            </div>
            <div>
              <h2 className="font-cinzel text-lg">
                <Link href={`/shop/${line.handle}`} className="text-white hover:text-red-600 transition-colors">
                  {line.name}
                </Link>
              </h2>
              {line.optionLabel ? (
                <p className="font-cormorant_garamond text-gray-400">{line.optionLabel}</p>
              ) : null}
              <p className="font-cormorant_garamond text-gray-300 mt-1">
                {formatMoney(line.unitAmount * line.quantity, line.currency)}
              </p>
              {line.maxQuantity === 1 ? (
                <p className="font-cormorant_garamond text-sm text-gray-400 italic">One of a kind</p>
              ) : null}
            </div>
            <CartQuantityControls
              lineId={line.priceId}
              quantity={line.quantity}
              onQuantity={setQuantity}
              decreaseLabel={`Decrease quantity of ${line.name}`}
              increaseLabel={`Increase quantity of ${line.name}`}
              increaseDisabled={line.quantity >= line.maxQuantity}
            />
          </li>
        ))}
      </ul>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-red-900/60 pt-6">
        <div>
          {subtotalLabel ? (
            <p className="font-cinzel_decorative text-2xl text-red-600">Subtotal: {subtotalLabel}</p>
          ) : null}
          <p className="font-cormorant_garamond text-base text-gray-400">
            Shipping and tax are calculated at checkout.
          </p>
        </div>
        <Link href="/shop/checkout" className="dp-form-button text-center">
          Proceed to checkout
        </Link>
      </div>
    </div>
  );
}
