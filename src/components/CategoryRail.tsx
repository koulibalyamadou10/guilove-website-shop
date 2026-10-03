import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { Category } from "@/lib/catalog";
import fleurs from "@/assets/cat-fleurs.jpg";
import chocolats from "@/assets/cat-chocolats.jpg";
import parfums from "@/assets/cat-parfums.jpg";
import peluches from "@/assets/cat-peluches.jpg";
import gateaux from "@/assets/cat-gateaux.jpg";
import bijoux from "@/assets/cat-bijoux.jpg";
import autres from "@/assets/cat-autres.jpg";

const IMAGES: Record<string, string> = { fleurs, chocolats, parfums, peluches, gateaux, bijoux, autres };

/** Horizontal, swipeable category rail with real photos and a gentle auto-scroll that pauses on interaction. */
export function CategoryRail({ categories, active, showAll, search = {} }: {
  categories: Category[]; active?: string | undefined; showAll?: boolean; search?: Record<string, unknown>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pause = () => { pausedUntil.current = Date.now() + 6000; };
    el.addEventListener("pointerdown", pause);
    el.addEventListener("wheel", pause, { passive: true });
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("mouseenter", pause);
    const id = window.setInterval(() => {
      if (Date.now() < pausedUntil.current || el.scrollWidth <= el.clientWidth + 4) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + 112, behavior: "smooth" });
    }, 3500);
    return () => { window.clearInterval(id); el.removeEventListener("pointerdown", pause); el.removeEventListener("wheel", pause); el.removeEventListener("touchstart", pause); el.removeEventListener("mouseenter", pause); };
  }, []);

  const item = (isActive: boolean) =>
    `group flex w-[92px] shrink-0 snap-start flex-col items-center gap-2 text-center transition active:scale-95 ${isActive ? "text-accent" : "text-foreground"}`;
  const ring = (isActive: boolean) =>
    `relative h-[80px] w-[80px] overflow-hidden rounded-[1.4rem] border-2 shadow-card transition duration-300 ${isActive ? "border-primary shadow-[var(--shadow-glow)]" : "border-primary/15 group-hover:border-primary/50"}`;

  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto scroll-smooth px-4 py-2" aria-label="Catégories">
      {showAll && (
        <Link to="/boutique" search={{ ...search, categorie: undefined }} className={item(!active)}>
          <span className={`${ring(!active)} grid place-items-center bg-rose-gradient font-display text-lg text-primary-foreground`}>Tout</span>
          <span className="text-xs font-semibold">Tout voir</span>
        </Link>
      )}
      {categories.map((c) => {
        const isActive = active === c.slug;
        const img = IMAGES[c.slug];
        return (
          <Link key={c.id} to="/boutique" search={{ ...search, categorie: c.slug }} className={item(isActive)} aria-current={isActive ? "page" : undefined}>
            <span className={ring(isActive)}>
              {img ? <img src={img} alt="" loading="lazy" decoding="async" width={80} height={80} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                : <span className="grid h-full w-full place-items-center bg-secondary text-3xl">{c.emoji ?? "🎁"}</span>}
            </span>
            <span className="line-clamp-1 text-xs font-semibold">{c.name}</span>
          </Link>
        );
      })}
    </div>
  );
}
