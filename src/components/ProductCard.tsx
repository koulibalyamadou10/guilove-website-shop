import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Images } from "lucide-react";
import { available, mainIndex, type Category, type Product } from "@/lib/catalog";
import { formatGNF } from "@/lib/format";
import { StockBadge } from "@/components/StockBadge";
import { QuantityControl } from "@/components/QuantityControl";
import { GalleryLightbox, Slider } from "@/components/ProductGallery";

export function ProductVisual({ product, emoji, className = "" }: { product: Product; emoji?: string | null | undefined; className?: string }) {
  const m = mainIndex(product);
  const img = product.thumbnails?.[m] || product.images[m];
  return img ? (
    <img src={img} alt={product.name} loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-gradient-to-br from-secondary to-muted text-5xl ${className}`} aria-hidden>
      {emoji ?? "🎁"}
    </div>
  );
}

export function ProductCard({ product, category }: { product: Product; category?: Category | undefined }) {
  const avail = available(product);
  const [open, setOpen] = useState(false);
  const imgs = product.images;
  const m = mainIndex(product);
  // Main photo first, then the rest in gallery order (thumbnails for cards).
  const cardImgs = imgs.map((_, i) => { const j = (m + i) % imgs.length; return product.thumbnails?.[j] || imgs[j]!; });
  const [idx, setIdx] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el || imgs.length < 2) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { threshold: 0.4 });
    io.observe(el); return () => io.disconnect();
  }, [imgs.length]);
  return (
    <article data-product={product.name} className="fade-up group flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-card transition duration-300 hover:-translate-y-0.5 hover:border-primary/40">
      <div ref={box} className="relative aspect-square overflow-hidden">
        {imgs.length > 1 ? (
          <Slider images={cardImgs} alt={product.name} index={idx} onIndex={setIdx} onImageClick={() => setOpen(true)} running={visible} arrows={false} className="h-full w-full" />
        ) : (
          <button type="button" onClick={() => imgs.length && setOpen(true)} aria-label={`Voir les photos de ${product.name}`} className="block h-full w-full">
            <ProductVisual product={product} emoji={category?.emoji} className="transition duration-500 group-hover:scale-105" />
          </button>
        )}
        {product.is_featured && (
          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-background/80 px-2 py-0.5 text-[10px] uppercase tracking-wider text-accent backdrop-blur">Populaire</span>
        )}
        {imgs.length > 1 && (
          <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded-full bg-background/75 px-2 py-0.5 text-[10px] backdrop-blur"><Images className="h-3 w-3" /> {imgs.length}</span>
        )}
      </div>
      {imgs.length > 0 && <GalleryLightbox images={imgs} alt={product.name} open={open} onOpenChange={setOpen} start={(m + idx) % Math.max(1, imgs.length)} />}
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        {category && <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{category.name}</p>}
        <Link to="/produits/$slug" params={{ slug: product.slug }} className="text-sm font-semibold leading-snug hover:text-accent">
          {product.name}
        </Link>
        <p className="text-base font-bold text-accent">{formatGNF(product.price_gnf)}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <StockBadge product={product} />
          <QuantityControl productId={product.id} productName={product.name} avail={avail} />
        </div>
      </div>
    </article>
  );
}
