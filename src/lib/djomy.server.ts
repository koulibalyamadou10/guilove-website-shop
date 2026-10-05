// Server-only Djomy client for GuiLove.shop. Secrets are read inside functions only.
// Sandbox is forced unless DJOMY_ENV is explicitly "live" AND DJOMY_LIVE_ALLOWED === "yes".

export const GIFT_REF_PREFIX = "guilove_gift_";

export function getDjomyConfig() {
  const clientId = process.env["DJOMY_CLIENT_ID"];
  const clientSecret = process.env["DJOMY_CLIENT_SECRET"];
  const wantLive = (process.env["DJOMY_ENV"] ?? "sandbox").toLowerCase() === "live";
  const live = wantLive && process.env["DJOMY_LIVE_ALLOWED"] === "yes";
  return {
    clientId, clientSecret, env: live ? "live" : "sandbox",
    baseUrl: live ? "https://api.djomy.africa" : "https://sandbox-api.djomy.africa",
    partnerDomain: process.env["DJOMY_PARTNER_DOMAIN"] ?? "",
    enabled: Boolean(clientId && clientSecret),
  };
}

function ready() {
  const c = getDjomyConfig();
  if (!c.clientId || !c.clientSecret) throw new Error("DJOMY_MISSING_CONFIG");
  return c as typeof c & { clientId: string; clientSecret: string };
}

export async function hmacHex(message: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Resp<T> = { success: boolean; message?: string; data: T; error?: { message?: string } | null };

async function baseHeaders() {
  const c = ready();
  const h: Record<string, string> = { "X-API-KEY": `${c.clientId}:${await hmacHex(c.clientId, c.clientSecret)}`, Accept: "application/json" };
  if (c.partnerDomain) h["X-PARTNER-DOMAIN"] = c.partnerDomain;
  return h;
}

let tokenCache: { token: string; exp: number } | null = null;
async function accessToken() {
  if (tokenCache && tokenCache.exp > Date.now() + 30_000) return tokenCache.token;
  const c = ready();
  const res = await fetch(`${c.baseUrl}/v1/auth`, { method: "POST", headers: { ...(await baseHeaders()), "Content-Type": "application/json" } });
  const j = (await res.json().catch(() => null)) as Resp<{ accessToken: string; expiresIn: number }> | null;
  if (!res.ok || !j?.success) throw new Error(`DJOMY_AUTH_FAILED ${res.status}`);
  tokenCache = { token: j.data.accessToken, exp: Date.now() + (j.data.expiresIn ?? 300) * 1000 };
  return tokenCache.token;
}

export type DjomyStatus = "CREATED" | "PENDING" | "REDIRECTED" | "SUCCESS" | "CAPTURED" | "FAILED" | "CANCELLED" | "TIMEOUT" | "REFUNDED";

export async function createGatewayPayment(input: {
  amount: number; payerNumber: string; countryCode?: string; reference: string; description: string; returnUrl: string; cancelUrl: string;
}) {
  const c = ready();
  const res = await fetch(`${c.baseUrl}/v1/payments/gateway`, {
    method: "POST",
    headers: { ...(await baseHeaders()), Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: input.amount, countryCode: input.countryCode ?? "GN", payerNumber: input.payerNumber,
      description: input.description, merchantPaymentReference: input.reference,
      returnUrl: input.returnUrl, cancelUrl: input.cancelUrl,
    }),
  });
  const j = (await res.json().catch(() => null)) as Resp<{ transactionId: string; redirectUrl?: string; paymentUrl?: string; status: DjomyStatus }> | null;
  if (!res.ok || !j?.success) throw new Error(`DJOMY_CREATE_FAILED ${res.status} ${j?.error?.message ?? ""}`);
  return j.data;
}

export async function getPaymentStatusFromDjomy(transactionId: string) {
  const c = ready();
  const res = await fetch(`${c.baseUrl}/v1/payments/${encodeURIComponent(transactionId)}/status`, {
    headers: { ...(await baseHeaders()), Authorization: `Bearer ${await accessToken()}` },
  });
  const j = (await res.json().catch(() => null)) as Resp<{
    transactionId: string; status: DjomyStatus; paidAmount: number; currency?: string; merchantPaymentReference: string;
  }> | null;
  if (!res.ok || !j?.success) throw new Error(`DJOMY_VERIFY_FAILED ${res.status}`);
  return j.data;
}

/**
 * Normalises Djomy webhook payloads (official structure first):
 * - V1: payment fields directly in body.data
 * - V2: payment fields in body.data.payment
 * Event metadata (eventId/eventType) is read at the top level.
 * Field aliases and a flat body fallback are defensive tolerance only.
 */
export function parseDjomyWebhook(body: Record<string, unknown>) {
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const data = obj(body["data"]);
  const isV2 = Boolean(data["payment"] && typeof data["payment"] === "object");
  const payment = isV2 ? obj(data["payment"]) : data;
  const first = (srcs: Record<string, unknown>[], keys: string[]) => {
    for (const src of srcs) for (const k of keys) {
      const v = src[k]; if (v !== undefined && v !== null && v !== "") return String(v);
    }
    return "";
  };
  // Official payment object first; flat body only as a last-resort fallback.
  const pay = (...keys: string[]) => first([payment, body], keys);
  const meta = (...keys: string[]) => first([body, data], keys);
  return {
    version: isV2 ? "v2" : "v1",
    eventId: meta("eventId", "event_id", "webhookId"),
    eventType: meta("eventType", "event", "type"),
    reference: pay("merchantPaymentReference", "merchant_payment_reference"),
    transactionId: pay("transactionId", "transaction_id", "paymentId"),
    status: pay("status", "paymentStatus"),
  };
}

export async function verifyWebhookSignature(rawBody: string, header: string | null) {
  if (!header) return false;
  const c = ready();
  const [v, sig] = header.split(":");
  if (v !== "v1" || !sig) return false;
  const exp = await hmacHex(rawBody, c.clientSecret);
  if (exp.length !== sig.length) return false;
  let d = 0;
  for (let i = 0; i < exp.length; i++) d |= exp.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}

type Pay = { reference: string; amount_gnf: number; currency: string; status: string; djomy_transaction_id: string | null };
const FINAL = ["success", "failed", "cancelled", "timeout"];

/**
 * Real Djomy statuses -> internal GuiLove.shop statuses.
 * "verifying" is INTERNAL ONLY (amount/currency anomaly); Djomy never returns it.
 * Unknown statuses are treated as still pending (never as failure).
 */
export function mapDjomyStatus(s: string): "success" | "failed" | "cancelled" | "timeout" | "pending" {
  switch (String(s).toUpperCase()) {
    case "SUCCESS": case "CAPTURED": return "success";
    case "FAILED": return "failed";
    case "CANCELLED": case "CANCELED": return "cancelled";
    case "TIMEOUT": case "EXPIRED": return "timeout";
    default: return "pending"; // CREATED, PENDING, REDIRECTED, unknown
  }
}

/**
 * Single reconciliation path (return page polling + webhook).
 * Asks Djomy directly; network errors keep pending/verifying. Idempotent via final-status guard + SQL RPCs.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function reconcileDjomyPayment(admin: any, pay: Pay): Promise<string> {
  if (FINAL.includes(pay.status) || !pay.djomy_transaction_id) return pay.status;
  let d;
  try { d = await getPaymentStatusFromDjomy(pay.djomy_transaction_id); }
  catch (e) { console.error("[djomy] verify unavailable", String(e).slice(0, 120)); return pay.status; }

  const refOk = d.merchantPaymentReference === pay.reference && d.transactionId === pay.djomy_transaction_id;
  if (!refOk) { console.error("[djomy] reference mismatch", pay.reference); return pay.status; }

  const internal = mapDjomyStatus(d.status);
  if (internal === "success") {
    const currency = (d.currency ?? "GNF").toUpperCase();
    if (Number(d.paidAmount) !== pay.amount_gnf || currency !== pay.currency) {
      console.error("[djomy] amount/currency mismatch", pay.reference);
      await admin.rpc("gift_mark_payment_verifying", { _payment_reference: pay.reference });
      return "verifying";
    }
    const { error } = await admin.rpc("gift_settle_payment", {
      _payment_reference: pay.reference, _success: true, _amount_gnf: pay.amount_gnf, _currency: pay.currency, _transaction_id: pay.djomy_transaction_id,
    });
    if (error) { console.error("[djomy] settle", error.message); return pay.status; }
    const { sendOrderConfirmationOnce } = await import("./order-email.server");
    await sendOrderConfirmationOnce(admin, pay.reference);
    return "success";
  }
  if (internal === "failed" || internal === "cancelled" || internal === "timeout") {
    const s = internal;
    const { error } = await admin.rpc("gift_fail_payment", {
      _payment_reference: pay.reference, _status: s,
      _note: s === "cancelled" ? "Paiement annulé" : s === "timeout" ? "Délai de paiement dépassé" : "Paiement non effectué",
    });
    if (error) { console.error("[djomy] fail", error.message); return pay.status; }
    return s;
  }
  return pay.status; // CREATED / PENDING / REDIRECTED: still waiting
}
