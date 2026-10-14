import { phoneParts } from "@/components/PhoneInput";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const phone = z.string().trim().regex(/^\+[1-9][0-9]{6,14}$/, "Numéro invalide");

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
      message: z.string().trim().max(1000).optional().default(""),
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
    if (!pay.is_simulated || pay.status !== "initiated") return { ok: false as const, error: "Simulateur indisponible" };
    const { getDjomyConfig } = await import("./djomy.server");
    if (getDjomyConfig().enabled) return { ok: false as const, error: "Simulateur désactivé : Djomy est configuré." };
    const s = data.scenario as Scenario;
    // SECURITY: a browser request can never prove a payment. Only staff with the "orders"
    // permission may simulate a success/pending outcome (test environment without Djomy).
    if (s === "success" || s === "pending") {
      const { data: can } = await context.supabase.rpc("gift_can", { perm: "orders" } as never);
      if (can !== true) return { ok: false as const, error: "Simulation de paiement réservée à l’équipe." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (s === "pending") return { ok: false as const, error: "Scénario indisponible." };
    await supabaseAdmin.rpc("gift_mark_payment_pending", { _payment_reference: pay.reference });
    const res = await settle(supabaseAdmin, pay, s);
    return res ? { ok: true as const } : { ok: false as const, error: "Vérification du paiement impossible" };
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function settle(admin: any, pay: { reference: string; amount_gnf: number; currency: string }, s: Exclude<Scenario, "pending">) {
  const { error } = s === "success"
    ? await admin.rpc("gift_settle_payment", { _payment_reference: pay.reference, _success: true, _amount_gnf: pay.amount_gnf, _currency: pay.currency, _transaction_id: "SIM-" + Date.now() })
    : await admin.rpc("gift_fail_payment", { _payment_reference: pay.reference, _status: s, _note: s === "cancelled" ? "Paiement annulé" : s === "timeout" ? "Délai de paiement dépassé" : "Paiement non effectué" });
  if (error) console.error(error);
  if (!error && s === "success") {
    const { sendOrderConfirmationOnce } = await import("./order-email.server");
    await sendOrderConfirmationOnce(admin, pay.reference);
  }
  return !error;
}

export const SIM_PENDING_RESOLVE_MS = 8000;

/** Whether real Djomy (sandbox) is configured. When true, the simulator is refused. */
export const getPaymentMode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { getDjomyConfig } = await import("./djomy.server");
    const c = getDjomyConfig();
    return { djomy: c.enabled, env: c.env };
  });

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?guilove\.shop$/, /^https:\/\/[a-z0-9-]+\.lovable\.app$/, /^http:\/\/localhost:\d+$/];

/** Creates the Djomy gateway payment server-side and returns the Djomy redirect URL. */
export const startDjomyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ paymentReference: z.string().min(10).max(120), origin: z.string().url().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { GIFT_REF_PREFIX, getDjomyConfig, createGatewayPayment } = await import("./djomy.server");
    if (!getDjomyConfig().enabled) return { ok: false as const, error: "Paiement Djomy non configuré." };
    if (!data.paymentReference.startsWith(GIFT_REF_PREFIX)) return { ok: false as const, error: "Référence invalide." };
    if (!ALLOWED_ORIGINS.some((r) => r.test(data.origin))) return { ok: false as const, error: "Origine non autorisée." };
    // RLS: the user can only read payments of their own orders.
    const { data: pay } = await context.supabase.from("gift_payments")
      .select("id, reference, amount_gnf, currency, status, payer_phone, djomy_transaction_id, history, order_id").eq("reference", data.paymentReference).maybeSingle();
    if (!pay) return { ok: false as const, error: "Paiement introuvable" };
    if (pay.status !== "initiated" || pay.djomy_transaction_id) return { ok: true as const, redirectUrl: null, already: true };
    const { data: order } = await context.supabase.from("gift_orders").select("reference, reservation_expires_at").eq("id", pay.order_id).maybeSingle();
    if (!order || (order.reservation_expires_at && new Date(order.reservation_expires_at) < new Date()))
      return { ok: false as const, error: "La réservation a expiré, veuillez recommencer." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Lock this payment for Djomy before calling (prevents double creation on double click).
    const { data: locked } = await supabaseAdmin.from("gift_payments")
      .update({ is_simulated: false }).eq("id", pay.id).eq("status", "initiated").is("djomy_transaction_id", null).select("id");
    if (!locked?.length) return { ok: true as const, redirectUrl: null, already: true };
    // LIVE: return/cancel URLs are always the public domain, never the browser origin.
    const base = getDjomyConfig().env === "live" ? "https://guilove.shop" : data.origin;
    try {
      const r = await createGatewayPayment({
        amount: pay.amount_gnf, ...djomyPayer(pay.payer_phone), reference: pay.reference,
        description: `GuiLove.shop commande ${order.reference}`,
        returnUrl: `${base}/paiement/${pay.reference}`,
        cancelUrl: `${base}/paiement/${pay.reference}`,
      });
      const redirectUrl = r.redirectUrl ?? r.paymentUrl ?? null;
      const hist = Array.isArray(pay.history) ? pay.history : [];
      await supabaseAdmin.from("gift_payments").update({
        djomy_transaction_id: r.transactionId,
        history: [...hist, { at: new Date().toISOString(), status: "djomy_created", transaction_id: r.transactionId }],
      }).eq("id", pay.id);
      await supabaseAdmin.rpc("gift_mark_payment_pending", { _payment_reference: pay.reference });
      if (!redirectUrl) return { ok: false as const, error: "Djomy n’a pas renvoyé de page de paiement." };
      return { ok: true as const, redirectUrl, already: false };
    } catch (e) {
      console.error("[djomy] create", String(e).slice(0, 160));
      // Nothing was created at Djomy: unlock so the user can retry.
      await supabaseAdmin.from("gift_payments").update({ is_simulated: true }).eq("id", pay.id).is("djomy_transaction_id", null);
      const p = djomyPayer(pay.payer_phone);
      if (p.countryCode !== "GN" && /DJOMY_CREATE_FAILED 4\d\d/.test(String(e)))
        return { ok: false as const, error: "Le paiement Mobile Money n’est pas disponible pour ce pays. Votre commande est conservée : utilisez un autre numéro de paiement ou contactez GuiLove Team." };
      return { ok: false as const, error: "Djomy est momentanément indisponible. Réessayez dans un instant." };
    }
  });

/** Status read by the waiting page. The simulated "pending" case resolves to success after a delay, server-side. */
export const getPaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ paymentReference: z.string().min(10).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: pay } = await context.supabase
      .from("gift_payments").select("reference, amount_gnf, currency, is_simulated, status, updated_at, order_id, djomy_transaction_id").eq("reference", data.paymentReference).maybeSingle();
    if (!pay) return null;
    let status = pay.status as string;
    // SECURITY: polling never settles a payment by itself; only a Djomy-verified status can.
    if (!pay.is_simulated && pay.djomy_transaction_id) {
      // Never trust the browser return: ask Djomy directly.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { reconcileDjomyPayment } = await import("./djomy.server");
      status = await reconcileDjomyPayment(supabaseAdmin, pay);
    }
    const { data: order } = await context.supabase.from("gift_orders").select("reference, total_gnf").eq("id", pay.order_id).maybeSingle();
    return { status, orderReference: order?.reference ?? "", total: order?.total_gnf ?? pay.amount_gnf };
  });

/** Djomy payer: country ISO from the stored E.164 number; Guinean numbers sent as 9 local digits (existing behaviour), foreign numbers keep their own country, never converted to Guinea. */
function djomyPayer(e164: string) {
  const { iso, local } = phoneParts(e164.replace(/\s/g, ""));
  return { countryCode: iso, payerNumber: local };
}
