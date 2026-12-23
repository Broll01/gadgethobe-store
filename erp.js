import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { makeCan, renderTeamAccess, agentOrderLock } from "/team-access.js?v=20261223m";

const C = window.GADGETHOBE_CONFIG || {};
const db = C.supabaseUrl && C.supabaseAnonKey ? createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");

const STATUSES = [
  ["payment-received", "Payment Received"],
  ["pending",          "Payment Pending"],
  ["cancelled",        "Cancelled"],
  ["shipped",          "Delivery in Progress"],
  ["product-in-shop",  "Product in Shop"],
  ["confirmed",        "Confirmed Order"],
  ["refund-request",   "Refund Request"],
  ["pending-refund",   "Pending Refund"],
  ["non-refundable",   "Non Refundable"],
  ["refunded",         "Refunded"],
  ["returned",         "Returned"],
  ["delivered",        "Delivered"],
  ["processing",       "Processing"],
];
// Filter radios: exact labels/order from reference; Processing stays in detail/bulk only.
const FILTER_STATUSES = STATUSES.filter(([v]) => v !== "processing");
const STATUS_LABEL = Object.fromEntries(STATUSES);
const SUB_STATUSES = ["", "Customer Confirmation", "Already Ordered", "Delivery Issue", "Duplicate Order", "Fake Order",
  "Network Issue", "No Answer", "Price Issue", "Stock Out", "Test Order"];

const BASE_COLS = "id,order_number,customer_name,phone,address,email,items,subtotal,delivery_area,delivery_charge,total,payment_method,payment_status,status,created_at";
const ERP_COLS  = BASE_COLS + ",sub_status,order_notes,assigned_to,order_source,order_concern,serial_code,courier,pickup_date,shipping_total,shipping_paid,discount,extra_charge,coupon,total_paid,city,division,district,area,supervised_by,shipping_name,shipping_email,shipping_phone,shipping_city,shipping_address,postcode,address2,delivery_instruction,shipping_postcode,shipping_address2,shipping_division,shipping_district,shipping_area,followup_at,followup_note,consignment_id,courier_status,cod_collected,refund_amount,refund_method,refund_date,return_condition,discount_type,deleted_at,stock_applied";
const PRODUCT_SOURCES = ["Not found","In stock","Pre Order","DJ"];
const PRODUCT_STATUSES = ["Inventory","Gadgethobe Shop","Care","Pickup-Dhaka","Pickup-Chattogram","Pickup-Khulna","Pickup-Rajshahi","Pickup-Sylhet"];

let user = null;
let erpColsOk = true;          // false if migration not run yet
let orders = [];               // current page rows
let totalCount = 0;
let page = 1, pageSize = 25;
let selected = new Set();
let currentOrder = null;
let counts = {};
let staffNames = [];
let extraFilter = null; // "pre" | "failed" | "followup" | null
let waOrder = null;
let editItems = [];
let editOrderId = null; // null = add new
let userRole = "admin";       // profiles.role preset label
let myProfile = null;         // full profile incl. permissions (null pre-migration)
let can = () => true;         // permission check, set in roleCheck
let staffRows = [];           // staff table rows (active + inactive)
let notices = [];
let appliedCouponObj = null;  // {id, code, counted} — set only when Apply Coupon validates
const isAgent = () => userRole === "agent";
const staffLabel = st => st.code ? `${st.name} (${st.code})` : st.name;

const fmtDate = iso => {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-GB", {day:"2-digit", month:"short", year:"numeric"}),
    time: d.toLocaleTimeString("en-US", {hour:"2-digit", minute:"2-digit"}),
    full: d.toLocaleString("en-GB", {day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit"}),
  };
};
const itemsOf = o => Array.isArray(o.items) ? o.items : [];
const itemName = x => x.product_name || x.name || "Item";
const itemQty  = x => Number(x.quantity ?? x.qty ?? 1) || 1;
const itemPrice = x => Number(x.price ?? x.unit_price ?? 0) || 0;
const totalPaidOf = o => Number(o.total_paid ?? (String(o.payment_status||"").toLowerCase()==="paid" ? o.total : 0)) || 0;
const cleanNote = n => String(n || "").split("\n").filter(l => !/^Shipping:/i.test(l.trim())).join("\n").trim();
const orderTotal = o => Math.max(0, Number(o.subtotal ?? (Number(o.total||0)-Number(o.delivery_charge||0))) - Number(o.discount||0) + Number(o.extra_charge||0) + Number(o.shipping_total ?? o.delivery_charge ?? 0));
const isPaid = o => String(o.payment_status || "").toLowerCase() === "paid" || totalPaidOf(o) >= Number(o.total||0) && Number(o.total||0) > 0;
const payState = o => isPaid(o) ? "Paid" : (totalPaidOf(o) > 0 ? "Partial" : "Unpaid");
const payPillCls = o => isPaid(o) ? "paid" : (totalPaidOf(o) > 0 ? "partial" : "unpaid");
const dueOf = o => Math.max(0, Number(o.total || 0) - totalPaidOf(o));
const bdPhone = v => { const d = String(v || "").replace(/\D/g, ""); return d.startsWith("880") ? d : d.startsWith("0") ? "88" + d : d; };
const payLabel = o => {
  const m = String(o.payment_method || "cod").toLowerCase();
  const name = m === "cod" ? "Cash on Delivery" : m === "bkash" ? "bKash" : m === "card" ? "Card" : (o.payment_method || "—");
  return name;
};
const areaLabel = o => o.delivery_area === "outside" ? "Outside Dhaka" : "Inside Dhaka";

function toast(msg, isError = false) {
  const t = document.createElement("div");
  t.className = "toast" + (isError ? " error" : "");
  t.innerHTML = `<span class="tick">${isError ? "!" : "✓"}</span><span>${esc(msg)}</span>`;
  $("#toastWrap").appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 320); }, 3400);
}

let confirmResolve = null;
function confirmDialog(text) {
  $("#confirmText").textContent = text;
  $("#confirmBack").classList.add("show");
  $("#confirmOk").focus();
  return new Promise(res => { confirmResolve = res; });
}
function closeConfirm(v) {
  $("#confirmBack").classList.remove("show");
  if (confirmResolve) confirmResolve(v);
  confirmResolve = null;
}
$("#confirmOk").onclick = () => closeConfirm(true);
$("#confirmCancel").onclick = () => closeConfirm(false);
$("#confirmBack").addEventListener("click", e => { if (e.target === e.currentTarget) closeConfirm(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeConfirm(false); });

/* ---------------- Auth ---------------- */
async function roleCheck() {
  if (!db) { showLogin("Supabase settings missing in config.js."); return; }
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    user = session.user;
    if (await mfaGate()) return;
    let { data } = await db.from("profiles").select("id,email,role,permissions,is_active,require_2fa").eq("id", user.id).single();
    if (!data) { const r = await db.from("profiles").select("role").eq("id", user.id).single(); data = r.data; }
    if (data?.is_active === false) { showLogin("This account has been deactivated. Contact admin."); return; }
    if (["super_admin", "admin", "manager", "supervisor", "agent", "inventory", "developer", "viewer"].includes(data?.role)) {
      userRole = data.role; myProfile = data; can = makeCan(data); if (!can("access.erp")) { showLogin("This account does not have ERP access."); return; } showApp(); return;
    }
    showLogin("This account does not have ERP access.");
    return;
  }
  showLogin();
}
function showLogin(msg = "") {
  $("#appView").classList.add("hidden");
  $("#loginView").classList.remove("hidden");
  const m = $("#loginMessage");
  m.textContent = msg;
  m.className = "form-msg" + (msg ? " error" : "");
}
function showApp() {
  $("#loginView").classList.add("hidden");
  $("#appView").classList.remove("hidden");
  const email = user.email || "";
  const name = (user.user_metadata?.full_name || email.split("@")[0] || "Admin")
    .replace(/[._-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  $("#userName").textContent = name;
  $("#userEmail").textContent = email;
  $("#userAvatar").textContent = (name[0] || "A").toUpperCase();
  $("#userRole").textContent = userRole === "super_admin" ? "Super Admin" : userRole;
  applyRoleGating();
  buildStatusRadios();
  fillStatusSelects();
  loadStaff();
  loadNotices();
  loadCounts();
  loadOrders();
  startProfileRefresh();
  startNewOrderPoll();
  startPtAutoSync();
}
function applyRoleGating() {
  // Permission-based gating (falls back to role presets pre-migration).
  $("#deleteOrderBtn")?.classList.toggle("hidden", !can("orders.delete"));
  document.querySelectorAll("[data-perm]").forEach(el =>
    el.classList.toggle("hidden", !can(el.dataset.perm)));
  const orderGroup = $("#orderNavGroup");
  if (orderGroup) orderGroup.classList.toggle("hidden", !can("menu.orders"));
  $("#orderNavToggle")?.classList.toggle("hidden", !can("menu.orders"));
  $("#pathaoBookBtn")?.classList.toggle("hidden", !can("orders.pathao_book"));
  const card = $("#teamAccessCard");
  if (card) renderTeamAccess(card, { db, can, toast });
  if (myProfile?.require_2fa) enforceRequired2fa();
}
let profileRefreshStarted = false;
async function refreshMyProfile() {
  if (!db || !user) return;
  const { data } = await db.from("profiles")
    .select("id,email,role,permissions,is_active,require_2fa").eq("id", user.id).single();
  if (!data) return;
  if (data.is_active === false) { showLogin("This account has been deactivated. Contact admin."); return; }
  const before = JSON.stringify(myProfile?.permissions || {}) + userRole;
  userRole = data.role; myProfile = data; can = makeCan(data);
  if (before !== JSON.stringify(data.permissions || {}) + data.role) {
    applyRoleGating();
    if (VIEW_PERM[currentView] && !can(VIEW_PERM[currentView])) showView(currentView);
    toast("Your access permissions were updated by admin.");
  }
}
function startProfileRefresh() {
  if (profileRefreshStarted) return; profileRefreshStarted = true;
  setInterval(refreshMyProfile, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshMyProfile(); });
  window.addEventListener("focus", refreshMyProfile);
}
async function enforceRequired2fa() {
  try {
    const { data } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel === "aal2") return;
    const { data: factors } = await db.auth.mfa.listFactors();
    const verified = (factors?.totp || []).some(f => f.status === "verified");
    if (verified) return; // mfaGate handles code entry on next sign-in
    toast("Admin requires 2FA for your account. Set it up in Settings → Manage 2FA.", true);
    showView("settings");
  } catch {}
}
function applyOrderLock(order) {
  const lock = agentOrderLock(myProfile, order);
  ["#editOrderBtn", "#makePaymentBtn", "#updateBtn", "#courierUpdateBtn"].forEach(sel => {
    const b = $(sel); if (b) b.disabled = Boolean(lock);
  });
  if (lock) toast(lock, true);
  return lock;
}
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#loginBtn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Signing in…';
  const f = new FormData(e.currentTarget);
  const { error } = await db.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  btn.disabled = false;
  btn.textContent = "Sign in";
  if (error) { showLogin(error.message); return; }
  await roleCheck();
});
$("#logoutBtn").onclick = async () => { await db.auth.signOut(); location.reload(); };


/* ---------------- Forgot password, recovery & 2FA (TOTP) ---------------- */
let pendingMfaFactorId = null;
let enrollFactorId = null;

async function mfaGate() {
  // Returns true when the app must stay locked until a TOTP code is verified.
  try {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    if (data.currentLevel === "aal1" && data.nextLevel === "aal2") {
      const { data: factors } = await db.auth.mfa.listFactors();
      const factor = (factors?.totp || []).find(f => f.status === "verified") || (factors?.all || []).find(f => f.status === "verified");
      if (!factor) return false;
      pendingMfaFactorId = factor.id;
      $("#appView").classList.add("hidden");
      $("#loginView").classList.remove("hidden");
      $("#loginForm").classList.add("hidden");
      $("#mfaLoginForm").classList.remove("hidden");
      $("#mfaLoginCode").focus();
      return true;
    }
  } catch (_) { /* never lock the owner out on a check error */ }
  return false;
}
async function verifiedTotpFactor() {
  try {
    const { data: factors } = await db.auth.mfa.listFactors();
    return (factors?.totp || []).find(f => f.status === "verified") || (factors?.all || []).find(f => f.status === "verified") || null;
  } catch (_) { return null; }
}
async function checkCurrentPassword(email, password) {
  // Verify on a throwaway client so the main session keeps its 2FA (aal2) level.
  const tmp = createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "gh-reauth-check" } });
  const { error } = await tmp.auth.signInWithPassword({ email, password });
  try { await tmp.auth.signOut(); } catch (_) {}
  return !error;
}
async function verifyTotp(factorId, code) {
  const { data: challenge, error: chError } = await db.auth.mfa.challenge({ factorId });
  if (chError) return chError;
  const { error } = await db.auth.mfa.verify({ factorId, challengeId: challenge.id, code: String(code || "").trim() });
  return error || null;
}
$("#mfaLoginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#mfaLoginMessage"), btn = $("#mfaLoginBtn");
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Verifying…';
  msg.textContent = ""; msg.className = "form-msg";
  try {
    const error = await verifyTotp(pendingMfaFactorId, $("#mfaLoginCode").value);
    if (error) { msg.textContent = "That code did not work. Check the authenticator app and try the current 6-digit code."; msg.className = "form-msg error"; return; }
    pendingMfaFactorId = null;
    $("#mfaLoginForm").classList.add("hidden");
    $("#loginForm").classList.remove("hidden");
    $("#mfaLoginCode").value = "";
    await roleCheck();
  } finally { btn.disabled = false; btn.textContent = "Verify code"; }
});
$("#mfaLoginCancel").onclick = async () => { await db.auth.signOut(); location.reload(); };

$("#forgotBtn").onclick = async () => {
  const email = $("#loginEmail").value.trim();
  const msg = $("#loginMessage");
  if (!email) { msg.textContent = "Enter your email above first, then tap Forgot password."; msg.className = "form-msg error"; $("#loginEmail").focus(); return; }
  const btn = $("#forgotBtn"); btn.disabled = true;
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/erp" });
  btn.disabled = false;
  msg.textContent = error ? error.message : "If this email has an account, a password-reset link has been sent. Open it from your email to set a new password.";
  msg.className = "form-msg" + (error ? " error" : " ok");
};

/* Password recovery: email link lands here with a recovery session */
function showRecovery() { $("#recoveryBack").classList.add("show"); $("#recNew").focus(); }
if (db) db.auth.onAuthStateChange(event => { if (event === "PASSWORD_RECOVERY") showRecovery(); });
if (/type=recovery/.test(location.hash)) showRecovery();
$("#recoveryForm").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#recoveryMsg"), next = $("#recNew").value, confirm = $("#recConfirm").value;
  const fail = t => { msg.textContent = t; msg.className = "form-msg error"; };
  if (next.length < 8) { fail("New password must be at least 8 characters."); return; }
  if (next !== confirm) { fail("New password and confirmation do not match."); return; }
  const btn = $("#recoverySubmit");
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
  try {
    const factor = await verifiedTotpFactor();
    if (factor) {
      const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!aal || aal.currentLevel !== "aal2") {
        const code = $("#recCode").value.trim();
        if (!code) {
          $("#recCodeField").classList.remove("hidden");
          msg.textContent = "2FA is on for this account — enter the 6-digit code from your authenticator app, then tap Set new password again.";
          msg.className = "form-msg";
          $("#recCode").focus();
          return;
        }
        const vError = await verifyTotp(factor.id, code);
        if (vError) { fail("That authenticator code did not work. Try the current 6-digit code."); return; }
      }
    }
    const { error } = await db.auth.updateUser({ password: next });
    if (error) { fail(error.message || "Could not set the new password. Request a fresh reset link and try again."); return; }
    try { await db.auth.signOut({ scope: "others" }); } catch (_) {}
    $("#recoveryBack").classList.remove("show");
    history.replaceState(null, "", location.pathname);
    toast("New password set. Sign in with it from now on.");
    await roleCheck();
  } finally { btn.disabled = false; btn.textContent = "Set new password"; }
});

/* 2FA setup / disable (sidebar) */
async function renderMfa() {
  const body = $("#mfaBody");
  body.innerHTML = "<p>Loading…</p>";
  const { data: factors, error } = await db.auth.mfa.listFactors();
  if (error) { body.innerHTML = `<p class="form-msg error">${esc(error.message)}</p>`; return; }
  const verified = (factors?.totp || []).find(f => f.status === "verified");
  if (verified) {
    body.innerHTML = `
      <p><b style="color:var(--green-dark)">2FA is ON</b> for ${esc(user.email || "this account")}. Signing in needs your password plus a 6-digit code from your authenticator app.</p>
      <p>Keep the authenticator app (Authy / Google Authenticator) safe. If you lose it, the factor must be removed from the Supabase dashboard before you can sign in with password only.</p>
      <form id="mfaDisableForm">
        <div class="field"><label for="mfaDisableCode">Enter a current authenticator code to turn 2FA off</label>
          <input id="mfaDisableCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456"></div>
        <p class="form-msg" id="mfaDisableMsg" role="alert"></p>
        <button class="btn btn-danger btn-block" type="submit">Turn off 2FA</button>
      </form>`;
    $("#mfaDisableForm").addEventListener("submit", async e => {
      e.preventDefault();
      const m = $("#mfaDisableMsg");
      const vError = await verifyTotp(verified.id, $("#mfaDisableCode").value);
      if (vError) { m.textContent = "That code did not work. Try the current 6-digit code."; m.className = "form-msg error"; return; }
      const { error: unError } = await db.auth.mfa.unenroll({ factorId: verified.id });
      if (unError) { m.textContent = unError.message; m.className = "form-msg error"; return; }
      toast("2FA turned off.");
      renderMfa(); loadSettingsSecurity();
    });
    return;
  }
  body.innerHTML = `
    <p><b>2FA is OFF.</b> Turn it on so signing in needs your password <b>plus</b> a 6-digit code from an authenticator app (Authy / Google Authenticator) — even if someone learns the password, they cannot get in without your phone.</p>
    <button class="btn btn-primary btn-block" id="mfaEnrollBtn" type="button">Set up 2FA</button>
    <div id="mfaEnrollArea"></div>`;
  $("#mfaEnrollBtn").onclick = async () => {
    const area = $("#mfaEnrollArea");
    area.innerHTML = "<p>Preparing your QR code…</p>";
    // Remove any stale unverified factor from an abandoned setup first.
    for (const f of (factors?.all || []).filter(f => f.status !== "verified")) {
      try { await db.auth.mfa.unenroll({ factorId: f.id }); } catch (_) {}
    }
    const { data, error: enError } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Gadgethobe ERP" });
    if (enError) { area.innerHTML = `<p class="form-msg error">${esc(enError.message)}</p>`; return; }
    enrollFactorId = data.id;
    // Supabase may return qr_code as raw SVG or as a data URI whose SVG is
    // unencoded (quotes would break the img src attribute) — normalize both.
    const rawQr = String(data.totp.qr_code || "");
    let qrSrc = rawQr;
    if (/^data:image\/svg\+xml/i.test(rawQr)) {
      let svg = rawQr.slice(rawQr.indexOf(",") + 1);
      try { svg = decodeURIComponent(svg); } catch (_) {}
      qrSrc = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
    } else if (!/^data:image\/(png|jpe?g|gif|webp)/i.test(rawQr)) {
      qrSrc = "data:image/svg+xml;utf8," + encodeURIComponent(rawQr);
    }
    area.innerHTML = `
      <p style="margin-top:14px"><b>1.</b> Scan this QR code with Authy / Google Authenticator:</p>
      <div style="text-align:center;margin:10px 0"><img alt="2FA QR code" src="${qrSrc}" style="width:190px;height:190px;background:#fff;padding:8px;border:1px solid var(--line);border-radius:12px"></div>
      <p>Cannot scan? Add this secret manually in the app:<br><code style="word-break:break-all;font-size:12.5px">${esc(data.totp.secret)}</code></p>
      <p><b>2.</b> Enter the 6-digit code the app shows:</p>
      <form id="mfaVerifyForm">
        <div class="field"><input id="mfaEnrollCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456"></div>
        <p class="form-msg" id="mfaEnrollMsg" role="alert"></p>
        <button class="btn btn-primary btn-block" type="submit">Verify and turn on 2FA</button>
      </form>`;
    $("#mfaEnrollCode").focus();
    $("#mfaVerifyForm").addEventListener("submit", async e => {
      e.preventDefault();
      const m = $("#mfaEnrollMsg");
      const vError = await verifyTotp(enrollFactorId, $("#mfaEnrollCode").value);
      if (vError) { m.textContent = "That code did not work. Make sure the app shows the Gadgethobe entry and enter the current 6-digit code."; m.className = "form-msg error"; return; }
      enrollFactorId = null;
      toast("2FA is ON. Next sign-in will ask for a code.");
      renderMfa(); loadSettingsSecurity();
    });
  };
}
$("#settingsMfa").onclick = () => {
  $("#mfaBack").classList.add("show");
  renderMfa();
};
async function loadSettingsSecurity() {
  $("#settingsEmail").textContent = user?.email || "—";
  const st = $("#settingsMfaStatus");
  st.textContent = "Checking…";
  try {
    const { data: factors, error } = await db.auth.mfa.listFactors();
    if (error) { st.textContent = "Could not check"; return; }
    const on = (factors?.totp || []).some(f => f.status === "verified");
    st.textContent = on ? "ON" : "OFF";
    st.style.color = on ? "var(--green-dark)" : "var(--red)";
  } catch (_) { st.textContent = "Could not check"; }
}
$("#mfaClose").onclick = () => $("#mfaBack").classList.remove("show");
$("#mfaBack").addEventListener("click", e => { if (e.target === e.currentTarget) $("#mfaBack").classList.remove("show"); });

/* Change password (same Supabase login for ERP, Product Admin and account) */
function closeChangePass() {
  $("#changePassBack").classList.remove("show");
  $("#changePassForm").reset();
  const m = $("#changePassMsg"); m.textContent = ""; m.className = "form-msg";
}
$("#settingsChangePass").onclick = async () => {
  $("#changePassBack").classList.add("show");
  $("#cpCodeField").classList.toggle("hidden", !(await verifiedTotpFactor()));
  $("#cpCurrent").focus();
};
$("#changePassCancel").onclick = closeChangePass;
$("#changePassBack").addEventListener("click", e => { if (e.target === e.currentTarget) closeChangePass(); });
$("#changePassForm").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#changePassMsg");
  const current = $("#cpCurrent").value, next = $("#cpNew").value, confirm = $("#cpConfirm").value;
  const fail = t => { msg.textContent = t; msg.className = "form-msg error"; };
  if (next.length < 8) { fail("New password must be at least 8 characters."); return; }
  if (next !== confirm) { fail("New password and confirmation do not match."); return; }
  if (next === current) { fail("New password must be different from the current password."); return; }
  const btn = $("#changePassSubmit");
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Changing…';
  msg.textContent = ""; msg.className = "form-msg";
  try {
    if (!(await checkCurrentPassword(user.email, current))) { fail("Current password is incorrect."); return; }
    const factor = await verifiedTotpFactor();
    if (factor) {
      const code = $("#cpCode").value.trim();
      if (!code) {
        $("#cpCodeField").classList.remove("hidden");
        fail("2FA is on — enter the 6-digit code from your authenticator app.");
        $("#cpCode").focus();
        return;
      }
      const vError = await verifyTotp(factor.id, code);
      if (vError) { fail("That authenticator code did not work. Try the current 6-digit code."); return; }
    }
    const { error } = await db.auth.updateUser({ password: next });
    if (error) { fail(error.message || "Could not change the password. Please try again."); return; }
    let othersOut = true;
    try { const { error: soError } = await db.auth.signOut({ scope: "others" }); if (soError) othersOut = false; }
    catch (_) { othersOut = false; }
    closeChangePass();
    toast(othersOut ? "Password changed. Other sessions signed out." : "Password changed.");
  } finally {
    btn.disabled = false; btn.textContent = "Change password";
  }
});

/* Sidebar (mobile) */
const sidebar = $("#sidebar"), scrim = $("#scrim");
$("#hamburger").onclick = () => { sidebar.classList.add("open"); scrim.classList.add("show"); };
scrim.onclick = () => { sidebar.classList.remove("open"); scrim.classList.remove("show"); };

/* ---------------- Filters ---------------- */
function buildStatusRadios() {
  const wrap = $("#statusRadios");
  wrap.querySelectorAll(".radio-chip").forEach(el => el.remove());
  const all = [["all", "All"], ...FILTER_STATUSES];
  for (const [value, label] of all) {
    const chip = document.createElement("label");
    chip.className = "radio-chip";
    chip.innerHTML = `<input type="radio" name="statusFilter" value="${value}" ${value === "all" ? "checked" : ""}>
      ${esc(label)} <span class="count" data-count="${value}">(–)</span>`;
    chip.querySelector("input").addEventListener("change", () => { extraFilter = null; page = 1; loadCounts(); loadOrders(); });
    wrap.appendChild(chip);
  }
  renderCounts();
}
function renderCounts() {
  document.querySelectorAll("[data-count]").forEach(el => {
    const v = counts[el.dataset.count];
    el.textContent = v == null ? "(–)" : `(${v.toLocaleString("en-BD")})`;
  });
}
async function loadCounts() {
  counts = {};
  const from = $("#fFrom")?.value, to = $("#fTo")?.value;
  const dateQ = q => { if (from) q = q.gte("created_at", from + "T00:00:00"); if (to) q = q.lte("created_at", to + "T23:59:59"); return q; };
  const alive = q => erpColsOk ? q.is("deleted_at", null) : q;
  const jobs = FILTER_STATUSES.map(async ([status]) => {
    const { count, error } = await dateQ(alive(db.from("orders")
      .select("id", { count: "exact", head: true })).eq("status", status));
    counts[status] = error ? null : (count || 0);
  });
  jobs.push((async () => {
    const { count, error } = await dateQ(alive(db.from("orders")
      .select("id", { count: "exact", head: true })));
    counts.all = error ? null : (count || 0);
  })());
  await Promise.all(jobs);
  renderCounts();
}
async function loadStaff() {
  // Staff table first (names + codes); fall back to names seen on orders.
  let labels = [];
  const { data: staffData, error: staffErr } = await db.from("staff")
    .select("id,name,code,team,role,phone,active").order("name");
  if (!staffErr && staffData) {
    staffRows = staffData;
    labels = staffData.filter(st => st.active !== false).map(staffLabel);
  }
  if (erpColsOk) {
    const { data } = await db.from("orders")
      .select("assigned_to").not("assigned_to", "is", null).limit(1000);
    const fromOrders = [...new Set((data || []).map(r => (r.assigned_to || "").trim()).filter(Boolean))];
    labels = [...new Set([...labels, ...fromOrders])];
  }
  staffNames = labels.sort();
  const sel = $("#fStaff"), cur = sel.value;
  sel.innerHTML = '<option value="">Select Staff</option>' +
    staffNames.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  fillStaffSelects();
}
function fillStaffSelects() {
  const sup = staffRows.filter(st => st.active !== false && ["supervisor", "admin"].includes(st.role)).map(staffLabel);
  const dSup = $("#dSupervised"), dAsg = $("#dAssigned");
  if (dSup) {
    const cur = dSup.value || currentOrder?.supervised_by || (currentOrder ? localStorage.getItem("gh-supervised-" + currentOrder.id) : "") || "";
    const opts = [...new Set([...sup, cur].filter(Boolean))];
    dSup.innerHTML = '<option value="">Select Supervised Person</option>' +
      opts.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  }
  if (dAsg) {
    const cur = dAsg.value || currentOrder?.assigned_to || "";
    const opts = [...new Set([...staffNames, cur].filter(Boolean))];
    dAsg.innerHTML = '<option value="">Assign…</option>' +
      opts.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("") +
      '<option value="__new__">+ New name…</option>';
  }
}
function statusFilterValue() {
  return document.querySelector('input[name="statusFilter"]:checked')?.value || "all";
}
function applyFilters(q, opts = {}) {
  const clean = v => v.replace(/[%_,()]/g, "");
  const info = clean($("#fInfo").value.trim());
  const contact = clean($("#fContact").value.trim());
  const orderId = clean($("#fOrderId").value.trim());
  const serial = clean($("#fSerial").value.trim());
  const staff = $("#fStaff").value;
  const source = $("#fSource").value, concern = $("#fConcern").value;
  const from = $("#fFrom").value, to = $("#fTo").value;
  const status = statusFilterValue();

  if (erpColsOk) q = q.is("deleted_at", null);
  if (extraFilter === "failed") q = q.eq("status", "cancelled");
  else if (extraFilter === "followup" && erpColsOk) {
    const end = new Date(); end.setHours(23, 59, 59, 999);
    q = q.in("status", ["pending", "confirmed"]).not("followup_at", "is", null).lte("followup_at", end.toISOString());
  }
  else if (extraFilter === "computer" && erpColsOk) q = q.eq("order_concern", "Gadgethobe Computer");
  else if (extraFilter === "pre") { /* item-level Pre Order: client-filtered in loadOrders */ }
  else if (status !== "all") q = q.eq("status", status);
  if (orderId) q = q.ilike("order_number", `%${orderId}%`);
  if (contact) q = q.ilike("phone", `%${contact}%`);
  if (info && !opts.clientInfo) q = q.or(`customer_name.ilike.%${info}%,email.ilike.%${info}%,phone.ilike.%${info}%,order_number.ilike.%${info}%`);
  if (erpColsOk) {
    if (serial && !opts.clientSerial) q = q.ilike("serial_code", `%${serial}%`);
    if (staff) q = q.eq("assigned_to", staff);
    if (source) q = q.eq("order_source", source);
    if (concern) q = q.eq("order_concern", concern);
  } else if (serial || staff || source || concern) {
    toast("Serial/Source/Concern/Staff filter column not added yet — run the ERP SQL migration.", true);
  }
  if (from) q = q.gte("created_at", from + "T00:00:00");
  if (to) q = q.lte("created_at", to + "T23:59:59");
  return q;
}
$("#filterForm").addEventListener("submit", e => { e.preventDefault(); page = 1; loadCounts(); loadOrders(); });
$("#resetBtn").onclick = () => {
  extraFilter = null;
  $("#filterForm").reset();
  const all = document.querySelector('input[name="statusFilter"][value="all"]');
  if (all) all.checked = true;
  page = 1;
  loadCounts();
  loadOrders();
};
$("#reloadBtn").onclick = () => { loadStaff(); loadCounts(); loadOrders(); };
$("#pageSize").addEventListener("change", e => { pageSize = Number(e.target.value); page = 1; loadOrders(); });

/* ---------------- Order list ---------------- */
function skeletonRows() {
  $("#emptyState").classList.add("hidden");
  $("#orderRows").innerHTML = Array.from({length: 6}, () =>
    `<tr class="skel">${Array.from({length: 9}, () => `<td><div class="bar" style="width:${55 + Math.random() * 40}%"></div></td>`).join("")}</tr>`
  ).join("");
}

async function loadOrders() {
  skeletonRows();
  selected.clear();
  updateBulkBar();
  $("#checkAll").checked = false;

  const infoQ = $("#fInfo").value.trim().toLowerCase();
  const serialQ = $("#fSerial").value.trim().toLowerCase();
  const clientMode = extraFilter === "pre" || !!serialQ || !!infoQ;
  const from = (page - 1) * pageSize, to = from + pageSize - 1;
  const run = cols => {
    let q = applyFilters(
      db.from("orders").select(cols, { count: "exact" })
        .order(extraFilter === "followup" ? "followup_at" : "created_at", { ascending: extraFilter === "followup" }),
      { clientInfo: !!infoQ, clientSerial: !!serialQ });
    return clientMode ? q.limit(1000) : q.range(from, to);
  };

  let { data, count, error } = await run(erpColsOk ? ERP_COLS : BASE_COLS);
  if (error && erpColsOk && /sub_status|order_notes|assigned_to|order_source|order_concern|serial_code|courier|pickup_date|shipping|discount|extra_charge|coupon|total_paid|city|division|district|area|postcode|address2|delivery_instruction|followup|consignment|courier_status|cod_collected|refund_|return_condition|discount_type|deleted_at|stock_applied|column/i.test(error.message)) {
    erpColsOk = false;
    $("#schemaBanner").classList.add("show");
    ({ data, count, error } = await run(BASE_COLS));
  }
  if (error) {
    $("#orderRows").innerHTML = "";
    $("#emptyState").classList.remove("hidden");
    $("#emptyState").querySelector("h3").textContent = "Could not load orders";
    $("#emptyState").querySelector("p").textContent = error.message;
    $("#showingText").textContent = "Showing 0 to 0 of 0";
    $("#pageButtons").innerHTML = "";
    return;
  }

  let rows = data || [];
  if (clientMode) {
    // NOTE: client-filtered views scan the newest 1000 matching rows, then paginate locally.
    if (extraFilter === "pre") rows = rows.filter(o => itemsOf(o).some(x => (x.source || x.product_source) === "Pre Order"));
    if (serialQ) rows = rows.filter(o => String(o.serial_code || "").toLowerCase().includes(serialQ)
      || itemsOf(o).some(x => String(x.serial || x.serial_code || "").toLowerCase().includes(serialQ)));
    if (infoQ) rows = rows.filter(o => [o.customer_name, o.email, o.phone, o.order_number]
      .some(v => String(v || "").toLowerCase().includes(infoQ))
      || itemsOf(o).some(x => itemName(x).toLowerCase().includes(infoQ)));
    totalCount = rows.length;
    if (page > Math.max(1, Math.ceil(totalCount / pageSize))) page = Math.max(1, Math.ceil(totalCount / pageSize));
    orders = rows.slice((page - 1) * pageSize, page * pageSize);
  } else {
    orders = rows;
    totalCount = count || 0;
  }
  renderRows();
  renderPagination();
}

function statusTag(o) {
  const label = STATUS_LABEL[o.status] || o.status || "—";
  const sub = o.sub_status ? `<span class="sub-tag">${esc(o.sub_status)}</span>` : "";
  return `<span class="tag tag-${esc(o.status || "pending")}">${esc(label)}</span>${sub}`;
}

function contactBtns(o, big = false) {
  const ph = bdPhone(o.phone);
  if (!ph) return "";
  return `<span class="act-btns"><a class="act-btn" href="tel:+${ph}">📞 Call</a>
    <button type="button" class="act-btn wa" data-wa="${o.id}">💬 WhatsApp</button></span>`;
}
function waTemplate(o, kind) {
  const due = dueOf(o).toLocaleString("en-BD"), total = Number(o.total || 0).toLocaleString("en-BD");
  const name = o.customer_name || "গ্রাহক";
  const prod = itemsOf(o).map(x => itemName(x)).join(", ");
  const t = {
    confirm: `আসসালামু আলাইকুম ${name}, Gadgethobe থেকে বলছি। আপনার অর্ডার ${o.order_number} (${prod}) কনফার্ম করা হয়েছে। মোট বিল ৳${total}। ধন্যবাদ।`,
    payment: `আসসালামু আলাইকুম ${name}, Gadgethobe থেকে বলছি। আপনার অর্ডার ${o.order_number}-এর ৳${due} পেমেন্ট বাকি আছে। অনুগ্রহ করে পেমেন্ট সম্পন্ন করুন। ধন্যবাদ।`,
    courier: `আসসালামু আলাইকুম ${name}, Gadgethobe থেকে বলছি। আপনার অর্ডার ${o.order_number} কুরিয়ারে (${o.courier || "কুরিয়ার"}) পাঠানো হয়েছে। ডেলিভারির সময় বাকি ৳${due} পরিশোধ করতে হবে। ধন্যবাদ।`,
    followup: `আসসালামু আলাইকুম ${name}, Gadgethobe থেকে বলছি। আপনার অর্ডার ${o.order_number} সম্পর্কে জানতে চাচ্ছিলাম — অর্ডারটি কি কনফার্ম করবেন? জানালে উপকৃত হব। ধন্যবাদ।`,
    tracking: `আসসালামু আলাইকুম ${name}, Gadgethobe থেকে বলছি। আপনার অর্ডার ${o.order_number} Pathao কুরিয়ারে পাঠানো হয়েছে। Consignment ID: ${o.consignment_id || "—"}। Tracking: https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(o.consignment_id || "")}&phone=${encodeURIComponent(String(o.shipping_phone || o.phone || "").replace(/\D/g, "").slice(-11))} । ডেলিভারির সময় বাকি ৳${due} পরিশোধ করতে হবে। ধন্যবাদ।`,
  };
  return t[kind] || t.followup;
}
function openWa(o) { waOrder = o; $("#waBack").classList.add("show"); }
document.querySelectorAll("[data-wa-template]").forEach(b => b.onclick = () => {
  if (!waOrder) return;
  const url = `https://wa.me/${bdPhone(waOrder.phone)}?text=${encodeURIComponent(waTemplate(waOrder, b.dataset.waTemplate))}`;
  $("#waBack").classList.remove("show");
  window.open(url, "_blank");
});
$("#waClose").onclick = () => $("#waBack").classList.remove("show");
$("#waBack").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("show"); });

async function fetchCustomerOrders(phone) {
  const digits = String(phone || "").replace(/\D/g, "").slice(-10);
  if (!digits) return [];
  const { data, error } = await db.from("orders")
    .select(erpColsOk ? ERP_COLS : BASE_COLS)
    .ilike("phone", `%${digits}%`).order("created_at", { ascending: false }).limit(50);
  return error ? [] : (data || []).filter(o => !o.deleted_at);
}
function customerHistoryHtml(rows, currentId) {
  const c = st => rows.filter(o => o.status === st).length;
  const warn = (c("cancelled") + c("returned")) >= 2
    ? `<p style="color:var(--red);font-weight:700;margin:0 0 10px">⚠️ এই গ্রাহকের ${c("cancelled") + c("returned")}টি অর্ডার cancelled/returned — সতর্ক থাকুন।</p>` : "";
  return `${warn}<div class="kv"><span class="k">Total orders</span><span class="v">${rows.length}</span></div>
    <div class="kv"><span class="k">Delivered</span><span class="v">${c("delivered")}</span></div>
    <div class="kv"><span class="k">Cancelled</span><span class="v">${c("cancelled")}</span></div>
    <div class="kv"><span class="k">Returned</span><span class="v">${c("returned")}</span></div>
    ${rows.slice(0, 8).map(o => `<div class="kv"><span class="k">${esc(fmtDate(o.created_at).date)} · ${esc(o.order_number)}${o.id === currentId ? " (this)" : ""}</span>
      <span class="v">${esc(STATUS_LABEL[o.status] || o.status)} · ${money(o.total)}</span></div>`).join("")}`;
}
async function openHistory(phone, name) {
  $("#historyTitle").textContent = `Customer History — ${name || phone || ""}`;
  $("#historyBody").innerHTML = `<p style="color:var(--muted)">Loading…</p>`;
  $("#historyBack").classList.add("show");
  const rows = await fetchCustomerOrders(phone);
  $("#historyBody").innerHTML = rows.length ? customerHistoryHtml(rows, null)
    : `<p style="color:var(--muted)">No previous orders for this number.</p>`;
}
$("#historyClose").onclick = () => $("#historyBack").classList.remove("show");
$("#historyBack").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("show"); });

function renderRows() {
  const tbody = $("#orderRows");
  $("#emptyState").classList.toggle("hidden", orders.length > 0);
  if (!orders.length) {
    $("#emptyState").querySelector("h3").textContent = "No orders found";
    $("#emptyState").querySelector("p").textContent = "Try changing the filters, or wait for new orders to arrive.";
  }
  tbody.innerHTML = orders.map(o => {
    const d = fmtDate(o.created_at);
    const products = itemsOf(o).map(x =>
      `<span class="stack">${esc(itemName(x))} <span class="small">× ${itemQty(x)}</span></span>`).join("")
      || '<span class="small">—</span>';
    return `<tr data-row="${o.id}" class="${selected.has(o.id) ? "selected" : ""}">
      <td><input type="checkbox" class="row-check" data-check="${o.id}" ${selected.has(o.id) ? "checked" : ""}
        aria-label="Select order ${esc(o.order_number)}"></td>
      <td><a href="#" class="order-link" data-open="${o.id}">${esc(o.order_number)}</a>
          ${o.order_source ? `<br><span class="src-tag">${esc(o.order_source)}</span>` : ""}</td>
      <td><span class="stack">${esc(d.date)}</span><span class="small">${esc(d.time)}</span></td>
      <td><span class="stack cust-name">${esc(o.customer_name || "—")}</span>
          <span class="stack small">${esc(o.phone || "")}</span>
          ${o.email ? `<span class="stack small">${esc(o.email)}</span>` : ""}
          <a href="#" class="hist-link" data-history="${o.id}">History</a>
          ${contactBtns(o)}</td>
      <td><span class="small" style="color:var(--ink)">${esc(o.address || "—")}</span>
          <span class="stack small">${esc(o.city || areaLabel(o))}</span>
          ${o.courier ? `<span class="courier-tag">🚚 ${esc(o.courier)}</span>` : ""}</td>
      <td>${products}</td>
      <td><span class="bill">${money(o.total)}</span><br>
          <span class="pay-pill ${payPillCls(o)}">${esc(payLabel(o))} · ${payState(o)}</span>
          <div class="bill-lines">Product <b>${money(o.subtotal ?? (Number(o.total||0)-Number(o.delivery_charge||0)))}</b><br>
          Shipping <b>${money(o.shipping_total ?? o.delivery_charge)}</b><br>Total <b>${money(o.total)}</b></div></td>
      <td><select class="assign-select" data-assign="${o.id}" aria-label="Assign staff">
            <option value="">Assign…</option>
            ${[...new Set([...staffNames, o.assigned_to].filter(Boolean))].map(n=>`<option ${n===o.assigned_to?"selected":""}>${esc(n)}</option>`).join("")}
            <option value="__new__">+ New name…</option>
          </select>${statusTag(o)}
          ${o.followup_at ? `<span class="fu-badge ${new Date(o.followup_at) < new Date() ? "overdue" : ""}">📞 Follow-up ${esc(fmtDate(o.followup_at).full)}</span>` : ""}</td>
      <td><button type="button" class="details-btn" data-open="${o.id}">Details</button></td>
    </tr>`;
  }).join("");

  tbody.querySelectorAll("[data-open]").forEach(el =>
    el.addEventListener("click", e => { e.preventDefault(); openDetail(el.dataset.open); }));
  tbody.querySelectorAll("[data-history]").forEach(el =>
    el.addEventListener("click", e => { e.preventDefault(); const o = orders.find(x => x.id === el.dataset.history); if (o) openHistory(o.phone, o.customer_name); }));
  tbody.querySelectorAll("[data-wa]").forEach(el =>
    el.addEventListener("click", () => { const o = orders.find(x => x.id === el.dataset.wa); if (o) openWa(o); }));
  tbody.querySelectorAll("[data-assign]").forEach(sel =>
    sel.addEventListener("change", async () => {
      let name = sel.value;
      if (name === "__new__") { name = (prompt("Staff name:") || "").trim(); if (!name) { renderRows(); return; } }
      const o = orders.find(x => x.id === sel.dataset.assign);
      const ok = await updateOrder(sel.dataset.assign, { status: o.status, assigned_to: name || null, note: name ? `Assigned to ${name}` : "Unassigned" });
      if (ok) { o.assigned_to = name || null; if (name && !staffNames.includes(name)) staffNames.push(name); toast(name ? `Assigned to ${name}.` : "Assignment cleared."); loadStaff(); }
      else toast("Assignment failed.", true);
      renderRows();
    }));
  tbody.querySelectorAll("[data-check]").forEach(cb =>
    cb.addEventListener("change", () => {
      cb.checked ? selected.add(cb.dataset.check) : selected.delete(cb.dataset.check);
      cb.closest("tr").classList.toggle("selected", cb.checked);
      updateBulkBar();
    }));
}

function renderPagination() {
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));
  if (page > pages) page = pages;
  const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalCount, page * pageSize);
  $("#showingText").textContent =
    `Showing ${start} to ${end} of ${totalCount.toLocaleString("en-BD")} (${pages} Page${pages > 1 ? "s" : ""})`;

  const btns = [];
  const btn = (label, p, opts = {}) =>
    `<button type="button" class="page-btn ${opts.current ? "current" : ""}" data-page="${p}" ${opts.disabled ? "disabled" : ""} aria-label="${opts.aria || ("Page " + p)}">${label}</button>`;
  btns.push(btn("‹ Prev", page - 1, { disabled: page <= 1, aria: "Previous page" }));
  const windowPages = new Set([1, pages, page - 1, page, page + 1].filter(p => p >= 1 && p <= pages));
  let last = 0;
  for (const p of [...windowPages].sort((a, b) => a - b)) {
    if (p - last > 1) btns.push(`<span style="align-self:center;color:var(--muted)">…</span>`);
    btns.push(btn(p, p, { current: p === page }));
    last = p;
  }
  btns.push(btn("Next ›", page + 1, { disabled: page >= pages, aria: "Next page" }));
  $("#pageButtons").innerHTML = btns.join("");
  $("#pageButtons").querySelectorAll("[data-page]").forEach(b =>
    b.addEventListener("click", () => { page = Number(b.dataset.page); loadOrders(); window.scrollTo({top: 0, behavior: "smooth"}); }));
}

/* ---------------- Export CSV (Gadgethobe Order Sheet format) ---------------- */
$("#exportBtn").onclick = async () => {
  const btn = $("#exportBtn");
  btn.disabled = true; btn.textContent = "Exporting…";
  try {
    const infoQ = $("#fInfo").value.trim().toLowerCase();
    const serialQ = $("#fSerial").value.trim().toLowerCase();
    let q = applyFilters(db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
      .order("created_at", { ascending: false }), { clientInfo: !!infoQ, clientSerial: !!serialQ });
    const { data, error } = await q.limit(5000);
    if (error) throw error;
    let rows = data || [];
    if (extraFilter === "pre") rows = rows.filter(o => itemsOf(o).some(x => (x.source || x.product_source) === "Pre Order"));
    if (serialQ) rows = rows.filter(o => String(o.serial_code || "").toLowerCase().includes(serialQ)
      || itemsOf(o).some(x => String(x.serial || x.serial_code || "").toLowerCase().includes(serialQ)));
    if (infoQ) rows = rows.filter(o => [o.customer_name, o.email, o.phone, o.order_number]
      .some(v => String(v || "").toLowerCase().includes(infoQ))
      || itemsOf(o).some(x => itemName(x).toLowerCase().includes(infoQ)));
    const cols = ["Order Id","Order place Date","Order Status","Order Placed On","Order Called By","Item Code",
      "Product Name","Campaign/Coupon","Contact","Delivery VIA","Primary Payment Method","Remarks",
      "Order Receiver","Cancellation Reason","Last Followup Date","Follow-up Call By","Mentor's feedback","Mentor's Name"];
    const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [cols.map(cell).join(",")];
    for (const o of rows) {
      lines.push([
        o.order_number, fmtDate(o.created_at).date, STATUS_LABEL[o.status] || o.status,
        o.order_source || "", o.assigned_to || "",
        itemsOf(o).map(x => x.code || x.product_code || "").filter(Boolean).join("; "),
        itemsOf(o).map(x => `${itemName(x)} x${itemQty(x)}`).join("; "),
        o.coupon || "", o.phone || "", o.courier || "", payLabel(o),
        cleanNote(o.order_notes), o.assigned_to || "",
        o.status === "cancelled" ? (o.sub_status || "") : "",
        o.followup_at ? fmtDate(o.followup_at).full : "", o.assigned_to || "",
        o.followup_note || "", o.supervised_by || "",
      ].map(cell).join(","));
    }
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gadgethobe-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Exported ${rows.length} order(s).`);
  } catch (e) { toast("Export failed: " + e.message, true); }
  btn.disabled = false; btn.textContent = "Export CSV";
};

/* ---------------- Bulk update ---------------- */
function fillStatusSelects() {
  const statusOpts = STATUSES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("");
  const subOpts = SUB_STATUSES.map(s => `<option value="${esc(s)}">${esc(s || "None")}</option>`).join("");
  $("#bulkStatus").innerHTML = statusOpts;
  $("#bulkSubStatus").innerHTML = subOpts;
  $("#dStatus").innerHTML = statusOpts;
  $("#eStatus").innerHTML = statusOpts;
  $("#dSubStatus").innerHTML = subOpts;
  $("#eSubStatus").innerHTML = subOpts;
}
function updateBulkBar() {
  $("#bulkBar").classList.toggle("show", selected.size > 0);
  $("#bulkCount").textContent = `${selected.size} selected`;
}
$("#checkAll").addEventListener("change", e => {
  orders.forEach(o => e.target.checked ? selected.add(o.id) : selected.delete(o.id));
  renderRows();
  updateBulkBar();
});
$("#bulkClear").onclick = () => {
  selected.clear();
  $("#checkAll").checked = false;
  renderRows();
  updateBulkBar();
};
$("#bulkApply").onclick = async () => {
  if (!selected.size) return;
  const status = $("#bulkStatus").value;
  const sub = $("#bulkSubStatus").value;
  const note = $("#bulkNote").value.trim();
  const ok = await confirmDialog(
    `Update ${selected.size} order(s) to "${STATUS_LABEL[status]}"${sub ? ` (${sub})` : ""}? This will also add a timeline entry to each order.`);
  if (!ok) return;

  const btn = $("#bulkApply");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Updating…';
  let done = 0, failed = 0;
  for (const id of selected) {
    const okOne = await updateOrder(id, { status, sub_status: sub, note });
    okOne ? done++ : failed++;
  }
  btn.disabled = false;
  btn.textContent = "Apply to selected";
  $("#bulkNote").value = "";
  toast(failed ? `${done} updated, ${failed} failed.` : `${done} order(s) updated to ${STATUS_LABEL[status]}.`, failed > 0);
  loadCounts();
  loadOrders();
};

/* Shared update: orders row + history insert. Returns true/false. */
async function updateOrder(id, { status, sub_status, note, assigned_to, supervised_by }) {
  const patch = { status };
  if (erpColsOk) {
    if (sub_status !== undefined) patch.sub_status = sub_status || null;
    if (note !== undefined && note !== "") patch.order_notes = note;
    if (assigned_to !== undefined) patch.assigned_to = assigned_to || null;
    if (supervised_by !== undefined) patch.supervised_by = supervised_by || null;
  }
  const { error } = await db.from("orders").update(patch).eq("id", id);
  if (error) {
    if (/sub_status|order_notes|assigned_to|order_source|order_concern|serial_code|courier|pickup_date|shipping|discount|extra_charge|coupon|total_paid|city|division|district|area|postcode|address2|delivery_instruction|followup|consignment|courier_status|cod_collected|refund_|return_condition|discount_type|deleted_at|stock_applied|column/i.test(error.message)) {
      erpColsOk = false;
      $("#schemaBanner").classList.add("show");
      const retry = await db.from("orders").update({ status }).eq("id", id);
      if (retry.error) return false;
    } else return false;
  }
  const { error: hErr } = await db.from("order_history").insert({
    order_id: id,
    status,
    sub_status: sub_status || null,
    note: note || null,
    changed_by: user.email,
  });
  if (hErr && /order_history|relation|does not exist/i.test(hErr.message)) {
    $("#schemaBanner").classList.add("show"); // history table missing; order itself updated
  }
  let ord = (currentOrder && currentOrder.id === id) ? currentOrder : orders.find(o => o.id === id);
  if (!ord && erpColsOk) {
    const { data } = await db.from("orders").select(ERP_COLS).eq("id", id).single();
    ord = data;
  }
  if (ord) { ord.status = status; await applyStockForStatus(ord, status); }
  return true;
}


/* ---------------- Stock ---------------- */
const STOCK_DEDUCT = ["confirmed", "payment-received", "shipped", "delivered"];
const STOCK_RESTORE = ["cancelled", "returned", "refunded"];
async function writeStockLedger(productId, productName, changeQty, reason, reference) {
  try {
    await db.from("stock_ledger").insert({
      product_id: productId || null, product_name: productName || null,
      change_qty: changeQty, reason: reason || null, reference: reference || null,
    });
  } catch (_) { /* ledger table may not exist yet; stock change itself already applied */ }
}
async function adjustStock(order, direction, reason) {
  // direction: -1 deduct, +1 restore. Returns list of warnings.
  const warnings = [];
  const byProduct = {};
  for (const x of itemsOf(order)) {
    const pid = x.product_id || x.id;
    if (!pid) continue;
    byProduct[pid] = (byProduct[pid] || 0) + itemQty(x);
  }
  for (const [pid, qty] of Object.entries(byProduct)) {
    const { data: p, error } = await db.from("products").select("id,name,stock").eq("id", pid).single();
    if (error || !p) { warnings.push(`stock not found for product ${pid}`); continue; }
    const next = Number(p.stock || 0) + direction * qty;
    if (next < 0) warnings.push(`"${p.name}" stock would go negative (${p.stock} − ${qty})`);
    const { error: uErr } = await db.from("products").update({ stock: next }).eq("id", pid);
    if (uErr) warnings.push(`stock update failed for "${p.name}": ${uErr.message}`);
    else await writeStockLedger(pid, p.name, direction * qty,
      reason || (direction < 0 ? "Order confirmed / stock deducted" : "Order cancelled-returned / stock restored"),
      order?.order_number || null);
  }
  return warnings;
}
async function applyStockForStatus(order, newStatus) {
  if (!erpColsOk || !order) return;
  try {
    if (STOCK_DEDUCT.includes(newStatus) && !order.stock_applied) {
      const w = await adjustStock(order, -1);
      const { error } = await db.from("orders").update({ stock_applied: true }).eq("id", order.id);
      if (!error) order.stock_applied = true;
      await db.from("order_history").insert({ order_id: order.id, status: newStatus,
        note: `Stock deducted for ${itemsOf(order).length} item(s)${w.length ? " · ⚠️ " + w.join("; ") : ""}`, changed_by: user.email });
      if (w.length) toast("Stock warning: " + w.join("; "), true);
    } else if (STOCK_RESTORE.includes(newStatus) && order.stock_applied) {
      const w = await adjustStock(order, +1);
      const { error } = await db.from("orders").update({ stock_applied: false }).eq("id", order.id);
      if (!error) order.stock_applied = false;
      await db.from("order_history").insert({ order_id: order.id, status: newStatus,
        note: `Stock restored${w.length ? " · ⚠️ " + w.join("; ") : ""}`, changed_by: user.email });
      if (w.length) toast("Stock warning: " + w.join("; "), true);
    }
  } catch (e) { toast("Stock update failed: " + e.message, true); }
}

/* ---------------- Dashboard ---------------- */
async function loadDashboard() {
  $("#dashSub").textContent = "Loading…";
  const { data, error } = await db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
    .order("created_at", { ascending: false }).limit(5000);
  if (error) { $("#dashSub").textContent = "Could not load: " + error.message; return; }
  const all = (data || []).filter(o => !o.deleted_at);
  const now = new Date();
  const startOf = daysAgo => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(0,0,0,0); return d; };
  const inRange = (o, from) => new Date(o.created_at) >= from;
  const sum = (rows, f) => rows.reduce((s, o) => s + f(o), 0);
  const periods = [["Today", startOf(0)], ["Last 7 days", startOf(6)], ["Last 30 days", startOf(29)]];
  const cards = periods.map(([label, from]) => {
    const rows = all.filter(o => inRange(o, from));
    return `<div class="card dash-card"><div class="k">${label} orders</div><div class="v">${rows.length}</div>
      <div class="s">Confirmed ${rows.filter(o=>o.status==="confirmed").length} · Delivered ${rows.filter(o=>o.status==="delivered").length} · Cancelled ${rows.filter(o=>o.status==="cancelled").length}</div></div>`;
  });
  const salesRows = all.filter(o => ["confirmed","payment-received","shipped","delivered","product-in-shop"].includes(o.status));
  const dueRows = all.filter(o => !["cancelled","returned","refunded"].includes(o.status));
  const shipped = all.filter(o => o.status === "shipped");
  const fuDue = all.filter(o => o.followup_at && new Date(o.followup_at) <= new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    && ["pending","confirmed"].includes(o.status)).length;
  cards.push(`<div class="card dash-card"><div class="k">Sales (confirmed+)</div><div class="v">${money(sum(salesRows, o=>Number(o.total||0)))}</div>
    <div class="s">${salesRows.length} orders · all time (max 5000)</div></div>`);
  cards.push(`<div class="card dash-card"><div class="k">Total due</div><div class="v">${money(sum(dueRows, dueOf))}</div>
    <div class="s">Open orders</div></div>`);
  cards.push(`<div class="card dash-card"><div class="k">COD to collect</div><div class="v">${money(sum(shipped, o=>Math.max(0, dueOf(o)-Number(o.cod_collected||0))))}</div>
    <div class="s">${shipped.length} delivery in progress</div></div>`);
  cards.push(`<div class="card dash-card"><div class="k">Follow-ups due</div><div class="v">${fuDue}</div>
    <div class="s">Due today or overdue</div></div>`);
  // Phase 2 cards: inventory value, supplier due, open warranty claims (graceful if tables missing)
  try {
    const { data: invProds } = await db.from("products").select("stock,cost_price").limit(2000);
    if (invProds) {
      const invValue = invProds.reduce((t, x) => t + Number(x.stock || 0) * Number(x.cost_price || 0), 0);
      const units = invProds.reduce((t, x) => t + Number(x.stock || 0), 0);
      cards.push(`<div class="card dash-card"><div class="k">Inventory value (cost)</div><div class="v">${money(invValue)}</div>
        <div class="s">${units} units in stock · ${invProds.length} products</div></div>`);
    }
  } catch (_) { /* cost_price column may not exist yet */ }
  try {
    const { data: purs } = await db.from("purchases").select("total_cost,paid").limit(5000);
    if (purs) {
      const due = purs.reduce((t, x) => t + Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0)), 0);
      cards.push(`<div class="card dash-card"><div class="k">Supplier due</div><div class="v">${money(due)}</div>
        <div class="s">${purs.length} purchase entries</div></div>`);
    }
  } catch (_) { /* purchases table may not exist yet */ }
  try {
    const { count: openClaims } = await db.from("warranty_claims")
      .select("id", { count: "exact", head: true }).in("status", ["Received", "In Service", "Ready"]);
    if (openClaims != null) cards.push(`<div class="card dash-card"><div class="k">Open warranty claims</div><div class="v">${openClaims}</div>
      <div class="s">Received / In Service / Ready</div></div>`);
  } catch (_) { /* warranty_claims table may not exist yet */ }
  if (!isAgent()) {
    try {
      const ad = await fetchAccountsData();
      if (!ad.error) {
        const bal = accountBalances(ad);
        const totBal = Object.values(bal).reduce((t, v) => t + v, 0);
        const pl30 = computePL(ad, startOf(29), new Date());
        cards.push(`<div class="card dash-card"><div class="k">Total balance (accounts)</div><div class="v">${money(totBal)}</div>
          <div class="s">${ad.accounts.length} account(s)</div></div>`);
        cards.push(`<div class="card dash-card"><div class="k">Net profit (30 days)</div><div class="v">${money(pl30.net)}</div>
          <div class="s">Sales ${money(pl30.sales)} · Expenses ${money(pl30.expenses)}</div></div>`);
      }
    } catch (_) { /* accounts tables may not exist yet */ }
  }
  $("#dashCards").innerHTML = cards.join("");
  $("#dashSub").textContent = `${all.length} orders loaded`;
  const kvRows = pairs => pairs.length ? pairs.map(([k,v]) =>
    `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`).join("")
    : `<p style="color:var(--muted);margin:0">No data.</p>`;
  const group = (rows, keyFn) => {
    const m = {};
    for (const o of rows) { const k = keyFn(o) || "—"; (m[k] = m[k] || []).push(o); }
    return Object.entries(m).sort((a,b)=>b[1].length-a[1].length);
  };
  $("#dashStatus").innerHTML = kvRows(STATUSES.map(([v,l]) =>
    [l, `${all.filter(o=>o.status===v).length} · ${money(sum(all.filter(o=>o.status===v), o=>Number(o.total||0)))}`])
    .filter(([,v]) => !v.startsWith("0 ")));
  $("#dashSource").innerHTML = kvRows(group(all, o=>o.order_source).map(([k,rows]) =>
    [k, `${rows.length} orders · ${money(sum(rows,o=>Number(o.total||0)))}`]));
  $("#dashStaff").innerHTML = kvRows(group(all, o=>o.assigned_to).map(([k,rows]) =>
    [k, `${rows.length} orders · Delivered ${rows.filter(o=>o.status==="delivered").length} · Cancelled ${rows.filter(o=>o.status==="cancelled").length}`]));
  const { data: prods } = await db.from("products").select("id,name,stock,sku").lte("stock", 3)
    .order("stock", { ascending: true }).limit(50);
  $("#dashLowStock").innerHTML = kvRows((prods || []).map(p =>
    [`${p.name}${p.sku ? " ("+p.sku+")" : ""}`, `Stock ${p.stock ?? 0}`]));
  const courierRows = group(all.filter(o=>o.courier && (["shipped","delivered","returned"].includes(o.status) || o.courier_status)), o=>o.courier);
  $("#dashCourier").innerHTML = kvRows(courierRows.map(([k,rows]) => {
    const due = sum(rows, dueOf), collected = sum(rows, o=>Number(o.cod_collected||0));
    return [k, `${rows.length} parcels · COD due ${money(due)} · Collected ${money(collected)} · Remaining ${money(Math.max(0,due-collected))}`];
  }));
  const today = all.filter(o => inRange(o, startOf(0)));
  const todayDelivered = today.filter(o=>o.status==="delivered");
  $("#dashClosing").innerHTML = kvRows([
    ["Orders today", today.length],
    ["Delivered today (placed today)", todayDelivered.length],
    ["COD collected (orders placed today)", money(sum(today, o=>Number(o.cod_collected||0)))],
    ["Payments paid (orders placed today)", money(sum(today, totalPaidOf))],
    ["Refunds recorded", money(sum(all, o=>Number(o.refund_amount||0)))],
  ]);
  loadPathaoDashNote();
}
$("#dashReloadBtn").onclick = loadDashboard;

/* ---------------- Detail ---------------- */
async function openDetail(id) {
  let order = orders.find(o => o.id === id);
  if (!order) {
    const { data } = await db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS).eq("id", id).single();
    order = data;
  }
  if (!order) { toast("Order not found.", true); return; }
  currentOrder = order;
  renderDetail(order);
  applyOrderLock(order);
  showView("detail");
  window.scrollTo({ top: 0, behavior: "smooth" });
  loadTimeline(order.id);
}
const VIEW_PERM = { list:"menu.orders", detail:"menu.orders", edit:"menu.orders",
  dashboard:"menu.dashboard", settings:"menu.settings", staff:"menu.staff",
  coupons:"menu.coupons", notices:"menu.notices", pending:"menu.orders",
  inventory:"menu.inventory", purchases:"menu.purchases", warranty:"menu.warranty",
  accounts:"menu.accounts", targets:"menu.targets", calllog:"menu.calllog",
  abandoned:"menu.abandoned", reviews:"menu.reviews" };
let currentView = "list";
function showView(name) {
  const need = VIEW_PERM[name];
  if (need && !can(need)) {
    toast("This section is not assigned to you. Ask admin to enable it in Team & Access.", true);
    if (name !== currentView) return;
    name = can("menu.orders") ? "list" : can("menu.dashboard") ? "dashboard" : "settings";
    if (VIEW_PERM[name] && !can(VIEW_PERM[name])) name = "settings";
  }
  currentView = name;
  $("#listView").classList.toggle("hidden", name !== "list");
  $("#detailView").classList.toggle("hidden", name !== "detail");
  $("#editView").classList.toggle("hidden", name !== "edit");
  $("#dashboardView").classList.toggle("hidden", name !== "dashboard");
  $("#settingsView").classList.toggle("hidden", name !== "settings");
  $("#staffView").classList.toggle("hidden", name !== "staff");
  $("#couponsView").classList.toggle("hidden", name !== "coupons");
  $("#noticesView").classList.toggle("hidden", name !== "notices");
  $("#pendingView").classList.toggle("hidden", name !== "pending");
  $("#inventoryView").classList.toggle("hidden", name !== "inventory");
  $("#purchasesView").classList.toggle("hidden", name !== "purchases");
  $("#warrantyView").classList.toggle("hidden", name !== "warranty");
  $("#accountsView").classList.toggle("hidden", name !== "accounts");
  $("#targetsView").classList.toggle("hidden", name !== "targets");
  $("#callLogView").classList.toggle("hidden", name !== "calllog");
  $("#abandonedView").classList.toggle("hidden", name !== "abandoned");
  $("#reviewsView").classList.toggle("hidden", name !== "reviews");
  sidebar.classList.remove("open"); scrim.classList.remove("show");
}
function backToList() {
  showView("list");
  currentOrder = null;
  loadCounts();
  loadOrders();
}
$("#backBtn").onclick = backToList;
$("#crumbList").onclick = e => { e.preventDefault(); backToList(); };

function infoItem(icon, k, v) {
  return `<div class="item"><span class="ico">${icon}</span>
    <div><div class="k">${esc(k)}</div><div class="v">${esc(v || "—")}</div></div></div>`;
}

function renderDetail(o) {
  $("#detailTitle").textContent = `Order ${o.order_number}`;
  const paid = totalPaidOf(o);
  const due = Math.max(0, Number(o.total || 0) - paid);

  $("#summaryStrip").innerHTML = [
    ["Order ID", esc(o.order_number)],
    ["Assigned To", esc(o.assigned_to || "—")],
    ["Order Status", statusTag(o)],
    ["Bill Payment Status", `<span class="pay-pill ${payPillCls(o)}">${payState(o)}</span> <span style="font-size:13px;color:var(--muted)">${esc(payLabel(o))}</span>`],
  ].map(([k, v]) => `<div class="cell"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");

  const items = itemsOf(o);
  const opt = (list, cur) => (cur && !list.includes(cur) ? [cur, ...list] : list).map(v => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
  $("#itemRows").innerHTML = items.length ? items.map((x, i) => {
    const qty = itemQty(x), price = itemPrice(x);
    const meta = `Color: ${esc(x.color || "Any")}, Variant: ${esc(x.variant || "Any")} | Code: ${esc(x.code || x.product_code || "—")}, Source: ${esc(x.source || x.product_source || "—")} | ${esc(x.product_status || x.location || "—")}${x.serial ? ` | Serial: ${esc(x.serial)}` : ""}${x.note ? `<br>Note: ${esc(x.note)}` : ""}`;
    return `<tr><td><b>${esc(itemName(x))}</b><span class="small" style="display:block">${meta}</span>
        <div class="item-ctrl">
          <select data-item-source="${i}" aria-label="Product Source">${opt(PRODUCT_SOURCES, x.product_source || x.source || "In stock")}</select>
          <select data-item-status="${i}" aria-label="Product Status">${opt(PRODUCT_STATUSES, x.product_status || x.location || "Inventory")}</select>
        </div></td>
      <td><div class="item-ctrl" style="margin:0"><input data-item-code="${i}" value="${esc(x.product_code || x.code || "")}" placeholder="Product Code"></div></td>
      <td class="num">${money(price)}</td><td class="num">${qty}</td><td class="num"><b>${money(price * qty)}</b></td></tr>`;
  }).join("") : `<tr><td colspan="5" style="color:var(--muted)">No items recorded.</td></tr>`;
  const saveItems = async () => {
    const { error } = await db.from("orders").update({ items: currentOrder.items }).eq("id", currentOrder.id);
    toast(error ? "Item update failed." : "Item updated.", !!error);
  };
  $("#itemRows").querySelectorAll("[data-item-code]").forEach(inp =>
    inp.addEventListener("change", () => { const it = currentOrder.items[Number(inp.dataset.itemCode)]; it.product_code = it.code = inp.value.trim(); saveItems(); }));
  $("#itemRows").querySelectorAll("[data-item-source]").forEach(sel =>
    sel.addEventListener("change", () => { const it = currentOrder.items[Number(sel.dataset.itemSource)]; it.product_source = it.source = sel.value; saveItems(); }));
  $("#itemRows").querySelectorAll("[data-item-status]").forEach(sel =>
    sel.addEventListener("change", () => { const it = currentOrder.items[Number(sel.dataset.itemStatus)]; it.product_status = it.location = sel.value; saveItems(); }));

  const subtotal = o.subtotal ?? (Number(o.total || 0) - Number(o.delivery_charge || 0));
  const mins = Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000));
  const procTime = `${Math.floor(mins / 60)}h ${mins % 60}min`;
  $("#totalsBlock").innerHTML = `
    <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
    <div class="row"><span>Coupon</span><span>${esc(o.coupon || "—")}</span></div>
    <div class="row"><span>Discount</span><span>− ${money(o.discount)}</span></div>
    <div class="row"><span>Extra Charge</span><span>${money(o.extra_charge)}</span></div>
    <div class="row"><span>Courier charge</span><span>${money(o.shipping_total ?? o.delivery_charge)}</span></div>
    <div class="row grand"><span>Total</span><span>${money(o.total)}</span></div>
    <div class="row"><span>Processing Time</span><span>${procTime}</span></div>
    <div class="row"><span>Total Paid</span><span class="paid">${money(paid)}</span></div>
    <div class="row"><span>Total Due</span><span class="due">${money(due)}</span></div>`;

  $("#customerInfo").innerHTML =
    infoItem("👤", "Name", o.customer_name) +
    infoItem("📞", "Phone", o.phone) +
    infoItem("✉️", "Email", o.email) +
    infoItem("🗓️", "Ordered at", fmtDate(o.created_at).full);

  $("#deliveryInfo").innerHTML =
    infoItem("👤", "Name", o.shipping_name || o.customer_name) +
    infoItem("📞", "Phone", o.shipping_phone || o.phone) +
    infoItem("✉️", "Email", o.shipping_email || o.email) +
    infoItem("📍", "Address", o.shipping_address || o.address) +
    infoItem("🏙️", "City", o.shipping_city || o.city) +
    infoItem("🚚", "Delivery Area", areaLabel(o));

  const noteEl = $("#noteText");
  const cleanedNote = cleanNote(o.order_notes);
  noteEl.textContent = cleanedNote || "No note added yet.";
  noteEl.classList.toggle("empty-note", !cleanedNote);

  $("#payDelInfo").innerHTML = [
    ["Payment Type", payLabel(o)],
    ["Delivery Area", areaLabel(o)],
    ["Payment Status", payState(o)],
    ["Order Status", STATUS_LABEL[o.status] || o.status],
    ["Sub-status", o.sub_status || "None"],
    ["Order Source", o.order_source || "—"],
    ["Order Concern", o.order_concern || "—"],
    ["Serial Code", o.serial_code || "—"],
  ].map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("");

  fillStaffSelects();
  $("#dAssigned").value = o.assigned_to || "";
  $("#dStatus").value = o.status;
  $("#dSubStatus").value = SUB_STATUSES.includes(o.sub_status) ? o.sub_status : "";
  $("#dNotes").value = "";
  $("#updateMessage").textContent = "";
  $("#miniHistory").innerHTML = "";
  $("#dSupervised").value = o.supervised_by || localStorage.getItem("gh-supervised-" + o.id) || "";
  $("#dCourier").value = o.courier || "";
  $("#dPickupDate").value = (o.pickup_date || "").slice(0, 10);
  $("#dShippingTotal").value = o.shipping_total ?? "";
  $("#dShippingPaid").value = o.shipping_paid ?? "";
  $("#dConsignment").value = o.consignment_id || "";
  $("#dCourierStatus").value = o.courier_status || "";
  $("#dCodCollected").value = o.cod_collected ?? "";
  $("#ptCollect").value = dueOf(o);
  $("#pathaoSyncBtn").disabled = !o.consignment_id;
  loadPathaoCities();
  const refundRelated = ["refund-request","pending-refund","refunded","returned","non-refundable"].includes(o.status)
    || o.refund_amount || o.return_condition;
  $("#refundCard").classList.toggle("hidden", !refundRelated);
  $("#rfAmount").value = o.refund_amount ?? "";
  $("#rfMethod").value = o.refund_method || "";
  $("#rfDate").value = (o.refund_date || "").slice(0, 10);
  $("#rfCondition").value = o.return_condition || "";
  $("#rfRestock").checked = false;
  $("#courierStatus").innerHTML = o.courier ? [
    ["Courier", o.courier],
    ["Pickup Date", o.pickup_date ? fmtDate(o.pickup_date).date : "—"],
    ["Shipping Total", money(o.shipping_total)],
    ["Shipping Paid", money(o.shipping_paid)],
    ["Shipping Due", money(Math.max(0, Number(o.shipping_total||0) - Number(o.shipping_paid||0)))],
    ["Consignment ID", o.consignment_id || "—"],
    ["Courier Status", o.courier_status || "—"],
    ["COD Collected", money(o.cod_collected)],
    ["COD Remaining", money(Math.max(0, dueOf(o) - Number(o.cod_collected || 0)))],
  ].map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("")
  : `<div class="empty" style="padding:28px"><div class="art">📭</div><p style="margin:0">No data</p></div>`;
  loadPayments(o.id);
  $("#detailContactActions").innerHTML = contactBtns(o, true);
  $("#detailContactActions").querySelector("[data-wa]")?.addEventListener("click", () => openWa(currentOrder));
  // Follow-up card
  $("#fuAt").value = o.followup_at ? (() => { const d = new Date(o.followup_at); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); })() : "";
  $("#fuNote").value = o.followup_note || "";
  $("#fuLogNote").value = "";
  loadFollowups(o.id);
  // Customer history panel
  $("#customerHistory").innerHTML = `<p style="color:var(--muted);margin:0">Loading…</p>`;
  fetchCustomerOrders(o.phone).then(rows => {
    if (currentOrder?.id !== o.id) return;
    $("#customerHistory").innerHTML = rows.length ? customerHistoryHtml(rows, o.id)
      : `<p style="color:var(--muted);margin:0">No previous orders for this number.</p>`;
  });
}

async function loadTimeline(orderId) {
  const wrap = $("#timelineWrap");
  wrap.innerHTML = `<div class="skel"><div class="bar" style="width:60%"></div></div>`;
  const { data, error } = await db.from("order_history")
    .select("status,sub_status,note,changed_by,created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });
  if (error) {
    wrap.innerHTML = `<p style="color:var(--muted);margin:0">Timeline is not available yet — run the ERP SQL migration in Supabase to enable order history.</p>`;
    $("#miniHistory").innerHTML = "";
    return;
  }
  const rows = data || [];
  if (!rows.length) {
    wrap.innerHTML = `<p style="color:var(--muted);margin:0">No status changes recorded yet. Updates you make will appear here.</p>`;
    $("#miniHistory").innerHTML = "";
    return;
  }
  wrap.innerHTML = `<div class="timeline">${rows.map(h => `
    <div class="tl-item">
      <span class="dot"></span>
      <div class="tl-head">
        <span class="tag tag-${esc(h.status || "pending")}">${esc(STATUS_LABEL[h.status] || h.status || "—")}</span>
        ${h.sub_status ? `<span class="tl-sub">${esc(h.sub_status)}</span>` : ""}
      </div>
      ${h.note ? `<div class="tl-note">${esc(h.note)}</div>` : ""}
      <div class="tl-meta">${esc(h.changed_by || "—")} · ${esc(fmtDate(h.created_at).full)}</div>
    </div>`).join("")}</div>`;

  const last = rows[0];
  $("#miniHistory").innerHTML =
    `Last update: <b>${esc(STATUS_LABEL[last.status] || last.status)}</b>${last.sub_status ? " · " + esc(last.sub_status) : ""}<br>
     by ${esc(last.changed_by || "—")} · ${esc(fmtDate(last.created_at).full)}`;
}

$("#updateBtn").onclick = async () => {
  if (!currentOrder) return;
  const status = $("#dStatus").value;
  const sub = $("#dSubStatus").value;
  const note = $("#dNotes").value.trim();
  let assigned = $("#dAssigned").value.trim();
  if (assigned === "__new__") assigned = (prompt("Staff name:") || "").trim();
  const supervised = $("#dSupervised").value.trim();
  const btn = $("#updateBtn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Updating…';

  const ok = await updateOrder(currentOrder.id, {
    status, sub_status: sub, note, assigned_to: assigned, supervised_by: supervised,
  });

  btn.disabled = false;
  btn.textContent = "Update";
  const msg = $("#updateMessage");
  if (!ok) {
    msg.textContent = "Update failed. Please try again.";
    msg.className = "form-msg error";
    toast("Order update failed.", true);
    return;
  }
  msg.textContent = "";
  Object.assign(currentOrder, {
    status,
    sub_status: sub || null,
    assigned_to: assigned || null,
    supervised_by: supervised || null,
    ...(note ? { order_notes: note } : {}),
  });
  renderDetail(currentOrder);
  loadTimeline(currentOrder.id);
  loadCounts();
  toast(`Order ${currentOrder.order_number} updated to ${STATUS_LABEL[status]}.`);
};

/* ---------------- Sidebar nav ---------------- */
$("#orderNavToggle").onclick = () => {
  const g = $("#orderNavGroup");
  g.classList.toggle("closed");
  $("#orderNavToggle").setAttribute("aria-expanded", String(!g.classList.contains("closed")));
};
document.querySelectorAll("[data-nav]").forEach(a =>
  a.addEventListener("click", e => {
    if (a.dataset.perm && !can(a.dataset.perm)) { e.preventDefault(); toast("This section is not assigned to you.", true); return; }
    e.preventDefault();
    document.querySelectorAll("[data-nav]").forEach(x => x.classList.toggle("active", x === a));
    const nav = a.dataset.nav;
    if (nav === "add") { openEdit(null); return; }
    if (nav === "dashboard") { showView("dashboard"); loadDashboard(); return; }
    if (nav === "settings") { showView("settings"); loadSettingsSecurity(); return; }
    if (nav === "staff") { showView("staff"); loadStaffView(); return; }
    if (nav === "coupons") { showView("coupons"); loadCoupons(); return; }
    if (nav === "notices") { showView("notices"); loadNotices(); return; }
    if (nav === "abandoned") { showView("abandoned"); loadAbandoned(); return; }
    if (nav === "reviews") { showView("reviews"); loadReviews(); return; }
    if (nav === "pending-products") { showView("pending"); loadPendingProducts(); return; }
    if (nav === "inventory") { showView("inventory"); loadInventory(); return; }
    if (nav === "purchases") { showView("purchases"); loadPurchases(); return; }
    if (nav === "warranty") { showView("warranty"); loadWarranty(); return; }
    if (nav === "accounts") { if (!can("menu.accounts")) { toast("Accounts access is not assigned to you.", true); return; } showView("accounts"); loadAccounts(); return; }
    if (nav === "targets") { showView("targets"); loadTargets(); return; }
    if (nav === "calllog") { showView("calllog"); loadCallLog(); return; }
    if (nav === "backup") { exportBackup(); return; }
    if (nav === "list") clearNewOrderAlert();
    extraFilter = nav === "pre" ? "pre" : nav === "failed" ? "failed" : nav === "followup" ? "followup" : nav === "computer" ? "computer" : null;
    const radioVal = nav === "failed" ? "cancelled" : "all";
    const r = document.querySelector(`input[name="statusFilter"][value="${radioVal}"]`);
    if (r) r.checked = true;
    page = 1;
    showView("list");
    loadOrders();
  }));

/* ---------------- Courier update ---------------- */
$("#courierUpdateBtn").onclick = async () => {
  if (!currentOrder) return;
  const patch = {
    courier: $("#dCourier").value || null,
    pickup_date: $("#dPickupDate").value || null,
    shipping_total: Number($("#dShippingTotal").value) || 0,
    shipping_paid: Number($("#dShippingPaid").value) || 0,
    consignment_id: $("#dConsignment").value.trim() || null,
    courier_status: $("#dCourierStatus").value || null,
    cod_collected: Number($("#dCodCollected").value) || 0,
  };
  patch.delivery_charge = patch.shipping_total;
  patch.total = orderTotal({ ...currentOrder, shipping_total: patch.shipping_total });
  const btn = $("#courierUpdateBtn");
  btn.disabled = true;
  const { error } = await db.from("orders").update(patch).eq("id", currentOrder.id);
  btn.disabled = false;
  if (error) { toast("Courier update failed: " + error.message, true); return; }
  Object.assign(currentOrder, patch);
  await db.from("order_history").insert({
    order_id: currentOrder.id, status: currentOrder.status,
    note: `Courier updated: ${patch.courier || "—"}${patch.consignment_id ? " · Consignment " + patch.consignment_id : ""}${patch.courier_status ? " · " + patch.courier_status : ""} · COD collected ${money(patch.cod_collected)}, shipping ${money(patch.shipping_total)}, paid ${money(patch.shipping_paid)}, new total ${money(patch.total)}, due ${money(Math.max(0, patch.total - totalPaidOf(currentOrder)))}`,
    changed_by: user.email,
  });
  renderDetail(currentOrder);
  loadTimeline(currentOrder.id);
  toast("Courier charges updated.");
};

/* ---------------- Pathao Courier automation ---------------- */
let pathaoCitiesLoaded = false;
let pathaoCities = [];
const pathaoZoneCache = new Map(), pathaoAreaCache = new Map();
let ptLastCharge = null, ptApplyingCharge = false;
async function pathaoCall(action, payload = {}) {
  const { data: { session } } = await db.auth.getSession();
  if (!session?.access_token) throw new Error("Not signed in");
  const res = await fetch("/api/pathao", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (data.configured === false) throw new Error("Pathao API credentials not configured — add PATHAO_CLIENT_ID / SECRET / USERNAME / PASSWORD in Cloudflare Pages settings.");
  if (!res.ok || data.ok === false) throw new Error(data.error || data.message || `Pathao error (${res.status})`);
  return data;
}
const ptList = data => data?.data?.data || data?.data || [];
function fillSelect(sel, rows, idKey, nameKey, placeholder) {
  sel.innerHTML = `<option value="">${esc(placeholder)}</option>` +
    rows.map(r => `<option value="${esc(r[idKey])}">${esc(r[nameKey])}</option>`).join("");
}
const ptNorm = v => String(v || "").toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, " ").trim();
function ptBestMatch(rows, nameKey, texts) {
  const wanted = texts.map(ptNorm).filter(Boolean);
  if (!wanted.length || !rows.length) return null;
  let best = null, bestScore = 0;
  for (const r of rows) {
    const name = ptNorm(r[nameKey]);
    if (!name) continue;
    let score = 0;
    for (const w of wanted) {
      if (w === name) score = Math.max(score, 100);
      else if (w.startsWith(name) || name.startsWith(w)) score = Math.max(score, 80);
      else if (w.includes(name) || name.includes(w)) score = Math.max(score, 60);
      else {
        const tokens = name.split(" ").filter(t => t.length > 2);
        const hit = tokens.filter(t => w.split(" ").includes(t)).length;
        if (hit) score = Math.max(score, 20 + hit * 10);
      }
    }
    if (score > bestScore) { bestScore = score; best = r; }
  }
  return bestScore >= 30 ? best : null;
}
const ptOrderTexts = o => [
  o?.shipping_city, o?.city, o?.shipping_district, o?.district, o?.division,
  o?.shipping_area, o?.area, o?.shipping_address, o?.address,
  o?.shipping_address2, o?.address2,
].filter(Boolean);
async function ptZones(cityId) {
  if (!pathaoZoneCache.has(cityId)) {
    const data = await pathaoCall("zones", { city_id: Number(cityId) });
    pathaoZoneCache.set(cityId, ptList(data));
  }
  return pathaoZoneCache.get(cityId);
}
async function ptAreas(zoneId) {
  if (!pathaoAreaCache.has(zoneId)) {
    const data = await pathaoCall("areas", { zone_id: Number(zoneId) });
    pathaoAreaCache.set(zoneId, ptList(data));
  }
  return pathaoAreaCache.get(zoneId);
}
async function ptMatchLocation(o) {
  // Returns {city, zone, area} rows (zone/area may be null) for bulk booking.
  if (!pathaoCities.length) {
    const data = await pathaoCall("cities");
    pathaoCities = ptList(data);
  }
  const texts = ptOrderTexts(o);
  const city = ptBestMatch(pathaoCities, "city_name", texts);
  if (!city) return { city: null, zone: null, area: null };
  const zones = await ptZones(city.city_id);
  const zone = ptBestMatch(zones, "zone_name", texts);
  let area = null;
  if (zone) area = ptBestMatch(await ptAreas(zone.zone_id), "area_name", texts);
  return { city, zone, area };
}
async function loadPathaoCities() {
  try {
    if (!pathaoCitiesLoaded) {
      const ping = await pathaoCall("ping").catch(e => ({ configured: false, error: e.message }));
      $("#pathaoCfgNote").textContent = ping.configured
        ? `Pathao connected${ping.stores ? ` · ${ping.stores} store(s)` : ""}`
        : "Pathao not configured yet (API credentials pending).";
      if (!ping.configured) return;
      const data = await pathaoCall("cities");
      pathaoCities = ptList(data);
      fillSelect($("#ptCity"), pathaoCities, "city_id", "city_name", "Select City");
      pathaoCitiesLoaded = true;
    }
    await ptAutoSelectLocation(currentOrder);
  } catch (e) {
    $("#pathaoCfgNote").textContent = e.message;
  }
}
async function ptAutoSelectLocation(o) {
  if (!o || !pathaoCities.length) return;
  const texts = ptOrderTexts(o);
  const city = ptBestMatch(pathaoCities, "city_name", texts);
  if (!city) { $("#ptPriceNote").textContent = ""; return; }
  $("#ptCity").value = city.city_id;
  await loadPathaoZones(true);
}
async function loadPathaoZones(auto = false) {
  const cityId = $("#ptCity").value;
  $("#ptZone").innerHTML = `<option value="">Loading…</option>`;
  $("#ptArea").innerHTML = `<option value="">Select zone first</option>`;
  if (!cityId) { $("#ptZone").innerHTML = `<option value="">Select city first</option>`; return; }
  try {
    const zones = await ptZones(cityId);
    fillSelect($("#ptZone"), zones, "zone_id", "zone_name", "Select Zone");
    if (auto && currentOrder) {
      const zone = ptBestMatch(zones, "zone_name", ptOrderTexts(currentOrder));
      if (zone) { $("#ptZone").value = zone.zone_id; await loadPathaoAreas(true); return; }
    }
    fetchPathaoPrice();
  } catch (e) { toast(e.message, true); }
}
async function loadPathaoAreas(auto = false) {
  const zoneId = $("#ptZone").value;
  $("#ptArea").innerHTML = `<option value="">Loading…</option>`;
  if (!zoneId) { $("#ptArea").innerHTML = `<option value="">Select zone first</option>`; return; }
  try {
    const areas = await ptAreas(zoneId);
    fillSelect($("#ptArea"), areas, "area_id", "area_name", "Select Area");
    if (auto && currentOrder) {
      const area = ptBestMatch(areas, "area_name", ptOrderTexts(currentOrder));
      if (area) $("#ptArea").value = area.area_id;
    }
    fetchPathaoPrice();
  } catch (e) { toast(e.message, true); }
}
$("#ptCity").onchange = () => loadPathaoZones(false);
$("#ptZone").onchange = () => loadPathaoAreas(false);
$("#ptWeight").onchange = fetchPathaoPrice;
$("#ptDeliveryType").onchange = fetchPathaoPrice;

async function applyPathaoCharge(charge) {
  const o = currentOrder;
  if (!o || ptApplyingCharge) return;
  ptApplyingCharge = true;
  const patch = { shipping_total: charge, delivery_charge: charge };
  patch.total = orderTotal({ ...o, shipping_total: charge });
  const { error } = await db.from("orders").update(patch).eq("id", o.id);
  ptApplyingCharge = false;
  if (error) { toast("Shipping charge save failed: " + error.message, true); return; }
  Object.assign(o, patch);
  await db.from("order_history").insert({ order_id: o.id, status: o.status,
    note: `Pathao delivery charge applied: ${money(charge)} · New total ${money(patch.total)} · Due ${money(dueOf(o))}`,
    changed_by: user.email });
  renderDetail(o); loadTimeline(o.id);
  toast(`Pathao charge ${money(charge)} applied to Shipping Total.`);
}
$("#ptApplyCharge").onclick = () => { if (ptLastCharge != null) applyPathaoCharge(ptLastCharge); };
async function fetchPathaoPrice() {
  const city = Number($("#ptCity").value), zone = Number($("#ptZone").value);
  const note = $("#ptPriceNote"), applyBtn = $("#ptApplyCharge");
  if (!city || !zone || !currentOrder) { note.textContent = ""; applyBtn.classList.add("hidden"); return; }
  try {
    const data = await pathaoCall("price", {
      recipient_city: city, recipient_zone: zone, item_type: 2,
      delivery_type: Number($("#ptDeliveryType").value) || 48,
      item_weight: Number($("#ptWeight").value) || 0.5,
    });
    const d = data.data || {};
    const charge = Number(d.final_price ?? d.price ?? d.total_price ?? d.charge);
    if (!Number.isFinite(charge)) { note.textContent = ""; return; }
    ptLastCharge = charge;
    const current = Number(currentOrder.shipping_total || 0);
    if (!current) {
      note.textContent = `Pathao delivery charge: ${money(charge)} — applying to Shipping Total…`;
      applyBtn.classList.add("hidden");
      await applyPathaoCharge(charge);
    } else if (current === charge) {
      note.textContent = `Pathao delivery charge: ${money(charge)} (already the Shipping Total).`;
      applyBtn.classList.add("hidden");
    } else {
      note.textContent = `Pathao delivery charge: ${money(charge)} · Current Shipping Total: ${money(current)}.`;
      applyBtn.classList.remove("hidden");
    }
  } catch (e) {
    note.textContent = "Pathao charge: " + e.message;
    applyBtn.classList.add("hidden");
  }
}

let ptConfirmResolve = null;
function ptConfirmDialog(title, html, okLabel = "Confirm booking") {
  $("#ptConfirmTitle").textContent = title;
  $("#ptConfirmBody").innerHTML = html;
  $("#ptConfirmOk").textContent = okLabel;
  $("#ptConfirmCancel").classList.remove("hidden");
  $("#ptConfirmBack").classList.add("show");
  $("#ptConfirmOk").focus();
  return new Promise(res => { ptConfirmResolve = res; });
}
function ptResultDialog(title, html) {
  $("#ptConfirmTitle").textContent = title;
  $("#ptConfirmBody").innerHTML = html;
  $("#ptConfirmOk").textContent = "Close";
  $("#ptConfirmCancel").classList.add("hidden");
  $("#ptConfirmBack").classList.add("show");
  return new Promise(res => { ptConfirmResolve = res; });
}
function closePtConfirm(v) {
  $("#ptConfirmBack").classList.remove("show");
  if (ptConfirmResolve) ptConfirmResolve(v);
  ptConfirmResolve = null;
}
$("#ptConfirmOk").onclick = () => closePtConfirm(true);
$("#ptConfirmCancel").onclick = () => closePtConfirm(false);
$("#ptConfirmBack").addEventListener("click", e => { if (e.target === e.currentTarget) closePtConfirm(false); });

const ptSelText = sel => sel.selectedOptions?.[0]?.textContent || "—";
async function bookPathaoOrder(o, { city, zone, area, weight = 0.5, deliveryType = 48, collect }) {
  const data = await pathaoCall("create", {
    merchant_order_id: o.order_number,
    recipient_name: o.shipping_name || o.customer_name,
    recipient_phone: String(o.shipping_phone || o.phone || "").replace(/\D/g, "").slice(-11),
    recipient_address: [o.shipping_address || o.address, o.shipping_address2 || o.address2, o.shipping_area || o.area].filter(Boolean).join(", "),
    recipient_city: city, recipient_zone: zone, recipient_area: area || undefined,
    delivery_type: deliveryType,
    item_type: 2,
    special_instruction: o.delivery_instruction || "",
    item_quantity: itemsOf(o).reduce((s, x) => s + itemQty(x), 0) || 1,
    item_weight: weight,
    amount_to_collect: collect,
    item_description: itemsOf(o).map(x => `${itemName(x)} x${itemQty(x)}`).join(", "),
  });
  const d = data.data || {};
  const consignment = d.consignment_id || d.order_id || "";
  const patch = { consignment_id: consignment || o.consignment_id, courier: "Pathao Courier",
                  courier_status: d.order_status || "Pending" };
  const { error } = await db.from("orders").update(patch).eq("id", o.id);
  if (error) throw new Error("Booked on Pathao but ERP save failed: " + error.message);
  Object.assign(o, patch);
  await db.from("order_history").insert({ order_id: o.id, status: o.status,
    note: `Booked on Pathao · Consignment ${consignment} · Collect ${money(collect)}`,
    changed_by: user.email });
  return consignment;
}

$("#pathaoBookBtn").onclick = async () => {
  if (!currentOrder) return;
  const o = currentOrder;
  const city = Number($("#ptCity").value), zone = Number($("#ptZone").value), area = Number($("#ptArea").value);
  if (!city || !zone) { toast("Select Pathao city and zone first.", true); return; }
  const weight = Number($("#ptWeight").value) || 0.5;
  const collect = Number($("#ptCollect").value) || 0;
  const rows = [
    ["Customer", o.shipping_name || o.customer_name],
    ["Phone", o.shipping_phone || o.phone],
    ["Address", [o.shipping_address || o.address, o.shipping_address2 || o.address2].filter(Boolean).join(", ")],
    ["City / Zone / Area", `${ptSelText($("#ptCity"))} / ${ptSelText($("#ptZone"))} / ${area ? ptSelText($("#ptArea")) : "—"}`],
    ["Weight", weight + " kg"],
    ["Delivery Type", ptSelText($("#ptDeliveryType"))],
    ["Amount to Collect (COD)", money(collect)],
    ["Items", itemsOf(o).map(x => `${itemName(x)} x${itemQty(x)}`).join(", ")],
  ];
  if (o.consignment_id) rows.unshift(["⚠️ Already booked", `Consignment ${o.consignment_id} — booking again creates a second parcel.`]);
  const ok = await ptConfirmDialog("Confirm Pathao booking",
    rows.map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v || "—")}</span></div>`).join(""));
  if (!ok) return;
  const btn = $("#pathaoBookBtn"); btn.disabled = true;
  try {
    const consignment = await bookPathaoOrder(o, {
      city, zone, area, weight,
      deliveryType: Number($("#ptDeliveryType").value) || 48, collect,
    });
    renderDetail(o); loadTimeline(o.id);
    toast(`Pathao booked. Consignment: ${consignment}`);
    openWa(o); // offer WhatsApp tracking template
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
};

$("#bulkPathaoBook").onclick = async () => {
  const rows = orders.filter(o => selected.has(o.id) && !o.consignment_id);
  const already = orders.filter(o => selected.has(o.id) && o.consignment_id).length;
  if (!rows.length) { toast("Selected orders already have Pathao consignment IDs.", true); return; }
  const totalCod = rows.reduce((s, o) => s + dueOf(o), 0);
  const ok = await ptConfirmDialog("Confirm bulk Pathao booking",
    `<p style="margin:0 0 10px"><b>${rows.length}</b> order(s) will be booked on Pathao (weight 0.5 kg each, city/zone auto-matched from address). Total COD to collect: <b>${money(totalCod)}</b>.${already ? ` ${already} already-booked order(s) will be skipped.` : ""}</p>` +
    rows.map(o => `<div class="kv"><span class="k">${esc(o.order_number)}</span><span class="v">${esc(o.customer_name || "")} · ${money(dueOf(o))}</span></div>`).join(""),
    `Book ${rows.length} on Pathao`);
  if (!ok) return;
  const btn = $("#bulkPathaoBook"); btn.disabled = true;
  const done = [], failed = [];
  for (let i = 0; i < rows.length; i++) {
    const o = rows[i];
    btn.textContent = `Booking ${i + 1}/${rows.length}…`;
    toast(`Pathao booking ${i + 1}/${rows.length}: ${o.order_number}`);
    try {
      const { city, zone, area } = await ptMatchLocation(o);
      if (!city) throw new Error("city not matched from address");
      if (!zone) throw new Error("zone not matched from address — book manually from order detail");
      const consignment = await bookPathaoOrder(o, {
        city: city.city_id, zone: zone.zone_id, area: area?.area_id,
        weight: 0.5, deliveryType: 48, collect: dueOf(o),
      });
      done.push(`${o.order_number} → ${consignment}`);
      selected.delete(o.id);
    } catch (e) { failed.push(`${o.order_number}: ${e.message}`); }
  }
  btn.disabled = false; btn.textContent = "Book Pathao";
  await ptResultDialog("Bulk Pathao booking result",
    `<p style="margin:0 0 10px">Booked <b>${done.length}</b>, failed/skipped <b>${failed.length}</b>.</p>` +
    done.map(x => `<div>✅ ${esc(x)}</div>`).join("") +
    failed.map(x => `<div>❌ ${esc(x)}</div>`).join(""));
  loadOrders(); loadCounts(); updateBulkBar();
};

function mapPathaoStatus(s) {
  const v = String(s || "").toLowerCase();
  if (v.includes("deliver")) return { courier: "Delivered", erp: "delivered" };
  if (v.includes("return")) return { courier: "Returned", erp: "returned" };
  if (v.includes("partial")) return { courier: "Partial", erp: null };
  if (v.includes("pickup") || v.includes("picked")) return { courier: "Picked Up", erp: "shipped" };
  if (v.includes("transit") || v.includes("hub") || v.includes("sort")) return { courier: "In Transit", erp: "shipped" };
  return { courier: "Pending", erp: null };
}
async function syncPathaoOrder(o, askConfirm = true) {
  if (!o.consignment_id) return false;
  const data = await pathaoCall("info", { consignment_id: o.consignment_id });
  const d = data.data || {};
  const raw = d.order_status || d.status || "";
  const mapped = mapPathaoStatus(raw);
  const patch = { courier_status: mapped.courier };
  if (mapped.erp && mapped.erp !== o.status) {
    if (askConfirm && ["delivered", "returned"].includes(mapped.erp) &&
        !await confirmDialog(`Pathao says "${raw}". Mark order ${o.order_number} as ${STATUS_LABEL[mapped.erp]}?`)) {
      // still save courier_status only
    } else patch.status = mapped.erp;
  }
  const changed = patch.courier_status !== o.courier_status || (patch.status && patch.status !== o.status);
  const { error } = await db.from("orders").update(patch).eq("id", o.id);
  if (error) throw new Error(error.message);
  Object.assign(o, patch);
  await db.from("order_history").insert({ order_id: o.id, status: o.status,
    note: `Pathao status sync: ${raw || mapped.courier}`, changed_by: user.email });
  return changed;
}
$("#pathaoSyncBtn").onclick = async () => {
  if (!currentOrder?.consignment_id) { toast("No consignment ID yet — book on Pathao first.", true); return; }
  const btn = $("#pathaoSyncBtn"); btn.disabled = true;
  try {
    await syncPathaoOrder(currentOrder, true);
    renderDetail(currentOrder); loadTimeline(currentOrder.id); loadCounts();
    toast("Pathao status synced: " + (currentOrder.courier_status || ""));
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
};
$("#bulkPathaoSync").onclick = async () => {
  const rows = orders.filter(o => selected.has(o.id) && o.consignment_id);
  if (!rows.length) { toast("Selected orders have no Pathao consignment ID.", true); return; }
  let ok = 0;
  for (const o of rows) { try { await syncPathaoOrder(o, false); ok++; } catch (e) { toast(`${o.order_number}: ${e.message}`, true); } }
  toast(`Pathao synced ${ok}/${rows.length} orders.`);
  loadOrders(); loadCounts();
};
async function loadPathaoDashNote() {
  try {
    const ping = await pathaoCall("ping");
    $("#dashPathaoNote").textContent = ping.configured
      ? `🛵 Pathao connected${ping.stores ? ` · ${ping.stores} store(s)` : ""}${ping.store_id ? ` · Store ID ${ping.store_id}` : ""}`
      : "🛵 Pathao not configured — add PATHAO_CLIENT_ID / SECRET / USERNAME / PASSWORD in Cloudflare Pages environment variables.";
  } catch (e) { $("#dashPathaoNote").textContent = "🛵 Pathao: " + e.message; }
  renderPtAutoSyncNote();
}

/* Auto status sync while ERP is open (no server cron in static ERP). */
let ptAutoSyncTimer = null;
const ptAutoSyncOn = () => localStorage.getItem("gh-pt-autosync") !== "off";
function renderPtAutoSyncNote() {
  const t = $("#ptAutoSyncToggle"), n = $("#ptAutoSyncNote");
  if (!t || !n) return;
  t.checked = ptAutoSyncOn();
  const last = localStorage.getItem("gh-pt-autosync-last");
  n.textContent = ptAutoSyncOn()
    ? `Auto-sync on — shipped Pathao orders sync every 30 minutes while ERP stays open.${last ? " Last sync: " + new Date(last).toLocaleString("en-BD") : ""}`
    : "Auto-sync off.";
}
async function runPtAutoSync() {
  try {
    let q = db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
      .eq("status", "shipped").not("consignment_id", "is", null).limit(50);
    if (erpColsOk) q = q.is("deleted_at", null);
    const { data, error } = await q;
    if (error) return;
    let changed = 0;
    for (const o of data || []) {
      try { if (await syncPathaoOrder(o, false)) changed++; } catch (_) { /* skip one bad consignment */ }
    }
    localStorage.setItem("gh-pt-autosync-last", new Date().toISOString());
    renderPtAutoSyncNote();
    if (changed) { toast(`🛵 Pathao auto-sync: ${changed} order(s) updated.`); loadCounts(); }
  } catch (_) { /* offline / not configured — retry next cycle */ }
}
function startPtAutoSync() {
  renderPtAutoSyncNote();
  if (ptAutoSyncTimer) clearInterval(ptAutoSyncTimer);
  ptAutoSyncTimer = null;
  if (ptAutoSyncOn()) ptAutoSyncTimer = setInterval(runPtAutoSync, 30 * 60 * 1000);
}
$("#ptAutoSyncToggle").onchange = e => {
  localStorage.setItem("gh-pt-autosync", e.target.checked ? "on" : "off");
  startPtAutoSync();
};


/* ---------------- Refund / return, clone, delete ---------------- */
$("#rfSaveBtn").onclick = async () => {
  if (!currentOrder) return;
  const patch = {
    refund_amount: Number($("#rfAmount").value) || 0,
    refund_method: $("#rfMethod").value || null,
    refund_date: $("#rfDate").value || null,
    return_condition: $("#rfCondition").value || null,
  };
  const { error } = await db.from("orders").update(patch).eq("id", currentOrder.id);
  if (error) { toast("Refund/return save failed: " + error.message, true); return; }
  Object.assign(currentOrder, patch);
  let restockNote = "";
  if ($("#rfRestock").checked && currentOrder.stock_applied) {
    const w = await adjustStock(currentOrder, +1, "Refund/return restock");
    const { error: sErr } = await db.from("orders").update({ stock_applied: false }).eq("id", currentOrder.id);
    if (!sErr) currentOrder.stock_applied = false;
    restockNote = ` · Stock restocked${w.length ? " ⚠️ " + w.join("; ") : ""}`;
  } else if ($("#rfRestock").checked) restockNote = " · Restock requested (stock was not deducted)";
  await db.from("order_history").insert({ order_id: currentOrder.id, status: currentOrder.status,
    note: `Refund/return updated: ${money(patch.refund_amount)} via ${patch.refund_method || "—"}${patch.refund_date ? " on " + patch.refund_date : ""} · Condition: ${patch.return_condition || "—"}${restockNote}`,
    changed_by: user.email });
  renderDetail(currentOrder); loadTimeline(currentOrder.id);
  toast("Refund / return saved.");
};
$("#cloneOrderBtn").onclick = async () => {
  if (!currentOrder) return;
  if (!await confirmDialog(`Clone order ${currentOrder.order_number} as a new Payment Pending order?`)) return;
  const o = currentOrder;
  const payload = {
    order_number: "GH" + Date.now().toString().slice(-10),
    customer_name: o.customer_name, phone: o.phone, email: o.email, address: o.address,
    address2: o.address2, city: o.city, division: o.division, district: o.district, area: o.area,
    postcode: o.postcode, delivery_area: o.delivery_area, items: itemsOf(o).map(normItem),
    subtotal: o.subtotal, discount: o.discount || 0, discount_type: o.discount_type || "Fixed",
    extra_charge: o.extra_charge || 0, coupon: o.coupon, delivery_instruction: o.delivery_instruction,
    courier: o.courier, shipping_total: o.shipping_total, shipping_paid: 0,
    delivery_charge: o.delivery_charge, total: o.total,
    status: "pending", sub_status: null, order_source: o.order_source, order_concern: o.order_concern,
    payment_method: o.payment_method, payment_status: "unpaid", total_paid: 0,
    assigned_to: o.assigned_to, supervised_by: o.supervised_by, serial_code: o.serial_code,
    shipping_name: o.shipping_name, shipping_email: o.shipping_email, shipping_phone: o.shipping_phone,
    shipping_city: o.shipping_city, shipping_address: o.shipping_address,
    shipping_division: o.shipping_division, shipping_district: o.shipping_district,
    shipping_area: o.shipping_area, shipping_postcode: o.shipping_postcode, shipping_address2: o.shipping_address2,
    order_notes: `Cloned from ${o.order_number}`, stock_applied: false,
  };
  let { data: saved, error } = await db.from("orders").insert(payload).select().single();
  if (error && /column|does not exist/i.test(error.message)) {
    const { discount_type, stock_applied, ...base } = payload;
    ({ data: saved, error } = await db.from("orders").insert(base).select().single());
  }
  if (error || !saved) { toast("Clone failed: " + (error?.message || "unknown"), true); return; }
  await db.from("order_history").insert({ order_id: saved.id, status: "pending",
    note: `Order cloned from ${o.order_number}`, changed_by: user.email });
  toast(`Cloned as ${saved.order_number}.`);
  orders = [saved, ...orders];
  openDetail(saved.id);
};
$("#deleteOrderBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot delete orders.", true); return; }
  if (!currentOrder) return;
  if (!await confirmDialog(`Delete order ${currentOrder.order_number}? It will be hidden from the list (soft delete).`)) return;
  const { error } = await db.from("orders").update({ deleted_at: new Date().toISOString() }).eq("id", currentOrder.id);
  if (error) { toast("Delete failed: " + error.message, true); return; }
  await db.from("order_history").insert({ order_id: currentOrder.id, status: currentOrder.status,
    note: "Order deleted (soft delete)", changed_by: user.email });
  toast(`Order ${currentOrder.order_number} deleted.`);
  backToList();
};

$("#dSupervised").addEventListener("change", async e => {
  if (!currentOrder) return;
  const val = e.target.value.trim();
  const { error } = await db.from("orders").update({ supervised_by: val || null }).eq("id", currentOrder.id);
  if (error) { toast("Supervised person save failed: " + error.message, true); return; }
  currentOrder.supervised_by = val || null;
  localStorage.removeItem("gh-supervised-" + currentOrder.id);
  toast("Supervised person saved.");
});

/* ---------------- Follow-up ---------------- */
async function loadFollowups(orderId) {
  const wrap = $("#fuHistory");
  const { data, error } = await db.from("order_followups").select("*")
    .eq("order_id", orderId).order("created_at", { ascending: false }).limit(20);
  if (error) { wrap.innerHTML = `<p style="color:var(--muted);margin:0">Follow-up log not available: ${esc(error.message)}</p>`; return; }
  const rows = data || [];
  wrap.innerHTML = rows.length ? rows.map(f => `
    <div class="kv"><span class="k">${esc(fmtDate(f.created_at).full)} · ${esc(f.created_by || "")}</span>
    <span class="v">${esc(f.outcome || "—")}${f.note ? `<br><small style="font-weight:500;color:var(--muted)">${esc(f.note)}</small>` : ""}</span></div>`).join("")
    : `<p style="color:var(--muted);margin:0">No call attempts logged yet.</p>`;
}
$("#fuSaveBtn").onclick = async () => {
  if (!currentOrder) return;
  const patch = {
    followup_at: $("#fuAt").value ? new Date($("#fuAt").value).toISOString() : null,
    followup_note: $("#fuNote").value.trim() || null,
  };
  const { error } = await db.from("orders").update(patch).eq("id", currentOrder.id);
  if (error) { toast("Follow-up save failed: " + error.message, true); return; }
  Object.assign(currentOrder, patch);
  await db.from("order_history").insert({ order_id: currentOrder.id, status: currentOrder.status,
    note: patch.followup_at ? `Follow-up set: ${fmtDate(patch.followup_at).full}${patch.followup_note ? " · " + patch.followup_note : ""}` : "Follow-up cleared",
    changed_by: user.email });
  loadTimeline(currentOrder.id);
  toast("Follow-up saved.");
};
$("#fuLogBtn").onclick = async () => {
  if (!currentOrder) return;
  const outcome = $("#fuOutcome").value, note = $("#fuLogNote").value.trim();
  const { error } = await db.from("order_followups").insert({
    order_id: currentOrder.id, outcome, note: note || null, created_by: user.email });
  if (error) { toast("Log failed: " + error.message, true); return; }
  await db.from("order_history").insert({ order_id: currentOrder.id, status: currentOrder.status,
    note: `Call attempt: ${outcome}${note ? " · " + note : ""}`, changed_by: user.email });
  $("#fuLogNote").value = "";
  loadFollowups(currentOrder.id);
  loadTimeline(currentOrder.id);
  toast("Call attempt logged.");
};

/* ---------------- Make payment ---------------- */
let editingPayment = null;
async function recalcPaid(order) {
  const { data, error } = await db.from("order_payments").select("amount").eq("order_id", order.id);
  if (error) throw error;
  const sum = (data || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  const patch = { total_paid: sum, payment_status: sum >= Number(order.total || 0) && sum > 0 ? "paid" : "pending" };
  if (patch.payment_status === "paid" && ["pending", "confirmed"].includes(order.status)) patch.status = "payment-received";
  const { error: oErr } = await db.from("orders").update(patch).eq("id", order.id);
  if (oErr) throw oErr;
  Object.assign(order, patch);
  if (patch.status) await applyStockForStatus(order, patch.status);
  return sum;
}
async function loadPayments(orderId) {
  const wrap = $("#paymentHistory");
  if (!wrap) return;
  const { data, error } = await db.from("order_payments")
    .select("id,amount,charge,payment_type,reference,note,payment_date,created_by,created_at")
    .eq("order_id", orderId).order("created_at", { ascending: false });
  if (error) { wrap.innerHTML = `<p style="color:var(--muted);margin:0">Payment history not available: ${esc(error.message)}</p>`; return; }
  const rows = data || [];
  if (!rows.length) { wrap.innerHTML = `<p style="color:var(--muted);margin:0">No payments recorded yet.</p>`; return; }
  wrap.innerHTML = `<div style="overflow-x:auto"><table class="items"><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th class="num">Amount</th><th class="num">Charge</th><th>Note</th><th>By</th><th></th></tr></thead>
    <tbody>${rows.map(p => `<tr><td>${esc(fmtDate(p.payment_date || p.created_at).date)}</td><td>${esc(p.payment_type || "—")}</td>
      <td>${esc(p.reference || "—")}</td><td class="num"><b>${money(p.amount)}</b></td><td class="num">${money(p.charge)}</td>
      <td>${esc(p.note || "—")}</td><td>${esc(p.created_by || "—")}</td>
      <td style="white-space:nowrap"><button type="button" class="btn btn-ghost" data-pay-edit="${p.id}">Edit</button>
      <button type="button" class="btn btn-ghost" data-pay-del="${p.id}">Delete</button></td></tr>`).join("")}</tbody></table></div>`;
  wrap.querySelectorAll("[data-pay-edit]").forEach(b => b.onclick = () => {
    const p = rows.find(x => String(x.id) === b.dataset.payEdit);
    editingPayment = p;
    $("#paymentTitle").textContent = "Edit Payment";
    $("#payFinalize").textContent = "Update Payment";
    $("#payTotalLine").textContent = `Order ${currentOrder.order_number} · Total Amount ${money(currentOrder.total)} · Paid ${money(totalPaidOf(currentOrder))}`;
    $("#payAmount").value = p.amount; $("#payCharge").value = p.charge || 0;
    $("#payType").value = p.payment_type || ""; $("#payRef").value = p.reference || "";
    $("#payNote").value = p.note || ""; $("#payDate").value = (p.payment_date || "").slice(0, 10);
    $("#paymentBack").classList.add("show");
  });
  wrap.querySelectorAll("[data-pay-del]").forEach(b => b.onclick = async () => {
    const p = rows.find(x => String(x.id) === b.dataset.payDel);
    if (!await confirmDialog(`Delete payment of ${money(p.amount)} (${p.payment_type || ""} ${p.reference || ""})?`)) return;
    const { error: dErr } = await db.from("order_payments").delete().eq("id", p.id);
    if (dErr) { toast("Delete failed: " + dErr.message, true); return; }
    try { await recalcPaid(currentOrder); } catch (e) { toast("Deleted but total recalc failed: " + e.message, true); }
    await db.from("order_history").insert({ order_id: currentOrder.id, status: currentOrder.status,
      note: `Payment deleted: ${money(p.amount)} via ${p.payment_type || "—"} (${p.reference || "—"})`, changed_by: user.email });
    renderDetail(currentOrder); loadTimeline(currentOrder.id);
    toast("Payment deleted.");
  });
}
$("#makePaymentBtn").onclick = () => {
  editingPayment = null;
  $("#paymentTitle").textContent = "Make Payment";
  $("#payFinalize").textContent = "Finalize Payment";
  if (!currentOrder) return;
  const due = Math.max(0, Number(currentOrder.total || 0) - totalPaidOf(currentOrder));
  $("#payTotalLine").textContent =
    `Order ${currentOrder.order_number} · Total Amount ${money(currentOrder.total)} · Paid ${money(totalPaidOf(currentOrder))} · Due ${money(due)}`;
  $("#payAmount").value = due || "";
  $("#payCharge").value = 0;
  $("#payType").value = "";
  $("#payRef").value = "";
  $("#payNote").value = "";
  $("#payDate").value = new Date().toISOString().slice(0, 10);
  $("#paymentBack").classList.add("show");
};
$("#payClose").onclick = () => $("#paymentBack").classList.remove("show");
$("#paymentBack").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("show"); });

$("#paymentForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentOrder) return;
  const amount = Number($("#payAmount").value) || 0;
  const charge = Number($("#payCharge").value) || 0;
  const type = $("#payType").value;
  const ref = $("#payRef").value.trim();
  const note = $("#payNote").value.trim();
  const date = $("#payDate").value || null;
  if (!amount || !type || !ref || !note) { toast("Fill all required payment fields.", true); return; }
  const alreadyPaid = totalPaidOf(currentOrder) - (editingPayment ? Number(editingPayment.amount || 0) : 0);
  if (alreadyPaid + amount > Number(currentOrder.total || 0)) {
    const okOver = await confirmDialog(
      `This payment makes total paid ${money(alreadyPaid + amount)}, more than the order total ${money(currentOrder.total)}. Continue?`);
    if (!okOver) return;
  }

  const btn = $("#payFinalize");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Processing…';

  const payPayload = { amount, charge, payment_type: type, reference: ref, note, payment_date: date };
  let pErr = null;
  if (editingPayment) {
    ({ error: pErr } = await db.from("order_payments").update(payPayload).eq("id", editingPayment.id));
  } else {
    ({ error: pErr } = await db.from("order_payments").insert({ ...payPayload, order_id: currentOrder.id, created_by: user.email }));
  }
  if (pErr) {
    btn.disabled = false; btn.textContent = editingPayment ? "Update Payment" : "Finalize Payment";
    toast("Payment failed: " + pErr.message, true);
    return;
  }
  try { await recalcPaid(currentOrder); }
  catch (e) {
    btn.disabled = false; btn.textContent = editingPayment ? "Update Payment" : "Finalize Payment";
    toast("Payment saved but order total update failed: " + e.message, true); return;
  }
  btn.disabled = false; btn.textContent = "Finalize Payment";
  await db.from("order_history").insert({
    order_id: currentOrder.id, status: currentOrder.status,
    note: editingPayment ? `Payment updated: ${money(amount)} via ${type} (${ref})` : `Payment received: ${money(amount)} via ${type} (${ref})`,
    changed_by: user.email,
  });
  editingPayment = null;
  $("#paymentBack").classList.remove("show");
  renderDetail(currentOrder);
  loadTimeline(currentOrder.id);
  loadCounts();
  toast(`Payment of ${money(amount)} recorded.`);
});

/* ---------------- View Order ---------------- */
$("#viewOrderBtn").onclick = async () => {
  const o = currentOrder;
  if (!o) return;
  const items = itemsOf(o);
  const paid = totalPaidOf(o), due = dueOf(o);
  const { data: pays } = await db.from("order_payments")
    .select("amount,payment_type,reference,payment_date,created_at")
    .eq("order_id", o.id).order("created_at", { ascending: true });
  const shipAddr = [o.shipping_address || o.address, o.shipping_area || o.area,
    o.shipping_city || o.city, o.shipping_postcode || o.postcode].filter(Boolean).join(", ");
  $("#viewTitle").textContent = `Invoice — ${o.order_number}`;
  $("#viewSummary").innerHTML = `
  <div class="invoice" id="invoiceArea">
    <div class="invoice-head">
      <div><div class="invoice-logo">Gadget <span>হবে</span></div>
        <div style="color:var(--muted);font-size:13px">gadgethobe.com · WhatsApp 01948807716</div></div>
      <div class="invoice-meta"><b style="color:var(--navy);font-size:16px">INVOICE</b><br>
        Invoice No: ${esc(o.order_number)}<br>Order Date: ${esc(fmtDate(o.created_at).full)}<br>
        Status: ${esc(STATUS_LABEL[o.status] || o.status)}</div>
    </div>
    <div class="two-col" style="gap:14px">
      <div><b>Billing</b><br>${esc(o.customer_name || "—")}<br>${esc(o.phone || "")}<br>${esc(o.email || "")}<br>${esc(o.address || "")}</div>
      <div><b>Shipping</b><br>${esc(o.shipping_name || o.customer_name || "—")}<br>${esc(o.shipping_phone || o.phone || "")}<br>${esc(shipAddr)}</div>
    </div>
    <table><thead><tr><th>Product</th><th>Code</th><th>Price</th><th>Qty</th><th>Total</th></tr></thead>
    <tbody>${items.map(x => `<tr><td>${esc(itemName(x))}<br><small>Color: ${esc(x.color || "Any")}, Variant: ${esc(x.variant || "Any")}${x.serial ? ` | Serial: ${esc(x.serial)}` : ""}</small></td>
      <td>${esc(x.product_code || x.code || "—")}</td><td>${money(itemPrice(x))}</td><td>${itemQty(x)}</td>
      <td>${money(itemPrice(x) * itemQty(x))}</td></tr>`).join("")}</tbody></table>
    <div class="kv"><span class="k">Subtotal</span><span class="v">${money(o.subtotal)}</span></div>
    <div class="kv"><span class="k">Discount${o.coupon ? ` (${esc(o.coupon)})` : ""}</span><span class="v">− ${money(o.discount)}</span></div>
    <div class="kv"><span class="k">Extra Charge</span><span class="v">${money(o.extra_charge)}</span></div>
    <div class="kv"><span class="k">Courier charge (${esc(o.courier || "—")})</span><span class="v">${money(o.shipping_total ?? o.delivery_charge)}</span></div>
    <div class="kv"><span class="k">Total</span><span class="v">${money(o.total)}</span></div>
    <div class="kv"><span class="k">Total Paid</span><span class="v">${money(paid)}</span></div>
    <div class="kv"><span class="k">Total Due (COD)</span><span class="v">${money(due)}</span></div>
    ${(pays || []).length ? `<b style="display:block;margin-top:12px">Payments</b>` + pays.map(pay =>
      `<div class="kv"><span class="k">${esc(fmtDate(pay.payment_date || pay.created_at).date)} · ${esc(pay.payment_type || "")} ${esc(pay.reference || "")}</span>
       <span class="v">${money(pay.amount)}</span></div>`).join("") : ""}
    <div class="barcode"></div><div class="barcode-num">${esc(o.order_number)}</div>
    <p style="color:var(--muted);font-size:12px;text-align:center">Thank you for shopping with Gadgethobe.</p>
  </div>
  <div class="label-box" id="labelArea">
    <div class="invoice-logo" style="font-size:20px">Gadget <span>হবে</span></div>
    <div style="margin-top:10px"><b>${esc(o.shipping_name || o.customer_name || "—")}</b><br>
      ${esc(o.shipping_phone || o.phone || "")}<br>${esc(shipAddr)}</div>
    <div class="kv"><span class="k">Courier</span><span class="v">${esc(o.courier || "—")}</span></div>
    <div class="kv"><span class="k">Order</span><span class="v">${esc(o.order_number)}</span></div>
    <div class="cod">COD Due: ${money(due)}</div>
    <div class="barcode"></div><div class="barcode-num">${esc(o.order_number)}</div>
  </div>`;
  $("#viewBack").classList.add("show");
};
$("#viewClose").onclick = () => $("#viewBack").classList.remove("show");
$("#viewBack").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove("show"); });
$("#viewPrint").onclick = () => { document.body.classList.add("print-invoice"); window.print(); document.body.classList.remove("print-invoice"); };
$("#viewPrintLabel").onclick = () => { document.body.classList.add("print-label"); window.print(); document.body.classList.remove("print-label"); };

/* ---------------- Edit / Add Order (AG manual flow) ---------------- */
const PRODUCT_LOCATIONS = ["Inventory","Gadgethobe Shop","Care","Pickup-Dhaka","Pickup-Chattogram","Pickup-Khulna","Pickup-Rajshahi","Pickup-Sylhet"];
const DIVISION_CITIES = {
  "Dhaka": ["Dhaka","Gazipur","Narayanganj","Tangail","Kishoreganj","Manikganj","Munshiganj","Narsingdi","Rajbari","Shariatpur","Madaripur","Gopalganj","Faridpur"],
  "Chattogram": ["Chattogram","Cox's Bazar","Cumilla","Brahmanbaria","Chandpur","Feni","Khagrachhari","Rangamati","Bandarban","Noakhali","Lakshmipur"],
  "Khulna": ["Khulna","Jashore","Kushtia","Satkhira","Bagerhat","Chuadanga","Jhenaidah","Magura","Meherpur","Narail"],
  "Rajshahi": ["Rajshahi","Bogura","Pabna","Sirajganj","Naogaon","Natore","Chapainawabganj","Joypurhat"],
  "Barishal": ["Barishal","Bhola","Patuakhali","Pirojpur","Barguna","Jhalokathi"],
  "Sylhet": ["Sylhet","Habiganj","Moulvibazar","Sunamganj"],
  "Rangpur": ["Rangpur","Dinajpur","Gaibandha","Kurigram","Lalmonirhat","Nilphamari","Panchagarh","Thakurgaon"],
  "Mymensingh": ["Mymensingh","Jamalpur","Netrokona","Sherpur"],
};
let selectedProduct = null;

function fillCityOptions(selId, division, selected = "") {
  const sel = $("#" + selId);
  const cities = DIVISION_CITIES[division] || [];
  const all = selected && !cities.includes(selected) ? [selected, ...cities] : cities;
  sel.innerHTML = '<option value="">Select City</option>' +
    all.map(c => `<option${c === selected ? " selected" : ""}>${esc(c)}</option>`).join("");
  sel.value = selected || "";
}
$("#bDivision").addEventListener("change", () => { fillCityOptions("bCity", $("#bDivision").value); syncShipping(); });
$("#sDivision").addEventListener("change", () => fillCityOptions("sCity", $("#sDivision").value));

const parseVariants = v => {
  let arr = v;
  if (typeof v === "string" && v.trim()) { try { arr = JSON.parse(v); } catch (_) { return []; } }
  if (!Array.isArray(arr)) return [];
  return arr.map(x => typeof x === "string" ? { name: x } : x)
    .filter(x => x && (x.name || x.variant || x.storage))
    .map(x => ({ name: x.name || x.variant || x.storage, price: x.price, sku: x.sku || x.code, stock: x.stock }));
};
const parseColors = v => {
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  if (typeof v === "string" && v.trim()) {
    try { const j = JSON.parse(v); if (Array.isArray(j)) return j.map(String).filter(Boolean); } catch (_) {}
    return v.split(",").map(s => s.trim()).filter(Boolean);
  }
  return [];
};
const normItem = x => ({
  product_id: x.product_id || x.id || null,
  name: itemName(x), product_name: itemName(x),
  image_url: x.image_url || x.image || "",
  code: x.code || x.product_code || "", product_code: x.product_code || x.code || "",
  color: x.color || "Any", variant: x.variant || x.storage || "Any",
  source: x.source || x.product_source || "", product_source: x.product_source || x.source || "",
  product_status: x.product_status || x.location || "", location: x.location || x.product_status || "",
  note: x.note || "", serial: x.serial || x.serial_code || "",
  price: itemPrice(x), quantity: itemQty(x), qty: itemQty(x),
});

function editTotalsCalc() {
  const subtotal = editItems.reduce((sum, x) => sum + itemPrice(x) * itemQty(x), 0);
  const discountRaw = Number($("#eDiscount").value) || 0;
  const discount = $("#eDiscountType").value === "Percent" ? Math.round(subtotal * discountRaw / 100) : discountRaw;
  const extra = Number($("#eExtra").value) || 0;
  const courierCharge = Number($("#eCourierCharge").value) || 0;
  const total = Math.max(0, subtotal - discount + extra + courierCharge);
  return { subtotal, discount, extra, courierCharge, total };
}
function renderEditItems() {
  $("#editItemRows").innerHTML = editItems.length ? editItems.map((x, i) => `
    <div class="prod-row">
      ${x.image_url ? `<img src="${esc(x.image_url)}" alt="">` : `<span class="noimg">🛍️</span>`}
      <div class="grow"><b>${esc(itemName(x))}</b>
        <div class="meta">Color: ${esc(x.color || "Any")}, Variant: ${esc(x.variant || "Any")} | Code: ${esc(x.code || x.product_code || "—")}, Source: ${esc(x.source || x.product_source || "—")} | ${esc(x.product_status || x.location || "—")}${x.serial ? ` | Serial: ${esc(x.serial)}` : ""}${x.note ? `<br>Note: ${esc(x.note)}` : ""}</div>
        <div class="controls">
          <span class="qty-stepper"><button type="button" data-e-dec="${i}">−</button>
            <input data-e-qty="${i}" type="number" min="1" value="${itemQty(x)}" aria-label="Quantity">
            <button type="button" data-e-inc="${i}">+</button></span>
          <input class="price-input" data-e-price="${i}" type="number" min="0" value="${itemPrice(x)}" aria-label="Price">
          <b>${money(itemPrice(x) * itemQty(x))}</b>
        </div></div>
      <button type="button" class="icon-btn" data-e-del="${i}" aria-label="Remove item">✕</button>
    </div>`).join("")
    : `<div class="empty" style="padding:36px"><div class="art">🛍️</div><h3>No products added yet</h3><p>Search and add a product above.</p></div>`;

  const t = editTotalsCalc();
  $("#eSubTotal").value = t.subtotal;
  $("#eTotal").value = t.total;
  $("#eGrandTotal").textContent = `Total: ${t.total.toLocaleString("en-BD")} BDT`;
  $("#editTotals").innerHTML = `
    <div class="row"><span>Sub Total</span><span>${money(t.subtotal)}</span></div>
    <div class="row"><span>Shipping Total</span><span>${money(t.courierCharge)}</span></div>
    <div class="row"><span>Discount</span><span>− ${money(t.discount)}</span></div>
    <div class="row"><span>Ext. Charge</span><span>${money(t.extra)}</span></div>
    <div class="row grand"><span>Total</span><span>${money(t.total)}</span></div>`;
  if ($("#ePaySummary")) updateEditPaySummary();

  $("#editItemRows").querySelectorAll("[data-e-price]").forEach(el =>
    el.addEventListener("change", () => { editItems[Number(el.dataset.ePrice)].price = Number(el.value) || 0; renderEditItems(); }));
  $("#editItemRows").querySelectorAll("[data-e-qty]").forEach(el =>
    el.addEventListener("change", () => { const i = Number(el.dataset.eQty); editItems[i].quantity = editItems[i].qty = Math.max(1, Number(el.value) || 1); renderEditItems(); }));
  $("#editItemRows").querySelectorAll("[data-e-inc]").forEach(b =>
    b.onclick = () => { const i = Number(b.dataset.eInc); editItems[i].quantity = editItems[i].qty = itemQty(editItems[i]) + 1; renderEditItems(); });
  $("#editItemRows").querySelectorAll("[data-e-dec]").forEach(b =>
    b.onclick = () => { const i = Number(b.dataset.eDec); editItems[i].quantity = editItems[i].qty = Math.max(1, itemQty(editItems[i]) - 1); renderEditItems(); });
  $("#editItemRows").querySelectorAll("[data-e-del]").forEach(b =>
    b.onclick = () => { editItems.splice(Number(b.dataset.eDel), 1); renderEditItems(); });
}
["eExtra","eCourierCharge","eCourierPaid","eDiscount","eDiscountType"].forEach(id =>
  $("#" + id).addEventListener("input", renderEditItems));
$("#applyCouponBtn").onclick = async () => {
  const code = $("#eCoupon").value.trim().toUpperCase();
  const msg = $("#couponMsg");
  const fail = m => { appliedCouponObj = null; if (msg) { msg.textContent = m; msg.style.color = "var(--red)"; } toast(m, true); };
  if (!code) { fail("Enter a coupon code first."); return; }
  const btn = $("#applyCouponBtn"); btn.disabled = true;
  const { data, error } = await db.from("coupons").select("*").ilike("code", code).limit(1);
  btn.disabled = false;
  if (error) { fail("Coupon check failed: " + error.message); return; }
  const cp = (data || [])[0];
  if (!cp) { fail(`Coupon "${code}" not found.`); return; }
  if (cp.active === false) { fail(`Coupon "${code}" is inactive.`); return; }
  if (cp.expires_at && new Date(cp.expires_at) < new Date(new Date().toDateString())) { fail(`Coupon "${code}" expired on ${fmtDate(cp.expires_at).date}.`); return; }
  if (cp.usage_limit != null && Number(cp.used_count || 0) >= Number(cp.usage_limit)) { fail(`Coupon "${code}" usage limit reached.`); return; }
  const subtotal = editItems.reduce((sum, x) => sum + itemPrice(x) * itemQty(x), 0);
  if (cp.min_order != null && subtotal < Number(cp.min_order)) { fail(`Coupon "${code}" needs a minimum order of ${money(cp.min_order)} (subtotal now ${money(subtotal)}).`); return; }
  let discount = cp.discount_type === "percent"
    ? Math.round(subtotal * Number(cp.discount_value || 0) / 100)
    : Number(cp.discount_value || 0);
  if (cp.discount_type === "percent" && cp.max_discount != null) discount = Math.min(discount, Number(cp.max_discount));
  discount = Math.min(discount, subtotal);
  $("#eCoupon").value = cp.code;
  $("#eDiscountType").value = "Fixed";
  $("#eDiscount").value = discount;
  appliedCouponObj = { id: cp.id, code: cp.code, counted: false };
  if (msg) { msg.textContent = `Coupon "${cp.code}" applied — discount ${money(discount)}.`; msg.style.color = "var(--green-dark)"; }
  renderEditItems();
  toast(`Coupon "${cp.code}" applied: −${money(discount)}.`);
};

/* Select Product card */
function resetSelectProduct() {
  selectedProduct = null;
  $("#prodSearch").value = "";
  $("#prodResults").classList.remove("show");
  $("#selProdPreview").classList.add("hidden");
  $("#selProdPreview").innerHTML = "";
  ["pCode","pNote","pSerial","pPrice","pOriginalPrice","pStockStatus"].forEach(id => $("#" + id).value = "");
  $("#pSource").value = ""; $("#pLocation").value = "";
  $("#pColor").innerHTML = "<option>Any</option>";
  $("#pVariant").innerHTML = "<option>Any</option>";
  $("#pQty").value = 1;
}
function selectProduct(p) {
  selectedProduct = p;
  $("#prodResults").classList.remove("show");
  $("#prodSearch").value = p.name;
  $("#selProdPreview").innerHTML =
    `${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : `<span class="noimg">🛍️</span>`}
     <div><b>${esc(p.name)}</b><div class="meta" style="color:var(--muted);font-size:12.5px">${esc(p.category || "")}${p.brand ? " · " + esc(p.brand) : ""} · Stock: ${esc(p.stock ?? "—")}</div></div>`;
  $("#selProdPreview").classList.remove("hidden");
  $("#pCode").value = p.sku || p.code || p.product_code || "";
  $("#pOriginalPrice").value = Number(p.price) || 0;
  $("#pPrice").value = Number(p.price) || 0;
  $("#pStockStatus").value = Number(p.stock) > 0 ? "In Stock" : "Out Of Stock";
  const colors = parseColors(p.colors);
  $("#pColor").innerHTML = (colors.length ? colors : ["Any"]).map(c => `<option>${esc(c)}</option>`).join("");
  const variants = parseVariants(p.variants || p.variant || p.storage);
  selectedProduct._variants = variants;
  $("#pVariant").innerHTML = variants.length
    ? variants.map((v, i) => `<option value="${esc(v.name)}" data-vi="${i}">${esc(v.name)}${v.price != null ? " — " + money(v.price) : ""}</option>`).join("")
    : "<option>Any</option>";
  if (variants.length) applyVariant(variants[0]);
  if (!$("#pCode").value) $("#pCode").focus();
}
function applyVariant(v) {
  if (!v) return;
  if (v.price != null && v.price !== "") { $("#pOriginalPrice").value = Number(v.price) || 0; $("#pPrice").value = Number(v.price) || 0; }
  if (v.sku) $("#pCode").value = v.sku;
  if (v.stock != null) $("#pStockStatus").value = Number(v.stock) > 0 ? "In Stock" : "Out Of Stock";
}
$("#pVariant").addEventListener("change", e => {
  const idx = e.target.selectedOptions[0]?.dataset?.vi;
  if (idx != null && selectedProduct?._variants) applyVariant(selectedProduct._variants[Number(idx)]);
});
let prodSearchTimer = null;
$("#prodSearch").addEventListener("input", e => {
  if (selectedProduct && e.target.value.trim() !== selectedProduct.name) selectedProduct = null;
  clearTimeout(prodSearchTimer);
  const q = e.target.value.trim();
  const box = $("#prodResults");
  if (q.length < 2) { box.classList.remove("show"); box.innerHTML = ""; return; }
  prodSearchTimer = setTimeout(async () => {
    const term = `%${q.replace(/[%_]/g, "")}%`;
    const cleanQ = q.replace(/[%_,()]/g, "");
    let { data, error } = await db.from("products")
      .select("id,name,brand,category,price,stock,image_url,colors,sku,variants")
      .or(`name.ilike.%${cleanQ}%,sku.ilike.%${cleanQ}%,brand.ilike.%${cleanQ}%`).limit(10);
    if (error) { // sku/variants/colors/brand may not exist on older schema
      ({ data, error } = await db.from("products")
        .select("id,name,brand,category,price,stock,image_url,colors").ilike("name", term).limit(10));
    }
    if (error) {
      ({ data, error } = await db.from("products")
        .select("id,name,category,price,stock,image_url").ilike("name", term).limit(10));
    }
    if (error || !data?.length) {
      box.innerHTML = `<button type="button" disabled>${error ? esc(error.message) : "No products found"}</button>`;
      box.classList.add("show");
      return;
    }
    box.innerHTML = data.map(p =>
      `<button type="button" data-add-prod="${esc(p.id)}">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : ""}<span style="flex:1">${esc(p.name)}<br><small style="color:var(--muted)">${p.sku ? esc(p.sku) + " · " : ""}${p.brand ? esc(p.brand) + " · " : ""}Stock: ${esc(p.stock ?? "—")}</small></span><b>${money(p.price)}</b></button>`).join("");
    box.classList.add("show");
    box.querySelectorAll("[data-add-prod]").forEach(b =>
      b.onclick = () => selectProduct(data.find(x => String(x.id) === b.dataset.addProd)));
  }, 300);
});
$("#pQtyInc").onclick = () => $("#pQty").value = Math.max(1, (Number($("#pQty").value) || 1) + 1);
$("#pQtyDec").onclick = () => $("#pQty").value = Math.max(1, (Number($("#pQty").value) || 1) - 1);
$("#addProductBtn").onclick = () => {
  const missing = [];
  if (!selectedProduct) missing.push("Product (search and select)");
  if (!$("#pCode").value.trim()) missing.push("Product Code");
  if (!$("#pSource").value) missing.push("Product source");
  if (!$("#pLocation").value) missing.push("Product Status");
  if (missing.length) { toast("Missing: " + missing.join(", "), true); return; }
  const qty = Math.max(1, Number($("#pQty").value) || 1);
  editItems.push(normItem({
    product_id: selectedProduct.id, name: selectedProduct.name, image_url: selectedProduct.image_url || "",
    code: $("#pCode").value.trim(), color: $("#pColor").value, variant: $("#pVariant").value,
    source: $("#pSource").value, product_status: $("#pLocation").value,
    note: $("#pNote").value.trim(), serial: $("#pSerial").value.trim(),
    price: Number($("#pPrice").value) || 0, quantity: qty,
  }));
  resetSelectProduct();
  renderEditItems();
  toast("Product added to list.");
};

/* Search Customer by mobile */
let custSearchTimer = null;
$("#custSearch").addEventListener("input", e => {
  clearTimeout(custSearchTimer);
  const q = e.target.value.trim();
  const box = $("#custResults");
  if (q.length < 3) { box.classList.remove("show"); box.innerHTML = ""; return; }
  custSearchTimer = setTimeout(async () => {
    const { data, error } = await db.from("orders")
      .select(erpColsOk ? ERP_COLS : BASE_COLS)
      .ilike("phone", `%${q.replace(/[%_]/g, "")}%`)
      .order("created_at", { ascending: false }).limit(20);
    if (error || !data?.length) {
      box.innerHTML = `<button type="button" disabled>${error ? esc(error.message) : "No previous customer found"}</button>`;
      box.classList.add("show");
      return;
    }
    const seen = new Set(), rows = [];
    for (const o of data) { if (!seen.has(o.phone)) { seen.add(o.phone); rows.push(o); } }
    box.innerHTML = rows.slice(0, 8).map((o, i) =>
      `<button type="button" data-cust="${i}"><span style="flex:1"><b>${esc(o.customer_name || "—")}</b> · ${esc(o.phone || "")}<br><small style="color:var(--muted)">${esc(o.address || "")}</small></span></button>`).join("");
    box.classList.add("show");
    box.querySelectorAll("[data-cust]").forEach(b =>
      b.onclick = () => {
        const o = rows[Number(b.dataset.cust)];
        $("#bName").value = o.customer_name || "";
        $("#bEmail").value = o.email || "";
        $("#bPhone").value = o.phone || "";
        $("#bDivision").value = o.division || "";
        fillCityOptions("bCity", o.division || "", o.city || o.district || "");
        $("#bArea").value = o.area || "";
        $("#bPostcode").value = o.postcode || "";
        $("#bAddress").value = o.address || "";
        $("#bAddress2").value = o.address2 || "";
        box.classList.remove("show");
        syncShipping();
        toast("Customer details filled from previous order.");
      });
  }, 300);
});

let editPaymentsSum = 0;
function updateEditPaySummary() {
  const t = editTotalsCalc();
  const due = Math.max(0, t.total - editPaymentsSum);
  $("#ePaySummary").innerHTML =
    `Total <b>${money(t.total)}</b> · Paid <b style="color:#2e7d32">${money(editPaymentsSum)}</b> · Due <b style="color:#c62828">${money(due)}</b>`;
}
async function loadEditPayments(o) {
  const wrap = $("#ePaymentList");
  editPaymentsSum = o ? totalPaidOf(o) : 0;
  if (!o?.id) {
    wrap.innerHTML = `<p style="color:var(--muted);margin:0">No payments yet — payment is taken from the order detail page after saving.</p>`;
    updateEditPaySummary();
    return;
  }
  const { data, error } = await db.from("order_payments")
    .select("amount,charge,payment_type,reference,note,payment_date,created_at")
    .eq("order_id", o.id).order("created_at", { ascending: false });
  if (error) {
    wrap.innerHTML = `<p style="color:var(--muted);margin:0">Payments not available: ${esc(error.message)}</p>`;
    updateEditPaySummary();
    return;
  }
  const rows = data || [];
  editPaymentsSum = rows.reduce((s, p) => s + Number(p.amount || 0), 0);
  wrap.innerHTML = rows.length
    ? rows.map(p => `<div class="kv"><span class="k">${esc(fmtDate(p.payment_date || p.created_at).date)} · ${esc(p.payment_type || "—")}<br><small>${esc(p.reference || "")}${p.note ? " · " + esc(p.note) : ""}</small></span><span class="v">${money(p.amount)}</span></div>`).join("")
    : `<p style="color:var(--muted);margin:0">No payments recorded yet.</p>`;
  updateEditPaySummary();
}

const SHIP_FIELDS = ["sName","sEmail","sPhone","sDivision","sCity","sArea","sPostcode","sAddress","sAddress2"];
function syncShipping() {
  const same = $("#sameAsBilling").checked;
  if (same) {
    $("#sName").value = $("#bName").value;
    $("#sEmail").value = $("#bEmail").value;
    $("#sPhone").value = $("#bPhone").value;
    $("#sDivision").value = $("#bDivision").value;
    fillCityOptions("sCity", $("#bDivision").value, $("#bCity").value);
    $("#sArea").value = $("#bArea").value;
    $("#sPostcode").value = $("#bPostcode").value;
    $("#sAddress").value = $("#bAddress").value;
    $("#sAddress2").value = $("#bAddress2").value;
  }
  SHIP_FIELDS.forEach(id => $("#" + id).disabled = same);
}
$("#sameAsBilling").addEventListener("change", syncShipping);
["bName","bEmail","bPhone","bCity","bArea","bPostcode","bAddress","bAddress2"].forEach(id =>
  $("#" + id).addEventListener("input", syncShipping));
$("#bCity").addEventListener("change", syncShipping);

function fillEditForm(o) {
  editItems = o ? itemsOf(o).map(normItem) : [];
  resetSelectProduct();
  $("#custSearch").value = "";
  $("#custResults").classList.remove("show");
  $("#bName").value = o?.customer_name || "";
  $("#bEmail").value = o?.email || "";
  $("#bPhone").value = o?.phone || "";
  $("#bDivision").value = o?.division || "";
  fillCityOptions("bCity", o?.division || "", o?.city || o?.district || "");
  $("#bArea").value = o?.area || "";
  $("#bPostcode").value = o?.postcode || "";
  $("#bAddress").value = o?.address || "";
  $("#bAddress2").value = o?.address2 || "";
  const hasShipping = !!(o?.shipping_name || o?.shipping_phone || o?.shipping_address);
  $("#sameAsBilling").checked = !hasShipping;
  if (hasShipping) {
    $("#sName").value = o.shipping_name || ""; $("#sEmail").value = o.shipping_email || "";
    $("#sPhone").value = o.shipping_phone || "";
    $("#sDivision").value = o.shipping_division || "";
    fillCityOptions("sCity", o.shipping_division || "", o.shipping_city || o.shipping_district || "");
    $("#sArea").value = o.shipping_area || "";
    $("#sPostcode").value = o.shipping_postcode || "";
    $("#sAddress").value = o.shipping_address || "";
    $("#sAddress2").value = o.shipping_address2 || "";
    SHIP_FIELDS.forEach(id => $("#" + id).disabled = false);
  } else syncShipping();
  $("#eCourier").value = o?.courier || "";
  $("#ePickupDate").value = (o?.pickup_date || "").slice(0, 10);
  $("#eExtra").value = o?.extra_charge ?? 0;
  $("#eCourierCharge").value = o?.shipping_total ?? o?.delivery_charge ?? 0;
  $("#eCourierPaid").value = o?.shipping_paid ?? 0;
  $("#eDiscount").value = o?.discount ?? 0;
  $("#eDiscountType").value = o?.discount_type || (o?.id ? (localStorage.getItem("gh-discount-type-" + o.id) || "Fixed") : "Fixed");
  $("#eCoupon").value = o?.coupon || "";
  appliedCouponObj = null; // only a fresh Apply in this session increments used_count
  if ($("#couponMsg")) $("#couponMsg").textContent = o?.coupon ? `Coupon "${o.coupon}" on this order. Re-apply to change discount.` : "";
  $("#eDeliveryInstruction").value = o?.delivery_instruction || "";
  $("#eStatus").value = o?.status || "pending";
  $("#eSubStatus").value = SUB_STATUSES.includes(o?.sub_status) ? o.sub_status : "";
  $("#eOrderNotes").value = cleanNote(o?.order_notes);
  $("#eSource").value = ["Website","Call","WhatsApp","Facebook","Referred","Old Client","Manual","App"].includes(o?.order_source)
    ? o.order_source : "";
  $("#eConcern").value = ["Gadgethobe","Gadgethobe Computer"].includes(o?.order_concern)
    ? o.order_concern : "Gadgethobe";
  $("#ePayType").value = ["cod","bkash","nagad","card","bank"].includes(o?.payment_method) ? o.payment_method : "cod";
  loadEditPayments(o);
  renderEditItems();
}

async function loadEditHistory(orderId) {
  const wrap = $("#editHistory");
  if (!orderId) { wrap.innerHTML = `<p style="color:var(--muted);margin:0">New order — no history yet.</p>`; return; }
  const { data, error } = await db.from("order_history")
    .select("status,sub_status,note,changed_by,created_at")
    .eq("order_id", orderId).order("created_at", { ascending: false });
  if (error || !data?.length) {
    wrap.innerHTML = `<p style="color:var(--muted);margin:0">No edit history recorded.</p>`;
    return;
  }
  wrap.innerHTML = data.map(h => `
    <div class="kv"><span class="k">${esc(fmtDate(h.created_at).full)}<br>${esc(h.changed_by || "")}</span>
    <span class="v">${esc(STATUS_LABEL[h.status] || h.status || "")}${h.note ? `<br><small style="font-weight:500;color:var(--muted)">${esc(h.note)}</small>` : ""}</span></div>`).join("");
}

function openEdit(order) {
  editOrderId = order?.id || null;
  $("#editTitle").textContent = order ? `Edit Order ${order.order_number}` : "Add New Order";
  $("#editCrumb").textContent = order ? "Edit Order" : "Add New Order";
  $("#editSaveBtn").textContent = order ? "Update" : "Submit";
  fillEditForm(order);
  loadEditHistory(editOrderId);
  showView("edit");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$("#editOrderBtn").onclick = () => { if (currentOrder) openEdit(currentOrder); };
$("#editBackBtn").onclick = () => {
  if (editOrderId && currentOrder) showView("detail");
  else backToList();
};
$("#editResetBtn").onclick = () => fillEditForm(editOrderId ? currentOrder : null);

$("#editSaveBtn").onclick = async () => {
  const missing = [];
  if (!editItems.length) missing.push("at least 1 Product");
  editItems.forEach((x, i) => {
    if (!(x.code || x.product_code)) missing.push(`Product ${i + 1} Code`);
    if (!(x.source || x.product_source)) missing.push(`Product ${i + 1} source`);
    if (!(x.product_status || x.location)) missing.push(`Product ${i + 1} Status`);
  });
  if (!$("#eStatus").value) missing.push("Order status");
  if (!$("#eSource").value) missing.push("Order Source");
  if (!editOrderId && !$("#eCourier").value) missing.push("Courier Option");
  if (!$("#bName").value.trim()) missing.push("Full Name");
  if (!$("#bPhone").value.trim()) missing.push("Phone Number");
  if (!$("#bDivision").value) missing.push("Division");
  if (!$("#bCity").value) missing.push("City");
  if (!$("#bAddress").value.trim()) missing.push("Address 1");
  if (editTotalsCalc().total <= 0) missing.push("Total amount (must be more than 0)");
  if (missing.length) { toast("Missing: " + missing.join(", "), true); return; }

  if (!editOrderId) {
    const prev = await fetchCustomerOrders($("#bPhone").value.trim());
    const bad = prev.filter(o => ["cancelled", "returned"].includes(o.status)).length;
    const names = editItems.map(x => itemName(x).toLowerCase());
    const recentDup = prev.find(o => Date.now() - new Date(o.created_at).getTime() < 7 * 864e5
      && itemsOf(o).some(x => names.includes(itemName(x).toLowerCase())));
    if (bad >= 2 || recentDup) {
      const okDup = await confirmDialog(
        `${bad >= 2 ? `This customer has ${bad} cancelled/returned orders. ` : ""}${recentDup ? `Same phone ordered the same product recently (${recentDup.order_number}). ` : ""}Create this order anyway?`);
      if (!okDup) return;
    }
  }
  const prevStatus = editOrderId ? currentOrder?.status : null;
  const t = editTotalsCalc();
  const note = cleanNote($("#eOrderNotes").value);
  const same = $("#sameAsBilling").checked;
  const payload = {
    customer_name: $("#bName").value.trim(),
    email: $("#bEmail").value.trim() || null,
    phone: $("#bPhone").value.trim(),
    division: $("#bDivision").value || null,
    city: $("#bCity").value || null,
    district: $("#bCity").value || null,
    area: $("#bArea").value.trim() || null,
    postcode: $("#bPostcode").value.trim() || null,
    address: $("#bAddress").value.trim() || null,
    address2: $("#bAddress2").value.trim() || null,
    delivery_area: $("#bCity").value === "Dhaka" ? "inside" : "outside",
    items: editItems.map(normItem),
    subtotal: t.subtotal,
    discount: t.discount,
    discount_type: $("#eDiscountType").value,
    extra_charge: t.extra,
    coupon: $("#eCoupon").value.trim() || null,
    delivery_instruction: $("#eDeliveryInstruction").value.trim() || null,
    courier: $("#eCourier").value || null,
    pickup_date: $("#ePickupDate").value || null,
    shipping_total: t.courierCharge,
    shipping_paid: Number($("#eCourierPaid").value) || 0,
    delivery_charge: t.courierCharge,
    total: t.total,
    status: $("#eStatus").value,
    sub_status: $("#eSubStatus").value || null,
    order_source: $("#eSource").value,
    order_concern: $("#eConcern").value,
    payment_method: $("#ePayType").value,
    serial_code: (editItems.find(x => x.serial)?.serial) || null,
    order_notes: note || null,
    shipping_name: same ? null : ($("#sName").value.trim() || null),
    shipping_email: same ? null : ($("#sEmail").value.trim() || null),
    shipping_phone: same ? null : ($("#sPhone").value.trim() || null),
    shipping_division: same ? null : ($("#sDivision").value || null),
    shipping_city: same ? null : ($("#sCity").value || null),
    shipping_district: same ? null : ($("#sCity").value || null),
    shipping_area: same ? null : ($("#sArea").value.trim() || null),
    shipping_postcode: same ? null : ($("#sPostcode").value.trim() || null),
    shipping_address: same ? null : ($("#sAddress").value.trim() || null),
    shipping_address2: same ? null : ($("#sAddress2").value.trim() || null),
  };

  const btn = $("#editSaveBtn");
  const btnLabel = editOrderId ? "Update" : "Submit";
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Saving…';

  const stripErp = p => {
    const { city, division, district, area, postcode, address2, delivery_instruction, courier, pickup_date,
      discount, discount_type, extra_charge, coupon, shipping_total, shipping_paid, sub_status, order_source, order_concern,
      order_notes, shipping_name, shipping_email, shipping_phone, shipping_division, shipping_city,
      shipping_district, shipping_area, shipping_postcode, shipping_address, shipping_address2, serial_code, ...base } = p;
    return base;
  };
  let saved = null, error = null;
  if (editOrderId) {
    ({ data: saved, error } = await db.from("orders").update(payload).eq("id", editOrderId).select().single());
    if (error && /column|does not exist/i.test(error.message)) {
      ({ data: saved, error } = await db.from("orders").update(stripErp(payload)).eq("id", editOrderId).select().single());
      if (!error) toast("Saved basic fields — run ERP SQL migration for full fields.", true);
    }
  } else {
    const orderNumber = "GH" + Date.now().toString().slice(-10);
    ({ data: saved, error } = await db.from("orders").insert({
      ...payload, order_number: orderNumber, payment_status: "unpaid",
    }).select().single());
    if (error && /column|does not exist/i.test(error.message)) {
      ({ data: saved, error } = await db.from("orders").insert({
        ...stripErp(payload), order_number: orderNumber, payment_status: "unpaid",
      }).select().single());
    }
  }

  btn.disabled = false;
  btn.textContent = btnLabel;
  if (error || !saved) {
    console.error("ERP order save failed:", error, "payload keys:", Object.keys(payload), "payload:", payload);
    toast("Save failed: " + (error?.message || "unknown error"), true);
    return;
  }
  saved = { ...payload, ...saved };
  localStorage.setItem("gh-discount-type-" + saved.id, $("#eDiscountType").value);
  // Coupon usage: increment once, only for a coupon applied+validated in this session.
  if (appliedCouponObj && !appliedCouponObj.counted && payload.coupon === appliedCouponObj.code) {
    const { data: cpNow } = await db.from("coupons").select("used_count").eq("id", appliedCouponObj.id).single();
    if (cpNow) await db.from("coupons").update({ used_count: Number(cpNow.used_count || 0) + 1 }).eq("id", appliedCouponObj.id);
    appliedCouponObj.counted = true;
  }
  // Audit field diff (edit only)
  let diffNote = "";
  if (editOrderId && currentOrder) {
    const fields = [["status", "Status", v => STATUS_LABEL[v] || v], ["total", "Total", v => money(v)],
      ["customer_name", "Customer"], ["phone", "Phone"], ["address", "Address"], ["courier", "Courier"],
      ["assigned_to", "Assigned"]];
    const diffs = [];
    for (const [key, label, fmt] of fields) {
      const oldV = currentOrder[key] ?? null, newV = (key in payload ? payload[key] : oldV) ?? null;
      if (String(oldV ?? "") !== String(newV ?? ""))
        diffs.push(`${label}: ${fmt ? fmt(oldV) : (oldV || "—")} → ${fmt ? fmt(newV) : (newV || "—")}`);
    }
    if (diffs.length) diffNote = " · Changed: " + diffs.join("; ");
  }

  await db.from("order_history").insert({
    order_id: saved.id,
    status: saved.status,
    sub_status: saved.sub_status || null,
    note: !editOrderId
      ? `Order created manually · Status: ${STATUS_LABEL[saved.status] || saved.status}${note ? " · " + note : ""}`
      : prevStatus && prevStatus !== saved.status
        ? `Status changed: ${STATUS_LABEL[prevStatus] || prevStatus} → ${STATUS_LABEL[saved.status] || saved.status}${note ? " · " + note : ""}${diffNote}`
        : "Order edited" + diffNote,
    changed_by: user.email,
  });
  currentOrder = saved;
  await applyStockForStatus(saved, saved.status);
  toast(editOrderId ? `Order ${saved.order_number} updated.` : `Order ${saved.order_number} created.`);
  renderDetail(saved);
  showView("detail");
  loadTimeline(saved.id);
  loadCounts();
};


/* ---------------- P3: Staff ---------------- */
let editingStaffId = null;
async function loadStaffView() {
  await loadStaff();
  const rows = staffRows;
  $("#staffSub").textContent = rows.length ? `${rows.filter(r => r.active !== false).length} active of ${rows.length} staff` : "";
  $("#staffRows").innerHTML = rows.length ? rows.map(st => `<tr>
    <td><b>${esc(st.name)}</b></td><td>${esc(st.code || "—")}</td><td>${esc(st.team || "—")}</td>
    <td style="text-transform:capitalize">${esc(st.role || "agent")}</td><td>${esc(st.phone || "—")}</td>
    <td>${st.active === false ? '<span class="tag tag-cancelled">Inactive</span>' : '<span class="tag tag-delivered">Active</span>'}</td>
    <td style="white-space:nowrap">${isAgent() ? "" : `<button type="button" class="btn btn-ghost" data-staff-edit="${st.id}">Edit</button>
      <button type="button" class="btn btn-ghost" data-staff-toggle="${st.id}">${st.active === false ? "Activate" : "Deactivate"}</button>`}</td></tr>`).join("")
    : `<tr><td colspan="7" style="color:var(--muted)">No staff yet — add your first staff member above (or the staff table migration has not run).</td></tr>`;
  $("#staffRows").querySelectorAll("[data-staff-edit]").forEach(b => b.onclick = () => {
    const st = staffRows.find(x => String(x.id) === b.dataset.staffEdit); if (!st) return;
    editingStaffId = st.id;
    $("#staffFormTitle").textContent = `Edit Staff — ${st.name}`;
    $("#stName").value = st.name || ""; $("#stCode").value = st.code || "";
    $("#stTeam").value = st.team || ""; $("#stRole").value = st.role || "agent";
    $("#stPhone").value = st.phone || ""; $("#stActive").value = String(st.active !== false);
    $("#staffCancelEdit").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#staffRows").querySelectorAll("[data-staff-toggle]").forEach(b => b.onclick = async () => {
    const st = staffRows.find(x => String(x.id) === b.dataset.staffToggle); if (!st) return;
    const { error } = await db.from("staff").update({ active: st.active === false }).eq("id", st.id);
    if (error) { toast("Staff update failed: " + error.message, true); return; }
    toast(`${st.name} ${st.active === false ? "activated" : "deactivated"}.`);
    loadStaffView();
  });
}
function resetStaffForm() {
  editingStaffId = null;
  $("#staffFormTitle").textContent = "Add Staff";
  ["stName","stCode","stTeam","stPhone"].forEach(id => $("#" + id).value = "");
  $("#stRole").value = "agent"; $("#stActive").value = "true";
  $("#staffCancelEdit").classList.add("hidden");
}
$("#staffCancelEdit").onclick = resetStaffForm;
$("#staffReloadBtn").onclick = loadStaffView;
$("#staffSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot edit staff.", true); return; }
  const payload = {
    name: $("#stName").value.trim(), code: $("#stCode").value.trim() || null,
    team: $("#stTeam").value.trim() || null, role: $("#stRole").value,
    phone: $("#stPhone").value.trim() || null, active: $("#stActive").value === "true",
  };
  if (!payload.name) { toast("Staff name is required.", true); return; }
  const { error } = editingStaffId
    ? await db.from("staff").update(payload).eq("id", editingStaffId)
    : await db.from("staff").insert(payload);
  if (error) { toast("Staff save failed: " + error.message, true); return; }
  toast(`Staff ${payload.name} saved.`);
  resetStaffForm();
  loadStaffView();
};

/* ---------------- P3: Agent performance report ---------------- */
let lastReport = [];
function reportRange() {
  const v = $("#repRange").value;
  const now = new Date();
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  if (v === "today") return { from: start, to: null };
  if (v === "7d") { start.setDate(start.getDate() - 6); return { from: start, to: null }; }
  if (v === "30d") { start.setDate(start.getDate() - 29); return { from: start, to: null }; }
  const f = $("#repFrom").value, t = $("#repTo").value;
  return { from: f ? new Date(f + "T00:00:00") : null, to: t ? new Date(t + "T23:59:59") : null };
}
async function loadReport() {
  const btn = $("#repLoadBtn"); btn.disabled = true; btn.textContent = "Generating…";
  try {
    const { from, to } = reportRange();
    let q = db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
      .order("created_at", { ascending: false }).limit(5000);
    if (from) q = q.gte("created_at", from.toISOString());
    if (to) q = q.lte("created_at", to.toISOString());
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data || []).filter(o => !o.deleted_at);
    let fq = db.from("order_followups").select("created_by,created_at").limit(5000);
    if (from) fq = fq.gte("created_at", from.toISOString());
    if (to) fq = fq.lte("created_at", to.toISOString());
    const { data: fus } = await fq;
    const followups = fus || [];
    // Call log totals for the same period (graceful if table not created yet).
    let callLogs = [];
    try {
      const dstr = d => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}` : null;
      let cq = db.from("call_logs").select("staff_name,log_date,total_calls,connected").limit(5000);
      if (from) cq = cq.gte("log_date", dstr(from));
      if (to) cq = cq.lte("log_date", dstr(to));
      const { data: cls, error: clErr } = await cq;
      if (!clErr) callLogs = cls || [];
    } catch { callLogs = []; }

    const byStaff = new Map();
    const ensure = name => {
      if (!byStaff.has(name)) byStaff.set(name, { staff: name, assigned: 0, ordered: 0, alreadyOrdered: 0,
        cancelled: 0, delivered: 0, sales: 0, followups: 0, calls: 0, connected: 0 });
      return byStaff.get(name);
    };
    staffRows.filter(st => st.active !== false).forEach(st => ensure(staffLabel(st)));
    for (const o of rows) {
      const r = ensure((o.assigned_to || "").trim() || "Unassigned");
      r.assigned++;
      const already = o.sub_status === "Already Ordered";
      if (already) r.alreadyOrdered++;
      else if (o.status === "confirmed") r.ordered++; // Ordered = Confirmed, kept separate from Already Ordered
      if (o.status === "cancelled") r.cancelled++;
      if (o.status === "delivered") r.delivered++;
      if (!["cancelled", "returned", "refunded"].includes(o.status)) r.sales += Number(o.total || 0);
    }
    for (const f of followups) {
      const by = String(f.created_by || "").toLowerCase();
      const match = staffRows.find(st => by && (by.includes(st.name.toLowerCase()) || (st.code && by.includes(st.code.toLowerCase()))));
      ensure(match ? staffLabel(match) : (f.created_by || "Unknown")).followups++;
    }
    for (const c of callLogs) {
      const r = ensure((c.staff_name || "").trim() || "Unknown");
      r.calls += Number(c.total_calls || 0);
      r.connected += Number(c.connected || 0);
    }
    lastReport = [...byStaff.values()].sort((a, b) => b.assigned - a.assigned || b.followups - a.followups);
    $("#repRows").innerHTML = lastReport.length ? lastReport.map(r => `<tr>
      <td><b>${esc(r.staff)}</b></td><td>${r.assigned}</td><td>${r.ordered}</td><td>${r.alreadyOrdered}</td>
      <td>${r.cancelled}</td><td>${r.delivered}</td><td><b>${money(r.sales)}</b></td><td>${r.followups}</td><td>${r.calls}</td><td>${r.connected}</td></tr>`).join("")
      : `<tr><td colspan="10" style="color:var(--muted)">No orders in this range.</td></tr>`;
  } catch (e) { toast("Report failed: " + e.message, true); }
  btn.disabled = false; btn.textContent = "Generate Report";
}
$("#repLoadBtn").onclick = loadReport;
$("#repExportBtn").onclick = () => {
  if (!lastReport.length) { toast("Generate the report first.", true); return; }
  const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["Staff","Assigned","Ordered (Confirmed)","Already Ordered","Cancelled","Delivered","Sales Value","Follow-ups Done","Calls","Connected"].map(cell).join(",")];
  for (const r of lastReport) lines.push([r.staff, r.assigned, r.ordered, r.alreadyOrdered, r.cancelled, r.delivered, r.sales, r.followups, r.calls || 0, r.connected || 0].map(cell).join(","));
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `gadgethobe-agent-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); URL.revokeObjectURL(a.href);
  toast("Agent report exported.");
};

/* ---------------- P3: Coupons ---------------- */
let couponRows = [], editingCouponId = null;
async function loadCoupons() {
  const { data, error } = await db.from("coupons").select("*").order("code");
  if (error) {
    $("#couponRows").innerHTML = `<tr><td colspan="8" style="color:var(--muted)">Coupons not available: ${esc(error.message)}</td></tr>`;
    return;
  }
  couponRows = data || [];
  $("#couponSub").textContent = `${couponRows.filter(c => c.active !== false).length} active of ${couponRows.length} coupons`;
  $("#couponRows").innerHTML = couponRows.length ? couponRows.map(cp => `<tr>
    <td><b>${esc(cp.code)}</b></td>
    <td>${cp.discount_type === "percent" ? esc(cp.discount_value) + "%" : money(cp.discount_value)}</td>
    <td>${cp.min_order != null ? money(cp.min_order) : "—"}</td>
    <td>${cp.max_discount != null ? money(cp.max_discount) : "—"}</td>
    <td>${Number(cp.used_count || 0)} / ${cp.usage_limit != null ? esc(cp.usage_limit) : "∞"}</td>
    <td>${cp.expires_at ? esc(fmtDate(cp.expires_at).date) : "—"}</td>
    <td>${cp.active === false ? '<span class="tag tag-cancelled">Inactive</span>' : '<span class="tag tag-delivered">Active</span>'}</td>
    <td style="white-space:nowrap">${isAgent() ? "" : `<button type="button" class="btn btn-ghost" data-coupon-edit="${cp.id}">Edit</button>
      <button type="button" class="btn btn-ghost" data-coupon-del="${cp.id}">Delete</button>`}</td></tr>`).join("")
    : `<tr><td colspan="8" style="color:var(--muted)">No coupons yet — add one above.</td></tr>`;
  $("#couponRows").querySelectorAll("[data-coupon-edit]").forEach(b => b.onclick = () => {
    const cp = couponRows.find(x => String(x.id) === b.dataset.couponEdit); if (!cp) return;
    editingCouponId = cp.id;
    $("#couponFormTitle").textContent = `Edit Coupon — ${cp.code}`;
    $("#cpCode").value = cp.code; $("#cpType").value = cp.discount_type || "percent";
    $("#cpValue").value = cp.discount_value ?? ""; $("#cpMin").value = cp.min_order ?? "";
    $("#cpMax").value = cp.max_discount ?? ""; $("#cpLimit").value = cp.usage_limit ?? "";
    $("#cpExpiry").value = (cp.expires_at || "").slice(0, 10);
    $("#cpActive").value = String(cp.active !== false);
    $("#couponCancelEdit").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#couponRows").querySelectorAll("[data-coupon-del]").forEach(b => b.onclick = async () => {
    const cp = couponRows.find(x => String(x.id) === b.dataset.couponDel); if (!cp) return;
    if (!await confirmDialog(`Delete coupon "${cp.code}"?`)) return;
    const { error: dErr } = await db.from("coupons").delete().eq("id", cp.id);
    if (dErr) { toast("Coupon delete failed: " + dErr.message, true); return; }
    toast(`Coupon ${cp.code} deleted.`);
    loadCoupons();
  });
}
function resetCouponForm() {
  editingCouponId = null;
  $("#couponFormTitle").textContent = "Add Coupon";
  ["cpCode","cpValue","cpMin","cpMax","cpLimit","cpExpiry"].forEach(id => $("#" + id).value = "");
  $("#cpType").value = "percent"; $("#cpActive").value = "true";
  $("#couponCancelEdit").classList.add("hidden");
}
$("#couponCancelEdit").onclick = resetCouponForm;
$("#couponReloadBtn").onclick = loadCoupons;
$("#couponSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot edit coupons.", true); return; }
  const numOrNull = id => $("#" + id).value === "" ? null : Number($("#" + id).value);
  const payload = {
    code: $("#cpCode").value.trim().toUpperCase(),
    discount_type: $("#cpType").value,
    discount_value: Number($("#cpValue").value) || 0,
    min_order: numOrNull("cpMin"), max_discount: numOrNull("cpMax"),
    usage_limit: numOrNull("cpLimit"),
    expires_at: $("#cpExpiry").value || null,
    active: $("#cpActive").value === "true",
  };
  if (!payload.code || !payload.discount_value) { toast("Coupon code and discount value are required.", true); return; }
  const { error } = editingCouponId
    ? await db.from("coupons").update(payload).eq("id", editingCouponId)
    : await db.from("coupons").insert(payload);
  if (error) { toast("Coupon save failed: " + error.message, true); return; }
  toast(`Coupon ${payload.code} saved.`);
  resetCouponForm();
  loadCoupons();
};

/* ---------------- P3: Notice Board ---------------- */
const dismissedNotices = () => { try { return JSON.parse(localStorage.getItem("gh-dismissed-notices") || "[]"); } catch (_) { return []; } };
async function loadNotices() {
  const { data, error } = await db.from("notices").select("*")
    .order("created_at", { ascending: false }).limit(50);
  notices = error ? [] : (data || []);
  renderNoticePanel();
  renderNoticeList();
}
function renderNoticePanel() {
  const dismissed = dismissedNotices().map(String);
  const show = notices.filter(n => !dismissed.includes(String(n.id))).slice(0, 3);
  $("#noticePanel").classList.toggle("hidden", !show.length);
  $("#noticePanelBody").innerHTML = show.map(n => `<div class="notice-item">
    <div style="flex:1"><b>${esc(n.title)}</b>
      ${n.body ? `<div style="color:var(--muted);white-space:pre-wrap">${esc(n.body)}</div>` : ""}
      <small style="color:var(--muted)">${esc(n.created_by || "")} · ${esc(fmtDate(n.created_at).full)}</small></div>
    <button type="button" class="btn btn-ghost" data-notice-dismiss="${n.id}">Dismiss</button></div>`).join("");
  $("#noticePanelBody").querySelectorAll("[data-notice-dismiss]").forEach(b => b.onclick = () => {
    const list = dismissedNotices(); list.push(b.dataset.noticeDismiss);
    localStorage.setItem("gh-dismissed-notices", JSON.stringify(list));
    renderNoticePanel();
  });
}
function renderNoticeList() {
  $("#noticeList").innerHTML = notices.length ? notices.map(n => `<div class="notice-item">
    <div style="flex:1"><b>${esc(n.title)}</b>
      ${n.body ? `<div style="color:var(--muted);white-space:pre-wrap">${esc(n.body)}</div>` : ""}
      <small style="color:var(--muted)">${esc(n.created_by || "")} · ${esc(fmtDate(n.created_at).full)}</small></div>
    ${isAgent() ? "" : `<button type="button" class="btn btn-ghost" data-notice-del="${n.id}">Delete</button>`}</div>`).join("")
    : `<p style="color:var(--muted);margin:0">No notices yet.</p>`;
  $("#noticeList").querySelectorAll("[data-notice-del]").forEach(b => b.onclick = async () => {
    if (!await confirmDialog("Delete this notice?")) return;
    const { error } = await db.from("notices").delete().eq("id", b.dataset.noticeDel);
    if (error) { toast("Notice delete failed: " + error.message, true); return; }
    toast("Notice deleted.");
    loadNotices();
  });
}
$("#noticeSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot publish notices.", true); return; }
  const title = $("#ntTitle").value.trim(), body = $("#ntBody").value.trim();
  if (!title) { toast("Notice title is required.", true); return; }
  const { error } = await db.from("notices").insert({ title, body: body || null, created_by: user.email });
  if (error) { toast("Notice save failed: " + error.message, true); return; }
  $("#ntTitle").value = ""; $("#ntBody").value = "";
  toast("Notice published.");
  loadNotices();
};

/* ---------------- P3: Pending Product List ---------------- */
async function loadPendingProducts() {
  $("#pendingRows").innerHTML = `<tr><td colspan="6" style="color:var(--muted)">Loading…</td></tr>`;
  const { data, error } = await db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
    .in("status", ["pending", "confirmed"]).order("created_at", { ascending: false }).limit(1000);
  if (error) { $("#pendingRows").innerHTML = `<tr><td colspan="6" style="color:var(--muted)">${esc(error.message)}</td></tr>`; return; }
  const groups = new Map();
  for (const o of (data || []).filter(o => !o.deleted_at)) {
    for (const x of itemsOf(o)) {
      const source = x.source || x.product_source || "";
      const location = x.product_status || x.location || "";
      if (source === "In stock" && location) continue; // confirmed available
      const key = [itemName(x), x.code || x.product_code || "", source, location].join("|");
      if (!groups.has(key)) groups.set(key, { name: itemName(x), code: x.code || x.product_code || "",
        source, location, qty: 0, orders: [] });
      const g = groups.get(key);
      g.qty += itemQty(x);
      if (!g.orders.some(oo => oo.id === o.id)) g.orders.push(o);
    }
  }
  const rows = [...groups.values()].sort((a, b) => b.qty - a.qty);
  $("#pendingRows").innerHTML = rows.length ? rows.map(g => `<tr>
    <td><b>${esc(g.name)}</b></td><td>${esc(g.code || "—")}</td>
    <td>${esc(g.source || "—")}</td><td>${esc(g.location || "—")}</td><td><b>${g.qty}</b></td>
    <td>${g.orders.map(o => `<a href="#" data-pending-order="${o.id}">${esc(o.order_number)}</a>`).join(", ")}</td></tr>`).join("")
    : `<tr><td colspan="6" style="color:var(--muted)">Nothing pending — all items in open orders are confirmed in stock.</td></tr>`;
  $("#pendingRows").querySelectorAll("[data-pending-order]").forEach(a =>
    a.addEventListener("click", e => { e.preventDefault(); openDetail(a.dataset.pendingOrder); }));
}
$("#pendingReloadBtn").onclick = loadPendingProducts;

/* ---------------- P3: New-order alert ---------------- */
let knownOrderCount = null, newOrderBadgeCount = 0, newOrderTimer = null;
const soundOn = () => localStorage.getItem("gh-new-order-sound") !== "off";
function renderSoundToggle() { $("#soundToggle").textContent = soundOn() ? "🔊" : "🔇"; }
$("#soundToggle").onclick = () => {
  localStorage.setItem("gh-new-order-sound", soundOn() ? "off" : "on");
  renderSoundToggle();
  toast(`New-order sound ${soundOn() ? "on" : "off"}.`);
};
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880; gain.gain.value = 0.08;
    osc.start(); osc.stop(ctx.currentTime + 0.25);
  } catch (_) { /* audio not available */ }
}
function clearNewOrderAlert() {
  newOrderBadgeCount = 0;
  $("#newOrderBadge").classList.add("hidden");
  document.title = "Gadgethobe ERP — Order Management";
}
async function pollNewOrders() {
  let q = db.from("orders").select("id", { count: "exact", head: true });
  if (erpColsOk) q = q.is("deleted_at", null);
  const { count, error } = await q;
  if (error || count == null) return;
  if (knownOrderCount == null) { knownOrderCount = count; return; }
  if (count > knownOrderCount) {
    const diff = count - knownOrderCount;
    knownOrderCount = count;
    newOrderBadgeCount += diff;
    const badge = $("#newOrderBadge");
    badge.textContent = newOrderBadgeCount;
    badge.classList.remove("hidden");
    document.title = `(${newOrderBadgeCount}) Gadgethobe ERP — Order Management`;
    toast(`🛎️ ${diff} new order(s) arrived!`);
    if (soundOn()) beep();
    loadCounts();
  } else knownOrderCount = count;
}
function startNewOrderPoll() {
  renderSoundToggle();
  if (newOrderTimer) return;
  pollNewOrders();
  newOrderTimer = setInterval(pollNewOrders, 60000);
}

/* ---------------- Phase 2: Inventory / Purchases / Warranty ---------------- */
let invProducts = [], supplierList = [], purchaseList = [], claimList = [], editingSupplierId = null;
const WARRANTY_STATUSES = ["Received", "In Service", "Ready", "Delivered", "Rejected"];
const todayStr = () => new Date().toISOString().slice(0, 10);

async function fetchAllProducts() {
  const { data, error } = await db.from("products").select("*").order("name").limit(2000);
  if (error) throw error;
  invProducts = data || [];
  return invProducts;
}

/* ----- Inventory ----- */
async function loadInventory() {
  $("#invSub").textContent = "Loading…";
  try { await fetchAllProducts(); }
  catch (e) { $("#invRows").innerHTML = `<tr><td colspan="8" style="color:var(--muted)">Could not load products: ${esc(e.message)}</td></tr>`; return; }
  $("#invSub").textContent = `${invProducts.length} products`;
  renderInventory();
  loadStockLedger();
}
function renderInventory() {
  const q = ($("#invSearch").value || "").trim().toLowerCase();
  const rows = invProducts.filter(x => !q || String(x.name || "").toLowerCase().includes(q) || String(x.sku || "").toLowerCase().includes(q));
  const totalValue = invProducts.reduce((t, x) => t + Number(x.stock || 0) * Number(x.cost_price || 0), 0);
  const totalUnits = invProducts.reduce((t, x) => t + Number(x.stock || 0), 0);
  const low = invProducts.filter(x => Number(x.stock || 0) <= 3).length;
  $("#invTotals").textContent = `Total stock value at cost: ${money(totalValue)} · ${totalUnits} units · ${low} low-stock product(s)`;
  $("#invRows").innerHTML = rows.length ? rows.map(x => {
    const stock = Number(x.stock || 0), cost = Number(x.cost_price || 0);
    return `<tr class="${stock <= 3 ? "low-stock" : ""}">
      <td><b>${esc(x.name)}</b>${x.category ? `<br><small style="color:var(--muted)">${esc(x.category)}</small>` : ""}</td>
      <td>${esc(x.sku || "—")}</td>
      <td class="${stock < 0 ? "stock-neg" : ""}"><b>${stock}</b>${stock <= 3 ? ' <span class="tag tag-pending">Low</span>' : ""}</td>
      <td>${cost ? money(cost) : "—"}</td><td>${money(x.price)}</td>
      <td><b>${money(stock * cost)}</b></td>
      <td>${x.warranty_months ? esc(x.warranty_months) + " months" : "—"}</td>
      <td>${isAgent() ? '<small style="color:var(--muted)">View only</small>' : `<div class="adjust-cell">
        <input type="number" step="1" placeholder="+/-" data-adj-qty="${x.id}" aria-label="Adjust quantity">
        <select data-adj-reason="${x.id}" aria-label="Adjust reason">
          <option>Manual adjustment</option><option>Damaged</option><option>Lost</option>
          <option>Found / recount</option><option>Supplier return</option><option>Other</option></select>
        <button type="button" class="btn btn-ghost" data-adj-btn="${x.id}">Apply</button></div>`}</td></tr>`;
  }).join("") : `<tr><td colspan="8" style="color:var(--muted)">No products match.</td></tr>`;
  $("#invRows").querySelectorAll("[data-adj-btn]").forEach(b => b.onclick = async () => {
    if (isAgent()) { toast("Agents have view-only inventory access.", true); return; }
    const prod = invProducts.find(x => String(x.id) === b.dataset.adjBtn); if (!prod) return;
    const qty = Number(document.querySelector(`[data-adj-qty="${prod.id}"]`)?.value);
    const reason = document.querySelector(`[data-adj-reason="${prod.id}"]`)?.value || "Manual adjustment";
    if (!qty || !Number.isInteger(qty)) { toast("Enter a whole number like 5 or -2.", true); return; }
    if (!await confirmDialog(`Adjust stock of "${prod.name}" by ${qty > 0 ? "+" : ""}${qty} (${reason})? New stock: ${Number(prod.stock || 0) + qty}`)) return;
    const next = Number(prod.stock || 0) + qty;
    const { error } = await db.from("products").update({ stock: next }).eq("id", prod.id);
    if (error) { toast("Stock adjust failed: " + error.message, true); return; }
    prod.stock = next;
    await writeStockLedger(prod.id, prod.name, qty, reason, "Manual · " + (user.email || ""));
    toast(`Stock updated: ${prod.name} → ${next}`);
    renderInventory();
    loadStockLedger();
  });
}
async function loadStockLedger() {
  const wrap = $("#invLedger");
  const { data, error } = await db.from("stock_ledger").select("*")
    .order("created_at", { ascending: false }).limit(30);
  if (error) { wrap.innerHTML = `<p style="color:var(--muted);margin:0">Stock ledger not available yet: ${esc(error.message)}</p>`; return; }
  const rows = data || [];
  wrap.innerHTML = rows.length ? rows.map(l => `<div class="kv">
      <span class="k">${esc(fmtDate(l.created_at).full)} · ${esc(l.product_name || "—")}${l.reason ? " · " + esc(l.reason) : ""}${l.reference ? " · " + esc(l.reference) : ""}</span>
      <span class="v" style="color:${Number(l.change_qty) < 0 ? "var(--red)" : "var(--green-dark)"}">${Number(l.change_qty) > 0 ? "+" : ""}${esc(l.change_qty)}</span></div>`).join("")
    : `<p style="color:var(--muted);margin:0">No stock movements recorded yet.</p>`;
}
$("#invReloadBtn").onclick = loadInventory;
$("#invSearch").addEventListener("input", renderInventory);

/* ----- Purchases & Suppliers ----- */
async function loadPurchases() {
  $("#purSub").textContent = "Loading…";
  const [supRes, purRes] = await Promise.all([
    db.from("suppliers").select("*").order("name"),
    db.from("purchases").select("*").order("purchase_date", { ascending: false }).order("created_at", { ascending: false }).limit(500),
  ]);
  if (supRes.error || purRes.error) {
    const msg = (supRes.error || purRes.error).message;
    $("#purSub").textContent = "Not available yet: " + msg;
    $("#supplierRows").innerHTML = `<tr><td colspan="6" style="color:var(--muted)">${esc(msg)}</td></tr>`;
    $("#purchaseRows").innerHTML = `<tr><td colspan="10" style="color:var(--muted)">${esc(msg)}</td></tr>`;
    return;
  }
  supplierList = supRes.data || [];
  purchaseList = purRes.data || [];
  try { await fetchAllProducts(); } catch (_) { /* product list optional here */ }
  if (!$("#purDate").value) $("#purDate").value = todayStr();
  renderSuppliers();
  renderPurchaseFormOptions();
  renderPurchases();
  const totalDue = purchaseList.reduce((t, x) => t + Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0)), 0);
  $("#purSub").textContent = `${supplierList.length} suppliers · ${purchaseList.length} purchases · Total supplier due ${money(totalDue)}`;
}
function renderSuppliers() {
  $("#supplierRows").innerHTML = supplierList.length ? supplierList.map(sp => {
    const mine = purchaseList.filter(x => String(x.supplier_id) === String(sp.id));
    const total = mine.reduce((t, x) => t + Number(x.total_cost || 0), 0);
    const due = mine.reduce((t, x) => t + Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0)), 0);
    return `<tr><td><b>${esc(sp.name)}</b></td><td>${esc(sp.phone || "—")}</td><td>${esc(sp.address || "—")}</td>
      <td>${money(total)}</td><td><b style="color:${due > 0 ? "var(--red)" : "inherit"}">${money(due)}</b></td>
      <td style="white-space:nowrap">${isAgent() ? "" : `<button type="button" class="btn btn-ghost" data-sup-edit="${sp.id}">Edit</button>
        <button type="button" class="btn btn-ghost" data-sup-del="${sp.id}">Delete</button>`}</td></tr>`;
  }).join("") : `<tr><td colspan="6" style="color:var(--muted)">No suppliers yet — add one above.</td></tr>`;
  $("#supplierRows").querySelectorAll("[data-sup-edit]").forEach(b => b.onclick = () => {
    const sp = supplierList.find(x => String(x.id) === b.dataset.supEdit); if (!sp) return;
    editingSupplierId = sp.id;
    $("#supplierFormTitle").textContent = `Edit Supplier — ${sp.name}`;
    $("#supName").value = sp.name || ""; $("#supPhone").value = sp.phone || ""; $("#supAddress").value = sp.address || "";
    $("#supplierCancelEdit").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#supplierRows").querySelectorAll("[data-sup-del]").forEach(b => b.onclick = async () => {
    const sp = supplierList.find(x => String(x.id) === b.dataset.supDel); if (!sp) return;
    if (purchaseList.some(x => String(x.supplier_id) === String(sp.id))) {
      toast("This supplier has purchase entries — delete those first.", true); return;
    }
    if (!await confirmDialog(`Delete supplier "${sp.name}"?`)) return;
    const { error } = await db.from("suppliers").delete().eq("id", sp.id);
    if (error) { toast("Supplier delete failed: " + error.message, true); return; }
    toast(`Supplier ${sp.name} deleted.`);
    loadPurchases();
  });
}
function resetSupplierForm() {
  editingSupplierId = null;
  $("#supplierFormTitle").textContent = "Add Supplier";
  ["supName", "supPhone", "supAddress"].forEach(id => $("#" + id).value = "");
  $("#supplierCancelEdit").classList.add("hidden");
}
$("#supplierCancelEdit").onclick = resetSupplierForm;
$("#supplierSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot edit suppliers.", true); return; }
  const payload = { name: $("#supName").value.trim(), phone: $("#supPhone").value.trim() || null,
    address: $("#supAddress").value.trim() || null };
  if (!payload.name) { toast("Supplier name is required.", true); return; }
  const { error } = editingSupplierId
    ? await db.from("suppliers").update(payload).eq("id", editingSupplierId)
    : await db.from("suppliers").insert(payload);
  if (error) { toast("Supplier save failed: " + error.message, true); return; }
  toast(`Supplier ${payload.name} saved.`);
  resetSupplierForm();
  loadPurchases();
};
function renderPurchaseFormOptions() {
  const supSel = $("#purSupplier"), curSup = supSel.value;
  supSel.innerHTML = `<option value="">Select supplier</option>` +
    supplierList.map(sp => `<option value="${sp.id}">${esc(sp.name)}${sp.phone ? " · " + esc(sp.phone) : ""}</option>`).join("");
  supSel.value = curSup;
  renderPurchaseProductOptions();
}
function renderPurchaseProductOptions() {
  const q = ($("#purProductSearch").value || "").trim().toLowerCase();
  const sel = $("#purProduct"), cur = sel.value;
  const rows = invProducts.filter(x => !q || String(x.name || "").toLowerCase().includes(q) || String(x.sku || "").toLowerCase().includes(q));
  sel.innerHTML = `<option value="">Select product</option>` + rows.map(x =>
    `<option value="${x.id}">${esc(x.name)}${x.sku ? " (" + esc(x.sku) + ")" : ""} · Stock ${Number(x.stock || 0)}${x.cost_price ? " · Cost " + money(x.cost_price) : ""}</option>`).join("");
  if (rows.some(x => String(x.id) === cur)) sel.value = cur;
}
$("#purProductSearch").addEventListener("input", renderPurchaseProductOptions);
function purPreview() {
  const qty = Number($("#purQty").value) || 0, unit = Number($("#purUnitCost").value) || 0;
  const paid = Number($("#purPaid").value) || 0, total = qty * unit;
  $("#purTotalPreview").textContent = total
    ? `Total cost: ${money(total)} · Paid now: ${money(paid)} · Due: ${money(Math.max(0, total - paid))}` : "";
}
["purQty", "purUnitCost", "purPaid"].forEach(id => $("#" + id).addEventListener("input", purPreview));
$("#purSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Agents cannot add purchases.", true); return; }
  const supplierId = $("#purSupplier").value, productId = $("#purProduct").value;
  const qty = Number($("#purQty").value) || 0, unit = Number($("#purUnitCost").value) || 0;
  const paid = Math.min(Number($("#purPaid").value) || 0, qty * unit);
  const prod = invProducts.find(x => String(x.id) === String(productId));
  if (!supplierId || !prod || qty < 1 || unit < 0) { toast("Select supplier and product, with quantity at least 1.", true); return; }
  const btn = $("#purSaveBtn"); btn.disabled = true;
  try {
    const total = qty * unit;
    const { data: saved, error } = await db.from("purchases").insert({
      supplier_id: supplierId, product_id: prod.id, product_name: prod.name, sku: prod.sku || null,
      quantity: qty, unit_cost: unit, total_cost: total, paid,
      purchase_date: $("#purDate").value || todayStr(), note: $("#purNote").value.trim() || null,
    }).select().single();
    if (error) throw error;
    const oldStock = Number(prod.stock || 0), oldCost = Number(prod.cost_price || 0);
    const newStock = oldStock + qty;
    // Weighted-average cost when there is existing valued stock; otherwise the new unit cost.
    const newCost = oldStock > 0 && oldCost > 0
      ? Math.round(((oldStock * oldCost + qty * unit) / newStock) * 100) / 100 : unit;
    let { error: pErr } = await db.from("products").update({ stock: newStock, cost_price: newCost }).eq("id", prod.id);
    if (pErr && /cost_price|column/i.test(pErr.message))
      ({ error: pErr } = await db.from("products").update({ stock: newStock }).eq("id", prod.id));
    if (pErr) throw new Error("Purchase saved but stock update failed: " + pErr.message);
    prod.stock = newStock; prod.cost_price = newCost;
    const sup = supplierList.find(x => String(x.id) === String(supplierId));
    await writeStockLedger(prod.id, prod.name, qty, "Purchase", (sup?.name || "Supplier") + " · " + money(total));
    toast(`Purchase saved: ${prod.name} +${qty} stock, cost ${money(newCost)}.`);
    ["purQty", "purUnitCost", "purPaid", "purNote"].forEach(id => $("#" + id).value = id === "purQty" ? "1" : "");
    purPreview();
    loadPurchases();
  } catch (e) { toast("Purchase save failed: " + e.message, true); }
  btn.disabled = false;
};
function renderPurchases() {
  const supName = id => supplierList.find(x => String(x.id) === String(id))?.name || "—";
  $("#purchaseRows").innerHTML = purchaseList.length ? purchaseList.map(x => {
    const due = Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0));
    return `<tr><td>${esc(x.purchase_date ? fmtDate(x.purchase_date).date : "—")}</td>
      <td><b>${esc(supName(x.supplier_id))}</b></td>
      <td>${esc(x.product_name || "—")}${x.sku ? `<br><small style="color:var(--muted)">${esc(x.sku)}</small>` : ""}</td>
      <td>${esc(x.quantity)}</td><td>${money(x.unit_cost)}</td><td><b>${money(x.total_cost)}</b></td>
      <td>${money(x.paid)}</td><td><b style="color:${due > 0 ? "var(--red)" : "inherit"}">${money(due)}</b></td>
      <td>${esc(x.note || "—")}</td>
      <td style="white-space:nowrap">${due > 0 && !isAgent() ? `<button type="button" class="btn btn-ghost" data-pur-pay="${x.id}">Mark Paid</button>` : ""}</td></tr>`;
  }).join("") : `<tr><td colspan="10" style="color:var(--muted)">No purchases yet.</td></tr>`;
  $("#purchaseRows").querySelectorAll("[data-pur-pay]").forEach(b => b.onclick = async () => {
    if (isAgent()) { toast("Agents cannot mark purchases paid.", true); return; }
    const x = purchaseList.find(r => String(r.id) === b.dataset.purPay); if (!x) return;
    const due = Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0));
    const input = prompt(`Payment amount for ${x.product_name || "purchase"} (due ${money(due)}):`, due);
    if (input == null) return;
    const amt = Number(input);
    if (!amt || amt <= 0) { toast("Enter a valid payment amount.", true); return; }
    const newPaid = Math.min(Number(x.total_cost || 0), Number(x.paid || 0) + amt);
    const { error } = await db.from("purchases").update({ paid: newPaid }).eq("id", x.id);
    if (error) { toast("Payment update failed: " + error.message, true); return; }
    toast(`Paid updated: ${money(newPaid)} / ${money(x.total_cost)}.`);
    loadPurchases();
  });
}
$("#purReloadBtn").onclick = loadPurchases;

/* ----- Warranty ----- */
async function loadWarranty() {
  if (!$("#warReceived").value) $("#warReceived").value = todayStr();
  const { data, error } = await db.from("warranty_claims").select("*")
    .order("received_date", { ascending: false }).order("created_at", { ascending: false }).limit(500);
  if (error) {
    $("#warSub").textContent = "Not available yet: " + error.message;
    $("#warRows").innerHTML = `<tr><td colspan="7" style="color:var(--muted)">${esc(error.message)}</td></tr>`;
    return;
  }
  claimList = data || [];
  const open = claimList.filter(c => ["Received", "In Service", "Ready"].includes(c.status)).length;
  $("#warSub").textContent = `${claimList.length} claims · ${open} open`;
  renderClaims();
}
function warTag(status) {
  const cls = { "Received": "tag-pending", "In Service": "tag-processing", "Ready": "tag-confirmed",
    "Delivered": "tag-delivered", "Rejected": "tag-cancelled" }[status] || "tag-pending";
  return `<span class="tag ${cls}">${esc(status || "Received")}</span>`;
}
function renderClaims() {
  const q = ($("#warSearch").value || "").trim().toLowerCase();
  const rows = claimList.filter(c => !q || [c.customer_name, c.phone, c.product_name, c.serial, c.issue]
    .some(v => String(v || "").toLowerCase().includes(q)));
  $("#warRows").innerHTML = rows.length ? rows.map(c => `<tr>
    <td>${esc(c.received_date ? fmtDate(c.received_date).date : (c.created_at ? fmtDate(c.created_at).date : "—"))}</td>
    <td><b>${esc(c.customer_name || "—")}</b><br><small style="color:var(--muted)">${esc(c.phone || "")}</small></td>
    <td>${esc(c.product_name || "—")}${c.serial ? `<br><small style="color:var(--muted)">Serial: ${esc(c.serial)}</small>` : ""}</td>
    <td>${esc(c.issue || "—")}</td>
    <td>${warTag(c.status)}<br><select data-war-status="${c.id}" aria-label="Claim status" style="margin-top:6px">
      ${WARRANTY_STATUSES.map(st => `<option ${st === c.status ? "selected" : ""}>${st}</option>`).join("")}</select></td>
    <td>${esc(c.resolved_date ? fmtDate(c.resolved_date).date : "—")}</td>
    <td><button type="button" class="btn btn-ghost" data-war-save="${c.id}">Update</button></td></tr>`).join("")
    : `<tr><td colspan="7" style="color:var(--muted)">No warranty claims match.</td></tr>`;
  $("#warRows").querySelectorAll("[data-war-save]").forEach(b => b.onclick = async () => {
    const c = claimList.find(x => String(x.id) === b.dataset.warSave); if (!c) return;
    const status = document.querySelector(`[data-war-status="${c.id}"]`)?.value || c.status;
    const patch = { status,
      resolved_date: ["Delivered", "Rejected"].includes(status) ? (c.resolved_date || todayStr()) : null };
    const { error } = await db.from("warranty_claims").update(patch).eq("id", c.id);
    if (error) { toast("Claim update failed: " + error.message, true); return; }
    toast(`Claim updated to ${status}.`);
    loadWarranty();
  });
}
$("#warSearch").addEventListener("input", renderClaims);
$("#warReloadBtn").onclick = loadWarranty;
function fillWarrantyFromOrder(o) {
  const first = itemsOf(o)[0] || {};
  $("#warOrderId").value = o.id || "";
  $("#warCustomer").value = o.customer_name || "";
  $("#warPhone").value = o.phone || "";
  $("#warProduct").value = itemsOf(o).length ? itemName(first) : "";
  $("#warSerial").value = first.serial || o.serial_code || "";
  $("#warOrderResults").innerHTML = `<p class="form-msg">Autofilled from order <b>${esc(o.order_number)}</b> · ${esc(fmtDate(o.created_at).date)} · ${esc(STATUS_LABEL[o.status] || o.status)}</p>`;
}
$("#warOrderFindBtn").onclick = async () => {
  const q = $("#warOrderSearch").value.trim();
  if (!q) { toast("Enter a phone number or order number.", true); return; }
  const { data, error } = await db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
    .or(`phone.ilike.%${q}%,order_number.ilike.%${q}%`)
    .order("created_at", { ascending: false }).limit(10);
  if (error) { toast("Order search failed: " + error.message, true); return; }
  const rows = (data || []).filter(o => !o.deleted_at);
  if (!rows.length) { $("#warOrderResults").innerHTML = `<p class="form-msg">No order found for “${esc(q)}”.</p>`; return; }
  if (rows.length === 1) { fillWarrantyFromOrder(rows[0]); return; }
  $("#warOrderResults").innerHTML = rows.map(o => `<div class="kv">
    <span class="k"><b>${esc(o.order_number)}</b> · ${esc(o.customer_name || "")} · ${esc(o.phone || "")} · ${esc(fmtDate(o.created_at).date)}</span>
    <span class="v"><button type="button" class="btn btn-ghost" data-war-pick="${o.id}">Use this order</button></span></div>`).join("");
  $("#warOrderResults").querySelectorAll("[data-war-pick]").forEach(b => b.onclick = () =>
    fillWarrantyFromOrder(rows.find(o => String(o.id) === b.dataset.warPick)));
};
$("#warSaveBtn").onclick = async () => {
  const payload = {
    order_id: $("#warOrderId").value || null,
    customer_name: $("#warCustomer").value.trim(), phone: $("#warPhone").value.trim(),
    product_name: $("#warProduct").value.trim(), serial: $("#warSerial").value.trim() || null,
    issue: $("#warIssue").value.trim(), status: $("#warStatus").value,
    received_date: $("#warReceived").value || todayStr(),
    resolved_date: ["Delivered", "Rejected"].includes($("#warStatus").value) ? todayStr() : null,
  };
  if (!payload.customer_name || !payload.phone || !payload.product_name || !payload.issue) {
    toast("Customer, phone, product and issue are required.", true); return;
  }
  const { error } = await db.from("warranty_claims").insert(payload);
  if (error) { toast("Claim save failed: " + error.message, true); return; }
  toast("Warranty claim saved.");
  ["warOrderId", "warCustomer", "warPhone", "warProduct", "warSerial", "warIssue", "warOrderSearch"]
    .forEach(id => $("#" + id).value = "");
  $("#warOrderResults").innerHTML = "";
  $("#warStatus").value = "Received"; $("#warReceived").value = todayStr();
  loadWarranty();
};
$("#warSerialBtn").onclick = async () => {
  const q = $("#warSerialSearch").value.trim().toLowerCase();
  const wrap = $("#warSerialResults");
  if (!q) { toast("Enter a serial, phone or order number.", true); return; }
  wrap.innerHTML = `<p class="form-msg">Searching…</p>`;
  const [{ data: ords }, { data: claims }] = await Promise.all([
    db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS).order("created_at", { ascending: false }).limit(1000),
    db.from("warranty_claims").select("*").order("created_at", { ascending: false }).limit(500),
  ]);
  const orderHits = [];
  for (const o of (ords || []).filter(o => !o.deleted_at)) {
    const inOrder = [o.order_number, o.phone, o.customer_name, o.serial_code]
      .some(v => String(v || "").toLowerCase().includes(q));
    const itemHits = itemsOf(o).filter(x => [x.serial, itemName(x), x.code, x.product_code]
      .some(v => String(v || "").toLowerCase().includes(q)));
    if (inOrder || itemHits.length) orderHits.push({ o, itemHits });
  }
  const claimHits = (claims || []).filter(c => [c.serial, c.phone, c.customer_name, c.product_name]
    .some(v => String(v || "").toLowerCase().includes(q)));
  wrap.innerHTML =
    (orderHits.length ? `<h4 style="margin:8px 0">Orders</h4>` + orderHits.slice(0, 20).map(({ o, itemHits }) =>
      `<div class="kv"><span class="k"><a href="#" data-war-order="${o.id}"><b>${esc(o.order_number)}</b></a> · ${esc(o.customer_name || "")} · ${esc(o.phone || "")} · ${esc(fmtDate(o.created_at).date)} · ${esc(STATUS_LABEL[o.status] || o.status)}</span>
       <span class="v">${itemHits.map(x => esc(itemName(x)) + (x.serial ? " · Serial " + esc(x.serial) : "")).join("<br>") || esc(o.serial_code || "")}</span></div>`).join("")
      : `<p class="form-msg">No matching orders.</p>`) +
    (claimHits.length ? `<h4 style="margin:14px 0 8px">Warranty claims</h4>` + claimHits.slice(0, 20).map(c =>
      `<div class="kv"><span class="k">${esc(c.customer_name || "")} · ${esc(c.phone || "")} · ${esc(c.product_name || "")}${c.serial ? " · Serial " + esc(c.serial) : ""}</span>
       <span class="v">${warTag(c.status)}</span></div>`).join("")
      : `<p class="form-msg">No matching warranty claims.</p>`);
  wrap.querySelectorAll("[data-war-order]").forEach(a =>
    a.addEventListener("click", e => { e.preventDefault(); openDetail(a.dataset.warOrder); }));
};
$("#warrantyClaimBtn").onclick = () => {
  if (!currentOrder) return;
  document.querySelectorAll("[data-nav]").forEach(x => x.classList.toggle("active", x.dataset.nav === "warranty"));
  showView("warranty");
  loadWarranty();
  fillWarrantyFromOrder(currentOrder);
  $("#warIssue").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
};


/* ---------------- Accounts (Phase 3, supervisor+admin) ---------------- */
let accData = null; // {accounts, expenses, cashEntries, payments, orders, products, purchases}
let lastPL = null;
const accTypeLabel = t => ({ cash: "Cash", bkash: "bKash", nagad: "Nagad", bank: "Bank" }[t] || t || "Cash");
function payTypeToAccType(t) {
  const s = String(t || "").toLowerCase();
  if (s.includes("bkash")) return "bkash";
  if (s.includes("nagad")) return "nagad";
  if (s.includes("bank") || s.includes("card") || s.includes("online") || s.includes("visa") || s.includes("master")) return "bank";
  return "cash"; // Cash on Delivery, Rocket, Cash, other
}
async function fetchAccountsData() {
  const [acc, exp, cash, pays, ords, prods, purs] = await Promise.all([
    db.from("accounts").select("*").order("created_at", { ascending: true }),
    db.from("expenses").select("*").order("expense_date", { ascending: false }).limit(5000),
    db.from("cash_entries").select("*").order("entry_date", { ascending: false }).limit(5000),
    db.from("order_payments").select("amount,payment_type,payment_date,created_at").limit(10000),
    db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS).order("created_at", { ascending: false }).limit(5000),
    db.from("products").select("id,name,stock,cost_price").limit(2000),
    db.from("purchases").select("total_cost,paid").limit(5000),
  ]);
  const err = acc.error || exp.error || cash.error;
  return {
    error: err ? err.message : null,
    accounts: acc.data || [], expenses: exp.data || [], cashEntries: cash.data || [],
    payments: pays.data || [], orders: (ords.data || []).filter(o => !o.deleted_at),
    products: prods.data || [], purchases: purs.data || [],
  };
}
function accountBalances(d) {
  const bal = {};
  for (const a of d.accounts) bal[a.id] = Number(a.opening_balance || 0);
  const firstOfType = t => d.accounts.find(a => (a.type || "cash") === t);
  for (const e of d.cashEntries) if (bal[e.account_id] != null)
    bal[e.account_id] += (e.type === "out" ? -1 : 1) * Number(e.amount || 0);
  for (const e of d.expenses) if (bal[e.account_id] != null) bal[e.account_id] -= Number(e.amount || 0);
  for (const p of d.payments) {
    const a = firstOfType(payTypeToAccType(p.payment_type));
    if (a) bal[a.id] += Number(p.amount || 0);
  }
  const cashAcc = firstOfType("cash");
  if (cashAcc) bal[cashAcc.id] += d.orders.reduce((t, o) => t + Number(o.cod_collected || 0), 0);
  return bal;
}
function plRangeDates() {
  const v = $("#plRange")?.value || "30d";
  const now = new Date(); const start = new Date(now); start.setHours(0, 0, 0, 0);
  let from = new Date(start), to = new Date(now); to.setHours(23, 59, 59, 999);
  if (v === "7d") from.setDate(from.getDate() - 6);
  else if (v === "30d") from.setDate(from.getDate() - 29);
  else if (v === "month") from = new Date(now.getFullYear(), now.getMonth(), 1);
  else if (v === "custom") {
    if ($("#plFrom").value) from = new Date($("#plFrom").value + "T00:00:00");
    if ($("#plTo").value) to = new Date($("#plTo").value + "T23:59:59");
  }
  return { from, to };
}
function computePL(d, from, to) {
  const inR = iso => { const t = new Date(iso); return t >= from && t <= to; };
  const delivered = d.orders.filter(o => o.status === "delivered" && inR(o.created_at));
  const sales = delivered.reduce((t, o) => t + Number(o.total || 0), 0);
  const costById = Object.fromEntries(d.products.map(p => [p.id, Number(p.cost_price || 0)]));
  let cogs = 0, missingCost = 0;
  for (const o of delivered) for (const x of itemsOf(o)) {
    const pid = x.product_id || x.id;
    const cost = pid != null ? costById[pid] : undefined;
    if (!cost) missingCost++;
    cogs += itemQty(x) * Number(cost || 0);
  }
  const courierCost = delivered.reduce((t, o) =>
    t + (Number(o.shipping_paid || 0) > 0 ? Number(o.shipping_paid) : Number(o.shipping_total ?? o.delivery_charge ?? 0)), 0);
  const expenses = d.expenses.filter(e => inR(e.expense_date || e.created_at))
    .reduce((t, e) => t + Number(e.amount || 0), 0);
  const gross = sales - cogs;
  const supplierDue = d.purchases.reduce((t, x) => t + Math.max(0, Number(x.total_cost || 0) - Number(x.paid || 0)), 0);
  const customerDue = d.orders.filter(o => !["cancelled", "returned", "refunded"].includes(o.status))
    .reduce((t, o) => t + dueOf(o), 0);
  const inventoryValue = d.products.reduce((t, p) => t + Number(p.stock || 0) * Number(p.cost_price || 0), 0);
  return { deliveredCount: delivered.length, sales, cogs, missingCost, gross, courierCost, expenses,
    net: gross - courierCost - expenses, supplierDue, customerDue, inventoryValue };
}
function renderPL() {
  if (!accData) return;
  const { from, to } = plRangeDates();
  const pl = computePL(accData, from, to);
  lastPL = { ...pl, from, to };
  const row = (k, v, bold) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v" ${bold ? 'style="font-size:16px"' : ""}>${v}</span></div>`;
  $("#plReport").innerHTML =
    row(`Sales (delivered, ${pl.deliveredCount} orders)`, money(pl.sales)) +
    row("COGS (product cost)", "− " + money(pl.cogs)) +
    (pl.missingCost ? `<p class="form-msg error">⚠️ ${pl.missingCost} delivered item(s) have no cost price set — COGS/profit is understated. Set cost price in Inventory / Product Admin.</p>` : "") +
    row("Gross profit", money(pl.gross), true) +
    row("Courier cost (delivered)", "− " + money(pl.courierCost)) +
    row("Expenses", "− " + money(pl.expenses)) +
    row("Net profit", money(pl.net), true) +
    `<div style="border-top:1px dashed var(--line);margin-top:8px;padding-top:4px">` +
    row("Supplier due (all time)", money(pl.supplierDue)) +
    row("Customer due (open orders)", money(pl.customerDue)) +
    row("Inventory value at cost", money(pl.inventoryValue)) + `</div>`;
}
function renderAccClosing(d) {
  const today = new Date().toISOString().slice(0, 10);
  const isToday = iso => String(iso || "").slice(0, 10) === today;
  const pays = d.payments.filter(p => isToday(p.payment_date || p.created_at));
  const byType = {};
  for (const p of pays) byType[accTypeLabel(payTypeToAccType(p.payment_type))] =
    (byType[accTypeLabel(payTypeToAccType(p.payment_type))] || 0) + Number(p.amount || 0);
  const codToday = d.orders.filter(o => isToday(o.created_at))
    .reduce((t, o) => t + Number(o.cod_collected || 0), 0);
  const expToday = d.expenses.filter(e => isToday(e.expense_date || e.created_at))
    .reduce((t, e) => t + Number(e.amount || 0), 0);
  const cashIn = d.cashEntries.filter(e => e.type !== "out" && isToday(e.entry_date || e.created_at))
    .reduce((t, e) => t + Number(e.amount || 0), 0);
  const cashOut = d.cashEntries.filter(e => e.type === "out" && isToday(e.entry_date || e.created_at))
    .reduce((t, e) => t + Number(e.amount || 0), 0);
  const payTotal = pays.reduce((t, p) => t + Number(p.amount || 0), 0);
  const row = (k, v) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`;
  $("#accClosing").innerHTML =
    Object.entries(byType).map(([k, v]) => row(`Payments today — ${k}`, money(v))).join("") +
    row("Payments today (total)", money(payTotal)) +
    row("COD collected (orders placed today)", money(codToday)) +
    row("Cash in today", money(cashIn)) +
    row("Cash out today", "− " + money(cashOut)) +
    row("Expenses today", "− " + money(expToday)) +
    row("Net cash movement today", money(payTotal + codToday + cashIn - cashOut - expToday));
}
async function loadAccounts() {
  if (isAgent()) { toast("Accounts is for supervisor / admin only.", true); showView("list"); return; }
  $("#accSub").textContent = "Loading…";
  accData = await fetchAccountsData();
  const banner = $("#accBanner");
  if (accData.error) {
    banner.textContent = "Accounts tables are not set up yet (" + accData.error + "). Run the accounts SQL migration in Supabase.";
    banner.classList.add("show");
  } else banner.classList.remove("show");
  const d = accData;
  const bal = accountBalances(d);
  const total = Object.values(bal).reduce((t, v) => t + v, 0);
  $("#accBalanceCards").innerHTML =
    d.accounts.map(a => `<div class="card dash-card"><div class="k">${esc(a.name)} · ${esc(accTypeLabel(a.type))}</div>
      <div class="v">${money(bal[a.id])}</div><div class="s">Opening ${money(a.opening_balance)}</div></div>`).join("") +
    `<div class="card dash-card"><div class="k">Total balance</div><div class="v">${money(total)}</div>
      <div class="s">${d.accounts.length} account(s)${d.accounts.length ? "" : " — add your first account below"}</div></div>`;
  const opts = d.accounts.map(a => `<option value="${a.id}">${esc(a.name)} (${esc(accTypeLabel(a.type))})</option>`).join("")
    || `<option value="">No accounts yet</option>`;
  $("#expAccount").innerHTML = opts; $("#cashAccount").innerHTML = opts;
  if (!$("#expDate").value) $("#expDate").value = todayStr();
  if (!$("#cashDate").value) $("#cashDate").value = todayStr();
  renderExpenses(); renderCashEntries(); renderPL(); renderAccClosing(d);
  $("#accSub").textContent = `${d.accounts.length} accounts · ${d.expenses.length} expenses · ${d.cashEntries.length} cash entries`;
}
function accName(id) { const a = (accData?.accounts || []).find(x => x.id === id); return a ? a.name : "—"; }
function renderExpenses() {
  if (!accData) return;
  const from = $("#expFilterFrom").value, to = $("#expFilterTo").value;
  const rows = accData.expenses.filter(e => {
    const day = String(e.expense_date || e.created_at || "").slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  });
  const byCat = {};
  for (const e of rows) byCat[e.category || "Other"] = (byCat[e.category || "Other"] || 0) + Number(e.amount || 0);
  $("#expCatTotals").innerHTML = Object.entries(byCat).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<span class="pay-pill" style="margin:0 6px 6px 0">${esc(k)}: ${money(v)}</span>`).join("")
    + (rows.length ? `<b>Total ${money(rows.reduce((t, e) => t + Number(e.amount || 0), 0))}</b>` : "");
  $("#expRows").innerHTML = rows.length ? rows.map(e => `<tr>
    <td>${esc(String(e.expense_date || e.created_at || "").slice(0, 10))}</td><td>${esc(e.category || "Other")}</td>
    <td>${esc(accName(e.account_id))}</td><td>${esc(e.note || "—")}</td><td><b>${money(e.amount)}</b></td>
    <td><button type="button" class="btn btn-ghost" data-exp-del="${e.id}">Delete</button></td></tr>`).join("")
    : `<tr><td colspan="6" style="color:var(--muted)">No expenses in this period.</td></tr>`;
  $("#expRows").querySelectorAll("[data-exp-del]").forEach(b => b.onclick = async () => {
    if (!await confirmDialog("Delete this expense?")) return;
    const { error } = await db.from("expenses").delete().eq("id", b.dataset.expDel);
    if (error) { toast("Delete failed: " + error.message, true); return; }
    toast("Expense deleted."); loadAccounts();
  });
}
function renderCashEntries() {
  if (!accData) return;
  const rows = accData.cashEntries;
  $("#cashRows").innerHTML = rows.length ? rows.map(e => `<tr>
    <td>${esc(String(e.entry_date || e.created_at || "").slice(0, 10))}</td>
    <td>${e.type === "out" ? "Cash Out" : "Cash In"}</td><td>${esc(e.category || "—")}</td>
    <td>${esc(accName(e.account_id))}</td><td>${esc(e.note || e.reference || "—")}</td>
    <td><b>${e.type === "out" ? "− " : "+ "}${money(e.amount)}</b></td>
    <td><button type="button" class="btn btn-ghost" data-cash-del="${e.id}">Delete</button></td></tr>`).join("")
    : `<tr><td colspan="7" style="color:var(--muted)">No cash entries yet.</td></tr>`;
  $("#cashRows").querySelectorAll("[data-cash-del]").forEach(b => b.onclick = async () => {
    if (!await confirmDialog("Delete this cash entry?")) return;
    const { error } = await db.from("cash_entries").delete().eq("id", b.dataset.cashDel);
    if (error) { toast("Delete failed: " + error.message, true); return; }
    toast("Entry deleted."); loadAccounts();
  });
}
$("#accReloadBtn").onclick = loadAccounts;
$("#accSaveBtn").onclick = async () => {
  if (isAgent()) return;
  const name = $("#accName").value.trim();
  if (!name) { toast("Account name is required.", true); return; }
  const { error } = await db.from("accounts").insert({
    name, type: $("#accType").value, opening_balance: Number($("#accOpening").value) || 0 });
  if (error) { toast("Account save failed: " + error.message, true); return; }
  toast("Account saved."); $("#accName").value = ""; $("#accOpening").value = ""; loadAccounts();
};
$("#expSaveBtn").onclick = async () => {
  if (isAgent()) return;
  const amount = Number($("#expAmount").value) || 0;
  if (!$("#expAccount").value) { toast("Add an account first.", true); return; }
  if (!amount) { toast("Expense amount is required.", true); return; }
  const { error } = await db.from("expenses").insert({
    account_id: $("#expAccount").value, category: $("#expCategory").value, amount,
    expense_date: $("#expDate").value || todayStr(), note: $("#expNote").value.trim() || null });
  if (error) { toast("Expense save failed: " + error.message, true); return; }
  toast("Expense saved."); $("#expAmount").value = ""; $("#expNote").value = ""; loadAccounts();
};
$("#cashSaveBtn").onclick = async () => {
  if (isAgent()) return;
  const amount = Number($("#cashAmount").value) || 0;
  if (!$("#cashAccount").value) { toast("Add an account first.", true); return; }
  if (!amount) { toast("Amount is required.", true); return; }
  const note = $("#cashNote").value.trim();
  const { error } = await db.from("cash_entries").insert({
    account_id: $("#cashAccount").value, type: $("#cashType").value, category: $("#cashCategory").value,
    amount, entry_date: $("#cashDate").value || todayStr(), note: note || null, reference: note || null });
  if (error) { toast("Entry save failed: " + error.message, true); return; }
  toast("Cash entry saved."); $("#cashAmount").value = ""; $("#cashNote").value = ""; loadAccounts();
};
$("#expFilterFrom").addEventListener("change", renderExpenses);
$("#expFilterTo").addEventListener("change", renderExpenses);
$("#plLoadBtn").onclick = renderPL;
$("#plRange").addEventListener("change", renderPL);
$("#plExportBtn").onclick = () => {
  if (!lastPL) renderPL();
  if (!lastPL) return;
  const p = lastPL;
  const lines = [["Gadgethobe Profit/Loss", p.from.toISOString().slice(0, 10) + " to " + p.to.toISOString().slice(0, 10)],
    ["Sales (delivered)", p.sales], ["Delivered orders", p.deliveredCount], ["COGS", p.cogs],
    ["Items missing cost price", p.missingCost], ["Gross profit", p.gross], ["Courier cost", p.courierCost],
    ["Expenses", p.expenses], ["Net profit", p.net], ["Supplier due", p.supplierDue],
    ["Customer due", p.customerDue], ["Inventory value at cost", p.inventoryValue]];
  const csv = "﻿" + lines.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "gadgethobe-profit-loss.csv"; a.click();
  URL.revokeObjectURL(a.href);
};


roleCheck();

/* ---------------- Abandoned carts + Reviews (Phase 4) ---------------- */
async function loadAbandoned() {
  const tbody = $("#abandonedRows");
  tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted)">Loading…</td></tr>`;
  const { data, error } = await db.from("abandoned_carts").select("*").order("updated_at", { ascending: false }).limit(200);
  if (error) { tbody.innerHTML = `<tr><td colspan="6" style="color:var(--muted)">Could not load abandoned carts: ${esc(error.message)}</td></tr>`; return; }
  const rows = data || [];
  $("#abandonedSub").textContent = `${rows.filter(r => !r.recovered).length} waiting follow-up of ${rows.length} carts.`;
  tbody.innerHTML = rows.length ? rows.map(r => {
    const items = Array.isArray(r.items) ? r.items : [];
    const itemText = items.map(i => `${esc(i.name || "Item")}${i.color ? " — " + esc(i.color) : ""} × ${Number(i.qty || i.quantity || 1)}`).join("<br>") || "—";
    const waText = encodeURIComponent(`আসসালামু আলাইকুম${r.customer_name ? " " + r.customer_name : ""}, Gadgethobe থেকে বলছি। আপনার cart-এ ${items.map(i => i.name).filter(Boolean).join(", ") || "পণ্য"} রয়ে গেছে (মোট ${money(r.total)})। অর্ডারটি সম্পন্ন করতে চাইলে জানাবেন, আমরা সাহায্য করব।`);
    return `<tr><td><b>${esc(r.customer_name || "—")}</b><br><span class="small">${esc(r.phone)}</span></td>
      <td>${itemText}</td><td class="num"><b>${money(r.total)}</b></td>
      <td>${r.updated_at ? new Date(r.updated_at).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" }) : "—"}</td>
      <td>${r.recovered ? '<span class="pay-pill paid">Recovered</span>' : '<span class="pay-pill pending">Waiting</span>'}</td>
      <td><div style="display:flex;gap:6px;flex-wrap:wrap">
        <a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/88${esc(r.phone)}?text=${waText}">WhatsApp</a>
        <a class="btn btn-ghost" href="tel:${esc(r.phone)}">Call</a>
        ${r.recovered ? "" : `<button type="button" class="btn btn-ghost" data-abandoned-recovered="${esc(r.id)}">Mark recovered</button>`}
      </div></td></tr>`;
  }).join("") : `<tr><td colspan="6" style="color:var(--muted)">No abandoned carts yet.</td></tr>`;
  tbody.querySelectorAll("[data-abandoned-recovered]").forEach(b => b.onclick = async () => {
    const { error } = await db.from("abandoned_carts").update({ recovered: true, updated_at: new Date().toISOString() }).eq("id", b.dataset.abandonedRecovered);
    toast(error ? "Update failed: " + error.message : "Marked recovered.", !!error);
    if (!error) loadAbandoned();
  });
}
$("#abandonedReloadBtn") && ($("#abandonedReloadBtn").onclick = loadAbandoned);

async function loadReviews() {
  const tbody = $("#reviewRows");
  tbody.innerHTML = `<tr><td colspan="7" style="color:var(--muted)">Loading…</td></tr>`;
  const { data, error } = await db.from("reviews").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) { tbody.innerHTML = `<tr><td colspan="7" style="color:var(--muted)">Could not load reviews: ${esc(error.message)}</td></tr>`; return; }
  const rows = data || [];
  $("#reviewsSub").textContent = `${rows.filter(r => !r.approved).length} waiting approval of ${rows.length} reviews.`;
  tbody.innerHTML = rows.length ? rows.map(r => `<tr>
    <td><b>${esc(r.product_name || "—")}</b></td><td>${esc(r.name)}</td>
    <td>${"★".repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))}</td>
    <td>${esc(r.comment || "—")}</td>
    <td>${r.created_at ? new Date(r.created_at).toLocaleDateString("en-BD", { dateStyle: "medium" }) : "—"}</td>
    <td>${r.approved ? '<span class="pay-pill paid">Approved</span>' : '<span class="pay-pill pending">Pending</span>'}</td>
    <td><div style="display:flex;gap:6px;flex-wrap:wrap">
      ${r.approved ? `<button type="button" class="btn btn-ghost" data-review-hide="${esc(r.id)}">Hide</button>`
                   : `<button type="button" class="btn btn-primary" data-review-approve="${esc(r.id)}">Approve</button>`}
      <button type="button" class="btn btn-ghost" data-review-delete="${esc(r.id)}">Delete</button>
    </div></td></tr>`).join("") : `<tr><td colspan="7" style="color:var(--muted)">No reviews yet.</td></tr>`;
  const act = async (id, patch, msg) => {
    const q = patch === null ? db.from("reviews").delete().eq("id", id)
                             : db.from("reviews").update(patch).eq("id", id);
    const { error } = await q;
    toast(error ? "Failed: " + error.message : msg, !!error);
    if (!error) loadReviews();
  };
  tbody.querySelectorAll("[data-review-approve]").forEach(b => b.onclick = () => act(b.dataset.reviewApprove, { approved: true }, "Review approved."));
  tbody.querySelectorAll("[data-review-hide]").forEach(b => b.onclick = () => act(b.dataset.reviewHide, { approved: false }, "Review hidden."));
  tbody.querySelectorAll("[data-review-delete]").forEach(b => b.onclick = () => { if (confirm("Delete this review?")) act(b.dataset.reviewDelete, null, "Review deleted."); });
}
$("#reviewsReloadBtn") && ($("#reviewsReloadBtn").onclick = loadReviews);

/* ---------------- Phase 5: Agent targets, call log, backup, serial quick search ----------------
   Team targets and call tracking only (per owner instruction).
   Tables: agent_targets(staff_name, month, target_orders, target_sales)
           call_logs(staff_name, log_date, total_calls, connected, ordered, already_ordered, note)
   "Ordered" (Confirmed) and "Already Ordered" are always kept separate. */
const p5DateStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const p5CsvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
function p5Download(name, text, type = "text/csv;charset=utf-8") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
function p5Banner(id, msg) {
  const b = $(id); if (!b) return;
  b.textContent = msg || "";
  b.classList.toggle("show", !!msg);
}
const p5Progress = (done, target) => {
  const t = Number(target || 0);
  if (!t) return `<span style="color:var(--muted)">No target set</span>`;
  const pct = Math.round((Number(done || 0) / t) * 100);
  const width = Math.min(100, Math.max(0, pct));
  return `<span class="pct">${pct}%</span><div class="progress${pct > 100 ? " over" : ""}"><i style="width:${width}%"></i></div>`;
};

/* ----- Agent targets ----- */
let lastTargets = [];
async function loadTargets() {
  const monthEl = $("#tgtMonth");
  if (!monthEl.value) monthEl.value = p5DateStr(new Date()).slice(0, 7);
  const month = monthEl.value; // YYYY-MM
  $("#tgtRows").innerHTML = `<tr><td colspan="8" style="color:var(--muted)">Loading…</td></tr>`;
  p5Banner("#tgtBanner", "");
  await loadStaff();
  const [y, m] = month.split("-").map(Number);
  const from = new Date(y, m - 1, 1), to = new Date(y, m, 1);
  const [tRes, oRes] = await Promise.all([
    db.from("agent_targets").select("*").eq("month", month),
    db.from("orders").select(erpColsOk ? ERP_COLS : BASE_COLS)
      .gte("created_at", from.toISOString()).lt("created_at", to.toISOString())
      .order("created_at", { ascending: false }).limit(5000),
  ]);
  if (tRes.error) p5Banner("#tgtBanner", "Targets table is not available yet (" + tRes.error.message + "). Run the ERP SQL migration (agent_targets) in Supabase — achievement below still shows.");
  const targets = tRes.data || [];
  const ordersInMonth = (oRes.data || []).filter(o => !o.deleted_at);
  const byStaff = new Map();
  const ensure = name => {
    if (!byStaff.has(name)) byStaff.set(name, { staff: name, targetId: null, targetOrders: 0, targetSales: 0,
      ordered: 0, alreadyOrdered: 0, delivered: 0, sales: 0 });
    return byStaff.get(name);
  };
  staffRows.filter(st => st.active !== false).forEach(st => ensure(staffLabel(st)));
  for (const t of targets) {
    const r = ensure((t.staff_name || "").trim() || "Unknown");
    r.targetId = t.id ?? null;
    r.targetOrders = Number(t.target_orders || 0);
    r.targetSales = Number(t.target_sales || 0);
  }
  for (const o of ordersInMonth) {
    const name = (o.assigned_to || "").trim();
    if (!name) continue;
    const r = ensure(name);
    if (o.sub_status === "Already Ordered") r.alreadyOrdered++;
    else if (o.status === "confirmed") r.ordered++; // Ordered = Confirmed only
    if (o.status === "delivered") r.delivered++;
    if (!["cancelled", "returned", "refunded"].includes(o.status)) r.sales += Number(o.total || 0);
  }
  lastTargets = [...byStaff.values()].sort((a, b) => a.staff.localeCompare(b.staff));
  const monthLabel = from.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  $("#tgtSub").textContent = `${monthLabel} · ${lastTargets.length} staff · ${ordersInMonth.length} orders assigned in month`;
  const dis = isAgent() ? "disabled" : "";
  $("#tgtRows").innerHTML = lastTargets.length ? lastTargets.map((r, i) => `<tr>
    <td><b>${esc(r.staff)}</b>${r.alreadyOrdered ? `<span class="small" style="display:block">Already Ordered: ${r.alreadyOrdered} (separate)</span>` : ""}</td>
    <td><input class="mini-input" type="number" min="0" data-tgt-orders="${i}" value="${r.targetOrders || ""}" placeholder="0" ${dis} aria-label="Target orders for ${esc(r.staff)}"></td>
    <td><b>${r.ordered}</b></td>
    <td>${p5Progress(r.ordered, r.targetOrders)}</td>
    <td><input class="mini-input" type="number" min="0" data-tgt-sales="${i}" value="${r.targetSales || ""}" placeholder="0" ${dis} aria-label="Target sales for ${esc(r.staff)}"></td>
    <td><b>${money(r.sales)}</b></td>
    <td>${p5Progress(r.sales, r.targetSales)}</td>
    <td>${r.delivered}</td></tr>`).join("")
    : `<tr><td colspan="8" style="color:var(--muted)">No active staff yet — add staff in Sales Staff List first.</td></tr>`;
  // Live progress preview while typing target values.
  $("#tgtRows").querySelectorAll("[data-tgt-orders],[data-tgt-sales]").forEach(inp =>
    inp.addEventListener("input", () => {
      const i = Number(inp.dataset.tgtOrders ?? inp.dataset.tgtSales);
      const r = lastTargets[i]; if (!r) return;
      if (inp.dataset.tgtOrders !== undefined) r.targetOrders = Number(inp.value) || 0;
      else r.targetSales = Number(inp.value) || 0;
      const tr = inp.closest("tr");
      tr.children[3].innerHTML = p5Progress(r.ordered, r.targetOrders);
      tr.children[6].innerHTML = p5Progress(r.sales, r.targetSales);
    }));
}
$("#tgtReloadBtn") && ($("#tgtReloadBtn").onclick = loadTargets);
$("#tgtMonth") && ($("#tgtMonth").onchange = loadTargets);
$("#tgtSaveBtn") && ($("#tgtSaveBtn").onclick = async () => {
  if (isAgent()) { toast("Only supervisor / admin can edit targets.", true); return; }
  const month = $("#tgtMonth").value;
  if (!month) { toast("Choose a month first.", true); return; }
  const btn = $("#tgtSaveBtn"); btn.disabled = true; btn.textContent = "Saving…";
  let saved = 0, failed = 0, firstErr = "";
  for (const r of lastTargets) {
    const payload = { staff_name: r.staff, month, target_orders: Number(r.targetOrders || 0), target_sales: Number(r.targetSales || 0) };
    const { error } = r.targetId != null
      ? await db.from("agent_targets").update(payload).eq("id", r.targetId)
      : await db.from("agent_targets").insert(payload);
    if (error) { failed++; firstErr = firstErr || error.message; } else saved++;
  }
  btn.disabled = false; btn.textContent = "Save Targets";
  if (failed) toast(`Saved ${saved}, failed ${failed}: ${firstErr}`, true);
  else toast(`Targets saved for ${month}.`);
  loadTargets();
});
$("#tgtExportBtn") && ($("#tgtExportBtn").onclick = () => {
  if (!lastTargets.length) { toast("Load targets first.", true); return; }
  const month = $("#tgtMonth").value;
  const lines = [["Staff", "Month", "Target Orders", "Ordered (Confirmed)", "Already Ordered", "Orders %", "Target Sales", "Sales", "Sales %", "Delivered"].map(p5CsvCell).join(",")];
  for (const r of lastTargets) lines.push([r.staff, month, r.targetOrders, r.ordered, r.alreadyOrdered,
    r.targetOrders ? Math.round(r.ordered / r.targetOrders * 100) + "%" : "",
    r.targetSales, r.sales, r.targetSales ? Math.round(r.sales / r.targetSales * 100) + "%" : "", r.delivered].map(p5CsvCell).join(","));
  p5Download(`gadgethobe-agent-targets-${month}.csv`, "\ufeff" + lines.join("\r\n"));
  toast("Targets exported.");
});

/* ----- Call log ----- */
let lastCallLogs = [];
let clImportRows = [];
function fillCallStaffSelects() {
  const names = [...new Set([
    ...staffRows.filter(st => st.active !== false).map(staffLabel),
    ...staffNames,
  ])].sort();
  const staffSel = $("#clStaff"), filterSel = $("#clStaffFilter");
  if (staffSel) {
    const cur = staffSel.value;
    staffSel.innerHTML = '<option value="">Select staff</option>' +
      names.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  }
  if (filterSel) {
    const cur = filterSel.value;
    filterSel.innerHTML = '<option value="">All staff</option>' +
      names.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
  }
}
async function loadCallLog() {
  p5Banner("#clBanner", "");
  if (!$("#clDate").value) $("#clDate").value = p5DateStr(new Date());
  if (!$("#clFrom").value || !$("#clTo").value) {
    const now = new Date(), from = new Date(now); from.setDate(from.getDate() - 29);
    $("#clFrom").value = p5DateStr(from); $("#clTo").value = p5DateStr(now);
  }
  await loadStaff();
  fillCallStaffSelects();
  let q = db.from("call_logs").select("*").order("log_date", { ascending: false }).limit(2000);
  if ($("#clFrom").value) q = q.gte("log_date", $("#clFrom").value);
  if ($("#clTo").value) q = q.lte("log_date", $("#clTo").value);
  if ($("#clStaffFilter").value) q = q.eq("staff_name", $("#clStaffFilter").value);
  const { data, error } = await q;
  if (error) {
    p5Banner("#clBanner", "Call log table is not available yet (" + error.message + "). Run the ERP SQL migration (call_logs) in Supabase.");
    lastCallLogs = [];
  } else lastCallLogs = data || [];
  renderCallLog();
}
function renderCallLog() {
  const rows = lastCallLogs;
  const totals = rows.reduce((a, r) => ({
    calls: a.calls + Number(r.total_calls || 0), connected: a.connected + Number(r.connected || 0),
    ordered: a.ordered + Number(r.ordered || 0), already: a.already + Number(r.already_ordered || 0),
  }), { calls: 0, connected: 0, ordered: 0, already: 0 });
  $("#clSub").textContent = `${rows.length} log entries · benchmark 90–100 calls/day`;
  $("#clTotals").textContent = rows.length
    ? `Totals in filter: ${totals.calls} calls · ${totals.connected} connected · ${totals.ordered} Ordered (Confirmed) · ${totals.already} Already Ordered (separate) · conversion ${totals.connected ? Math.round(totals.ordered / totals.connected * 100) : 0}% of connected.`
    : "No call logs in this filter yet.";
  // Per-agent summary
  const byStaff = new Map();
  for (const r of rows) {
    const name = (r.staff_name || "").trim() || "Unknown";
    if (!byStaff.has(name)) byStaff.set(name, { staff: name, days: new Set(), calls: 0, connected: 0, ordered: 0, already: 0 });
    const s = byStaff.get(name);
    s.days.add(String(r.log_date || "").slice(0, 10));
    s.calls += Number(r.total_calls || 0); s.connected += Number(r.connected || 0);
    s.ordered += Number(r.ordered || 0); s.already += Number(r.already_ordered || 0);
  }
  const summary = [...byStaff.values()].sort((a, b) => b.calls - a.calls);
  $("#clSummaryRows").innerHTML = summary.length ? summary.map(s => {
    const days = Math.max(1, s.days.size);
    const avg = Math.round(s.calls / days);
    const bench = avg >= 100 ? '<span class="tag tag-delivered">Above 100 ✓</span>'
      : avg >= 90 ? '<span class="tag tag-delivered">Within 90–100 ✓</span>'
      : '<span class="tag tag-cancelled">Below 90</span>';
    const conv = s.connected ? Math.round(s.ordered / s.connected * 100) + "%" : "—";
    return `<tr><td><b>${esc(s.staff)}</b></td><td>${days}</td><td>${s.calls}</td><td><b>${avg}</b></td>
      <td>${bench}</td><td>${s.connected}</td><td>${s.ordered}</td><td>${s.already}</td><td><b>${conv}</b></td></tr>`;
  }).join("") : `<tr><td colspan="9" style="color:var(--muted)">No call logs in this filter yet.</td></tr>`;
  // Entry list
  $("#clRows").innerHTML = rows.length ? rows.map(r => `<tr>
    <td>${esc(String(r.log_date || "").slice(0, 10))}</td><td><b>${esc(r.staff_name)}</b></td>
    <td>${Number(r.total_calls || 0)}</td><td>${Number(r.connected || 0)}</td>
    <td>${Number(r.ordered || 0)}</td><td>${Number(r.already_ordered || 0)}</td>
    <td>${esc(r.note || "—")}</td>
    <td>${isAgent() || r.id == null ? "" : `<button type="button" class="btn btn-ghost" data-cl-del="${esc(r.id)}">Delete</button>`}</td></tr>`).join("")
    : `<tr><td colspan="8" style="color:var(--muted)">No call logs in this filter yet.</td></tr>`;
  $("#clRows").querySelectorAll("[data-cl-del]").forEach(b => b.onclick = async () => {
    if (!await confirmDialog("Delete this call log entry?")) return;
    const { error } = await db.from("call_logs").delete().eq("id", b.dataset.clDel);
    if (error) { toast("Delete failed: " + error.message, true); return; }
    toast("Call log deleted.");
    loadCallLog();
  });
}
$("#clReloadBtn") && ($("#clReloadBtn").onclick = loadCallLog);
$("#clFilterBtn") && ($("#clFilterBtn").onclick = loadCallLog);
$("#clSaveBtn") && ($("#clSaveBtn").onclick = async () => {
  const payload = {
    staff_name: $("#clStaff").value,
    log_date: $("#clDate").value,
    total_calls: Math.max(0, Number($("#clTotal").value) || 0),
    connected: Math.max(0, Number($("#clConnected").value) || 0),
    ordered: Math.max(0, Number($("#clOrdered").value) || 0),
    already_ordered: Math.max(0, Number($("#clAlready").value) || 0),
    note: $("#clNote").value.trim() || null,
  };
  if (!payload.staff_name) { toast("Select staff first.", true); return; }
  if (!payload.log_date) { toast("Select a date.", true); return; }
  if (payload.connected > payload.total_calls) { toast("Connected cannot be more than total calls.", true); return; }
  const btn = $("#clSaveBtn"); btn.disabled = true;
  const { error } = await db.from("call_logs").insert(payload);
  btn.disabled = false;
  if (error) { toast("Call log save failed: " + error.message, true); return; }
  toast(`Call log saved for ${payload.staff_name}.`);
  ["clTotal", "clConnected", "clNote"].forEach(id => $("#" + id).value = "");
  $("#clOrdered").value = "0"; $("#clAlready").value = "0";
  loadCallLog();
});
$("#clExportBtn") && ($("#clExportBtn").onclick = () => {
  if (!lastCallLogs.length) { toast("No call logs to export in this filter.", true); return; }
  const lines = [["Staff", "Date", "Total Calls", "Connected", "Ordered (Confirmed)", "Already Ordered", "Note"].map(p5CsvCell).join(",")];
  for (const r of lastCallLogs) lines.push([r.staff_name, String(r.log_date || "").slice(0, 10),
    r.total_calls, r.connected, r.ordered, r.already_ordered, r.note || ""].map(p5CsvCell).join(","));
  p5Download(`gadgethobe-call-log-${p5DateStr(new Date())}.csv`, "\ufeff" + lines.join("\r\n"));
  toast("Call log exported.");
});
/* CSV import with preview */
function parseCsvLine(line) {
  const out = []; let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}
function normalizeImportDate(v) {
  const s = String(v || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); // DD/MM/YYYY
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
function previewCallImport() {
  const text = $("#clImportText").value.trim();
  clImportRows = [];
  $("#clImportBtn").classList.add("hidden");
  if (!text) { $("#clImportPreview").innerHTML = `<p style="color:var(--muted);margin:0">Paste CSV or choose a file first.</p>`; return; }
  const errors = [];
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((line, idx) => {
    const cells = parseCsvLine(line);
    if (idx === 0 && /staff|name/i.test(cells[0]) && /date/i.test(cells[1] || "")) return; // header
    const [staff, dateRaw, total, connected, ordered, already, note] = cells;
    const logDate = normalizeImportDate(dateRaw);
    if (!staff || !logDate) { errors.push(`Line ${idx + 1}: staff and a valid date (YYYY-MM-DD) are required.`); return; }
    const row = {
      staff_name: staff, log_date: logDate,
      total_calls: Math.max(0, Number(total) || 0),
      connected: Math.max(0, Number(connected) || 0),
      ordered: Math.max(0, Number(ordered) || 0),
      already_ordered: Math.max(0, Number(already) || 0),
      note: note || null,
    };
    if (row.connected > row.total_calls) errors.push(`Line ${idx + 1} (${staff}): connected is more than total calls.`);
    clImportRows.push(row);
  });
  $("#clImportPreview").innerHTML =
    (errors.length ? `<p style="color:var(--red);margin:0 0 10px">${errors.map(esc).join("<br>")}</p>` : "") +
    (clImportRows.length ? `<div class="table-scroll"><table class="simple" aria-label="Import preview"><thead><tr>
      <th>Staff</th><th>Date</th><th>Total</th><th>Connected</th><th>Ordered</th><th>Already Ordered</th><th>Note</th></tr></thead>
      <tbody>${clImportRows.map(r => `<tr><td><b>${esc(r.staff_name)}</b></td><td>${esc(r.log_date)}</td>
        <td>${r.total_calls}</td><td>${r.connected}</td><td>${r.ordered}</td><td>${r.already_ordered}</td>
        <td>${esc(r.note || "—")}</td></tr>`).join("")}</tbody></table></div>
      <p style="color:var(--muted);margin:10px 0 0">${clImportRows.length} row(s) ready. Check them, then click “Import Previewed Rows”.</p>`
      : `<p style="color:var(--muted);margin:0">No valid rows found.</p>`);
  if (clImportRows.length && !errors.length) $("#clImportBtn").classList.remove("hidden");
}
$("#clPreviewBtn") && ($("#clPreviewBtn").onclick = previewCallImport);
$("#clImportFile") && ($("#clImportFile").onchange = async e => {
  const f = e.target.files?.[0]; if (!f) return;
  $("#clImportText").value = await f.text();
  previewCallImport();
});
$("#clImportBtn") && ($("#clImportBtn").onclick = async () => {
  if (!clImportRows.length) { toast("Preview the CSV first.", true); return; }
  if (!await confirmDialog(`Import ${clImportRows.length} call log row(s)?`)) return;
  const btn = $("#clImportBtn"); btn.disabled = true; btn.textContent = "Importing…";
  const { error } = await db.from("call_logs").insert(clImportRows);
  btn.disabled = false; btn.textContent = "Import Previewed Rows";
  if (error) { toast("Import failed: " + error.message, true); return; }
  toast(`${clImportRows.length} call log row(s) imported.`);
  clImportRows = [];
  $("#clImportText").value = ""; $("#clImportFile").value = "";
  $("#clImportPreview").innerHTML = ""; $("#clImportBtn").classList.add("hidden");
  loadCallLog();
});

/* ----- Backup export (supervisor / admin) ----- */
async function exportBackup() {
  if (isAgent()) { toast("Backup export is for supervisor / admin only.", true); return; }
  toast("Preparing backup…");
  const grab = async (table, cols = "*", limit = 5000) => {
    try {
      const { data, error } = await db.from(table).select(cols)
        .order("created_at", { ascending: false }).limit(limit);
      return error ? { error: error.message, rows: [] } : { rows: data || [] };
    } catch (e) { return { error: e.message, rows: [] }; }
  };
  const [ordersB, staffB, couponsB, targetsB, callsB] = await Promise.all([
    grab("orders", erpColsOk ? ERP_COLS : BASE_COLS),
    grab("staff"), grab("coupons"), grab("agent_targets"), grab("call_logs"),
  ]);
  const backup = {
    app: "Gadgethobe ERP backup",
    exported_at: new Date().toISOString(),
    exported_by: user?.email || null,
    note: "Orders are capped at the latest 5000 rows.",
    counts: { orders: ordersB.rows.length, staff: staffB.rows.length, coupons: couponsB.rows.length,
      agent_targets: targetsB.rows.length, call_logs: callsB.rows.length },
    errors: { orders: ordersB.error || null, staff: staffB.error || null, coupons: couponsB.error || null,
      agent_targets: targetsB.error || null, call_logs: callsB.error || null },
    orders: ordersB.rows, staff: staffB.rows, coupons: couponsB.rows,
    agent_targets: targetsB.rows, call_logs: callsB.rows,
  };
  p5Download(`gadgethobe-erp-backup-${p5DateStr(new Date())}.json`,
    JSON.stringify(backup, null, 2), "application/json;charset=utf-8");
  toast(`Backup downloaded: ${backup.counts.orders} orders, ${backup.counts.staff} staff, ${backup.counts.coupons} coupons.`);
}

/* ----- Barcode / serial quick search (scanner types + Enter) ----- */
function quickSerialSearch() {
  const v = $("#quickSerial").value.trim();
  $("#fSerial").value = v;
  extraFilter = null; page = 1;
  showView("list");
  loadCounts(); loadOrders();
  if (v) toast(`Searching serial: ${v}`);
}
$("#quickSerialBtn") && ($("#quickSerialBtn").onclick = quickSerialSearch);
$("#quickSerial") && ($("#quickSerial").addEventListener("keydown", e => {
  if (e.key === "Enter") { e.preventDefault(); quickSerialSearch(); }
}));
