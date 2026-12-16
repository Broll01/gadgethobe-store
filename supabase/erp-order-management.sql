-- Gadgethobe ERP order management (run in Supabase SQL Editor)
-- Idempotent: safe to run more than once.
-- Full current ERP schema: order columns, order_history timeline,
-- order_payments, status constraint, admin-only RLS policies.

-- Order columns -------------------------------------------------------------
alter table public.orders add column if not exists sub_status text;
alter table public.orders add column if not exists order_notes text;
alter table public.orders add column if not exists assigned_to text;
alter table public.orders add column if not exists supervised_by text;
alter table public.orders add column if not exists order_source text;
alter table public.orders add column if not exists order_concern text;
alter table public.orders add column if not exists serial_code text;
alter table public.orders add column if not exists courier text;
alter table public.orders add column if not exists pickup_date date;
alter table public.orders add column if not exists shipping_total numeric default 0;
alter table public.orders add column if not exists shipping_paid numeric default 0;
alter table public.orders add column if not exists discount numeric default 0;
alter table public.orders add column if not exists extra_charge numeric default 0;
alter table public.orders add column if not exists coupon text;
alter table public.orders add column if not exists total_paid numeric default 0;
alter table public.orders add column if not exists city text;
alter table public.orders add column if not exists division text;
alter table public.orders add column if not exists district text;
alter table public.orders add column if not exists area text;
alter table public.orders add column if not exists shipping_name text;
alter table public.orders add column if not exists shipping_email text;
alter table public.orders add column if not exists shipping_phone text;
alter table public.orders add column if not exists shipping_city text;
alter table public.orders add column if not exists shipping_address text;

-- Status constraint ---------------------------------------------------------
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in (
  'pending','confirmed','processing','shipped','delivered','cancelled',
  'payment-received','product-in-shop','refund-request','pending-refund',
  'non-refundable','refunded','returned'
));

-- Order history (timeline) --------------------------------------------------
create table if not exists public.order_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  status text,
  sub_status text,
  note text,
  changed_by text,
  created_at timestamptz default now()
);
create index if not exists order_history_order_id_idx
  on public.order_history (order_id, created_at desc);
alter table public.order_history enable row level security;
grant select, insert on public.order_history to authenticated;
revoke select, insert, update, delete on public.order_history from anon;
drop policy if exists "admin_select_order_history" on public.order_history;
create policy "admin_select_order_history" on public.order_history
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists "admin_insert_order_history" on public.order_history;
create policy "admin_insert_order_history" on public.order_history
  for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Order payments ------------------------------------------------------------
create table if not exists public.order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  amount numeric,
  charge numeric default 0,
  payment_type text,
  reference text,
  note text,
  payment_date timestamptz default now(),
  created_by text,
  created_at timestamptz default now()
);
create index if not exists order_payments_order_id_idx
  on public.order_payments (order_id, created_at desc);
alter table public.order_payments enable row level security;
grant select, insert, update, delete on public.order_payments to authenticated;
revoke select, insert, update, delete on public.order_payments from anon;
drop policy if exists "admin_select_order_payments" on public.order_payments;
create policy "admin_select_order_payments" on public.order_payments
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists "admin_insert_order_payments" on public.order_payments;
create policy "admin_insert_order_payments" on public.order_payments
  for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists "admin_update_order_payments" on public.order_payments;
create policy "admin_update_order_payments" on public.order_payments
  for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists "admin_delete_order_payments" on public.order_payments;
create policy "admin_delete_order_payments" on public.order_payments
  for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

notify pgrst, 'reload schema';

-- Admin manual order creation ------------------------------------------------
-- Manual Add New Order inserts into public.orders as the signed-in admin.
-- Without this grant + policy the ERP save fails with "permission denied"
-- (fixed live 2026-12-16; kept here so the migration matches the live DB).
grant insert on public.orders to authenticated;
drop policy if exists "admin_insert_orders" on public.orders;
create policy "admin_insert_orders" on public.orders
  for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- Manual order flow columns (AG-style form) ---------------------------------
alter table public.orders add column if not exists postcode text;
alter table public.orders add column if not exists address2 text;
alter table public.orders add column if not exists delivery_instruction text;
alter table public.orders add column if not exists shipping_postcode text;
alter table public.orders add column if not exists shipping_address2 text;
alter table public.orders add column if not exists shipping_division text;
alter table public.orders add column if not exists shipping_district text;
alter table public.orders add column if not exists shipping_area text;
notify pgrst, 'reload schema';

-- P2: dashboard / stock / SKU-variants / courier reconciliation / refund ----
alter table public.products add column if not exists sku text;
alter table public.products add column if not exists variants jsonb;
alter table public.orders add column if not exists consignment_id text;
alter table public.orders add column if not exists courier_status text;
alter table public.orders add column if not exists cod_collected numeric default 0;
alter table public.orders add column if not exists refund_amount numeric default 0;
alter table public.orders add column if not exists refund_method text;
alter table public.orders add column if not exists refund_date date;
alter table public.orders add column if not exists return_condition text;
alter table public.orders add column if not exists discount_type text default 'Fixed';
alter table public.orders add column if not exists deleted_at timestamptz;
alter table public.orders add column if not exists stock_applied boolean default false;
notify pgrst, 'reload schema';

-- Phase 2: Inventory / Purchase / Warranty ----------------------------------
alter table public.products add column if not exists cost_price numeric default 0;
alter table public.products add column if not exists warranty_months int;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  created_at timestamptz default now()
);
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id) on delete set null,
  product_id uuid,
  product_name text,
  sku text,
  quantity int not null default 1,
  unit_cost numeric default 0,
  total_cost numeric default 0,
  paid numeric default 0,
  purchase_date date default current_date,
  note text,
  created_at timestamptz default now()
);
create table if not exists public.stock_ledger (
  id uuid primary key default gen_random_uuid(),
  product_id uuid,
  product_name text,
  change_qty int not null,
  reason text,
  reference text,
  created_at timestamptz default now()
);
create table if not exists public.warranty_claims (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  customer_name text,
  phone text,
  product_name text,
  serial text,
  issue text,
  status text default 'Received',
  received_date date default current_date,
  resolved_date date,
  created_at timestamptz default now()
);
create index if not exists purchases_supplier_idx on public.purchases (supplier_id, purchase_date desc);
create index if not exists stock_ledger_product_idx on public.stock_ledger (product_id, created_at desc);
create index if not exists warranty_claims_serial_idx on public.warranty_claims (serial);
create index if not exists warranty_claims_phone_idx on public.warranty_claims (phone);

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.stock_ledger enable row level security;
alter table public.warranty_claims enable row level security;
grant select, insert, update, delete on public.suppliers, public.purchases, public.stock_ledger, public.warranty_claims to authenticated;
revoke select, insert, update, delete on public.suppliers, public.purchases, public.stock_ledger, public.warranty_claims from anon;

-- Inventory/warranty: all ERP roles. Purchases/suppliers: supervisor+admin write.
drop policy if exists "erp_all_suppliers_select" on public.suppliers;
create policy "erp_all_suppliers_select" on public.suppliers for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')));
drop policy if exists "erp_write_suppliers" on public.suppliers;
create policy "erp_write_suppliers" on public.suppliers for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor')));
drop policy if exists "erp_all_purchases_select" on public.purchases;
create policy "erp_all_purchases_select" on public.purchases for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')));
drop policy if exists "erp_write_purchases" on public.purchases;
create policy "erp_write_purchases" on public.purchases for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor')));
drop policy if exists "erp_all_stock_ledger" on public.stock_ledger;
create policy "erp_all_stock_ledger" on public.stock_ledger for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')));
drop policy if exists "erp_all_warranty_claims" on public.warranty_claims;
create policy "erp_all_warranty_claims" on public.warranty_claims for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','supervisor','agent')));

notify pgrst, 'reload schema';
