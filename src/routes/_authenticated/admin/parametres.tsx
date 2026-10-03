import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { rpc } from "@/lib/admin";
import { STATUS_LABELS } from "@/lib/orders";
import type { SlotConfig } from "@/lib/checkout";

export const Route = createFileRoute("/_authenticated/admin/parametres")({ component: Page });

type S = Record<string, unknown>;
const AUTO = ["received", "contacting", "awaiting_response", "accepted", "refused", "refund_pending", "refunded", "preparing", "out_for_delivery", "unreachable", "postponed", "delivered", "video_done", "video_sent"];

function Page() {
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: async () => Object.fromEntries(((await supabase.from("gift_settings").select("key, value")).data ?? []).map((r) => [r.key, r.value])) as S });
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { if (q.data) setS(q.data); }, [q.data]);
  if (!s) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  const fees = s["delivery_fees"] as { simple: number; romantic: number };
  const wa = s["whatsapp"] as { display: string; wa: string };
  const slots = s["delivery_slots"] as SlotConfig[];
  const texts = (s["status_texts"] ?? {}) as Record<string, string>;
  const save = async (key: string, value: unknown) => { try { await rpc("gift_admin_set_setting", { _key: key, _value: value }); toast.success("Paramètre enregistré"); q.refetch(); } catch { /* toast */ } };
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });
  const card = "rounded-2xl border border-border bg-card p-4 space-y-2";
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-3xl">Paramètres</h1>
      <section className={card}>
        <h2 className="text-lg">Frais de livraison (GNF)</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">Simple<Input type="number" value={fees.simple} onChange={(e) => set("delivery_fees", { ...fees, simple: Number(e.target.value) })} /></label>
          <label className="text-sm">Romantique<Input type="number" value={fees.romantic} onChange={(e) => set("delivery_fees", { ...fees, romantic: Number(e.target.value) })} /></label>
        </div>
        <p className="text-xs text-muted-foreground">S’applique aux nouvelles commandes uniquement.</p>
        <Button size="sm" onClick={() => save("delivery_fees", fees)}>Enregistrer</Button>
      </section>
      <section className={card}>
        <h2 className="text-lg">Délais</h2>
        {([["checkout_reservation_minutes", "Réservation du stock pendant le paiement (minutes)"], ["min_lead_hours", "Délai minimum avant livraison (heures)"], ["refund_hours", "Délai de remboursement (heures)"]] as const).map(([k, l]) => (
          <div key={k} className="flex items-end gap-2">
            <label className="flex-1 text-sm">{l}<Input type="number" min={1} value={Number(s[k])} onChange={(e) => set(k, Number(e.target.value))} /></label>
            <Button size="sm" onClick={() => save(k, Number(s[k]))}>Enregistrer</Button>
          </div>
        ))}
      </section>
      <section className={card}>
        <h2 className="text-lg">Créneaux de livraison</h2>
        {slots.map((sl, i) => (
          <div key={sl.key} className="grid grid-cols-[1fr_90px_90px_auto] items-center gap-2 text-sm">
            <Input value={sl.label} onChange={(e) => set("delivery_slots", slots.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <Input type="time" value={sl.start} onChange={(e) => set("delivery_slots", slots.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
            <Input type="time" value={sl.end} onChange={(e) => set("delivery_slots", slots.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
            <label className="flex items-center gap-1"><input type="checkbox" checked={sl.enabled} onChange={(e) => set("delivery_slots", slots.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} /> Actif</label>
          </div>
        ))}
        <Button size="sm" onClick={() => save("delivery_slots", slots)}>Enregistrer</Button>
      </section>
      <section className={card}>
        <h2 className="text-lg">Zones desservies</h2>
        <Textarea value={(s["zones"] as string[]).join("\n")} onChange={(e) => set("zones", e.target.value.split("\n"))} rows={5} />
        <p className="text-xs text-muted-foreground">Une zone par ligne.</p>
        <Button size="sm" onClick={() => save("zones", (s["zones"] as string[]).map((z) => z.trim()).filter(Boolean))}>Enregistrer</Button>
      </section>
      <section className={card}>
        <h2 className="text-lg">WhatsApp officiel</h2>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">Affiché<Input value={wa.display} onChange={(e) => set("whatsapp", { ...wa, display: e.target.value })} /></label>
          <label className="text-sm">Lien (chiffres seulement)<Input value={wa.wa} onChange={(e) => set("whatsapp", { ...wa, wa: e.target.value.replace(/\D/g, "") })} /></label>
        </div>
        <Button size="sm" onClick={() => save("whatsapp", wa)}>Enregistrer</Button>
      </section>
      <section className={card}>
        <h2 className="text-lg">Textes automatiques</h2>
        <p className="text-xs text-muted-foreground">Laissez vide pour garder le texte par défaut. Ne jamais y mettre le nom de l’expéditeur (anonymat).</p>
        {AUTO.map((k) => (
          <label key={k} className="block text-sm">{STATUS_LABELS[k]}
            <Input value={texts[k] ?? ""} onChange={(e) => set("status_texts", { ...texts, [k]: e.target.value })} />
          </label>
        ))}
        <Button size="sm" onClick={() => save("status_texts", Object.fromEntries(Object.entries(texts).filter(([, v]) => v.trim())))}>Enregistrer</Button>
      </section>
    </div>
  );
}
