# Dragon's Purr Crafts and Sundry Main Website

This is the main website for [Dragon's Purr Crafts and Sundry](https://dragonspurr.ca/). It is built using [NextJS](https://nextjs.org/) and compiled to static HTML using Webpack.

## Development

To run the site locally, clone the repo and run `npm install` to install the dependencies. Then run `npm start` to start the development server. The site will be available at [http://localhost:3000](http://localhost:3000).

## Shop

The shop at `/shop` is Stripe-native: the catalogue is the set of **active Stripe products** whose metadata has `brand=dragonsveil` and a one-time default price. Checkout is Stripe Embedded Checkout (`/api/shop/checkout-session`), with Stripe Tax and Stripe shipping rates. Orders live in the Stripe Dashboard.

Product metadata:

| Key | Purpose |
| --- | --- |
| `brand` | Required. Must match `SHOP_BRAND` (default `dragonsveil`). |
| `handle` | URL slug (`/shop/<handle>`). Defaults to a slug of the name. |
| `category` | Category slug for the Browse menu, e.g. `masks`. |
| `one_of_a_kind` | `true` caps quantity at 1; the webhook archives the product once it sells. |
| `shipping_rates` | Comma-separated `shr_` IDs for this item (e.g. oversized canvases). Otherwise `STRIPE_DEFAULT_SHIPPING_RATES` is used. |

Product photos go in the product's images in Stripe (or any allowed image host in `next.config.ts`). See `.env.example` for the environment variables, and point a Stripe webhook at `/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`.

## Deployment

The site is deployed to [Vercel](https://www.vercel.com/) using a GitHub App. Pushing to the `main` branch will trigger a new deployment.

## License

All code is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). All content is all rights reserved unless otherwise stated.

## Contributing

Contributions are welcome. Please open an issue or submit a pull request.

## Contact

For any questions, please contact [info@dragonspurr.ca](mailto:info@dragonspurr.ca).
