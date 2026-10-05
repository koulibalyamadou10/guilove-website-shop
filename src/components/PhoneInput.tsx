import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";

/** `re` = national significant number (without trunk 0), per country numbering plan. `trunk` = a leading 0 typed by habit is dropped. */
export const COUNTRIES = [
  { iso: "GN", name: "Guinée", dial: "224", flag: "🇬🇳", re: /^6\d{8}$|^3\d{8}$/, trunk: false },
  { iso: "SN", name: "Sénégal", dial: "221", flag: "🇸🇳", re: /^[37]\d{8}$/, trunk: false },
  { iso: "CI", name: "Côte d’Ivoire", dial: "225", flag: "🇨🇮", re: /^(01|05|07|21|25|27)\d{8}$/, trunk: false },
  { iso: "ML", name: "Mali", dial: "223", flag: "🇲🇱", re: /^[2-9]\d{7}$/, trunk: false },
  { iso: "SL", name: "Sierra Leone", dial: "232", flag: "🇸🇱", re: /^[2-9]\d{7}$/, trunk: true },
  { iso: "LR", name: "Liberia", dial: "231", flag: "🇱🇷", re: /^(2\d{7}|[3-8]\d{8})$/, trunk: true },
  { iso: "GW", name: "Guinée-Bissau", dial: "245", flag: "🇬🇼", re: /^[49]\d{8}$/, trunk: false },
  { iso: "BF", name: "Burkina Faso", dial: "226", flag: "🇧🇫", re: /^[025-7]\d{7}$/, trunk: false },
  { iso: "NE", name: "Niger", dial: "227", flag: "🇳🇪", re: /^[2-9]\d{7}$/, trunk: false },
  { iso: "GM", name: "Gambie", dial: "220", flag: "🇬🇲", re: /^[2-9]\d{6}$/, trunk: false },
  { iso: "MR", name: "Mauritanie", dial: "222", flag: "🇲🇷", re: /^[234]\d{7}$/, trunk: false },
  { iso: "CM", name: "Cameroun", dial: "237", flag: "🇨🇲", re: /^[26]\d{8}$/, trunk: false },
  { iso: "MA", name: "Maroc", dial: "212", flag: "🇲🇦", re: /^[5-7]\d{8}$/, trunk: true },
  { iso: "FR", name: "France", dial: "33", flag: "🇫🇷", re: /^[1-79]\d{8}$/, trunk: true },
  { iso: "BE", name: "Belgique", dial: "32", flag: "🇧🇪", re: /^(4\d{8}|[1-9]\d{7})$/, trunk: true },
  { iso: "CH", name: "Suisse", dial: "41", flag: "🇨🇭", re: /^[2-9]\d{8}$/, trunk: true },
  { iso: "DE", name: "Allemagne", dial: "49", flag: "🇩🇪", re: /^[1-9]\d{9,10}$/, trunk: true },
  { iso: "ES", name: "Espagne", dial: "34", flag: "🇪🇸", re: /^[6-9]\d{8}$/, trunk: false },
  { iso: "IT", name: "Italie", dial: "39", flag: "🇮🇹", re: /^(3\d{8,9}|0\d{6,10})$/, trunk: false },
  { iso: "GB", name: "Royaume-Uni", dial: "44", flag: "🇬🇧", re: /^[1-9]\d{9}$/, trunk: true },
  { iso: "US", name: "États-Unis / Canada", dial: "1", flag: "🇺🇸", re: /^[2-9]\d{2}[2-9]\d{6}$/, trunk: false },
  { iso: "CN", name: "Chine", dial: "86", flag: "🇨🇳", re: /^1[3-9]\d{9}$/, trunk: true },
  { iso: "AE", name: "Émirats arabes unis", dial: "971", flag: "🇦🇪", re: /^5\d{8}$/, trunk: true },
] as const;

type Country = (typeof COUNTRIES)[number];
const BY_DIAL = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
/** Djomy (GuiLove.shop merchant, countryCode GN) only processes Guinean Mobile Money: +224 6XXXXXXXX. */
const DJOMY_RE = /^6\d{8}$/;

/** Split a stored value ("+224627…" or legacy local "627 …") into country + national digits. */
export function parsePhone(value: string): { c: Country; local: string } {
  const v = (value || "").trim();
  if (v.startsWith("+")) {
    const d = v.replace(/\D/g, "");
    const c = BY_DIAL.find((x) => d.startsWith(x.dial));
    if (c) return { c, local: d.slice(c.dial.length) };
  }
  return { c: COUNTRIES[0], local: v.replace(/\D/g, "") };
}

/** Valid E.164 number matching the selected country's numbering plan. */
export function isValidPhone(value: string) {
  const v = (value || "").trim();
  if (!/^\+[1-9]\d{6,14}$/.test(v)) return false;
  const { c, local } = parsePhone(v);
  return c.re.test(local);
}

/** Payable by Djomy: Guinean mobile number only. */
export function isDjomyPayable(value: string) {
  const { c, local } = parsePhone(value);
  return isValidPhone(value) && c.iso === "GN" && DJOMY_RE.test(local);
}

export function PhoneInput({ id, value, onChange, invalid, placeholder, paymentOnly }: {
  id: string; value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string; paymentOnly?: boolean;
}) {
  const parsed = parsePhone(value);
  const [picked, setPicked] = useState<Country | null>(null);
  const c = (value || "").trim().startsWith("+") ? parsed.c : (picked ?? parsed.c);
  const local = parsed.local;
  const ok = paymentOnly ? isDjomyPayable(value) : isValidPhone(value);
  const emit = (country: Country, digits: string) => { setPicked(country); onChange(digits ? `+${country.dial}${digits}` : ""); };
  const list = paymentOnly ? COUNTRIES.filter((x) => x.iso === "GN") : COUNTRIES;
  return (
    <div className="space-y-1">
      <div className="relative flex gap-2">
        <div className={`relative flex shrink-0 items-center gap-1 rounded-md border bg-background px-2.5 text-sm ${ok ? "border-success" : "border-input"}`}>
          <span aria-hidden>{c.flag}</span><span className="font-medium">+{c.dial}</span>
          {!paymentOnly && <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
          {!paymentOnly && (
            <select aria-label="Indicatif pays" className="absolute inset-0 cursor-pointer opacity-0" value={c.iso}
              onChange={(e) => emit(COUNTRIES.find((x) => x.iso === e.target.value) ?? COUNTRIES[0], local)}>
              {list.map((x) => <option key={x.iso} value={x.iso}>{x.flag} {x.name} (+{x.dial})</option>)}
            </select>
          )}
        </div>
        <div className="relative flex-1">
          <Input id={id} type="tel" inputMode="tel" autoComplete="tel-national" placeholder={placeholder ?? (c.iso === "GN" ? "627 12 34 56" : "Numéro")}
            className={ok ? "border-success pr-10 focus-visible:ring-success/40" : ""} aria-invalid={invalid}
            value={local} onChange={(e) => {
              const raw = e.target.value.trim();
              let d = raw.replace(/\D/g, "");
              if (raw.startsWith("+") || raw.startsWith("00")) {
                if (raw.startsWith("00")) d = d.slice(2);
                const other = BY_DIAL.find((x) => d.startsWith(x.dial));
                if (other && (!paymentOnly || other.iso === "GN")) { emit(other, d.slice(other.dial.length).slice(0, 14)); return; }
              }
              if (c.trunk && d.startsWith("0")) d = d.replace(/^0+/, "");
              emit(c, d.slice(0, 14));
            }} />
          {ok && <span className="scale-in-soft pointer-events-none absolute right-3 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full bg-success text-success-foreground" aria-label="Validé"><Check className="h-3 w-3" /></span>}
        </div>
      </div>
      {c.trunk && !paymentOnly && <p className="text-[11px] text-muted-foreground">Le 0 initial est retiré automatiquement après +{c.dial}.</p>}
    </div>
  );
}
