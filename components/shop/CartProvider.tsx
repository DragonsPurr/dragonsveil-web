'use client';

import {
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  type CartLine,
  type ShopPriceOption,
  type ShopProduct,
} from '@/app/lib/shop-types';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'dv-cart-v1';

type CartContextValue = {
  lines: CartLine[];
  /** False until the cart has been read from localStorage (avoids flashing "empty"). */
  ready: boolean;
  itemCount: number;
  subtotal: number;
  currency: string | null;
  /** Adds one option (e.g. a size) of a product; defaults to the product's default option. */
  addProduct: (
    product: ShopProduct,
    option?: ShopPriceOption,
    quantity?: number
  ) => { ok: true } | { ok: false; error: string };
  setQuantity: (priceId: string, quantity: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

function isCartLine(value: unknown): value is CartLine {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.priceId === 'string' &&
    typeof v.productId === 'string' &&
    typeof v.name === 'string' &&
    typeof v.unitAmount === 'number' &&
    typeof v.currency === 'string' &&
    typeof v.quantity === 'number' &&
    typeof v.maxQuantity === 'number'
  );
}

function readStoredCart(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isCartLine).slice(0, MAX_CART_LINES) : [];
  } catch {
    return [];
  }
}

function writeStoredCart(lines: CartLine[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Storage unavailable (private mode, quota) — cart still works for this page view.
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setLines(readStoredCart());
    setReady(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setLines(readStoredCart());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((next: (prev: CartLine[]) => CartLine[]) => {
    setLines((prev) => {
      const result = next(prev);
      writeStoredCart(result);
      return result;
    });
  }, []);

  const addProduct = useCallback<CartContextValue['addProduct']>(
    (product, option = product.prices.find((p) => p.priceId === product.priceId), quantity = 1) => {
      const chosen: ShopPriceOption = option ?? {
        priceId: product.priceId,
        label: null,
        unitAmount: product.unitAmount,
        currency: product.currency,
      };
      const maxQuantity = product.oneOfAKind ? 1 : MAX_LINE_QUANTITY;
      const existing = lines.find((l) => l.priceId === chosen.priceId);

      if (product.oneOfAKind && lines.some((l) => l.productId === product.id)) {
        return { ok: false, error: 'This piece is one of a kind and is already in your cart.' };
      }
      if (existing && existing.quantity >= maxQuantity) {
        return {
          ok: false,
          error: product.oneOfAKind
            ? 'This piece is one of a kind and is already in your cart.'
            : `You can order up to ${maxQuantity} of this item.`,
        };
      }
      if (!existing && lines.length >= MAX_CART_LINES) {
        return { ok: false, error: 'Your cart is full.' };
      }
      if (lines.length > 0 && lines[0].currency !== chosen.currency) {
        return { ok: false, error: 'This item is priced in a different currency than your cart.' };
      }

      update((prev) => {
        const found = prev.find((l) => l.priceId === chosen.priceId);
        if (found) {
          return prev.map((l) =>
            l.priceId === chosen.priceId
              ? { ...l, quantity: Math.min(l.quantity + quantity, maxQuantity) }
              : l
          );
        }
        return [
          ...prev,
          {
            priceId: chosen.priceId,
            productId: product.id,
            handle: product.handle,
            name: product.name,
            optionLabel: chosen.label,
            image: product.images[0] ?? null,
            unitAmount: chosen.unitAmount,
            currency: chosen.currency,
            quantity: Math.min(quantity, maxQuantity),
            maxQuantity,
          },
        ];
      });
      return { ok: true };
    },
    [lines, update]
  );

  const setQuantity = useCallback(
    (priceId: string, quantity: number) => {
      update((prev) =>
        quantity <= 0
          ? prev.filter((l) => l.priceId !== priceId)
          : prev.map((l) =>
              l.priceId === priceId ? { ...l, quantity: Math.min(quantity, l.maxQuantity) } : l
            )
      );
    },
    [update]
  );

  const clear = useCallback(() => update(() => []), [update]);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      ready,
      itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
      subtotal: lines.reduce((sum, l) => sum + l.unitAmount * l.quantity, 0),
      currency: lines[0]?.currency ?? null,
      addProduct,
      setQuantity,
      clear,
    }),
    [lines, ready, addProduct, setQuantity, clear]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>.');
  return ctx;
}
