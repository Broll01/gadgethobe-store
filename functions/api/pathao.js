import { isAllowedOrigin, clientIp, checkRateLimit, jsonResponse } from "./_security.js";

// Pathao Courier automation proxy for Gadgethobe ERP.
// Secrets come ONLY from Cloudflare Pages env vars:
//   PATHAO_CLIENT_ID, PATHAO_CLIENT_SECRET, PATHAO_USERNAME, PATHAO_PASSWORD
//   PATHAO_STORE_ID (optional), PATHAO_BASE_URL (optional)
// Caller must send a Supabase access token (Authorization: Bearer <token>)
// belonging to a profile with role admin/supervisor/agent.
// Supabase URL + anon/publishable key below are public (same as config.js).

const SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";

let tokenCache = { token: null, expiresAt: 0 };

const json = (obj, status = 200, extra = {}) => jsonResponse(obj, status, extra);

async function verifyCaller(request) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
  });
  if (!uRes.ok) return null;
  const user = await uRes.json().catch(() => null);
  if (!user?.id) return null;
  let rows = [];
  for (const sel of ["role,permissions,is_active", "role"]) {
    const pRes = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=${sel}`,
      { headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } }
    );
    if (pRes.ok) { rows = await pRes.json().catch(() => []); break; }
  }
  const prof = rows?.[0];
  const role = prof?.role;
  if (!["super_admin", "admin", "manager", "supervisor", "agent", "inventory"].includes(role)) return null;
  if (prof.is_active === false) return null;
  const canBook = role === "super_admin" || role === "admin" || prof.permissions?.["orders.pathao_book"] === true
    || (!prof.permissions && ["manager", "supervisor", "inventory"].includes(role));
  return { id: user.id, email: user.email, role, canBook };
}

async function pathaoToken(env, base) {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) return tokenCache.token;
  const res = await fetch(`${base}/aladdin/api/v1/issue-token`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      client_id: env.PATHAO_CLIENT_ID,
      client_secret: env.PATHAO_CLIENT_SECRET,
      username: env.PATHAO_USERNAME,
      password: env.PATHAO_PASSWORD,
      grant_type: "password",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error(data.message || "Pathao authentication failed");
    err.status = res.status || 502;
    throw err;
  }
  const ttl = Number(data.expires_in || 3600);
  tokenCache = { token: data.access_token, expiresAt: Date.now() + Math.max(60, ttl - 120) * 1000 };
  return tokenCache.token;
}

async function fetchStores(env, base, token) {
  const res = await fetch(`${base}/aladdin/api/v1/stores`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  const stores = data?.data?.data || data?.data || [];
  return { ok: res.ok, stores: Array.isArray(stores) ? stores : [], message: data.message };
}

// Booking/price need a store_id. Use PATHAO_STORE_ID when set; otherwise
// auto-select when the merchant has exactly one active store, so the
// four credential env vars alone are enough for a single-store merchant.
async function resolveStoreId(env, base, token, supplied) {
  if (supplied) return Number(supplied);
  if (env.PATHAO_STORE_ID) return Number(env.PATHAO_STORE_ID);
  const { ok, stores, message } = await fetchStores(env, base, token);
  if (!ok) {
    const err = new Error(message || "Could not load Pathao stores");
    err.status = 502;
    throw err;
  }
  const active = stores.filter(s => s.is_active === undefined || s.is_active);
  const usable = active.length ? active : stores;
  if (usable.length === 1) return Number(usable[0].store_id);
  const names = usable.map(s => `${s.store_name || "Store"} (${s.store_id})`).join(", ");
  const err = new Error(
    usable.length
      ? `Multiple Pathao stores found — set PATHAO_STORE_ID in Cloudflare to one of: ${names}`
      : "No Pathao store found for this merchant account — create a store in the Pathao merchant panel first"
  );
  err.status = 400;
  throw err;
}

export async function onRequestPost({ request, env }) {
  if (!isAllowedOrigin(request)) {
    return json({ ok: false, error: "Forbidden origin." }, 403);
  }
  const rl = checkRateLimit(`pathao:${clientIp(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return json({ ok: false, error: "Rate limit exceeded." }, 429, { "retry-after": String(rl.retryAfter) });
  }
  const caller = await verifyCaller(request);
  if (!caller) return json({ ok: false, error: "Unauthorized" }, 401);
  // Booking is inventory work: agents cannot book on Pathao.
  const peek = await request.clone().json().catch(() => ({}));
  if (peek.action === "create" && !caller.canBook) {
    return json({ ok: false, error: "Pathao booking is for inventory / supervisor / admin only." }, 403);
  }

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  const action = body.action;

  const configured = Boolean(
    env.PATHAO_CLIENT_ID && env.PATHAO_CLIENT_SECRET && env.PATHAO_USERNAME && env.PATHAO_PASSWORD
  );
  if (action === "ping") {
    if (!configured) return json({ ok: true, configured: false, stores: 0 });
    try {
      const base = (env.PATHAO_BASE_URL || "https://api-hermes.pathao.com").replace(/\/$/, "");
      const token = await pathaoToken(env, base);
      const { ok, stores, message } = await fetchStores(env, base, token);
      const active = stores.filter(s => s.is_active === undefined || s.is_active);
      const autoStore = !env.PATHAO_STORE_ID && active.length === 1 ? active[0].store_id : null;
      return json({ ok, configured: true, stores: stores.length,
                    store_id: env.PATHAO_STORE_ID || autoStore,
                    store_name: (stores.find(s => String(s.store_id) === String(env.PATHAO_STORE_ID || autoStore)) || {}).store_name || null,
                    error: ok ? undefined : (message || "Pathao error") });
    } catch (e) {
      return json({ ok: false, configured: true, stores: 0, error: e.message }, e.status || 502);
    }
  }
  if (!configured) {
    return json({ ok: false, configured: false, error: "Pathao API credentials not configured" }, 503);
  }

  const base = (env.PATHAO_BASE_URL || "https://api-hermes.pathao.com").replace(/\/$/, "");
  let storeId = body.store_id || (env.PATHAO_STORE_ID ? Number(env.PATHAO_STORE_ID) : undefined);

  const routes = {
    stores: () => ["GET", "/aladdin/api/v1/stores"],
    cities: () => ["GET", "/aladdin/api/v1/city-list"],
    zones: () => ["GET", `/aladdin/api/v1/cities/${encodeURIComponent(body.city_id)}/zone-list`],
    areas: () => ["GET", `/aladdin/api/v1/zones/${encodeURIComponent(body.zone_id)}/area-list`],
    price: () => ["POST", "/aladdin/api/v1/merchant/price-plan", {
      store_id: storeId, item_type: body.item_type ?? 2, delivery_type: body.delivery_type ?? 48,
      item_weight: body.item_weight ?? 0.5, recipient_city: body.recipient_city, recipient_zone: body.recipient_zone,
    }],
    create: () => ["POST", "/aladdin/api/v1/orders", {
      store_id: storeId,
      merchant_order_id: body.merchant_order_id,
      recipient_name: body.recipient_name,
      recipient_phone: body.recipient_phone,
      recipient_address: body.recipient_address,
      recipient_city: body.recipient_city,
      recipient_zone: body.recipient_zone,
      recipient_area: body.recipient_area,
      delivery_type: body.delivery_type ?? 48,
      item_type: body.item_type ?? 2,
      special_instruction: body.special_instruction || "",
      item_quantity: body.item_quantity ?? 1,
      item_weight: body.item_weight ?? 0.5,
      amount_to_collect: body.amount_to_collect ?? 0,
      item_description: body.item_description || "",
    }],
    info: () => ["GET", `/aladdin/api/v1/orders/${encodeURIComponent(body.consignment_id)}/info`],
    status: () => ["GET", `/aladdin/api/v1/orders/${encodeURIComponent(body.consignment_id)}/info`],
  };

  if (!routes[action]) return json({ ok: false, error: "Unknown action" }, 400);
  if ((action === "info" || action === "status") && !body.consignment_id) {
    return json({ ok: false, error: "consignment_id required" }, 400);
  }

  try {
    const token = await pathaoToken(env, base);
    if ((action === "create" || action === "price") && !storeId) {
      storeId = await resolveStoreId(env, base, token, body.store_id);
    }
    const [method, path, payload] = routes[action]();
    const res = await fetch(base + path, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        ...(payload ? { "content-type": "application/json" } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return json({ ok: false, configured: true, status: res.status,
                    error: data.message || "Pathao API error", errors: data.errors || undefined }, res.status);
    }
    if (action === "status") {
      const d = data.data || {};
      return json({ ok: true, configured: true, consignment_id: d.consignment_id || body.consignment_id,
                    order_status: d.order_status || d.status || null, data: d });
    }
    return json({ ok: true, configured: true, ...data });
  } catch (e) {
    return json({ ok: false, configured: true, error: e.message || "Pathao request failed" }, e.status || 502);
  }
}

export async function onRequestGet() {
  return json({ ok: false, error: "POST only" }, 405);
}
