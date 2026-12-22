-- Gadgethobe Super Admin hardening.
-- Mahmud (mhoque.agl@gmail.com) is the ONLY Super Admin. Nobody else can be
-- made admin/super_admin, and core users.* permissions are stripped from
-- every other profile. Additive + re-runnable. Apply in Supabase SQL Editor.
-- Trigger-safe: the protect-profile-privileges trigger (if present) is
-- disabled only for this update and re-enabled immediately after.

-- 1) Widen role check to include super_admin.
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.profiles'::regclass and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%role%';
  if c is not null then execute format('alter table public.profiles drop constraint %I', c); end if;
  alter table public.profiles add constraint profiles_role_check
    check (role in ('customer','super_admin','admin','manager','supervisor','agent','inventory','developer','viewer'));
exception when duplicate_object then null;
end $$;

-- 2) Promote Mahmud to super_admin (trigger-safe), 2FA required.
do $$
begin
  if exists (select 1 from pg_trigger where tgname = 'trg_protect_profile_privileges'
             and tgrelid = 'public.profiles'::regclass and not tgisinternal) then
    execute 'alter table public.profiles disable trigger trg_protect_profile_privileges';
  end if;
  update public.profiles
     set role = 'super_admin', is_active = true, require_2fa = true
   where lower(email) = 'mhoque.agl@gmail.com';
  -- Strip core team permissions from everyone else.
  update public.profiles
     set permissions = coalesce(permissions, '{}'::jsonb)
         - 'users.invite' - 'users.permissions' - 'users.delete'
   where lower(coalesce(email, '')) <> 'mhoque.agl@gmail.com';
  if exists (select 1 from pg_trigger where tgname = 'trg_protect_profile_privileges'
             and tgrelid = 'public.profiles'::regclass and not tgisinternal) then
    execute 'alter table public.profiles enable trigger trg_protect_profile_privileges';
  end if;
end $$;

-- 3) has_perm: super_admin has everything; core users.* only for super_admin.
create or replace function public.has_perm(key text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_active and (
      role = 'super_admin'
      or (role = 'admin' and lower(coalesce(email, '')) = 'mhoque.agl@gmail.com')
      or (key not in ('users.invite', 'users.permissions', 'users.delete')
          and coalesce(permissions ->> key, '') = 'true'))
    from public.profiles where id = auth.uid()), false)
$$;

-- 4) Remove any saved admin/super_admin role-preset defaults.
do $$
begin
  if to_regclass('public.role_presets') is not null then
    delete from public.role_presets where role in ('admin', 'super_admin');
  end if;
end $$;

-- Verify: expect one super_admin row (Mahmud).
-- select email, role, require_2fa from public.profiles where role <> 'customer';
