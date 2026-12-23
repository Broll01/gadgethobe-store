-- Scrambled short order ID: GH-XXXXXX
-- Internal serial (order_serial) increments 1,2,3... but customer-facing
-- order_number is a scrambled 6-char code, so order volume/date/source
-- cannot be inferred. Multiplication by an odd constant modulo 2^30 is a
-- bijection, so codes are unique for serials below 2^30.
create sequence if not exists public.order_serial_seq;
alter table public.orders add column if not exists order_serial bigint;

create or replace function public.scrambled_order_code(n bigint)
returns text language plpgsql immutable as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32, no O/0/I/1
  x bigint := (n * 2654435761) % 1073741824; -- mod 2^30
  code text := '';
  i int;
begin
  for i in 1..6 loop
    code := substr(alphabet, (x % 32)::int + 1, 1) || code;
    x := x / 32;
  end loop;
  return code;
end $$;

create or replace function public.assign_order_number()
returns trigger language plpgsql security definer set search_path='public' as $$
begin
  if new.order_serial is null then
    new.order_serial := nextval('public.order_serial_seq');
  end if;
  new.order_number := 'GH-' || public.scrambled_order_code(new.order_serial);
  return new;
end $$;

drop trigger if exists trg_assign_order_number on public.orders;
create trigger trg_assign_order_number
  before insert on public.orders
  for each row execute function public.assign_order_number();

-- Start serial after existing order count so internal serial stays meaningful.
select setval('public.order_serial_seq',
  greatest((select count(*) from public.orders), 1), true);
