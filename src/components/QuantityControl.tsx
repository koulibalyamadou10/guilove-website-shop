import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { haptic } from "@/lib/haptics";
import { useCart } from "@/lib/cart";

/** Card-level selector, always reading the cart so every view stays in sync. */
export function QuantityControl({ productId, productName, avail }: { productId: string; productName: string; avail: number }) {
  const cart = useCart();
  const qty = cart.lines.find((l) => l.product_id === productId)?.quantity ?? 0;
  const out = avail <= 0;
  const atMax = qty >= avail;

  function change(next: number) {
    const err = cart.setQty(productId, next, avail);
    if (err) { haptic("error"); toast.error(err); } else haptic(next > qty ? "success" : "light");
  }
  const btn = "grid h-8 w-8 place-items-center rounded-full transition-all duration-150 active:scale-90 disabled:opacity-40 disabled:active:scale-100";

  if (qty === 0) {
    return (
      <button type="button" disabled={out} aria-label={`Ajouter ${productName} au panier`} onClick={() => change(1)}
        className={`${btn} shrink-0 bg-primary text-primary-foreground shadow-sm`}>
        <Plus className="h-4 w-4" />
      </button>
    );
  }
  return (
    <div className="scale-in-soft flex shrink-0 items-center gap-0.5 rounded-full border border-success/50 bg-success/10 p-0.5" data-testid="qty-control">
      <button type="button" aria-label={`Retirer un ${productName}`} onClick={() => change(qty - 1)} className={`${btn} text-success hover:bg-success/15`}>
        <Minus className="h-4 w-4" />
      </button>
      <span key={qty} className="pop min-w-5 text-center text-sm font-bold tabular-nums text-success" aria-live="polite">{qty}</span>
      <button type="button" disabled={atMax} aria-label={`Ajouter un ${productName}`} onClick={() => change(qty + 1)} className={`${btn} bg-success text-success-foreground`}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
