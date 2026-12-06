# Dragon's Purr Crafts and Sundry Main Website

This is the main website for [Dragon's Purr Crafts and Sundry](https://dragonspurr.ca/). It is built using [NextJS](https://nextjs.org/) and compiled to static HTML using Webpack.

## Development

To run the site locally, clone the repo and run `npm install` to install the dependencies. Then run `npm start` to start the development server. The site will be available at [http://localhost:3000](http://localhost:3000).

## Shop

The shop at `/shop` is Stripe-native: the catalogue is the set of **active Stripe products** whose metadata has `brand=dragonsveil` and at least one active one-time price. Checkout is Stripe Embedded Checkout (`/api/shop/checkout-session`), with Stripe Tax and Stripe shipping rates. Orders live in the Stripe Dashboard.

Product metadata:

| Key | Purpose |
| --- | --- |
| `brand` | Required. Must match `SHOP_BRAND` (default `dragonsveil`). |
| `handle` | URL slug (`/shop/<handle>`). Defaults to a slug of the name. |
| `category` | Category slug for the Browse menu, e.g. `masks`. |
| `one_of_a_kind` | `true` caps quantity at 1; the webhook archives the product once it sells. |
| `shipping_rates_<country>` | Comma-separated `shr_` IDs for this item shipped to that country, e.g. `shipping_rates_us` for an oversized canvas. The older `shipping_rates` key means Canada. Otherwise the site-wide rates for the country are used. |

### Sizes (several prices per product)

Every active one-time price on a product is offered. With more than one, the product page shows a **Size** dropdown (cheapest first, starting on the product's default price), and product cards show "From" the lowest price.

- Label each price with its **Price description** in the Stripe Dashboard (`nickname` in the API), e.g. `18×24`. A `size` key in the price's metadata also works. A price with neither is labelled by its amount.
- Prices in a different currency than the default price are ignored. Archive a price to stop selling that size.
- Stripe's checkout page and receipts show the product name, not the size. The chosen sizes are written to the payment's description, e.g. `Custom Canvas (24×36) × 1`, which the Dashboard shows on each payment.
- One-of-a-kind products are capped at one in total, whichever size is chosen.

### Shipping countries

`SHOP_SHIP_TO_COUNTRIES` lists the countries the shop ships to (e.g. `CA,US`). Each one needs site-wide rates in `STRIPE_SHIPPING_RATES_<country>` (e.g. `STRIPE_SHIPPING_RATES_US`); Canada also falls back to `STRIPE_DEFAULT_SHIPPING_RATES`. A country without rates is refused at checkout rather than shipped free.

Stripe's embedded checkout can't change the rates once the customer has typed an address, so when the shop ships to more than one country the checkout page asks for the country first. Each Checkout Session then only accepts addresses in that country and only offers its rates. With a single country the question is skipped.

Product photos go in the product's images in Stripe (or any allowed image host in `next.config.ts`). The first image is also used for the product page's Open Graph preview. See `.env.example` for the environment variables.

### Webhook

Point a Stripe webhook at `/api/stripe/webhook` and subscribe it to:

- `checkout.session.completed` and `checkout.session.async_payment_succeeded`: archives sold one-of-a-kind products.
- `product.created`, `product.updated`, `product.deleted`, `price.created`, `price.updated`, `price.deleted`: refreshes the shop.

### Caching

Shop pages read the catalogue from a data cache (tag `shop-catalogue`, 60-second TTL). The webhook expires it on product and price changes, so edits in the Stripe Dashboard show up within seconds; without the webhook they show up within a minute. Checkout always reads the catalogue fresh from Stripe, so prices and availability are checked live before charging.

### Local development

Use test-mode keys only. Run `stripe listen --forward-to localhost:3000/api/stripe/webhook` alongside `npm run dev` and put the printed `whsec_` secret in `STRIPE_WEBHOOK_SECRET` in `.env.local`. To create test fixtures in a test-mode account, run `node --env-file=.env.local scripts/seed-test-shop.mts` (it refuses live keys and only touches its own fixtures).

## Deployment

The site is deployed to [Vercel](https://www.vercel.com/) using a GitHub App. Pushing to the `main` branch will trigger a new deployment.

## License

All code is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). All content is all rights reserved unless otherwise stated.

## Contributing

Contributions are welcome. Please open an issue or submit a pull request.

## Contact

For any questions, please contact [info@dragonspurr.ca](mailto:info@dragonspurr.ca).
