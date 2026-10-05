import { Check, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";

export const COUNTRIES = [
  { iso: "GN", name: "Guinée", dial: "224", flag: "🇬🇳", len: [9, 9] },
  { iso: "SN", name: "Sénégal", dial: "221", flag: "🇸🇳", len: [9, 9] },
  { iso: "CI", name: "Côte d’Ivoire", dial: "225", flag: "🇨🇮", len: [10, 10] },
  { iso: "ML", name: "Mali", dial: "223", flag: "🇲🇱", len: [8, 8] },
  { iso: "SL", name: "Sierra Leone", dial: "232", flag: "🇸🇱", len: [8, 8] },
  { iso: "LR", name: "Liberia", dial: "231", flag: "🇱🇷", len: [7, 9] },
  { iso: "GW", name: "Guinée-Bissau", dial: "245", flag: "🇬🇼", len: [7, 9] },
  { iso: "BF", name: "Burkina Faso", dial: "226", flag: "🇧🇫", len: [8, 8] },
  { iso: "NE", name: "Niger", dial: "227", flag: "🇳🇪", len: [8, 8] },
  { iso: "GM", name: "Gambie", dial: "220", flag: "🇬🇲", len: [7, 7] },
  { iso: "MR", name: "Mauritanie", dial: "222", flag: "🇲🇷", len: [8, 8] },
  { iso: "CM", name: "Cameroun", dial: "237", flag: "🇨🇲", len: [9, 9] },
  { iso: "MA", name: "Maroc", dial: "212", flag: "🇲🇦", len: [9, 9] },
  { iso: "FR", name: "France", dial: "33", flag: "🇫🇷", len: [9, 9] },
  { iso: "BE", name: "Belgique", dial: "32", flag: "🇧🇪", len: [8, 9] },
  { iso: "CH", name: "Suisse", dial: "41", flag: "🇨🇭", len: [9, 9] },
  { iso: "DE", name: "Allemagne", dial: "49", flag: "🇩🇪", len: [10, 11] },
  { iso: "ES", name: "Espagne", dial: "34", flag: "🇪🇸", len: [9, 9] },
  { iso: "IT", name: "Italie", dial: "39", flag: "🇮🇹", len: [9, 10] },
  { iso: "GB", name: "Royaume-Uni", dial: "44", flag: "🇬🇧", len: [10, 10] },
  { iso: "US", name: "États-Unis / Canada", dial: "1", flag: "🇺🇸", len: [10, 10] },
  { iso: "CN", name: "Chine", dial: "86", flag: "🇨🇳", len: [11, 11] },
  { iso: "AE", name: "Émirats arabes unis", dial: "971", flag: "🇦🇪", len: [9, 9] },
] as const;

type Country = (typeof COUNTRIES)[number];
const BY_DIAL = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);

/** Split a stored value ("+224627…" or legacy local "627 …") into country + local digits. */
export function parsePhone(value: string): { c: Country; local: string } {
  const v = (value || "").trim();
  if (v.startsWith("+")) {
    const d = v.replace(/\D/g, "");
    const c = BY_DIAL.find((x) => d.startsWith(x.dial));
    if (c) return { c, local: d.slice(c.dial.length) };
  }
  return { c: COUNTRIES[0], local: v.replace(/\D/g, "") };
}

export function isValidPhone(value: string) {
  const { c, local } = parsePhone(value);
  return (value || "").trim().startsWith("+") && local.length >= c.len[0] && local.length <= c.len[1];
}

export function PhoneInput({ id, value, onChange, invalid, placeholder }: {
  id: string; value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string;
}) {
  const { c, local } = parsePhone(value);
  const ok = isValidPhone(value);
  const emit = (country: Country, digits: string) => onChange(digits ? `+${country.dial}${digits}` : "");
  return (
    <div className="relative flex gap-2">
      <div className={`relative flex shrink-0 items-center gap-1 rounded-md border bg-background px-2.5 text-sm ${ok ? "border-success" : "border-input"}`}>
        <span aria-hidden>{c.flag}</span><span className="font-medium">+{c.dial}</span><ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        <select aria-label="Indicatif pays" className="absolute inset-0 cursor-pointer opacity-0" value={c.iso}
          onChange={(e) => emit(COUNTRIES.find((x) => x.iso === e.target.value) ?? COUNTRIES[0], local)}>
          {COUNTRIES.map((x) => <option key={x.iso} value={x.iso}>{x.flag} {x.name} (+{x.dial})</option>)}
        </select>
      </div>
      <div className="relative flex-1">
        <Input id={id} type="tel" inputMode="tel" autoComplete="tel-national" placeholder={placeholder ?? (c.iso === "GN" ? "627 12 34 56" : "Numéro")}
          className={ok ? "border-success pr-10 focus-visible:ring-success/40" : ""} aria-invalid={invalid}
          value={local} onChange={(e) => {
            let d = e.target.value.replace(/\D/g, "");
            if (d.startsWith("00" + c.dial)) d = d.slice(2 + c.dial.length);
            else if (e.target.value.trim().startsWith("+") && d.startsWith(c.dial)) d = d.slice(c.dial.length);
            emit(c, d.slice(0, 15));
          }} />
        {ok && <span className="scale-in-soft pointer-events-none absolute right-3 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full bg-success text-success-foreground" aria-label="Validé"><Check className="h-3 w-3" /></span>}
      </div>
    </div>
  );
}
