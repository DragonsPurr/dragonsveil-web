/** @jest-environment node */
jest.mock('server-only', () => ({}));

import type Stripe from 'stripe';
import { formatMoney, formatProductPrice } from '@/app/lib/shop-pricing';
import { slugify, toShopProduct } from '@/app/lib/shop';

function product(overrides: Partial<Stripe.Product> = {}): Stripe.Product {
  return {
    id: 'prod_1',
    object: 'product',
    active: true,
    name: 'Custom Canvas Commission – 18×24″',
    description: 'A canvas',
    images: ['https://files.stripe.com/a.png'],
    metadata: { brand: 'dragonsveil' },
    default_price: {
      id: 'price_1',
      object: 'price',
      active: true,
      type: 'one_time',
      unit_amount: 13000,
      currency: 'cad',
    } as Stripe.Price,
    ...overrides,
  } as Stripe.Product;
}

describe('formatMoney', () => {
  it('formats Stripe minor units', () => {
    expect(formatMoney(13000, 'cad')).toBe('$130.00');
    expect(formatMoney(1999, 'usd')).toBe('US$19.99');
  });

  it('handles zero-decimal currencies', () => {
    expect(formatMoney(500, 'jpy')).toBe('JP¥500');
  });

  it('returns null without an amount or currency', () => {
    expect(formatMoney(null, 'cad')).toBeNull();
    expect(formatMoney(100, null)).toBeNull();
  });
});

describe('formatProductPrice', () => {
  it('shows the lowest price with "From" when sizes cost different amounts', () => {
    expect(formatProductPrice({ unitAmount: 9000, currency: 'cad' })).toBe('$90.00');
    expect(
      formatProductPrice({ unitAmount: 13000, currency: 'cad', prices: [{ unitAmount: 9000 }, { unitAmount: 13000 }] })
    ).toBe('From $90.00');
    expect(
      formatProductPrice({ unitAmount: 9000, currency: 'cad', prices: [{ unitAmount: 9000 }, { unitAmount: 9000 }] })
    ).toBe('$90.00');
  });
});

describe('slugify', () => {
  it('makes URL-safe handles', () => {
    expect(slugify('Custom Canvas Commission – 18×24″')).toBe('custom-canvas-commission-18-24');
    expect(slugify('Dragön Mask!')).toBe('dragon-mask');
  });
});

describe('toShopProduct', () => {
  it('maps a brand product with a one-time default price', () => {
    const mapped = toShopProduct(
      product({
        metadata: {
          brand: 'dragonsveil',
          handle: 'canvas-commission',
          category: 'commissions',
          one_of_a_kind: 'true',
          shipping_rates: 'shr_a, shr_b',
          shipping_rates_us: 'shr_us',
        },
      }),
      'dragonsveil'
    );

    expect(mapped).toEqual({
      id: 'prod_1',
      handle: 'canvas-commission',
      name: 'Custom Canvas Commission – 18×24″',
      description: 'A canvas',
      images: ['https://files.stripe.com/a.png'],
      category: 'commissions',
      priceId: 'price_1',
      unitAmount: 13000,
      currency: 'cad',
      prices: [{ priceId: 'price_1', label: null, unitAmount: 13000, currency: 'cad' }],
      oneOfAKind: true,
      shippingRatesByCountry: { CA: ['shr_a', 'shr_b'], US: ['shr_us'] },
    });
  });

  it('falls back to a slug of the name for the handle', () => {
    expect(toShopProduct(product(), 'dragonsveil')?.handle).toBe('custom-canvas-commission-18-24');
  });

  it('skips products for other brands, inactive products and unusable prices', () => {
    expect(toShopProduct(product({ metadata: { brand: 'hipsterdonut' } }), 'dragonsveil')).toBeNull();
    expect(toShopProduct(product({ active: false }), 'dragonsveil')).toBeNull();
    expect(toShopProduct(product({ default_price: 'price_1' }), 'dragonsveil')).toBeNull();
    expect(
      toShopProduct(
        product({
          default_price: { id: 'price_2', active: true, type: 'recurring', unit_amount: 500, currency: 'cad' } as Stripe.Price,
        }),
        'dragonsveil'
      )
    ).toBeNull();
  });

  describe('with several prices', () => {
    function price(id: string, amount: number, extra: Partial<Stripe.Price> = {}): Stripe.Price {
      return {
        id,
        object: 'price',
        active: true,
        type: 'one_time',
        unit_amount: amount,
        currency: 'cad',
        nickname: null,
        metadata: {},
        product: 'prod_1',
        ...extra,
      } as Stripe.Price;
    }

    it('offers every active one-time price, cheapest first, labelled by description or size metadata', () => {
      const mapped = toShopProduct(product({ default_price: 'price_med' }), 'dragonsveil', [
        price('price_large', 19000, { nickname: '24×36' }),
        price('price_med', 13000, { nickname: ' 18×24 ' }),
        price('price_small', 9000, { metadata: { size: '12×16' } }),
      ]);
      expect(mapped?.priceId).toBe('price_med');
      expect(mapped?.unitAmount).toBe(13000);
      expect(mapped?.prices).toEqual([
        { priceId: 'price_small', label: '12×16', unitAmount: 9000, currency: 'cad' },
        { priceId: 'price_med', label: '18×24', unitAmount: 13000, currency: 'cad' },
        { priceId: 'price_large', label: '24×36', unitAmount: 19000, currency: 'cad' },
      ]);
    });

    it('labels unnamed prices by amount and skips unsellable or other-currency prices', () => {
      const mapped = toShopProduct(product({ default_price: 'price_a' }), 'dragonsveil', [
        price('price_a', 5000),
        price('price_b', 7000),
        price('price_usd', 4000, { currency: 'usd' }),
        price('price_sub', 1000, { type: 'recurring' }),
        price('price_old', 2000, { active: false }),
      ]);
      expect(mapped?.prices).toEqual([
        { priceId: 'price_a', label: '$50.00', unitAmount: 5000, currency: 'cad' },
        { priceId: 'price_b', label: '$70.00', unitAmount: 7000, currency: 'cad' },
      ]);
    });

    it('falls back to the cheapest price when the default price is not sellable', () => {
      const mapped = toShopProduct(product({ default_price: 'price_gone' }), 'dragonsveil', [
        price('price_b', 7000),
        price('price_a', 5000),
      ]);
      expect(mapped?.priceId).toBe('price_a');
      expect(toShopProduct(product({ default_price: 'price_gone' }), 'dragonsveil', [])).toBeNull();
    });
  });
});
