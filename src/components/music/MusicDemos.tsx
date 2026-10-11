import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import demo1 from "@/assets/demo-musicale-1.mp3.asset.json";
import demo2 from "@/assets/demo-musicale-2.mp3.asset.json";

const DEMOS = [
  { title: "Démo musicale 1", src: demo1.url },
  { title: "Démo musicale 2", src: demo2.url },
];

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "--:--");

function DemoCard({ title, src, active, onPlay }: { title: string; src: string; active: boolean; onPlay: () => void }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(NaN);

  useEffect(() => { if (!active && ref.current && !ref.current.paused) ref.current.pause(); }, [active]);

  function toggle() {
    const a = ref.current; if (!a) return;
    if (a.paused) { onPlay(); void a.play(); } else a.pause();
  }

  return (
    <div className="rounded-2xl border border-primary/25 bg-card p-4 text-left shadow-[var(--shadow-glow)]">
      <audio ref={ref} src={src} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} />
      <div className="flex items-center gap-3">
        <button type="button" onClick={toggle} aria-label={playing ? `Pause ${title}` : `Lecture ${title}`}
          className="pressable grid h-12 w-12 shrink-0 place-items-center rounded-full bg-rose-gradient text-primary-foreground">
          {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{title}</p>
          <input type="range" min={0} max={Number.isFinite(dur) ? dur : 0} step={0.1} value={time} aria-label={`Progression ${title}`}
            onChange={(e) => { if (ref.current) ref.current.currentTime = Number(e.target.value); }}
            className="mt-2 h-1.5 w-full cursor-pointer accent-[var(--primary)]" />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{fmt(time)}</span><span>{fmt(dur)}</span></div>
        </div>
      </div>
    </div>
  );
}

export function MusicDemos() {
  const [active, setActive] = useState<number | null>(null);
  return (
    <section className="mt-12" aria-labelledby="music-demos">
      <h2 id="music-demos" className="text-2xl">Écoutez nos démos musicales 🎧</h2>
      <p className="mt-2 text-sm text-muted-foreground">Découvrez la magie de nos chansons personnalisées avant de commander la vôtre ! ❤️🎶</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {DEMOS.map((d, i) => <DemoCard key={d.src} {...d} active={active === i} onPlay={() => setActive(i)} />)}
      </div>
    </section>
  );
}
