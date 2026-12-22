-- Gadgethobe Team & Access: server-saved role preset defaults.
-- Apply once in Supabase SQL Editor. Additive + safe to re-run.
-- When admin saves ticks "as default for this role", they land here and
-- future invites with that role receive them automatically.
create table if not exists public.role_presets (
  role text primary key
    check (role in ('admin','manager','supervisor','agent','inventory','developer','viewer')),
  permissions jsonb not null default '{}'::jsonb,
  require_2fa boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.role_presets enable row level security;
-- No permissive policies: only service_role (admin-users function) reads/writes.
grant select, insert, update, delete on public.role_presets to service_role;
