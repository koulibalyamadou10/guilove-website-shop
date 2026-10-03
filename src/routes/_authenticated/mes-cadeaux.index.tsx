import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { Button } from "@/components/ui/button";
import { STATUS_LABELS, SLOT_LABELS, fmtDate, myOrdersQuery, statusPill, statusProgress } from "@/lib/orders";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/mes-cadeaux/")({
  head: () => ({
    meta: [
      { title: "My Gifts — GuiLove Gifts" },
      { name: "description", content: "Suivez tous vos cadeaux envoyés avec GuiLove Gifts." },
      { property: "og:title", content: "My Gifts — GuiLove Gifts" },
      { property: "og:description", content: "Suivi de vos cadeaux." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MyGifts,
});

function MyGifts() {
  const { data, isLoading } = useQuery(myOrdersQuery);
  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <h1 className="text-3xl">My Gifts</h1>
        {isLoading && <p className="mt-6 text-muted-foreground">Chargement…</p>}
        {data && data.length === 0 && (
          <div className="py-16 text-center"><p className="text-muted-foreground">Vous n’avez encore envoyé aucun cadeau.</p>
            <Button asChild className="mt-4"><Link to="/boutique">Choisir un cadeau</Link></Button></div>
        )}
        <ul className="mt-6 space-y-3">
          {data?.map((o) => (
            <li key={o.id}>
              <Link to="/mes-cadeaux/$reference" params={{ reference: o.reference }} data-order={o.reference}
                className="fade-up pressable block rounded-3xl border border-border/70 bg-card p-5 shadow-card hover:border-primary/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{o.reference}</span>
                  <span className={statusPill(o.status)}>{STATUS_LABELS[o.status]}</span>
                </div>
                <p className="mt-2 text-sm">{o.gift_order_items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ")}</p>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>{o.delivery_mode === "romantic" ? "Romantique" : "Simple"} · {fmtDate(o.delivery_date)} · {SLOT_LABELS[o.delivery_slot]}</span>
                  <span className="font-semibold text-foreground">{formatGNF(o.total_gnf)}</span>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-rose-gradient" style={{ width: `${statusProgress(o.status)}%` }} /></div>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center text-sm text-muted-foreground">Besoin d'aide ? Ouvrez le cadeau concerné, puis « Contacter GuiLove Team ».</p>
      </div>
    </div>
  );
}
