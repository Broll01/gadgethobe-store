// Guest order tracking for Gadgethobe storefront.
// Calls the Supabase RPC track_order(p_order_number, p_phone) which runs
// security-definer server-side, verifies order_number + phone match, and
// returns jsonb { ok, order, history, error }. Uses the public publishable
// key (same one shipped in config.js for browser use — safe to embed; it
// only grants anon access, and the RPC decides what anon may see).
// No service-role key, no env var required.
// Optional env overrides: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.
// If the RPC is not installed yet: { ok:false, configured:false } and the
// account page falls back to the existing guest_order_lookup RPC.

const DEFAULT_SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const orderNumber = String(body?.order_number || "").trim().toUpperCase();
  const phone = String(body?.phone || "").trim();
  if (orderNumber.length < 10 || !/^01\d{9}$/.test(phone)) {
    return json({ ok: false, error: "Enter your order number and 11-digit phone number." }, 400);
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
    return json({ ok: false, error: "Tracking failed. Please try again.", detail: "network" }, 502);
  }
  if (!res.ok) {
    // 404 / PGRST202 = RPC not installed yet -> account page RPC fallback.
    if (res.status === 404) {
      return json({ ok: false, configured: false, error: "Live tracking is not configured yet." }, 503);
    }
    return json({ ok: false, error: "Tracking failed. Please try again.", detail: res.status }, 502);
  }
  let data = await res.json().catch(() => null);
  if (Array.isArray(data)) data = data[0];
  if (!data || typeof data !== "object") {
    return json({ ok: false, error: "Tracking failed. Please try again.", detail: "bad_response" }, 502);
  }
  if (!data.ok || !data.order) {
    return json({ ok: false, configured: true, error: data.error || "No order found with that number + phone." }, 404);
  }
  const { id, ...safeOrder } = data.order;
  const history = Array.isArray(data.history) ? data.history : [];
  const due = data.due != null
    ? Math.max(0, Number(data.due) || 0)
    : Math.max(0, Number(safeOrder.total || 0) - Number(safeOrder.total_paid || 0));
  return json({ ok: true, configured: true, order: safeOrder, history, due });
}
