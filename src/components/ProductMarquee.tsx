import { useEffect, useRef } from "react";
import type { Category, Product } from "@/lib/catalog";
import { ProductCard } from "@/components/ProductCard";

/** Single-row product carousel: slow continuous auto-scroll, swipeable, seamless loop (items duplicated). */
export function ProductMarquee({ items, catById }: { items: Product[]; catById: Map<string, Category> }) {
  const ref = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);
  const loop = items.length > 1;

  useEffect(() => {
    const el = ref.current;
    if (!el || !loop || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pause = () => { pausedUntil.current = Date.now() + 4000; };
    const evs = ["pointerdown", "touchstart", "wheel", "mouseenter"] as const;
    evs.forEach((e) => el.addEventListener(e, pause, { passive: true }));
    let raf = 0, last = performance.now(), acc = el.scrollLeft;
    const tick = (t: number) => {
      const dt = Math.min(64, t - last); last = t;
      const half = el.scrollWidth / 2;
      if (Date.now() >= pausedUntil.current && !document.hidden) {
        acc += dt * 0.03; // ~30px/s
        if (acc >= half) acc -= half;
        el.scrollLeft = acc;
      } else {
        acc = el.scrollLeft;
        if (acc >= half) { acc -= half; el.scrollLeft = acc; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); evs.forEach((e) => el.removeEventListener(e, pause)); };
  }, [loop, items.length]);

  const list = loop ? [...items, ...items] : items;
  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2" aria-label="Nouveautés">
      {list.map((p, i) => (
        <div key={p.id + "-" + i} className="w-[58%] shrink-0 sm:w-[40%] md:w-[calc(25%-12px)]" aria-hidden={i >= items.length || undefined}>
          <ProductCard product={p} category={catById.get(p.category_id)} />
        </div>
      ))}
    </div>
  );
}
