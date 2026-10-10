import { createFileRoute } from "@tanstack/react-router";

// Prepared for later: today the merchant webhook points to GuiLove, so payments are confirmed
// by direct server verification. Never trusts the payload: it only triggers a Djomy status check.
export const Route = createFileRoute("/api/public/djomy/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const { verifyWebhookSignature, reconcileDjomyPayment, GIFT_REF_PREFIX, getDjomyConfig, parseDjomyWebhook } = await import("@/lib/djomy.server");
        if (!getDjomyConfig().enabled) return new Response("not configured", { status: 503 });
        if (!(await verifyWebhookSignature(raw, request.headers.get("x-webhook-signature")))) return new Response("invalid signature", { status: 401 });

        let body: Record<string, unknown>;
        try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
        const w = parseDjomyWebhook(body); // V1 or V2
        const ref = w.reference;
        const tx = w.transactionId;
        const eventId = w.eventId || `${tx}:${w.eventType}:${w.status}`;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const handled = ref.startsWith(GIFT_REF_PREFIX) ? "gift" : ref.startsWith("guilove_music_") ? "music" : "ignored";
        const { error: dup } = await supabaseAdmin.from("gift_payment_events").insert({
          event_id: eventId.slice(0, 200), event_type: `${w.version}:${w.eventType}`.slice(0, 60),
          merchant_reference: ref.slice(0, 120), transaction_id: tx.slice(0, 120), handled, payload: body as never,
        });
        if (dup) return new Response("ok", { status: 200 }); // already received
        if (handled === "ignored") { console.log("[djomy webhook] ignored foreign reference"); return new Response("ok"); }
        if (handled === "music") {
          const { reconcileMusicDjomyPayment } = await import("@/lib/music.server");
          const { data: mo } = await supabaseAdmin.from("music_orders").select("djomy_transaction_id").eq("reference", ref).maybeSingle();
          if (mo && mo.djomy_transaction_id === tx) await reconcileMusicDjomyPayment(supabaseAdmin, ref);
          return new Response("ok");
        }

        const { data: pay } = await supabaseAdmin.from("gift_payments")
          .select("reference, amount_gnf, currency, status, djomy_transaction_id").eq("reference", ref).maybeSingle();
        if (!pay || pay.djomy_transaction_id !== tx) { console.log("[djomy webhook] unknown gift reference"); return new Response("ok"); }
        await reconcileDjomyPayment(supabaseAdmin, pay);
        return new Response("ok");
      },
    },
  },
});
