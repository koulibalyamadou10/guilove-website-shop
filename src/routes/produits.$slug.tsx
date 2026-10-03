import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { haptic } from "@/lib/haptics";
import { ChevronLeft, ShoppingBag } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductVisual } from "@/components/ProductCard";
import { GalleryLightbox, Slider } from "@/components/ProductGallery";
import { QuantityControl } from "@/components/QuantityControl";
import { StockBadge } from "@/components/StockBadge";
import { Button } from "@/components/ui/button";
import { available, mainIndex, categoriesQuery, productBySlugQuery, useLiveStock } from "@/lib/catalog";
import { useCart, MAX_ITEMS } from "@/lib/cart";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/produits/$slug")({
  head: () => ({
    meta: [
      { title: "Cadeau — GuiLove Gifts" },
      { name: "description", content: "Détail du cadeau, prix en GNF et disponibilité en temps réel." },
      { property: "og:title", content: "Cadeau — GuiLove Gifts" },
      { property: "og:description", content: "Offrez plus qu’un cadeau, offrez une émotion." },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProductPage,
});

function ProductPage() {
  useLiveStock();
  const { slug } = Route.useParams();
  const { data: p, isLoading } = useQuery(productBySlugQuery(slug));
  const cats = useQuery(categoriesQuery);
  const cart = useCart();
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const mainI = p ? mainIndex(p) : 0;
  useEffect(() => { setIdx(mainI); }, [p?.id, mainI]);

  if (isLoading) return <div className="min-h-screen"><SiteHeader /><p className="p-10 text-center text-muted-foreground">Chargement…</p></div>;
  if (!p)
    return (
      <div className="min-h-screen"><SiteHeader />
        <div className="p-10 text-center"><p className="text-muted-foreground">Cet article n’est pas disponible.</p>
          <Link to="/boutique" className="mt-4 inline-block text-accent">Retour à la boutique</Link></div>
      </div>
    );

  const cat = cats.data?.find((c) => c.id === p.category_id);
  const avail = available(p);
  const inCart = cart.lines.find((l) => l.product_id === p.id)?.quantity ?? 0;
  const imgs = p.images;

  return (
    <div className="min-h-screen pb-28 md:pb-16">
      <SiteHeader />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-4 md:grid-cols-2 md:gap-10 md:pt-8">
        <div>
          <Link to="/boutique" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground"><ChevronLeft className="h-4 w-4" /> Boutique</Link>
          <div className="aspect-square overflow-hidden rounded-3xl border border-border">
            {imgs.length ? (
              <Slider images={imgs} alt={p.name} index={idx} onIndex={setIdx} onImageClick={() => setOpen(true)} className="h-full w-full" />
            ) : (
              <ProductVisual product={p} emoji={cat?.emoji} className="text-8xl" />
            )}
          </div>
          {imgs.length > 0 && <GalleryLightbox images={imgs} alt={p.name} open={open} onOpenChange={setOpen} start={idx} />}
          {imgs.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {imgs.map((src, i) => (
                <button key={src + i} onClick={() => setIdx(i)} aria-label={`Photo ${i + 1}`}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${i === idx ? "border-primary" : "border-transparent"}`}>
                  <img src={p.thumbnails?.[i] || src} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="md:pt-10">
          {cat && <p className="text-xs uppercase tracking-widest text-accent">{cat.emoji} {cat.name}</p>}
          <h1 className="mt-2 text-3xl sm:text-4xl">{p.name}</h1>
          <p className="mt-3 text-2xl font-semibold text-accent">{formatGNF(p.price_gnf)}</p>
          <div className="mt-2"><StockBadge product={p} /></div>
          <p className="mt-6 whitespace-pre-line leading-relaxed text-muted-foreground">{p.description}</p>
          <p className="mt-4 text-xs text-muted-foreground">Maximum {MAX_ITEMS} articles par commande.</p>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 p-3 backdrop-blur md:static md:mx-auto md:mt-6 md:max-w-6xl md:border-0 md:bg-transparent md:px-4">
        {inCart > 0 ? (
          <div className="flex items-center gap-3 md:ml-auto md:w-1/2">
            <div className="flex flex-1 items-center justify-between rounded-full border border-success/50 bg-success/10 px-4 py-2">
              <span className="text-sm text-success">Dans votre panier</span>
              <QuantityControl productId={p.id} productName={p.name} avail={avail} />
            </div>
            <Link to="/panier" className="pressable rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Panier →</Link>
          </div>
        ) : (
          <Button
            size="lg"
            className="w-full md:ml-auto md:block md:w-1/2"
            disabled={avail <= 0}
            onClick={() => {
              const err = cart.add(p.id, avail);
              if (err) { haptic("error"); toast.error(err); } else { haptic("success"); toast.success("Ajouté au panier ✓"); }
            }}
          >
            <ShoppingBag className="mr-2 inline h-4 w-4" />
            {avail <= 0 ? "Rupture de stock" : "Ajouter au panier"}
          </Button>
        )}
      </div>
    </div>
  );
}
