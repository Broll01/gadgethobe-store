import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const C = window.GADGETHOBE_CONFIG || {};
const db = C.supabaseUrl && C.supabaseAnonKey ? createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = s => document.querySelector(s);
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const STATUS_LABEL = {
  pending: "Payment Pending", confirmed: "Confirmed", processing: "Processing",
  shipped: "Delivery In Progress", delivered: "Delivered", cancelled: "Cancelled"
};
const BASE_COLS = "id,order_number,customer_name,phone,address,email,items,subtotal,delivery_area,delivery_charge,total,payment_method,payment_status,status,created_at";
const ERP_COLS = BASE_COLS + ",sub_status,order_notes,assigned_to";
const SHEET_HEAD = ["Order ID", "Date", "Order Status", "Product Name", "Contact",
  "Delivery VIA", "Payment Method", "Remarks", "Cancellation Reason", "Total"];

let user = null, page = 1, total = 0, currentOrders = [];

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
  loadSheet();
}
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const { error } = await db.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  if (error) { $("#loginMessage").textContent = error.message; return; }
  await roleCheck();
});
$("#logout").onclick = async () => { await db.auth.signOut(); location.reload(); };

/* ---------- filters / pagination ---------- */
function filterQuery(q) {
  const month = $("#month").value, from = $("#fromDate").value, to = $("#toDate").value;
  const status = $("#statusFilter").value, s = $("#search").value.trim();
  if (month) {
    const [y, m] = month.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    q = q.gte("created_at", `${month}-01T00:00:00`).lte("created_at", `${month}-${String(last).padStart(2, "0")}T23:59:59`);
  } else {
    if (from) q = q.gte("created_at", from + "T00:00:00");
    if (to) q = q.lte("created_at", to + "T23:59:59");
  }
  if (status) q = q.eq("status", status);
  if (s) q = q.or(`order_number.ilike.%${s}%,phone.ilike.%${s}%,customer_name.ilike.%${s}%`);
  return q;
}
$("#applyFilters").onclick = () => { page = 1; loadSheet(); };
$("#search").addEventListener("keydown", e => { if (e.key === "Enter") { page = 1; loadSheet(); } });
$("#clearFilters").onclick = () => {
  $("#month").value = ""; $("#fromDate").value = ""; $("#toDate").value = "";
  $("#statusFilter").value = ""; $("#search").value = "";
  page = 1; loadSheet();
};
$("#pageSize").onchange = () => { page = 1; loadSheet(); };
$("#prevPage").onclick = () => { if (page > 1) { page--; loadSheet(); } };
$("#nextPage").onclick = () => { if (page * pageSize() < total) { page++; loadSheet(); } };
const pageSize = () => Number($("#pageSize").value || 50);

/* ---------- sheet table ---------- */
const itemsText = o => (Array.isArray(o.items) ? o.items : [])
  .map(x => `${x.product_name || x.name || "Item"} × ${x.quantity || 1}`).join("; ");
const sheetRow = o => [
  o.order_number,
  new Date(o.created_at).toLocaleString("en-BD"),
  STATUS_LABEL[o.status] || o.status,
  itemsText(o),
  o.phone || "",
  o.delivery_area === "outside" ? "Outside Dhaka" : "Inside Dhaka",
  o.payment_method || "",
  o.order_notes || "",
  o.status === "cancelled" ? (o.sub_status && o.sub_status !== "None" ? o.sub_status : (o.order_notes || "")) : "",
  o.total ?? ""
];

async function loadSheet() {
  const size = pageSize(), from = (page - 1) * size;
  let res = await filterQuery(db.from("orders").select(ERP_COLS, { count: "exact" }))
    .order("created_at", { ascending: false }).range(from, from + size - 1);
  if (res.error && /sub_status|order_notes|assigned_to|schema cache|does not exist/i.test(res.error.message || "")) {
    // ERP columns not added yet (supabase/erp-order-management.sql) — sheet still works.
    res = await filterQuery(db.from("orders").select(BASE_COLS, { count: "exact" }))
      .order("created_at", { ascending: false }).range(from, from + size - 1);
  }
  $("#tableHead").innerHTML = "<tr>" + SHEET_HEAD.map(h => `<th>${esc(h)}</th>`).join("") + "</tr>";
  if (res.error) {
    $("#sheetRows").innerHTML = `<tr><td colspan="10">${esc(res.error.message)}</td></tr>`;
    return;
  }
  currentOrders = res.data || [];
  total = res.count ?? currentOrders.length;
  $("#sheetRows").innerHTML = currentOrders.map(o =>
    "<tr>" + sheetRow(o).map((c, i) => `<td>${i === 9 ? money(c) : esc(c)}</td>`).join("") + "</tr>"
  ).join("") || `<tr><td colspan="10">No orders found.</td></tr>`;
  const start = total === 0 ? 0 : from + 1, end = from + currentOrders.length;
  $("#showing").textContent = `Showing ${start} to ${end} of ${total}`;
  $("#pageInfo").textContent = `Page ${page} of ${Math.max(1, Math.ceil(total / size))}`;
  $("#prevPage").disabled = page <= 1;
  $("#nextPage").disabled = end >= total;
}

$("#exportCsv").onclick = () => {
  const csv = [SHEET_HEAD, ...currentOrders.map(sheetRow)]
    .map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
  a.download = "gadgethobe-order-sheet.csv";
  a.click();
  URL.revokeObjectURL(a.href);
};

roleCheck();
