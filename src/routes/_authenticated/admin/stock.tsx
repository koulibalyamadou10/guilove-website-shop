import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rpc } from "@/lib/admin";
import { fmtDateTime } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/stock")({ component: Page });

const KIND: Record<string, string> = { restock: "Réapprovisionnement", correction: "Correction", removal: "Retrait", initial: "Stock initial", reserve: "Réservation", release: "Libération", sale: "Vente" };

function Page() {
  const [sel, setSel] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["admin-stock"],
    queryFn: async () => (await supabase.from("gift_products").select("id, name, status, stock_physical, stock_reserved, low_stock_threshold").neq("status", "archived").order("name")).data ?? [],
  });
  return (
    <div className="space-y-4">
      <h1 className="text-3xl">Stock</h1>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-secondary/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Article</th><th className="p-2">Physique</th><th className="p-2">Réservé</th><th className="p-2">Disponible</th><th className="p-2">Seuil</th><th className="p-2">État</th><th /></tr></thead>
          <tbody>
            {(q.data ?? []).map((p) => {
              const a = p.stock_physical - p.stock_reserved;
              return (
                <tr key={p.id} className={`border-t border-border ${sel === p.id ? "bg-secondary/40" : ""}`}>
                  <td className="p-2">{p.name}</td><td className="p-2">{p.stock_physical}</td><td className="p-2">{p.stock_reserved}</td>
                  <td className="p-2 font-semibold">{a}</td><td className="p-2">{p.low_stock_threshold}</td>
                  <td className={`p-2 ${a <= 0 ? "text-destructive" : a <= p.low_stock_threshold ? "text-warning" : "text-success"}`}>{a <= 0 ? "Rupture" : a <= p.low_stock_threshold ? "Faible" : "OK"}</td>
                  <td className="p-2"><Button size="sm" variant="secondary" onClick={() => setSel(p.id)}>Gérer</Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sel && <Manage id={sel} onChange={() => q.refetch()} />}
    </div>
  );
}

function Manage({ id, onChange }: { id: string; onChange: () => void }) {
  const [kind, setKind] = useState("restock"); const [qty, setQty] = useState(1); const [reason, setReason] = useState("");
  const mv = useQuery({
    queryKey: ["admin-movements", id],
    queryFn: async () => (await supabase.from("gift_stock_movements").select("*").eq("product_id", id).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const res = useQuery({
    queryKey: ["admin-reservations", id],
    queryFn: async () => (await supabase.from("gift_order_items").select("quantity, gift_orders!inner(reference, status, reservation_expires_at)").eq("product_id", id).eq("gift_orders.status", "awaiting_payment")).data ?? [],
  });
  async function submit() {
    if (!reason.trim()) { toast.error("Un motif est obligatoire."); return; }
    try { await rpc("gift_admin_adjust_stock", { _product: id, _kind: kind, _qty: qty, _reason: reason }); toast.success("Stock mis à jour"); setReason(""); onChange(); mv.refetch(); } catch { /* toast */ }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-3 text-lg">Modifier le stock</h2>
        <div className="flex flex-wrap gap-2">
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-lg border border-input bg-background px-2 text-sm">
            <option value="restock">Réapprovisionnement (+)</option><option value="removal">Retrait (−)</option><option value="correction">Correction (nouveau total)</option>
          </select>
          <Input type="number" min={0} className="w-24" value={qty} onChange={(e) => setQty(Math.max(0, Math.round(Number(e.target.value))))} />
        </div>
        <Input className="mt-2" placeholder="Motif (obligatoire)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <Button className="mt-2" onClick={submit}>Valider</Button>
        <h3 className="mb-1 mt-4 text-sm font-semibold">Réservations en cours</h3>
        {(res.data ?? []).length === 0 ? <p className="text-xs text-muted-foreground">Aucune.</p> :
          (res.data ?? []).map((r, i) => <p key={i} className="text-xs">{r.gift_orders.reference} · {r.quantity} · expire {r.gift_orders.reservation_expires_at ? fmtDateTime(r.gift_orders.reservation_expires_at) : "—"}</p>)}
      </section>
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-3 text-lg">Historique des mouvements</h2>
        <ul className="max-h-80 space-y-1 overflow-y-auto text-xs">
          {(mv.data ?? []).map((m) => (
            <li key={m.id} className="flex justify-between gap-2 border-b border-border py-1">
              <span>{fmtDateTime(m.created_at)} · {KIND[m.kind] ?? m.kind}{m.note ? ` — ${m.note}` : ""}</span>
              <span className={m.quantity < 0 ? "text-destructive" : ""}>{m.quantity > 0 && !["reserve", "sale"].includes(m.kind) ? "+" : ""}{m.quantity}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
