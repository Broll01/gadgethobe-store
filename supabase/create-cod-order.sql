-- Gadgethobe COD checkout (2026-12-15)
-- Run this whole file once in Supabase Dashboard > SQL Editor.
-- It lets the public website create Cash-on-Delivery orders safely:
-- prices and stock are checked inside the database, never trusted
-- from the browser. Orders table RLS stays closed to the public.

create or replace function public.create_cod_order(
  p_customer_name text,
  p_phone text,
  p_address text,
  p_email text,
  p_items jsonb
)
returns table(order_number text, total numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_email text := left(btrim(coalesce(p_email, '')), 180);
  v_total numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_order_number text;
begin
  if length(v_name) < 2 then
    raise exception 'Please provide your full name.';
  end if;
  if v_phone !~ '^01[0-9]{9}$' then
    raise exception 'Please provide a valid Bangladesh phone number.';
  end if;
  if length(v_address) < 8 then
    raise exception 'Please provide your full delivery address.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 30 then
    raise exception 'Your cart is empty or invalid.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(1, least(20, coalesce((v_item->>'quantity')::integer, 1)));
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid;
    if not found or not v_product.active then
      raise exception 'One or more products are unavailable.';
    end if;
    if v_product.stock < v_qty then
      raise exception 'Insufficient stock for %.', v_product.name;
    end if;
    v_total := v_total + v_product.price * v_qty;
    v_items := v_items || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'unit_price', v_product.price,
      'quantity', v_qty,
      'line_total', v_product.price * v_qty
    );
  end loop;

  if v_total <= 0 or v_total > 1000000 then
    raise exception 'Invalid order total.';
  end if;

  v_order_number := 'GH' || to_char(now(), 'YYMMDDHH24MISS')
                    || upper(substr(md5(random()::text), 1, 4));

  insert into public.orders (
    order_number, customer_name, phone, address, email, items,
    total, payment_method, payment_status, status
  ) values (
    v_order_number, v_name, v_phone, v_address, v_email, v_items,
    v_total, 'cod', 'unpaid', 'pending'
  );

  return query select v_order_number, v_total;
end;
$$;

revoke all on function public.create_cod_order(text, text, text, text, jsonb) from public;
grant execute on function public.create_cod_order(text, text, text, text, jsonb) to anon, authenticated;
