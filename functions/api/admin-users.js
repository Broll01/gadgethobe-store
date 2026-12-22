import { isAllowedOrigin, clientIp, checkRateLimit, jsonResponse } from "./_security.js";

// Team & Access administration. Service role key lives ONLY in Cloudflare
// Pages env (SUPABASE_SERVICE_ROLE_KEY, added by owner). Caller must hold
// users.invite / users.permissions (admin role always qualifies) and, when
// their profile require_2fa is on, present an aal2 session.
const SUPABASE_URL = "https://lrwydvlilwrqlsflrvxf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ChfiKadNcHbDGy70Edyf8g_XL4N5QfQ";
const ROLES = ["admin", "manager", "supervisor", "agent", "inventory", "developer", "viewer"];

const json = (obj, status = 200) => jsonResponse(obj, status);
// New Supabase secret keys (sb_secret_...) are not JWTs: they go ONLY in the
// apikey header. Legacy service_role JWTs (eyJ...) also need Bearer auth.
const svcHeaders = key => ({
  apikey: key,
  ...(String(key || "").startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
  "content-type": "application/json",
});

async function callerProfile(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: "no-token" };
  const uRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
  });
  if (!uRes.ok) return { error: `user-fetch-${uRes.status}` };
  const user = await uRes.json().catch(() => null);
  if (!user?.id) return { error: "user-no-id" };
  let aal = "aal1";
  try { aal = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"; } catch {}
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const pRes = await fetch(
    `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,email,role,permissions,is_active,require_2fa`,
    { headers: svcHeaders(key) });
  if (!pRes.ok) return { error: `profile-fetch-${pRes.status}` };
  const rows = await pRes.json().catch(() => []);
  const profile = rows?.[0];
  if (!profile) return { error: "profile-not-found" };
  if (profile.is_active === false) return { error: "profile-inactive" };
  return { user, profile, aal };
}
const can = (profile, key) =>
  profile.role === "admin" || profile.permissions?.[key] === true;

async function audit(env, actor, target, action, oldV, newV) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/permission_changes`, {
      method: "POST", headers: { ...svcHeaders(env.SUPABASE_SERVICE_ROLE_KEY), prefer: "return=minimal" },
      body: JSON.stringify({ actor_id: actor, target_id: target, action, old_value: oldV, new_value: newV }),
    });
  } catch {}
}
async function patchProfile(env, id, patch) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...svcHeaders(env.SUPABASE_SERVICE_ROLE_KEY), prefer: "return=representation" },
    body: JSON.stringify(patch),
  });
  const rows = await res.json().catch(() => []);
  if (!res.ok) throw new Error(rows?.message || "Profile update failed — is team-access-permissions.sql applied?");
  if (!rows?.[0]) throw new Error("Profile update matched no row (RLS/grant). Check service_role grants on profiles.");
  return rows[0];
}
async function fetchRolePresets(env) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/role_presets?select=role,permissions,require_2fa,updated_at`,
    { headers: svcHeaders(env.SUPABASE_SERVICE_ROLE_KEY) });
  if (!res.ok) return null; // table missing -> built-in fallback
  const rows = await res.json().catch(() => []);
  return Object.fromEntries((rows||[]).map(r => [r.role, { permissions: cleanPerms(r.permissions), require_2fa: Boolean(r.require_2fa), updated_at: r.updated_at }]));
}
const cleanPerms = p => {
  const out = {};
  if (p && typeof p === "object") for (const [k, v] of Object.entries(p)) if (v === true && /^[a-z]+\.[a-z_]+$/.test(k)) out[k] = true;
  return out;
};

export async function onRequestPost({ request, env }) {
  if (!isAllowedOrigin(request)) return json({ ok: false, error: "Forbidden origin." }, 403);
  const rl = checkRateLimit(`admin-users:${clientIp(request)}`, 30, 60_000);
  if (!rl.allowed) return json({ ok: false, error: "Rate limit exceeded." }, 429);
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY is not set in Cloudflare Pages env yet." }, 503);
  }
  const caller = await callerProfile(request, env);
  if (!caller || caller.error) {
    return json({ ok: false, error: `Unauthorized (${caller?.error || "unknown"}). Sign in again; if it persists, check team-access-permissions.sql is applied and SUPABASE_SERVICE_ROLE_KEY is the Supabase Secret key.` }, 401);
  }
  const { profile, aal } = caller;
  if (profile.require_2fa && aal !== "aal2") {
    return json({ ok: false, error: "2FA verification required for your account. Sign in again with your authenticator code." }, 403);
  }
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid JSON" }, 400); }
  const action = body.action;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    if (action === "list") {
      if (!can(profile, "users.invite") && !can(profile, "users.permissions"))
        return json({ ok: false, error: "No permission to view team." }, 403);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?role=neq.customer&select=id,email,role,permissions,is_active,require_2fa&order=created_at.asc`,
        { headers: svcHeaders(key) });
      const rows = await res.json().catch(() => []);
      if (!res.ok) throw new Error(rows?.message || "List failed — is team-access-permissions.sql applied?");
      // Fill missing emails from Auth admin list.
      const aRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=200`, { headers: svcHeaders(key) });
      const aData = await aRes.json().catch(() => ({}));
      const emailById = Object.fromEntries((aData.users || []).map(u => [u.id, u.email]));
      return json({ ok: true, users: rows.map(r => ({ ...r, email: r.email || emailById[r.id] || "" })) });
    }
    if (action === "get_presets") {
      if (!can(profile, "users.invite") && !can(profile, "users.permissions"))
        return json({ ok: false, error: "No permission to view team." }, 403);
      const presets = await fetchRolePresets(env);
      return json({ ok: true, presets: presets || {}, table_missing: presets === null });
    }
    if (action === "save_preset") {
      if (!can(profile, "users.permissions"))
        return json({ ok: false, error: "No users.permissions permission." }, 403);
      const role = ROLES.includes(body.role) ? body.role : null;
      if (!role) return json({ ok: false, error: "Valid role required." }, 400);
      if (role === "admin" && profile.role !== "admin")
        return json({ ok: false, error: "Only the owner admin can save the admin preset." }, 403);
      const row = { role, permissions: cleanPerms(body.permissions),
        require_2fa: Boolean(body.require_2fa), updated_at: new Date().toISOString() };
      const res = await fetch(`${SUPABASE_URL}/rest/v1/role_presets?on_conflict=role`, {
        method: "POST",
        headers: { ...svcHeaders(key), prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(row),
      });
      const rows = await res.json().catch(() => []);
      if (!res.ok || !rows?.[0])
        return json({ ok: false, error: "Could not save role default — apply supabase/role-presets.sql in Supabase first." }, 500);
      await audit(env, profile.id, null, "save_preset", null, row);
      return json({ ok: true, preset: rows[0] });
    }
    if (action === "delete") {
      if (!can(profile, "users.permissions"))
        return json({ ok: false, error: "No users.permissions permission." }, 403);
      const targetId = String(body.user_id || "");
      if (!targetId) return json({ ok: false, error: "user_id required." }, 400);
      if (targetId === profile.id)
        return json({ ok: false, error: "You cannot delete yourself." }, 400);
      const beforeRes = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=id,email,role,permissions,is_active,require_2fa`,
        { headers: svcHeaders(key) });
      const before = (await beforeRes.json().catch(() => []))?.[0] || null;
      if (!before) return json({ ok: false, error: "User not found." }, 404);
      if (before.role === "admin")
        return json({ ok: false, error: "Owner admin cannot be deleted." }, 403);
      await audit(env, profile.id, targetId, "delete", before, null);
      const aRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(targetId)}`, {
        method: "DELETE", headers: svcHeaders(key),
      });
      if (!aRes.ok && aRes.status !== 404) {
        const aData = await aRes.json().catch(() => ({}));
        throw new Error(aData.msg || aData.message || `Auth user delete failed (${aRes.status}).`);
      }
      const pRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}`, {
        method: "DELETE", headers: { ...svcHeaders(key), prefer: "return=minimal" },
      });
      if (!pRes.ok) throw new Error(`Profile delete failed (${pRes.status}). Auth user already deleted.`);
      return json({ ok: true, deleted: before.email || targetId,
        note: "Also remove this email from the Cloudflare Zero Trust allowlist manually." });
    }
    if (action === "invite") {
      if (!can(profile, "users.invite")) return json({ ok: false, error: "No users.invite permission." }, 403);
      const email = String(body.email || "").trim().toLowerCase();
      const role = ROLES.includes(body.role) ? body.role : "agent";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Valid email required." }, 400);
      if (role === "admin" && profile.role !== "admin")
        return json({ ok: false, error: "Only the owner admin can invite another admin." }, 403);
      const redirectTo = encodeURIComponent("https://gadgethobe.com/accept-invite.html");
      const res = await fetch(`${SUPABASE_URL}/auth/v1/invite?redirect_to=${redirectTo}`, {
        method: "POST", headers: svcHeaders(key),
        body: JSON.stringify({ email, data: { role } }),
      });
      let invited = await res.json().catch(() => ({}));
      if (!res.ok || !invited.id) {
        // Existing user (e.g. first invite link expired): find them and send a
        // password-set (recovery) email landing on the same accept page.
        const aRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=200`, { headers: svcHeaders(key) });
        const aData = await aRes.json().catch(() => ({}));
        const existing = (aData.users || []).find(u => (u.email || "").toLowerCase() === email);
        if (!existing) throw new Error(invited.msg || invited.message || "Invite failed.");
        const rRes = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${redirectTo}`, {
          method: "POST", headers: svcHeaders(key), body: JSON.stringify({ email }),
        });
        if (!rRes.ok) throw new Error("User exists but re-invite email failed. Delete the user in Supabase Auth and invite again.");
        invited = existing;
      }
      const savedPresets = await fetchRolePresets(env);
      const savedPreset = savedPresets?.[role] || null;
      const providedPerms = cleanPerms(body.permissions);
      const patch = { email, role,
        permissions: Object.keys(providedPerms).length ? providedPerms : (savedPreset?.permissions || {}),
        require_2fa: body.require_2fa === undefined || body.require_2fa === null
          ? Boolean(savedPreset?.require_2fa) : Boolean(body.require_2fa),
        is_active: true };
      // Assign profile explicitly: PATCH existing row (trigger creates it as
      // customer), INSERT if missing, then verify. PostgREST upsert without
      // on_conflict silently no-opped here, leaving role=customer.
      let saved = null;
      const pRes2 = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(invited.id)}`, {
        method: "PATCH",
        headers: { ...svcHeaders(key), prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
      const pRows = await pRes2.json().catch(() => []);
      if (pRes2.ok && pRows?.[0]) saved = pRows[0];
      else if (pRes2.ok) {
        const iRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
          method: "POST",
          headers: { ...svcHeaders(key), prefer: "return=representation" },
          body: JSON.stringify({ id: invited.id, ...patch }),
        });
        const iRows = await iRes.json().catch(() => []);
        if (!iRes.ok || !iRows?.[0]) throw new Error(iRows?.message || "Profile insert failed.");
        saved = iRows[0];
      } else throw new Error(pRows?.message || `Profile save failed (${pRes2.status}).`);
      const vRes = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(invited.id)}&select=id,email,role,permissions,is_active,require_2fa`,
        { headers: svcHeaders(key) });
      const verified = (await vRes.json().catch(() => []))?.[0];
      if (!verified || verified.role !== role || verified.email !== email ||
          Object.keys(verified.permissions || {}).length !== Object.keys(patch.permissions).length)
        throw new Error(`Invite sent but profile assignment did not persist (role=${verified?.role || "missing"}). Check profiles grants for service_role, then invite again.`);
      await audit(env, profile.id, invited.id, "invite", null, patch);
      return json({ ok: true, user_id: invited.id, user: verified });
    }
    if (["update", "deactivate", "reactivate"].includes(action)) {
      if (!can(profile, "users.permissions"))
        return json({ ok: false, error: "No users.permissions permission." }, 403);
      const targetId = String(body.user_id || "");
      if (!targetId) return json({ ok: false, error: "user_id required." }, 400);
      if (targetId === profile.id && action !== "update")
        return json({ ok: false, error: "You cannot deactivate yourself." }, 400);
      const beforeRes = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=id,email,role,permissions,is_active,require_2fa`,
        { headers: svcHeaders(key) });
      const before = (await beforeRes.json().catch(() => []))?.[0] || null;
      if (!before) return json({ ok: false, error: "User not found." }, 404);
      if (before.role === "admin" && profile.role !== "admin")
        return json({ ok: false, error: "Only the owner admin can change an admin." }, 403);
      let patch;
      if (action === "update") {
        patch = { role: ROLES.includes(body.role) ? body.role : before.role,
          permissions: cleanPerms(body.permissions), require_2fa: Boolean(body.require_2fa) };
        if (patch.role === "admin" && profile.role !== "admin")
          return json({ ok: false, error: "Only the owner admin can grant admin." }, 403);
        if (targetId === profile.id && patch.role !== before.role)
          return json({ ok: false, error: "You cannot change your own role (lockout protection). Ask another admin." }, 400);
      } else {
        patch = { is_active: action === "reactivate" };
        // Ban/unban in Auth so deactivated users cannot sign in at all.
        await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(targetId)}`, {
          method: "PUT", headers: svcHeaders(key),
          body: JSON.stringify({ ban_duration: action === "deactivate" ? "876000h" : "none" }),
        });
      }
      let after = await patchProfile(env, targetId, patch);
      if (action === "update") {
        // Re-read and verify persistence before claiming success.
        const vRes = await fetch(
          `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=id,email,role,permissions,is_active,require_2fa`,
          { headers: svcHeaders(key) });
        const verified = (await vRes.json().catch(() => []))?.[0];
        if (!verified || verified.role !== patch.role ||
            Object.keys(verified.permissions || {}).length !== Object.keys(patch.permissions).length ||
            Boolean(verified.require_2fa) !== patch.require_2fa)
          return json({ ok: false, error: "Save did not persist in database. Check profiles grants/RLS for service_role." }, 500);
        after = verified;
      }
      await audit(env, profile.id, targetId, action, before, patch);
      return json({ ok: true, user: after });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    return json({ ok: false, error: e.message || "Server error." }, 500);
  }
}
