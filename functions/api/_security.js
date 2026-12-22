// Shared security utilities for GadgetHobe Cloudflare Pages Functions.
// Provides: strict Origin checking, per-IP rate limiting (isolate best-effort),
// optional Cloudflare Turnstile verification, privacy masking, and safe JSON responses.

const ALLOWED_EXACT_ORIGINS = new Set([
  "https://gadgethobe.com",
  "https://www.gadgethobe.com",
  "http://localhost:8788",
  "http://127.0.0.1:8788",
]);

export function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  // Same-origin non-CORS requests or server-to-server checks may omit Origin
  if (!origin) return true;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  // Allow Cloudflare Pages preview deployments for this project
  try {
    const u = new URL(origin);
    if (u.protocol === "https:" && u.hostname.endsWith(".gadgethobe-store.pages.dev")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function clientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown"
  );
}

// Lightweight per-isolate sliding-window rate limiter.
// Pair this with a Cloudflare WAF Rate Limiting rule on /api/* for global enforcement.
const buckets = new Map();
export function checkRateLimit(bucketKey, maxRequests, windowMs) {
  const now = Date.now();
  const entry = buckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    // Keep memory bounded inside long-lived isolates
    if (buckets.size > 5000) buckets.clear();
    buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  if (entry.count >= maxRequests) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export async function verifyTurnstile(token, ip, env) {
  const secret = String(env?.TURNSTILE_SECRET_KEY || "").trim();
  // Not configured yet: allow request gracefully until owner enables Turnstile.
  if (!secret) return { ok: true, enforced: false };
  const cleanToken = String(token || "").trim();
  if (!cleanToken) {
    return { ok: false, enforced: true, error: "Please complete the security check." };
  }
  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", cleanToken);
    if (ip && ip !== "unknown") form.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const out = await res.json().catch(() => null);
    if (!out?.success) {
      // TEMP DIAGNOSTIC (remove once Turnstile verified working): surface
      // Cloudflare error-codes so the failure cause is visible. Codes are
      // not secrets (e.g. invalid-input-secret, timeout-or-duplicate).
      const codes = Array.isArray(out?.["error-codes"]) ? out["error-codes"] : [];
      if (codes.includes("timeout-or-duplicate")) {
        return { ok: false, enforced: true, error: "Security check expired or already used. Please wait for a fresh check, then try again. (code: timeout-or-duplicate)" };
      }
      const suffix = codes.length ? ` (code: ${codes.join(", ")})` : " (code: none returned)";
      return { ok: false, enforced: true, error: `Security check failed. Please try again.${suffix}` };
    }
    return { ok: true, enforced: true };
  } catch {
    return { ok: false, enforced: true, error: "Security verification unavailable. Please retry." };
  }
}

// Privacy masking helpers for public order tracking responses
export function maskPhone(phone) {
  const s = String(phone || "").replace(/\D/g, "");
  if (s.length < 7) return "***";
  return s.slice(0, 3) + "*****" + s.slice(-3);
}

export function maskEmail(email) {
  const s = String(email || "").trim();
  if (!s || !s.includes("@")) return "";
  const [user, domain] = s.split("@");
  const safeUser = user.length <= 2 ? user[0] + "*" : user.slice(0, 2) + "***";
  return `${safeUser}@${domain}`;
}

export function maskAddress(addr) {
  const s = String(addr || "").trim();
  if (!s) return "";
  if (s.length <= 10) return "Confirmed address";
  return "…" + s.slice(-Math.min(18, Math.floor(s.length / 2)));
}

export function jsonResponse(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate",
      "x-content-type-options": "nosniff",
      "vary": "Origin",
      ...extraHeaders,
    },
  });
}
