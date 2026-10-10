import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Download, Mail, Music2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { SiteHeader } from "@/components/SiteHeader";
import { getMusicAccess, resendMusicEmail } from "@/lib/music.functions";

export const Route = createFileRoute("/musique_/ecoute")({
  validateSearch: z.object({ ref: z.string().catch(""), t: z.string().catch("") }),
  head: () => ({ meta: [
    { title: "Ma chanson — GuiLove Music" },
    { name: "description", content: "Écoutez et téléchargez votre chanson personnalisée GuiLove Music." },
    { property: "og:title", content: "Ma chanson — GuiLove Music" },
    { property: "og:description", content: "Page privée d’écoute GuiLove Music." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: ListenPage,
});

type Access = Awaited<ReturnType<typeof getMusicAccess>>;
const GEN: Record<string, string> = {
  ready: "Paiement confirmé — création en attente.", generating: "Création de votre musique en cours… (jusqu’à 3 minutes)",
  completed_simulated: "Test simulé terminé : aucun fichier audio réel n’a été créé.", failed: "La création a échoué. Aucun fichier n’est disponible ; notre équipe va vérifier.",
  blocked: "Création momentanément suspendue ; elle reprendra dès que possible.", awaiting_payment: "En attente de la confirmation du paiement.",
};

function ListenPage() {
  const { ref, t: urlT } = Route.useSearch();
  const [t, setT] = useState(urlT);
  const access = useServerFn(getMusicAccess);
  const resend = useServerFn(resendMusicEmail);
  const [a, setA] = useState<Access | null>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  // Token from the link, otherwise from this device (saved at checkout). Saved back so the customer can return later.
  useEffect(() => {
    let tok = urlT;
    try {
      const k = `guilove-music-token:${ref}`;
      if (tok) localStorage.setItem(k, tok); else tok = localStorage.getItem(k) ?? sessionStorage.getItem(k) ?? "";
    } catch { /* ignore */ }
    setT(tok); setReady(true);
  }, [ref, urlT]);

  useEffect(() => {
    if (!ready) return;
    if (!ref) { setErr("Lien invalide ou expiré."); return; }
    let stop = false; let n = 0;
    const run = () => access({ data: { reference: ref, token: t || undefined } })
      .then((x) => { if (stop) return; setA(x); if (!x.finished && n++ < 30) setTimeout(run, 8000); })
      .catch((e) => !stop && setErr((e as Error).message));
    run();
    return () => { stop = true; };
  }, [ready, ref, t, access]);

  const privateLink = t && typeof window !== "undefined" ? `${window.location.origin}/musique/ecoute?ref=${encodeURIComponent(ref)}&t=${t}` : "";

  return (
    <div className="min-h-screen pb-16"><SiteHeader />
      <main className="mx-auto max-w-xl px-4 pt-10" data-testid="music-listen">
        {err ? (
          <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-center" data-testid="music-listen-error">
            <p className="font-semibold text-destructive">{err}</p>
            <p className="mt-2 text-sm text-muted-foreground">Vérifiez le lien reçu par e-mail ou connectez-vous au compte utilisé pour la commande.</p>
            <Link to="/musique" className="mt-4 inline-block text-sm underline">Retour à GuiLove Music</Link>
          </div>
        ) : !a ? <p className="text-center text-muted-foreground">Chargement sécurisé…</p> : (
          <div className="space-y-5">
            <div className="text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-rose-gradient text-primary-foreground"><Music2 className="h-7 w-7" /></div>
              <h1 className="mt-4 text-3xl">Chanson pour {a.recipientName}</h1>
              <p className="text-sm text-muted-foreground">{a.occasion} · {a.style}</p>
            </div>
            {a.listenUrl ? (
              <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
                <p className="text-sm font-semibold">Écouter ma musique</p>
                <audio controls src={a.listenUrl} className="w-full" data-testid="music-audio" />
                {a.downloadUrl && <a id="telecharger" href={a.downloadUrl} data-testid="music-download" className="pressable flex items-center justify-center gap-2 rounded-2xl bg-rose-gradient py-3 font-semibold text-primary-foreground"><Download className="h-4 w-4" /> Télécharger ma musique</a>}
              </div>
            ) : <p className="rounded-2xl border border-border bg-card p-4 text-center text-sm" data-testid="music-listen-status">{GEN[a.generation] ?? a.generation}</p>}
            {privateLink && (
              <div className="rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm space-y-2" data-testid="music-private-link">
                <p className="font-semibold">Conservez votre lien privé</p>
                <p className="text-muted-foreground">Ce lien est le seul moyen de retrouver votre chanson depuis un autre appareil{a.emailMasked ? "" : " (aucun e-mail n’a été indiqué)"}. Il est aussi gardé sur cet appareil. Ne le partagez qu’avec qui vous voulez.</p>
                <button type="button" className="pressable rounded-full border border-border px-4 py-1.5"
                  onClick={() => navigator.clipboard.writeText(privateLink).then(() => toast.success("Lien copié.")).catch(() => toast.error("Copie impossible."))}>Copier le lien</button>
                <a className="ml-2 underline" href={`https://wa.me/?text=${encodeURIComponent(`Ma chanson GuiLove : ${privateLink}`)}`} target="_blank" rel="noreferrer">M’envoyer sur WhatsApp</a>
              </div>)}
            {a.generation === "completed" && a.emailMasked && (
              <div className="rounded-2xl border border-border p-4 text-sm">
                <p className="flex items-center gap-2"><Mail className="h-4 w-4" /> E-mail ({a.emailMasked}) : {a.emailStatus === "sent" ? "envoyé" : a.emailStatus === "failed" ? "échec d’envoi" : a.emailStatus === "sending" ? "en cours d’envoi" : "en attente"}</p>
                {a.emailStatus === "failed" && <button type="button" className="pressable mt-2 rounded-full border border-border px-4 py-1.5"
                  onClick={() => resend({ data: { reference: ref, token: t || undefined } }).then((r) => toast.success(r.result === "sent" ? "E-mail renvoyé." : "Envoi impossible pour le moment.")).catch((e) => toast.error((e as Error).message))}>Renvoyer l’e-mail</button>}
              </div>)}
            <details className="rounded-2xl border border-border bg-card p-4"><summary className="cursor-pointer font-medium">Paroles</summary>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed">{a.lyrics}</pre></details>
            <p className="text-center text-xs text-muted-foreground">Lien privé valable 90 jours. Les liens de lecture expirent après 10 minutes et se renouvellent à chaque visite.</p>
          </div>)}
      </main>
    </div>);
}
