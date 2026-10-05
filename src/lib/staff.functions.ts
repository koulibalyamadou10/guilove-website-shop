import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PERMS = ["orders", "private_info", "deliveries", "refunds", "messages", "stock", "products", "categories", "reports", "settings", "audit"] as const;
export const INVITE_PATH = "/invitation";

function inviteFailure(error: { status?: number | undefined; message: string }) {
  const reason = error.status === 429
    ? "trop d’envois récents, réessayez dans quelques minutes."
    : /invalid|format/i.test(error.message) ? "adresse e-mail invalide."
    : "le service d’envoi a refusé la demande (" + error.message + ").";
  return "Échec de l’envoi de l’invitation : " + reason;
}

/**
 * Admin 1 only. Existing account → permissions granted directly (no e-mail).
 * New address → official invitation e-mail, then permissions saved in advance.
 * Never grants the `admin` role.
 */
export const inviteStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().trim().toLowerCase().email().max(255), perms: z.array(z.string()).min(1).max(20), origin: z.string().url().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) return { ok: false as const, error: "Réservé à l’administrateur principal." };
    const perms = data.perms.filter((p) => (PERMS as readonly string[]).includes(p));
    if (perms.length === 0) return { ok: false as const, error: "Choisissez au moins une permission." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existingId } = await supabaseAdmin.rpc("gift_user_id_by_email", { _email: data.email });
    let outcome: "existing" | "invited" | "reinvited" = "existing";

    if (!existingId) {
      const allowed = ["https://guilove.shop", "https://www.guilove.shop", "https://guiloveshop.lovable.app"];
      const base = data.origin && (allowed.includes(data.origin) || /^https:\/\/[a-z0-9-]+--cacf777e-cacd-465e-afe6-981e0e005245\.lovable\.app$/.test(data.origin) || data.origin === "http://localhost:8080") ? data.origin : "https://guilove.shop";
      const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, { redirectTo: `${base}${INVITE_PATH}` });
      if (error) {
        console.error("[inviteStaff] invite failed", error.status, error.code, error.message);
        return { ok: false as const, error: inviteFailure(error) };
      }
      outcome = "invited";
    } else {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(existingId as string);
      if (u.user && !u.user.email_confirmed_at && u.user.invited_at) {
        // Invitation still pending: resend a fresh link (old one is invalidated).
        const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, { redirectTo: `https://guilove.shop${INVITE_PATH}` });
        if (error) {
          console.error("[inviteStaff] reinvite failed", error.status, error.message);
          return { ok: false as const, error: inviteFailure(error) };
        }
        outcome = "reinvited";
      }
    }

    const { error: e2 } = await context.supabase.rpc("gift_admin_set_staff", { _email: data.email, _perms: perms });
    if (e2) {
      const m = e2.message.includes("SUPER_ADMIN_LOCKED") ? "Le compte administrateur principal ne peut pas être modifié." : "Permissions non enregistrées : " + e2.message;
      return { ok: false as const, error: m };
    }
    return { ok: true as const, outcome };
  });
