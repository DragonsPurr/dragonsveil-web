/** @jest-environment node */
jest.mock('server-only', () => ({}));

import type Stripe from 'stripe';
import { formatMoney } from '@/app/lib/shop-pricing';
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
});
