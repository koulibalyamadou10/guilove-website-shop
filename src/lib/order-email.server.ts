// Server-only: order e-mails for GuiLove Gifts. Sent only after a server-confirmed SUCCESS.
import { sendTemplateEmail } from "@/lib/email-templates/send-email";

const SLOT: Record<string, string> = { morning: "Matin", afternoon: "Après-midi", evening: "Soirée" };
const IDENTITY: Record<string, string> = { anonymous: "Totalement anonyme", revealed_after: "Dévoilé après livraison", revealed: "Dévoilé immédiatement" };
const DELIVERY: Record<string, string> = { simple: "Livraison simple", romantic: "Livraison romantique" };

/**
 * Sends the confirmation once per order. Claims `confirmation_email_sent_at` atomically
 * (only if empty) so duplicate webhooks / polling never send twice. Never throws.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function sendOrderConfirmationOnce(admin: any, paymentReference: string): Promise<"sent" | "skipped" | "error"> {
  try {
    const { data: pay } = await admin.from("gift_payments").select("order_id, status").eq("reference", paymentReference).maybeSingle();
    if (!pay || pay.status !== "success") return "skipped";
    const { data: claimed } = await admin.from("gift_orders").update({ confirmation_email_sent_at: new Date().toISOString() })
      .eq("id", pay.order_id).is("confirmation_email_sent_at", null).select("*");
    const o = claimed?.[0];
    if (!o) return "skipped";
    try {
      const [{ data: u }, { data: prof }, { data: items }, { data: rec }] = await Promise.all([
        admin.auth.admin.getUserById(o.user_id),
        admin.from("profiles").select("first_name, last_name, full_name").eq("id", o.user_id).maybeSingle(),
        admin.from("gift_order_items").select("product_name, quantity, unit_price_gnf").eq("order_id", o.id),
        admin.from("gift_recipients").select("name").eq("order_id", o.id).maybeSingle(),
      ]);
      const email = u?.user?.email;
      if (!email || !u.user.email_confirmed_at) { console.error("[order-email] no confirmed e-mail", o.reference); return "skipped"; }
      const name = [prof?.first_name, prof?.last_name].filter(Boolean).join(" ") || prof?.full_name || undefined;
      const date = new Date(`${o.delivery_date}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Conakry" });
      const card = o.card_enabled ? (o.card_text || o.message || null) : (o.message || null);
      const r = await sendTemplateEmail("order-confirmation", email, {
        templateData: {
          reference: o.reference, customerName: name,
          items: (items ?? []).map((i: { product_name: string; quantity: number; unit_price_gnf: number }) => ({ name: i.product_name, quantity: i.quantity, unitPrice: i.unit_price_gnf })),
          itemsTotal: o.items_total_gnf, deliveryLabel: DELIVERY[o.delivery_mode] ?? "Livraison", deliveryFee: o.delivery_fee_gnf, total: o.total_gnf,
          recipientName: rec?.name, deliveryDate: date, slot: SLOT[o.delivery_slot] ?? o.delivery_slot,
          identity: IDENTITY[o.identity_mode] ?? o.identity_mode, card, status: "Paiement confirmé",
          orderUrl: `https://guilove.shop/mes-cadeaux/${o.reference}`,
        },
        idempotencyKey: `order-confirmation-${o.id}`,
      });
      return r.sent ? "sent" : "skipped";
    } catch (e) {
      // Release the claim so a later SUCCESS reconciliation can retry (idempotency key prevents double delivery).
      await admin.from("gift_orders").update({ confirmation_email_sent_at: null }).eq("id", o.id);
      throw e;
    }
  } catch (e) {
    console.error("[order-email] failed", String(e).slice(0, 200));
    return "error";
  }
}
