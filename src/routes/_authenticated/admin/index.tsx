import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { addDays, rpc, todayConakry, useAccess } from "@/lib/admin";
import { formatGNF } from "@/lib/format";
import { SLOT_LABELS, fmtDate } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/")({ component: Dashboard });

type Stats = {
  today_orders: number; by_status: Record<string, number>; refunds_pending: number; refunds_overdue: number;
  out_of_stock: number; low_stock: number; deliveries_today: number;
  period: { orders: number; revenue: number; avg_basket: number };
};

function Dashboard() {
  const { can } = useAccess();
  const today = todayConakry();
  const stats = useQuery({
    queryKey: ["admin-stats", "dash"], enabled: can("orders") || can("reports"),
    queryFn: () => rpc<Stats>("gift_admin_stats", { _from: "2000-01-01", _to: today }),
  });
  const s = stats.data;
  const st = (k: string) => s?.by_status[k] ?? 0;
  const cards: [string, string | number, (string | undefined)?][] = s ? [
    ["Commandes du jour", s.today_orders],
    ["En attente de réponse", st("received") + st("contacting") + st("awaiting_response") + st("unreachable")],
    ["Acceptées", st("accepted")],
    ["Refusées", st("refused") + st("refund_pending")],
    ["En préparation", st("preparing")],
    ["En livraison", st("out_for_delivery")],
    ["Livrées", st("delivered") + st("video_done") + st("video_sent")],
    ["Remboursements en attente", s.refunds_pending, s.refunds_overdue ? `${s.refunds_overdue} en retard` : undefined],
    ["Produits en rupture", s.out_of_stock],
    ["Produits à faible stock", s.low_stock],
    ["Chiffre d’affaires", formatGNF(s.period.revenue)],
    ["Nombre total de commandes", s.period.orders],
    ["Panier moyen", formatGNF(s.period.avg_basket)],
    ["Livraisons du jour", s.deliveries_today],
  ] : [];
  return (
    <div className="space-y-8">
      <h1 className="text-3xl">Tableau de bord</h1>
      {stats.isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([label, v, warn]) => (
          <div key={label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{v}</p>
            {warn && <p className="text-xs text-destructive">{warn}</p>}
          </div>
        ))}
      </div>
      {(can("deliveries") || can("orders")) && <DeliveryCalendar from={today} to={addDays(today, 13)} />}
    </div>
  );
}

export function DeliveryCalendar({ from, to }: { from: string; to: string }) {
  const q = useQuery({
    queryKey: ["admin-calendar", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from("gift_deliveries")
        .select("scheduled_date, scheduled_slot, courier_name, gift_orders!inner(id, reference, status, delivery_mode, paid_at)")
        .gte("scheduled_date", from).lte("scheduled_date", to).not("gift_orders.paid_at", "is", null)
        .not("gift_orders.status", "in", "(refused,refund_pending,refunded,cancelled)")
        .order("scheduled_date");
      if (error) throw error;
      return data ?? [];
    },
  });
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return (
    <section>
      <h2 className="mb-3 text-xl">Calendrier des livraisons</h2>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-secondary/50 text-left text-xs text-muted-foreground">
            <tr><th className="p-2">Jour</th>{Object.values(SLOT_LABELS).map((l) => <th key={l} className="p-2">{l}</th>)}</tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d} className="border-t border-border align-top">
                <td className="p-2 capitalize text-muted-foreground">{fmtDate(d)}</td>
                {Object.keys(SLOT_LABELS).map((slot) => (
                  <td key={slot} className="p-2">
                    {(q.data ?? []).filter((x) => x.scheduled_date === d && x.scheduled_slot === slot).map((x) => (
                      <Link key={x.gift_orders.id} to="/admin/commandes/$id" params={{ id: x.gift_orders.id }}
                        className={`mb-1 block rounded-lg px-2 py-1 text-xs ${x.gift_orders.delivery_mode === "romantic" ? "bg-primary/20" : "bg-secondary"}`}>
                        {x.gift_orders.reference}{x.gift_orders.delivery_mode === "romantic" ? " 💖" : ""}
                        <span className="block text-muted-foreground">{x.courier_name ?? "Livreur à affecter"}</span>
                      </Link>
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
