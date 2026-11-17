# GadgetHobe.com — starter e-commerce project

This is a first working storefront + secure backend foundation. It is **not production-ready for live online payments** until SSLCommerz merchant credentials, payment validation and IPN handling have been configured and tested.

## Files
- `index.html`, `style.css`, `app.js`: customer storefront
- `admin.html`, `admin.js`: admin product/order dashboard
- `config.js`: public Supabase URL + anon key (safe to expose with RLS)
- `supabase/schema.sql`: database tables and row-level security
- `netlify/functions/create-order.mjs`: server-side order creation and server-side price/stock checks
- `netlify.toml`: Netlify publish/function/security configuration

## Step 1 — Create Supabase
1. Go to https://supabase.com and create a project.
2. Open SQL Editor, paste all of `supabase/schema.sql`, and run it.
3. In Project Settings > API, copy Project URL and anon/publishable key.
4. Put those two values in `config.js`. Do not put the service-role key in this file.
5. Create an admin user in Authentication > Users. Copy that user's UUID.
6. In SQL Editor run:
   `insert into public.profiles (id, role) values ('YOUR-USER-UUID', 'admin') on conflict (id) do update set role='admin';`
7. Add products in the Supabase Table Editor (`products`) or later through `/admin.html`.

## Step 2 — Configure locally
1. Install Node.js LTS from https://nodejs.org/
2. Open this folder in VS Code.
3. Rename `config.example.js` to `config.js` if using the example file; enter your Supabase URL and anon key.
4. Run `npm install`.
5. For local Netlify Functions, install Netlify CLI: `npm install -g netlify-cli`.
6. Set local environment variables in a `.env` file (never commit it):
   `SUPABASE_URL=...`
   `SUPABASE_SERVICE_ROLE_KEY=...`
7. Run `netlify dev` and open the local URL shown.

## Step 3 — Deploy to Netlify
1. Create a private GitHub repository and upload this project. Do not upload `.env` or secret keys.
2. In Netlify choose Add new project > Import an existing project > GitHub.
3. Select the repository. Publish directory is `.`; functions directory is `netlify/functions`.
4. In Netlify Project configuration > Environment variables add:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (Functions scope)
5. Deploy. After changing environment variables, trigger a new deploy.

### Secrets scanning and Supabase key types

`config.js` is public browser configuration. Its `supabaseAnonKey` must contain only a Supabase anon or publishable key. The Netlify `SUPABASE_SERVICE_ROLE_KEY` variable must contain the separate privileged service-role key (or Supabase secret API key), never the browser's publishable key. Keep the privileged key in the Functions scope.

If Netlify reports that `SUPABASE_SERVICE_ROLE_KEY` matches `config.js`, first check whether the environment variable was mistakenly set to the public publishable key. Correct that variable instead of removing the public browser configuration or disabling secrets scanning. Local `.env` files are ignored by Git; never upload them as static site assets.

If an actual privileged key was exposed, revoke or rotate it in Supabase, update the Netlify variable, and arrange repository-history cleanup separately. Ignoring a file does not remove earlier commits or revoke an exposed credential.

## Step 4 — Domain and free HTTPS
1. In Netlify project > Domain management > Add a domain, enter `gadgethobe.com`.
2. Follow the exact DNS records Netlify shows for your domain/provider. DNS values can differ by DNS provider and setup; do not blindly copy generic A records.
3. Add both apex `gadgethobe.com` and `www.gadgethobe.com`, and choose the primary domain.
4. Keep existing MX/TXT email records. Do not delete mail records while changing website DNS.
5. Once DNS points correctly, open Domain management > HTTPS and provision the free Let's Encrypt certificate. Enable Force HTTPS.
6. Test both https://gadgethobe.com and https://www.gadgethobe.com.

## Online payments — not enabled yet
The checkout includes an online-payment selection, but the backend deliberately refuses to initiate payment until proper server-side integration is completed. For SSLCommerz you need a merchant account, Store ID and Store Password. Store credentials must be Netlify environment variables only. Implement the session API, callback validation API and IPN listener; validate transaction ID, amount, currency and status server-side before setting `payment_status='paid'`. Never trust a browser redirect alone. Official docs: https://developer.sslcommerz.com/doc/v4/

## Security notes
- Never expose `SUPABASE_SERVICE_ROLE_KEY`, SSLCommerz Store Password, or other secrets in browser JavaScript, GitHub, or screenshots.
- The SQL schema enables RLS. Do not disable RLS to "make it work".
- Create orders through the Netlify function so the server recalculates prices and checks stock.
- Before launch add rate limiting / bot protection, order notifications, privacy/returns/shipping pages, backups, monitoring and end-to-end payment tests.
