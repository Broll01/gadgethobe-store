// Guest order tracking for Gadgethobe storefront.
// Verifies order_number + phone match, then returns status, timeline
// (order_history), courier/consignment and due. Reads with the Supabase
// service-role key from Cloudflare Pages env only:
//   SUPABASE_SERVICE_ROLE_KEY   (optional SUPABASE_URL)
// Without it: { ok:false, configured:false } and the account page falls
// back to the existing guest_order_lookup RPC. No secret is in this file.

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

export async function onRequestPost({ request, env }) {
  if (!String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim()) {
    return json({ ok: false, configured: false, error: "Live tracking is not configured yet." }, 503);
  }
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const orderNumber = String(body?.order_number || "").trim().toUpperCase();
  const phone = String(body?.phone || "").trim();
  if (orderNumber.length < 10 || !/^01\d{9}$/.test(phone)) {
    return json({ ok: false, error: "Enter your order number and 11-digit phone number." }, 400);
  }

  const base = String(env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/$/, "");
  const headers = supabaseHeaders(env.SUPABASE_SERVICE_ROLE_KEY);
  const cols = "id,order_number,customer_name,phone,address,items,subtotal,delivery_area,delivery_charge,discount,coupon,total,total_paid,payment_method,payment_status,status,sub_status,courier,courier_status,consignment_id,created_at";
  let res;
  try {
    res = await fetch(
      `${base}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}&phone=eq.${encodeURIComponent(phone)}&select=${cols}&limit=1`,
      { headers }
    );
  } catch {
    return json({ ok: false, error: "Tracking failed. Please try again.", detail: "network" }, 502);
  }
  if (!res.ok) return json({ ok: false, error: "Tracking failed. Please try again.", detail: res.status }, 502);
  const rows = await res.json().catch(() => []);
  const order = rows?.[0];
  if (!order) return json({ ok: false, error: "No order found with that number + phone." }, 404);

  let history = [];
  try {
    const hRes = await fetch(
      `${base}/rest/v1/order_history?order_id=eq.${order.id}&select=status,sub_status,note,created_at&order=created_at.asc&limit=100`,
      { headers }
    );
    if (hRes.ok) history = await hRes.json().catch(() => []);
  } catch { /* timeline is best-effort */ }

  const { id, ...safeOrder } = order;
  return json({
    ok: true, configured: true, order: safeOrder, history,
    due: Math.max(0, Number(order.total || 0) - Number(order.total_paid || 0)),
  });
}
