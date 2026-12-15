-- Gadgethobe: fix Power Bank product names in DB to approved catalog names
-- (~/workspace/gadgethobe-catalog/power-bank-batch-1.json, Chief approved 2026-12-15)
-- Idempotent. Matches active Power Bank rows by model token + approved price.
-- Changes ONLY name (and brand, where it was wrong). Price/stock untouched.
-- Safe to run more than once.

with approved(model_token, approved_name, approved_brand, approved_price) as (
  values
    ('PA-92', 'Awei PA-92 22.5W Power Bank', 'Awei', 1650),
    ('PA-90', 'Awei PA-90 22.5W Power Bank', 'Awei', 1550),
    ('PA-37', 'Awei PA-37 22.5W PD Power Bank', 'Awei', 1750),
    ('P175K', 'Awei P175K Outdoor Power Bank', 'Awei', 2650),
    ('P32K', 'Awei P32K Dual-USB Power Bank', 'Awei', 1000),
    ('P88K', 'Awei P88K Mini Power Bank', 'Awei', 1550),
    ('FKBN0', 'VENTION FKBN0-C LED Display Power Bank', 'Vention', 2350),
    ('FKBL0', 'VENTION FKBL0-C Power Bank', 'Vention', 2350),
    ('JR-L017', 'Joyroom JR-L017 Dual Cable Power Bank', 'Joyroom', 1600),
    ('A1654', 'Anker MagGo A1654 Smart Display Power Bank', 'Anker', 7450),
    ('M40', 'Acefast M40 Magnetic Wireless Power Bank', 'Acefast', 2400),
    ('PB727', 'UGREEN Nexode PB727 Power Bank', 'UGREEN', 3800),
    ('PB541', 'UGREEN PB541 Power Bank', 'UGREEN', 4300),
    ('A1116', 'Anker Zolo A1116 Power Bank', 'Anker', 3350),
    ('PB20E', 'QCY HyperCharge PB20E Power Bank', 'QCY', 3950),
    ('PA-12', 'Awei PA-12 Power Bank', 'Awei', 2200),
    ('PX125', 'Foneng PX125 Power Bank', 'Foneng', 2099),
    ('JR-PBF17', 'Joyroom JR-PBF17 Power Bank', 'Joyroom', 1850),
    ('A110D', 'Anker Zolo A110D Power Bank', 'Anker', 2400),
    ('M17', 'Acefast M17 Magnetic Wireless Power Bank', 'Acefast', 2500)
),
candidates as (
  select p.id, a.approved_name, a.approved_brand,
         row_number() over (partition by a.approved_name order by p.created_at) as rn
  from public.products p
  join approved a
    on p.name ilike '%' || a.model_token || '%'
   and p.price = a.approved_price
  where p.active = true
    and p.category = 'Power Bank'
    and p.name <> a.approved_name
    and not exists (
      select 1 from public.products q
      where q.active = true and q.name = a.approved_name
    )
)
update public.products p
set name = c.approved_name,
    brand = c.approved_brand
from candidates c
where p.id = c.id and c.rn = 1;

-- Deactivate any remaining active duplicate/wrong-name rows for the same
-- model+price once the approved-name row exists (e.g. leftover sample rows),
-- plus any leftover 'oraimo' Power Bank sample rows. Orders untouched.
with approved(model_token, approved_name, approved_price) as (
  values
    ('PA-92', 'Awei PA-92 22.5W Power Bank', 1650),
    ('PA-90', 'Awei PA-90 22.5W Power Bank', 1550),
    ('PA-37', 'Awei PA-37 22.5W PD Power Bank', 1750),
    ('P175K', 'Awei P175K Outdoor Power Bank', 2650),
    ('P32K', 'Awei P32K Dual-USB Power Bank', 1000),
    ('P88K', 'Awei P88K Mini Power Bank', 1550),
    ('FKBN0', 'VENTION FKBN0-C LED Display Power Bank', 2350),
    ('FKBL0', 'VENTION FKBL0-C Power Bank', 2350),
    ('JR-L017', 'Joyroom JR-L017 Dual Cable Power Bank', 1600),
    ('A1654', 'Anker MagGo A1654 Smart Display Power Bank', 7450),
    ('M40', 'Acefast M40 Magnetic Wireless Power Bank', 2400),
    ('PB727', 'UGREEN Nexode PB727 Power Bank', 3800),
    ('PB541', 'UGREEN PB541 Power Bank', 4300),
    ('A1116', 'Anker Zolo A1116 Power Bank', 3350),
    ('PB20E', 'QCY HyperCharge PB20E Power Bank', 3950),
    ('PA-12', 'Awei PA-12 Power Bank', 2200),
    ('PX125', 'Foneng PX125 Power Bank', 2099),
    ('JR-PBF17', 'Joyroom JR-PBF17 Power Bank', 1850),
    ('A110D', 'Anker Zolo A110D Power Bank', 2400),
    ('M17', 'Acefast M17 Magnetic Wireless Power Bank', 2500)
)
update public.products p
set active = false
where p.active = true
  and p.category = 'Power Bank'
  and (
    p.name ilike 'oraimo%'
    or exists (
      select 1 from approved a
      where p.name ilike '%' || a.model_token || '%'
        and p.price = a.approved_price
        and p.name <> a.approved_name
        and exists (
          select 1 from public.products q
          where q.active = true and q.name = a.approved_name
        )
    )
  );

-- Verify (read-only): should list the 20 approved names, no oraimo/wrong names.
select name, brand, price, stock, active
from public.products
where category = 'Power Bank' and active = true
order by name;
