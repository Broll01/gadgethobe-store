// Shared Team & Access permission model for ERP + Admin panel.
// Permissions are stored on profiles.permissions (jsonb object of true values).
// Mahmud is the only Super Admin (role super_admin; legacy admin row with
// his email counts until DB migration). Nobody else can hold core team
// permissions (users.*) — stripped here and again server-side.
// Before the SQL migration is applied, fallback presets by role keep the
// current behaviour (admin/supervisor full, agent restricted).
export const PERM_GROUPS = [
  ["Panel access", [
    ["access.erp", "ERP panel access"], ["access.admin", "Admin panel access"],
  ]],
  ["ERP sidebar menu", [
    ["menu.dashboard", "Dashboard"], ["menu.orders", "Order Manage"],
    ["menu.inventory", "Inventory"], ["menu.purchases", "Purchases & Suppliers"],
    ["menu.warranty", "Warranty Claims"], ["menu.accounts", "Accounts"],
    ["menu.staff", "Sales Staff List"], ["menu.targets", "Agent Targets"],
    ["menu.calllog", "Call Log"], ["menu.backup", "Backup Export"],
    ["menu.coupons", "Coupons"], ["menu.notices", "Notice Board"],
    ["menu.abandoned", "Abandoned Carts"], ["menu.reviews", "Reviews"],
    ["menu.settings", "Settings"], ["menu.admin", "Product Admin"],
  ]],
  ["Orders", [
    ["orders.view", "View orders"], ["orders.create", "Create order"],
    ["orders.edit", "Edit order (agent: 30-min window)"], ["orders.delete", "Delete order"],
    ["orders.assign", "Assign staff"], ["orders.payment", "Take / edit payment"],
    ["orders.export", "Export orders CSV"], ["orders.pathao_book", "Book on Pathao (inventory)"],
    ["customers.view_contact", "See customer phone / address"],
  ]],
  ["Admin panel", [
    ["products.view", "View products"], ["products.create", "Add product"],
    ["products.edit", "Edit product"], ["products.delete", "Delete product"],
    ["products.cost_price", "See / edit cost price"],
  ]],
  ["Inventory & purchases", [
    ["inventory.view", "View inventory"], ["inventory.adjust", "Adjust stock"],
    ["purchases.view", "View purchases"], ["purchases.create", "Add purchase"],
    ["purchases.pay", "Mark purchase paid"], ["suppliers.manage", "Manage suppliers"],
    ["warranty.manage", "Manage warranty claims"],
  ]],
  ["Finance & reports", [
    ["accounts.view", "View accounts"], ["accounts.edit", "Edit accounts / expenses / cash"],
    ["reports.view", "View reports"], ["reports.export", "Export reports"],
  ]],
  ["Operations", [
    ["coupons.manage", "Manage coupons"], ["notices.publish", "Publish notices"],
    ["reviews.moderate", "Moderate reviews"], ["abandoned.view", "View abandoned carts"],
    ["targets.view", "View targets"], ["targets.edit", "Edit targets"],
    ["calllog.view", "View call log"], ["calllog.edit", "Edit call log"],
    ["staff.view", "View staff list"], ["staff.manage", "Manage staff list"],
  ]],
  ["Team & system", [
    ["users.invite", "Invite team members"], ["users.permissions", "Change roles / permissions / 2FA requirement"],
    ["settings.manage", "Manage settings"], ["backup.export", "Backup export"],
  ]],
];
export const ALL_PERMS = PERM_GROUPS.flatMap(([, items]) => items.map(([k]) => k));
const P = (...keys) => Object.fromEntries(keys.map(k => [k, true]));
export const OWNER_EMAIL = "mhoque.agl@gmail.com";
export const CORE_PERMS = ["users.invite", "users.permissions", "users.delete"];
export const isSuperAdmin = p => Boolean(p) && (p.role === "super_admin" ||
  (p.role === "admin" && String(p.email || "").toLowerCase() === OWNER_EMAIL));
export const isProtectedRow = u => isSuperAdmin(u) || u?.role === "admin";
export const roleLabel = u => isSuperAdmin(u) ? "Super Admin" :
  ({ admin: "Admin", manager: "Manager", supervisor: "Supervisor", agent: "Agent",
     inventory: "Inventory", developer: "Developer", viewer: "Viewer" }[u?.role] || u?.role || "");
export const PRESETS = {
  super_admin: { label: "Super Admin", perms: P(...ALL_PERMS) },
  manager: { label: "Manager", perms: P("access.erp","access.admin",...ALL_PERMS.filter(k => !["users.invite", "users.permissions", "backup.export", "products.delete", "orders.delete"].includes(k))) },
  supervisor: { label: "Supervisor", perms: P("access.erp","access.admin",...ALL_PERMS.filter(k => !["users.permissions", "users.invite", "backup.export", "products.delete"].includes(k))) },
  agent: { label: "Agent", perms: P(
    "access.erp",
    "menu.orders", "menu.dashboard", "menu.inventory", "menu.warranty", "menu.staff",
    "menu.targets", "menu.calllog", "menu.coupons", "menu.notices", "menu.abandoned",
    "menu.reviews", "menu.settings",
    "orders.view", "orders.create", "orders.edit", "orders.assign", "orders.payment",
    "customers.view_contact", "inventory.view", "warranty.manage",
    "targets.view", "calllog.view", "calllog.edit", "abandoned.view",
    "reviews.moderate", "staff.view") },
  inventory: { label: "Inventory", perms: P(
    "access.erp", "access.admin",
    "menu.orders", "menu.dashboard", "menu.inventory", "menu.purchases", "menu.warranty",
    "menu.settings", "menu.admin",
    "orders.view", "orders.edit", "orders.pathao_book", "customers.view_contact",
    "inventory.view", "inventory.adjust", "purchases.view", "purchases.create",
    "suppliers.manage", "warranty.manage", "products.view") },
  developer: { label: "Developer (limited)", perms: P(
    "access.erp", "access.admin",
    "menu.dashboard", "menu.admin", "menu.settings",
    "products.view", "products.create", "products.edit",
    "orders.view", "reports.view") },
  viewer: { label: "Viewer (read-only)", perms: P(
    "access.erp",
    "menu.dashboard", "menu.orders", "menu.inventory", "menu.settings",
    "orders.view", "inventory.view", "products.view", "reports.view") },
};
export function effectivePerms(profile) {
  if (!profile) return {};
  if (isSuperAdmin(profile)) return P(...ALL_PERMS);
  const cap = perms => Object.fromEntries(Object.entries(perms || {}).filter(([k, v]) => v && !CORE_PERMS.includes(k)));
  if (profile.role === "admin") return cap(P(...ALL_PERMS));
  const stored = profile.permissions && typeof profile.permissions === "object" ? profile.permissions : null;
  // Stored permissions are authoritative once saved — even when empty
  // (admin unticked everything). Only legacy manager/supervisor rows with
  // never-saved {} keep the preset fallback.
  if (stored && (Object.keys(stored).length || !["manager", "supervisor"].includes(profile.role))) return cap(stored);
  return cap((PRESETS[profile.role] || {}).perms || {});
}
export const makeCan = profile => {
  const perms = effectivePerms(profile);
  return key => Boolean(perms[key]);
};
export const maskPhone = v => { const s = String(v || ""); return s.length > 5 ? s.slice(0, 3) + "*****" + s.slice(-2) : "***"; };
export const maskAddress = v => v ? "••• (hidden)" : "";
// Agent order lock: 30 minutes after creation, or delivery in progress onward.
export const DELIVERY_LOCK_STATUSES = ["shipped", "delivered", "returned", "refunded"];
export function agentOrderLock(profile, order) {
  if (!profile || profile.role !== "agent" || !order) return null;
  if (DELIVERY_LOCK_STATUSES.includes(order.status)) return "Delivery is in progress — agent editing is locked. Ask a supervisor / admin.";
  const ageMin = (Date.now() - new Date(order.created_at).getTime()) / 60000;
  if (ageMin > 30) return "30-minute agent edit window is over — ask a supervisor / admin to edit this order or payment.";
  return null;
}
const esc = v => String(v ?? "").replace(/[&<>\"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Renders Team & Access UI into container. db = supabase client, can = permission fn.
// All mutations go through /api/admin-users (service role stays server-side).
export function renderTeamAccess(container, { db, can, toast }) {
  if (!can("users.invite") && !can("users.permissions")) { container.innerHTML = ""; return; }
  container.innerHTML = `
    <h3 style="margin:0 0 6px">👥 Team &amp; Access</h3>
    <p style="color:#6b7280;font-size:13px;margin:0 0 14px">Invite team members, assign role preset + sidebar menus + permissions, require 2FA per user, or deactivate access.
    New members also need their email added to the Cloudflare Zero Trust allowlist to open ERP/Admin pages.
    ⚠️ Invite link is single-use: the member must open it directly from the email (no preview/forward first), then set a password on the accept page. If it expires, invite the same email again — a fresh password-set email is sent automatically.</p>
    <div id="taSetup" style="display:none;background:#fff7e6;border:1px solid #f0d48a;border-radius:10px;padding:12px;font-size:13px;margin-bottom:14px"></div>
    <form id="taInvite" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
      <input name="email" type="email" required placeholder="team member email" style="flex:1;min-width:220px;padding:10px;border:1px solid #e8ebf1;border-radius:8px">
      <select name="role" style="padding:10px;border:1px solid #e8ebf1;border-radius:8px">
        ${Object.entries(PRESETS).filter(([k]) => !["super_admin", "admin", "supervisor"].includes(k)).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}
      </select>
      <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" name="require_2fa"> Require 2FA</label>
      <button class="btn btn-primary button button-primary" type="submit">Invite</button>
    </form>
    <div id="taPresetNote" style="font-size:12px;color:#6b7280;margin-bottom:10px"></div>
    <div id="taList">Loading team…</div>`;
  const msg = t => toast ? toast(t) : alert(t);
  async function api(payload) {
    const { data: { session } } = await db.auth.getSession();
    const res = await fetch("/api/admin-users", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${session?.access_token || ""}` },
      body: JSON.stringify(payload),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.ok === false) throw new Error(out.error || `Request failed (${res.status})`);
    return out;
  }
  function permCheckboxes(perms) {
    return `<div style="display:flex;gap:8px;margin:4px 0 2px">
        <button type="button" data-act="all-on" class="btn btn-ghost button" style="font-size:12px;padding:6px 10px">✓ Select all groups</button>
        <button type="button" data-act="all-off" class="btn btn-ghost button" style="font-size:12px;padding:6px 10px">✕ Clear all groups</button>
      </div>` + PERM_GROUPS.map(([group, items], gi) => `
      <fieldset data-group="${gi}" style="border:1px solid #e8ebf1;border-radius:10px;margin:10px 0;padding:10px 14px">
        <legend style="font-size:12px;font-weight:700;padding:0 6px">${esc(group)}
          <button type="button" data-group-on="${gi}" class="btn btn-ghost button" style="font-size:11px;padding:2px 8px;margin-left:8px">Select all</button>
          <button type="button" data-group-off="${gi}" class="btn btn-ghost button" style="font-size:11px;padding:2px 8px">Clear</button>
        </legend>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px">
        ${items.map(([k, label]) => CORE_PERMS.includes(k)
          ? `<label style="font-size:13px;display:flex;gap:7px;align-items:center;color:#9ca3af"><input type="checkbox" disabled> ${esc(label)} (Super Admin only)</label>`
          : `<label style="font-size:13px;display:flex;gap:7px;align-items:center"><input type="checkbox" data-perm="${k}" ${perms[k] ? "checked" : ""}> ${esc(label)}</label>`).join("")}
        </div></fieldset>`).join("");
  }
  let savedPresets = {}, presetsTableMissing = false;
  const presetPerms = role => savedPresets[role]?.permissions || (PRESETS[role] || {}).perms || {};
  async function load() {
    const list = container.querySelector("#taList");
    try {
      const presetOut = await api({ action: "get_presets" }).catch(() => ({ presets: {}, table_missing: true }));
      savedPresets = presetOut.presets || {}; presetsTableMissing = Boolean(presetOut.table_missing);
      const note = container.querySelector("#taPresetNote");
      if (note) note.textContent = presetsTableMissing
        ? "Role defaults are not saved on server yet — apply supabase/role-presets.sql in Supabase to enable “Save as default for this role”. Built-in presets are used meanwhile."
        : Object.keys(savedPresets).length
          ? "Saved role defaults on server: " + Object.keys(savedPresets).map(r => (PRESETS[r]?.label || r)).join(", ") + ". New invites with that role get these ticks automatically."
          : "No saved role defaults yet — tick access for a user, then “Save as default for this role”; future invites with that role will get those ticks.";
      const { users } = await api({ action: "list" });
      if (!users.length) { list.innerHTML = "<p style='font-size:13px;color:#6b7280'>No team users yet.</p>"; return; }
      list.innerHTML = users.map(u => `
        <details style="border:1px solid #e8ebf1;border-radius:12px;padding:12px 16px;margin-bottom:10px" data-user="${esc(u.id)}">
          <summary style="cursor:pointer;font-size:14px"><b>${esc(u.email || u.id)}</b> · ${esc(roleLabel(u))} ${u.is_active === false ? "· <span style='color:#c0392b'>deactivated</span>" : ""} ${u.require_2fa ? "· 2FA required" : ""}</summary>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0">
            <label style="font-size:13px">Role preset
              <select data-field="role" style="padding:8px;border:1px solid #e8ebf1;border-radius:8px">
                ${isProtectedRow(u) ? `<option value="${esc(u.role)}" selected>${esc(roleLabel(u))}</option>` : ""}
                ${Object.entries(PRESETS).filter(([k]) => !["super_admin", "admin"].includes(k)).map(([k, v]) => `<option value="${k}" ${u.role === k ? "selected" : ""}>${v.label}</option>`).join("")}
              </select></label>
            <label style="font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" data-field="require_2fa" ${u.require_2fa ? "checked" : ""}> Require 2FA for this user</label>
            ${isProtectedRow(u)
              ? `<span style="font-size:12px;color:#6b7280">🔒 ${esc(roleLabel(u))} — full access, cannot be changed, deactivated or deleted here.</span>`
              : `<button type="button" data-act="apply-preset" class="btn btn-ghost button">Apply preset ticks</button>
            <button type="button" data-act="save" class="btn btn-primary button button-primary">Save access</button>
            <button type="button" data-act="save-preset" class="btn btn-ghost button" title="Save current ticks as default for the selected role">Save as default for this role</button>
            <button type="button" data-act="${u.is_active === false ? "reactivate" : "deactivate"}" class="btn btn-ghost button">${u.is_active === false ? "Reactivate" : "Deactivate"}</button>
            <button type="button" data-act="delete" class="btn button" style="background:#c0392b;color:#fff;border-color:#c0392b">Delete user</button>`}
          </div>
          ${permCheckboxes(effectivePerms(u))}
        </details>`).join("");
      list.querySelectorAll("details[data-user]").forEach(box => {
        const id = box.dataset.user;
        const userRow = users.find(u => u.id === id);
        if (userRow) box.querySelector("[data-field='role']").value = userRow.role;
        if (isProtectedRow(userRow)) box.querySelectorAll("select,input,button").forEach(el => { el.disabled = true; });
        const setGroup = (gi, val) => box.querySelectorAll(`fieldset[data-group="${gi}"] [data-perm]`).forEach(cb => { cb.checked = val; });
        box.querySelectorAll("[data-group-on]").forEach(b => b.onclick = () => setGroup(b.dataset.groupOn, true));
        box.querySelectorAll("[data-group-off]").forEach(b => b.onclick = () => setGroup(b.dataset.groupOff, false));
        box.querySelector("[data-act='all-on']").onclick = () => box.querySelectorAll("[data-perm]").forEach(cb => { cb.checked = true; });
        box.querySelector("[data-act='all-off']").onclick = () => box.querySelectorAll("[data-perm]").forEach(cb => { cb.checked = false; });
        box.querySelector("[data-act='apply-preset']") && (box.querySelector("[data-act='apply-preset']").onclick = () => {
          const role = box.querySelector("[data-field='role']").value;
          const perms = presetPerms(role);
          box.querySelector("[data-field='require_2fa']").checked =
            savedPresets[role] ? Boolean(savedPresets[role].require_2fa) : box.querySelector("[data-field='require_2fa']").checked;
          box.querySelectorAll("[data-perm]").forEach(cb => { cb.checked = Boolean(perms[cb.dataset.perm]); });
        });
        box.querySelector("[data-act='save']") && (box.querySelector("[data-act='save']").onclick = async () => {
          const permissions = {};
          box.querySelectorAll("[data-perm]:checked").forEach(cb => { permissions[cb.dataset.perm] = true; });
          const btn = box.querySelector("[data-act='save']");
          btn.disabled = true; btn.textContent = "Saving…";
          try {
            const out = await api({ action: "update", user_id: id, role: box.querySelector("[data-field='role']").value,
              permissions, require_2fa: box.querySelector("[data-field='require_2fa']").checked });
            const savedCount = Object.keys(out.user?.permissions || {}).length;
            if (savedCount !== Object.keys(permissions).length) throw new Error("Save did not persist on server — please retry.");
            msg("Access saved ✓"); await load();
            const reopened = list.querySelector(`details[data-user="${id}"]`);
            if (reopened) reopened.open = true;
          } catch (e) { msg(e.message); btn.disabled = false; btn.textContent = "Save access"; }
        });
        const toggle = box.querySelector("[data-act='deactivate'],[data-act='reactivate']");
        if (toggle) toggle.onclick = async () => {
          try { await api({ action: toggle.dataset.act, user_id: id }); msg("Done."); load(); }
          catch (e) { msg(e.message); }
        };
        box.querySelector("[data-act='save-preset']") && (box.querySelector("[data-act='save-preset']").onclick = async () => {
          const role = box.querySelector("[data-field='role']").value;
          const permissions = {};
          box.querySelectorAll("[data-perm]:checked").forEach(cb => { permissions[cb.dataset.perm] = true; });
          try {
            await api({ action: "save_preset", role, permissions,
              require_2fa: box.querySelector("[data-field='require_2fa']").checked });
            msg(`Saved as default for ${PRESETS[role]?.label || role} ✓ Future invites with this role get these ticks.`);
            load();
          } catch (e) { msg(e.message); }
        });
        box.querySelector("[data-act='delete']") && (box.querySelector("[data-act='delete']").onclick = async () => {
          const email = userRow?.email || id;
          const typed = prompt(`Delete ${email} permanently?\nThis removes their login and profile completely.\nType the email to confirm:`);
          if (typed === null) return;
          if (typed.trim().toLowerCase() !== String(email).toLowerCase()) { msg("Email did not match — delete cancelled."); return; }
          if (!confirm(`Final confirm: delete ${email}? This cannot be undone.`)) return;
          try {
            const out = await api({ action: "delete", user_id: id });
            msg(`Deleted ${out.deleted}. Also remove this email from the Cloudflare Zero Trust allowlist manually.`);
            load();
          } catch (e) { msg(e.message); }
        });
      });
    } catch (e) {
      const setup = container.querySelector("#taSetup");
      setup.style.display = "block";
      setup.textContent = "Team & Access setup pending: " + e.message +
        " — apply supabase/team-access-permissions.sql in Supabase and add SUPABASE_SERVICE_ROLE_KEY in Cloudflare Pages env, then reload.";
      list.innerHTML = "";
    }
  }
  container.querySelector("#taInvite").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const role = f.get("role");
    try {
      await api({ action: "invite", email: f.get("email"), role,
        ...(savedPresets[role] ? {} : { permissions: (PRESETS[role] || {}).perms || {} }),
        require_2fa: f.get("require_2fa") === "on" });
      msg("Invite sent. Add this email to the Zero Trust allowlist too.");
      e.currentTarget.reset(); load();
    } catch (err) { msg(err.message); }
  });
  load();
}
