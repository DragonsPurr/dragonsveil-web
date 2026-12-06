import { fireEvent, render, screen } from '@testing-library/react';
import type { CartLine, ShopProduct } from '@/app/lib/shop-types';
import { ProductPurchase } from '@/components/shop/ProductPurchase';

const addProduct = jest.fn(() => ({ ok: true as const }));
let lines: CartLine[] = [];
jest.mock('@/components/shop/CartProvider', () => ({
  useCart: () => ({ addProduct, lines, ready: true }),
}));

const base: ShopProduct = {
  id: 'prod_print',
  handle: 'print',
  name: 'Print',
  description: null,
  images: [],
  category: null,
  priceId: 'price_medium',
  unitAmount: 13000,
  currency: 'cad',
  prices: [
    { priceId: 'price_small', label: '12×16', unitAmount: 9000, currency: 'cad' },
    { priceId: 'price_medium', label: '18×24', unitAmount: 13000, currency: 'cad' },
    { priceId: 'price_large', label: '24×36', unitAmount: 19000, currency: 'cad' },
  ],
  oneOfAKind: false,
  shippingRatesByCountry: {},
};

beforeEach(() => {
  addProduct.mockClear();
  lines = [];
});

describe('ProductPurchase', () => {
  it('offers each size with its price, starting on the default price', () => {
    render(<ProductPurchase product={base} />);
    const select = screen.getByLabelText('Size') as HTMLSelectElement;
    expect(select.value).toBe('price_medium');
    expect([...select.options].map((o) => o.textContent)).toEqual([
      '12×16 — $90.00',
      '18×24 — $130.00',
      '24×36 — $190.00',
    ]);
    expect(screen.getByRole('button', { name: 'Add to cart — $130.00' })).toBeInTheDocument();
  });

  it('adds the chosen size to the cart', () => {
    render(<ProductPurchase product={base} />);
    fireEvent.change(screen.getByLabelText('Size'), { target: { value: 'price_large' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to cart — $190.00' }));
    expect(addProduct).toHaveBeenCalledWith(base, base.prices[2], 1);
  });

  it('shows no dropdown for a product with one price', () => {
    const single: ShopProduct = { ...base, prices: [base.prices[1]] };
    render(<ProductPurchase product={single} />);
    expect(screen.queryByLabelText('Size')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeInTheDocument();
  });

  it('treats any size of a one-of-a-kind piece in the cart as sold out', () => {
    lines = [
      {
        priceId: 'price_small',
        productId: 'prod_print',
        handle: 'print',
        name: 'Print',
        optionLabel: '12×16',
        image: null,
        unitAmount: 9000,
        currency: 'cad',
        quantity: 1,
        maxQuantity: 1,
      },
    ];
    render(<ProductPurchase product={{ ...base, oneOfAKind: true }} />);
    expect(screen.getByRole('button', { name: 'In your cart' })).toBeDisabled();
  });
});
