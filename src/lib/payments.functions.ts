import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const phone = z.string().trim().regex(/^\+?[0-9 ]{8,16}$/, "Numéro invalide");

const ERRORS: Record<string, string> = {
  AUTH_REQUIRED: "Veuillez vous connecter.",
  EMPTY_CART: "Votre panier est vide.",
  MAX_5_ITEMS: "Maximum 5 articles par commande.",
  INVALID_QUANTITY: "Quantité invalide.",
  INVALID_RECIPIENT: "Nom du destinataire invalide.",
  INVALID_PHONE: "Numéro de téléphone invalide.",
  INVALID_MESSAGE: "Votre message est requis (1000 caractères max).",
  MIN_48H: "La livraison doit être programmée au moins 48 heures à l’avance.",
  CARD_ROMANTIC_ONLY: "La carte personnalisée est réservée à la livraison romantique.",
  SLOT_DISABLED: "Ce créneau n’est plus disponible.",
  PRODUCT_UNAVAILABLE: "Un article n’est plus disponible.",
  OUT_OF_STOCK: "Cet article n’est plus disponible dans la quantité demandée. Veuillez modifier votre panier.",
};
const friendly = (msg: string) => ERRORS[Object.keys(ERRORS).find((k) => msg.includes(k)) ?? ""] ?? "Commande impossible, réessayez.";

/** Creates the order + reserves stock atomically. Amount is computed by the database, never by the client. */
export const createGiftOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      items: z.array(z.object({ product_id: z.string().uuid(), quantity: z.number().int().min(1).max(5) })).min(1).max(5),
      recipientName: z.string().trim().min(2).max(100),
      recipientPhone: phone,
      message: z.string().trim().min(1).max(1000),
      identityMode: z.enum(["revealed", "anonymous", "revealed_after"]),
      deliveryMode: z.enum(["simple", "romantic"]),
      deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      deliverySlot: z.enum(["morning", "afternoon", "evening"]),
      senderWhatsapp: phone,
      payerPhone: phone,
      cardEnabled: z.boolean(),
      cardTemplate: z.string().max(30).nullable(),
      cardText: z.string().max(300).nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const card = data.deliveryMode === "romantic" && data.cardEnabled;
    const { data: r, error } = await context.supabase.rpc("gift_create_order", {
      _items: data.items,
      _recipient_name: data.recipientName,
      _recipient_phone: data.recipientPhone,
      _message: data.message,
      _identity_mode: data.identityMode,
      _delivery_mode: data.deliveryMode,
      _delivery_date: data.deliveryDate,
      _delivery_slot: data.deliverySlot,
      _sender_whatsapp: data.senderWhatsapp,
      _payer_phone: data.payerPhone,
      _card_enabled: card,
      ...(card && data.cardTemplate ? { _card_template: data.cardTemplate } : {}),
      ...(card && data.cardText ? { _card_text: data.cardText } : {}),
    });
    if (error) return { ok: false as const, error: friendly(error.message) };
    const res = r as { order_id: string; reference: string; payment_reference: string; total_gnf: number; expires_in_minutes: number };
    return { ok: true as const, ...res };
  });

type Scenario = "success" | "failed" | "cancelled" | "pending" | "timeout";

/** Djomy SIMULATOR — no network call to Djomy at all. */
export const startSimulatedPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ paymentReference: z.string().min(10).max(80), scenario: z.enum(["success", "failed", "cancelled", "pending", "timeout"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: pay } = await context.supabase
      .from("gift_payments").select("reference, amount_gnf, currency, is_simulated, status").eq("reference", data.paymentReference).maybeSingle();
    if (!pay) return { ok: false as const, error: "Paiement introuvable" };
    if (!pay.is_simulated) return { ok: false as const, error: "Simulateur indisponible" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.rpc("gift_mark_payment_pending", { _payment_reference: pay.reference });
    const s = data.scenario as Scenario;
    if (s === "pending") {
      // uncertain: provider still processing; the status reader resolves it later server-side
      await supabaseAdmin.rpc("gift_mark_payment_verifying", { _payment_reference: pay.reference });
      return { ok: true as const };
    }
    const res = await settle(supabaseAdmin, pay, s);
    return res ? { ok: true as const } : { ok: false as const, error: "Vérification du paiement impossible" };
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function settle(admin: any, pay: { reference: string; amount_gnf: number; currency: string }, s: Exclude<Scenario, "pending">) {
  const { error } = s === "success"
    ? await admin.rpc("gift_settle_payment", { _payment_reference: pay.reference, _success: true, _amount_gnf: pay.amount_gnf, _currency: pay.currency, _transaction_id: "SIM-" + Date.now() })
    : await admin.rpc("gift_fail_payment", { _payment_reference: pay.reference, _status: s, _note: s === "cancelled" ? "Paiement annulé" : s === "timeout" ? "Délai de paiement dépassé" : "Paiement non effectué" });
  if (error) console.error(error);
  return !error;
}

export const SIM_PENDING_RESOLVE_MS = 8000;

/** Status read by the waiting page. The simulated "pending" case resolves to success after a delay, server-side. */
export const getPaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ paymentReference: z.string().min(10).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: pay } = await context.supabase
      .from("gift_payments").select("reference, amount_gnf, currency, is_simulated, status, updated_at, order_id").eq("reference", data.paymentReference).maybeSingle();
    if (!pay) return null;
    let status = pay.status as string;
    if (pay.is_simulated && status === "verifying" && Date.now() - new Date(pay.updated_at).getTime() > SIM_PENDING_RESOLVE_MS) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      if (await settle(supabaseAdmin, pay, "success")) status = "success";
    }
    const { data: order } = await context.supabase.from("gift_orders").select("reference, total_gnf").eq("id", pay.order_id).maybeSingle();
    return { status, orderReference: order?.reference ?? "", total: order?.total_gnf ?? pay.amount_gnf };
  });
