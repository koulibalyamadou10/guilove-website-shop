import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MusicOrderRow = {
  id: string; reference: string; occasion: string; recipient_name: string; style: string; voice: string; language: string;
  price_gnf: number; is_test: boolean; payment_status: string; generation_status: string; audio_path: string | null;
  last_error: string | null; created_at: string;
};

const orderInput = z.object({
  occasion: z.string().max(60), name: z.string().min(2).max(80), style: z.string().max(80),
  voice: z.string().max(20), language: z.string().max(10), lyrics: z.string().min(20).max(3500),
});

export const createMusicOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => orderInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase.rpc("music_create_order", {
      _occasion: data.occasion, _name: data.name, _style: data.style, _voice: data.voice, _language: data.language, _lyrics: data.lyrics,
    });
    if (error) throw new Error(error.message.includes("MUSIC_DISABLED") ? "Le studio musical est momentanément fermé." : "Commande impossible.");
    return r as { id: string; reference: string; reused: boolean };
  });

/**
 * TEST payment only: settles server-side when live payments are disabled AND the order is a test order.
 * Real payments will be settled only after a Djomy server-side status check (not wired yet).
 */
export const settleTestMusicPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await context.supabase.from("music_orders").select("id, reference, price_gnf, is_test").eq("id", data.orderId).maybeSingle();
    if (!o) throw new Error("Commande introuvable.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s } = await supabaseAdmin.from("music_settings").select("live_payment_enabled").single();
    if (!o.is_test || s?.live_payment_enabled) throw new Error("Paiement test refusé.");
    await supabaseAdmin.rpc("music_settle_payment", { _reference: o.reference, _success: true, _amount_gnf: o.price_gnf });
    const { startGeneration } = await import("./music.server");
    return startGeneration(supabaseAdmin, o.id);
  });

export const getMyMusicOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows } = await context.supabase.from("music_orders")
      .select("id, reference, occasion, recipient_name, style, voice, language, price_gnf, is_test, payment_status, generation_status, audio_path, last_error, created_at")
      .order("created_at", { ascending: false }).limit(50);
    const list = (rows ?? []) as MusicOrderRow[];
    if (list.some((r) => r.generation_status === "generating")) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { refreshGeneration } = await import("./music.server");
      for (const r of list.filter((x) => x.generation_status === "generating")) {
        try { await refreshGeneration(supabaseAdmin, r.id); } catch { /* keep state, retry on next view */ }
      }
    }
    return list;
  });

export const getMusicAudioUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await context.supabase.from("music_orders").select("audio_path").eq("id", data.orderId).maybeSingle();
    if (!o?.audio_path) throw new Error("Aucun fichier audio disponible.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.storage.from("music-tracks").createSignedUrl(o.audio_path, 600);
    return { url: u?.signedUrl ?? "" };
  });

/**
 * Starts a Djomy payment for a Music order (fixed price from music_settings, 45 000 GNF).
 * Simulation (live_payment_enabled=false): records a `sim_tx_` id server-side, no network call.
 * Live: creates the Djomy gateway payment and stores transactionId + reference before redirecting.
 */
export const initiateMusicPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid(), payerPhone: z.string().regex(/^\+?[0-9]{8,15}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    // RLS: caller can only read their own order.
    const { data: o } = await context.supabase.from("music_orders")
      .select("id, reference, price_gnf, is_test, payment_status, djomy_transaction_id").eq("id", data.orderId).maybeSingle();
    if (!o) throw new Error("Commande introuvable.");
    if (o.payment_status !== "pending") throw new Error("Cette commande n’attend plus de paiement.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s } = await supabaseAdmin.from("music_settings").select("live_payment_enabled, price_gnf").eq("id", true).single();
    if (!s || o.price_gnf !== s.price_gnf) throw new Error("Montant incohérent.");
    const returnPath = `/musique/retour?ref=${encodeURIComponent(o.reference)}`;
    if (o.djomy_transaction_id) return { mode: o.djomy_transaction_id.startsWith("sim_tx_") ? "simulated" : "live", redirectUrl: returnPath };

    if (!s.live_payment_enabled) {
      if (!o.is_test) throw new Error("Paiement réel désactivé.");
      const tx = `sim_tx_${crypto.randomUUID()}`;
      const { error } = await supabaseAdmin.from("music_orders")
        .update({ djomy_transaction_id: tx, payer_phone: data.payerPhone }).eq("id", o.id).is("djomy_transaction_id", null);
      if (error) throw new Error("Enregistrement impossible.");
      return { mode: "simulated", redirectUrl: returnPath };
    }

    const { createGatewayPayment } = await import("./djomy.server");
    const local = data.payerPhone.replace(/^\+?224/, "");
    const r = await createGatewayPayment({
      amount: o.price_gnf, payerNumber: local, countryCode: "GN", reference: o.reference,
      description: "GuiLove Music — chanson personnalisée",
      returnUrl: `https://guilove.shop${returnPath}`, cancelUrl: `https://guilove.shop${returnPath}`,
    });
    await supabaseAdmin.from("music_orders").update({ djomy_transaction_id: r.transactionId, payer_phone: data.payerPhone }).eq("id", o.id);
    return { mode: "live", redirectUrl: r.redirectUrl ?? r.paymentUrl ?? returnPath };
  });

/**
 * Return page check. Never trusts the browser: re-reads the order server-side and, in live mode,
 * asks Djomy directly. Only a server-confirmed `paid` order triggers the (budget-checked, once-only) generation.
 */
export const verifyMusicPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ reference: z.string().startsWith("guilove_music_").max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await context.supabase.from("music_orders")
      .select("id, reference, price_gnf, is_test, payment_status, generation_status, djomy_transaction_id").eq("reference", data.reference).maybeSingle();
    if (!o) throw new Error("Commande introuvable.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let payment = o.payment_status;
    if (payment === "pending" && o.djomy_transaction_id) {
      const { data: s } = await supabaseAdmin.from("music_settings").select("live_payment_enabled").eq("id", true).single();
      if (o.djomy_transaction_id.startsWith("sim_tx_")) {
        if (!o.is_test || s?.live_payment_enabled) throw new Error("Paiement test refusé.");
        await supabaseAdmin.rpc("music_settle_payment", { _reference: o.reference, _success: true, _amount_gnf: o.price_gnf });
        payment = "paid";
      } else {
        const { reconcileMusicDjomyPayment } = await import("./music.server");
        payment = await reconcileMusicDjomyPayment(supabaseAdmin, o.reference);
      }
    }
    let gen: { started: boolean; reason?: string | undefined; mode?: string | undefined } | null = null;
    if (payment === "paid") {
      const { startGeneration } = await import("./music.server");
      gen = await startGeneration(supabaseAdmin, o.id); // claim is atomic: replays return claimed=false
    }
    const { data: fresh } = await context.supabase.from("music_orders").select("payment_status, generation_status").eq("id", o.id).single();
    return { payment: fresh?.payment_status ?? payment, generation: fresh?.generation_status ?? o.generation_status, reason: gen?.reason ?? null };
  });
