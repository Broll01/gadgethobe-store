-- Gadgethobe storefront sync (Phase 4) — run once in Supabase SQL Editor.
-- 1) abandoned_carts + reviews tables with safe public policies
-- 2) create_cod_order_v3: COD order WITH coupon (validated server-side,
--    discount/coupon stored on the order, used_count incremented once).
--    create_cod_order_v2 cannot accept a coupon, so checkout calls v3 only
--    when a coupon is applied; without this SQL, coupon checkout is blocked
--    with a clear message and normal (no-coupon) checkout keeps using v2.

create table if not exists public.abandoned_carts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  customer_name text,
  items jsonb not null default '[]'::jsonb,
  total numeric(12,2) not null default 0,
  recovered boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.abandoned_carts add column if not exists customer_name text;
alter table public.abandoned_carts add column if not exists recovered boolean not null default false;
alter table public.abandoned_carts add column if not exists updated_at timestamptz not null default now();

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  product_name text,
  name text not null,
  rating integer not null check (rating between 1 and 5),
  comment text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.reviews add column if not exists product_name text;
alter table public.reviews add column if not exists approved boolean not null default false;

alter table public.abandoned_carts enable row level security;
alter table public.reviews enable row level security;

-- Staff helper: profiles.role in admin/supervisor/agent
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
                 where p.id = auth.uid() and p.role in ('admin','supervisor','agent'));
$$;

-- Abandoned carts: anyone may save their own cart (upsert by phone);
-- only staff can read/update/delete the list. No public read.
grant insert, update on public.abandoned_carts to anon, authenticated;
grant select, insert, update, delete on public.abandoned_carts to authenticated;
revoke select, delete on public.abandoned_carts from anon;
drop policy if exists "anyone_save_abandoned_cart" on public.abandoned_carts;
create policy "anyone_save_abandoned_cart" on public.abandoned_carts
  for insert to anon, authenticated with check (phone ~ '^01[0-9]{9}$');
drop policy if exists "anyone_update_abandoned_cart" on public.abandoned_carts;
create policy "anyone_update_abandoned_cart" on public.abandoned_carts
  for update to anon, authenticated using (true) with check (phone ~ '^01[0-9]{9}$');
drop policy if exists "staff_read_abandoned_carts" on public.abandoned_carts;
create policy "staff_read_abandoned_carts" on public.abandoned_carts
  for select to authenticated using (public.is_staff());
drop policy if exists "staff_delete_abandoned_carts" on public.abandoned_carts;
create policy "staff_delete_abandoned_carts" on public.abandoned_carts
  for delete to authenticated using (public.is_staff());

-- Reviews: public reads approved only; anyone may submit (unapproved);
-- staff approve/delete.
grant select, insert on public.reviews to anon, authenticated;
grant update, delete on public.reviews to authenticated;
drop policy if exists "public_read_approved_reviews" on public.reviews;
create policy "public_read_approved_reviews" on public.reviews
  for select to anon, authenticated using (approved = true or public.is_staff());
drop policy if exists "anyone_submit_review" on public.reviews;
create policy "anyone_submit_review" on public.reviews
  for insert to anon, authenticated
  with check (approved = false and rating between 1 and 5 and length(btrim(name)) >= 2);
drop policy if exists "staff_update_reviews" on public.reviews;
create policy "staff_update_reviews" on public.reviews
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "staff_delete_reviews" on public.reviews;
create policy "staff_delete_reviews" on public.reviews
  for delete to authenticated using (public.is_staff());

-- COD order with coupon. Same validation/pricing as v2 (server-side prices),
-- plus coupon lookup: active, not expired, usage limit, min order,
-- percent (floored, optional max cap) or fixed discount.
create or replace function public.create_cod_order_v3(
  p_customer_name text, p_phone text, p_address text, p_email text,
  p_items jsonb, p_delivery_area text, p_coupon text
) returns table(order_number text, subtotal numeric, delivery_charge numeric,
                discount numeric, coupon text, total numeric)
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(coalesce(p_customer_name,''));
  v_phone text := btrim(coalesce(p_phone,''));
  v_address text := btrim(coalesce(p_address,''));
  v_email text := left(btrim(coalesce(p_email,'')),180);
  v_area text := case when p_delivery_area='outside' then 'outside' else 'inside' end;
  v_charge numeric := case when p_delivery_area='outside' then 100 else 60 end;
  v_subtotal numeric := 0; v_items jsonb := '[]'::jsonb;
  v_item jsonb; v_product public.products%rowtype; v_qty integer; v_order_number text;
  v_coupon public.coupons%rowtype; v_discount numeric := 0; v_code text := upper(btrim(coalesce(p_coupon,'')));
begin
  if length(v_name) < 2 then raise exception 'Please provide your full name.'; end if;
  if v_phone !~ '^01[0-9]{9}$' then raise exception 'Please provide a valid Bangladesh phone number.'; end if;
  if length(v_address) < 8 then raise exception 'Please provide your full delivery address.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Your cart is empty or invalid.'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := greatest(1, least(20, coalesce((v_item->>'quantity')::integer,1)));
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid;
    if not found or not v_product.active then raise exception 'One or more products are unavailable.'; end if;
    if v_product.stock < v_qty then raise exception 'Insufficient stock for %.', v_product.name; end if;
    v_subtotal := v_subtotal + v_product.price * v_qty;
    v_items := v_items || jsonb_build_object('product_id',v_product.id,'product_name',v_product.name,
      'unit_price',v_product.price,'quantity',v_qty,'line_total',v_product.price*v_qty);
  end loop;
  if v_subtotal <= 0 or v_subtotal > 1000000 then raise exception 'Invalid order total.'; end if;

  if v_code <> '' then
    select * into v_coupon from public.coupons where upper(code) = v_code for update;
    if not found or coalesce(v_coupon.active,true) = false then
      raise exception 'This coupon is not valid.'; end if;
    if v_coupon.expires_at is not null and v_coupon.expires_at < current_date then
      raise exception 'This coupon has expired.'; end if;
    if v_coupon.usage_limit is not null and coalesce(v_coupon.used_count,0) >= v_coupon.usage_limit then
      raise exception 'This coupon has reached its usage limit.'; end if;
    if v_subtotal < coalesce(v_coupon.min_order,0) then
      raise exception 'This coupon needs a minimum order of %.', v_coupon.min_order; end if;
    if v_coupon.discount_type = 'percent' then
      v_discount := floor(v_subtotal * coalesce(v_coupon.discount_value,0) / 100);
    else
      v_discount := coalesce(v_coupon.discount_value,0);
    end if;
    if coalesce(v_coupon.max_discount,0) > 0 then
      v_discount := least(v_discount, v_coupon.max_discount);
    end if;
    v_discount := greatest(0, least(v_discount, v_subtotal));
    if v_discount <= 0 then raise exception 'This coupon gives no discount on this cart.'; end if;
    update public.coupons set used_count = coalesce(used_count,0) + 1 where id = v_coupon.id;
  end if;

  v_order_number := 'GH' || to_char(now(),'YYMMDDHH24MISS') || upper(substr(md5(random()::text),1,4));
  insert into public.orders(order_number,customer_name,phone,address,email,items,subtotal,
    delivery_area,delivery_charge,discount,coupon,total,payment_method,payment_status,status,order_source,order_concern)
  values(v_order_number,v_name,v_phone,v_address,v_email,v_items,v_subtotal,v_area,v_charge,
    v_discount, nullif(v_code,''), v_subtotal - v_discount + v_charge,'cod','unpaid','pending','Website','Gadgethobe');
  -- mark abandoned cart recovered for this phone
  update public.abandoned_carts set recovered = true, updated_at = now() where phone = v_phone;
  return query select v_order_number, v_subtotal, v_charge, v_discount,
                      nullif(v_code,''), v_subtotal - v_discount + v_charge;
end; $$;
revoke all on function public.create_cod_order_v3(text,text,text,text,jsonb,text,text) from public;
grant execute on function public.create_cod_order_v3(text,text,text,text,jsonb,text,text) to anon, authenticated;

notify pgrst, 'reload schema';
