import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const C = window.GADGETHOBE_CONFIG || {};
const db = C.supabaseUrl && C.supabaseAnonKey ? createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const slugify = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
let mode = "signin", user = null;
const STATUS_LABEL = {
  "payment-received": "Payment Received · পেমেন্ট পাওয়া গেছে",
  pending: "Payment Pending · পেমেন্ট বাকি",
  cancelled: "Cancelled · বাতিল",
  shipped: "Delivery in Progress · ডেলিভারি চলছে",
  "product-in-shop": "Product in Shop · পণ্য দোকানে আছে",
  confirmed: "Confirmed Order · অর্ডার নিশ্চিত",
  "refund-request": "Refund Request · রিফান্ডের অনুরোধ",
  "pending-refund": "Pending Refund · রিফান্ড প্রক্রিয়াধীন",
  "non-refundable": "Non Refundable · রিফান্ডযোগ্য নয়",
  refunded: "Refunded · রিফান্ড হয়েছে",
  returned: "Returned · ফেরত এসেছে",
  delivered: "Delivered · ডেলিভারি সম্পন্ন",
  processing: "Processing · প্রক্রিয়াধীন",
};
const statusLabel = s => STATUS_LABEL[s] || s || "";

function setMode(m) {
  mode = m;
  $("#tabSignin").classList.toggle("active", m === "signin");
  $("#tabSignup").classList.toggle("active", m === "signup");
  $("#tabMagic").classList.toggle("active", m === "magic");
  $("#nameField").hidden = m !== "signup";
  $("#passwordField").hidden = m === "magic";
  $("#authSubmit").textContent = m === "signin" ? "Sign in" : m === "signup" ? "Create account" : "Email me a sign-in link";
  $("#accountTitle").textContent = m === "signup" ? "Create your account" : "Sign in";
  $("#authMessage").textContent = "";
}
$("#tabSignin").onclick = () => setMode("signin");
$("#tabSignup").onclick = () => setMode("signup");
$("#tabMagic").onclick = () => setMode("magic");

$("#authForm").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#authMessage"); msg.textContent = "";
  if (!db) { msg.textContent = "Account service is temporarily unavailable."; return; }
  const f = new FormData(e.currentTarget);
  const email = String(f.get("email") || "").trim();
  const btn = $("#authSubmit"); btn.disabled = true;
  try {
    if (mode === "magic") {
      const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + "/account" } });
      if (error) throw error;
      msg.style.color = "#477f1b";
      msg.textContent = "Check your email — we sent you a sign-in link.";
    } else if (mode === "signup") {
      const { data, error } = await db.auth.signUp({
        email, password: String(f.get("password") || ""),
        options: { data: { full_name: String(f.get("full_name") || "").trim() }, emailRedirectTo: location.origin + "/account" }
      });
      if (error) throw error;
      msg.style.color = "#477f1b";
      msg.textContent = data.session ? "Account created — welcome to Gadgethobe!" :
        "Account created. Please check your email to confirm, then sign in.";
      if (data.session) await refresh();
    } else {
      const { error } = await db.auth.signInWithPassword({ email, password: String(f.get("password") || "") });
      if (error) throw error;
      await refresh();
    }
  } catch (err) { msg.style.color = ""; msg.textContent = err.message || "Something went wrong. Please try again."; }
  finally { btn.disabled = false; }
});

$("#forgotBtn").onclick = async () => {
  const email = document.querySelector('#authForm [name="email"]').value.trim();
  const msg = $("#authMessage");
  if (!email) { msg.textContent = "Enter your email above first, then tap Forgot password."; return; }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/account" });
  msg.style.color = error ? "" : "#477f1b";
  msg.textContent = error ? error.message : "Password reset link sent — check your email.";
};

$("#signOutBtn").onclick = async () => { await db.auth.signOut(); location.reload(); };


function computeDueBreakdown(o) {
  const subtotal = Number(o.subtotal ?? o.total ?? 0) || 0;
  const delivery = Number(o.delivery_charge ?? (o.delivery_area === "outside" ? 100 : 60)) || 0;
  const discount = Number(o.discount || 0) || 0;
  const isOutside = String(o.delivery_area || "").toLowerCase() === "outside";
  const baseTotal = Math.max(0, subtotal - discount + delivery);
  const paid = o.total_paid != null ? Math.max(0, Number(o.total_paid) || 0) : 0;
  const baseDue = Math.max(0, baseTotal - paid);
  // Outside Dhaka courier COD / condition charge is 1% of the cash-on-delivery due amount
  const codCharge = isOutside && baseDue > 0 ? Math.round(baseDue * 0.01) : 0;
  const serverTotal = Number(o.total || baseTotal);
  const finalDue = isOutside ? baseDue + codCharge : Math.max(0, serverTotal - paid);
  return { subtotal, delivery, discount, isOutside, baseTotal, paid, codCharge, finalDue };
}

function bentoSegmentsHTML(status) {
  const s = String(status || "").toLowerCase();
  if (/cancel|return|fail/.test(s)) {
    return `<div class="track-cancelled-banner">This order has been cancelled or returned. Contact WhatsApp 01948-807716 if you need help.</div>`;
  }
  let activeStep = 1;
  if (/deliver|complete/.test(s)) activeStep = 4;
  else if (/ship|dispatch|transit|courier|picked/.test(s)) activeStep = 3;
  else if (/confirm|process|pack|ready/.test(s)) activeStep = 2;
  const labels = ["Placed", "Confirmed", "On the Way", "Delivered"];
  return `<div class="bento-segments" aria-label="Order progress">${labels.map((label, idx) => {
    const n = idx + 1;
    const cls = n < activeStep ? "done" : (n === activeStep ? "active" : "");
    return `<div class="seg ${cls}">${label}${n < activeStep ? " ✓" : ""}</div>`;
  }).join("")}</div>`;
}

function orderHTML(o, history = null) {
  const items = Array.isArray(o.items) ? o.items : [];
  const date = o.created_at ? new Date(o.created_at).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" }) : "";
  const b = computeDueBreakdown(o);
  const showHistory = Array.isArray(history) && history.length > 0;
  return `<article class="bento-order">
    <div class="bento-top">
      <div class="bento-hero">
        <div>
          <div class="bento-eyebrow">${esc(o.order_number)}</div>
          <h3 class="bento-status-title">${esc(statusLabel(o.status))}</h3>
          <p class="bento-date">${esc(date)}</p>
        </div>
        <div class="bento-amount">
          <small>${b.isOutside ? "Total Due (incl. 1% COD charge)" : "Cash on Delivery Due"}</small>
          <b>${money(b.finalDue)}</b>
        </div>
      </div>

      <div class="bento-info">
        <div class="bento-kv"><small>Recipient</small><b>${esc(o.customer_name || "Customer")}${o.phone ? " · " + esc(o.phone) : ""}</b></div>
        <div class="bento-kv"><small>Delivery Zone</small><b>${b.isOutside ? "Outside Dhaka" : "Inside Dhaka"} (${money(b.delivery)})</b></div>
        ${o.address ? `<div class="bento-kv"><small>Delivery Address</small><b>${esc(o.address)}</b></div>` : ""}
        ${o.courier ? `<div class="bento-kv"><small>Courier</small><b>${esc(o.courier)}${o.courier_status ? " · " + esc(o.courier_status) : ""}${o.consignment_id ? " · " + esc(o.consignment_id) : ""}</b></div>` : ""}
        ${o.consignment_id && /pathao/i.test(o.courier || "") ? `<a class="inline-link bento-track-link" target="_blank" rel="noopener noreferrer" href="https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(o.consignment_id)}&phone=${encodeURIComponent(o.phone || "")}">Track on Pathao →</a>` : ""}
      </div>
    </div>

    ${bentoSegmentsHTML(o.status)}

    <div class="bento-card">
      <h4>Order Items &amp; Payment Summary</h4>
      <div class="bento-items">
        ${items.map(i => `<div class="bento-item"><span>${esc(i.product_name || i.name || "Item")} × ${esc(i.quantity || 1)}</span><b>${money(i.line_total ?? (Number(i.unit_price || 0) * Number(i.quantity || 1)))}</b></div>`).join("")}
      </div>
      <div class="bento-summary">
        <div class="bento-sum-row"><span>Subtotal</span><b>${money(b.subtotal)}</b></div>
        ${b.discount > 0 ? `<div class="bento-sum-row discount"><span>Coupon discount${o.coupon ? " (" + esc(o.coupon) + ")" : ""}</span><b>− ${money(b.discount)}</b></div>` : ""}
        <div class="bento-sum-row"><span>Delivery (${b.isOutside ? "Outside Dhaka" : "Inside Dhaka"})</span><b>${money(b.delivery)}</b></div>
        ${b.paid > 0 ? `<div class="bento-sum-row paid"><span>Advance paid</span><b>− ${money(b.paid)}</b></div>` : ""}
        ${b.isOutside ? `<div class="bento-sum-row cod"><span>Courier condition charge (1% COD)</span><b>+ ${money(b.codCharge)}</b></div>` : ""}
        <div class="bento-sum-row total"><span>Total Due (COD)</span><b>${money(b.finalDue)}</b></div>
      </div>
      ${showHistory ? `
        <div class="bento-updates">
          <h4>Order Updates</h4>
          ${history.map((h, idx) => `<div class="bento-upd ${idx === 0 ? "latest" : ""}">
            <span class="bento-dot"></span>
            <div class="bento-upd-body">
              <b>${esc(statusLabel(h.status))}${h.sub_status ? " · " + esc(h.sub_status) : ""}</b>
              ${h.note ? `<p>${esc(h.note)}</p>` : ""}
            </div>
            <small>${esc(new Date(h.created_at).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" }))}</small>
          </div>`).join("")}
        </div>` : ""}
    </div>
  </article>`;
}

async function loadMyOrders() {
  const box = $("#myOrders");
  const { data, error } = await db.rpc("get_my_orders");
  if (error) {
    box.innerHTML = `<p class="empty-state">Your orders will appear here once order sync is switched on. Meanwhile, track any order below with its order number + phone, or WhatsApp 01948-807716.</p>`;
    return;
  }
  box.innerHTML = data?.length ? data.map(orderHTML).join("") :
    `<p class="empty-state">No orders yet with this email. Orders placed with the same email at checkout will show here.</p>`;
}

async function loadWishlist() {
  const box = $("#accountWishlist");
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem("gh-wishlist") || "[]").map(String); } catch (_) {}
  if (!ids.length) return;
  const { data } = await db.from("products").select("id,name,price,stock").in("id", ids.filter(id => /^[0-9a-f-]{36}$/i.test(id)));
  if (!data?.length) { box.innerHTML = `<p class="empty-state">${ids.length} item(s) saved on this device — <a class="inline-link" href="/#wishSection">view wishlist</a></p>`; return; }
  box.innerHTML = data.map(p => `<p class="wish-line"><a class="inline-link" href="/product/${slugify(p.name)}">${esc(p.name)}</a> — ${money(p.price)} ${Number(p.stock) > 0 ? "" : "(out of stock)"}</p>`).join("");
}

$("#profileForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const profile = {
    full_name: String(f.get("full_name") || "").trim(),
    phone: String(f.get("phone") || "").trim(),
    address: String(f.get("address") || "").trim(),
    delivery_area: String(f.get("delivery_area") || "inside")
  };
  localStorage.setItem("gh-profile", JSON.stringify({ name: profile.full_name, phone: profile.phone, address: profile.address, email: user?.email || "" }));
  localStorage.setItem("gh-area", profile.delivery_area);
  const { error } = await db.auth.updateUser({ data: profile });
  const msg = $("#profileMessage");
  msg.style.color = error ? "" : "#477f1b";
  msg.textContent = error ? error.message : "Saved — checkout will prefill these details.";
});

// Turnstile widget for guest tracking (only when a site key is configured).
const TURNSTILE_SITE_KEY = String(C.turnstileSiteKey || "").trim();
if (TURNSTILE_SITE_KEY) {
  const slot = $("#turnstileTrack");
  if (slot) {
    slot.hidden = false;
    const widget = document.createElement("div");
    widget.className = "cf-turnstile";
    widget.setAttribute("data-sitekey", TURNSTILE_SITE_KEY);
    widget.setAttribute("data-theme", "light");
    slot.appendChild(widget);
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true; script.defer = true;
    document.head.appendChild(script);
  }
}

$("#trackForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget), msg = $("#trackMessage"), out = $("#trackResult");
  msg.textContent = ""; out.innerHTML = "";
  let orderNumber = String(f.get("order_number") || "").trim().toUpperCase().replace(/\s+/g, "");
  if (/^GH[DO][A-Z0-9]{4,}$/.test(orderNumber)) orderNumber = orderNumber.slice(0,3) + "-" + orderNumber.slice(3);
  const phone = String(f.get("phone") || "").trim();
  const turnstileToken = String(f.get("cf-turnstile-response") || "").trim();
  if (TURNSTILE_SITE_KEY && !turnstileToken) { msg.textContent = "Please complete the security check, then tap Track order again."; return; }
  // Preferred: /api/track (status + timeline + courier + due)
  try {
    const res = await fetch("/api/track", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ order_number: orderNumber, phone, turnstile_token: turnstileToken }),
    });
    const data = await res.json().catch(() => ({}));
    try { window.turnstile?.reset(); } catch (_) {}
    if (res.status === 403) { msg.textContent = data.error || "Security check failed. Please try again."; return; }
    if (data.ok && data.order) {
      const hist = Array.isArray(data.history) ? data.history : [];
      out.innerHTML = orderHTML(data.order, hist);
      return;
    }
    if (res.status === 404) { msg.textContent = "No order found with that number + phone. Please check both, or WhatsApp 01948-807716."; return; }
    // configured:false / other -> fall through to RPC fallback
  } catch (_) { /* fall through */ }
  if (!db) { msg.textContent = "Tracking is temporarily unavailable."; return; }
  const { data, error } = await db.rpc("guest_order_lookup", {
    p_order_number: orderNumber, p_phone: phone
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    msg.textContent = "No order found with that number + phone. Please check both, or WhatsApp 01948-807716.";
    return;
  }
  out.innerHTML = orderHTML(row);
});

let pendingMfaFactorId = null;
async function verifiedTotpFactor() {
  try {
    const { data: factors } = await db.auth.mfa.listFactors();
    return (factors?.totp || []).find(f => f.status === "verified") || (factors?.all || []).find(f => f.status === "verified") || null;
  } catch (_) { return null; }
}
async function verifyTotp(factorId, code) {
  const { data: challenge, error: chError } = await db.auth.mfa.challenge({ factorId });
  if (chError) return chError;
  const { error } = await db.auth.mfa.verify({ factorId, challengeId: challenge.id, code: String(code || "").trim() });
  return error || null;
}
async function mfaGate() {
  try {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    if (data.currentLevel === "aal1" && data.nextLevel === "aal2") {
      const factor = await verifiedTotpFactor();
      if (!factor) return false;
      pendingMfaFactorId = factor.id;
      $("#authCard").hidden = true;
      $("#profileCard").hidden = true;
      $("#mfaCard").hidden = false;
      $("#accountTitle").textContent = "Two-factor authentication";
      $("#mfaCode").focus();
      return true;
    }
  } catch (_) {}
  return false;
}
$("#mfaForm").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#mfaSubmit"); btn.disabled = true;
  const error = await verifyTotp(pendingMfaFactorId, $("#mfaCode").value);
  btn.disabled = false;
  if (error) { $("#mfaMsg").textContent = "That code did not work. Try the current 6-digit code from your authenticator app."; return; }
  pendingMfaFactorId = null;
  $("#mfaCard").hidden = true;
  $("#mfaCode").value = "";
  await refresh();
});
$("#mfaCancel").onclick = async () => { await db.auth.signOut(); location.reload(); };
async function refresh() {
  if (!db) return;
  const { data: { session } } = await db.auth.getSession();
  user = session?.user || null;
  if (!user) return;
  if ($("#recoveryCard").hidden && await mfaGate()) return;
  $("#authCard").hidden = true;
  $("#profileCard").hidden = false;
  const m = user.user_metadata || {};
  $("#accountTitle").textContent = "My account";
  $("#helloName").textContent = m.full_name ? `Hello, ${m.full_name.split(" ")[0]}` : "My account";
  $("#accountEmail").textContent = user.email || "";
  const form = $("#profileForm");
  form.elements.full_name.value = m.full_name || "";
  form.elements.phone.value = m.phone || "";
  form.elements.address.value = m.address || "";
  form.elements.delivery_area.value = m.delivery_area === "outside" ? "outside" : "inside";
  loadMyOrders(); loadWishlist();
}
function showRecovery() {
  $("#authCard").hidden = true;
  $("#profileCard").hidden = true;
  $("#recoveryCard").hidden = false;
  $("#accountTitle").textContent = "Set a new password";
  $("#recNew").focus();
}
$("#recoveryForm").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#recoveryMsg"), next = $("#recNew").value, confirm = $("#recConfirm").value;
  if (next.length < 8) { msg.textContent = "New password must be at least 8 characters."; return; }
  if (next !== confirm) { msg.textContent = "New password and confirmation do not match."; return; }
  const btn = $("#recoverySubmit"); btn.disabled = true;
  const factor = await verifiedTotpFactor();
  if (factor) {
    const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!aal || aal.currentLevel !== "aal2") {
      const code = $("#recCode").value.trim();
      if (!code) {
        $("#recCodeField").hidden = false;
        msg.textContent = "2FA is on for this account — enter the 6-digit code from your authenticator app, then tap Set new password again.";
        btn.disabled = false;
        $("#recCode").focus();
        return;
      }
      const vError = await verifyTotp(factor.id, code);
      if (vError) { msg.textContent = "That authenticator code did not work. Try the current 6-digit code."; btn.disabled = false; return; }
    }
  }
  const { error } = await db.auth.updateUser({ password: next });
  btn.disabled = false;
  if (error) { msg.textContent = error.message || "Could not set the new password. Request a fresh reset link and try again."; return; }
  try { await db.auth.signOut({ scope: "others" }); } catch (_) {}
  $("#recoveryCard").hidden = true;
  history.replaceState(null, "", location.pathname);
  await refresh();
});
if (db) db.auth.onAuthStateChange(event => { if (event === "PASSWORD_RECOVERY") showRecovery(); else refresh(); });
if (/type=recovery/.test(location.hash)) showRecovery();
refresh();
