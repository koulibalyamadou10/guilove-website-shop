import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GENERIC = "E-mail ou code incorrect.";

export const getPinStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("gift_user_pins").select("user_id").eq("user_id", context.userId).maybeSingle();
    return { hasPin: !!data };
  });

/** First creation: no extra check. Change: current password required (security re-authentication). */
export const savePin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ pin: z.string().regex(/^\d{5}$/), currentPassword: z.string().max(200).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashPin } = await import("./account.server");
    const { data: existing } = await supabaseAdmin.from("gift_user_pins").select("user_id").eq("user_id", context.userId).maybeSingle();
    if (existing) {
      if (!data.currentPassword) return { ok: false as const, error: "Mot de passe actuel requis." };
      const email = context.claims.email as string | undefined;
      const anon = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error } = await anon.auth.signInWithPassword({ email: email ?? "", password: data.currentPassword });
      if (error) return { ok: false as const, error: "Mot de passe actuel incorrect." };
      await anon.auth.signOut();
    }
    const { error } = await supabaseAdmin.from("gift_user_pins").upsert(
      { user_id: context.userId, pin_hash: hashPin(data.pin), failed_count: 0, locked_until: null, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) { console.error("savePin", error.code); return { ok: false as const, error: "Enregistrement impossible." }; }
    return { ok: true as const };
  });

/** E-mail + 5-digit code. Server-only verification, per-account lock and per-IP throttle, same message for every failure. */
export const loginWithPin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(200), pin: z.string().regex(/^\d{5}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { verifyPin, MAX_FAILS, IP_MAX_FAILS_PER_HOUR, lockMinutes } = await import("./account.server");
    const req = getRequest();
    const ip = req?.headers.get("cf-connecting-ip") ?? req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const email = data.email.toLowerCase();
    const log = (user_id: string | null, success: boolean, reason: string) =>
      supabaseAdmin.from("gift_pin_attempts").insert({ email, user_id, ip, success, reason });

    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count: ipFails } = await supabaseAdmin.from("gift_pin_attempts").select("id", { count: "exact", head: true })
      .eq("ip", ip).eq("success", false).gte("created_at", since);
    if ((ipFails ?? 0) >= IP_MAX_FAILS_PER_HOUR) {
      await log(null, false, "ip_throttled");
      return { ok: false as const, error: "Trop de tentatives. Réessayez plus tard ou utilisez votre mot de passe." };
    }

    const { data: uid } = await supabaseAdmin.rpc("gift_user_id_by_email", { _email: email });
    const { data: pin } = uid ? await supabaseAdmin.from("gift_user_pins").select("*").eq("user_id", uid).maybeSingle() : { data: null };
    if (!uid || !pin) { await log(uid ?? null, false, "unknown"); return { ok: false as const, error: GENERIC }; }

    if (pin.locked_until && new Date(pin.locked_until) > new Date()) {
      await log(uid, false, "locked");
      return { ok: false as const, error: "Compte temporairement bloqué après plusieurs codes incorrects. Réessayez plus tard ou utilisez votre mot de passe." };
    }
    if (!verifyPin(data.pin, pin.pin_hash)) {
      const fails = pin.failed_count + 1;
      const locked = fails % MAX_FAILS === 0 ? new Date(Date.now() + lockMinutes(fails) * 60_000).toISOString() : null;
      await supabaseAdmin.from("gift_user_pins").update({ failed_count: fails, locked_until: locked }).eq("user_id", uid);
      await log(uid, false, locked ? "wrong_locked" : "wrong");
      if (locked) return { ok: false as const, error: "Trop de codes incorrects : compte bloqué temporairement. Utilisez votre mot de passe ou réessayez plus tard." };
      return { ok: false as const, error: `${GENERIC} Il vous reste ${MAX_FAILS - (fails % MAX_FAILS)} essai(s).` };
    }
    await supabaseAdmin.from("gift_user_pins").update({ failed_count: 0, locked_until: null }).eq("user_id", uid);
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(uid);
    const { data: gl, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: u.user?.email ?? email });
    if (error || !gl) { console.error("pin link", error?.code); return { ok: false as const, error: "Connexion impossible." }; }
    await log(uid, true, "ok");
    return { ok: true as const, tokenHash: gl.properties.hashed_token };
  });
