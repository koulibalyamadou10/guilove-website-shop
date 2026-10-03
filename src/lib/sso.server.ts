import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

export const SSO_ISSUER = "guilove";
export const SSO_AUDIENCE = "guilove.shop";
export const SSO_CODE_TTL_SECONDS = 120;
export const SSO_CLOCK_SKEW_SECONDS = 60;

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const newOpaqueCode = () => randomBytes(32).toString("base64url");

/** Signature = hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)) */
export function signSso(secret: string, timestamp: string, rawBody: string) {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export function verifySsoSignature(secret: string, timestamp: string | null, rawBody: string, signature: string | null, nowMs = Date.now()) {
  if (!timestamp || !signature || !/^\d{10}$/.test(timestamp)) return "MISSING_SIGNATURE";
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > SSO_CLOCK_SKEW_SECONDS) return "EXPIRED_REQUEST";
  const expected = Buffer.from(signSso(secret, timestamp, rawBody));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "BAD_SIGNATURE";
  return null;
}
