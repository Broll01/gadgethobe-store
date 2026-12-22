-- Gadgethobe Team & Access: granular permissions, per-user 2FA requirement,
-- agent 30-minute order edit window + delivery lock.
-- ADDITIVE migration. Apply in Supabase SQL editor (Mahmud). Safe to re-run.
-- NOTE: live DB may have policies not in repo. This file only ADDS columns,
-- helper functions and NEW permissive policies with distinct names; it does
-- not drop existing policies. Restrictive MFA AAL policies stay untouched.
-- After verifying with test users, old broad policies can be tightened.
-- Corrected 2026-12-23 against live schema diagnostics: profiles has
-- id/role/full_name/created_at/phone/address/delivery_area; orders has no
-- owner column. This migration never references an order owner column, and guards optional tables/columns so a missing
-- optional object cannot roll back the whole migration.

alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists require_2fa boolean not null default false;
alter table public.profiles add column if not exists email text;

-- Widen role check (keep supervisor + customer working).
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.profiles'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%role%';
  if c is not null then execute format('alter table public.profiles drop constraint %I', c); end if;
  alter table public.profiles add constraint profiles_role_check
    check (role in ('customer','admin','manager','supervisor','agent','inventory','developer','viewer'));
exception when duplicate_object then null;
end $$;

drop function if exists public.my_profile();
create function public.my_profile()
returns public.profiles language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid()
$$;

create or replace function public.has_perm(key text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_active and (role = 'admin' or coalesce(permissions ->> key, '') = 'true')
                     from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- require_2fa: when true, sensitive access needs aal2 (TOTP verified session).
-- Users without the flag are unaffected (agent 2FA optional by default).
create or replace function public.twofa_ok()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (not require_2fa)
        or coalesce((auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      from public.profiles where id = auth.uid()), false)
$$;

-- Backfill presets for existing staff who have no permissions yet.
update public.profiles set permissions = jsonb_build_object(
  'menu.orders',true,'menu.dashboard',true,'menu.inventory',true,'menu.warranty',true,
  'menu.staff',true,'menu.targets',true,'menu.calllog',true,'menu.coupons',true,
  'menu.notices',true,'menu.abandoned',true,'menu.reviews',true,'menu.settings',true,
  'orders.view',true,'orders.create',true,'orders.edit',true,'orders.assign',true,
  'orders.payment',true,'customers.view_contact',true,'inventory.view',true,
  'warranty.manage',true,'targets.view',true,'calllog.view',true,'calllog.edit',true,
  'abandoned.view',true,'reviews.moderate',true,'staff.view',true)
where role = 'agent' and (permissions is null or permissions = '{}'::jsonb);

update public.profiles set require_2fa = true
where role in ('admin','manager') and require_2fa = false;

-- Audit log for permission changes (written by admin-users function / RPC).
create table if not exists public.permission_changes (
  id bigint generated always as identity primary key,
  actor_id uuid, target_id uuid, action text not null,
  old_value jsonb, new_value jsonb,
  created_at timestamptz not null default now()
);
alter table public.permission_changes enable row level security;
drop policy if exists "permission_changes admin read" on public.permission_changes;
create policy "permission_changes admin read" on public.permission_changes
  for select to authenticated using (public.has_perm('users.permissions'));

-- Profiles: team managers can read team profiles (for Team & Access list fallback).
drop policy if exists "profiles team read" on public.profiles;
create policy "profiles team read" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_perm('users.permissions') or public.has_perm('users.invite'));

-- Orders RLS (additive permissive; existing live policies remain).
-- Agent edit lock is enforced by a RESTRICTIVE policy below, so it applies
-- even where older permissive policies would allow the update.
alter table public.orders enable row level security;
drop policy if exists "orders perm view" on public.orders;
create policy "orders perm view" on public.orders for select to authenticated
  using (public.has_perm('orders.view') and public.twofa_ok());
drop policy if exists "orders perm create" on public.orders;
create policy "orders perm create" on public.orders for insert to authenticated
  with check (public.has_perm('orders.create') and public.twofa_ok());
drop policy if exists "orders perm edit" on public.orders;
create policy "orders perm edit" on public.orders for update to authenticated
  using (public.has_perm('orders.edit') and public.twofa_ok())
  with check (public.has_perm('orders.edit') and public.twofa_ok());
drop policy if exists "orders perm delete" on public.orders;
create policy "orders perm delete" on public.orders for delete to authenticated
  using (public.has_perm('orders.delete') and public.twofa_ok());

-- RESTRICTIVE agent lock: role=agent may update an order only within
-- 30 minutes of creation and before delivery in progress ('shipped' onward).
-- Supervisor/manager/admin/inventory/developer unaffected by this policy.
drop policy if exists "orders agent edit window" on public.orders;
create policy "orders agent edit window" on public.orders
  as restrictive for update to authenticated
  using (
    public.my_role() is distinct from 'agent'
    or (created_at > now() - interval '30 minutes'
        and status not in ('shipped','delivered','returned','refunded'))
  )
  with check (
    public.my_role() is distinct from 'agent'
    or (created_at > now() - interval '30 minutes'
        and status not in ('shipped','delivered','returned','refunded'))
  );

-- Products: split write by permission (public read of active stays as-is).
drop policy if exists "products perm insert" on public.products;
create policy "products perm insert" on public.products for insert to authenticated
  with check (public.has_perm('products.create') and public.twofa_ok());
drop policy if exists "products perm update" on public.products;
create policy "products perm update" on public.products for update to authenticated
  using (public.has_perm('products.edit') and public.twofa_ok())
  with check (public.has_perm('products.edit') and public.twofa_ok());
drop policy if exists "products perm delete" on public.products;
create policy "products perm delete" on public.products for delete to authenticated
  using (public.has_perm('products.delete') and public.twofa_ok());

-- Finance tables if present (guarded; names from ERP usage).
do $$
declare t text;
begin
  foreach t in array array['accounts','expenses','cash_entries'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists %I on public.%I', t || ' perm view', t);
      execute format('create policy %I on public.%I for select to authenticated using (public.has_perm(''accounts.view'') and public.twofa_ok())', t || ' perm view', t);
      execute format('drop policy if exists %I on public.%I', t || ' perm edit', t);
      execute format('create policy %I on public.%I for all to authenticated using (public.has_perm(''accounts.edit'') and public.twofa_ok()) with check (public.has_perm(''accounts.edit'') and public.twofa_ok())', t || ' perm edit', t);
    end if;
  end loop;
end $$;

-- Staff roster link to login profile (optional).
do $$
begin
  if to_regclass('public.staff') is not null then
    alter table public.staff add column if not exists profile_id uuid references public.profiles(id);
  end if;
end $$;
