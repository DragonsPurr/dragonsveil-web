'use client';

import { formatMoney } from '@/app/lib/shop-pricing';
import type { CartLine } from '@/app/lib/shop-types';
import { useCart } from '@/components/shop/CartProvider';
import { CartQuantityControls } from '@/components/shop/CartQuantityControls';
import { BoxIcon } from '@/components/icons/BoxIcon';
import { boxiconsCart, boxiconsCartFilled } from '@/components/icons/boxicons-cart';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type CartNavDropdownProps = {
  linkClass: (active: boolean) => string;
};

function CartPreviewLine({
  line,
  onQuantity,
}: {
  line: CartLine;
  onQuantity: (priceId: string, quantity: number) => void;
}) {
  const lineTotal = formatMoney(line.unitAmount * line.quantity, line.currency);

  return (
    <li className="flex gap-3 px-4 py-3 border-b border-red-900/40 last:border-b-0">
      <div className="w-12 h-12 shrink-0 rounded-sm overflow-hidden bg-gray-800/60">
        {line.image ? (
          <Image src={line.image} alt="" width={48} height={48} className="object-cover w-full h-full" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-500 text-xs">—</div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-cinzel text-sm text-white leading-tight truncate">{line.name}</p>
        {line.optionLabel ? (
          <p className="font-cormorant_garamond text-sm text-gray-400 leading-tight truncate">{line.optionLabel}</p>
        ) : null}
        {lineTotal ? (
          <p className="font-cormorant_garamond text-sm text-gray-300">{lineTotal}</p>
        ) : null}
        <div className="pt-0.5">
          <CartQuantityControls
            lineId={line.priceId}
            quantity={line.quantity}
            onQuantity={onQuantity}
            decreaseLabel={`Decrease quantity of ${line.name}`}
            increaseLabel={`Increase quantity of ${line.name}`}
            increaseDisabled={line.quantity >= line.maxQuantity}
            size="sm"
          />
        </div>
      </div>
    </li>
  );
}

export function CartNavDropdown({ linkClass }: CartNavDropdownProps) {
  const pathname = usePathname();
  const { lines, itemCount, subtotal, currency, setQuantity } = useCart();

  const isCartActive = pathname === '/shop/cart' || pathname === '/shop/checkout';
  const isEmpty = lines.length === 0;
  const subtotalLabel = formatMoney(subtotal, currency);
  const cartLabel = itemCount > 0 ? `Cart, ${itemCount} items` : 'Cart';

  return (
    <div className="group relative inline-block">
      <div className={`inline-flex items-center gap-0.5 ${linkClass(isCartActive)}`}>
        <Link
          href="/shop/cart"
          aria-current={pathname === '/shop/cart' ? 'page' : undefined}
          aria-label={cartLabel}
          className="inline-flex items-center gap-1.5 no-underline text-inherit hover:text-inherit"
        >
          <BoxIcon icon={itemCount > 0 ? boxiconsCartFilled : boxiconsCart} />
          {itemCount > 0 ? <span className="tabular-nums">{itemCount}</span> : null}
        </Link>
        <span aria-hidden className="text-[0.65em] opacity-80">
          ▾
        </span>
      </div>
      <div className="pointer-events-none absolute right-0 top-full z-60 pt-1 opacity-0 invisible transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-hover:visible group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-focus-within:visible">
        <div
          role="region"
          aria-label="Cart preview"
          className={`rounded-md border border-red-800 bg-black/95 shadow-lg w-max max-w-[min(100vw-1.5rem,22rem)] ${
            isEmpty ? '' : 'min-w-[min(100vw-1.5rem,18rem)]'
          }`}
        >
          {isEmpty ? (
            <>
              <p className="px-4 py-3 font-cormorant_garamond text-sm text-gray-400 whitespace-nowrap">
                Your cart is empty.
              </p>
              <div className="mx-4 border-t border-red-800" aria-hidden />
              <div className="px-4 py-3">
                <Link
                  href="/shop/cart"
                  className="block font-cinzel text-sm text-white no-underline hover:text-(--dp-light-red)"
                >
                  View cart
                </Link>
              </div>
            </>
          ) : (
            <>
              <ul className="max-h-[min(60vh,20rem)] overflow-y-auto">
                {lines.map((line) => (
                  <CartPreviewLine key={line.priceId} line={line} onQuantity={setQuantity} />
                ))}
              </ul>
              <div className="mx-4 border-t border-red-800" aria-hidden />
              <div className="px-4 py-3 space-y-2">
                {subtotalLabel ? (
                  <p className="font-cinzel text-base text-(--dp-light-red)">Subtotal: {subtotalLabel}</p>
                ) : null}
                <Link
                  href="/shop/cart"
                  className="block font-cinzel text-sm text-white no-underline hover:text-(--dp-light-red)"
                >
                  View cart
                </Link>
                <Link
                  href="/shop/checkout"
                  className="block font-cinzel text-sm text-white/90 no-underline hover:text-(--dp-light-red)"
                >
                  Checkout
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
