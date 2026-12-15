-- Gadgethobe admin orders access (run once in Supabase SQL Editor)
-- Admin dashboard reads/updates public.orders as authenticated user.
-- Only profiles.role='admin' may select/update; customers cannot read all
-- orders (they use get_my_orders() RPC matched by their own email).
alter table public.orders enable row level security;
grant select, update on public.orders to authenticated;
revoke select, insert, update, delete on public.orders from anon;
drop policy if exists "admin_select_orders" on public.orders;
create policy "admin_select_orders" on public.orders
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
drop policy if exists "admin_update_orders" on public.orders;
create policy "admin_update_orders" on public.orders
  for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
notify pgrst, 'reload schema';
