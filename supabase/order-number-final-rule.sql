-- Final Order Number Rule (Gadgethobe): GHD-A601 / GHO-A601
-- GH brand, D=Inside Dhaka O=Outside, month letter A-L, year last digit
-- (Asia/Dhaka), monthly sequential counter per zone, min 2 digits.
create table if not exists public.order_counters(
  counter_key text primary key,
  last_val bigint not null default 0
);
alter table public.order_counters enable row level security;

create or replace function public.generate_gh_order_number(p_delivery_area text)
returns text language plpgsql security definer set search_path='public' as $$
declare
  v_zone text := case when lower(coalesce(p_delivery_area,'')) like '%outside%' then 'O' else 'D' end;
  v_now timestamp := now() at time zone 'Asia/Dhaka';
  v_key text := 'GH' || v_zone || '-' || to_char(v_now,'YYYYMM');
  v_seq bigint;
  v_month_char text := substr('ABCDEFGHIJKL', extract(month from v_now)::int, 1);
  v_year_digit text := substr(to_char(v_now,'YYYY'),4,1);
begin
  insert into public.order_counters(counter_key,last_val) values(v_key,1)
  on conflict(counter_key) do update set last_val=public.order_counters.last_val+1
  returning last_val into v_seq;
  return 'GH' || v_zone || '-' || v_month_char || v_year_digit ||
         lpad(v_seq::text, greatest(2,length(v_seq::text)), '0');
end $$;
revoke all on function public.generate_gh_order_number(text) from public;

-- Assign on every insert (website RPC + ERP manual), based on delivery_area.
create or replace function public.assign_order_number()
returns trigger language plpgsql security definer set search_path='public' as $$
begin
  if new.order_number is null or new.order_number !~ '^GH[DO]-[A-L][0-9][0-9]+$' then
    new.order_number := public.generate_gh_order_number(new.delivery_area);
  end if;
  return new;
end $$;
drop trigger if exists trg_assign_order_number on public.orders;
create trigger trg_assign_order_number
  before insert on public.orders
  for each row execute function public.assign_order_number();

-- Backfill existing orders in created_at order, per zone+month (Asia/Dhaka),
-- and seed counters to the backfilled maxima.
delete from public.order_counters;
with numbered as (
  select id,
    case when lower(coalesce(delivery_area,'')) like '%outside%' then 'O' else 'D' end zone,
    (created_at at time zone 'Asia/Dhaka') local_ts,
    row_number() over (
      partition by case when lower(coalesce(delivery_area,'')) like '%outside%' then 'O' else 'D' end,
                   to_char(created_at at time zone 'Asia/Dhaka','YYYYMM')
      order by created_at,id) rn
  from public.orders
)
update public.orders o set order_number =
  'GH' || n.zone || '-' ||
  substr('ABCDEFGHIJKL', extract(month from n.local_ts)::int,1) ||
  substr(to_char(n.local_ts,'YYYY'),4,1) ||
  lpad(n.rn::text, greatest(2,length(n.rn::text)),'0')
from numbered n where o.id=n.id;

insert into public.order_counters(counter_key,last_val)
select 'GH' || case when lower(coalesce(delivery_area,'')) like '%outside%' then 'O' else 'D' end
       || '-' || to_char(created_at at time zone 'Asia/Dhaka','YYYYMM'),
       count(*)
from public.orders
group by 1
on conflict(counter_key) do update set last_val=excluded.last_val;
