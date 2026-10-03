import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatGNF } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/produits/")({ component: Page });

export const PRODUCT_STATUS: Record<string, string> = { draft: "Brouillon", published: "Publié", archived: "Archivé" };

function Page() {
  const [status, setStatus] = useState("");
  const q = useQuery({
    queryKey: ["admin-products", status],
    queryFn: async () => {
      let r = supabase.from("gift_products").select("id, name, price_gnf, status, stock_physical, stock_reserved, low_stock_threshold, images, thumbnails, main_image_index, is_demo, gift_categories(name)").order("updated_at", { ascending: false });
      if (status) r = r.eq("status", status as never);
      const { data, error } = await r.limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl">Produits</h1>
        <div className="flex gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
            <option value="">Tous</option>{Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <Button asChild size="sm"><Link to="/admin/produits/$id" params={{ id: "nouveau" }}>+ Nouveau produit</Link></Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(q.data ?? []).map((p) => {
          const avail = p.stock_physical - p.stock_reserved;
          return (
            <Link key={p.id} to="/admin/produits/$id" params={{ id: p.id }} className="flex gap-3 rounded-2xl border border-border bg-card p-3 hover:border-primary">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-secondary">{p.images[0] && <img src={p.thumbnails?.[p.main_image_index] || p.images[p.main_image_index] || p.images[0]} alt="" loading="lazy" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="text-muted-foreground">{p.gift_categories?.name} · {formatGNF(p.price_gnf)}</p>
                <p className="text-xs">
                  <span className="text-accent">{PRODUCT_STATUS[p.status]}</span>
                  {" · "}<span className={avail <= 0 ? "text-destructive" : avail <= p.low_stock_threshold ? "text-warning" : "text-muted-foreground"}>{avail <= 0 ? "Rupture" : `${avail} dispo`}</span>
                  {p.is_demo && " · démo"}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
