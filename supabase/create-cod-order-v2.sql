-- Gadgethobe COD v2 (prepared 2026-12-15, NOT yet run)
-- Adds delivery area/charge columns and a new RPC that stores them.
-- Current site works with v1 (area+charge appended to address, total shown
-- to customer includes charge). Run this once in Supabase SQL Editor,
-- then switch app.js rpc call to create_cod_order_v2 with p_delivery_area.
alter table public.orders add column if not exists delivery_area text;
alter table public.orders add column if not exists delivery_charge numeric(12,2) not null default 0;
alter table public.orders add column if not exists subtotal numeric(12,2);

create or replace function public.create_cod_order_v2(
  p_customer_name text, p_phone text, p_address text, p_email text,
  p_items jsonb, p_delivery_area text
) returns table(order_number text, subtotal numeric, delivery_charge numeric, total numeric)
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
  v_order_number := 'GH' || to_char(now(),'YYMMDDHH24MISS') || upper(substr(md5(random()::text),1,4));
  insert into public.orders(order_number,customer_name,phone,address,email,items,subtotal,
    delivery_area,delivery_charge,total,payment_method,payment_status,status)
  values(v_order_number,v_name,v_phone,v_address,v_email,v_items,v_subtotal,v_area,v_charge,
    v_subtotal+v_charge,'cod','unpaid','pending');
  return query select v_order_number, v_subtotal, v_charge, v_subtotal+v_charge;
end; $$;
revoke all on function public.create_cod_order_v2(text,text,text,text,jsonb,text) from public;
grant execute on function public.create_cod_order_v2(text,text,text,text,jsonb,text) to anon, authenticated;
