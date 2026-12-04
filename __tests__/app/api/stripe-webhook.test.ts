/** @jest-environment node */
jest.mock('server-only', () => ({}));

const revalidateTag = jest.fn();
jest.mock('next/cache', () => ({
  revalidateTag: (...args: unknown[]) => revalidateTag(...args),
  unstable_cache: (fn: unknown) => fn,
}));

const constructEvent = jest.fn();
const listLineItems = jest.fn();
const productsUpdate = jest.fn();
jest.mock('@/app/lib/stripe', () => ({
  isStripeConfigured: () => true,
  getShopBrand: () => 'dragonsveil',
  getStripe: () => ({
    webhooks: { constructEvent },
    checkout: { sessions: { listLineItems } },
    products: { update: productsUpdate },
  }),
}));

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/stripe/webhook/route';

function request(signature: string | null = 't=1,v1=abc') {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (signature) headers['stripe-signature'] = signature;
  return new NextRequest('http://localhost/api/stripe/webhook', {
    method: 'POST',
    headers,
    body: '{"id":"evt_1"}',
  });
}

function sessionEvent(overrides: Record<string, unknown> = {}, type = 'checkout.session.completed') {
  return {
    type,
    data: {
      object: { id: 'cs_test_1', payment_status: 'paid', metadata: { brand: 'dragonsveil' }, ...overrides },
    },
  };
}

function lineItem(product: Record<string, unknown>) {
  return { price: { product: { id: 'prod_x', active: true, metadata: {}, ...product } } };
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy';
});

describe('POST /api/stripe/webhook', () => {
  it('returns 503 when the webhook secret is missing', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const res = await POST(request());
    expect(res.status).toBe(503);
  });

  it('rejects a request without a signature', async () => {
    const res = await POST(request(null));
    expect(res.status).toBe(400);
    expect(constructEvent).not.toHaveBeenCalled();
  });

  it('rejects a bad signature', async () => {
    constructEvent.mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature');
    });
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid signature.' });
    expect(listLineItems).not.toHaveBeenCalled();
  });

  it('archives sold one-of-a-kind products and expires the catalogue', async () => {
    constructEvent.mockReturnValue(sessionEvent());
    listLineItems.mockResolvedValue({
      data: [
        lineItem({ id: 'prod_ooak', metadata: { one_of_a_kind: 'true' } }),
        lineItem({ id: 'prod_regular' }),
      ],
    });

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(listLineItems).toHaveBeenCalledWith('cs_test_1', expect.anything());
    expect(productsUpdate).toHaveBeenCalledTimes(1);
    expect(productsUpdate).toHaveBeenCalledWith('prod_ooak', { active: false });
    expect(revalidateTag).toHaveBeenCalledWith('shop-catalogue', { expire: 0 });
  });

  it('handles async_payment_succeeded the same way', async () => {
    constructEvent.mockReturnValue(sessionEvent({}, 'checkout.session.async_payment_succeeded'));
    listLineItems.mockResolvedValue({
      data: [lineItem({ id: 'prod_ooak', metadata: { one_of_a_kind: 'true' } })],
    });
    await POST(request());
    expect(productsUpdate).toHaveBeenCalledWith('prod_ooak', { active: false });
  });

  it('is idempotent on redelivery: already-archived products are not updated again', async () => {
    constructEvent.mockReturnValue(sessionEvent());
    listLineItems.mockResolvedValue({
      data: [lineItem({ id: 'prod_ooak', active: false, metadata: { one_of_a_kind: 'true' } })],
    });
    const res = await POST(request());
    expect(res.status).toBe(200);
    expect(productsUpdate).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("ignores another brand's checkout session", async () => {
    constructEvent.mockReturnValue(sessionEvent({ metadata: { brand: 'hipsterdonut' } }));
    const res = await POST(request());
    expect(res.status).toBe(200);
    expect(listLineItems).not.toHaveBeenCalled();
    expect(productsUpdate).not.toHaveBeenCalled();
  });

  it('ignores an unpaid session', async () => {
    constructEvent.mockReturnValue(sessionEvent({ payment_status: 'unpaid' }));
    await POST(request());
    expect(listLineItems).not.toHaveBeenCalled();
  });

  it.each(['product.updated', 'product.deleted', 'price.created'])(
    'expires the catalogue on %s',
    async (type) => {
      constructEvent.mockReturnValue({ type, data: { object: {} } });
      const res = await POST(request());
      expect(res.status).toBe(200);
      expect(revalidateTag).toHaveBeenCalledWith('shop-catalogue', { expire: 0 });
    }
  );
});
