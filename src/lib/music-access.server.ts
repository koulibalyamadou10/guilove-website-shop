// Server-only: GuiLove Music private access links + delivery e-mail. Tokens are never logged or stored in clear.
import type { SupabaseClient } from "@supabase/supabase-js";

type Admin = SupabaseClient;
export const ACCESS_DAYS = 90;
const STALE_MS = 5 * 60 * 1000;
const SITE = "https://guilove.shop";

/** 32 random bytes → 64 hex chars (256 bits of entropy). */
export function newAccessToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function hashAccessToken(token: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`guilove_music_access:${token}`));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Returns the signed-in user id from the bearer header, or null (guest). Never throws. */
export async function optionalUserId(admin: Admin): Promise<string | null> {
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const h = getRequestHeader("authorization") ?? "";
    const jwt = h.startsWith("Bearer ") ? h.slice(7) : "";
    if (!jwt) return null;
    const { data } = await admin.auth.getUser(jwt);
    return data.user?.id ?? null;
  } catch { return null; }
}

export type AccessOrder = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Authorises access to one Music order: owner (signed-in, user_id match) OR a valid, unexpired, unrevoked guest token.
 * Same generic error for every failure so references can't be probed.
 */
export async function authoriseOrder(admin: Admin, reference: string, token: string | undefined, cols: string): Promise<AccessOrder> {
  const { data: o } = await admin.from("music_orders")
    .select(`id, user_id, access_token_hash, email_token_hash, access_expires_at, access_revoked_at, ${cols}`).eq("reference", reference).maybeSingle();
  const deny = new Error("Lien invalide ou expiré.");
  if (!o) throw deny;
  const row = o as AccessOrder;
  const uid = await optionalUserId(admin);
  if (uid && row.user_id === uid) return row;
  if (!token || !/^[0-9a-f]{64}$/.test(token) || (!row.access_token_hash && !row.email_token_hash)) throw deny;
  if (row.access_revoked_at || (row.access_expires_at && new Date(row.access_expires_at) < new Date())) throw deny;
  const h = await hashAccessToken(token);
  const ok = (row.access_token_hash && safeEqual(h, row.access_token_hash)) || (row.email_token_hash && safeEqual(h, row.email_token_hash));
  if (!ok) throw deny;
  return row;
}

export type MusicEmailResult = "sent" | "skipped" | "failed";

/**
 * Sends the "your song is ready" e-mail exactly once, only when a REAL audio file exists (generation_status=completed + audio_path).
 * States: pending → sending → sent | failed (retryable) | skipped. Atomic claim on email_attempts; stale `sending` reclaimable after 5 min.
 * A fresh access token is minted for the e-mail (old link revoked by replacement). Never throws.
 */
export async function sendMusicReadyEmailOnce(admin: Admin, orderId: string, opts: { forceFail?: boolean; send?: typeof import("@/lib/email-templates/send-email").sendTemplateEmail } = {}): Promise<MusicEmailResult> {
  const { data: cur } = await admin.from("music_orders")
    .select("id, reference, recipient_name, occasion, style, customer_email, generation_status, audio_path, email_status, email_attempts, email_claimed_at").eq("id", orderId).maybeSingle();
  if (!cur || cur.generation_status !== "completed" || !cur.audio_path || !cur.customer_email) return "skipped";
  if (cur.email_status === "sent" || cur.email_status === "skipped") return "skipped";
  const stale = new Date(Date.now() - STALE_MS).toISOString();
  let q = admin.from("music_orders").update({ email_status: "sending", email_claimed_at: new Date().toISOString(), email_attempts: (cur.email_attempts ?? 0) + 1 })
    .eq("id", cur.id).eq("email_attempts", cur.email_attempts ?? 0);
  q = cur.email_status === "sending" ? q.eq("email_status", "sending").lt("email_claimed_at", stale) : q.in("email_status", ["pending", "failed"]);
  const { data: claimed } = await q.select("id");
  if (!claimed?.length) return "skipped";

  const finish = (patch: Record<string, unknown>) => admin.from("music_orders").update(patch).eq("id", cur.id);
  try {
    if (opts.forceFail) throw new Error("forced_test_failure");
    const token = newAccessToken();
    // Separate e-mail token: the on-page private link the customer already saved stays valid.
    await finish({ email_token_hash: await hashAccessToken(token) });
    const send = opts.send ?? (await import("@/lib/email-templates/send-email")).sendTemplateEmail;
    const r = await send("music-delivery", cur.customer_email, {
      templateData: {
        recipientName: cur.recipient_name, occasion: cur.occasion, style: cur.style, reference: cur.reference,
        listenUrl: `${SITE}/musique/ecoute?ref=${encodeURIComponent(cur.reference)}&t=${token}`, validDays: ACCESS_DAYS,
      },
      idempotencyKey: `music-delivery-${cur.id}`,
    });
    if (!r.sent) { await finish({ email_status: "skipped", email_error: r.reason ?? "not_sent" }); return "skipped"; }
    await finish({ email_status: "sent", email_sent_at: new Date().toISOString(), email_error: null });
    return "sent";
  } catch (e) {
    await finish({ email_status: "failed", email_error: String((e as Error)?.message ?? e).slice(0, 300) });
    console.error("[music-email] failed", cur.reference);
    return "failed";
  }
}
