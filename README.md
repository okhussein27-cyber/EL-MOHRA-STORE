# Almahra Original: Arabic perfume and cosmetics store

المهرة أوريجينال

A complete, production e-commerce store for a small perfume and skincare shop: Arabic RTL storefront, cart and checkout, a private admin dashboard, and stock tracking that cannot oversell. Built as a single Cloudflare Worker with a D1 (SQLite) database and plain JavaScript: no framework, no build step, no server to manage.

**Live demo:** https://debo-store.debo-okasha.workers.dev/
Admin panel: `/admin` (password protected; not shared on the public demo)

![Storefront](docs/screenshots/home-desktop.jpg)

| Shop & filters | Product page |
| --- | --- |
| ![Shop](docs/screenshots/shop-filters.jpg) | ![Product](docs/screenshots/product-detail.jpg) |
| **Cart** | **Checkout** |
| ![Cart](docs/screenshots/cart.jpg) | ![Checkout](docs/screenshots/checkout.jpg) |

<p>
<img src="docs/screenshots/mobile-home.jpg" width="300" alt="Mobile storefront">
<img src="docs/screenshots/mobile-product.jpg" width="300" alt="Mobile product page">
</p>

## Features

**Storefront**
- Arabic-first, fully RTL, mobile-first layout with Arabic-Indic numerals and the Cairo / Reem Kufi typefaces
- Live search across name, size, category and description, with Arabic normalisation (so أ/ا and ة/ه match)
- Category filter chips built from the products that actually exist
- Product pages with up to six photos, discount badges, size and description
- Products without a listed price show "اسألي عن السعر" and a WhatsApp button instead of a broken cart entry
- Cart persisted in `localStorage`, with quantity limits that follow stock
- Checkout with delivery or in-store pickup, cash on delivery or wallet / InstaPay transfer, and an optional upload of the transfer receipt
- Prices and totals are recalculated on the server; the client never gets to send its own price

**Stock**
- Optional per-product quantity; empty means untracked
- Stock is decremented with a conditional `UPDATE ... WHERE stock >= qty`, so two shoppers racing for the last item cannot both win: the loser gets a 409 with a readable message
- Low-stock hints on the product page ("متبقي ٣")
- Cancelling or deleting an order returns its items to stock

**Admin dashboard** (`/admin`)
- Product CRUD, with photos downscaled in the browser before upload
- Order list with items, customer details, delivery/payment type, transfer receipt preview and status changes
- Stock field with the remaining count shown in the product list
- Store settings: name, tagline, about text, shipping price, free-shipping threshold, WhatsApp number, wallet number, InstaPay handle, pickup note
- Password change from the panel

**Security**
- Session cookie is HMAC-SHA256 signed with `SESSION_SECRET` and is `HttpOnly`, `Secure`, `SameSite=Strict`
- Admin password stored as a PBKDF2-SHA256 hash (100k iterations, per-password salt); changing it invalidates existing sessions
- Login and order endpoints are rate limited per IP in D1
- State-changing admin calls require a custom `X-Debo: 1` header, which blocks cross-site form posts
- A hidden honeypot field catches basic form bots

## Tech stack

| Layer | Choice |
| --- | --- |
| Runtime | Cloudflare Workers |
| Database | Cloudflare D1 (SQLite) |
| Front end | Vanilla JavaScript, hand-written CSS, no framework, no bundler |
| Images | Downscaled to JPEG in the browser, stored as base64 in D1 |
| Auth | HMAC-signed session cookie + PBKDF2 password hash |

Everything ships as one Worker: it serves the static files and the JSON API from the same origin, so there is no CORS layer and no separate host.

## Project structure

```
.
├── src/
│   └── worker.js          # the whole backend: routing, API, auth, orders, stock
├── public/
│   ├── index.html         # storefront shell
│   ├── app.js             # storefront logic (render, search, cart, checkout)
│   ├── style.css
│   ├── favicon.svg
│   └── admin/
│       ├── index.html
│       ├── admin.js       # admin dashboard (products, orders, settings)
│       └── admin.css
├── schema.sql             # full database schema + store defaults
├── seed.sql               # optional demo products (sample data only)
├── wrangler.toml          # Worker, assets and D1 binding config
├── package.json
└── docs/screenshots/
```

## Run it locally

Requirements: Node.js 18+, a free Cloudflare account, and `wrangler` (installed by `npm install`).

```bash
npm install

# 1. Create the database, then paste the printed database_id into wrangler.toml
npx wrangler d1 create debo-db

# 2. Create the tables (local copy used by `wrangler dev`)
npx wrangler d1 execute debo-db --local --file schema.sql

# 3. Optional: six demo products so the storefront is not empty
npx wrangler d1 execute debo-db --local --file seed.sql

# 4. Admin credentials, for local development only
echo 'ADMIN_PASSWORD=choose-a-password' >> .dev.vars
echo 'SESSION_SECRET=choose-a-long-random-string' >> .dev.vars

# 5. Run
npx wrangler dev
```

Open http://localhost:8787 for the store and http://localhost:8787/admin for the dashboard.

## Deploy

```bash
# secrets are stored by Cloudflare, never in the repo
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET

# create the tables in the remote database, then ship
npx wrangler d1 execute debo-db --remote --file schema.sql
npx wrangler deploy
```

### Configuration

| Name | Where | Purpose |
| --- | --- | --- |
| `DB` | `wrangler.toml` (D1 binding) | products, orders, settings |
| `ASSETS` | `wrangler.toml` (assets binding) | serves `public/` |
| `ADMIN_PASSWORD` | Worker secret | initial admin password, used until a password is set from the panel |
| `SESSION_SECRET` | Worker secret | signs the admin session cookie; change it to log everyone out |

`.dev.vars` holds the two secrets for local development and is git-ignored. Nothing secret, no customer data and no account identifiers are committed to this repository.

## Notes and limits

- Single admin user by design; this is a one-person shop, not a multi-tenant platform.
- No payment gateway: orders are cash on delivery or a manual wallet transfer, confirmed with the shop over WhatsApp.
- Product photos live in D1 as base64. That keeps deployment to one service and is fine at this catalogue size; for a much larger catalogue, Cloudflare R2 would be the next step.
- The UI language is Arabic (Egyptian colloquial) and RTL throughout; there is no English locale.
- `seed.sql` is sample data with placeholder prices, not a real catalogue.
