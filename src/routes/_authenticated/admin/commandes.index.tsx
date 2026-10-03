import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatGNF } from "@/lib/format";
import { STATUS_LABELS, SLOT_LABELS, fmtDateTime, statusTone } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/commandes/")({ component: Page });

const PAGE = 30;
const HIDDEN = ["awaiting_payment", "payment_failed"];

function Page() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const list = useQuery({
    queryKey: ["admin-orders", status, q, page],
    queryFn: async () => {
      let r = supabase.from("gift_orders")
        .select("id, reference, status, total_gnf, delivery_mode, delivery_date, delivery_slot, created_at, gift_recipients(name, phone)", { count: "exact" })
        .order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      r = status ? r.eq("status", status as never) : r.not("status", "in", `(${HIDDEN.join(",")})`);
      if (q.trim()) r = r.ilike("reference", `%${q.trim()}%`);
      const { data, error, count } = await r;
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-3xl">Commandes</h1>
      <div className="flex flex-wrap gap-2">
        <input placeholder="N° de commande" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }}
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
          <option value="">Toutes (payées)</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-secondary/50 text-left text-xs text-muted-foreground">
            <tr><th className="p-2">N°</th><th className="p-2">Créée</th><th className="p-2">Destinataire</th><th className="p-2">Livraison</th><th className="p-2">Total</th><th className="p-2">Statut</th></tr>
          </thead>
          <tbody>
            {(list.data?.rows ?? []).map((o) => (
              <tr key={o.id} className="border-t border-border hover:bg-secondary/30">
                <td className="p-2"><Link to="/admin/commandes/$id" params={{ id: o.id }} className="font-medium text-accent">{o.reference}</Link></td>
                <td className="p-2 text-muted-foreground">{fmtDateTime(o.created_at)}</td>
                <td className="p-2">{o.gift_recipients?.[0]?.name ?? (o.gift_recipients as unknown as { name: string } | null)?.name}</td>
                <td className="p-2">{o.delivery_mode === "romantic" ? "💖 Romantique" : "Simple"} · {o.delivery_date} {SLOT_LABELS[o.delivery_slot]}</td>
                <td className="p-2">{formatGNF(o.total_gnf)}</td>
                <td className={`p-2 ${statusTone(o.status)}`}>{STATUS_LABELS[o.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.data && list.data.rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Aucune commande.</p>}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{list.data?.count ?? 0} commande(s)</span>
        <div className="flex gap-3">
          <button disabled={page === 0} onClick={() => setPage(page - 1)} className="text-accent disabled:opacity-40">← Précédent</button>
          <button disabled={(page + 1) * PAGE >= (list.data?.count ?? 0)} onClick={() => setPage(page + 1)} className="text-accent disabled:opacity-40">Suivant →</button>
        </div>
      </div>
    </div>
  );
}
