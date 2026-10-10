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
  // Optional: the song is always delivered on-site; e-mail is an extra copy of the private link.
  email: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().toLowerCase().email().max(254).optional()),
});
const refInput = { reference: z.string().startsWith("guilove_music_").max(120), token: z.string().regex(/^[0-9a-f]{64}$/).optional() };

/** Public: guests and signed-in users. Access token minted server-side (256 bits), only its hash is stored. */
export const createMusicOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => orderInput.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { optionalUserId, newAccessToken, hashAccessToken } = await import("./music-access.server");
    const uid = await optionalUserId(supabaseAdmin);
    const token = newAccessToken();
    const { data: r, error } = await supabaseAdmin.rpc("music_create_order_v2", {
      _user: uid as string, _email: data.email ?? "", _token_hash: await hashAccessToken(token),
      _occasion: data.occasion, _name: data.name, _style: data.style, _voice: data.voice, _language: data.language, _lyrics: data.lyrics,
    });
    if (error) throw new Error(error.message.includes("MUSIC_DISABLED") ? "Le studio musical est momentanément fermé." : error.message.includes("INVALID_EMAIL") ? "Adresse e-mail invalide." : "Commande impossible.");
    const o = r as { id: string; reference: string; reused: boolean };
    return { ...o, accessToken: token };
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
  .inputValidator((d) => z.object({ ...refInput, payerPhone: z.string().regex(/^\+?[0-9]{8,15}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { authoriseOrder } = await import("./music-access.server");
    const o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "reference, price_gnf, is_test, payment_status, djomy_transaction_id");
    if (o.payment_status !== "pending") throw new Error("Cette commande n’attend plus de paiement.");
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

    const { createGatewayPayment, getDjomyConfig } = await import("./djomy.server");
    let cfg;
    try { cfg = getDjomyConfig(); } catch { throw new Error("Le paiement Djomy n’est pas disponible pour le moment. Aucun montant n’a été prélevé."); }
    if (!cfg.enabled || cfg.env !== "live") throw new Error("Le paiement Djomy n’est pas disponible pour le moment. Aucun montant n’a été prélevé.");
    const { phoneParts } = await import("@/components/PhoneInput");
    const { iso, local } = phoneParts(data.payerPhone.replace(/\s/g, ""));
    let r;
    try {
      r = await createGatewayPayment({
        amount: o.price_gnf, payerNumber: local, countryCode: iso, reference: o.reference,
        description: `GuiLove Music commande ${o.reference}`,
        returnUrl: `https://guilove.shop${returnPath}`, cancelUrl: `https://guilove.shop${returnPath}`,
      });
    } catch (e) {
      console.error("[music-djomy] create", String(e).slice(0, 160));
      throw new Error("Djomy n’a pas pu créer le paiement. Vérifiez le numéro et réessayez. Aucun montant n’a été prélevé.");
    }
    const url = r.redirectUrl ?? r.paymentUrl;
    if (!r.transactionId || !url) throw new Error("Djomy n’a pas renvoyé de page de paiement. Réessayez dans quelques instants.");
    const { data: saved } = await supabaseAdmin.from("music_orders")
      .update({ djomy_transaction_id: r.transactionId, payer_phone: data.payerPhone }).eq("id", o.id).is("djomy_transaction_id", null).select("id");
    if (!saved?.length) return { mode: "live", redirectUrl: returnPath };
    return { mode: "live", redirectUrl: url };
  });

/**
 * Return page check. Never trusts the browser: re-reads the order server-side and, in live mode,
 * asks Djomy directly. Only a server-confirmed `paid` order triggers the (budget-checked, once-only) generation.
 */
export const verifyMusicPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object(refInput).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { authoriseOrder } = await import("./music-access.server");
    const o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "reference, price_gnf, is_test, payment_status, generation_status, djomy_transaction_id");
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
    // Poll the existing fal.ai request (free, never re-submits) so the return page can complete delivery.
    const { data: cur } = await supabaseAdmin.from("music_orders").select("generation_status").eq("id", o.id).single();
    if (cur?.generation_status === "generating") {
      const { refreshGeneration } = await import("./music.server");
      try { await refreshGeneration(supabaseAdmin, o.id); } catch { /* retry on next poll */ }
    }
    const { data: fresh } = await supabaseAdmin.from("music_orders").select("payment_status, generation_status").eq("id", o.id).single();
    return { payment: fresh?.payment_status ?? payment, generation: fresh?.generation_status ?? o.generation_status, reason: gen?.reason ?? null };
  });


const GEN_DONE = new Set(["completed", "completed_simulated", "failed", "blocked"]);

/** Private listening page: owner or valid guest token. Signed URLs are short-lived (10 min) and only for a real file. */
export const getMusicAccess = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object(refInput).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { authoriseOrder, sendMusicReadyEmailOnce } = await import("./music-access.server");
    let o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "reference, recipient_name, occasion, style, voice, language, lyrics, payment_status, generation_status, audio_path, email_status, customer_email, created_at");
    if (o.payment_status === "paid" && o.generation_status === "ready") {
      // Resume a paid order queued while live generation was off (atomic claim prevents duplicates).
      const { startGeneration } = await import("./music.server");
      try { await startGeneration(supabaseAdmin, o.id); } catch { /* retry on next view */ }
      o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "reference, recipient_name, occasion, style, voice, language, lyrics, payment_status, generation_status, audio_path, email_status, customer_email, created_at").catch(() => o);
    }
    if (o.generation_status === "generating") {
      const { refreshGeneration } = await import("./music.server");
      try { await refreshGeneration(supabaseAdmin, o.id); } catch { /* retry on next view */ }
      o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "reference, recipient_name, occasion, style, voice, language, lyrics, payment_status, generation_status, audio_path, email_status, customer_email, created_at").catch(() => o);
    }
    if (o.generation_status === "completed" && o.audio_path && o.email_status === "pending") await sendMusicReadyEmailOnce(supabaseAdmin, o.id);
    let listenUrl: string | null = null, downloadUrl: string | null = null;
    if (o.generation_status === "completed" && o.audio_path) {
      const b = supabaseAdmin.storage.from("music-tracks");
      listenUrl = (await b.createSignedUrl(o.audio_path, 600)).data?.signedUrl ?? null;
      downloadUrl = (await b.createSignedUrl(o.audio_path, 600, { download: `GuiLove-Music-${String(o.recipient_name).replace(/[^\p{L}0-9]+/gu, "-")}.mp3` })).data?.signedUrl ?? null;
    }
    const em = String(o.customer_email ?? "");
    return {
      reference: o.reference as string, recipientName: o.recipient_name as string, occasion: o.occasion as string, style: o.style as string,
      lyrics: o.lyrics as string, payment: o.payment_status as string, generation: o.generation_status as string,
      emailStatus: o.email_status as string, emailMasked: em ? em.replace(/^(.).*(@.*)$/, "$1•••$2") : "",
      listenUrl, downloadUrl, finished: GEN_DONE.has(o.generation_status),
    };
  });

/** Retry the delivery e-mail only if it failed (never sends a duplicate once `sent`). */
export const resendMusicEmail = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object(refInput).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { authoriseOrder, sendMusicReadyEmailOnce } = await import("./music-access.server");
    const o = await authoriseOrder(supabaseAdmin, data.reference, data.token, "email_status");
    if (o.email_status === "sent") return { result: "already_sent" as const };
    return { result: await sendMusicReadyEmailOnce(supabaseAdmin, o.id) };
  });

/** Links guest orders to the signed-in account — only when the account e-mail is confirmed. */
export const claimMyMusicOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = u.user?.email?.toLowerCase();
    if (!email || !u.user?.email_confirmed_at) return { linked: 0, reason: "email_not_confirmed" };
    const { data: rows } = await supabaseAdmin.from("music_orders").update({ user_id: context.userId })
      .is("user_id", null).eq("customer_email", email).select("id");
    return { linked: rows?.length ?? 0 };
  });
