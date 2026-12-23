-- Gadgethobe customer accounts (prepared 2026-12-15, run once in Supabase SQL Editor)
-- Orders stay in public.orders. No anon/public read on orders is opened:
-- customers read only their own orders (matched by auth email) via get_my_orders(),
-- guests track one order only with order_number + phone via guest_order_lookup().

alter table public.orders add column if not exists delivery_area text;
alter table public.orders add column if not exists delivery_charge numeric(12,2) not null default 0;
alter table public.orders add column if not exists subtotal numeric(12,2);
alter table public.orders enable row level security;

-- Customer profile columns (profiles table already exists with role)
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists address text;
alter table public.profiles add column if not exists delivery_area text;

-- Auto-create a customer profile on signup (never admin)
create or replace function public.handle_new_customer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id, 'customer', coalesce(new.raw_user_meta_data->>'full_name',''))
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created_customer on auth.users;
create trigger on_auth_user_created_customer
  after insert on auth.users
  for each row execute function public.handle_new_customer();

-- Own orders only: email on the order must match the signed-in user's email
create or replace function public.get_my_orders()
returns table(order_number text, customer_name text, phone text, address text,
  items jsonb, subtotal numeric, delivery_area text, delivery_charge numeric,
  total numeric, payment_method text, payment_status text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.order_number, o.customer_name, o.phone, o.address, o.items,
         o.subtotal, o.delivery_area, o.delivery_charge, o.total,
         o.payment_method, o.payment_status, o.status, o.created_at
  from public.orders o
  where auth.uid() is not null
    and lower(coalesce(o.email,'')) = lower(coalesce(auth.jwt()->>'email',''))
    and coalesce(auth.jwt()->>'email','') <> ''
  order by o.created_at desc
  limit 50;
$$;
revoke all on function public.get_my_orders() from public, anon;
grant execute on function public.get_my_orders() to authenticated;

-- Guest tracking: exact order number + phone, minimal fields, one row only.
-- Order numbers contain a timestamp + random suffix, so guessing needs both secrets.
create or replace function public.guest_order_lookup(p_order_number text, p_phone text)
returns table(order_number text, customer_name text, phone text, address text,
  items jsonb, subtotal numeric, delivery_area text, delivery_charge numeric,
  total numeric, payment_method text, payment_status text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.order_number, o.customer_name, o.phone, o.address, o.items,
         o.subtotal, o.delivery_area, o.delivery_charge, o.total,
         o.payment_method, o.payment_status, o.status, o.created_at
  from public.orders o
  where upper(replace(o.order_number,'-','')) = upper(replace(btrim(coalesce(p_order_number,'')),'-',''))
    and o.phone = btrim(coalesce(p_phone,''))
    and length(btrim(coalesce(p_order_number,''))) >= 7
  limit 1;
$$;
revoke all on function public.guest_order_lookup(text,text) from public;
grant execute on function public.guest_order_lookup(text,text) to anon, authenticated;

-- Belt and braces: no direct anon/authenticated table reads on orders.
-- (Admin read/update policies from schema.sql remain the only table policies.)
revoke select, insert, update, delete on public.orders from anon;
