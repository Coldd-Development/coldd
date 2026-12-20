import { referralContext, reply } from "../_shared/referral_api.ts";
const HOLD_MS = 14 * 24 * 60 * 60 * 1000;
Deno.serve(async (req) => {
  try {
    const ctx = await referralContext(req);
    if (ctx.response) return ctx.response;
    const admin=ctx.admin!; const id=ctx.user!.id;
    const results = await Promise.all([
      admin.rpc("referral_balances", {p_user_id:id}),
      admin.from("referral_order_earnings").select("order_id,product,created_at,currency,amount").eq("referrer_id",id).order("created_at",{ascending:false}).limit(50),
      admin.from("referral_payouts").select("id,method,source_currency,amount_usd,amount_robux,status,requested_at,updated_at,resolved_at,paypal_email,gamepass_url,change_reason,note,transfer_reference").eq("user_id",id).order("requested_at",{ascending:false}).limit(100),
      admin.from("referral_payment_details").select("paypal_email,gamepass_url").eq("user_id",id).maybeSingle(),
      admin.rpc("store_credit_balances",{p_user_id:id}),
    ]);
    for (const result of results) if(result.error) throw result.error;
    const sales=results[1].data||[];
    const orderIds=[...new Set(sales.map((r:any)=>r.order_id).filter(Boolean))];
    const orders=new Map<string,{paid_at:string|null,created_at:string,ref_product_slug:string|null}>();
    if (orderIds.length) {
      const o = await admin.from("orders").select("id,paid_at,created_at,ref_product_slug").in("id",orderIds);
      if (o.error) throw o.error;
      for (const row of o.data||[]) orders.set(row.id,row);
    }
    const balances=results[0].data; const credit=results[4].data||{usd:0,robux:0};
    return reply({ok:true,balances,credit,paymentDetails:results[3].data||{},processingHours:72,holdDays:14,
      earnedUsd:balances.usd.earned,availableUsd:balances.usd.available,paidUsd:balances.usd.paid,
      payouts:results[2].data||[],recentSales:sales.map((r:any)=>{
        const o=orders.get(r.order_id); const paid=Date.parse(o?.paid_at||o?.created_at||r.created_at);
        return {product:r.product,slug:o?.ref_product_slug||null,date:r.created_at,readyAt:Number.isFinite(paid)?new Date(paid+HOLD_MS).toISOString():null,earned:r.amount,currency:r.currency};
      })});
  } catch(error) {
    console.error("[get-referral-stats]",error);
    return reply({ok:false,error:"Could not load your referral balances. Please retry."},500);
  }
});
