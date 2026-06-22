# PureNest VendorSupport v2

Full-stack Node.js e-commerce – organic dry fruits & spices.

## Quick Start
```bash
python purenest_v6_generate.py   # generate the project
cd purenest-v6
npm install
npm run db:setup                  # creates DB, tables, seed data
npm run dev                       # starts on http://localhost:3000
```

If you already ran `db:setup` on a previous version of this project, run
`mysql -u <user> -p < db/migration_spg.sql` once to add the new
`invoice_no` / `gateway_token` / `gateway_response` / `updated_at` columns —
a fresh install via `db:setup` does not need this, since `ddl.sql` already
includes them.

## Credentials (dev)
| Role  | Email                  | Password |
|-------|------------------------|----------|
| Admin | admin@purenest.com     | admin123 |

Customers and vendors can also sign up/in with Google ("Continue with
Google" on `/login` and `/register`); set `GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET` in `.env` for this to work in your own deployment.

## Roles & folder structure
| Role     | Login                | Dashboard | Notes |
|----------|-----------------------|-----------|-------|
| Admin    | `/admin/login`        | `/admin`  | Full access, incl. all vendor dashboards |
| Shop (vendor) | `/shop/login`     | `/shop`   | Scoped to their own `vendor_id` |
| Customer | `/login`, `/register` | n/a       | Storefront only |

Customer-facing auth pages live under `public/customer/` (still served at
the root `/login` and `/register` URLs); admin and shop each have their own
folder, login page, and dashboard, matching their separate route guards.

Admins can create a vendor and its shop login together from
`/admin/vendors` (checkbox: "Also create a shop login for this vendor"), or
manage an existing user's role/vendor assignment from `/admin/users`.

## Payment methods
`cod`, `card`, `bkash`, `nagad` are demo-confirmed instantly (no real
gateway call). `spg` is a real, token-based redirect gateway integration:

1. Checkout creates the order (`payment_method: 'spg'`, status `pending`).
2. Frontend calls `POST /api/payment/spg/create` → we call the gateway's
   `CreatePaymentRequest`, store the returned `Token`, and the browser is
   redirected to the gateway.
3. Gateway redirects back to `GET /api/payment/spg/callback?Token&Mode`,
   which calls `TransactionVerificationWithToken` and marks the order
   `processing` / payment `completed` on success (or `failed` otherwise),
   then redirects to `/order-success` or `/payment-failed`.
4. The gateway may also independently call `POST /api/payment/spg/ipn`
   (server-to-server) — this is handled idempotently and re-verifies via
   the same verification API before crediting, rather than trusting the IPN
   payload directly.
5. `GET /api/payment/spg/lookup/:invoiceNo?secret=...` is a minimal,
   secret-protected status lookup for the gateway's own support team to
   confirm a transaction without needing dashboard access.

Required `.env` keys: `SPG_BASE_URL`, `SPG_ACCOUNT_NO`, `SPG_API_KEY`,
`SPG_AUTH_SCHEME`, `SPG_TRAN_MODE`, `SPG_REDIRECT_PATH`,
`SPG_IPN_USERNAME`, `SPG_IPN_PASSWORD`, `SPG_LOOKUP_SECRET`. See
`payments/spg.js` for inline notes on the handful of details (auth header
format, exact redirect path, response field names) that should be
confirmed against your actual gateway contract/sandbox before going live —
these were not fully specified in the integration doc we were given, and
are implemented with documented, fail-closed assumptions in the meantime.

## Pages
| URL                  | Page             |
|----------------------|------------------|
| /                    | Home / Bestsellers |
| /products            | Full product shop  |
| /cart                | Cart               |
| /checkout            | Checkout           |
| /order-success       | Order confirmed    |
| /payment-failed       | Payment failed / retry |
| /admin               | Admin dashboard    |
| /admin/login         | Admin login        |
| /shop                | Vendor dashboard   |
| /shop/login          | Vendor login       |

## API
All endpoints under `/api/`. Auth via HTTP-only JWT cookie (`token`).

