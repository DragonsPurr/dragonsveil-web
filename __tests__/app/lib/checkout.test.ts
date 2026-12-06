import { parseCheckoutItems, parseIdList, parseShipToCountry, planCheckout } from '@/app/lib/checkout';
import type { ShopProduct } from '@/app/lib/shop-types';

const base: Omit<ShopProduct, 'id' | 'priceId' | 'name'> = {
  handle: 'x',
  description: null,
  images: [],
  category: null,
  unitAmount: 1000,
  currency: 'cad',
  oneOfAKind: false,
  shippingRatesByCountry: {},
};

const mask: ShopProduct = { ...base, id: 'prod_mask', priceId: 'price_mask', name: 'Mask' };
const canvas: ShopProduct = {
  ...base,
  id: 'prod_canvas',
  priceId: 'price_canvas',
  name: 'Canvas',
  unitAmount: 13000,
  oneOfAKind: true,
  shippingRatesByCountry: { CA: ['shr_expedited', 'shr_xpresspost'] },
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
    const usd: ShopProduct = { ...mask, id: 'prod_usd', priceId: 'price_usd', currency: 'usd' };
    const plan = planCheckout(
      [
        { priceId: 'price_mask', quantity: 1 },
        { priceId: 'price_usd', quantity: 1 },
      ],
      [mask, usd]
    );
    expect(plan.ok).toBe(false);
  });
});
