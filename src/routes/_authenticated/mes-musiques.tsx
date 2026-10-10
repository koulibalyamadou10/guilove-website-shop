import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { MusicSongCard } from "@/components/music/MusicSongCard";
import { loadDemoSongs, type DemoSong } from "@/lib/music";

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
