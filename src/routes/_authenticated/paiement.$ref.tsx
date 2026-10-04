import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { getPaymentStatus } from "@/lib/payments.functions";
import { useCart } from "@/lib/cart";
import { clearCheckoutStorage } from "@/lib/checkout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { haptic } from "@/lib/haptics";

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
    // 5 s at first, then progressively slower (8 s, 12 s, 15 s max) to avoid rate limits.
    refetchInterval: (query) => {
      if (query.state.data && FINAL.includes(query.state.data.status)) return false;
      const n = query.state.dataUpdateCount;
      return n < 6 ? 5000 : n < 12 ? 8000 : n < 20 ? 12000 : 15000;
    },
  });
  const st = q.data?.status;
  useEffect(() => { if (st === "success") { cart.clear(); clearCheckoutStorage(); } }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (st === "success") haptic("success"); else if (st && FINAL.includes(st)) haptic("error"); }, [st]);

  if (!q.data) return (
    <div className="grid min-h-screen place-items-center px-6"><div className="w-full max-w-sm space-y-3">
      <Skeleton className="mx-auto h-16 w-16 rounded-full" /><Skeleton className="h-8 w-3/4 mx-auto" /><Skeleton className="h-20 w-full rounded-2xl" />
    </div></div>
  );

  if (st === "success")
    return (
      <div className="grid min-h-screen place-items-center bg-success/10 px-6 text-center" data-testid="pay-success">
        <div className="fade-up max-w-sm">
          <div className="relative mx-auto h-32 w-32">
            <span className="scale-in-soft block text-8xl" aria-hidden>🎁</span>
            <svg viewBox="0 0 48 48" className="scale-in-soft absolute -bottom-1 -right-3 h-16 w-16 rounded-full bg-success text-success-foreground shadow-card" aria-hidden>
              <path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="draw-check" />
            </svg>
          </div>
          <h1 className="mt-7 text-3xl sm:text-4xl">Cadeau lancé avec succès !</h1>
          <p className="mt-3">Commande <strong className="font-mono">{q.data.orderReference}</strong></p>
          <p className="mt-1 text-sm font-semibold text-success">✓ Paiement confirmé</p>
          <p className="mt-4 text-sm text-muted-foreground">Prochaine étape : GuiLove Team va contacter le destinataire pour organiser la remise.</p>
          <Button asChild size="lg" className="mt-8 w-full"><Link to="/mes-cadeaux/$reference" params={{ reference: q.data.orderReference }}>Suivre mon cadeau</Link></Button>
        </div>
      </div>
    );

  if (st && FINAL.includes(st))
    return (
      <div className="grid min-h-screen place-items-center bg-destructive/[0.06] px-6 text-center" data-testid="pay-failed">
        <div className="fade-up max-w-sm">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-destructive/12 text-4xl text-destructive" aria-hidden>!</div>
          <h1 className="mt-6 text-3xl">Paiement non effectué</h1>
          <p className="mt-3 font-semibold">Aucun cadeau n’a été lancé.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {st === "cancelled" ? "Le paiement a été annulé." : st === "timeout" ? "Le délai de paiement est dépassé." : "Votre paiement n’a pas abouti."} Vos informations sont conservées.
          </p>
          <div className="mt-8 space-y-3">
            <Button size="lg" className="w-full" onClick={() => navigate({ to: "/commande", search: { etape: 6 } })}>Réessayer le paiement</Button>
            <Button size="lg" variant="secondary" className="w-full" onClick={() => navigate({ to: "/commande", search: { etape: 5 } })}>Retour au récapitulatif</Button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="grid min-h-screen place-items-center bg-warning/10 px-6 text-center" data-testid="pay-pending">
      <div className="fade-up max-w-sm">
        <div className="breathe relative mx-auto grid h-24 w-24 place-items-center rounded-full bg-warning/15">
          <Loader2 className="h-11 w-11 animate-spin text-warning" aria-hidden />
        </div>
        <h1 className="mt-7 text-3xl">Votre paiement est en cours…</h1>
        <p className="mt-3 text-muted-foreground">Nous vérifions actuellement votre paiement via Djomy.</p>
        <div className="mt-7 rounded-3xl border-2 border-warning/70 bg-card p-5 text-left text-sm shadow-card" role="alert">
          <strong className="text-warning">IMPORTANT :</strong> Ne quittez pas cette page jusqu’à la réception de la confirmation de votre paiement. Ne fermez pas l’application et ne relancez pas le paiement.
        </div>
      </div>
    </div>
  );
}
