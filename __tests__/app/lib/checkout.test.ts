import { parseCheckoutItems, parseIdList, parseShipToCountry, planCheckout } from '@/app/lib/checkout';
import type { ShopProduct } from '@/app/lib/shop-types';

const base: Omit<ShopProduct, 'id' | 'priceId' | 'name' | 'prices'> = {
  handle: 'x',
  description: null,
  images: [],
  category: null,
  unitAmount: 1000,
  currency: 'cad',
  oneOfAKind: false,
  shippingRatesByCountry: {},
};

/** A product with a single price, as most products have. */
function single(p: Omit<ShopProduct, 'prices'>): ShopProduct {
  return { ...p, prices: [{ priceId: p.priceId, label: null, unitAmount: p.unitAmount, currency: p.currency }] };
}

const mask = single({ ...base, id: 'prod_mask', priceId: 'price_mask', name: 'Mask' });
const canvas = single({
  ...base,
  id: 'prod_canvas',
  priceId: 'price_canvas',
  name: 'Canvas',
  unitAmount: 13000,
  oneOfAKind: true,
  shippingRatesByCountry: { CA: ['shr_expedited', 'shr_xpresspost'] },
});
/** A product sold in sizes, each its own Stripe price. */
const print: ShopProduct = {
  ...base,
  id: 'prod_print',
  priceId: 'price_print_small',
  name: 'Print',
  unitAmount: 9000,
  prices: [
    { priceId: 'price_print_small', label: '12×16', unitAmount: 9000, currency: 'cad' },
    { priceId: 'price_print_large', label: '24×36', unitAmount: 19000, currency: 'cad' },
  ],
};

describe('parseIdList', () => {
  it('splits and trims comma lists', () => {
    expect(parseIdList(' shr_a, shr_b ,,')).toEqual(['shr_a', 'shr_b']);
    expect(parseIdList(undefined)).toEqual([]);
  });
});

describe('parseCheckoutItems', () => {
  it('accepts well-formed items', () => {
    expect(parseCheckoutItems({ items: [{ priceId: 'price_1', quantity: 2 }] })).toEqual([
      { priceId: 'price_1', quantity: 2 },
    ]);
  });

  it.each([
    null,
    {},
    { items: [] },
    { items: [{ priceId: 'prod_1', quantity: 1 }] },
    { items: [{ priceId: 'price_1', quantity: 0 }] },
    { items: [{ priceId: 'price_1', quantity: 1.5 }] },
    { items: Array(21).fill({ priceId: 'price_1', quantity: 1 }) },
  ])('rejects %p', (body) => {
    expect(parseCheckoutItems(body)).toBeNull();
  });
});

describe('parseShipToCountry', () => {
  it('accepts a supported country in any case', () => {
    expect(parseShipToCountry({ country: 'us' }, ['CA', 'US'])).toBe('US');
  });

  it('defaults to the only country when none is sent', () => {
    expect(parseShipToCountry({}, ['CA'])).toBe('CA');
  });

  it.each([
    [{}, ['CA', 'US']],
    [{ country: 'GB' }, ['CA', 'US']],
    [{ country: 7 }, ['CA']],
    [null, ['CA', 'US']],
  ])('rejects %p when shipping to %p', (body, allowed) => {
    expect(parseShipToCountry(body, allowed)).toBeNull();
  });
});

describe('planCheckout', () => {
  it('uses catalogue prices and returns the cart products', () => {
    const plan = planCheckout([{ priceId: 'price_mask', quantity: 2 }], [mask, canvas]);
    expect(plan).toEqual({
      ok: true,
      lineItems: [{ price: 'price_mask', quantity: 2 }],
      products: [mask],
      currency: 'cad',
      description: 'Mask × 2',
    });
  });

  it('merges duplicate lines and enforces one-of-a-kind limits', () => {
    const plan = planCheckout(
      [
        { priceId: 'price_canvas', quantity: 1 },
        { priceId: 'price_canvas', quantity: 1 },
      ],
      [canvas]
    );
    expect(plan).toEqual({ ok: false, error: 'Canvas is one of a kind — only one is available.' });
  });

  it('rejects unknown prices', () => {
    expect(planCheckout([{ priceId: 'price_gone', quantity: 1 }], [mask]).ok).toBe(false);
  });

  it('rejects mixed currencies', () => {
    const usd = single({ ...mask, id: 'prod_usd', priceId: 'price_usd', currency: 'usd' });
    const plan = planCheckout(
      [
        { priceId: 'price_mask', quantity: 1 },
        { priceId: 'price_usd', quantity: 1 },
      ],
      [mask, usd]
    );
    expect(plan.ok).toBe(false);
  });

  it('accepts any size of a product and lists the product once', () => {
    const plan = planCheckout(
      [
        { priceId: 'price_print_large', quantity: 1 },
        { priceId: 'price_print_small', quantity: 2 },
        { priceId: 'price_mask', quantity: 1 },
      ],
      [mask, print]
    );
    expect(plan).toEqual({
      ok: true,
      lineItems: [
        { price: 'price_print_large', quantity: 1 },
        { price: 'price_print_small', quantity: 2 },
        { price: 'price_mask', quantity: 1 },
      ],
      products: [print, mask],
      currency: 'cad',
      description: 'Print (24×36) × 1; Print (12×16) × 2; Mask × 1',
    });
  });

  it('caps a one-of-a-kind product across its sizes', () => {
    const piece: ShopProduct = { ...print, oneOfAKind: true };
    const plan = planCheckout(
      [
        { priceId: 'price_print_small', quantity: 1 },
        { priceId: 'price_print_large', quantity: 1 },
      ],
      [piece]
    );
    expect(plan).toEqual({ ok: false, error: 'Print is one of a kind — only one is available.' });
  });

  it('names the size when a quantity is too high', () => {
    const plan = planCheckout([{ priceId: 'price_print_large', quantity: 11 }], [print]);
    expect(plan).toEqual({ ok: false, error: 'You can order up to 10 of Print (24×36).' });
  });
});
