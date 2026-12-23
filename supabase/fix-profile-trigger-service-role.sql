-- Fix: protect_profile_privileges silently reverted service_role updates
-- (invite role/permissions assignment), leaving invited users as customer.
-- Allow service_role (server-side Team & Access API) and admins through;
-- everyone else still cannot change own role/permissions/active/2FA flags.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path='public' as $$
begin
  if TG_OP='UPDATE' then
    if coalesce(auth.role(),'')='service_role'
       or session_user in ('postgres','service_role','supabase_admin')
       or public.is_admin() then
      return NEW;
    end if;
    NEW.role:=OLD.role;
    NEW.permissions:=OLD.permissions;
    NEW.is_active:=OLD.is_active;
    NEW.require_2fa:=OLD.require_2fa;
  end if;
  return NEW;
end $$;
alter table public.role_presets add column if not exists require_2fa boolean not null default false;
insert into public.role_presets(role,permissions) values('manager','{"menu.dashboard":true,"menu.orders":true,"menu.inventory":true,"menu.purchases":true,"menu.warranty":true,"menu.accounts":true,"menu.staff":true,"menu.targets":true,"menu.calllog":true,"menu.backup":true,"menu.coupons":true,"menu.notices":true,"menu.abandoned":true,"menu.reviews":true,"menu.settings":true,"menu.admin":true,"orders.view":true,"orders.create":true,"orders.edit":true,"orders.assign":true,"orders.payment":true,"orders.export":true,"orders.pathao_book":true,"customers.view_contact":true,"products.view":true,"products.create":true,"products.edit":true,"products.cost_price":true,"inventory.view":true,"inventory.adjust":true,"purchases.view":true,"purchases.create":true,"purchases.pay":true,"suppliers.manage":true,"warranty.manage":true,"accounts.view":true,"accounts.edit":true,"reports.view":true,"reports.export":true,"coupons.manage":true,"notices.publish":true,"reviews.moderate":true,"abandoned.view":true,"targets.view":true,"targets.edit":true,"calllog.view":true,"calllog.edit":true,"staff.view":true,"staff.manage":true,"settings.manage":true}'::jsonb) on conflict(role) do update set permissions=excluded.permissions, updated_at=now();
insert into public.role_presets(role,permissions) values('supervisor','{"menu.dashboard":true,"menu.orders":true,"menu.inventory":true,"menu.purchases":true,"menu.warranty":true,"menu.accounts":true,"menu.staff":true,"menu.targets":true,"menu.calllog":true,"menu.backup":true,"menu.coupons":true,"menu.notices":true,"menu.abandoned":true,"menu.reviews":true,"menu.settings":true,"menu.admin":true,"orders.view":true,"orders.create":true,"orders.edit":true,"orders.delete":true,"orders.assign":true,"orders.payment":true,"orders.export":true,"orders.pathao_book":true,"customers.view_contact":true,"products.view":true,"products.create":true,"products.edit":true,"products.cost_price":true,"inventory.view":true,"inventory.adjust":true,"purchases.view":true,"purchases.create":true,"purchases.pay":true,"suppliers.manage":true,"warranty.manage":true,"accounts.view":true,"accounts.edit":true,"reports.view":true,"reports.export":true,"coupons.manage":true,"notices.publish":true,"reviews.moderate":true,"abandoned.view":true,"targets.view":true,"targets.edit":true,"calllog.view":true,"calllog.edit":true,"staff.view":true,"staff.manage":true,"settings.manage":true}'::jsonb) on conflict(role) do update set permissions=excluded.permissions, updated_at=now();
insert into public.role_presets(role,permissions) values('inventory','{"menu.orders":true,"menu.dashboard":true,"menu.inventory":true,"menu.purchases":true,"menu.warranty":true,"menu.settings":true,"menu.admin":true,"orders.view":true,"orders.edit":true,"orders.pathao_book":true,"customers.view_contact":true,"inventory.view":true,"inventory.adjust":true,"purchases.view":true,"purchases.create":true,"suppliers.manage":true,"warranty.manage":true,"products.view":true}'::jsonb) on conflict(role) do update set permissions=excluded.permissions, updated_at=now();
insert into public.role_presets(role,permissions) values('developer','{"menu.dashboard":true,"menu.admin":true,"menu.settings":true,"products.view":true,"products.create":true,"products.edit":true,"orders.view":true,"reports.view":true}'::jsonb) on conflict(role) do update set permissions=excluded.permissions, updated_at=now();
insert into public.role_presets(role,permissions) values('viewer','{"menu.dashboard":true,"menu.orders":true,"menu.inventory":true,"menu.settings":true,"orders.view":true,"inventory.view":true,"products.view":true,"reports.view":true}'::jsonb) on conflict(role) do update set permissions=excluded.permissions, updated_at=now();
select role,(select count(*) from jsonb_object_keys(permissions)) perm_count,require_2fa from public.role_presets order by role;
