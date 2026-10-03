import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Exchanges a one-time GuiLove code for a GuiLove.shop session.
 * Atomic consumption (used_at IS NULL + not expired) prevents replay.
 * The same person is matched by GuiLove id link first, then by verified email,
 * so coming back from GuiLove or signing in with Google/email never duplicates the account.
 */
export const exchangeSsoCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().min(20).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const { sha256 } = await import("./sso.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { data: rows, error } = await supabaseAdmin
      .from("gift_sso_codes")
      .update({ used_at: now })
      .eq("code_hash", sha256(data.code))
      .is("used_at", null)
      .gt("expires_at", now)
      .select("issuer, external_user_id, email, full_name");
    if (error) { console.error(error); return { ok: false as const, error: "Connexion impossible." }; }
    const c = rows?.[0];
    if (!c) return { ok: false as const, error: "Ce lien de connexion a expiré ou a déjà été utilisé." };

    // 1) existing link
    const { data: link } = await supabaseAdmin
      .from("gift_identity_links").select("user_id").eq("provider", c.issuer).eq("external_user_id", c.external_user_id).maybeSingle();
    let email = c.email;
    if (link) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(link.user_id);
      if (u.user?.email) email = u.user.email;
    } else {
      // 2) create if absent (ignored when the email already has a shop account)
      await supabaseAdmin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: c.full_name ?? undefined } });
    }
    const { data: gl, error: glErr } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
    if (glErr || !gl.user) { console.error(glErr); return { ok: false as const, error: "Connexion impossible." }; }
    await supabaseAdmin.from("gift_identity_links").upsert(
      { user_id: gl.user.id, provider: c.issuer, external_user_id: c.external_user_id, last_login_at: now },
      { onConflict: "provider,external_user_id" },
    );
    return { ok: true as const, tokenHash: gl.properties.hashed_token };
  });
