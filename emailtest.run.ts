import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import { sendOrderConfirmationOnce } from "@/lib/order-email.server";
const URL = process.env.SUPABASE_URL!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const s = JSON.parse(fs.readFileSync(process.env.HOME + "/.cache/lovable-auth/session.json", "utf8"));
const user = createClient(URL, process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${s.session.access_token}` } } });
const P = { ours: "a364b7ce-fa36-4033-8d2f-05ea46f2a441", bracelet: "aed0b79c-6340-4546-9333-a3cb9278ac9a", gateau: "aa92263c-074b-4394-93e7-9a4b61b0e76d" };
async function order(items: any[], mode: "simple" | "romantic", card = false) {
  const { data, error } = await user.rpc("gift_create_order", { _items: items, _recipient_name: "Aïssatou Test", _recipient_phone: "+224620000001", _message: null, _identity_mode: "revealed_after", _delivery_mode: mode, _delivery_date: "2026-10-09", _delivery_slot: "evening", _sender_whatsapp: "+224627141488", _payer_phone: "+224627141488", _card_enabled: card, _card_template: card ? "love" : null, _card_text: card ? "Joyeux anniversaire mon cœur" : null } as any);
  if (error) throw error;
  const { data: o } = await admin.from("gift_orders").select("id,reference,delivery_fee_gnf,items_total_gnf,total_gnf").eq("reference", (data as any).reference ?? (data as any).order_reference).single();
  const { data: p } = await admin.from("gift_payments").select("reference,amount_gnf,currency").eq("order_id", o!.id).single();
  return { o: o!, p: p! };
}
const settle = (p: any) => admin.rpc("gift_settle_payment", { _payment_reference: p.reference, _success: true, _amount_gnf: p.amount_gnf, _currency: p.currency, _transaction_id: "TEST-" + Date.now() });
const fail = (p: any, st: string) => admin.rpc("gift_fail_payment", { _payment_reference: p.reference, _status: st, _note: "test" } as any);
const state = async (id: string) => (await admin.from("gift_orders").select("reference,confirmation_email_status,confirmation_email_sent_at,confirmation_email_attempts,confirmation_email_last_error").eq("id", id).single()).data;
const out: any = {};
// T1/T7/T9: multi-product romantic + card, SUCCESS
const a = await order([{ product_id: P.ours, quantity: 1 }, { product_id: P.bracelet, quantity: 2 }, { product_id: P.gateau, quantity: 1 }], "romantic", true);
await settle(a.p); out.T1 = [await sendOrderConfirmationOnce(admin, a.p.reference), a.o, await state(a.o.id)];
// T2: duplicate webhook (settle again + send twice, incl. concurrent)
await settle(a.p); out.T2 = [await Promise.all([sendOrderConfirmationOnce(admin, a.p.reference), sendOrderConfirmationOnce(admin, a.p.reference)]), await state(a.o.id)];
// T8 simple SUCCESS
const b = await order([{ product_id: P.gateau, quantity: 1 }], "simple");
await settle(b.p); out.T8 = [await sendOrderConfirmationOnce(admin, b.p.reference), b.o, await state(b.o.id)];
// T3-6
for (const st of ["failed", "cancelled", "pending", "timeout"]) {
  const c = await order([{ product_id: P.gateau, quantity: 1 }], "simple");
  if (st !== "pending") await fail(c.p, st); else await admin.rpc("gift_mark_payment_pending", { _payment_reference: c.p.reference });
  out[st] = [await sendOrderConfirmationOnce(admin, c.p.reference), await state(c.o.id)];
}
// T10 forced failure then retry
const d = await order([{ product_id: P.bracelet, quantity: 1 }], "simple");
await settle(d.p);
out.T10_fail = [await sendOrderConfirmationOnce(admin, d.p.reference, { forceFail: true }), await state(d.o.id)];
out.T10_retry = [await sendOrderConfirmationOnce(admin, d.p.reference), await state(d.o.id)];
console.log(JSON.stringify(out, null, 1));
