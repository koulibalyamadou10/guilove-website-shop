import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { available, categoriesQuery, productsQuery, useLiveStock } from "@/lib/catalog";

const searchSchema = z.object({
  categorie: z.string().optional(),
  tri: z.enum(["recent", "prix-asc", "prix-desc"]).optional(),
  dispo: z.boolean().optional(),
  q: z.string().optional(),
});

export const Route = createFileRoute("/boutique")({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "Boutique — GuiLove Gifts" },
      { name: "description", content: "Fleurs, chocolats, parfums, peluches, gâteaux et bijoux à offrir à Conakry." },
      { property: "og:title", content: "Boutique — GuiLove Gifts" },
      { property: "og:description", content: "Choisissez jusqu’à 5 cadeaux et composez votre surprise." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Shop,
});

function Shop() {
  useLiveStock();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/boutique" });
  const cats = useQuery(categoriesQuery);
  const products = useQuery(productsQuery);
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const activeCat = cats.data?.find((c) => c.slug === search.categorie);

  let list = (products.data ?? []).filter((p) => catById.has(p.category_id));
  if (activeCat) list = list.filter((p) => p.category_id === activeCat.id);
  if (search.dispo) list = list.filter((p) => available(p) > 0);
  if (search.q) {
    const q = search.q.toLowerCase();
    list = list.filter((p) => p.name.toLowerCase().includes(q));
  }
  if (search.tri === "prix-asc") list = [...list].sort((a, b) => a.price_gnf - b.price_gnf);
  if (search.tri === "prix-desc") list = [...list].sort((a, b) => b.price_gnf - a.price_gnf);

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-sm transition ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary"}`;

  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <div className="mx-auto max-w-6xl px-4 pt-6">
        <h1 className="text-3xl">{activeCat ? activeCat.name : "Boutique"}</h1>

        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2">
          <Link to="/boutique" search={{ ...search, categorie: undefined }} className={chip(!activeCat)}>Tout</Link>
          {(cats.data ?? []).map((c) => (
            <Link key={c.id} to="/boutique" search={{ ...search, categorie: c.slug }} className={chip(activeCat?.id === c.id)}>
              {c.emoji} {c.name}
            </Link>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Input
            placeholder="Rechercher un cadeau…"
            defaultValue={search.q}
            onChange={(e) => navigate({ search: { ...search, q: e.target.value || undefined }, replace: true })}
            className="h-9 max-w-xs"
            aria-label="Rechercher"
          />
          <select
            aria-label="Trier"
            value={search.tri ?? "recent"}
            onChange={(e) => navigate({ search: { ...search, tri: e.target.value as "recent" }, replace: true })}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="recent">Plus récents</option>
            <option value="prix-asc">Prix croissant</option>
            <option value="prix-desc">Prix décroissant</option>
          </select>
          <div className="flex items-center gap-2">
            <Switch id="dispo" checked={!!search.dispo} onCheckedChange={(v) => navigate({ search: { ...search, dispo: v || undefined }, replace: true })} />
            <Label htmlFor="dispo" className="text-sm">Disponibles uniquement</Label>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">{list.length} article(s)</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {list.map((p) => <ProductCard key={p.id} product={p} category={catById.get(p.category_id)} />)}
        </div>
        {!products.isLoading && list.length === 0 && (
          <p className="py-16 text-center text-muted-foreground">Aucun article ne correspond à ces filtres.</p>
        )}
      </div>
    </div>
  );
}
