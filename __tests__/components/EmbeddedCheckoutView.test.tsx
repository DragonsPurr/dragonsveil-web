import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EmbeddedCheckoutView } from '@/components/shop/EmbeddedCheckoutView';

jest.mock('@stripe/stripe-js', () => ({ loadStripe: jest.fn(() => Promise.resolve(null)) }));
jest.mock('@stripe/react-stripe-js', () => ({
  EmbeddedCheckoutProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="stripe-checkout">{children}</div>
  ),
  EmbeddedCheckout: () => null,
}));
jest.mock('@/components/shop/CartProvider', () => ({
  useCart: () => ({
    ready: true,
    lines: [{ priceId: 'price_mask', quantity: 2 }],
  }),
}));

const canada = { code: 'CA', name: 'Canada' };
const us = { code: 'US', name: 'United States' };

function mockFetch() {
  const fetchMock = jest.fn(async () => ({
    ok: true,
    json: async () => ({ clientSecret: 'cs_secret_dummy' }),
  }));
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function sentBody(fetchMock: jest.Mock, call = 0) {
  return JSON.parse((fetchMock.mock.calls[call] as unknown as [string, RequestInit])[1].body as string);
}

describe('EmbeddedCheckoutView', () => {
  it('starts checkout straight away when the shop ships to one country', async () => {
    const fetchMock = mockFetch();
    render(<EmbeddedCheckoutView publishableKey="pk_test_dummy" countries={[canada]} />);

    await screen.findByTestId('stripe-checkout');
    expect(sentBody(fetchMock)).toEqual({ items: [{ priceId: 'price_mask', quantity: 2 }], country: 'CA' });
    expect(screen.queryByText(/where are we shipping to/i)).not.toBeInTheDocument();
  });

  it('asks for the country first when the shop ships to several', async () => {
    const fetchMock = mockFetch();
    render(<EmbeddedCheckoutView publishableKey="pk_test_dummy" countries={[canada, us]} />);

    expect(screen.getByText(/where are we shipping to/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'United States' }));
    await screen.findByTestId('stripe-checkout');
    expect(sentBody(fetchMock).country).toBe('US');
    expect(screen.getByText(/shipping to/i)).toHaveTextContent('Shipping to United States');
  });

  it('starts a new session when the customer changes country', async () => {
    const fetchMock = mockFetch();
    render(<EmbeddedCheckoutView publishableKey="pk_test_dummy" countries={[canada, us]} />);

    fireEvent.click(screen.getByRole('button', { name: 'United States' }));
    await screen.findByTestId('stripe-checkout');
    fireEvent.click(screen.getByRole('button', { name: /change country/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Canada' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sentBody(fetchMock, 1).country).toBe('CA');
  });
});
