import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const C = window.GADGETHOBE_CONFIG || {};
const db = C.supabaseUrl && C.supabaseAnonKey ? createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = s => document.querySelector(s);
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// DB status values stay as the existing six; tabs only map labels.
// "Delivery In Progress" is a second label for shipped, "Returned" has no
// DB value yet (count 0 until a returned status exists).
const STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
const STATUS_LABEL = {
  pending: "Payment Pending", confirmed: "Confirmed", processing: "Processing",
  shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned"
};
const TABS = [
  { key: "all", label: "All", status: null },
  { key: "pending", label: "Payment Pending", status: "pending" },
  { key: "confirmed", label: "Confirmed", status: "confirmed" },
  { key: "processing", label: "Processing", status: "processing" },
  { key: "shipped", label: "Shipped", status: "shipped" },
  { key: "delivery", label: "Delivery In Progress", status: "shipped" },
  { key: "delivered", label: "Delivered", status: "delivered" },
  { key: "cancelled", label: "Cancelled", status: "cancelled" },
  { key: "returned", label: "Returned", status: "returned" }
];
const SUB_STATUSES = ["None", "Customer Confirmation", "Delivery Issue", "Duplicate Order",
  "Fake Order", "Network Issue", "No Answer", "Price Issue", "Stock Out", "Test Order"];

let user = null;
let activeTab = TABS[0];
let page = 1, total = 0, currentOrders = [], currentOrder = null;
let erpColumnsReady = true; // false until supabase/erp-order-management.sql is run

const BASE_COLS = "id,order_number,customer_name,phone,address,email,items,subtotal,delivery_area,delivery_charge,total,payment_method,payment_status,status,created_at";
const ERP_COLS = BASE_COLS + ",sub_status,order_notes,assigned_to";

function showSetupBanner() {
  erpColumnsReady = false;
  const b = $("#setupBanner");
  b.innerHTML = "<b>ERP setup needed:</b> sub-status, notes, assigned-to and the timeline " +
    "need a one-time database update. Run <code>supabase/erp-order-management.sql</code> in the " +
    "Supabase SQL Editor, then reload this page. Basic status updates still work meanwhile.";
  b.classList.remove("hidden");
}
const isMissingColumn = e => e && /sub_status|order_notes|assigned_to|order_history|schema cache|does not exist/i.test(e.message || "");

/* ---------- auth (same as admin.js) ---------- */
async function roleCheck() {
  if (!db) { $("#loginMessage").textContent = "Add your Supabase project settings in config.js first."; $("#loginPanel").classList.remove("hidden"); return; }
  const { data: { session } } = await db.auth.getSession();
  if (session) {
    user = session.user;
    const { data } = await db.from("profiles").select("role").eq("id", user.id).single();
    if (data?.role === "admin") { showDashboard(); return; }
    $("#loginMessage").textContent = "This account is not an admin.";
  }
  $("#loginPanel").classList.remove("hidden");
}
function showDashboard() {
  $("#loginPanel").classList.add("hidden");
  $("#dashboard").classList.remove("hidden");
  $("#logout").classList.remove("hidden");
  $("#who").textContent = user?.email || "";
  renderTabs(); loadCounts(); loadOrders();
}
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const { error } = await db.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  if (error) { $("#loginMessage").textContent = error.message; return; }
  await roleCheck();
});
$("#logout").onclick = async () => { await db.auth.signOut(); location.reload(); };

/* ---------- tabs + counts ---------- */
function renderTabs(counts = {}) {
  $("#statusTabs").innerHTML = TABS.map(t =>
    `<button data-tab="${t.key}" class="${t.key === activeTab.key ? "active" : ""}">${esc(t.label)}<span class="count">${counts[t.key] ?? "…"}</span></button>`
  ).join("");
}
$("#statusTabs").addEventListener("click", e => {
  const b = e.target.closest("[data-tab]"); if (!b) return;
  activeTab = TABS.find(t => t.key === b.dataset.tab);
  page = 1; renderTabs(lastCounts); loadOrders();
});
let lastCounts = {};
async function loadCounts() {
  const counts = {};
  await Promise.all(TABS.map(async t => {
    let q = db.from("orders").select("id", { count: "exact", head: true });
    if (t.status) q = q.eq("status", t.status);
    const { count, error } = await q;
    counts[t.key] = error ? 0 : (count ?? 0);
  }));
  lastCounts = counts; renderTabs(counts);
}

/* ---------- filters / pagination ---------- */
function filterQuery(q) {
  if (activeTab.status) q = q.eq("status", activeTab.status);
  const from = $("#fromDate").value, to = $("#toDate").value, s = $("#search").value.trim();
  if (from) q = q.gte("created_at", from + "T00:00:00");
  if (to) q = q.lte("created_at", to + "T23:59:59");
  if (s) q = q.or(`order_number.ilike.%${s}%,phone.ilike.%${s}%,customer_name.ilike.%${s}%`);
  return q;
}
$("#applyFilters").onclick = () => { page = 1; loadOrders(); };
$("#search").addEventListener("keydown", e => { if (e.key === "Enter") { page = 1; loadOrders(); } });
$("#clearFilters").onclick = () => {
  $("#search").value = ""; $("#fromDate").value = ""; $("#toDate").value = "";
  page = 1; loadOrders();
};
$("#pageSize").onchange = () => { page = 1; loadOrders(); };
$("#prevPage").onclick = () => { if (page > 1) { page--; loadOrders(); } };
$("#nextPage").onclick = () => { if (page * pageSize() < total) { page++; loadOrders(); } };
const pageSize = () => Number($("#pageSize").value || 50);


/* ---------- order list ---------- */
async function loadOrders() {
  const size = pageSize(), from = (page - 1) * size;
  let res = await filterQuery(db.from("orders").select(ERP_COLS, { count: "exact" }))
    .order("created_at", { ascending: false }).range(from, from + size - 1);
  if (res.error && isMissingColumn(res.error)) {
    showSetupBanner();
    res = await filterQuery(db.from("orders").select(BASE_COLS, { count: "exact" }))
      .order("created_at", { ascending: false }).range(from, from + size - 1);
  }
  if (res.error) {
    $("#orderRows").innerHTML = `<tr><td colspan="9">${esc(res.error.message)}</td></tr>`;
    return;
  }
  currentOrders = res.data || [];
  total = res.count ?? currentOrders.length;
  renderTable();
  const start = total === 0 ? 0 : from + 1, end = from + currentOrders.length;
  $("#showing").textContent = `Showing ${start} to ${end} of ${total}`;
  $("#pageInfo").textContent = `Page ${page} of ${Math.max(1, Math.ceil(total / size))}`;
  $("#prevPage").disabled = page <= 1;
  $("#nextPage").disabled = end >= total;
}

const itemsOf = o => Array.isArray(o.items) ? o.items : [];
const itemsText = o => itemsOf(o).map(x => `${x.product_name || x.name || "Item"} × ${x.quantity || 1}`).join("; ");
const tag = o => `<span class="tag ${esc(o.status)}">${esc(STATUS_LABEL[o.status] || o.status)}</span>`;
const when = o => new Date(o.created_at).toLocaleString("en-BD");

function renderTable() {
  $("#tableHead").innerHTML = "<tr><th>ID</th><th>Ordered at</th><th>Customer</th><th>Product</th>" +
    "<th>Bill</th><th>Payment</th><th>Assigned to</th><th>Status</th><th>Action</th></tr>";
  $("#orderRows").innerHTML = currentOrders.map(o => `<tr>
    <td><b>${esc(o.order_number)}</b></td>
    <td>${esc(when(o))}</td>
    <td>${esc(o.customer_name)}<br><small>${esc(o.phone || "")}<br>${esc(o.address || "")}</small></td>
    <td><small>${itemsOf(o).map(x => esc(x.product_name || x.name || "Item") + " × " + esc(x.quantity || 1)).join("<br>")}</small></td>
    <td><b>${money(o.total)}</b></td>
    <td>${esc(o.payment_method || "")}<br><small>${esc(o.payment_status || "")}</small></td>
    <td>${esc(o.assigned_to || "—")}</td>
    <td>${tag(o)}${o.sub_status && o.sub_status !== "None" ? `<br><small>${esc(o.sub_status)}</small>` : ""}</td>
    <td><button data-view="${o.id}">View</button></td></tr>`).join("")
    || `<tr><td colspan="9">No orders found.</td></tr>`;
}
$("#orderRows").addEventListener("click", e => {
  const b = e.target.closest("[data-view]"); if (!b) return;
  const o = currentOrders.find(x => x.id === b.dataset.view);
  if (o) openDetail(o);
});

/* ---------- order detail ---------- */
$("#dStatus").innerHTML = STATUSES.map(s => `<option value="${s}">${STATUS_LABEL[s]}</option>`).join("");
$("#dSubStatus").innerHTML = SUB_STATUSES.map(s => `<option>${s}</option>`).join("");

function openDetail(o) {
  currentOrder = o;
  $("#listView").classList.add("hidden");
  $("#detailView").classList.remove("hidden");
  $("#detailTitle").textContent = "Order " + o.order_number;
  $("#detailBody").innerHTML = `
    <p>${tag(o)} <small>${esc(when(o))}</small></p>
    <p><b>${esc(o.customer_name)}</b><br>${esc(o.phone || "")}${o.email ? " · " + esc(o.email) : ""}<br>${esc(o.address || "")}</p>
    <table><thead><tr><th>Product</th><th>Qty</th><th>Price</th></tr></thead><tbody>
    ${itemsOf(o).map(x => `<tr><td>${esc(x.product_name || x.name || "Item")}</td><td>${esc(x.quantity || 1)}</td><td>${money(x.price)}</td></tr>`).join("")}
    </tbody></table>
    <p><small>Subtotal ${money(o.subtotal ?? o.total)}<br>
    Delivery (${o.delivery_area === "outside" ? "Outside Dhaka" : "Inside Dhaka"}) ${money(o.delivery_charge)}<br>
    Payment: ${esc(o.payment_method || "")} / ${esc(o.payment_status || "")}</small></p>
    <p><b>Total ${money(o.total)}</b></p>`;
  $("#dStatus").value = o.status;
  $("#dSubStatus").value = SUB_STATUSES.includes(o.sub_status) ? o.sub_status : "None";
  $("#dAssigned").value = o.assigned_to || "";
  $("#dNotes").value = o.order_notes || "";
  $("#detailMessage").textContent = "";
  loadTimeline(o.id);
}
$("#backToList").onclick = () => {
  $("#detailView").classList.add("hidden");
  $("#listView").classList.remove("hidden");
  loadCounts(); loadOrders();
};

async function loadTimeline(orderId) {
  const { data, error } = await db.from("order_history").select("*")
    .eq("order_id", orderId).order("created_at", { ascending: false });
  if (error) {
    if (isMissingColumn(error)) showSetupBanner();
    $("#timeline").innerHTML = `<li><small>${esc(error.message)}</small></li>`;
    return;
  }
  $("#timeline").innerHTML = (data || []).map(h => `<li>
    <b>${esc(STATUS_LABEL[h.status] || h.status || "")}</b>
    ${h.sub_status && h.sub_status !== "None" ? " / " + esc(h.sub_status) : ""}
    ${h.note ? "<br>" + esc(h.note) : ""}
    <br><span class="when">${esc(h.changed_by || "")} · ${esc(new Date(h.created_at).toLocaleString("en-BD"))}</span>
  </li>`).join("") || `<li><small>No history yet.</small></li>`;
}

$("#updateOrder").onclick = async () => {
  if (!currentOrder) return;
  const status = $("#dStatus").value;
  const subStatus = $("#dSubStatus").value;
  const note = $("#dNotes").value.trim();
  const assigned = $("#dAssigned").value.trim();
  const msg = $("#detailMessage");
  msg.textContent = "Saving…";

  let payload = erpColumnsReady
    ? { status, sub_status: subStatus, order_notes: note || null, assigned_to: assigned || null }
    : { status };
  let { error } = await db.from("orders").update(payload).eq("id", currentOrder.id);
  if (error && isMissingColumn(error)) {
    showSetupBanner();
    ({ error } = await db.from("orders").update({ status }).eq("id", currentOrder.id));
    payload = { status };
  }
  if (error) { msg.textContent = error.message; return; }

  Object.assign(currentOrder, payload);
  if (erpColumnsReady) {
    const { error: hErr } = await db.from("order_history").insert({
      order_id: currentOrder.id, status, sub_status: subStatus,
      note: note || null, changed_by: user?.email || null
    });
    if (hErr && isMissingColumn(hErr)) showSetupBanner();
    else if (hErr) { msg.textContent = "Order updated, but history failed: " + hErr.message; loadTimeline(currentOrder.id); return; }
    loadTimeline(currentOrder.id);
  }
  msg.style.color = "#3d6b12";
  msg.textContent = "Order updated.";
  setTimeout(() => { msg.style.color = ""; }, 3000);
  loadCounts();
};

roleCheck();
