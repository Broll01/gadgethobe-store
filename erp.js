import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
const SUB_STATUSES = ["", "Customer Confirmation", "Delivery Issue", "Duplicate Order", "Fake Order",
  "Network Issue", "No Answer", "Price Issue", "Stock Out", "Test Order"];

const BASE_COLS = "id,order_number,customer_name,phone,address,email,items,subtotal,delivery_area,delivery_charge,total,payment_method,payment_status,status,created_at";
const ERP_COLS  = BASE_COLS + ",sub_status,order_notes,assigned_to,order_source,order_concern,serial_code";

let user = null;
let erpColsOk = true;          // false if migration not run yet
let orders = [];               // current page rows
let totalCount = 0;
let page = 1, pageSize = 25;
let selected = new Set();
let currentOrder = null;
let counts = {};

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
const isPaid = o => String(o.payment_status || "").toLowerCase() === "paid";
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
    const { data } = await db.from("profiles").select("role").eq("id", user.id).single();
    if (data?.role === "admin") { showApp(); return; }
    showLogin("This account does not have admin access.");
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
  buildStatusRadios();
  fillStatusSelects();
  loadStaff();
  loadCounts();
  loadOrders();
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
    chip.querySelector("input").addEventListener("change", () => { page = 1; loadOrders(); });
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
  const jobs = FILTER_STATUSES.map(async ([status]) => {
    const { count, error } = await db.from("orders")
      .select("id", { count: "exact", head: true }).eq("status", status);
    counts[status] = error ? null : (count || 0);
  });
  jobs.push((async () => {
    const { count, error } = await db.from("orders")
      .select("id", { count: "exact", head: true });
    counts.all = error ? null : (count || 0);
  })());
  await Promise.all(jobs);
  renderCounts();
}
async function loadStaff() {
  if (!erpColsOk) return;
  const { data, error } = await db.from("orders")
    .select("assigned_to").not("assigned_to", "is", null).limit(1000);
  if (error) return;
  const names = [...new Set((data || []).map(r => (r.assigned_to || "").trim()).filter(Boolean))].sort();
  const sel = $("#fStaff"), cur = sel.value;
  sel.innerHTML = '<option value="">Select Staff</option>' +
    names.map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
}
function statusFilterValue() {
  return document.querySelector('input[name="statusFilter"]:checked')?.value || "all";
}
function applyFilters(q) {
  const clean = v => v.replace(/[%_,()]/g, "");
  const info = clean($("#fInfo").value.trim());
  const contact = clean($("#fContact").value.trim());
  const orderId = clean($("#fOrderId").value.trim());
  const serial = clean($("#fSerial").value.trim());
  const staff = $("#fStaff").value;
  const source = $("#fSource").value, concern = $("#fConcern").value;
  const from = $("#fFrom").value, to = $("#fTo").value;
  const status = statusFilterValue();

  if (status !== "all") q = q.eq("status", status);
  if (orderId) q = q.ilike("order_number", `%${orderId}%`);
  if (contact) q = q.ilike("phone", `%${contact}%`);
  if (info) q = q.or(`customer_name.ilike.%${info}%,email.ilike.%${info}%`);
  if (erpColsOk) {
    if (serial) q = q.ilike("serial_code", `%${serial}%`);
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
$("#filterForm").addEventListener("submit", e => { e.preventDefault(); page = 1; loadOrders(); });
$("#resetBtn").onclick = () => {
  $("#filterForm").reset();
  const all = document.querySelector('input[name="statusFilter"][value="all"]');
  if (all) all.checked = true;
  page = 1;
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

  const from = (page - 1) * pageSize, to = from + pageSize - 1;
  const run = cols => applyFilters(
    db.from("orders").select(cols, { count: "exact" })
      .order("created_at", { ascending: false }).range(from, to)
  );

  let { data, count, error } = await run(erpColsOk ? ERP_COLS : BASE_COLS);
  if (error && erpColsOk && /sub_status|order_notes|assigned_to|order_source|order_concern|serial_code|column/i.test(error.message)) {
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

  // Client-side product-name match for Order Info when name/email didn't cover it:
  // (server already filtered by name/email; keep rows as returned)
  orders = data || [];
  totalCount = count || 0;
  renderRows();
  renderPagination();
}

function statusTag(o) {
  const label = STATUS_LABEL[o.status] || o.status || "—";
  const sub = o.sub_status ? `<span class="sub-tag">${esc(o.sub_status)}</span>` : "";
  return `<span class="tag tag-${esc(o.status || "pending")}">${esc(label)}</span>${sub}`;
}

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
      <td><a href="#" class="order-link" data-open="${o.id}">${esc(o.order_number)}</a></td>
      <td><span class="stack">${esc(d.date)}</span><span class="small">${esc(d.time)}</span></td>
      <td><span class="stack cust-name">${esc(o.customer_name || "—")}</span>
          <span class="stack small">${esc(o.phone || "")}</span>
          ${o.email ? `<span class="stack small">${esc(o.email)}</span>` : ""}</td>
      <td><span class="small" style="color:var(--ink)">${esc(o.address || "—")}</span>
          <span class="stack small">${esc(areaLabel(o))}</span></td>
      <td>${products}</td>
      <td><span class="bill">${money(o.total)}</span><br>
          <span class="pay-pill ${isPaid(o) ? "paid" : "unpaid"}">${esc(payLabel(o))} · ${isPaid(o) ? "Paid" : "Unpaid"}</span></td>
      <td><span class="stack" style="font-weight:600">${esc(o.assigned_to || "—")}</span>${statusTag(o)}</td>
      <td><button type="button" class="details-btn" data-open="${o.id}">Details</button></td>
    </tr>`;
  }).join("");

  tbody.querySelectorAll("[data-open]").forEach(el =>
    el.addEventListener("click", e => { e.preventDefault(); openDetail(el.dataset.open); }));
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

/* ---------------- Bulk update ---------------- */
function fillStatusSelects() {
  const statusOpts = STATUSES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("");
  const subOpts = SUB_STATUSES.map(s => `<option value="${esc(s)}">${esc(s || "None")}</option>`).join("");
  $("#bulkStatus").innerHTML = statusOpts;
  $("#bulkSubStatus").innerHTML = subOpts;
  $("#dStatus").innerHTML = statusOpts;
  $("#dSubStatus").innerHTML = subOpts;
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
async function updateOrder(id, { status, sub_status, note, assigned_to }) {
  const patch = { status };
  if (erpColsOk) {
    if (sub_status !== undefined) patch.sub_status = sub_status || null;
    if (note !== undefined && note !== "") patch.order_notes = note;
    if (assigned_to !== undefined) patch.assigned_to = assigned_to || null;
  }
  const { error } = await db.from("orders").update(patch).eq("id", id);
  if (error) {
    if (/sub_status|order_notes|assigned_to|order_source|order_concern|serial_code|column/i.test(error.message)) {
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
  return true;
}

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
  $("#listView").classList.add("hidden");
  $("#detailView").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
  loadTimeline(order.id);
}
function backToList() {
  $("#detailView").classList.add("hidden");
  $("#listView").classList.remove("hidden");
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
  const paid = isPaid(o) ? Number(o.total || 0) : 0;
  const due = Number(o.total || 0) - paid;

  $("#summaryStrip").innerHTML = [
    ["Order ID", esc(o.order_number)],
    ["Assigned To", esc(o.assigned_to || "—")],
    ["Order Status", statusTag(o)],
    ["Bill Payment Status", `<span class="pay-pill ${isPaid(o) ? "paid" : "unpaid"}">${isPaid(o) ? "Paid" : "Unpaid"}</span> <span style="font-size:13px;color:var(--muted)">${esc(payLabel(o))}</span>`],
  ].map(([k, v]) => `<div class="cell"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");

  const items = itemsOf(o);
  $("#itemRows").innerHTML = items.length ? items.map(x => {
    const qty = itemQty(x), price = itemPrice(x);
    return `<tr><td><b>${esc(itemName(x))}</b>${x.color ? `<span class="small" style="display:block">Color: ${esc(x.color)}</span>` : ""}</td>
      <td class="num">${money(price)}</td><td class="num">${qty}</td><td class="num"><b>${money(price * qty)}</b></td></tr>`;
  }).join("") : `<tr><td colspan="4" style="color:var(--muted)">No items recorded.</td></tr>`;

  const subtotal = o.subtotal ?? (Number(o.total || 0) - Number(o.delivery_charge || 0));
  $("#totalsBlock").innerHTML = `
    <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
    <div class="row"><span>Delivery charge (${esc(areaLabel(o))})</span><span>${money(o.delivery_charge)}</span></div>
    <div class="row grand"><span>Total</span><span>${money(o.total)}</span></div>
    <div class="row"><span>Total Paid</span><span class="paid">${money(paid)}</span></div>
    <div class="row"><span>Total Due</span><span class="due">${money(due)}</span></div>`;

  $("#customerInfo").innerHTML =
    infoItem("👤", "Name", o.customer_name) +
    infoItem("📞", "Phone", o.phone) +
    infoItem("✉️", "Email", o.email) +
    infoItem("🗓️", "Ordered at", fmtDate(o.created_at).full);

  $("#deliveryInfo").innerHTML =
    infoItem("📍", "Address", o.address) +
    infoItem("🚚", "Delivery Area", areaLabel(o)) +
    infoItem("📞", "Contact", o.phone);

  const noteEl = $("#noteText");
  noteEl.textContent = o.order_notes || "No note added yet.";
  noteEl.classList.toggle("empty-note", !o.order_notes);

  $("#payDelInfo").innerHTML = [
    ["Payment Type", payLabel(o)],
    ["Delivery Area", areaLabel(o)],
    ["Payment Status", isPaid(o) ? "Paid" : "Unpaid"],
    ["Order Status", STATUS_LABEL[o.status] || o.status],
    ["Sub-status", o.sub_status || "None"],
    ["Order Source", o.order_source || "—"],
    ["Order Concern", o.order_concern || "—"],
    ["Serial Code", o.serial_code || "—"],
  ].map(([k, v]) => `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("");

  $("#dAssigned").value = o.assigned_to || "";
  $("#dStatus").value = o.status;
  $("#dSubStatus").value = SUB_STATUSES.includes(o.sub_status) ? o.sub_status : "";
  $("#dNotes").value = "";
  $("#updateMessage").textContent = "";
  $("#miniHistory").innerHTML = "";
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
  const assigned = $("#dAssigned").value.trim();
  const btn = $("#updateBtn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Updating…';

  const ok = await updateOrder(currentOrder.id, {
    status, sub_status: sub, note, assigned_to: assigned,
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
    ...(note ? { order_notes: note } : {}),
  });
  renderDetail(currentOrder);
  loadTimeline(currentOrder.id);
  toast(`Order ${currentOrder.order_number} updated to ${STATUS_LABEL[status]}.`);
};

roleCheck();
