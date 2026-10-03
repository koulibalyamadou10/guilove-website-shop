import { Input } from "@/components/ui/input";

export function PinInput({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <Input id={id} aria-label={label} inputMode="numeric" autoComplete="off" type="password" maxLength={5} pattern="\d{5}"
      value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))}
      className="text-center font-mono text-2xl tracking-[0.6em]" placeholder="•••••" />
  );
}
