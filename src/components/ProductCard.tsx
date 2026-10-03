import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { haptic } from "@/lib/haptics";
import { Plus } from "lucide-react";
import { available, type Category, type Product } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { formatGNF } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StockBadge } from "@/components/StockBadge";

export function ProductVisual({ product, emoji, className = "" }: { product: Product; emoji?: string | null | undefined; className?: string }) {
  const img = product.thumbnails?.[0] || product.images[0];
  return img ? (
    <img src={img} alt={product.name} loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-gradient-to-br from-secondary to-muted text-5xl ${className}`} aria-hidden>
      {emoji ?? "🎁"}
    </div>
  );
}

export function ProductCard({ product, category }: { product: Product; category?: Category | undefined }) {
  const cart = useCart();
  const avail = available(product);
  return (
    <article data-product={product.name} className="fade-up group flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-card transition duration-300 hover:-translate-y-0.5 hover:border-primary/40 active:scale-[0.98]">
      <Link to="/produits/$slug" params={{ slug: product.slug }} className="relative block aspect-square overflow-hidden">
        <ProductVisual product={product} emoji={category?.emoji} className="transition duration-500 group-hover:scale-105" />
        {product.is_featured && (
          <span className="absolute left-2 top-2 rounded-full bg-background/80 px-2 py-0.5 text-[10px] uppercase tracking-wider text-accent backdrop-blur">Populaire</span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        {category && <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{category.name}</p>}
        <Link to="/produits/$slug" params={{ slug: product.slug }} className="text-sm font-semibold leading-snug hover:text-accent">
          {product.name}
        </Link>
        <p className="text-base font-bold text-accent">{formatGNF(product.price_gnf)}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <StockBadge product={product} />
          <Button
            size="icon"
            className="h-8 w-8 shrink-0 rounded-full"
            disabled={avail <= 0}
            aria-label={`Ajouter ${product.name} au panier`}
            onClick={() => {
              const err = cart.add(product.id, avail);
              if (err) { haptic("error"); toast.error(err); } else { haptic("success"); toast.success("Ajouté au panier ✓"); }
            }}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </article>
  );
}
