import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { MusicSongCard } from "@/components/music/MusicSongCard";
import { loadDemoSongs, type DemoSong } from "@/lib/music";
import { useServerFn } from "@tanstack/react-start";
import { claimMyMusicOrders, getMyMusicOrders, getMusicAudioUrl, type MusicOrderRow } from "@/lib/music.functions";
import { formatGNF } from "@/lib/format";

const GEN_LABEL: Record<string, string> = {
  awaiting_payment: "En attente de paiement", ready: "Paiement confirmé", generating: "Création en cours",
  completed: "Prête", completed_simulated: "Test terminé — aucun fichier audio réel", failed: "Échec — vérification par l’équipe", blocked: "Bloquée — studio indisponible",
};

function ServerOrders() {
  const list = useServerFn(getMyMusicOrders);
  const audio = useServerFn(getMusicAudioUrl);
  const [rows, setRows] = useState<MusicOrderRow[]>([]);
  const [src, setSrc] = useState<Record<string, string>>({});
  const claim = useServerFn(claimMyMusicOrders);
  useEffect(() => { claim().catch(() => null).finally(() => list().then(setRows).catch(() => {})); }, [list, claim]);
  if (!rows.length) return null;
  return (
    <ul className="mt-6 space-y-3" data-testid="music-server-orders">
      {rows.map((r) => (
        <li key={r.id} className="rounded-2xl border border-border p-3.5 text-sm">
          <div className="flex justify-between gap-2 text-xs"><span className="font-mono text-muted-foreground">{r.reference.slice(0, 28)}…</span>
            {r.is_test && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent">Test</span>}</div>
          <p className="mt-1 font-display text-lg">Chanson pour {r.recipient_name}</p>
          <p className="text-xs text-muted-foreground">{r.occasion} · {r.style} · {formatGNF(r.price_gnf)}</p>
          <p className="mt-1 text-xs">Paiement : {r.payment_status === "paid" ? (r.is_test ? "test confirmé par le serveur" : "confirmé") : r.payment_status} · {GEN_LABEL[r.generation_status] ?? r.generation_status}</p>
          {r.audio_path && (src[r.id] ? <audio controls src={src[r.id]} className="mt-2 w-full" /> :
            <button type="button" className="pressable mt-2 rounded-full bg-rose-gradient px-3 py-1.5 text-primary-foreground" onClick={() => audio({ data: { orderId: r.id } }).then((u) => setSrc((x) => ({ ...x, [r.id]: u.url })))}>Écouter / Télécharger</button>)}
        </li>))}
    </ul>
  );
}

export const Route = createFileRoute("/_authenticated/mes-musiques")({
  head: () => ({
    meta: [
      { title: "Mes musiques — GuiLove Music" },
      { name: "description", content: "Retrouvez vos chansons personnalisées GuiLove Music." },
      { property: "og:title", content: "Mes musiques — GuiLove Music" },
      { property: "og:description", content: "Vos chansons personnalisées GuiLove Music." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MesMusiques,
});

function MesMusiques() {
  const [songs, setSongs] = useState<DemoSong[]>([]);
  useEffect(() => setSongs(loadDemoSongs()), []);
  return (
    <div className="min-h-screen pb-16"><SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <h1 className="text-3xl">🎵 Mes musiques</h1>
        <p className="mt-1 text-sm text-muted-foreground">Version de démonstration : aucune chanson réelle n’est encore générée.</p>
        <ServerOrders />
        {songs.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-border bg-card p-6 text-center">
            <p className="text-muted-foreground">Vous n’avez encore créé aucune musique.</p>
            <Link to="/musique" className="mt-4 inline-flex rounded-full bg-rose-gradient px-5 py-2.5 text-sm font-semibold text-primary-foreground">Créer ma musique</Link>
          </div>
        ) : <ul className="mt-6 space-y-3">{songs.map((s) => <MusicSongCard key={s.id} song={s} />)}</ul>}
      </div>
    </div>
  );
}
