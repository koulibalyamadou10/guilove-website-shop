import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductVisual } from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { available, categoriesQuery, productsQuery, useLiveStock } from "@/lib/catalog";
import { useCart, MAX_ITEMS } from "@/lib/cart";
import { formatGNF } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { ConfirmSheet } from "@/components/ConfirmSheet";

export const Route = createFileRoute("/panier")({
  head: () => ({
    meta: [
      { title: "Mon panier — GuiLove Gifts" },
      { name: "description", content: "Vérifiez les cadeaux de votre panier avant de continuer." },
      { property: "og:title", content: "Mon panier — GuiLove Gifts" },
      { property: "og:description", content: "Jusqu’à 5 articles par commande." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CartPage,
});

type CheckResult = { ok: boolean; max_ok: boolean; items: { product_id: string; requested: number; available: number; ok: boolean }[] };

function CartPage() {
  useLiveStock();
  const cart = useCart();
  const navigate = useNavigate();
  const products = useQuery(productsQuery);
  const cats = useQuery(categoriesQuery);
  const [checking, setChecking] = useState(false);
  const [verified, setVerified] = useState(false);
  const [toRemove, setToRemove] = useState<{ id: string; name: string } | null>(null);
  const byId = new Map((products.data ?? []).map((p) => [p.id, p]));
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));

  const rows = cart.lines.map((l) => ({ line: l, p: byId.get(l.product_id) }));
  const problems = rows.filter(({ line, p }) => !p || available(p) < line.quantity);
  const total = rows.reduce((s, { line, p }) => s + (p ? p.price_gnf * line.quantity : 0), 0);

  async function verify(): Promise<void> {
    setChecking(true);
    setVerified(false);
    const { data, error } = await supabase.rpc("gift_check_cart", { _items: cart.lines });
    setChecking(false);
    if (error) { toast.error("Vérification impossible, réessayez."); return; }
    const r = data as unknown as CheckResult;
    if (!r.max_ok) { toast.error(`Maximum ${MAX_ITEMS} articles par commande.`); return; }
    if (!r.ok) { toast.error("Cet article n’est plus disponible dans la quantité demandée. Veuillez modifier votre panier."); return; }
    setVerified(true);
    navigate({ to: "/commande", search: { etape: 2 } });
    return;
  }

  return (
    <div className="min-h-screen pb-40">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Étape 1/6</p>
        <h1 className="mt-1 text-3xl">Mon panier</h1>
        <p className="mt-1 text-sm text-muted-foreground"><span data-testid="cart-total-qty">{cart.count}</span>/{MAX_ITEMS} articles</p>

        {cart.lines.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-muted-foreground">Votre panier est vide.</p>
            <Button asChild className="mt-4"><Link to="/boutique">Découvrir les cadeaux</Link></Button>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {rows.map(({ line, p }) => {
              if (!p)
                return (
                  <li key={line.product_id} className="flex items-center justify-between rounded-2xl border border-destructive/60 bg-card p-3 text-sm">
                    Article retiré de la boutique
                    <Button variant="ghost" size="icon" onClick={() => cart.remove(line.product_id)} aria-label="Supprimer"><Trash2 className="h-4 w-4" /></Button>
                  </li>
                );
              const a = available(p);
              const short = a < line.quantity;
              const change = (q: number) => {
                const err = cart.setQty(p.id, q, a);
                if (err) { haptic("error"); toast.error(err); } else haptic("tap");
                setVerified(false);
              };
              return (
                <li key={p.id} data-line={p.name} className={`flex gap-3 rounded-2xl border bg-card p-3 ${short ? "border-destructive/70" : "border-border"}`}>
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl"><ProductVisual product={p} emoji={catById.get(p.category_id)?.emoji} className="text-3xl" /></div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Link to="/produits/$slug" params={{ slug: p.slug }} className="truncate text-sm font-semibold">{p.name}</Link>
                      <button onClick={() => { haptic("tap"); setToRemove({ id: p.id, name: p.name }); }} aria-label={`Supprimer ${p.name}`} className="pressable -m-2 grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <p className="text-xs text-muted-foreground">{formatGNF(p.price_gnf)} · {a} disponible(s)</p>
                    {short && <p className="text-xs text-destructive">Cet article n’est plus disponible dans la quantité demandée.</p>}
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-full border border-border">
                        <button className="pressable grid h-10 w-10 place-items-center rounded-full hover:bg-secondary disabled:opacity-30" disabled={line.quantity <= 1} onClick={() => change(line.quantity - 1)} aria-label="Diminuer"><Minus className="h-3.5 w-3.5" /></button>
                        <span key={line.quantity} className="pop w-6 text-center text-sm font-semibold" data-testid="qty">{line.quantity}</span>
                        <button className="pressable grid h-10 w-10 place-items-center rounded-full hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-30" disabled={line.quantity >= a || cart.count >= MAX_ITEMS} onClick={() => change(line.quantity + 1)} aria-label="Augmenter"><Plus className="h-3.5 w-3.5" /></button>
                      </div>
                      <span className="text-sm font-semibold">{formatGNF(p.price_gnf * line.quantity)}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {cart.lines.length > 0 && (
          <Link to="/boutique" className="mt-4 inline-block text-sm text-accent">+ Ajouter d’autres articles</Link>
        )}
      </div>

      {cart.lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 backdrop-blur">
          <div className="mx-auto max-w-2xl space-y-3 p-4">
            {verified && (
              <p className="flex items-center gap-2 rounded-xl bg-success/15 p-3 text-sm text-success" data-testid="verified">
                <CheckCircle2 className="h-4 w-4" /> Stock vérifié.
              </p>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Total provisoire (hors livraison)</span>
              <span key={total} className="fade-up text-xl font-bold text-accent" data-testid="cart-total">{formatGNF(total)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="lg" asChild className="w-[34%]"><Link to="/boutique">← Retour</Link></Button>
              <Button size="lg" className="flex-1" disabled={problems.length > 0 || checking} onClick={verify}>
                {checking ? <><Loader2 className="animate-spin" /> Vérification…</> : "Continuer →"}
              </Button>
            </div>
          </div>
        </div>
      )}
      <ConfirmSheet open={!!toRemove} onOpenChange={(o) => !o && setToRemove(null)} danger
        title="Retirer cet article ?" description={toRemove?.name} confirmLabel="Retirer du panier"
        onConfirm={() => { if (toRemove) { cart.remove(toRemove.id); setVerified(false); } }} />
    </div>
  );
}
