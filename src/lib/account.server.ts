import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

const N = 16384;
export function hashPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  const h = scryptSync(pin, salt, 32, { N }).toString("hex");
  return `scrypt$${N}$${salt}$${h}`;
}
export function verifyPin(pin: string, stored: string) {
  const [alg, n, salt, h] = stored.split("$");
  if (alg !== "scrypt" || !salt || !h) return false;
  const a = scryptSync(pin, salt, 32, { N: Number(n) });
  const b = Buffer.from(h, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const PIN_RE = /^\d{5}$/;
export const MAX_FAILS = 5; // consecutive wrong codes before a lock
export const IP_MAX_FAILS_PER_HOUR = 20;
/** Lock grows with repeated lockouts: 15 min, 30 min, 60 min… capped at 24 h. */
export const lockMinutes = (fails: number) => Math.min(24 * 60, 15 * 2 ** Math.max(0, Math.floor(fails / MAX_FAILS) - 1));
