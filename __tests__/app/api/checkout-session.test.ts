/** @jest-environment node */
jest.mock('server-only', () => ({}));
jest.mock('next/cache', () => ({
  revalidateTag: jest.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

const productsList = jest.fn();
const pricesList = jest.fn();
const sessionsCreate = jest.fn();
let configured = true;
jest.mock('@/app/lib/stripe', () => ({
  isStripeConfigured: () => configured,
  getShopBrand: () => 'dragonsveil',
  getStripe: () => ({
    products: { list: productsList },
    prices: { list: pricesList },
    checkout: { sessions: { create: sessionsCreate } },
  }),
}));

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/shop/checkout-session/route';

type ProductSpec = {
  id: string;
  priceId: string;
  brand?: string;
  amount?: number;
  currency?: string;
  metadata?: Record<string, string>;
  /** More prices of the same product, e.g. other sizes. */
  sizes?: Array<{ priceId: string; amount: number; nickname: string }>;
};

// Mirrors the Stripe API: products list their default price by ID, and prices are listed
// separately for the whole (shared) account.
function stripeProduct({ id, priceId, brand = 'dragonsveil', metadata = {} }: ProductSpec) {
  return { id, active: true, name: id, description: null, images: [], metadata: { brand, ...metadata }, default_price: priceId };
}

function stripePrices({ id, priceId, amount = 4500, currency = 'cad', sizes = [] }: ProductSpec) {
  const price = (pid: string, unit_amount: number, nickname: string | null) => ({
    id: pid,
    active: true,
    type: 'one_time',
    unit_amount,
    currency,
    nickname,
    metadata: {},
    product: id,
  });
  return [price(priceId, amount, null), ...sizes.map((s) => price(s.priceId, s.amount, s.nickname))];
}

function setCatalogue(products: ProductSpec[]) {
  productsList.mockImplementation(() =>
    (async function* () {
      for (const p of products) yield stripeProduct(p);
    })()
  );
  pricesList.mockImplementation(() =>
    (async function* () {
      for (const p of products) yield* stripePrices(p);
    })()
  );
}

function post(body: unknown) {
  return POST(
    new NextRequest('http://localhost/api/shop/checkout-session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  configured = true;
  process.env.STRIPE_DEFAULT_SHIPPING_RATES = 'shr_small_1, shr_small_2';
  delete process.env.STRIPE_SHIPPING_RATES_CA;
  delete process.env.STRIPE_SHIPPING_RATES_US;
  process.env.SHOP_SHIP_TO_COUNTRIES = 'CA';
  delete process.env.NEXT_PUBLIC_SITE_URL;
  setCatalogue([
    { id: 'prod_mask', priceId: 'price_mask' },
    { id: 'prod_earrings', priceId: 'price_earrings', amount: 2800 },
    { id: 'prod_ooak', priceId: 'price_ooak', metadata: { one_of_a_kind: 'true' } },
    { id: 'prod_canvas', priceId: 'price_canvas', amount: 13000, metadata: { shipping_rates: 'shr_large_1,shr_large_2', shipping_rates_us: 'shr_us_large' } },
    { id: 'prod_usd', priceId: 'price_usd', currency: 'usd' },
    { id: 'prod_donut', priceId: 'price_donut', brand: 'hipsterdonut' },
    {
      id: 'prod_print',
      priceId: 'price_print_small',
      amount: 9000,
      sizes: [{ priceId: 'price_print_large', amount: 19000, nickname: '24×36' }],
    },
  ]);
  sessionsCreate.mockResolvedValue({ client_secret: 'cs_secret_dummy' });
});

describe('POST /api/shop/checkout-session', () => {
  it('returns 503 when Stripe is not configured', async () => {
    configured = false;
    const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }] });
    expect(res.status).toBe(503);
  });

  it.each([
    ['malformed JSON', '{nope'],
    ['an empty cart', { items: [] }],
    ['a non-price id', { items: [{ priceId: 'prod_mask', quantity: 1 }] }],
    ['a zero quantity', { items: [{ priceId: 'price_mask', quantity: 0 }] }],
    ['a fractional quantity', { items: [{ priceId: 'price_mask', quantity: 1.5 }] }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it.each([
    ['a made-up price', [{ priceId: 'price_made_up', quantity: 1 }]],
    ["another brand's price", [{ priceId: 'price_donut', quantity: 1 }]],
    ['quantity 2 of a one-of-a-kind item', [{ priceId: 'price_ooak', quantity: 2 }]],
    ['a one-of-a-kind item split across lines', [{ priceId: 'price_ooak', quantity: 1 }, { priceId: 'price_ooak', quantity: 1 }]],
    ['mixed currencies', [{ priceId: 'price_mask', quantity: 1 }, { priceId: 'price_usd', quantity: 1 }]],
  ])('rejects %s with 409', async (_label, items) => {
    const res = await post({ items });
    expect(res.status).toBe(409);
    expect(sessionsCreate).not.toHaveBeenCalled();
  });

  it('creates an embedded session with server-side prices and default shipping', async () => {
    const res = await post({
      items: [
        { priceId: 'price_mask', quantity: 1, unitAmount: 1 },
        { priceId: 'price_earrings', quantity: 2 },
      ],
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ clientSecret: 'cs_secret_dummy' });
    const params = sessionsCreate.mock.calls[0][0];
    expect(params).toMatchObject({
      mode: 'payment',
      ui_mode: 'embedded_page',
      automatic_tax: { enabled: true },
      shipping_address_collection: { allowed_countries: ['CA'] },
      metadata: { brand: 'dragonsveil' },
      return_url: 'http://localhost/shop/checkout/complete?session_id={CHECKOUT_SESSION_ID}',
    });
    expect(params.line_items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ price: 'price_mask', quantity: 1 }),
        expect.objectContaining({ price: 'price_earrings', quantity: 2 }),
      ])
    );
    expect(JSON.stringify(params.line_items)).not.toContain('unitAmount');
    expect(params.shipping_options).toEqual([
      { shipping_rate: 'shr_small_1' },
      { shipping_rate: 'shr_small_2' },
    ]);
  });

  it('sells a non-default size of a product', async () => {
    const res = await post({ items: [{ priceId: 'price_print_large', quantity: 1 }] });
    expect(res.status).toBe(200);
    const params = sessionsCreate.mock.calls[0][0];
    expect(params.line_items).toEqual([{ price: 'price_print_large', quantity: 1 }]);
    expect(params.payment_intent_data).toEqual({
      description: 'prod_print (24×36) × 1',
      metadata: { brand: 'dragonsveil' },
    });
  });

  it("uses a product's own shipping rates instead of the defaults", async () => {
    await post({ items: [{ priceId: 'price_canvas', quantity: 1 }, { priceId: 'price_mask', quantity: 1 }] });
    expect(sessionsCreate.mock.calls[0][0].shipping_options).toEqual([
      { shipping_rate: 'shr_large_1' },
      { shipping_rate: 'shr_large_2' },
    ]);
  });

  it('refuses checkout instead of shipping free when no shipping rates are configured', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    delete process.env.STRIPE_DEFAULT_SHIPPING_RATES;
    const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }] });
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain('STRIPE_');
    expect(sessionsCreate).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('still uses a product\'s own rates when the defaults are missing', async () => {
    delete process.env.STRIPE_DEFAULT_SHIPPING_RATES;
    const res = await post({ items: [{ priceId: 'price_canvas', quantity: 1 }] });
    expect(res.status).toBe(200);
    expect(sessionsCreate.mock.calls[0][0].shipping_options).toHaveLength(2);
  });

  describe('shipping to more than one country', () => {
    beforeEach(() => {
      process.env.SHOP_SHIP_TO_COUNTRIES = 'CA,US';
      process.env.STRIPE_SHIPPING_RATES_US = 'shr_us_1,shr_us_2';
    });

    it.each([
      ['no country', undefined],
      ['an unsupported country', 'GB'],
      ['a non-string country', 7],
    ])('rejects %s with 400', async (_label, country) => {
      const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }], country });
      expect(res.status).toBe(400);
      expect(sessionsCreate).not.toHaveBeenCalled();
    });

    it('limits a US session to US addresses and US rates', async () => {
      const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }], country: 'us' });
      expect(res.status).toBe(200);
      const params = sessionsCreate.mock.calls[0][0];
      expect(params.shipping_address_collection).toEqual({ allowed_countries: ['US'] });
      expect(params.shipping_options).toEqual([{ shipping_rate: 'shr_us_1' }, { shipping_rate: 'shr_us_2' }]);
      expect(params.metadata).toEqual({ brand: 'dragonsveil', ship_to_country: 'US' });
    });

    it.each(['US', 'CA'])('collects full shipping and billing addresses for %s', async (country) => {
      await post({ items: [{ priceId: 'price_mask', quantity: 1 }], country });
      const params = sessionsCreate.mock.calls[0][0];
      expect(params.shipping_address_collection).toEqual({ allowed_countries: [country] });
      expect(params.billing_address_collection).toBe('required');
    });

    it('limits a Canadian session to Canadian addresses and rates', async () => {
      await post({ items: [{ priceId: 'price_mask', quantity: 1 }], country: 'CA' });
      const params = sessionsCreate.mock.calls[0][0];
      expect(params.shipping_address_collection).toEqual({ allowed_countries: ['CA'] });
      expect(params.shipping_options).toEqual([
        { shipping_rate: 'shr_small_1' },
        { shipping_rate: 'shr_small_2' },
      ]);
    });

    it("uses a product's own US rates for a US session", async () => {
      await post({ items: [{ priceId: 'price_canvas', quantity: 1 }], country: 'US' });
      expect(sessionsCreate.mock.calls[0][0].shipping_options).toEqual([{ shipping_rate: 'shr_us_large' }]);
    });

    it('refuses a country that has no rates instead of shipping free', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
      delete process.env.STRIPE_SHIPPING_RATES_US;
      const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }], country: 'US' });
      expect(res.status).toBe(503);
      expect(sessionsCreate).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  it('reads the catalogue fresh on every request', async () => {
    await post({ items: [{ priceId: 'price_mask', quantity: 1 }] });
    await post({ items: [{ priceId: 'price_mask', quantity: 1 }] });
    expect(productsList).toHaveBeenCalledTimes(2);
  });

  it('returns a generic 502 without Stripe details when session creation fails', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    sessionsCreate.mockRejectedValue(new Error('Invalid API Key provided: sk_test_****1234'));
    const res = await post({ items: [{ priceId: 'price_mask', quantity: 1 }] });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('sk_');
    spy.mockRestore();
  });
});
