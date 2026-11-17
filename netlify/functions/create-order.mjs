import { createClient } from "@supabase/supabase-js";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
export default async (req) => {
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST") return reply(405,{error:"Method not allowed"});
  const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY}=process.env;
  if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_publishable_")) return reply(503,{error:"Store backend is not configured yet."});
  try{
    const body=await req.json();
    const name=String(body.customer_name||"").trim(),phone=String(body.phone||"").trim(),address=String(body.address||"").trim();
    if(name.length<2||!/^01\d{9}$/.test(phone)||address.length<8) return reply(400,{error:"Please provide a valid name, Bangladesh phone number and delivery address."});
    if(!["cod","online"].includes(body.payment_method)) return reply(400,{error:"Invalid payment method."});
    if(body.payment_method==="online") return reply(503,{error:"Online payment is not enabled yet. Complete SSLCommerz merchant setup and server-side payment validation first. Choose Cash on Delivery for now."});
    if(!Array.isArray(body.items)||!body.items.length||body.items.length>30) return reply(400,{error:"Your cart is empty or invalid."});
    const ids=[...new Set(body.items.map(i=>String(i.product_id)))];
    const quantities=new Map(body.items.map(i=>[String(i.product_id),Math.max(1,Math.min(20,Number(i.quantity)||1))]));
    const db=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY);
    const {data:products,error:pErr}=await db.from("products").select("id,name,price,stock,active").in("id",ids);
    if(pErr) throw pErr;
    if(!products||products.length!==ids.length) return reply(400,{error:"One or more products are unavailable."});
    let total=0;const orderItems=[];
    for(const p of products){const qty=quantities.get(String(p.id));if(!p.active||p.stock<qty)return reply(409,{error:`Insufficient stock for ${p.name}.`});total+=Number(p.price)*qty;orderItems.push({product_id:p.id,product_name:p.name,unit_price:p.price,quantity:qty,line_total:Number(p.price)*qty})}
    if(total<=0||total>1000000) return reply(400,{error:"Invalid order total."});
    const orderNumber="GH"+Date.now().toString().slice(-9);
    const {data:order,error:oErr}=await db.from("orders").insert({order_number:orderNumber,customer_name:name,phone,address,email:String(body.email||"").slice(0,180),items:orderItems,total,payment_method:body.payment_method,payment_status:body.payment_method==="cod"?"unpaid":"pending",status:"pending"}).select("id,order_number,total").single();
    if(oErr) throw oErr;
    return reply(200,{ok:true,orderNumber:order.order_number});
  }catch(e){console.error("create-order:",e);return reply(500,{error:"Could not create your order. Please try again."})}
};
