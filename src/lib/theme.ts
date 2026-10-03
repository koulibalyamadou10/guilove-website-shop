import { supabase } from "@/integrations/supabase/client";

export type Theme = "light" | "dark";
const KEY = "guilove-theme";

/** Inline script run before paint to avoid a flash of the wrong theme. */
export const themeBootScript = `try{if(localStorage.getItem("${KEY}")==="light")document.documentElement.classList.add("light")}catch(e){}`;

export function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.classList.contains("light") ? "light" : "dark";
}

export function applyTheme(t: Theme, animate = true) {
  const el = document.documentElement;
  if (animate) {
    el.classList.add("theme-transition");
    window.setTimeout(() => el.classList.remove("theme-transition"), 350);
  }
  el.classList.toggle("light", t === "light");
  try { localStorage.setItem(KEY, t); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent("guilove-theme", { detail: t }));
}

/** Saves on the device immediately, and on the account when signed in. */
export async function setTheme(t: Theme) {
  applyTheme(t);
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.auth.updateUser({ data: { theme: t } }).catch(() => undefined);
}

/** Adopt the account preference after sign-in (other device). */
export function syncThemeFromAccount(meta: Record<string, unknown> | undefined) {
  const t = meta?.["theme"];
  if ((t === "light" || t === "dark") && t !== currentTheme()) applyTheme(t, false);
}
