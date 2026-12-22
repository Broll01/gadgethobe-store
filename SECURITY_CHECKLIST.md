# GadgetHobe Security Checklist (Hardened Pack)

## Completed in Code
1. **Shared API Security Layer (`functions/api/_security.js`)**
   - Strict **Origin verification** (allows `gadgethobe.com`, `www.gadgethobe.com`, project `.pages.dev` previews, and localhost dev; blocks cross-site API abuse with `403`).
   - **Per-IP rate limiting** on all API endpoints:
     - `/api/coupon`: 15 requests / min
     - `/api/track`: 12 requests / min
     - `/api/pathao`: 30 requests / min
   - **Strict security response headers**: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Vary: Origin`.
   - **GET requests blocked** (`405 Method not allowed`) on POST-only endpoints.
   - **Privacy masking on `/api/track`**: masks phone (`019*****716`), email (`ab***@gmail.com`), and address snippet so no full PII leaks on lookup.
   - **Cloudflare Turnstile server-side verification hook** (`verifyTurnstile`): activates automatically once `TURNSTILE_SECRET_KEY` is added in Cloudflare Pages env vars.

2. **Anti-Bot Storefront Protection (`index.html`, `style.css`, `ui-enhancements.js`)**
   - Invisible **honeypot field (`name="website"`)** in both `#checkoutForm` and `#ppReviewForm` silently traps and drops spam bots.
   - **60-second duplicate-order cooldown** blocks rapid double-submits / order-flood bots.
   - **Optional Turnstile widget slot** auto-loads once `turnstileSiteKey` is added to `config.js`.

3. **Strict Content-Security-Policy (`_headers`)**
   - Removed `'unsafe-inline'` from `script-src` on `/`, `/index.html`, `/admin*`, and `/erp*` (audited: zero inline scripts or event handlers).
   - Added `frame-ancestors 'none'` and `X-Robots-Tag: noindex, nofollow` on `/admin*` and `/erp*`.
   - Added HSTS (`max-age=31536000; includeSubDomains; preload`), `Permissions-Policy`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`.

4. **XSS & Link Audit Results**
   - `app.js`: All `innerHTML` outputs use `safe(...)` escaping.
   - `account.js` & `admin.js`: Both include `esc()` escaping helpers.
   - External `target="_blank"` links across HTML pages hardened with `rel="noopener noreferrer"`.

## 5-Minute Cloudflare Dashboard Setup (Recommended)
1. **Free Turnstile CAPTCHA**: Cloudflare Dashboard → Turnstile → Add Site (`gadgethobe.com`) → copy **Secret Key** to Cloudflare Pages env var `TURNSTILE_SECRET_KEY` and **Site Key** to `config.js` (`turnstileSiteKey`).
2. **Free Zero Trust Access for Admin/ERP**: Cloudflare Zero Trust → Access → Applications → Add self-hosted apps for `/admin*`, `/erp*`, and `/api/pathao` restricted to your own email (OTP login wall before the page even loads!).
3. **WAF Rate Limiting Rule**: Security → WAF → Rate limiting rules → block/challenge `/api/*` at >20 requests per 10s per IP.
4. **SSL/TLS & Edge**: Set SSL to **Full (strict)**, enable **Always Use HTTPS**, **Bot Fight Mode**, and **DNSSEC**.
5. **Supabase & GitHub**: Confirm `supabase/mfa-aal-enforcement.sql` is applied in Supabase + turn on **Secret Scanning** & **Dependabot** in GitHub repo settings.
