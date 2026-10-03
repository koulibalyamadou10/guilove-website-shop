import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const AUTOPLAY_MS = 5000;
const RESUME_MS = 8000;

/** Swipeable, auto-advancing slider. Pauses on interaction, resumes after a few seconds. */
export function Slider({ images, alt, index, onIndex, onImageClick, className = "", fit = "cover", running = true, arrows = true }: {
  images: string[]; alt: string; index: number; onIndex: (i: number) => void;
  onImageClick?: () => void; className?: string; fit?: "cover" | "contain"; running?: boolean; arrows?: boolean;
}) {
  const seen = useRef(new Set<number>([0, 1]));
  seen.current.add(index); seen.current.add((index + 1) % Math.max(1, images.length));
  const n = images.length;
  const pausedUntil = useRef(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const pause = () => { pausedUntil.current = Date.now() + RESUME_MS; };
  const go = useCallback((d: number) => onIndex((index + d + n) % n), [index, n, onIndex]);

  useEffect(() => {
    if (n < 2 || !running) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (Date.now() < pausedUntil.current || document.hidden) return;
      onIndex((index + 1) % n);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [index, n, onIndex, running]);

  return (
    <div className={`relative overflow-hidden ${className}`}
      onMouseEnter={pause} onMouseMove={pause}
      onTouchStart={(e) => { pause(); moved.current = false; touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY }; }}
      onTouchEnd={(e) => {
        const s = touch.current; touch.current = null; if (!s || n < 2) return;
        const dx = e.changedTouches[0]!.clientX - s.x, dy = e.changedTouches[0]!.clientY - s.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { moved.current = true; go(dx < 0 ? 1 : -1); }
      }}>
      <div className="flex h-full transition-transform duration-500 ease-out" style={{ transform: `translateX(-${index * 100}%)` }}>
        {images.map((src, i) => (
          <img key={src + i} src={seen.current.has(i) ? src : undefined} alt={`${alt} — photo ${i + 1}`} loading={i === 0 ? "eager" : "lazy"} decoding="async" draggable={false}
            onClick={() => { if (!moved.current) onImageClick?.(); }}
            className={`h-full w-full shrink-0 select-none ${fit === "cover" ? "object-cover" : "object-contain"} ${onImageClick ? "cursor-zoom-in" : ""}`} />
        ))}
      </div>
      {n > 1 && (
        <>
          {arrows && <><button type="button" aria-label="Photo précédente" onClick={() => { pause(); go(-1); }}
            className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/70 backdrop-blur active:scale-90 sm:grid"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" aria-label="Photo suivante" onClick={() => { pause(); go(1); }}
            className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/70 backdrop-blur active:scale-90 sm:grid"><ChevronRight className="h-5 w-5" /></button></>}
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
            {n <= 7 ? images.map((_, i) => (
              <button key={i} type="button" aria-label={`Photo ${i + 1}`} onClick={(e) => { e.stopPropagation(); pause(); onIndex(i); }}
                className={`h-1.5 rounded-full shadow-sm transition-all ${i === index ? "w-5 bg-primary" : "w-1.5 bg-background/80"}`} />
            )) : <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-semibold backdrop-blur">{index + 1}/{n}</span>}
          </div>
        </>
      )}
    </div>
  );
}

export function GalleryLightbox({ images, alt, open, onOpenChange, start = 0 }: {
  images: string[]; alt: string; open: boolean; onOpenChange: (o: boolean) => void; start?: number;
}) {
  const [i, setI] = useState(start);
  useEffect(() => { if (open) setI(start); }, [open, start]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => (x + 1) % images.length);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, images.length]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-3 border-border bg-background p-3 sm:p-4 [&>button:last-child]:hidden">
        <DialogTitle className="sr-only">{alt} — galerie</DialogTitle>
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{i + 1} / {images.length}</p>
          <button type="button" aria-label="Fermer la galerie" onClick={() => onOpenChange(false)}
            className="grid h-10 w-10 place-items-center rounded-full bg-secondary active:scale-90"><X className="h-5 w-5" /></button>
        </div>
        <Slider images={images} alt={alt} index={i} onIndex={setI} fit="contain" className="aspect-square w-full rounded-2xl bg-secondary/40" />
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {images.map((src, j) => (
              <button key={src + j} type="button" onClick={() => setI(j)} aria-label={`Photo ${j + 1}`}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${j === i ? "border-primary" : "border-transparent opacity-70"}`}>
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
