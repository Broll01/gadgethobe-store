// Coupon validation for Gadgethobe storefront checkout.
// Calls the Supabase RPC validate_coupon(p_code, p_subtotal) which runs
// security-definer server-side and returns jsonb { ok, code, discount, error }.
// Uses the public publishable key (same one shipped in config.js for browser
// use — safe to embed; it only grants anon access, and the RPC decides what
// anon may see). No service-role key, no env var required.
// Optional env overrides: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.
// If the RPC is not installed yet, returns { ok:false, configured:false }
// so the storefront shows "Coupons are not active yet."

const DEFAULT_SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const code = String(body?.code || "").trim().toUpperCase();
  const subtotal = Number(body?.subtotal) || 0;
  if (!code || code.length > 40) return json({ ok: false, error: "Enter a coupon code." }, 400);
  if (subtotal <= 0) return json({ ok: false, error: "Your cart is empty." }, 400);

  const base = String(env?.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/$/, "");
  const key = String(env?.SUPABASE_PUBLISHABLE_KEY || env?.SUPABASE_ANON_KEY || DEFAULT_PUBLISHABLE_KEY).replace(/\s+/g, "");
  let res;
  try {
    res = await fetch(`${base}/rest/v1/rpc/validate_coupon`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify({ p_code: code, p_subtotal: subtotal }),
    });
  } catch {
    return json({ ok: false, error: "Coupon check failed. Please try again.", detail: "network" }, 502);
  }
  if (!res.ok) {
    // 404 / PGRST202 = RPC not installed yet -> graceful "not active" state.
    if (res.status === 404) {
      return json({ ok: false, configured: false, error: "Coupon service is not configured yet." }, 503);
    }
    return json({ ok: false, error: "Coupon check failed. Please try again.", detail: res.status }, 502);
  }
  let data = await res.json().catch(() => null);
  if (Array.isArray(data)) data = data[0];
  if (!data || typeof data !== "object") {
    return json({ ok: false, error: "Coupon check failed. Please try again.", detail: "bad_response" }, 502);
  }
  if (!data.ok) return json({ ok: false, configured: true, error: data.error || "This coupon is not valid." });
  const discount = Math.max(0, Math.min(Number(data.discount) || 0, subtotal));
  if (discount <= 0) return json({ ok: false, configured: true, error: "This coupon gives no discount on this cart." });
  return json({
    ok: true, configured: true, code: data.code || code, discount,
    subtotal, total_after_discount: subtotal - discount,
  });
}
