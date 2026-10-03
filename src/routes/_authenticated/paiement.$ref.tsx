import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { getPaymentStatus } from "@/lib/payments.functions";
import { useCart } from "@/lib/cart";
import { clearCheckoutStorage } from "@/lib/checkout";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/paiement/$ref")({
  head: () => ({
    meta: [
      { title: "Paiement — GuiLove Gifts" },
      { name: "description", content: "Suivi de votre paiement Djomy." },
      { property: "og:title", content: "Paiement — GuiLove Gifts" },
      { property: "og:description", content: "Suivi de votre paiement." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PaymentPage,
});

const FINAL = ["success", "failed", "cancelled", "timeout"];

function PaymentPage() {
  const { ref } = Route.useParams();
  const fetchStatus = useServerFn(getPaymentStatus);
  const cart = useCart();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["payment", ref],
    queryFn: () => fetchStatus({ data: { paymentReference: ref } }),
    refetchInterval: (query) => (query.state.data && FINAL.includes(query.state.data.status) ? false : 2500),
  });
  const st = q.data?.status;
  useEffect(() => { if (st === "success") { cart.clear(); clearCheckoutStorage(); } }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!q.data) return <div className="grid min-h-screen place-items-center text-muted-foreground">Chargement…</div>;

  if (st === "success")
    return (
      <div className="grid min-h-screen place-items-center bg-success/15 px-6 text-center" data-testid="pay-success">
        <div className="max-w-sm">
          <div className="relative mx-auto h-28 w-28">
            <span className="text-8xl">🎁</span>
            <span className="absolute -bottom-2 -right-2 grid h-14 w-14 place-items-center rounded-full bg-success text-3xl text-success-foreground">✓</span>
          </div>
          <h1 className="mt-6 text-3xl">Cadeau lancé avec succès !</h1>
          <p className="mt-3">Commande <strong>{q.data.orderReference}</strong></p>
          <p className="text-sm text-success">✅ Paiement confirmé</p>
          <p className="mt-3 text-sm text-muted-foreground">Prochaine étape : GuiLove Team va contacter le destinataire pour organiser la remise.</p>
          <Button asChild size="lg" className="mt-6 w-full bg-success text-success-foreground hover:bg-success/90"><Link to="/mes-cadeaux/$reference" params={{ reference: q.data.orderReference }}>Suivre mon cadeau</Link></Button>
        </div>
      </div>
    );

  if (st && FINAL.includes(st))
    return (
      <div className="grid min-h-screen place-items-center bg-destructive/15 px-6 text-center" data-testid="pay-failed">
        <div className="max-w-sm">
          <p className="text-6xl">💔</p>
          <h1 className="mt-4 text-3xl">Paiement non effectué</h1>
          <p className="mt-3 text-muted-foreground">Votre paiement n’a pas abouti. Aucun cadeau n’a été lancé.</p>
          {st === "cancelled" && <p className="mt-1 text-sm">Le paiement a été annulé.</p>}
          {st === "timeout" && <p className="mt-1 text-sm">Le délai de paiement est dépassé.</p>}
          <div className="mt-6 space-y-2">
            <Button className="w-full" onClick={() => navigate({ to: "/commande", search: { etape: 6 } })}>Réessayer le paiement</Button>
            <Button variant="secondary" className="w-full" onClick={() => navigate({ to: "/commande", search: { etape: 5 } })}>Retour au récapitulatif</Button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="grid min-h-screen place-items-center bg-warning/15 px-6 text-center" data-testid="pay-pending">
      <div className="max-w-sm">
        <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-warning border-t-transparent" />
        <h1 className="mt-6 text-3xl text-warning">Votre paiement est en cours…</h1>
        <p className="mt-3">Nous vérifions actuellement votre paiement via Djomy.</p>
        <div className="mt-6 rounded-2xl border-2 border-warning bg-background p-4 text-left text-sm">
          <strong className="text-warning">IMPORTANT :</strong> Ne quittez pas cette page jusqu’à la réception de la confirmation de votre paiement. Ne fermez pas l’application et ne relancez pas le paiement.
        </div>
      </div>
    </div>
  );
}
