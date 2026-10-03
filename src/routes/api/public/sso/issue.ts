import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SSO_AUDIENCE, SSO_CODE_TTL_SECONDS, SSO_ISSUER, newOpaqueCode, sha256, verifySsoSignature } from "@/lib/sso.server";

/**
 * Called ONLY by the GuiLove backend (server-to-server), never by a browser.
 * Returns a one-time opaque code; GuiLove then redirects the user to /sso?code=...
 * Only minimal identity is accepted — no Premium/Matchs/Messages/Événements data.
 */
const Body = z.object({
  iss: z.literal(SSO_ISSUER),
  aud: z.literal(SSO_AUDIENCE),
  sub: z.string().min(1).max(128),
  email: z.string().email().max(255),
  email_verified: z.literal(true),
  name: z.string().max(100).optional(),
  nonce: z.string().min(16).max(128),
}).strict();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/sso/issue")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["GUILOVE_SSO_SECRET"];
        if (!secret) return json(503, { error: "SSO_NOT_CONFIGURED" });
        const raw = await request.text();
        if (raw.length > 4000) return json(413, { error: "TOO_LARGE" });
        const sigErr = verifySsoSignature(secret, request.headers.get("x-guilove-timestamp"), raw, request.headers.get("x-guilove-signature"));
        if (sigErr) return json(401, { error: sigErr });

        let body: z.infer<typeof Body>;
        try { body = Body.parse(JSON.parse(raw)); } catch { return json(400, { error: "INVALID_BODY" }); }

        const code = newOpaqueCode();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("gift_sso_codes").insert({
          code_hash: sha256(code),
          request_nonce: body.nonce,
          issuer: body.iss,
          audience: body.aud,
          external_user_id: body.sub,
          email: body.email.toLowerCase(),
          full_name: body.name ?? null,
          expires_at: new Date(Date.now() + SSO_CODE_TTL_SECONDS * 1000).toISOString(),
        });
        if (error) {
          if (error.code === "23505") return json(409, { error: "NONCE_REUSED" });
          console.error("sso issue", error);
          return json(500, { error: "ISSUE_FAILED" });
        }
        const origin = new URL(request.url).origin;
        return json(200, { code, expires_in: SSO_CODE_TTL_SECONDS, redirect_url: `${origin}/sso?code=${encodeURIComponent(code)}` });
      },
    },
  },
});
