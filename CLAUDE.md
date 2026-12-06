# dragonsveil-web

Website for **Dragon's Veil Productions**, a sub-brand of Dragon's Purr Crafts and Sundry. Next.js 16 (App Router), React 19, Tailwind v4, Sanity (content + embedded Studio at `/studio`), Sentry, deployed to Vercel from `main` (the Dragon's Purr Vercel account, not BOC Engineering).

## Commands

- `npm run dev`: local dev at http://localhost:3000
- `npm run build`: production build (needs network access to Google Fonts)
- `npm run lint`: ESLint, `--max-warnings 0`
- `npm test`: Jest (jsdom; use `/** @jest-environment node */` for server-only modules)
- `npx tsc --noEmit -p .`: typecheck

Run typecheck, lint and tests before every commit. Don't commit `.next/`, `next-env.d.ts` churn, or `tsconfig.tsbuildinfo` changes from local builds.

## Shop (Stripe-native)

Medusa was removed. The shop is built directly on Stripe:

- **Catalogue** = active Stripe products whose `metadata.brand` equals `SHOP_BRAND` (default `dragonsveil`) and that have at least one active one-time price. Each such price is a purchasable option (e.g. a size), labelled by the price's `nickname` or `size` metadata; the size dropdown is in `components/shop/ProductPurchase.tsx`, and the sizes go on the PaymentIntent description because Checkout only shows product names. The Stripe account is **shared across Dragon's Purr brands**, so always filter by brand. Never list or modify other brands' products.
- Product metadata: `handle` (URL slug), `category` (Browse menu slug), `one_of_a_kind` (`"true"` caps qty at 1 and archives after sale), `shipping_rates_<country>` (comma-separated `shr_` IDs for that destination, e.g. `shipping_rates_us`; the older `shipping_rates` means Canada; the first cart item that has them wins, otherwise `STRIPE_SHIPPING_RATES_<country>`, with Canada falling back to `STRIPE_DEFAULT_SHIPPING_RATES`).
- Key files:
  - `app/lib/stripe.ts`: server-only Stripe client and brand
  - `app/lib/shop.ts`: catalogue loading/mapping (`toShopProduct`, `loadCatalogue`)
  - `app/lib/shop-types.ts`: client-safe types; never import `stripe` or `server-only` modules from client components
  - `app/lib/checkout.ts`: pure request parsing + `planCheckout` (validates against the live catalogue; never trust client prices)
  - `app/lib/shipping.ts`: ship-to countries and per-country rate resolution
  - `app/api/shop/checkout-session/route.ts`: creates the Embedded Checkout session (`ui_mode: 'embedded_page'`, `automatic_tax`) for the one country the customer picked from `SHOP_SHIP_TO_COUNTRIES`. Embedded checkout can't swap rates by address (`permissions.update_shipping_details` is deprecated for it), so the country is chosen before the session is created.
  - `app/api/stripe/webhook/route.ts`: verifies the signature; archives sold one-of-a-kind products
  - `components/shop/CartProvider.tsx`: localStorage cart (`dv-cart-v1`), mounted only on `/shop/*` via `app/LayoutSwitcher.tsx`
  - `app/shop/checkout/complete/page.tsx`: return page; clears the cart when the session is complete
- Amounts are Stripe minor units (cents). Format with `formatMoney` from `app/lib/shop-pricing.ts` (fixed `en-CA` locale to avoid hydration mismatches).
- Tax is Stripe Tax (Canadian GST/HST registration on the account); prices are tax-exclusive. Shipping rate amounts are pre-tax.
- There are no customer accounts. Orders live in the Stripe Dashboard; receipts are Stripe customer emails.

## NSFW portfolio

`/portfolio/nsfw` shows portfolio items with `portfolioItem.nsfw` ticked in Sanity, behind an 18+ click-through that sets the `dv-age-ok` cookie (`app/lib/age-gate*.ts`, `components/AgeGate.tsx`). The main portfolio and `/api/portfolio` exclude them; `/api/portfolio?nsfw=1` returns them only with that cookie. Check `isAgeConfirmed()` (or the cookie, in route handlers) wherever NSFW content is served, never only in a layout. There is no NSFW shop for now: Stripe's rules prohibit adult content, and the account is shared across brands, so check with Stripe before selling anything flagged here.

## Rules

- **Never touch live Stripe data** from dev work. Use test-mode keys in `.env.local` and test-mode products. Live catalogue changes are made by Ryan or Kayt.
- Never read, print, or commit secrets. `.env*` files other than `.env.example` stay out of git. Add any new env var to `.env.example` with a comment.
- Keep the existing visual language: `dp-*` utility classes from `app/globals.css`, Cinzel / Cinzel Decorative / Cormorant Garamond fonts, red-on-black palette.
- Remote images must be allowlisted in `next.config.ts` (`files.stripe.com` is allowed for Stripe product photos).
- Prefer small, reviewed PRs into `main`. Pushing to `main` deploys production.
