-- Gadgethobe 2FA database enforcement (2026-12-16)
-- Rule: a signed-in user who has a VERIFIED TOTP factor must present an
-- aal2 session (password + authenticator code) to read/write sensitive
-- ERP data. Users without 2FA (staff/customers who have not enrolled)
-- and anonymous storefront traffic are unaffected.
-- Implemented as RESTRICTIVE policies, which AND with existing permissive
-- policies, so no existing policy is replaced.

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select case
    when auth.uid() is null then true
    when not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    ) then true
    else coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
  end;
$$;

revoke all on function public.mfa_satisfied() from public;
grant execute on function public.mfa_satisfied() to authenticated;

do $$
declare
  t text;
  cmd text;
begin
  -- Sensitive ERP tables: all operations require aal2 when 2FA is enrolled.
  foreach t in array array[
    'orders','order_history','order_payments','order_followups',
    'accounts','expenses','cash_entries','coupons','notices','staff',
    'suppliers','purchases','stock_ledger','warranty_claims',
    'agent_targets','call_logs'
  ] loop
    if exists (select 1 from pg_tables where schemaname = 'public' and tablename = t) then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "mfa_aal2_if_enrolled" on public.%I', t);
      execute format(
        'create policy "mfa_aal2_if_enrolled" on public.%I as restrictive for all to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied())',
        t
      );
    end if;
  end loop;

  -- Products: public catalogue reads stay open; writes require aal2 when enrolled.
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'products') then
    foreach cmd in array array['insert','update','delete'] loop
      execute format('drop policy if exists "mfa_aal2_if_enrolled_%s" on public.products', cmd);
      if cmd = 'insert' then
        execute 'create policy "mfa_aal2_if_enrolled_insert" on public.products as restrictive for insert to authenticated with check (public.mfa_satisfied())';
      elsif cmd = 'delete' then
        execute 'create policy "mfa_aal2_if_enrolled_delete" on public.products as restrictive for delete to authenticated using (public.mfa_satisfied())';
      else
        execute format(
          'create policy "mfa_aal2_if_enrolled_%s" on public.products as restrictive for %s to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied())',
          cmd, cmd
        );
      end if;
    end loop;
  end if;

  -- Abandoned carts: checkout inserts/updates stay open; staff read/delete gated.
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'abandoned_carts') then
    foreach cmd in array array['select','delete'] loop
      execute format('drop policy if exists "mfa_aal2_if_enrolled_%s" on public.abandoned_carts', cmd);
      execute format(
        'create policy "mfa_aal2_if_enrolled_%s" on public.abandoned_carts as restrictive for %s to authenticated using (public.mfa_satisfied())',
        cmd, cmd
      );
    end loop;
  end if;

  -- Reviews: public read/submit stay open; staff moderation gated.
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'reviews') then
    foreach cmd in array array['update','delete'] loop
      execute format('drop policy if exists "mfa_aal2_if_enrolled_%s" on public.reviews', cmd);
      if cmd = 'delete' then
        execute 'create policy "mfa_aal2_if_enrolled_delete" on public.reviews as restrictive for delete to authenticated using (public.mfa_satisfied())';
      else
        execute 'create policy "mfa_aal2_if_enrolled_update" on public.reviews as restrictive for update to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied())';
      end if;
    end loop;
  end if;

  -- Profiles: own-row read stays open (needed before the MFA prompt);
  -- writes gated when enrolled.
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'profiles') then
    foreach cmd in array array['update','delete'] loop
      execute format('drop policy if exists "mfa_aal2_if_enrolled_%s" on public.profiles', cmd);
      if cmd = 'delete' then
        execute 'create policy "mfa_aal2_if_enrolled_delete" on public.profiles as restrictive for delete to authenticated using (public.mfa_satisfied())';
      else
        execute 'create policy "mfa_aal2_if_enrolled_update" on public.profiles as restrictive for update to authenticated using (public.mfa_satisfied()) with check (public.mfa_satisfied())';
      end if;
    end loop;
  end if;
end $$;
