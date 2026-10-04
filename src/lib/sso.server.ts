import { createHash, createHmac, randomBytes } from "crypto";
import { z } from "zod";

export const GUILOVE_EXCHANGE_URL = "https://guilove.lovable.app/api/public/sso/guilove-shop/exchange";
export const PENDING_TTL_SECONDS = 15 * 60;

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const newOpaqueCode = () => randomBytes(32).toString("base64url");

/** hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)), lowercase, 64 chars. */
export function signSso(secret: string, timestamp: string, rawBody: string) {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

/** Only the minimal identity fields are kept; anything else GuiLove might send is dropped. */
const Identity = z.object({
  guilove_user_id: z.string().min(1).max(128),
  email: z.string().email().max(255).nullable().optional(),
  email_verified: z.boolean().optional().default(false),
  phone: z.string().max(32).nullable().optional(),
  phone_verified: z.boolean().optional().default(false),
  first_name: z.string().max(100).nullable().optional(),
  last_name: z.string().max(100).nullable().optional(),
});
export type GuiLoveIdentity = z.infer<typeof Identity>;

export type ExchangeResult =
  | { ok: true; identity: GuiLoveIdentity }
  | { ok: false; reason: "NOT_CONFIGURED" | "REJECTED" | "UNAVAILABLE" | "BAD_RESPONSE"; status?: number };

/** Server-to-server exchange. The raw body is built once, signed, and sent unchanged. */
export async function exchangeWithGuiLove(code: string, secret: string, fetchImpl: typeof fetch = fetch, nowMs = Date.now()): Promise<ExchangeResult> {
  if (!secret) return { ok: false, reason: "NOT_CONFIGURED" };
  const timestamp = Math.floor(nowMs / 1000).toString();
  const rawBody = JSON.stringify({ code });
  const signature = signSso(secret, timestamp, rawBody);
  let res: Response;
  try {
    res = await fetchImpl(GUILOVE_EXCHANGE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-GuiLove-Timestamp": timestamp, "X-GuiLove-Signature": signature },
      body: rawBody,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, reason: "UNAVAILABLE" };
  }
  if (res.status >= 500) return { ok: false, reason: "UNAVAILABLE", status: res.status };
  if (!res.ok) return { ok: false, reason: "REJECTED", status: res.status };
  try {
    const j = (await res.json()) as Record<string, unknown>;
    const parsed = Identity.safeParse((j["user"] as object) ?? (j["identity"] as object) ?? j);
    if (!parsed.success) return { ok: false, reason: "BAD_RESPONSE" };
    return { ok: true, identity: parsed.data };
  } catch {
    return { ok: false, reason: "BAD_RESPONSE" };
  }
}
