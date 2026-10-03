import { available, type Product } from "@/lib/catalog";

export function StockBadge({ product }: { product: Product }) {
  const a = available(product);
  if (a <= 0)
    return <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground">Rupture de stock</span>;
  if (a <= product.low_stock_threshold)
    return <span className="text-[11px] font-semibold text-warning">Plus que {a} !</span>;
  return <span className="text-[11px] text-muted-foreground">{a} en stock</span>;
}
