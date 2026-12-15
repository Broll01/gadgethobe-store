import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CONFIG = window.GADGETHOBE_CONFIG || {};
const supabase = CONFIG.supabaseUrl && CONFIG.supabaseAnonKey
  ? createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey) : null;

const catalogueProducts = [
  {id:"gh-1",name:"Studio Wireless Headphones",category:"Audio",description:"Comfortable everyday listening with rich sound.",price:2450,image_url:"",badge:"POPULAR",stock:12},
  {id:"gh-2",name:"Power Bank 20000mAh",category:"Power Bank",description:"Reliable portable power for busy days.",price:1850,image_url:"",badge:"BEST VALUE",stock:18},
  {id:"gh-3",name:"Smartphone X Pro",category:"Phones",description:"A capable phone for work, photos and play.",price:24990,image_url:"",badge:"NEW",stock:5},
  {id:"gh-4",name:"Active Smartwatch",category:"Smart Watch",description:"Track your day and stay connected.",price:3290,image_url:"",badge:"TRENDING",stock:9},
  {id:"gh-5",name:"Bluetooth Mini Speaker",category:"Audio",description:"Compact sound for home and travel.",price:1590,image_url:"",badge:"",stock:20},
  {id:"gh-6",name:"Fast USB-C Charger",category:"Chargers & Adapters",description:"A handy charging companion for compatible devices.",price:890,image_url:"",badge:"",stock:25},
  {id:"gh-7",name:"Wireless Earbuds",category:"Audio",description:"Lightweight earbuds for calls and music.",price:2190,image_url:"",badge:"",stock:15},
  {id:"gh-8",name:"Slim Magnetic Power Bank",category:"Power Bank",description:"Pocket-friendly backup power.",price:2790,image_url:"",badge:"NEW",stock:8}
];
let products = [...catalogueProducts], category = "All", sortMode = "featured", inStockOnly = false, detailId = null, cart = JSON.parse(localStorage.getItem("gh-cart") || "[]");

const CATEGORY_ALIASES = {"Power":"Power Bank","Wearables":"Smart Watch","Accessories":"Cover & Protectors","Chargers":"Chargers & Adapters","Covers":"Cover & Protectors","Cases":"Cover & Protectors","Tripods":"Tripods & Monopods","Monopods":"Tripods & Monopods"};
const CATEGORY_ICONS = {"Smart Watch":"◷","Smart Band":"◎","Audio":"♫","Chargers & Adapters":"ϟ","Cover & Protectors":"▢","Power Bank":"▭","Drone":"✦","Action Camera":"▣","Smart Tag":"⌖","Multiplugs":"⌘","Car Accessories":"⬢","Gaming":"✚","Smart TV Box":"▤","Tripods & Monopods":"△","Gimbal":"◐"};
const normCategory = c => CATEGORY_ALIASES[String(c||"").trim()] || String(c||"Gadgets").trim();
const $ = s => document.querySelector(s);
const money = n => "৳" + Number(n || 0).toLocaleString("en-BD");
const safe = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)}
async function loadProducts(){
  if(supabase){const {data,error}=await supabase.from("products").select("id,name,category,description,price,image_url,badge,stock,active").eq("active",true).order("created_at",{ascending:false});if(!error && data?.length){products=data;try{const opt=await supabase.from("products").select("id,brand,warranty").eq("active",true);if(!opt.error&&opt.data){const extra=new Map(opt.data.map(x=>[String(x.id),x]));products=products.map(p=>({...p,...(extra.get(String(p.id))||{})}));}}catch(_){}} else if(error) console.warn("Product load:",error.message);}
  renderProducts();
}
function renderProducts(){
  const q=$("#searchInput").value.trim().toLowerCase();
  let shown=products.filter(p=>{
    const cat=normCategory(p.category);
    if(category!=="All"&&cat!==category)return false;
    if(inStockOnly&&Number(p.stock)<=0)return false;
    if(q&&!(p.name+" "+(p.brand||"")+" "+cat+" "+(p.description||"")).toLowerCase().includes(q))return false;
    return true;
  });
  if(sortMode==="price-low")shown=[...shown].sort((a,b)=>Number(a.price)-Number(b.price));
  else if(sortMode==="price-high")shown=[...shown].sort((a,b)=>Number(b.price)-Number(a.price));
  else if(sortMode==="name")shown=[...shown].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  $("#resultCount").textContent=`${shown.length} product${shown.length===1?"":"s"} found${category!=="All"?" in "+category:""}`;
  $("#productGrid").innerHTML=shown.map(p=>{const cat=normCategory(p.category),out=Number(p.stock)<=0;return `<article class="product-card" data-detail="${safe(p.id)}" tabindex="0" role="button" aria-label="View ${safe(p.name)}"><div class="product-image">${p.image_url?`<img src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy">`:`<span class="product-placeholder">${CATEGORY_ICONS[cat]||"⌘"}</span>`}${p.badge?`<span class="product-badge">${safe(p.badge)}</span>`:""}</div><div class="product-info"><span class="product-category">${safe(cat)}</span><h3>${safe(p.name)}</h3>${p.brand?`<p class="product-brand">${safe(p.brand)}</p>`:""}<p class="product-desc">${safe(p.description||"Explore this gadget at GadgetHobe.")}</p><p class="stock-line ${out?"out":"in"}">${out?"Out of stock":"In stock"}${p.warranty?" · "+safe(p.warranty):""}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add-button" data-add="${safe(p.id)}" ${out?"disabled":""}>${out?"Out of stock":"+ Add"}</button></div></div></article>`}).join("") || `<p class="empty-state">No products found. Try another search or category.</p>`;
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
  $("#detailImage").innerHTML=p.image_url?`<img src="${safe(p.image_url)}" alt="${safe(p.name)}">`:`<span class="product-placeholder">${CATEGORY_ICONS[cat]||"⌘"}</span>`;
  $("#detailBrand").textContent=p.brand||"";$("#detailDesc").textContent=p.description||"Explore this gadget at GadgetHobe.";
  $("#detailMeta").innerHTML=`<span class="stock-line ${out?"out":"in"}">${out?"Out of stock":"In stock"}</span>${p.warranty?`<span>${safe(p.warranty)}</span>`:""}<span>Cash on Delivery</span>`;
  $("#detailPrice").textContent=money(p.price);
  const b=$("#detailAdd");b.disabled=out;b.textContent=out?"Out of stock":"+ Add to cart";
  $("#productDialog").showModal();
}
function saveCart(){localStorage.setItem("gh-cart",JSON.stringify(cart));renderCart()}
function cartTotal(){return cart.reduce((s,i)=>s+i.price*i.qty,0)}
function renderCart(){
  $("#cartCount").textContent=cart.reduce((s,i)=>s+i.qty,0);$("#cartTotal").textContent=money(cartTotal());$("#checkoutTotal").textContent=money(cartTotal());
  $("#cartItems").innerHTML=cart.length?cart.map(i=>`<div class="cart-line"><div><b>${safe(i.name)}</b><small>${money(i.price)} each</small><div class="qty-controls"><button data-qty="${safe(i.id)}" data-delta="-1">−</button><span>${i.qty}</span><button data-qty="${safe(i.id)}" data-delta="1">+</button></div></div><b>${money(i.price*i.qty)}</b></div>`).join(""):`<p class="empty-state">Your cart is waiting for something good.</p>`;
}
function openCart(){ $("#cartDrawer").classList.add("open");$("#overlay").classList.add("show") }
function closeCart(){ $("#cartDrawer").classList.remove("open");$("#overlay").classList.remove("show") }
function addToCart(id){const p=products.find(x=>String(x.id)===String(id));if(!p||Number(p.stock)<=0)return;const found=cart.find(x=>String(x.id)===String(p.id));if(found)found.qty++;else cart.push({id:p.id,name:p.name,price:Number(p.price),qty:1});saveCart();toast("Added to your cart")}
$("#productGrid").addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(b){addToCart(b.dataset.add);return}const card=e.target.closest("[data-detail]");if(card)openDetail(card.dataset.detail)});
$("#productGrid").addEventListener("keydown",e=>{if(e.key!=="Enter")return;const card=e.target.closest("[data-detail]");if(card)openDetail(card.dataset.detail)});
$("#detailClose").onclick=()=>$("#productDialog").close();
$("#detailAdd").onclick=()=>{addToCart(detailId);$("#productDialog").close();openCart()};
$("#cartItems").addEventListener("click",e=>{const b=e.target.closest("[data-qty]");if(!b)return;const item=cart.find(x=>String(x.id)===b.dataset.qty);if(!item)return;item.qty+=Number(b.dataset.delta);if(item.qty<=0)cart=cart.filter(x=>x!==item);saveCart()});
$("#cartOpen").onclick=openCart;$("#cartClose").onclick=closeCart;$("#overlay").onclick=()=>{closeCart();closeMenu()};
function pickCategory(e){const b=e.target.closest("[data-category]");if(!b)return;setCategory(b.dataset.category);closeMenu();$("#products").scrollIntoView({behavior:"smooth"})}
$("#categoryGrid").addEventListener("click",pickCategory);
$("#categoryNav").addEventListener("click",pickCategory);
function openMenu(){$("#categoryDrawer").classList.add("open");$("#overlay").classList.add("show")}
function closeMenu(){$("#categoryDrawer").classList.remove("open");if(!$("#cartDrawer").classList.contains("open"))$("#overlay").classList.remove("show")}
$("#menuOpen").onclick=openMenu;$("#menuClose").onclick=closeMenu;
$("#sortSelect").addEventListener("change",e=>{sortMode=e.target.value;renderProducts()});
$("#inStockOnly").addEventListener("change",e=>{inStockOnly=e.target.checked;renderProducts()});
$("#clearFilters").onclick=()=>{$("#searchInput").value="";sortMode="featured";$("#sortSelect").value="featured";inStockOnly=false;$("#inStockOnly").checked=false;setCategory("All")};
$("#searchForm").addEventListener("submit",e=>{e.preventDefault();renderProducts();$("#products").scrollIntoView({behavior:"smooth"})});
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
$("#year").textContent=new Date().getFullYear();renderCart();loadProducts();
