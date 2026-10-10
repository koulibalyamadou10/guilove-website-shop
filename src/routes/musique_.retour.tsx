import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { SiteHeader } from "@/components/SiteHeader";
import { verifyMusicPayment } from "@/lib/music.functions";

export const Route = createFileRoute("/musique_/retour")({
  validateSearch: z.object({ ref: z.string().catch("") }),
  head: () => ({ meta: [
    { title: "Vérification du paiement — GuiLove Music" },
    { name: "description", content: "Nous vérifions votre paiement avant de créer votre chanson." },
    { property: "og:title", content: "Vérification du paiement — GuiLove Music" },
    { property: "og:description", content: "Vérification sécurisée du paiement GuiLove Music." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: ReturnPage,
});

const LABEL: Record<string, string> = {
  paid: "Paiement confirmé", pending: "Paiement en attente de confirmation", verifying: "Paiement en vérification",
  failed: "Paiement non abouti", live_payment_disabled: "Paiement réel désactivé",
};
const GEN: Record<string, string> = {
  completed_simulated: "Création simulée terminée (aucun fichier audio réel).", generating: "Création de votre musique en cours…",
  completed: "Votre musique est prête.", failed: "La création a rencontré un problème ; notre équipe va vérifier.",
};

function ReturnPage() {
  const { ref } = Route.useSearch();
  const verify = useServerFn(verifyMusicPayment);
  const [r, setR] = useState<{ payment: string; generation: string; reason: string | null } | null>(null);
  const [err, setErr] = useState("");
  const [token, setToken] = useState<string | undefined>();
  const tries = useRef(0);

  useEffect(() => {
    if (!ref) { setErr("Référence manquante."); return; }
    let t = sessionStorage.getItem(`guilove-music-token:${ref}`) ?? undefined;
    if (!t) { try { t = localStorage.getItem(`guilove-music-token:${ref}`) ?? undefined; } catch { /* ignore */ } }
    setToken(t);
    let stop = false;
    const run = async () => {
      try {
        const x = await verify({ data: { reference: ref, token: t } });
        if (stop) return; setR(x);
        const again = x.payment === "pending" || x.payment === "verifying" || x.generation === "generating";
        if (again && tries.current++ < 24) setTimeout(run, Math.min(5000 + tries.current * 1000, 15000));
      } catch (e) { if (!stop) setErr((e as Error).message); }
    };
    run();
    return () => { stop = true; };
  }, [ref, verify]);

  return (
    <div className="min-h-screen"><SiteHeader />
      <main className="mx-auto max-w-md px-4 pt-10 text-center" data-testid="music-return">
        <h1 className="font-display text-2xl">GuiLove Music</h1>
        {err ? <p className="mt-6 text-destructive">{err}</p> : !r ? <p className="mt-6 text-muted-foreground">Vérification sécurisée de votre paiement…</p> : (
          <div className="mt-6 space-y-3 rounded-2xl border border-border bg-card p-5">
            <p className="font-semibold" data-testid="music-payment-status">{LABEL[r.payment] ?? r.payment}</p>
            {r.payment === "paid" && <p className="text-sm text-muted-foreground" data-testid="music-generation-status">
              {r.reason === "DAILY_BUDGET_REACHED" ? "Le studio est complet pour aujourd’hui ; votre création sera lancée dès que possible." : GEN[r.generation] ?? r.generation}</p>}
            {r.generation === "completed" && <p className="text-sm">Si vous avez indiqué un e-mail, un lien privé vous a aussi été envoyé.</p>}
            <p className="text-xs text-muted-foreground">Référence : {ref}</p>
          </div>)}
        {r?.payment === "paid" && r.generation === "completed" && ref ? (
          <div className="mt-6 grid gap-3">
            <Link to="/musique/ecoute" search={{ ref, t: token ?? "" }} data-testid="music-open-listen"
              className="pressable rounded-2xl bg-rose-gradient px-6 py-3 font-semibold text-primary-foreground">Écouter ma musique</Link>
            <Link to="/musique/ecoute" search={{ ref, t: token ?? "" }} hash="telecharger" data-testid="music-open-download"
              className="pressable rounded-2xl border border-border px-6 py-3 font-semibold">Télécharger ma musique</Link>
          </div>
        ) : r?.payment === "paid" && ref && (
          <Link to="/musique/ecoute" search={{ ref, t: token ?? "" }} data-testid="music-open-listen"
            className="pressable mt-6 inline-block rounded-2xl bg-rose-gradient px-6 py-3 font-semibold text-primary-foreground">Ouvrir ma chanson</Link>)}
      </main>
    </div>);
}
