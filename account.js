import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const C = window.GADGETHOBE_CONFIG || {};
const db = C.supabaseUrl && C.supabaseAnonKey ? createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const slugify = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
let mode = "signin", user = null;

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

function orderHTML(o) {
  const items = Array.isArray(o.items) ? o.items : [];
  const date = o.created_at ? new Date(o.created_at).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" }) : "";
  return `<article class="order-card">
    <div class="order-head"><b>${esc(o.order_number)}</b><span class="order-status status-${esc(o.status)}">${esc(o.status)}</span></div>
    <p class="order-meta">${esc(date)} · ${esc(o.customer_name || "")} · ${esc(o.phone || "")}</p>
    <ul class="order-items">${items.map(i => `<li>${esc(i.product_name || i.name || "Item")} × ${esc(i.quantity || 1)} — ${money(i.line_total ?? (Number(i.unit_price || 0) * Number(i.quantity || 1)))}</li>`).join("")}</ul>
    <div class="order-totals">
      <span>Subtotal <b>${money(o.subtotal ?? o.total)}</b></span>
      <span>Delivery (${o.delivery_area === "outside" ? "Outside Dhaka" : "Inside Dhaka"}) <b>${money(o.delivery_charge)}</b></span>
      <span>Total (COD) <b>${money(o.total)}</b></span>
    </div>
    ${o.address ? `<p class="order-meta">Deliver to: ${esc(o.address)}</p>` : ""}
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

$("#trackForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget), msg = $("#trackMessage"), out = $("#trackResult");
  msg.textContent = ""; out.innerHTML = "";
  if (!db) { msg.textContent = "Tracking is temporarily unavailable."; return; }
  const { data, error } = await db.rpc("guest_order_lookup", {
    p_order_number: String(f.get("order_number") || "").trim().toUpperCase(),
    p_phone: String(f.get("phone") || "").trim()
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    msg.textContent = "No order found with that number + phone. Please check both, or WhatsApp 01948-807716.";
    return;
  }
  out.innerHTML = orderHTML(row);
});

async function refresh() {
  if (!db) return;
  const { data: { session } } = await db.auth.getSession();
  user = session?.user || null;
  if (!user) return;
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
if (db) db.auth.onAuthStateChange(() => refresh());
refresh();
