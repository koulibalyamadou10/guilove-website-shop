import { describe, expect, it, vi, beforeEach } from "vitest";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("@/lib/order-email.server", () => ({ sendOrderConfirmationOnce: vi.fn() }));
const statusFromDjomy = vi.fn();

import * as djomy from "@/lib/djomy.server";
import { readFileSync } from "node:fs";

const pay = { reference: "guilove_gift_abc", amount_gnf: 210000, currency: "GNF", status: "pending", djomy_transaction_id: "tx1" };
const admin = { rpc: (...a: unknown[]) => rpc(...a) };

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ error: null }); statusFromDjomy.mockReset();
  process.env["DJOMY_CLIENT_ID"] = "id"; process.env["DJOMY_CLIENT_SECRET"] = "secret"; });

function mockDjomy(d: Record<string, unknown>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (String(url).endsWith("/v1/auth")) return new Response(JSON.stringify({ success: true, data: { accessToken: "t", expiresIn: 300 } }));
    return new Response(JSON.stringify({ success: true, data: d }));
  }));
}
const settled = () => rpc.mock.calls.some((c) => c[0] === "gift_settle_payment");

describe("Chemin 1 et 2 — code source", () => {
  const src = readFileSync("src/lib/payments.functions.ts", "utf8");
  it("getPaymentStatus ne règle plus jamais un paiement simulé par simple délai", () => {
    const body = src.slice(src.indexOf("export const getPaymentStatus"));
    expect(body).not.toMatch(/settle\(/);
    expect(body).not.toMatch(/SIM_PENDING_RESOLVE_MS/);
  });
  it("startSimulatedPayment exige la permission équipe pour un succès", () => {
    const body = src.slice(src.indexOf("export const startSimulatedPayment"), src.indexOf("async function settle"));
    expect(body).toMatch(/gift_can", \{ _perm: "orders" \}/);
    expect(body.indexOf("gift_can")).toBeLessThan(body.indexOf("settle(supabaseAdmin"));
    expect(body).toMatch(/getDjomyConfig\(\)\.enabled/);
  });
});

describe("Réconciliation Djomy (serveur)", () => {
  it("paiement falsifié : montant inférieur → aucun règlement", async () => {
    mockDjomy({ transactionId: "tx1", status: "SUCCESS", paidAmount: 1000, currency: "GNF", merchantPaymentReference: pay.reference });
    expect(await djomy.reconcileDjomyPayment(admin, pay)).toBe("verifying"); expect(settled()).toBe(false);
  });
  it("devise différente → aucun règlement", async () => {
    mockDjomy({ transactionId: "tx1", status: "SUCCESS", paidAmount: 210000, currency: "USD", merchantPaymentReference: pay.reference });
    await djomy.reconcileDjomyPayment(admin, pay); expect(settled()).toBe(false);
  });
  it("référence d'une autre commande → aucun règlement", async () => {
    mockDjomy({ transactionId: "tx1", status: "SUCCESS", paidAmount: 210000, currency: "GNF", merchantPaymentReference: "guilove_gift_other" });
    await djomy.reconcileDjomyPayment(admin, pay); expect(settled()).toBe(false);
  });
  it("paiement échoué → libération via gift_fail_payment, pas de règlement", async () => {
    mockDjomy({ transactionId: "tx1", status: "FAILED", paidAmount: 0, currency: "GNF", merchantPaymentReference: pay.reference });
    expect(await djomy.reconcileDjomyPayment(admin, pay)).toBe("failed");
    expect(settled()).toBe(false); expect(rpc.mock.calls[0]?.[0]).toBe("gift_fail_payment");
  });
  it("Djomy indisponible → statut conservé, jamais succès", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("net"); }));
    expect(await djomy.reconcileDjomyPayment(admin, pay)).toBe("pending"); expect(settled()).toBe(false);
  });
  it("notification répétée sur paiement déjà final → aucun appel", async () => {
    mockDjomy({ transactionId: "tx1", status: "SUCCESS", paidAmount: 210000, currency: "GNF", merchantPaymentReference: pay.reference });
    expect(await djomy.reconcileDjomyPayment(admin, { ...pay, status: "success" })).toBe("success"); expect(rpc).not.toHaveBeenCalled();
  });
  it("paiement réel exact → règlement unique", async () => {
    mockDjomy({ transactionId: "tx1", status: "SUCCESS", paidAmount: 210000, currency: "GNF", merchantPaymentReference: pay.reference });
    expect(await djomy.reconcileDjomyPayment(admin, pay)).toBe("success");
    expect(rpc.mock.calls.filter((c) => c[0] === "gift_settle_payment")).toHaveLength(1);
  });
});

describe("Authenticité du webhook", () => {
  it("rejette une signature absente, falsifiée ou mal formée", async () => {
    const raw = '{"data":{}}';
    expect(await djomy.verifyWebhookSignature(raw, null)).toBe(false);
    expect(await djomy.verifyWebhookSignature(raw, "v1:deadbeef")).toBe(false);
    expect(await djomy.verifyWebhookSignature(raw, "bad")).toBe(false);
    const good = await djomy.hmacHex(raw, "secret");
    expect(await djomy.verifyWebhookSignature(raw, `v1:${good}`)).toBe(true);
    expect(await djomy.verifyWebhookSignature(raw + " ", `v1:${good}`)).toBe(false);
  });
});
