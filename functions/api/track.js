// Guest order tracking for Gadgethobe storefront.
// Hardened with Origin check, per-IP rate limiting, optional Turnstile verification,
// and PII masking so full phone/email/address are never exposed on lookup.
import {
  isAllowedOrigin,
  clientIp,
  checkRateLimit,
  verifyTurnstile,
  maskPhone,
  maskEmail,
  maskAddress,
  jsonResponse,
} from "./_security.js";

const DEFAULT_SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";

export async function onRequestPost({ request, env }) {
  if (!isAllowedOrigin(request)) {
    return jsonResponse({ ok: false, error: "Forbidden origin." }, 403);
  }
  const ip = clientIp(request);
  const rl = checkRateLimit(`track:${ip}`, 12, 60_000);
  if (!rl.allowed) {
    return jsonResponse(
      { ok: false, error: "Too many tracking attempts. Please wait a minute." },
      429,
      { "retry-after": String(rl.retryAfter) }
    );
  }

  let body;
  try { body = await request.json(); } catch { return jsonResponse({ ok: false, error: "Invalid request." }, 400); }

  const turnstile = await verifyTurnstile(body?.turnstile_token, ip, env);
  if (!turnstile.ok) {
    return jsonResponse({ ok: false, error: turnstile.error }, 403);
  }

  let orderNumber = String(body?.order_number || "").trim().toUpperCase().replace(/\s+/g, "");
  if (/^GH[DO][A-Z0-9]{4,}$/.test(orderNumber)) orderNumber = orderNumber.slice(0,3) + "-" + orderNumber.slice(3);
  const phone = String(body?.phone || "").trim();
  if (!/^[A-Z0-9-]{7,32}$/.test(orderNumber) || !/^01\d{9}$/.test(phone)) {
    return jsonResponse({ ok: false, error: "Enter your order number and 11-digit phone number." }, 400);
  }

  const base = String(env?.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/$/, "");
  const key = String(env?.SUPABASE_PUBLISHABLE_KEY || env?.SUPABASE_ANON_KEY || DEFAULT_PUBLISHABLE_KEY).replace(/\s+/g, "");
  let res;
  try {
    res = await fetch(`${base}/rest/v1/rpc/track_order`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify({ p_order_number: orderNumber, p_phone: phone }),
    });
  } catch {
    return jsonResponse({ ok: false, error: "Tracking failed. Please try again." }, 502);
  }
  if (!res.ok) {
    if (res.status === 404) {
      return jsonResponse({ ok: false, configured: false, error: "Live tracking is not configured yet." }, 503);
    }
    return jsonResponse({ ok: false, error: "Tracking failed. Please try again." }, 502);
  }
  let data = await res.json().catch(() => null);
  if (Array.isArray(data)) data = data[0];
  if (!data || typeof data !== "object") {
    return jsonResponse({ ok: false, error: "Tracking failed. Please try again." }, 502);
  }
  if (!data.ok || !data.order) {
    return jsonResponse({ ok: false, configured: true, error: data.error || "No order found with that number + phone." }, 404);
  }

  // Strip internal ID and mask sensitive PII fields before returning
  const { id, phone: rawPhone, email: rawEmail, address: rawAddress, ...restOrder } = data.order;
  const safeOrder = {
    ...restOrder,
    ...(rawPhone ? { phone: maskPhone(rawPhone) } : {}),
    ...(rawEmail ? { email: maskEmail(rawEmail) } : {}),
    ...(rawAddress ? { address: maskAddress(rawAddress) } : {}),
  };
  const rawHistory = Array.isArray(data.history) ? data.history : [];
  // Privacy: hide internal staff assignment notes from public tracking timeline
  const history = rawHistory
    .filter((h) => !/^assigned\s+to\b/i.test(String(h?.note || "").trim()))
    .map(({ note, ...rest }) => {
      const cleanNote = String(note || "").trim();
      return /assigned\s+to\b/i.test(cleanNote) ? rest : { ...rest, ...(cleanNote ? { note: cleanNote } : {}) };
    });
  const due = data.due != null
    ? Math.max(0, Number(data.due) || 0)
    : Math.max(0, Number(safeOrder.total || 0) - Number(safeOrder.total_paid || 0));
  return jsonResponse({ ok: true, configured: true, order: safeOrder, history, due });
}

export async function onRequestGet() {
  return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
}
