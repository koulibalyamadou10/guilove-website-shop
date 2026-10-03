import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Djomy payment simulator (development only).
 * The server always re-reads the payment and passes the stored amount/currency
 * to the settlement function, which re-verifies them before confirming.
 */
export const simulateDjomyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ paymentReference: z.string().min(10).max(80), outcome: z.enum(["success", "failed"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    // RLS: the user can only see payments of their own orders
    const { data: pay, error } = await context.supabase
      .from("gift_payments")
      .select("reference, amount_gnf, currency, is_simulated")
      .eq("reference", data.paymentReference)
      .maybeSingle();
    if (error || !pay) throw new Error("Paiement introuvable");
    if (!pay.is_simulated) throw new Error("Simulateur indisponible pour ce paiement");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error: rpcErr } = await supabaseAdmin.rpc("gift_settle_payment", {
      _payment_reference: pay.reference,
      _success: data.outcome === "success",
      _amount_gnf: pay.amount_gnf,
      _currency: pay.currency,
      _transaction_id: "SIM-" + Date.now(),
    });
    if (rpcErr) {
      console.error(rpcErr);
      throw new Error("Vérification du paiement impossible");
    }
    return result as { status: string; order_id: string };
  });
