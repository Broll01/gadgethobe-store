-- Gadgethobe ERP order management (run once in Supabase SQL Editor)
-- Idempotent: safe to run more than once.
-- Adds sub-status / notes / assigned-to columns to orders and an
-- order_history timeline table. Admin-only access via profiles.role='admin'.

alter table public.orders add column if not exists sub_status text;
alter table public.orders add column if not exists order_notes text;
alter table public.orders add column if not exists assigned_to text;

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

notify pgrst, 'reload schema';
