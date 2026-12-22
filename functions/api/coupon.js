// Coupon validation for Gadgethobe storefront checkout.
// Hardened with Origin check, per-IP rate limiting, strict code validation, and no-store headers.
import { isAllowedOrigin, clientIp, checkRateLimit, jsonResponse } from "./_security.js";

const DEFAULT_SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";

export async function onRequestPost({ request, env }) {
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ ok: false, error: "Forbidden origin." }, 403);
  }
  const ip = clientIp(request);
  const rl = checkRateLimit(`coupon:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return jsonResponse(
      { ok: false, error: "Too many coupon attempts. Please wait a minute." },
      429,
      { "retry-after": String(rl.retryAfter) }
    );
  }

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ ok: false, error: "Invalid request." }, 400); }

  const code = String(body?.code || "").trim().toUpperCase();
  const subtotal = Number(body?.subtotal) || 0;
  if (!code || !/^[A-Z0-9_-]{1,40}$/.test(code)) {
    return jsonResponse({ ok: false, error: "Enter a valid coupon code." }, 400);
  }
  if (subtotal <= 0 || subtotal > 1_000_000) {
    return jsonResponse({ ok: false, error: "Invalid cart subtotal." }, 400);
  }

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
    return jsonResponse({ ok: false, error: "Coupon check failed. Please try again." }, 502);
  }
  if (!res.ok) {
    if (res.status === 404) {
      return jsonResponse({ ok: false, configured: false, error: "Coupon service is not configured yet." }, 503);
    }
    return jsonResponse({ ok: false, error: "Coupon check failed. Please try again." }, 502);
  }
  let data = await res.json().catch(() => null);
  if (Array.isArray(data)) data = data[0];
  if (!data || typeof data !== "object") {
    return jsonResponse({ ok: false, error: "Coupon check failed. Please try again." }, 502);
  }
  if (!data.ok) return jsonResponse({ ok: false, configured: true, error: data.error || "This coupon is not valid." });
  const discount = Math.max(0, Math.min(Number(data.discount) || 0, subtotal));
  if (discount <= 0) return jsonResponse({ ok: false, configured: true, error: "This coupon gives no discount on this cart." });
  return jsonResponse({
    ok: true, configured: true, code: data.code || code, discount,
    subtotal, total_after_discount: subtotal - discount,
  });
}

export async function onRequestGet() {
  return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
}
