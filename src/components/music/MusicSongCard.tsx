import { Download, Music2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { formatGNF } from "@/lib/format";
import type { DemoSong } from "@/lib/music";

/** Demo player: no real MP3 exists in Phase 1, so audio actions only explain that. */
export function MusicSongCard({ song }: { song: DemoSong }) {
  const demo = () => toast.info("Aperçu de démonstration : aucun fichier MP3 réel n’est encore généré.");
  return (
    <li className="rounded-2xl border border-border p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono text-muted-foreground">{song.reference}</span>
        <span className="rounded-full bg-success/12 px-2 py-0.5 font-semibold text-success">Prête (démo)</span>
      </div>
      <p className="mt-2 font-display text-lg">{song.title}</p>
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>{song.occasion} · {new Date(song.created_at).toLocaleDateString("fr-FR", { timeZone: "Africa/Conakry" })}</span>
        <span className="font-semibold text-foreground">{formatGNF(song.price_gnf)}</span>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Paiement : démonstration · Génération : terminée (démo)</p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={demo} className="pressable inline-flex items-center gap-1.5 rounded-full bg-rose-gradient px-3 py-1.5 text-primary-foreground"><Music2 className="h-4 w-4" /> Écouter</button>
        <button type="button" onClick={demo} className="pressable inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5"><Download className="h-4 w-4" /> MP3</button>
        <button type="button" onClick={demo} className="pressable inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5"><Share2 className="h-4 w-4" /> Partager</button>
      </div>
    </li>
  );
}
