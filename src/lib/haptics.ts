/** Very light haptic feedback where supported (Android browsers). Silently ignored elsewhere. */
export function haptic(kind: "tap" | "success" | "error" = "tap") {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(kind === "tap" ? 8 : kind === "success" ? [10, 40, 14] : [18, 50, 18]);
  } catch { /* ignore */ }
}
