import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { addDays, rpc, todayConakry } from "@/lib/admin";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/rapports")({ component: Page });

type P = { orders: number; revenue: number; avg_basket: number; simple: number; romantic: number; accepted: number; refused: number; refunds_amount: number;
  daily: { day: string; orders: number; revenue: number }[]; top_products: { name: string; qty: number }[]; top_categories: { name: string; qty: number }[] };

function Page() {
  const today = todayConakry();
  const [range, setRange] = useState<"day" | "week" | "month">("week");
  const from = range === "day" ? today : addDays(today, range === "week" ? -6 : -29);
  const q = useQuery({ queryKey: ["admin-report", from, today], queryFn: () => rpc<{ period: P }>("gift_admin_stats", { _from: from, _to: today }) });
  const p = q.data?.period;
  const decided = p ? p.accepted + p.refused : 0;
  const pct = (n: number) => (decided ? `${Math.round((n / decided) * 100)} %` : "—");
  const max = Math.max(1, ...(p?.daily ?? []).map((d) => d.revenue));
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-3xl">Rapports</h1>
        <select value={range} onChange={(e) => setRange(e.target.value as typeof range)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
          <option value="day">Aujourd’hui</option><option value="week">7 derniers jours</option><option value="month">30 derniers jours</option>
        </select>
      </div>
      {p && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {([["Chiffre d’affaires", formatGNF(p.revenue)], ["Commandes", p.orders], ["Panier moyen", formatGNF(p.avg_basket)], ["Remboursements", formatGNF(p.refunds_amount)],
              ["Taux d’acceptation", pct(p.accepted)], ["Taux de refus", pct(p.refused)], ["Livraisons simples", p.simple], ["Livraisons romantiques", p.romantic]] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{k}</p><p className="mt-1 text-xl font-semibold">{v}</p></div>
            ))}
          </div>
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-3 text-lg">Ventes par jour</h2>
            {p.daily.length === 0 ? <p className="text-sm text-muted-foreground">Aucune vente sur la période.</p> : p.daily.map((d) => (
              <div key={d.day} className="flex items-center gap-2 py-0.5 text-xs">
                <span className="w-20 text-muted-foreground">{d.day}</span>
                <div className="h-3 rounded bg-primary" style={{ width: `${(d.revenue / max) * 60}%` }} />
                <span>{d.orders} · {formatGNF(d.revenue)}</span>
              </div>
            ))}
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            {([["Produits les plus vendus", p.top_products], ["Catégories les plus vendues", p.top_categories]] as const).map(([t, rows]) => (
              <section key={t} className="rounded-2xl border border-border bg-card p-4">
                <h2 className="mb-2 text-lg">{t}</h2>
                {rows.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : rows.map((r) => <p key={r.name} className="flex justify-between text-sm"><span>{r.name}</span><span>{r.qty}</span></p>)}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
