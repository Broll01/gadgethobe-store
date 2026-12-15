-- Gadgethobe catalog fix 2026-12-15: deactivate wrong old sample Power Bank rows, then import approved batch.
-- Safe: only deactivates the 20 exact old sample names below; orders and the Typecase product are untouched.
update public.products set active=false where name in (
  'Acefast M17 10000mAh 22.5W Magnetic Wireless Power Bank',
  'oraimo PowerBank PA-92 20000mAh 22.5W Fast Charging',
  'oraimo PowerBank PA-90 20000mAh 22.5W Dual Output',
  'oraimo PowerBank PA-37 10000mAh 15W Type-C',
  'oraimo PowerBank P175K 20000mAh 22.5W Built-in Cable',
  'oraimo PowerBank P32K 30000mAh 22.5W',
  'oraimo PowerBank P88K 30000mAh 15W Fast Charging',
  'Faneng FKBN0 10000mAh 20W PD Magnetic Wireless Power Bank',
  'Foneng FKBL0 10000mAh 22.5W Magnetic Wireless Power Bank',
  'JOYROOM JR-L017 10000mAh 22.5W Magnetic Wireless Power Bank',
  'Anker MagGo A1654 10000mAh 15W Magnetic Power Bank',
  'Acefast M40 10000mAh 20W Magnetic Wireless Power Bank',
  'UGREEN PB727 20000mAh 65W Fast Charging Power Bank',
  'UGREEN PB541 10000mAh 30W Fast Charging Power Bank',
  'Anker A1116 10000mAh 22.5W Power Bank',
  'QCY PB20E 10000mAh 22.5W Fast Charging Power Bank',
  'oraimo PowerBank PA-12 10000mAh 10W',
  'Foneng PX125 20000mAh 22.5W Fast Charging Power Bank',
  'JOYROOM JR-PBF17 20000mAh 22.5W Power Bank',
  'Anker A110D 10000mAh 22.5W Built-in Cable Power Bank'
);

-- Gadgethobe Power Bank batch 1 - LIVE import (Chief approved 2026-12-15)
-- Photos for 7 products are embedded in the site (product-images.js, watermarked); rest use placeholder until photos arrive.
-- Stock 5 each is TEMPORARY - Chief to adjust in admin. Warranty only where confirmed.
alter table public.products add column if not exists colors jsonb;
alter table public.products add column if not exists color_images jsonb;

insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei PA-92 22.5W Power Bank', 'Awei', 'Power Bank', 1650, 5, NULL, NULL, '20,000mAh power bank with 22.5W fast charging over USB-A and USB-C, supporting PD, QC and Huawei fast-charge protocols. Rated Capacity: 11,600mAh. Outputs: USB-A + USB-C, each up to 22.5W. Protocols: PD3.0 / QC3.0 / SCP / FCP / AFC. Input: Dual USB-C, 18W. Size Weight: 144.5×69.6×31.3mm, ~350g.', '6 months', '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei PA-92 22.5W Power Bank');
update public.products set brand='Awei', category='Power Bank', price=1650, stock=5, description='20,000mAh power bank with 22.5W fast charging over USB-A and USB-C, supporting PD, QC and Huawei fast-charge protocols. Rated Capacity: 11,600mAh. Outputs: USB-A + USB-C, each up to 22.5W. Protocols: PD3.0 / QC3.0 / SCP / FCP / AFC. Input: Dual USB-C, 18W. Size Weight: 144.5×69.6×31.3mm, ~350g.', warranty='6 months', colors='["Black"]'::jsonb, active=true where name='Awei PA-92 22.5W Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei PA-90 22.5W Power Bank', 'Awei', 'Power Bank', 1550, 5, NULL, NULL, 'Compact 10,000mAh power bank with 22.5W fast charging and dual input options. Outputs: USB-A + USB-C, 22.5W max overall. Protocols: PD / QC / SCP / FCP / AFC. Input: USB-C + Micro-USB. In Box: Cable included.', '6 months', '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei PA-90 22.5W Power Bank');
update public.products set brand='Awei', category='Power Bank', price=1550, stock=5, description='Compact 10,000mAh power bank with 22.5W fast charging and dual input options. Outputs: USB-A + USB-C, 22.5W max overall. Protocols: PD / QC / SCP / FCP / AFC. Input: USB-C + Micro-USB. In Box: Cable included.', warranty='6 months', colors='["Black"]'::jsonb, active=true where name='Awei PA-90 22.5W Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei PA-37 22.5W PD Power Bank', 'Awei', 'Power Bank', 1750, 5, NULL, NULL, '20,000mAh power bank with 22.5W output, PD support and a digital charge display. Outputs: USB-A 22.5W + USB-C 20/22.5W. Protocols: PD + Huawei SuperCharge. Input: Micro-USB + USB-C, 18W. Display: Digital display.', NULL, '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei PA-37 22.5W PD Power Bank');
update public.products set brand='Awei', category='Power Bank', price=1750, stock=5, description='20,000mAh power bank with 22.5W output, PD support and a digital charge display. Outputs: USB-A 22.5W + USB-C 20/22.5W. Protocols: PD + Huawei SuperCharge. Input: Micro-USB + USB-C, 18W. Display: Digital display.', warranty=NULL, colors='["Black"]'::jsonb, active=true where name='Awei PA-37 22.5W PD Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei P175K Outdoor Power Bank', 'Awei', 'Power Bank', 2650, 5, NULL, NULL, 'Rugged 20,000mAh outdoor power bank with 22.5W charging and a bright multi-mode LED lamp. Outputs: 2×USB-A 22.5W + USB-C. Light: 25 LED lamps (Strong / Weak / SOS). Input: USB-C + Micro-USB. Size Weight: 61.5×170×52mm, 396.1g.', '6 months', '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei P175K Outdoor Power Bank');
update public.products set brand='Awei', category='Power Bank', price=2650, stock=5, description='Rugged 20,000mAh outdoor power bank with 22.5W charging and a bright multi-mode LED lamp. Outputs: 2×USB-A 22.5W + USB-C. Light: 25 LED lamps (Strong / Weak / SOS). Input: USB-C + Micro-USB. Size Weight: 61.5×170×52mm, 396.1g.', warranty='6 months', colors='["Black"]'::jsonb, active=true where name='Awei P175K Outdoor Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei P32K Dual-USB Power Bank', 'Awei', 'Power Bank', 1000, 5, NULL, NULL, 'Simple 10,000mAh dual-USB power bank for everyday charging. Standard speed - not fast charging. Outputs: 2×USB-A combined 5V/2.1A.', NULL, '["Black", "White"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei P32K Dual-USB Power Bank');
update public.products set brand='Awei', category='Power Bank', price=1000, stock=5, description='Simple 10,000mAh dual-USB power bank for everyday charging. Standard speed - not fast charging. Outputs: 2×USB-A combined 5V/2.1A.', warranty=NULL, colors='["Black", "White"]'::jsonb, active=true where name='Awei P32K Dual-USB Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei P88K Mini Power Bank', 'Awei', 'Power Bank', 1550, 5, NULL, NULL, 'Mini 10,000mAh power bank with built-in USB-C and Lightning cables, so you can charge without carrying extra leads. Built In Cables: USB-C + Lightning. Outputs: USB-A 22.5W, Lightning cable 12W. Input: USB-C, 18W. Weight: 239g.', NULL, '["Fresh Yellow", "Warm Day White", "Still Night Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei P88K Mini Power Bank');
update public.products set brand='Awei', category='Power Bank', price=1550, stock=5, description='Mini 10,000mAh power bank with built-in USB-C and Lightning cables, so you can charge without carrying extra leads. Built In Cables: USB-C + Lightning. Outputs: USB-A 22.5W, Lightning cable 12W. Input: USB-C, 18W. Weight: 239g.', warranty=NULL, colors='["Fresh Yellow", "Warm Day White", "Still Night Black"]'::jsonb, active=true where name='Awei P88K Mini Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'VENTION FKBN0-C LED Display Power Bank', 'Vention', 'Power Bank', 2350, 5, NULL, NULL, '20,000mAh power bank with LED display, built-in USB-C cable and 22.5W fast charging. Outputs: USB-A 22.5W, USB-C 20W. Built In Cable: USB-C. Display: LED display.', NULL, '["Beige"]'::jsonb, true
where not exists (select 1 from public.products where name = 'VENTION FKBN0-C LED Display Power Bank');
update public.products set brand='Vention', category='Power Bank', price=2350, stock=5, description='20,000mAh power bank with LED display, built-in USB-C cable and 22.5W fast charging. Outputs: USB-A 22.5W, USB-C 20W. Built In Cable: USB-C. Display: LED display.', warranty=NULL, colors='["Beige"]'::jsonb, active=true where name='VENTION FKBN0-C LED Display Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'VENTION FKBL0-C Power Bank', 'Vention', 'Power Bank', 2350, 5, NULL, NULL, '20,000mAh power bank with built-in USB-C cable and dual USB-C input for faster recharging. Outputs: USB-A 22.5W, USB-C 20W (15W simultaneous). Input: Dual USB-C, 18W. Built In Cable: USB-C, 0.17m. Size Weight: 104×69×33.5mm, ~339g.', NULL, '["Blue"]'::jsonb, true
where not exists (select 1 from public.products where name = 'VENTION FKBL0-C Power Bank');
update public.products set brand='Vention', category='Power Bank', price=2350, stock=5, description='20,000mAh power bank with built-in USB-C cable and dual USB-C input for faster recharging. Outputs: USB-A 22.5W, USB-C 20W (15W simultaneous). Input: Dual USB-C, 18W. Built In Cable: USB-C, 0.17m. Size Weight: 104×69×33.5mm, ~339g.', warranty=NULL, colors='["Blue"]'::jsonb, active=true where name='VENTION FKBL0-C Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Joyroom JR-L017 Dual Cable Power Bank', 'Joyroom', 'Power Bank', 1600, 5, NULL, NULL, '10,000mAh power bank with four outputs including built-in USB-C and Lightning cables - charge phone and accessories together. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C port 20W, built-in USB-C 22.5W, built-in Lightning 12W. Protocols: QC3.0 / PD20 / AFC18 / SCP22.5. Input: 18W. Size Weight: 151×68×18mm, 262g. In Box: 0.25m cable + carabiner.', NULL, '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Joyroom JR-L017 Dual Cable Power Bank');
update public.products set brand='Joyroom', category='Power Bank', price=1600, stock=5, description='10,000mAh power bank with four outputs including built-in USB-C and Lightning cables - charge phone and accessories together. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C port 20W, built-in USB-C 22.5W, built-in Lightning 12W. Protocols: QC3.0 / PD20 / AFC18 / SCP22.5. Input: 18W. Size Weight: 151×68×18mm, 262g. In Box: 0.25m cable + carabiner.', warranty=NULL, colors='["Black"]'::jsonb, active=true where name='Joyroom JR-L017 Dual Cable Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Anker MagGo A1654 Smart Display Power Bank', 'Anker', 'Power Bank', 7450, 5, NULL, NULL, 'Premium 10,000mAh magnetic power bank with Qi2 15W wireless charging, smart display, foldable stand and 27W USB-C output. Energy: 38.5Wh. Wireless: Qi2 magnetic, 15W. Outputs: USB-C 27W. Input: 20W, pass-through charging. Size Weight: 107.3×68.8×19.8mm, 250g. Extras: Foldable stand. In Box: 0.6m USB-C cable.', NULL, '["Black", "White", "Violet", "Blue", "Green"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Anker MagGo A1654 Smart Display Power Bank');
update public.products set brand='Anker', category='Power Bank', price=7450, stock=5, description='Premium 10,000mAh magnetic power bank with Qi2 15W wireless charging, smart display, foldable stand and 27W USB-C output. Energy: 38.5Wh. Wireless: Qi2 magnetic, 15W. Outputs: USB-C 27W. Input: 20W, pass-through charging. Size Weight: 107.3×68.8×19.8mm, 250g. Extras: Foldable stand. In Box: 0.6m USB-C cable.', warranty=NULL, colors='["Black", "White", "Violet", "Blue", "Green"]'::jsonb, active=true where name='Anker MagGo A1654 Smart Display Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Acefast M40 Magnetic Wireless Power Bank', 'Acefast', 'Power Bank', 2400, 5, NULL, NULL, '10,000mAh magnetic power bank that wirelessly charges your phone and watch, with a built-in USB-C cable for wired 22.5W charging. Rated Capacity: 5,800mAh. Outputs: USB-C + built-in USB-C cable, 22.5W. Wireless: Magnetic phone 15W, watch 2.5W. Input: 18W. Size Weight: 107.5×68.6×20.5mm, 223g.', NULL, '["Metal Grey"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Acefast M40 Magnetic Wireless Power Bank');
update public.products set brand='Acefast', category='Power Bank', price=2400, stock=5, description='10,000mAh magnetic power bank that wirelessly charges your phone and watch, with a built-in USB-C cable for wired 22.5W charging. Rated Capacity: 5,800mAh. Outputs: USB-C + built-in USB-C cable, 22.5W. Wireless: Magnetic phone 15W, watch 2.5W. Input: 18W. Size Weight: 107.5×68.6×20.5mm, 223g.', warranty=NULL, colors='["Metal Grey"]'::jsonb, active=true where name='Acefast M40 Magnetic Wireless Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'UGREEN Nexode PB727 Power Bank', 'UGREEN', 'Power Bank', 3800, 5, NULL, NULL, 'High-power 10,000mAh power bank with built-in USB-C cable - up to 55W with compatible PPS devices, 45W standard PD. Outputs: Built-in USB-C + USB-C port, up to 55W PPS (Xiaomi/POCO), 45W standard PD. Input: 35W. Weight: 249g.', NULL, '["Light Blue", "Space Gray"]'::jsonb, true
where not exists (select 1 from public.products where name = 'UGREEN Nexode PB727 Power Bank');
update public.products set brand='UGREEN', category='Power Bank', price=3800, stock=5, description='High-power 10,000mAh power bank with built-in USB-C cable - up to 55W with compatible PPS devices, 45W standard PD. Outputs: Built-in USB-C + USB-C port, up to 55W PPS (Xiaomi/POCO), 45W standard PD. Input: 35W. Weight: 249g.', warranty=NULL, colors='["Light Blue", "Space Gray"]'::jsonb, active=true where name='UGREEN Nexode PB727 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'UGREEN PB541 Power Bank', 'UGREEN', 'Power Bank', 4300, 5, NULL, NULL, 'Slim 10,000mAh power bank with 45W USB-C fast charging and a built-in cable. Outputs: Built-in USB-C + USB-C 45W, USB-A 22.5W. Input: 36W. Size Weight: 111×71×17.8mm, ~226g.', NULL, '["Silver"]'::jsonb, true
where not exists (select 1 from public.products where name = 'UGREEN PB541 Power Bank');
update public.products set brand='UGREEN', category='Power Bank', price=4300, stock=5, description='Slim 10,000mAh power bank with 45W USB-C fast charging and a built-in cable. Outputs: Built-in USB-C + USB-C 45W, USB-A 22.5W. Input: 36W. Size Weight: 111×71×17.8mm, ~226g.', warranty=NULL, colors='["Silver"]'::jsonb, active=true where name='UGREEN PB541 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Anker Zolo A1116 Power Bank', 'Anker', 'Power Bank', 3350, 5, NULL, NULL, '10,000mAh power bank with built-in USB-C cable and 45W output for fast phone and tablet charging. Outputs: Built-in USB-C + USB-C port, 45W single connection. Input: 30W. Weight: ~240g.', NULL, '["Black", "White"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Anker Zolo A1116 Power Bank');
update public.products set brand='Anker', category='Power Bank', price=3350, stock=5, description='10,000mAh power bank with built-in USB-C cable and 45W output for fast phone and tablet charging. Outputs: Built-in USB-C + USB-C port, 45W single connection. Input: 30W. Weight: ~240g.', warranty=NULL, colors='["Black", "White"]'::jsonb, active=true where name='Anker Zolo A1116 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'QCY HyperCharge PB20E Power Bank', 'QCY', 'Power Bank', 3950, 5, NULL, NULL, '20,000mAh high-power bank with 65W USB-C output - fast enough for phones, tablets and many laptops. Rated Capacity: 11,600mAh. Outputs: USB-C + built-in USB-C 65W, USB-A 22.5W. Input: 45W. Size Weight: 155×69×31mm, ~473g.', NULL, '["Gold", "Silver", "Gray"]'::jsonb, true
where not exists (select 1 from public.products where name = 'QCY HyperCharge PB20E Power Bank');
update public.products set brand='QCY', category='Power Bank', price=3950, stock=5, description='20,000mAh high-power bank with 65W USB-C output - fast enough for phones, tablets and many laptops. Rated Capacity: 11,600mAh. Outputs: USB-C + built-in USB-C 65W, USB-A 22.5W. Input: 45W. Size Weight: 155×69×31mm, ~473g.', warranty=NULL, colors='["Gold", "Silver", "Gray"]'::jsonb, active=true where name='QCY HyperCharge PB20E Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Awei PA-12 Power Bank', 'Awei', 'Power Bank', 2200, 5, NULL, NULL, 'Large 30,000mAh power bank with 22.5W fast charging for multiple full phone charges. Rated Capacity: 18,000mAh (retailer). Outputs: USB-A 22.5W, USB-C 20W.', NULL, '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Awei PA-12 Power Bank');
update public.products set brand='Awei', category='Power Bank', price=2200, stock=5, description='Large 30,000mAh power bank with 22.5W fast charging for multiple full phone charges. Rated Capacity: 18,000mAh (retailer). Outputs: USB-A 22.5W, USB-C 20W.', warranty=NULL, colors='["Black"]'::jsonb, active=true where name='Awei PA-12 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Foneng PX125 Power Bank', 'Foneng', 'Power Bank', 2099, 5, NULL, NULL, 'Slim 10,000mAh power bank with three outputs and 22.5W fast charging. Outputs: USB-C 20W + 2×USB-A 22.5W. Input: 18W. Size Weight: 110×68×12mm, 188.8g.', NULL, '["Silver", "Dark Gray"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Foneng PX125 Power Bank');
update public.products set brand='Foneng', category='Power Bank', price=2099, stock=5, description='Slim 10,000mAh power bank with three outputs and 22.5W fast charging. Outputs: USB-C 20W + 2×USB-A 22.5W. Input: 18W. Size Weight: 110×68×12mm, 188.8g.', warranty=NULL, colors='["Silver", "Dark Gray"]'::jsonb, active=true where name='Foneng PX125 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Joyroom JR-PBF17 Power Bank', 'Joyroom', 'Power Bank', 1850, 5, NULL, NULL, '10,000mAh power bank with built-in USB-C cable and 22.5W fast charging in a compact body. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C + built-in USB-C 20W. Input: 18W. Size Weight: 109×71.6×20mm, 180g.', NULL, '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Joyroom JR-PBF17 Power Bank');
update public.products set brand='Joyroom', category='Power Bank', price=1850, stock=5, description='10,000mAh power bank with built-in USB-C cable and 22.5W fast charging in a compact body. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C + built-in USB-C 20W. Input: 18W. Size Weight: 109×71.6×20mm, 180g.', warranty=NULL, colors='["Black"]'::jsonb, active=true where name='Joyroom JR-PBF17 Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Anker Zolo A110D Power Bank', 'Anker', 'Power Bank', 2400, 5, NULL, NULL, 'Slim 10,000mAh power bank with built-in USB-C cable and three charging options. Outputs: Built-in USB-C cable + USB-C + USB-A; USB-C 22.5W single, 15W multi. Input: 20W. Size Weight: 140.7×71.7×15.4mm, 229g.', NULL, '["Black", "White"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Anker Zolo A110D Power Bank');
update public.products set brand='Anker', category='Power Bank', price=2400, stock=5, description='Slim 10,000mAh power bank with built-in USB-C cable and three charging options. Outputs: Built-in USB-C cable + USB-C + USB-A; USB-C 22.5W single, 15W multi. Input: 20W. Size Weight: 140.7×71.7×15.4mm, 229g.', warranty=NULL, colors='["Black", "White"]'::jsonb, active=true where name='Anker Zolo A110D Power Bank';
insert into public.products (name, brand, category, price, stock, image_url, badge, description, warranty, colors, active)
select 'Acefast M17 Magnetic Wireless Power Bank', 'Acefast', 'Power Bank', 2500, 5, NULL, NULL, '10,000mAh magnetic wireless power bank with 22.5W wired USB-C charging. No USB-A port. Rated Capacity: 6,000mAh. Outputs: USB-C wired 22.5W. Wireless: Magnetic up to 15W (7.5W MagSafe iPhone). Input: 19.8W. Size Weight: 101×64.5×17mm, 198g.', NULL, '["Black"]'::jsonb, true
where not exists (select 1 from public.products where name = 'Acefast M17 Magnetic Wireless Power Bank');
update public.products set brand='Acefast', category='Power Bank', price=2500, stock=5, description='10,000mAh magnetic wireless power bank with 22.5W wired USB-C charging. No USB-A port. Rated Capacity: 6,000mAh. Outputs: USB-C wired 22.5W. Wireless: Magnetic up to 15W (7.5W MagSafe iPhone). Input: 19.8W. Size Weight: 101×64.5×17mm, 198g.', warranty=NULL, colors='["Black"]'::jsonb, active=true where name='Acefast M17 Magnetic Wireless Power Bank';

