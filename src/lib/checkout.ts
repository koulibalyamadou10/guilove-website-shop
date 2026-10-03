import { useEffect, useState } from "react";

export type IdentityMode = "revealed" | "anonymous" | "revealed_after";
export type DeliveryMode = "simple" | "romantic";
export type Slot = "morning" | "afternoon" | "evening";
export type SlotConfig = { key: Slot; label: string; start: string; end: string; enabled: boolean };

export type CheckoutState = {
  recipientName: string;
  recipientPhone: string;
  message: string;
  identityMode: IdentityMode | "";
  deliveryMode: DeliveryMode | "";
  deliveryDate: string; // YYYY-MM-DD (Africa/Conakry)
  deliverySlot: Slot | "";
  cardEnabled: boolean;
  cardTemplate: string;
  cardText: string;
  senderWhatsapp: string;
  payerPhone: string;
};

export const EMPTY_CHECKOUT: CheckoutState = {
  recipientName: "", recipientPhone: "", message: "", identityMode: "", deliveryMode: "",
  deliveryDate: "", deliverySlot: "", cardEnabled: false, cardTemplate: "rose", cardText: "",
  senderWhatsapp: "", payerPhone: "",
};

export const DELIVERY_FEES: Record<DeliveryMode, number> = { simple: 30000, romantic: 180000 };
export const IDENTITY_LABELS: Record<IdentityMode, string> = {
  revealed: "Identité révélée",
  anonymous: "Totalement anonyme",
  revealed_after: "Identité révélée après la remise",
};
export const CARD_TEMPLATES = [
  { key: "rose", label: "Rose éternelle", emoji: "🌹" },
  { key: "coeur", label: "Cœur doré", emoji: "💛" },
  { key: "etoiles", label: "Nuit étoilée", emoji: "✨" },
] as const;

export const PHONE_RE = /^\+?[0-9 ]{8,16}$/;
export const MIN_LEAD_HOURS = 48;

/** Africa/Conakry is UTC+0 all year (no DST), so slot start = date + start time in UTC. */
export function slotStart(date: string, start: string) {
  return new Date(`${date}T${start}:00Z`);
}
export function isSlotAllowed(date: string, start: string, now = new Date()) {
  return slotStart(date, start).getTime() >= now.getTime() + MIN_LEAD_HOURS * 3600_000;
}
export function minDeliveryDate(slots: SlotConfig[], now = new Date()) {
  for (let d = 0; d < 5; d++) {
    const day = new Date(now.getTime() + d * 86400_000).toISOString().slice(0, 10);
    if (slots.some((s) => s.enabled && isSlotAllowed(day, s.start, now))) return day;
  }
  return new Date(now.getTime() + 3 * 86400_000).toISOString().slice(0, 10);
}

const KEY = "guilove-gifts-checkout";
export function useCheckoutState() {
  const [state, setState] = useState<CheckoutState>(EMPTY_CHECKOUT);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setState({ ...EMPTY_CHECKOUT, ...JSON.parse(raw) }); } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify(state)); }, [state, loaded]);
  const update = (p: Partial<CheckoutState>) => setState((s) => ({ ...s, ...p }));
  return { state, update, loaded, reset: () => { localStorage.removeItem(KEY); setState(EMPTY_CHECKOUT); } };
}
export function clearCheckoutStorage() { localStorage.removeItem(KEY); }
