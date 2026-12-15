# Gadgethobe storefront

Live: https://www.gadgethobe.com/ (Cloudflare Pages project `gadgethobe-store`,
deployed from this repository, branch `main`, no build command, root output).
Contact: hello@gadgethobe.com.

## How it works

- Static site: `index.html` (home + `/product/<slug>` product pages via
  `_redirects`), `app.js`, `style.css`, policy pages (`delivery`, `returns`,
  `warranty`, `privacy`, `terms`), `admin.html`, `sitemap.xml`, `robots.txt`.
- Product data: approved catalogue embedded in `app.js`, merged at load with
  live Supabase `products` rows matched by exact name (database id, stock).
  Products not yet imported into the database show with a local `gh-` id and
  cannot be ordered online until imported; checkout blocks them with a
  message instead of failing silently.
- Checkout: Cash on Delivery only. Orders go through the Supabase RPC
  `create_cod_order_v2` (`supabase/create-cod-order-v2.sql`, run in Supabase 2026-12-15), which re-checks price
  and stock server-side and returns the order reference. No online payment
  gateway is enabled; do not claim one on the site.
- Delivery charge/time, returns window and refund timing are confirmed with
  the customer before dispatch — the policy pages deliberately do not invent
  figures. Update them only with owner-confirmed values.

## Security / RLS assumptions

- `config.js` contains only the Supabase URL and anon/publishable key, which
  are intended for browser use. Never put a `service_role` key, database
  password, or any secret in this repo or in browser code.
- Row Level Security must stay enabled (`supabase/schema.sql`): public may
  read active products only; product writes and order reads/updates require
  an admin profile (`profiles.role = 'admin'`); there is no public direct
  insert on `orders` — order creation is only via the `create_cod_order_v2` RPC.
- Admin page is `noindex` and not linked from the storefront; access still
  depends on Supabase Auth + the admin role check, not on hiding the URL.
- Customer-facing source must never contain supplier names/prices, cost or
  profit data, or owner setup notes.
- The `netlify/` folder is legacy from the previous host and is not used by
  the Cloudflare deployment.

## Owner decisions still needed

Real stock numbers (temporary stock is shown until updated), product photos,
delivery charge inside/outside Dhaka, delivery days, change-of-mind returns
window, refund timeline, warranty periods per product, and whether a public
phone/WhatsApp number should be published.
