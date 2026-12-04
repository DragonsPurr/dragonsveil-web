'use client';

import { useCart } from '@/components/shop/CartProvider';
import { useEffect } from 'react';

/** Empties the local cart once an order has been confirmed. */
export function ClearCartOnMount() {
  const { ready, clear } = useCart();
  useEffect(() => {
    if (ready) clear();
  }, [ready, clear]);
  return null;
}
