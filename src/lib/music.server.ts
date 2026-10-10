// Server-only GuiLove Music engine. FAL_KEY is read inside functions only, never logged or returned.
// Live fal.ai calls happen only when music_settings.live_generation_enabled AND the order is not a test.
import type { SupabaseClient } from "@supabase/supabase-js";

const FAL_QUEUE = "https://queue.fal.run/fal-ai/minimax-music";

function falKey() {
  const k = process.env["FAL_KEY"];
  if (!k) throw new Error("FAL_KEY_MISSING");
  return k;
}

const STYLE_PROMPT: Record<string, string> = {
  "Afrobeat romantique": "Afrobeat romantique, percussions douces, guitare chaleureuse, basse ronde, 98 BPM",
  RnB: "RnB romantique, nappes douces, groove lent, 80 BPM",
  Rap: "Rap mélodique, beat moderne, 90 BPM",
  Amapiano: "Amapiano, log drums, piano jazzy, 112 BPM",
  Zouk: "Zouk love, guitare et synthés doux, 90 BPM",
  Pop: "Pop romantique moderne, 100 BPM",
  "Acoustique romantique": "Acoustique romantique, guitare et voix intime, 85 BPM",
  "Musique douce": "Ballade douce, piano et cordes, 70 BPM",
};
const VOICE_PROMPT: Record<string, string> = { Masculine: "voix masculine", "Féminine": "voix féminine", "Duo homme et femme": "duo voix homme et femme" };

export function buildPrompt(o: { style: string; voice: string; language: string; occasion: string }) {
  const style = STYLE_PROMPT[o.style] ?? o.style;
  const lang = o.language === "Anglais" ? "chantée en anglais" : "chantée en français";
  return `${style}, ${VOICE_PROMPT[o.voice] ?? "voix chaleureuse"}, ${lang}, émotion sincère, ${o.occasion}`.slice(0, 1900);
}

async function falFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${FAL_QUEUE}${path}`, {
    ...init, headers: { Authorization: `Key ${falKey()}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new Error(`FAL_HTTP_${res.status}`);
  return j ?? {};
}

type Admin = SupabaseClient;

/** Claims (atomic, budget-checked) then submits once. Never re-submits if a request id exists. */
export async function startGeneration(admin: Admin, orderId: string) {
  // A real (non-test) paid order must never receive a simulated song: keep it queued ("ready")
  // until live generation is enabled, so no paying customer is told a fake track is done.
  const [{ data: ord }, { data: st }] = await Promise.all([
    admin.from("music_orders").select("is_test").eq("id", orderId).single(),
    admin.from("music_settings").select("live_generation_enabled").eq("id", true).single(),
  ]);
  if (ord && !ord.is_test && !st?.live_generation_enabled) return { started: false, reason: "AWAITING_LIVE_GENERATION" };
  const { data: claim, error } = await admin.rpc("music_claim_generation" as never, { _order: orderId } as never);
  if (error) throw new Error(error.message);
  const c = claim as { claimed: boolean; reason?: string; generation_id?: string; mode?: string };
  if (!c.claimed) return { started: false, reason: c.reason };

  if (c.mode !== "live") {
    // Simulation: no network call, no audio file, no cost.
    await admin.rpc("music_record_request" as never, { _generation: c.generation_id, _request_id: `sim_${crypto.randomUUID()}` } as never);
    await admin.rpc("music_finish_generation" as never, { _generation: c.generation_id, _success: true, _audio_path: null, _error: null } as never);
    return { started: true, mode: "simulated" };
  }

  const { data: o } = await admin.from("music_orders").select("lyrics, style, voice, language, occasion").eq("id", orderId).single();
  try {
    const j = await falFetch("/v2.6", { method: "POST", body: JSON.stringify({ prompt: buildPrompt(o as never), lyrics: (o as { lyrics: string }).lyrics }) });
    const reqId = String(j["request_id"] ?? "");
    if (!reqId) throw new Error("FAL_NO_REQUEST_ID");
    await admin.rpc("music_record_request" as never, { _generation: c.generation_id, _request_id: reqId } as never);
    return { started: true, mode: "live" };
  } catch (e) {
    // Submission state unknown → mark failed for manual review; never auto-retry.
    await admin.rpc("music_finish_generation" as never, { _generation: c.generation_id, _success: false, _audio_path: null, _error: (e as Error).message.slice(0, 200) } as never);
    return { started: false, reason: "SUBMIT_FAILED" };
  }
}

/** Polls an existing request id only (free). Stores the MP3 privately on completion. */
export async function refreshGeneration(admin: Admin, orderId: string) {
  const { data: g } = await admin.from("music_generations").select("id, mode, status, fal_request_id")
    .eq("order_id", orderId).order("attempt", { ascending: false }).limit(1).maybeSingle();
  if (!g || g.mode !== "live" || !g.fal_request_id || g.status === "completed" || g.status === "failed") return;
  const st = await falFetch(`/requests/${encodeURIComponent(g.fal_request_id)}/status`);
  const s = String(st["status"] ?? "");
  if (s === "IN_PROGRESS") await admin.from("music_generations").update({ status: "in_progress" }).eq("id", g.id);
  if (s !== "COMPLETED") return;
  const r = await falFetch(`/requests/${encodeURIComponent(g.fal_request_id)}`);
  const url = String((r["audio"] as { url?: string } | undefined)?.url ?? "");
  if (!url.startsWith("https://")) {
    await admin.rpc("music_finish_generation" as never, { _generation: g.id, _success: false, _audio_path: null, _error: "FAL_NO_AUDIO" } as never);
    return;
  }
  const mp3 = await fetch(url);
  if (!mp3.ok) return; // retry download later; request id kept, no new billing
  const path = `${orderId}/${g.id}.mp3`;
  const { error } = await admin.storage.from("music-tracks").upload(path, await mp3.arrayBuffer(), { contentType: "audio/mpeg", upsert: true });
  if (error) return;
  await admin.rpc("music_finish_generation" as never, { _generation: g.id, _success: true, _audio_path: path, _error: null } as never);
  // Real audio now exists → deliver by e-mail exactly once.
  const { sendMusicReadyEmailOnce } = await import("./music-access.server");
  await sendMusicReadyEmailOnce(admin, orderId);
}

export const MUSIC_REF_PREFIX = "guilove_music_";

/**
 * Music-only Djomy reconciliation. Asks Djomy directly (GET status); never trusts the browser or webhook payload.
 * Settles only if reference, transaction id, exact amount (order price, 45 000 GNF) and GNF currency match.
 * Network errors or mismatches keep the order pending. Idempotent via music_settle_payment row lock.
 */
export async function reconcileMusicDjomyPayment(admin: Admin, reference: string): Promise<string> {
  if (!reference.startsWith(MUSIC_REF_PREFIX)) return "ignored";
  const { data: o } = await admin.from("music_orders")
    .select("reference, price_gnf, payment_status, djomy_transaction_id, is_test").eq("reference", reference).maybeSingle();
  if (!o) return "unknown";
  if (o.payment_status !== "pending" || !o.djomy_transaction_id || o.is_test) return o.payment_status;
  const { data: s } = await admin.from("music_settings").select("live_payment_enabled").eq("id", true).single();
  if (!s?.live_payment_enabled) return "live_payment_disabled";

  const { getPaymentStatusFromDjomy, mapDjomyStatus } = await import("./djomy.server");
  let d;
  try { d = await getPaymentStatusFromDjomy(o.djomy_transaction_id); }
  catch { return "pending"; }
  if (d.merchantPaymentReference !== o.reference || d.transactionId !== o.djomy_transaction_id) return "pending";
  const st = mapDjomyStatus(d.status);
  if (st === "pending") return "pending";
  if (st === "success") {
    if (Number(d.paidAmount) !== o.price_gnf || (d.currency ?? "GNF").toUpperCase() !== "GNF") return "verifying";
    await admin.rpc("music_settle_payment" as never, { _reference: o.reference, _success: true, _amount_gnf: o.price_gnf } as never);
    return "paid";
  }
  await admin.rpc("music_settle_payment" as never, { _reference: o.reference, _success: false, _amount_gnf: 0 } as never);
  return st;
}
