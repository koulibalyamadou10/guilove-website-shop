import { describe, expect, it, vi } from "vitest";
import { hashAccessToken, newAccessToken, sendMusicReadyEmailOnce, authoriseOrder } from "@/lib/music-access.server";

vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: () => undefined }));

// Minimal in-memory fake of the admin client for one music_orders row.
function fakeAdmin(row: Record<string, any>) {
  const admin: any = {
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => {
      const f: Record<string, any> = {}; let patch: any = null;
      const b: any = {
        select: () => b, maybeSingle: async () => (match() ? { data: { ...row } } : { data: null }),
        update: (p: any) => { patch = p; return b; },
        eq: (k: string, v: any) => { f[k] = (x: any) => x === v; return b; }, is: (k: string) => { f[k] = (x: any) => x == null; return b; },
        in: (k: string, v: any[]) => { f[k] = (x: any) => v.includes(x); return b; }, lt: (k: string, v: any) => { f[k] = (x: any) => x < v; return b; },
        then: (res: any) => { const ok = match(); if (ok && patch) Object.assign(row, patch); res({ data: ok ? [{ id: row["id"] }] : [] }); },
      };
      const match = () => Object.entries(f).every(([k, fn]) => fn(row[k]));
      return b;
    },
  };
  return admin;
}
const base = () => ({ id: "o1", reference: "guilove_music_x", recipient_name: "A", occasion: "o", style: "s", customer_email: "a@b.co",
  generation_status: "completed", audio_path: "o1/g.mp3", email_status: "pending", email_attempts: 0, email_claimed_at: null, user_id: null,
  access_token_hash: null as string | null, access_expires_at: null as string | null, access_revoked_at: null as string | null });

describe("music access & delivery e-mail", () => {
  it("tokens are 256-bit hex and hashed", async () => {
    const t = newAccessToken(); expect(t).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashAccessToken(t)).not.toBe(t);
  });
  it("sends once, never twice", async () => {
    const row = base(); const send = vi.fn(async () => ({ sent: true as const }));
    expect(await sendMusicReadyEmailOnce(fakeAdmin(row), "o1", { send })).toBe("sent");
    expect(await sendMusicReadyEmailOnce(fakeAdmin(row), "o1", { send })).toBe("skipped");
    expect(send).toHaveBeenCalledTimes(1); expect(row.email_status).toBe("sent");
  });
  it("never sends without a real audio file (simulation / failed generation)", async () => {
    const send = vi.fn();
    for (const g of ["completed_simulated", "failed", "generating"]) {
      expect(await sendMusicReadyEmailOnce(fakeAdmin({ ...base(), generation_status: g, audio_path: null }), "o1", { send: send as any })).toBe("skipped");
    }
    expect(send).not.toHaveBeenCalled();
  });
  it("failure is recorded and retryable exactly once", async () => {
    const row = base(); const send = vi.fn(async () => ({ sent: true as const }));
    expect(await sendMusicReadyEmailOnce(fakeAdmin(row), "o1", { forceFail: true })).toBe("failed");
    expect(row.email_status).toBe("failed");
    expect(await sendMusicReadyEmailOnce(fakeAdmin(row), "o1", { send })).toBe("sent");
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("guest token: valid accepted; wrong, expired, revoked refused", async () => {
    const t = newAccessToken(); const h = await hashAccessToken(t);
    const ok = { ...base(), access_token_hash: h, access_expires_at: new Date(Date.now() + 1e7).toISOString() };
    await expect(authoriseOrder(fakeAdmin(ok), "guilove_music_x", t, "id")).resolves.toBeTruthy();
    await expect(authoriseOrder(fakeAdmin(ok), "guilove_music_x", newAccessToken(), "id")).rejects.toThrow();
    await expect(authoriseOrder(fakeAdmin(ok), "guilove_music_x", undefined, "id")).rejects.toThrow();
    await expect(authoriseOrder(fakeAdmin({ ...ok, access_expires_at: new Date(Date.now() - 1000).toISOString() }), "guilove_music_x", t, "id")).rejects.toThrow();
    await expect(authoriseOrder(fakeAdmin({ ...ok, access_revoked_at: new Date().toISOString() }), "guilove_music_x", t, "id")).rejects.toThrow();
  });
});
