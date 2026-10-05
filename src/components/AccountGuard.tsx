import { useEffect } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getPinStatus } from "@/lib/account.functions";

export const INACTIVITY_MS = 48 * 3600_000;
const KEY = "glg-last-activity";

/**
 * 1) Signs out after 48 h without any use (each use resets the counter).
 * 2) Sends a signed-in user without a personal code to /creer-code.
 */
export function AccountGuard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const loc = useLocation();
  const pinStatus = useServerFn(getPinStatus);

  useEffect(() => {
    let last = 0;
    let prevAtLoad = Number(localStorage.getItem(KEY) || 0);
    const touch = () => {
      const now = Date.now();
      if (now - last < 30_000) return;
      last = now;
      localStorage.setItem(KEY, String(now));
    };
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const prev = prevAtLoad || Number(localStorage.getItem(KEY) || 0);
      prevAtLoad = 0;
      if (prev && Date.now() - prev > INACTIVITY_MS) {
        localStorage.removeItem(KEY);
        await qc.cancelQueries(); qc.clear();
        await supabase.auth.signOut();
        navigate({ to: "/auth", search: { expired: "1" }, replace: true });
        return;
      }
      touch();
    };
    check();
    const evs = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    const { data: sub } = supabase.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN") { last = 0; touch(); } });
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", onVis);
      sub.subscription.unsubscribe();
    };
  }, [navigate, qc]);

  useEffect(() => {
    if (["/creer-code", "/auth", "/sso", "/invitation"].includes(loc.pathname)) return;
    let cancel = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session || cancel) return;
      try {
        const r = await pinStatus();
        if (!cancel && !r.hasPin) navigate({ to: "/creer-code", replace: true });
      } catch { /* ignore network errors */ }
    });
    return () => { cancel = true; };
  }, [loc.pathname, pinStatus, navigate]);

  return null;
}
