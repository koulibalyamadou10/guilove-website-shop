import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GuiLove Gifts — Offrez plus qu’un cadeau, offrez une émotion" },
      { name: "description", content: "Boutique de cadeaux romantiques à Conakry : fleurs, chocolats, parfums, bijoux et livraison surprise." },
      { property: "og:title", content: "GuiLove Gifts" },
      { property: "og:description", content: "Offrez plus qu’un cadeau, offrez une émotion." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const qc = useQueryClient();
  // Realtime: availability updates instantly when stock changes
  useEffect(() => {
    const ch = supabase
      .channel("products-stock")
      .on("postgres_changes", { event: "*", schema: "public", table: "gift_products" }, () =>
        qc.invalidateQueries({ queryKey: ["products"] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);
  const cats = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await supabase.from("gift_categories").select("id,slug,name,emoji").order("sort_order")).data ?? [],
  });
  const products = useQuery({
    queryKey: ["products", "home"],
    queryFn: async () =>
      (await supabase
        .from("gift_products")
        .select("id,name,price_gnf,stock_physical,stock_reserved,category_id,is_featured")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(12)).data ?? [],
  });
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <section className="mx-auto max-w-6xl px-4 pb-10 pt-14 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-accent">GuiLove.shop</p>
        <h1 className="mx-auto mt-4 max-w-2xl text-4xl leading-tight sm:text-6xl">
          Offrez plus qu’un cadeau, <em className="text-primary">offrez une émotion.</em>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-muted-foreground">
          Composez jusqu’à 5 articles, programmez la livraison et laissez GuiLove Team créer la surprise.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="flex gap-3 overflow-x-auto pb-2">
          {(cats.data ?? []).map((c) => (
            <div key={c.id} className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm">
              <span>{c.emoji}</span>{c.name}
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <h2 className="mb-5 text-2xl">Articles disponibles</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {(products.data ?? []).map((p) => {
            const available = p.stock_physical - p.stock_reserved;
            const cat = catById.get(p.category_id);
            return (
              <article key={p.id} data-product={p.name} className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="grid aspect-square place-items-center bg-secondary text-5xl">{cat?.emoji ?? "🎁"}</div>
                <div className="space-y-1 p-3">
                  <h3 className="font-sans text-sm font-semibold">{p.name}</h3>
                  <p className="text-sm text-accent">{formatGNF(p.price_gnf)}</p>
                  {available <= 0 ? (
                    <Badge variant="destructive">Rupture de stock</Badge>
                  ) : (
                    <p className="text-xs text-muted-foreground">{available} en stock</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
