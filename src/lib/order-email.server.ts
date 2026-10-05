// Server-only: order e-mails for GuiLove Gifts. Sent only after a server-confirmed SUCCESS.
import { sendTemplateEmail } from "@/lib/email-templates/send-email";

const SLOT: Record<string, string> = { morning: "Matin", afternoon: "Après-midi", evening: "Soirée" };
const IDENTITY: Record<string, string> = { anonymous: "Totalement anonyme", revealed_after: "Dévoilé après livraison", revealed: "Dévoilé immédiatement" };
const DELIVERY: Record<string, string> = { simple: "Livraison simple", romantic: "Accompagnement romantique" };
const STALE_MS = 5 * 60 * 1000;

export type OrderEmailResult = "sent" | "skipped" | "failed";

/**
 * States on gift_orders.confirmation_email_status: pending → sending → sent | failed (retryable) | skipped.
 * `sending` is claimed atomically so concurrent webhooks never send twice; a stale `sending` (>5 min) can be reclaimed.
 * `confirmation_email_sent_at` is written only after the e-mail API accepted the message. Never throws.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function sendOrderConfirmationOnce(admin: any, paymentReference: string, opts: { forceFail?: boolean } = {}): Promise<OrderEmailResult> {
  const { data: pay } = await admin.from("gift_payments").select("order_id, status").eq("reference", paymentReference).maybeSingle();
  if (!pay || pay.status !== "success") return "skipped";

  const { data: cur } = await admin.from("gift_orders").select("id, confirmation_email_status, confirmation_email_attempts, confirmation_email_claimed_at").eq("id", pay.order_id).maybeSingle();
  if (!cur || cur.confirmation_email_status === "sent" || cur.confirmation_email_status === "skipped") return "skipped";
  const stale = new Date(Date.now() - STALE_MS).toISOString();
  let q = admin.from("gift_orders").update({ confirmation_email_status: "sending", confirmation_email_claimed_at: new Date().toISOString(), confirmation_email_attempts: (cur.confirmation_email_attempts ?? 0) + 1 })
    .eq("id", cur.id).eq("confirmation_email_attempts", cur.confirmation_email_attempts ?? 0);
  q = cur.confirmation_email_status === "sending" ? q.eq("confirmation_email_status", "sending").lt("confirmation_email_claimed_at", stale) : q.in("confirmation_email_status", ["pending", "failed"]);
  const { data: claimed } = await q.select("*");
  const o = claimed?.[0];
  if (!o) return "skipped";

  const finish = (patch: Record<string, unknown>) => admin.from("gift_orders").update(patch).eq("id", o.id);
  try {
    const [{ data: u }, { data: prof }, { data: items }, { data: rec }] = await Promise.all([
      admin.auth.admin.getUserById(o.user_id),
      admin.from("profiles").select("first_name, last_name, full_name").eq("id", o.user_id).maybeSingle(),
      admin.from("gift_order_items").select("product_name, product_image, quantity, unit_price_gnf").eq("order_id", o.id),
      admin.from("gift_recipients").select("name").eq("order_id", o.id).maybeSingle(),
    ]);
    const email = u?.user?.email;
    if (!email || !u.user.email_confirmed_at) {
      await finish({ confirmation_email_status: "skipped", confirmation_email_last_error: "no_confirmed_email" });
      return "skipped";
    }
    if (opts.forceFail) throw new Error("forced_test_failure");
    const name = [prof?.first_name, prof?.last_name].filter(Boolean).join(" ") || prof?.full_name || undefined;
    const date = new Date(`${o.delivery_date}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Conakry" });
    const card = o.card_enabled ? (o.card_text || o.message || null) : (o.message || null);
    const r = await sendTemplateEmail("order-confirmation", email, {
      templateData: {
        reference: o.reference, customerName: name,
        items: (items ?? []).map((i: { product_name: string; product_image: string | null; quantity: number; unit_price_gnf: number }) => ({ name: i.product_name, image: i.product_image, quantity: i.quantity, unitPrice: i.unit_price_gnf })),
        itemsTotal: o.items_total_gnf, deliveryLabel: DELIVERY[o.delivery_mode] ?? "Livraison", deliveryFee: o.delivery_fee_gnf, total: o.total_gnf,
        recipientName: rec?.name, deliveryDate: date, slot: SLOT[o.delivery_slot] ?? o.delivery_slot,
        identity: IDENTITY[o.identity_mode] ?? o.identity_mode, card, status: "Paiement confirmé",
        orderUrl: `https://guilove.shop/mes-cadeaux/${encodeURIComponent(o.reference)}`,
      },
      idempotencyKey: `order-confirmation-${o.id}`,
    });
    if (!r.sent) {
      await finish({ confirmation_email_status: "skipped", confirmation_email_last_error: r.reason ?? "not_sent" });
      return "skipped";
    }
    await finish({ confirmation_email_status: "sent", confirmation_email_sent_at: new Date().toISOString(), confirmation_email_last_error: null });
    return "sent";
  } catch (e) {
    await finish({ confirmation_email_status: "failed", confirmation_email_sent_at: null, confirmation_email_last_error: String((e as Error)?.message ?? e).slice(0, 500) });
    console.error("[order-email] failed", o.reference);
    return "failed";
  }
}
