// Coupon validation for Gadgethobe storefront checkout.
// Reads public.coupons (staff-only RLS) with the Supabase service-role key,
// which must ONLY exist as a Cloudflare Pages env var:
//   SUPABASE_SERVICE_ROLE_KEY
// Optional: SUPABASE_URL (defaults to the public project URL from config.js).
// Without the env var this returns { ok:false, configured:false } and the
// storefront hides coupon failures gracefully. No secret is in this file.

const DEFAULT_SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

// Supabase keys come in two formats: legacy JWT (eyJ...) and new
// sb_secret_... . Only JWTs belong in Authorization: Bearer; sending an
// sb_secret_ key as Bearer makes PostgREST reject the request. The apikey
// header works for both. Whitespace is stripped in case the env var was
// pasted with a trailing newline (an invalid header value crashes fetch).
function supabaseHeaders(rawKey) {
  const key = String(rawKey || "").replace(/\s+/g, "");
  const headers = { apikey: key };
  if (key.startsWith("eyJ")) headers.authorization = `Bearer ${key}`;
  return headers;
}

function computeDiscount(coupon, subtotal) {
  const sub = Math.max(0, Number(subtotal) || 0);
  let discount = coupon.discount_type === "percent"
    ? Math.floor(sub * Number(coupon.discount_value || 0) / 100)
    : Number(coupon.discount_value || 0);
  if (coupon.max_discount != null && Number(coupon.max_discount) > 0) {
    discount = Math.min(discount, Number(coupon.max_discount));
  }
  return Math.max(0, Math.min(discount, sub));
}

export async function onRequestPost({ request, env }) {
  if (!String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim()) {
    return json({ ok: false, configured: false, error: "Coupon service is not configured yet." }, 503);
  }
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const code = String(body?.code || "").trim().toUpperCase();
  const subtotal = Number(body?.subtotal) || 0;
  if (!code || code.length > 40) return json({ ok: false, error: "Enter a coupon code." }, 400);
  if (subtotal <= 0) return json({ ok: false, error: "Your cart is empty." }, 400);

  const base = String(env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/$/, "");
  let res;
  try {
    res = await fetch(
      `${base}/rest/v1/coupons?code=ilike.${encodeURIComponent(code)}&select=*&limit=1`,
      { headers: supabaseHeaders(env.SUPABASE_SERVICE_ROLE_KEY) }
    );
  } catch {
    return json({ ok: false, error: "Coupon check failed. Please try again.", detail: "network" }, 502);
  }
  if (!res.ok) return json({ ok: false, error: "Coupon check failed. Please try again.", detail: res.status }, 502);
  const rows = await res.json().catch(() => []);
  const coupon = rows?.[0];
  if (!coupon || coupon.active === false) return json({ ok: false, error: "This coupon is not valid." });
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date(new Date().toDateString())) {
    return json({ ok: false, error: "This coupon has expired." });
  }
  if (coupon.usage_limit != null && Number(coupon.used_count || 0) >= Number(coupon.usage_limit)) {
    return json({ ok: false, error: "This coupon has reached its usage limit." });
  }
  if (subtotal < Number(coupon.min_order || 0)) {
    return json({ ok: false, error: `This coupon needs a minimum order of ৳${Number(coupon.min_order).toLocaleString("en-BD")}.` });
  }
  const discount = computeDiscount(coupon, subtotal);
  if (discount <= 0) return json({ ok: false, error: "This coupon gives no discount on this cart." });
  return json({ ok: true, configured: true, code: coupon.code, discount, subtotal, total_after_discount: subtotal - discount });
}
