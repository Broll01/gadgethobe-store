import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CONFIG = window.GADGETHOBE_CONFIG || {};
const supabase = CONFIG.supabaseUrl && CONFIG.supabaseAnonKey
  ? createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey) : null;

const powerBankCatalogue = [{"id": "gh-pb-1", "name": "Awei PA-92 22.5W Power Bank", "brand": "Awei", "category": "Power Bank", "description": "20,000mAh power bank with 22.5W fast charging over USB-A and USB-C, supporting PD, QC and Huawei fast-charge protocols. Rated Capacity: 11,600mAh. Outputs: USB-A + USB-C, each up to 22.5W. Protocols: PD3.0 / QC3.0 / SCP / FCP / AFC. Input: Dual USB-C, 18W. Size Weight: 144.5×69.6×31.3mm, ~350g.", "price": 1650, "image_url": "", "badge": "", "stock": 5, "warranty": "6 months", "colors": ["Black"]}, {"id": "gh-pb-2", "name": "Awei PA-90 22.5W Power Bank", "brand": "Awei", "category": "Power Bank", "description": "Compact 10,000mAh power bank with 22.5W fast charging and dual input options. Outputs: USB-A + USB-C, 22.5W max overall. Protocols: PD / QC / SCP / FCP / AFC. Input: USB-C + Micro-USB. In Box: Cable included.", "price": 1550, "image_url": "", "badge": "", "stock": 5, "warranty": "6 months", "colors": ["Black"]}, {"id": "gh-pb-3", "name": "Awei PA-37 22.5W PD Power Bank", "brand": "Awei", "category": "Power Bank", "description": "20,000mAh power bank with 22.5W output, PD support and a digital charge display. Outputs: USB-A 22.5W + USB-C 20/22.5W. Protocols: PD + Huawei SuperCharge. Input: Micro-USB + USB-C, 18W. Display: Digital display.", "price": 1750, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black"]}, {"id": "gh-pb-4", "name": "Awei P175K Outdoor Power Bank", "brand": "Awei", "category": "Power Bank", "description": "Rugged 20,000mAh outdoor power bank with 22.5W charging and a bright multi-mode LED lamp. Outputs: 2×USB-A 22.5W + USB-C. Light: 25 LED lamps (Strong / Weak / SOS). Input: USB-C + Micro-USB. Size Weight: 61.5×170×52mm, 396.1g.", "price": 2650, "image_url": "", "badge": "", "stock": 5, "warranty": "6 months", "colors": ["Black"]}, {"id": "gh-pb-5", "name": "Awei P32K Dual-USB Power Bank", "brand": "Awei", "category": "Power Bank", "description": "Simple 10,000mAh dual-USB power bank for everyday charging. Standard speed - not fast charging. Outputs: 2×USB-A combined 5V/2.1A.", "price": 1000, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black", "White"]}, {"id": "gh-pb-6", "name": "Awei P88K Mini Power Bank", "brand": "Awei", "category": "Power Bank", "description": "Mini 10,000mAh power bank with built-in USB-C and Lightning cables, so you can charge without carrying extra leads. Built In Cables: USB-C + Lightning. Outputs: USB-A 22.5W, Lightning cable 12W. Input: USB-C, 18W. Weight: 239g.", "price": 1550, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Fresh Yellow", "Warm Day White", "Still Night Black"]}, {"id": "gh-pb-7", "name": "VENTION FKBN0-C LED Display Power Bank", "brand": "Vention", "category": "Power Bank", "description": "20,000mAh power bank with LED display, built-in USB-C cable and 22.5W fast charging. Outputs: USB-A 22.5W, USB-C 20W. Built In Cable: USB-C. Display: LED display.", "price": 2350, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Beige"]}, {"id": "gh-pb-8", "name": "VENTION FKBL0-C Power Bank", "brand": "Vention", "category": "Power Bank", "description": "20,000mAh power bank with built-in USB-C cable and dual USB-C input for faster recharging. Outputs: USB-A 22.5W, USB-C 20W (15W simultaneous). Input: Dual USB-C, 18W. Built In Cable: USB-C, 0.17m. Size Weight: 104×69×33.5mm, ~339g.", "price": 2350, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Blue"]}, {"id": "gh-pb-9", "name": "Joyroom JR-L017 Dual Cable Power Bank", "brand": "Joyroom", "category": "Power Bank", "description": "10,000mAh power bank with four outputs including built-in USB-C and Lightning cables - charge phone and accessories together. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C port 20W, built-in USB-C 22.5W, built-in Lightning 12W. Protocols: QC3.0 / PD20 / AFC18 / SCP22.5. Input: 18W. Size Weight: 151×68×18mm, 262g. In Box: 0.25m cable + carabiner.", "price": 1600, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black"]}, {"id": "gh-pb-10", "name": "Anker MagGo A1654 Smart Display Power Bank", "brand": "Anker", "category": "Power Bank", "description": "Premium 10,000mAh magnetic power bank with Qi2 15W wireless charging, smart display, foldable stand and 27W USB-C output. Energy: 38.5Wh. Wireless: Qi2 magnetic, 15W. Outputs: USB-C 27W. Input: 20W, pass-through charging. Size Weight: 107.3×68.8×19.8mm, 250g. Extras: Foldable stand. In Box: 0.6m USB-C cable.", "price": 7450, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black", "White", "Violet", "Blue", "Green"]}, {"id": "gh-pb-11", "name": "Acefast M40 Magnetic Wireless Power Bank", "brand": "Acefast", "category": "Power Bank", "description": "10,000mAh magnetic power bank that wirelessly charges your phone and watch, with a built-in USB-C cable for wired 22.5W charging. Rated Capacity: 5,800mAh. Outputs: USB-C + built-in USB-C cable, 22.5W. Wireless: Magnetic phone 15W, watch 2.5W. Input: 18W. Size Weight: 107.5×68.6×20.5mm, 223g.", "price": 2400, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Metal Grey"]}, {"id": "gh-pb-12", "name": "UGREEN Nexode PB727 Power Bank", "brand": "UGREEN", "category": "Power Bank", "description": "High-power 10,000mAh power bank with built-in USB-C cable - up to 55W with compatible PPS devices, 45W standard PD. Outputs: Built-in USB-C + USB-C port, up to 55W PPS (Xiaomi/POCO), 45W standard PD. Input: 35W. Weight: 249g.", "price": 3800, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Light Blue", "Space Gray"]}, {"id": "gh-pb-13", "name": "UGREEN PB541 Power Bank", "brand": "UGREEN", "category": "Power Bank", "description": "Slim 10,000mAh power bank with 45W USB-C fast charging and a built-in cable. Outputs: Built-in USB-C + USB-C 45W, USB-A 22.5W. Input: 36W. Size Weight: 111×71×17.8mm, ~226g.", "price": 4300, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Silver"]}, {"id": "gh-pb-14", "name": "Anker Zolo A1116 Power Bank", "brand": "Anker", "category": "Power Bank", "description": "10,000mAh power bank with built-in USB-C cable and 45W output for fast phone and tablet charging. Outputs: Built-in USB-C + USB-C port, 45W single connection. Input: 30W. Weight: ~240g.", "price": 3350, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black", "White"]}, {"id": "gh-pb-15", "name": "QCY HyperCharge PB20E Power Bank", "brand": "QCY", "category": "Power Bank", "description": "20,000mAh high-power bank with 65W USB-C output - fast enough for phones, tablets and many laptops. Rated Capacity: 11,600mAh. Outputs: USB-C + built-in USB-C 65W, USB-A 22.5W. Input: 45W. Size Weight: 155×69×31mm, ~473g.", "price": 3950, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Gold", "Silver", "Gray"]}, {"id": "gh-pb-16", "name": "Awei PA-12 Power Bank", "brand": "Awei", "category": "Power Bank", "description": "Large 30,000mAh power bank with 22.5W fast charging for multiple full phone charges. Rated Capacity: 18,000mAh (retailer). Outputs: USB-A 22.5W, USB-C 20W.", "price": 2200, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black"]}, {"id": "gh-pb-17", "name": "Foneng PX125 Power Bank", "brand": "Foneng", "category": "Power Bank", "description": "Slim 10,000mAh power bank with three outputs and 22.5W fast charging. Outputs: USB-C 20W + 2×USB-A 22.5W. Input: 18W. Size Weight: 110×68×12mm, 188.8g.", "price": 2099, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Silver", "Dark Gray"]}, {"id": "gh-pb-18", "name": "Joyroom JR-PBF17 Power Bank", "brand": "Joyroom", "category": "Power Bank", "description": "10,000mAh power bank with built-in USB-C cable and 22.5W fast charging in a compact body. Rated Capacity: 6,000mAh. Outputs: USB-A 22.5W, USB-C + built-in USB-C 20W. Input: 18W. Size Weight: 109×71.6×20mm, 180g.", "price": 1850, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black"]}, {"id": "gh-pb-19", "name": "Anker Zolo A110D Power Bank", "brand": "Anker", "category": "Power Bank", "description": "Slim 10,000mAh power bank with built-in USB-C cable and three charging options. Outputs: Built-in USB-C cable + USB-C + USB-A; USB-C 22.5W single, 15W multi. Input: 20W. Size Weight: 140.7×71.7×15.4mm, 229g.", "price": 2400, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black", "White"]}, {"id": "gh-pb-20", "name": "Acefast M17 Magnetic Wireless Power Bank", "brand": "Acefast", "category": "Power Bank", "description": "10,000mAh magnetic wireless power bank with 22.5W wired USB-C charging. No USB-A port. Rated Capacity: 6,000mAh. Outputs: USB-C wired 22.5W. Wireless: Magnetic up to 15W (7.5W MagSafe iPhone). Input: 19.8W. Size Weight: 101×64.5×17mm, 198g.", "price": 2500, "image_url": "", "badge": "", "stock": 5, "warranty": null, "colors": ["Black"]}];
let products = [...powerBankCatalogue], category = "All", sortMode = "featured", inStockOnly = false, brandFilter = "All", detailId = null, cart = JSON.parse(localStorage.getItem("gh-cart") || "[]");
// Old carts may hold wrong sample names (e.g. oraimo PA-92); rename to approved catalog name.
(function normalizeCartNames(){const tokens=["PA-92","PA-90","PA-37","P175K","P32K","P88K","FKBN0","FKBL0","JR-L017","A1654","M40","PB727","PB541","A1116","PB20E","PA-12","PX125","JR-PBF17","A110D","M17"];let changed=false;cart=cart.filter(i=>{const hit=powerBankCatalogue.find((p,ix)=>String(i.name||"").toUpperCase().includes(tokens[ix]));if(hit&&i.name!==hit.name){i.name=hit.name;i.price=hit.price;changed=true}return !/oraimo/i.test(i.name||"")});if(changed)localStorage.setItem("gh-cart",JSON.stringify(cart))})();

const CATEGORY_ALIASES = {"Power":"Power Bank","Wearables":"Smart Watch","Accessories":"Cover & Protectors","Chargers":"Chargers & Adapters","Covers":"Cover & Protectors","Cases":"Cover & Protectors","Tripods":"Tripods & Monopods","Monopods":"Tripods & Monopods"};
const CATEGORY_ICONS = {"Smart Watch":"◷","Smart Band":"◎","Audio":"♫","Chargers & Adapters":"ϟ","Cover & Protectors":"▢","Power Bank":"▭","Drone":"✦","Action Camera":"▣","Smart Tag":"⌖","Multiplugs":"⌘","Car Accessories":"⬢","Gaming":"✚","Smart TV Box":"▤","Tripods & Monopods":"△","Gimbal":"◐"};
const normCategory = c => CATEGORY_ALIASES[String(c||"").trim()] || String(c||"Gadgets").trim();
const $ = s => document.querySelector(s);
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const safe = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const PRODUCT_IMAGES = window.GADGETHOBE_PRODUCT_IMAGES || {};
const PLACEHOLDER = "/placeholder.svg";
function productImage(p, color){ const e=PRODUCT_IMAGES[p.name]; if(color && e?.colors?.[color]) return e.colors[color]; if(e?.default) return e.default; return PLACEHOLDER; }
let detailColor = "", detailQty = 1;
const slugify = n => String(n||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const productUrl = p => "/product/" + slugify(p.name);
const isProductPage = () => location.pathname.startsWith("/product/");
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)}
async function loadProducts(){
  // Only approved catalog products may show. Old sample/seed rows in the DB
  // (wrong brand/price) are ignored until cleanup SQL deactivates them.
  const approved=new Map(powerBankCatalogue.map(p=>[p.name.toLowerCase(),p]));
  if(supabase){const {data,error}=await supabase.from("products").select("id,name,category,description,price,image_url,badge,stock,active").eq("active",true).order("created_at",{ascending:false});
    if(!error && data?.length){
      let extra=new Map();
      try{const opt=await supabase.from("products").select("id,brand,warranty,colors,color_images").eq("active",true);if(!opt.error&&opt.data)extra=new Map(opt.data.map(x=>[String(x.id),x]));}catch(_){}
      const merged=[];const seen=new Set();
      for(const row of data){const key=String(row.name).toLowerCase();const base=approved.get(key);
        if(base){merged.push({...base,...(extra.get(String(row.id))||{}),id:row.id,stock:row.stock,price:base.price,description:base.description,warranty:base.warranty,colors:base.colors,brand:base.brand});seen.add(key);}
        else if(row.name==="Typecase FlexBook Touch series Keyboard Case for iPad"){merged.push({...row,...(extra.get(String(row.id))||{})});}}
      for(const p of powerBankCatalogue)if(!seen.has(p.name.toLowerCase()))merged.push(p);
      products=merged;
    } else if(error) console.warn("Product load:",error.message);}
  populateBrands();renderProducts();route();
}
function populateBrands(){const sel=$("#brandSelect");if(!sel)return;const brands=[...new Set(products.map(p=>p.brand).filter(Boolean))].sort();sel.innerHTML='<option value="All">All brands</option>'+brands.map(b=>`<option value="${safe(b)}">${safe(b)}</option>`).join("");sel.value=brandFilter;}
function renderProducts(){
  const q=$("#searchInput").value.trim().toLowerCase();
  let shown=products.filter(p=>{
    const cat=normCategory(p.category);
    if(category!=="All"&&cat!==category)return false;
    if(inStockOnly&&Number(p.stock)<=0)return false;
    if(brandFilter!=="All"&&(p.brand||"")!==brandFilter)return false;
    if(q&&!(p.name+" "+(p.brand||"")+" "+((p.colors||[]).join(" "))+" "+cat+" "+(p.description||"")).toLowerCase().includes(q))return false;
    return true;
  });
  if(sortMode==="price-low")shown=[...shown].sort((a,b)=>Number(a.price)-Number(b.price));
  else if(sortMode==="price-high")shown=[...shown].sort((a,b)=>Number(b.price)-Number(a.price));
  else if(sortMode==="name")shown=[...shown].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  $("#resultCount").textContent=`${shown.length} product${shown.length===1?"":"s"} found${category!=="All"?" in "+category:""}`;
  $("#productGrid").innerHTML=shown.map(p=>{const cat=normCategory(p.category),out=Number(p.stock)<=0;return `<article class="product-card" data-detail="${safe(p.id)}" data-slug="${slugify(p.name)}" tabindex="0" role="button" aria-label="View ${safe(p.name)}"><div class="product-image"><img src="${safe(productImage(p))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/placeholder.svg'">${p.badge?`<span class="product-badge">${safe(p.badge)}</span>`:""}</div><div class="product-info"><span class="product-category">${safe(cat)}</span><h3>${safe(p.name)}</h3>${p.brand?`<p class="product-brand">${safe(p.brand)}</p>`:""}<p class="product-desc">${safe(p.description||"Explore this gadget at GadgetHobe.")}</p><p class="stock-line ${out?"out":"in"}">${out?"Out of stock":"In stock"}${p.warranty?" · "+safe(p.warranty):""}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${safe(p.id)}" ${out?"disabled":""}>${out?"Out of stock":"+ Add"}</button></div></div></article>`}).join("") || `<p class="empty-state">${category!=="All"&&!q?safe(category)+" products are coming soon. Please check Power Bank or All gadgets for available items.":"No products found. Try another search or category."}</p>`;
}
function setCategory(next){
  category=next;
  document.querySelectorAll("[data-category]").forEach(x=>x.classList.toggle("active",x.dataset.category===next));
  renderProducts();
}
function openDetail(id){
  const p=products.find(x=>String(x.id)===String(id));if(!p)return;detailId=p.id;
  const cat=normCategory(p.category),out=Number(p.stock)<=0;
  $("#detailCategory").textContent=cat.toUpperCase();$("#detailName").textContent=p.name;
  detailColor=(p.colors&&p.colors[0])||"";
  $("#detailImage").innerHTML=`<img src="${safe(productImage(p,detailColor))}" alt="" onerror="this.onerror=null;this.src='/placeholder.svg'">`;
  const dc=$("#detailColors");
  if(dc){dc.innerHTML=(p.colors&&p.colors.length)?`<span class="color-label">Color: <b id="detailColorName">${safe(detailColor)}</b></span><div class="color-options">${p.colors.map(c=>`<button type="button" class="color-chip${c===detailColor?" active":""}" data-color="${safe(c)}">${safe(c)}</button>`).join("")}</div>`:"";
  dc.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{detailColor=b.dataset.color;dc.querySelectorAll(".color-chip").forEach(x=>x.classList.toggle("active",x===b));const n=$("#detailColorName");if(n)n.textContent=detailColor;$("#detailImage").innerHTML=`<img src="${safe(productImage(p,detailColor))}" alt="" onerror="this.onerror=null;this.src='/placeholder.svg'">`;});}
  $("#detailBrand").textContent=p.brand||"";
  const desc=String(p.description||"Explore this gadget at GadgetHobe.");
  const parts=desc.split(/\.\s+/).map(s=>s.trim()).filter(Boolean);
  const intro=parts.length?parts[0]+".":""; const specRows=[];
  for(const part of parts.slice(1)){const m=part.match(/^([^:]{2,40}):\s*(.+)$/);if(m)specRows.push([m[1],m[2].replace(/\.$/,"")]);else specRows.push(["Details",part.replace(/\.$/,"")]);}
  if(p.category)specRows.unshift(["Category",cat]);
  if(p.brand)specRows.splice(1,0,["Brand",p.brand]);
  if(p.colors?.length)specRows.push(["Colors",p.colors.join(", ")]);
  if(p.warranty)specRows.push(["Warranty",p.warranty]);
  $("#detailDesc").textContent=intro||desc;
  const sp=$("#detailSpecs"); if(sp)sp.innerHTML=specRows.map(r=>`<div class="spec-row"><span>${safe(r[0])}</span><b>${safe(r[1])}</b></div>`).join("");
  detailQty=1; const qv=$("#qtyValue"); if(qv)qv.textContent="1";
  $("#detailMeta").innerHTML=`<span class="stock-line ${out?"out":"in"}">${out?"Out of stock":"In stock"}</span>${p.warranty?`<span>${safe(p.warranty)}</span>`:""}<span>Cash on Delivery</span>`;
  $("#detailPrice").textContent=money(p.price);
  const b=$("#detailAdd");b.disabled=out;b.textContent=out?"Out of stock":"Add to cart";
  const buy=$("#detailBuy"); if(buy){buy.disabled=out;buy.textContent=out?"Out of stock":"Buy now — COD";}
  const dlg=$("#productDialog"); try{if(!dlg.open)dlg.showModal();}catch(_){dlg.setAttribute("open","");}
  dlg.scrollTop=0;
}

function specData(p){
  const desc=String(p.description||"Explore this gadget at Gadgethobe.");
  const parts=desc.split(/\.\s+/).map(x=>x.trim()).filter(Boolean);
  const intro=parts.length?parts[0]+".":""; const rows=[];
  for(const part of parts.slice(1)){const m=part.match(/^([^:]{2,40}):\s*(.+)$/);if(m)rows.push([m[1],m[2].replace(/\.$/,"")]);else rows.push(["Details",part.replace(/\.$/,"")]);}
  rows.unshift(["Category",normCategory(p.category)]);
  if(p.brand)rows.splice(1,0,["Brand",p.brand]);
  if(p.colors?.length)rows.push(["Colors",p.colors.join(", ")]);
  if(p.warranty)rows.push(["Warranty",p.warranty]);
  return {intro,rows};
}
function renderProductPage(slug){
  const p=products.find(x=>slugify(x.name)===slug);
  const page=$("#productPage"),home=$("#homeMain");
  if(!p){page.hidden=false;home.hidden=true;page.innerHTML='<p class="empty-state">Product not found. <a class="inline-link" href="/">Back to shop</a></p>';document.title="Product not found — Gadgethobe";return;}
  detailId=p.id;detailQty=1;detailColor=(p.colors&&p.colors[0])||"";
  home.hidden=true;page.hidden=false;
  const cat=normCategory(p.category),out=Number(p.stock)<=0;
  document.title=`${p.name} — ${money(p.price)} | Gadgethobe`;
  const meta=document.querySelector('meta[name="description"]');if(meta)meta.setAttribute("content",`${p.name} at Gadgethobe — ${money(p.price)}, cash on delivery across Bangladesh.`);
  const canon=document.querySelector('link[rel="canonical"]');if(canon)canon.setAttribute("href","https://www.gadgethobe.com"+productUrl(p));
  $("#crumbCategory").textContent=cat;$("#crumbCategory").href="/?category="+encodeURIComponent(cat);
  $("#crumbName").textContent=p.name;
  $("#ppCategory").textContent=cat.toUpperCase();$("#ppName").textContent=p.name;$("#ppBrand").textContent=p.brand||"";
  const setImg=()=>{$("#ppImage").innerHTML=`<img src="${safe(productImage(p,detailColor))}" alt="${safe(p.name)}" onerror="this.onerror=null;this.src='/placeholder.svg'">`;};
  setImg();
  const thumbs=$("#ppThumbs");
  const thumbColors=(p.colors||[]).filter(c=>PRODUCT_IMAGES[p.name]?.colors?.[c]);
  thumbs.innerHTML=thumbColors.length>1?thumbColors.map(c=>`<button type="button" class="pp-thumb${c===detailColor?" active":""}" data-thumb="${safe(c)}" aria-label="${safe(c)}"><img src="${safe(productImage(p,c))}" alt=""></button>`).join(""):"";
  thumbs.querySelectorAll("[data-thumb]").forEach(b=>b.onclick=()=>{detailColor=b.dataset.thumb;syncColorUI();setImg();});
  const dc=$("#ppColors");
  function syncColorUI(){dc.querySelectorAll(".color-chip").forEach(x=>x.classList.toggle("active",x.dataset.color===detailColor));thumbs.querySelectorAll(".pp-thumb").forEach(x=>x.classList.toggle("active",x.dataset.thumb===detailColor));const n=$("#ppColorName");if(n)n.textContent=detailColor;}
  dc.innerHTML=(p.colors&&p.colors.length)?`<span class="color-label">Color: <b id="ppColorName">${safe(detailColor)}</b></span><div class="color-options">${p.colors.map(c=>`<button type="button" class="color-chip${c===detailColor?" active":""}" data-color="${safe(c)}">${safe(c)}</button>`).join("")}</div>`:"";
  dc.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{detailColor=b.dataset.color;syncColorUI();setImg();});
  const {intro,rows}=specData(p);
  $("#ppDesc").textContent=intro;
  $("#ppSpecs").innerHTML=rows.map(r=>`<div class="spec-row"><span>${safe(r[0])}</span><b>${safe(r[1])}</b></div>`).join("");
  $("#ppMeta").innerHTML=`<span class="stock-line ${out?"out":"in"}">${out?"Out of stock":"In stock"}</span>${p.warranty?`<span>${safe(p.warranty)} warranty</span>`:""}<span>Cash on Delivery</span>`;
  $("#ppPrice").textContent=money(p.price);
  $("#ppQtyValue").textContent="1";
  const add=$("#ppAdd"),buy=$("#ppBuy");
  add.disabled=out;add.textContent=out?"Out of stock":"Add to cart";
  buy.disabled=out;buy.textContent=out?"Out of stock":"Buy now — COD";
  add.onclick=()=>{addToCart(detailId,detailColor,detailQty);openCart();};
  buy.onclick=()=>{addToCart(detailId,detailColor,detailQty);if(cart.length)$("#checkoutDialog").showModal();};
  $("#ppQtyMinus").onclick=()=>{detailQty=Math.max(1,detailQty-1);$("#ppQtyValue").textContent=detailQty;};
  $("#ppQtyPlus").onclick=()=>{detailQty=Math.min(20,detailQty+1);$("#ppQtyValue").textContent=detailQty;};
  const rel=products.filter(x=>normCategory(x.category)===cat&&String(x.id)!==String(p.id)).slice(0,4);
  $("#relatedGrid").innerHTML=rel.map(x=>{const o=Number(x.stock)<=0;return `<article class="product-card" data-detail="${safe(x.id)}" data-slug="${slugify(x.name)}" tabindex="0" role="button" aria-label="View ${safe(x.name)}"><div class="product-image"><img src="${safe(productImage(x))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/placeholder.svg'"></div><div class="product-info"><span class="product-category">${safe(normCategory(x.category))}</span><h3>${safe(x.name)}</h3><p class="stock-line ${o?"out":"in"}">${o?"Out of stock":"In stock"}</p><div class="product-bottom"><span class="price">${money(x.price)}</span><button class="add-button" data-add="${safe(x.id)}" ${o?"disabled":""}>${o?"Out of stock":"+ Add"}</button></div></div></article>`}).join("");
  window.scrollTo(0,0);
}
function route(){
  if(isProductPage()){renderProductPage(decodeURIComponent(location.pathname.replace(/^\/product\//,"").replace(/\/$/,"")));}
}
function saveCart(){localStorage.setItem("gh-cart",JSON.stringify(cart));renderCart()}
function cartTotal(){return cart.reduce((s,i)=>s+i.price*i.qty,0)}
function renderCart(){
  $("#cartCount").textContent=cart.reduce((s,i)=>s+i.qty,0);$("#cartTotal").textContent=money(cartTotal());$("#checkoutTotal").textContent=money(cartTotal());
  $("#cartItems").innerHTML=cart.length?cart.map(i=>`<div class="cart-line"><div><b>${safe(i.name)}${i.color?" — "+safe(i.color):""}</b><small>${money(i.price)} each</small><div class="qty-controls"><button data-qty="${safe(i.id)}" data-color="${safe(i.color||"")}" data-delta="-1">−</button><span>${i.qty}</span><button data-qty="${safe(i.id)}" data-color="${safe(i.color||"")}" data-delta="1">+</button></div></div><b>${money(i.price*i.qty)}</b></div>`).join(""):`<p class="empty-state">Your cart is waiting for something good.</p>`;
}
function openCart(){ $("#cartDrawer").classList.add("open");$("#overlay").classList.add("show") }
function closeCart(){ $("#cartDrawer").classList.remove("open");$("#overlay").classList.remove("show") }
function addToCart(id,color,qty=1){const p=products.find(x=>String(x.id)===String(id));if(!p||Number(p.stock)<=0)return;const c=color||((p.colors&&p.colors[0])||"");const found=cart.find(x=>String(x.id)===String(p.id)&&(x.color||"")===c);if(found)found.qty+=qty;else cart.push({id:p.id,name:p.name,color:c,price:Number(p.price),qty});saveCart();toast("Added to your cart")}
document.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(b){addToCart(b.dataset.add);if(isProductPage())openCart();return}const card=e.target.closest("[data-detail]");if(card&&card.dataset.slug)location.href="/product/"+card.dataset.slug;});
document.addEventListener("keydown",e=>{if(e.key!=="Enter")return;const card=e.target.closest?.("[data-detail]");if(card&&card.dataset.slug)location.href="/product/"+card.dataset.slug;});
$("#detailClose").onclick=()=>$("#productDialog").close();
$("#detailAdd").onclick=()=>{addToCart(detailId,detailColor,detailQty);$("#productDialog").close();openCart()};
$("#detailBuy") && ($("#detailBuy").onclick=()=>{addToCart(detailId,detailColor,detailQty);$("#productDialog").close();if(cart.length)$("#checkoutDialog").showModal();});
$("#qtyMinus") && ($("#qtyMinus").onclick=()=>{detailQty=Math.max(1,detailQty-1);$("#qtyValue").textContent=detailQty});
$("#qtyPlus") && ($("#qtyPlus").onclick=()=>{detailQty=Math.min(20,detailQty+1);$("#qtyValue").textContent=detailQty});
$("#productDialog").addEventListener("click",e=>{if(e.target.id==="productDialog")e.target.close()});
$("#cartItems").addEventListener("click",e=>{const b=e.target.closest("[data-qty]");if(!b)return;const item=cart.find(x=>String(x.id)===b.dataset.qty&&(x.color||"")===(b.dataset.color||""));if(!item)return;item.qty+=Number(b.dataset.delta);if(item.qty<=0)cart=cart.filter(x=>x!==item);saveCart()});
$("#cartOpen").onclick=openCart;$("#cartClose").onclick=closeCart;$("#overlay").onclick=()=>{closeCart();closeMenu()};
function pickCategory(e){const b=e.target.closest("[data-category]");if(!b)return;if(isProductPage()){location.href="/?category="+encodeURIComponent(b.dataset.category);return}setCategory(b.dataset.category);closeMenu();$("#products").scrollIntoView({behavior:"smooth"})}
$("#categoryGrid").addEventListener("click",pickCategory);
$("#categoryBar")?.addEventListener("click",pickCategory);
$("#brandSelect")?.addEventListener("change",e=>{brandFilter=e.target.value;renderProducts()});
$("#categoryNav").addEventListener("click",pickCategory);
function openMenu(){$("#categoryDrawer").classList.add("open");$("#overlay").classList.add("show")}
function closeMenu(){$("#categoryDrawer").classList.remove("open");if(!$("#cartDrawer").classList.contains("open"))$("#overlay").classList.remove("show")}
$("#menuOpen").onclick=openMenu;$("#menuClose").onclick=closeMenu;
$("#sortSelect").addEventListener("change",e=>{sortMode=e.target.value;renderProducts()});
$("#inStockOnly").addEventListener("change",e=>{inStockOnly=e.target.checked;renderProducts()});
$("#clearFilters").onclick=()=>{$("#searchInput").value="";sortMode="featured";$("#sortSelect").value="featured";inStockOnly=false;$("#inStockOnly").checked=false;brandFilter="All";const bs=$("#brandSelect");if(bs)bs.value="All";setCategory("All")};
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();if(isProductPage()){location.href="/?q="+encodeURIComponent($("#searchInput").value.trim());return}renderProducts();$("#products").scrollIntoView({behavior:"smooth"})});
$("#searchInput").addEventListener("input",renderProducts);
$("#checkoutOpen").onclick=()=>{if(!cart.length){toast("Your cart is empty");return}closeCart();$("#checkoutDialog").showModal()};
$("#checkoutClose").onclick=()=>$("#checkoutDialog").close();
$("#checkoutForm").addEventListener("submit",async e=>{
  e.preventDefault();const btn=$("#placeOrderButton"),msg=$("#checkoutMessage");msg.textContent="";
  const fail=t=>{msg.textContent=t+" If the problem continues, email hello@gadgethobe.com and we will help you place your order."};
  if(!cart.length){msg.textContent="Your cart is empty.";return}
  if(cart.some(i=>String(i.id).startsWith("gh-")||String(i.id).startsWith("demo-"))){msg.textContent="Online ordering for these items is not open yet. Please email hello@gadgethobe.com and we will help you place your order.";return}
  const form=new FormData(e.currentTarget);
  const name=String(form.get("customer_name")||"").trim(),phone=String(form.get("phone")||"").trim(),address=String(form.get("address")||"").trim(),email=String(form.get("email")||"").trim();
  if(name.length<2){fail("Please enter your full name.");return}
  if(!/^01\d{9}$/.test(phone)){fail("Please enter a valid Bangladesh phone number (01XXXXXXXXX).");return}
  if(address.length<8){fail("Please enter your full delivery address.");return}
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){fail("Please check your email address.");return}
  if(!supabase){fail("Ordering is temporarily unavailable.");return}
  btn.disabled=true;btn.textContent="Submitting...";
  try{
    const ids=[...new Set(cart.map(i=>String(i.id)))];
    const {data:fresh,error:pErr}=await supabase.from("products").select("id,name,price,stock,active").in("id",ids);
    if(pErr)throw pErr;
    if(!fresh||fresh.length!==ids.length)throw new Error("One or more products are unavailable.");
    let total=0;
    for(const i of cart){const p=fresh.find(x=>String(x.id)===String(i.id));const qty=Math.max(1,Math.min(20,Number(i.qty)||1));if(!p.active||Number(p.stock)<qty)throw new Error(`Insufficient stock for ${p.name}.`);total+=Number(p.price)*qty}
    if(total<=0||total>1000000)throw new Error("Invalid order total.");
    $("#checkoutTotal").textContent=money(total);
    const {data,error}=await supabase.rpc("create_cod_order",{p_customer_name:name,p_phone:phone,p_address:address,p_email:email,p_items:cart.map(i=>({product_id:i.id,quantity:Math.max(1,Math.min(20,Number(i.qty)||1))}))});
    if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(!row?.order_number)throw new Error("Order could not be confirmed.");
    cart=[];saveCart();e.currentTarget.reset();
    msg.textContent=`Order received! Reference: ${row.order_number}. Total ${money(row.total)} — Cash on Delivery. We will call ${phone} to confirm.`;
    toast(`Order received! Reference: ${row.order_number}`);
  }catch(err){console.warn("Checkout:",err);fail("Could not submit your order. Please try again.")}
  finally{btn.disabled=false;btn.textContent="Place order →"}
});
$("#year").textContent=new Date().getFullYear();
(function initQuery(){const q=new URLSearchParams(location.search);if(q.get("q"))$("#searchInput").value=q.get("q");if(q.get("category"))category=q.get("category");document.querySelectorAll("[data-category]").forEach(x=>x.classList.toggle("active",x.dataset.category===category));})();
renderCart();loadProducts();
