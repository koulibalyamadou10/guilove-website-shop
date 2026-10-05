import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SupportSection } from "@/components/SupportSection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { STATUS_LABELS, SLOT_LABELS, fmtDate, fmtDateTime, orderDetailQuery, statusTone } from "@/lib/orders";
import { IDENTITY_LABELS } from "@/lib/checkout";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/mes-cadeaux/$reference")({
  head: () => ({
    meta: [
      { title: "Suivi du cadeau — GuiLove Gifts" },
      { name: "description", content: "Suivi, articles et messages GuiLove Team de votre commande." },
      { property: "og:title", content: "Suivi du cadeau — GuiLove Gifts" },
      { property: "og:description", content: "Suivi de votre cadeau." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderDetail,
});

const VIDEO_LABELS: Record<string, string> = { pending: "En attente", refused: "Refusée", authorized: "Autorisée", done: "Réalisée", sent: "Envoyée" };
const REFUND_LABELS: Record<string, string> = { pending: "En cours", processing: "En cours", done: "Effectué", refunded: "Effectué" };

function OrderDetail() {
  const { reference } = Route.useParams();
  const { data, isLoading } = useQuery(orderDetailQuery(reference));
  if (isLoading) return <div className="min-h-screen"><SiteHeader /><p className="p-10 text-center text-muted-foreground">Chargement…</p></div>;
  if (!data) return <div className="min-h-screen"><SiteHeader /><p className="p-10 text-center">Commande introuvable. <Link to="/mes-cadeaux" className="text-accent">My Gifts</Link></p></div>;
  const { order: o, items, history, messages, refunds, recipient } = data;

  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-4">
        <Link to="/mes-cadeaux" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ChevronLeft className="h-4 w-4" /> My Gifts</Link>
        <div className="mt-3 rounded-2xl border border-border bg-card p-4">
          <p className="font-mono text-xs text-muted-foreground">{o.reference}</p>
          <p className={`mt-1 text-xl font-semibold ${statusTone(o.status)}`} data-testid="order-status">{STATUS_LABELS[o.status]}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Pour {recipient?.name} · {o.delivery_mode === "romantic" ? "Livraison romantique" : "Livraison simple"} · {fmtDate(o.delivery_date)} ({SLOT_LABELS[o.delivery_slot]})
          </p>
          <p className="mt-1 text-sm">Total payé : <strong>{formatGNF(o.total_gnf)}</strong></p>
        </div>

        <Tabs defaultValue="suivi" className="mt-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="suivi">Suivi</TabsTrigger>
            <TabsTrigger value="articles">Articles</TabsTrigger>
            <TabsTrigger value="messages">Messages ({messages.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="suivi" className="space-y-4">
            {refunds.map((r) => (
              <div key={r.id} className="rounded-2xl border border-warning/60 bg-warning/10 p-4 text-sm" data-testid="refund">
                <p className="font-semibold">Remboursement : {REFUND_LABELS[r.status] ?? r.status}</p>
                <p>{formatGNF(r.amount_gnf)} vers le {r.destination_phone}</p>
                <p className="text-xs text-muted-foreground">{r.processed_at ? `Effectué le ${fmtDateTime(r.processed_at)}` : `Échéance : ${fmtDateTime(r.due_at)}`}</p>
              </div>
            ))}
            <ol className="relative ml-2 border-l border-border" data-testid="timeline">
              {history.map((h) => (
                <li key={h.id} className="mb-4 ml-4">
                  <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-primary" />
                  <p className={`text-sm font-semibold ${statusTone(h.status)}`}>{STATUS_LABELS[h.status]}</p>
                  <p className="text-xs text-muted-foreground">{fmtDateTime(h.created_at)}</p>
                  {h.note && <p className="mt-1 text-sm text-muted-foreground">{h.note}</p>}
                </li>
              ))}
            </ol>
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 rounded-2xl border border-border bg-card p-4 text-sm">
              <dt className="text-muted-foreground">Identité</dt><dd>{IDENTITY_LABELS[o.identity_mode as keyof typeof IDENTITY_LABELS]}</dd>
              {o.message && (<><dt className="text-muted-foreground">Message</dt><dd className="whitespace-pre-line">{o.message}</dd></>)}
              {o.card_enabled && (<><dt className="text-muted-foreground">Carte</dt><dd>« {o.card_text} »</dd></>)}
              {o.delivery_mode === "romantic" && (<><dt className="text-muted-foreground">Vidéo</dt><dd>{VIDEO_LABELS[o.video_status] ?? "—"}</dd></>)}
            </dl>
            <p className="text-xs text-muted-foreground">La date de livraison ne peut plus être modifiée après paiement. Pour toute question, contactez GuiLove Team.</p>
          </TabsContent>

          <TabsContent value="articles" className="space-y-2">
            {items.map((i) => (
              <div key={i.id} className="flex justify-between rounded-xl border border-border bg-card p-3 text-sm">
                <span>{i.product_name} × {i.quantity}</span><span>{formatGNF(i.unit_price_gnf * i.quantity)}</span>
              </div>
            ))}
            <div className="space-y-1 rounded-xl border border-border bg-card p-3 text-sm">
              <div className="flex justify-between"><span>Articles</span><span>{formatGNF(o.items_total_gnf)}</span></div>
              <div className="flex justify-between"><span>Livraison</span><span>{formatGNF(o.delivery_fee_gnf)}</span></div>
              <div className="flex justify-between font-semibold"><span>Total</span><span>{formatGNF(o.total_gnf)}</span></div>
            </div>
          </TabsContent>

          <TabsContent value="messages" className="space-y-2" data-testid="messages">
            {messages.length === 0 && <p className="text-sm text-muted-foreground">Aucun message pour le moment.</p>}
            {messages.map((m) => (
              <div key={m.id} className="rounded-2xl border border-border bg-card p-3">
                <p className="text-xs text-accent">GuiLove Team · {fmtDateTime(m.created_at)}</p>
                <p className="mt-1 text-sm">{m.body}</p>
              </div>
            ))}
          </TabsContent>
        </Tabs>
        <SupportSection orderId={o.id} orderReference={o.reference} senderWhatsapp={o.sender_whatsapp} />
      </div>
    </div>
  );
}
