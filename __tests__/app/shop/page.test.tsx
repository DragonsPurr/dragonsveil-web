import { render, screen } from '@testing-library/react';
import ShopPage from '@/app/shop/page';

jest.mock('@/app/lib/shop', () => ({
  listShopProducts: jest.fn(),
  retrieveShopProduct: jest.fn(),
}));

const { listShopProducts } = jest.requireMock<{ listShopProducts: jest.Mock }>('@/app/lib/shop');

describe('Shop page', () => {
  beforeEach(() => {
    listShopProducts.mockReset();
  });

  it('shows configuration message when Stripe is not configured', async () => {
    listShopProducts.mockResolvedValue({
      ok: false,
      code: 'missing_config',
      error: 'The shop is not configured yet.',
    });

    render(await ShopPage());
    expect(screen.getByRole('alert')).toHaveTextContent('The shop is not configured yet.');
  });

  it('renders product grid when products are returned', async () => {
    listShopProducts.mockResolvedValue({
      ok: true,
      products: [
        {
          id: 'prod_1',
          handle: 'dragon-mask',
          name: 'Dragon Mask',
          description: 'A fine mask',
          images: [],
          category: 'masks',
          priceId: 'price_1',
          unitAmount: 4500,
          currency: 'cad',
          prices: [{ priceId: 'price_1', label: null, unitAmount: 4500, currency: 'cad' }],
          oneOfAKind: false,
          shippingRatesByCountry: {},
        },
      ],
      count: 1,
    });

    render(await ShopPage());
    expect(screen.getByRole('heading', { name: /shop/i, level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /dragon mask/i })).toHaveAttribute('href', '/shop/dragon-mask');
    expect(screen.getByText('$45.00')).toBeInTheDocument();
  });
});
