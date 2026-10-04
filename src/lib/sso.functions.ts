import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Fail = { ok: false; error: string };
const FAIL: Fail = { ok: false, error: "La connexion automatique n’a pas pu être terminée." };

/**
 * GuiLove → GuiLove.shop sign-in. The browser only sends the opaque code;
 * the signed exchange with GuiLove happens here. Link order: guilove_user_id,
 * then verified e-mail on both sides, else a new account from verified data,
 * else a short "verify an e-mail" step. Never grants any role.
 */
export const exchangeSsoCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().min(8).max(512).regex(/^[A-Za-z0-9._~-]+$/) }).parse(d))
  .handler(async ({ data }) => {
    const { exchangeWithGuiLove, newOpaqueCode, sha256, PENDING_TTL_SECONDS } = await import("./sso.server");
    const r = await exchangeWithGuiLove(data.code, process.env["GUILOVE_SHOP_SSO_SECRET"] ?? "");
    if (!r.ok) { console.warn("sso exchange failed", r.reason, r.status ?? ""); return FAIL; }
    const id = r.identity;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();

    const signInAs = async (userId: string) => {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
      const email = u.user?.email;
      if (!email) return FAIL;
      const { data: gl, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
      if (error || !gl.properties) { console.error("sso link", error?.message); return FAIL; }
      return { ok: true as const, tokenHash: gl.properties.hashed_token };
    };

    // 1) existing link
    const { data: link } = await supabaseAdmin.from("gift_guilove_identities")
      .select("shop_user_id").eq("guilove_user_id", id.guilove_user_id).maybeSingle();
    if (link) {
      await supabaseAdmin.from("gift_guilove_identities").update({ last_sso_at: now }).eq("guilove_user_id", id.guilove_user_id);
      return signInAs(link.shop_user_id);
    }

    // 2) verified e-mail on GuiLove side
    const email = id.email_verified && id.email ? id.email.trim().toLowerCase() : null;
    if (email) {
      const { data: existingId } = await supabaseAdmin.rpc("gift_user_id_by_email", { _email: email });
      let shopUserId: string | null = null;
      if (existingId) {
        const { data: u } = await supabaseAdmin.auth.admin.getUserById(existingId as string);
        if (u.user?.email_confirmed_at) shopUserId = u.user.id; // only link verified ↔ verified
      } else {
        const full = [id.first_name, id.last_name].filter(Boolean).join(" ") || undefined;
        const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
          email, email_confirm: true,
          user_metadata: { first_name: id.first_name ?? undefined, last_name: id.last_name ?? undefined, full_name: full },
        });
        if (error || !created.user) { console.error("sso create", error?.message); return FAIL; }
        shopUserId = created.user.id;
      }
      if (shopUserId) {
        const { data: other } = await supabaseAdmin.from("gift_guilove_identities").select("guilove_user_id").eq("shop_user_id", shopUserId).maybeSingle();
        if (other) return FAIL; // shop account already tied to another GuiLove account
        const { error } = await supabaseAdmin.from("gift_guilove_identities").insert({ shop_user_id: shopUserId, guilove_user_id: id.guilove_user_id });
        if (error) { console.error("sso link insert", error.code); return FAIL; }
        return signInAs(shopUserId);
      }
    }

    // 3) no safe match → ask the user to verify an e-mail on the shop
    const pending = newOpaqueCode();
    await supabaseAdmin.from("gift_sso_pending").insert({
      token_hash: sha256(pending), guilove_user_id: id.guilove_user_id,
      first_name: id.first_name ?? null, last_name: id.last_name ?? null,
      expires_at: new Date(Date.now() + PENDING_TTL_SECONDS * 1000).toISOString(),
    });
    return { ok: false as const, needEmail: true as const, pending, firstName: id.first_name ?? "", lastName: id.last_name ?? "" };
  });

/** After the user verified an e-mail on the shop (signed in), attach the pending GuiLove identity. */
export const completeSsoLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ pending: z.string().min(20).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { sha256 } = await import("./sso.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (!u.user?.email_confirmed_at) return { ok: false as const, error: "Adresse e-mail non vérifiée." };
    const now = new Date().toISOString();
    const { data: rows } = await supabaseAdmin.from("gift_sso_pending").update({ used_at: now })
      .eq("token_hash", sha256(data.pending)).is("used_at", null).gt("expires_at", now)
      .select("guilove_user_id, first_name, last_name");
    const p = rows?.[0];
    if (!p) return { ok: false as const, error: "Ce lien a expiré. Recommencez depuis GuiLove." };
    const { data: byG } = await supabaseAdmin.from("gift_guilove_identities").select("shop_user_id").eq("guilove_user_id", p.guilove_user_id).maybeSingle();
    const { data: byS } = await supabaseAdmin.from("gift_guilove_identities").select("guilove_user_id").eq("shop_user_id", context.userId).maybeSingle();
    if (byG || byS) {
      if (byG?.shop_user_id === context.userId) return { ok: true as const };
      return { ok: false as const, error: "Ce compte est déjà relié à un autre compte GuiLove." };
    }
    const { error } = await supabaseAdmin.from("gift_guilove_identities").insert({ shop_user_id: context.userId, guilove_user_id: p.guilove_user_id });
    if (error) return { ok: false as const, error: "Liaison impossible." };
    if (p.first_name || p.last_name) {
      await supabaseAdmin.from("profiles").update({ first_name: p.first_name, last_name: p.last_name }).eq("id", context.userId).is("first_name", null);
    }
    return { ok: true as const };
  });
