-- Run this whole file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','admin')),
  full_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  description text,
  price numeric(12,2) not null check (price > 0),
  image_url text,
  badge text,
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_name text not null,
  phone text not null,
  address text not null,
  email text,
  items jsonb not null,
  total numeric(12,2) not null check (total > 0),
  payment_method text not null check (payment_method in ('cod','online')),
  payment_status text not null default 'pending' check (payment_status in ('pending','unpaid','paid','failed','cancelled')),
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;

-- Anyone may view active products. Only admins may manage products.
create policy "Public can view active products" on public.products for select using (active = true or public.is_admin());
create policy "Admins insert products" on public.products for insert with check (public.is_admin());
create policy "Admins update products" on public.products for update using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete products" on public.products for delete using (public.is_admin());

-- Users can read their own profile; admins can read profiles.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
create policy "Read own profile or admin" on public.profiles for select using (id=auth.uid() or public.is_admin());
create policy "Admin reads orders" on public.orders for select using (public.is_admin());
create policy "Admin updates orders" on public.orders for update using (public.is_admin()) with check (public.is_admin());

-- No public direct order insert/update/delete. Orders are created only by trusted Netlify Functions.
-- Service role key bypasses RLS and must remain server-side.

-- Create your first auth user in Supabase Authentication > Users, then replace
-- ADMIN_USER_UUID below with that user's UUID and run the UPDATE statement:
-- update public.profiles set role='admin' where id='ADMIN_USER_UUID';
-- If no profile row exists, insert one:
-- insert into public.profiles (id, role) values ('ADMIN_USER_UUID', 'admin')
-- on conflict (id) do update set role='admin';

-- COD checkout RPC: run supabase/create-cod-order.sql (create_cod_order) so the
-- Cloudflare site can create orders without opening public insert on orders.
