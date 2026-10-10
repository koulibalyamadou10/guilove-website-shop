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
