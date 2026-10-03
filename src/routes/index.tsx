import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import coverAsset from "@/assets/guilove-cover.png.asset.json";
import logoAsset from "@/assets/guilove-shop-logo.png.asset.json";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { available, categoriesQuery, productsQuery, useLiveStock } from "@/lib/catalog";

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
  useLiveStock();
  const cats = useQuery(categoriesQuery);
  const products = useQuery(productsQuery);
  const catById = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const all = products.data ?? [];
  const popular = all.filter((p) => p.is_featured).slice(0, 4);
  const newest = all.slice(0, 4);
  const inStock = all.filter((p) => available(p) > 0).slice(0, 8);

  const Row = ({ title, items }: { title: string; items: typeof all }) =>
    items.length ? (
      <section className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl">{title}</h2>
          <Link to="/boutique" className="flex items-center gap-1 text-sm text-accent">Tout voir <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {items.map((p) => <ProductCard key={p.id} product={p} category={catById.get(p.category_id)} />)}
        </div>
      </section>
    ) : null;

  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <section className="relative overflow-hidden">
        <img src={coverAsset.url} alt="" aria-hidden fetchPriority="high"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-[center_80%] opacity-45 blur-[6px]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/70 via-background/60 to-background" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,var(--background)_85%)] opacity-70" />
        <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-10 text-center sm:pb-20 sm:pt-16">
          <img src={logoAsset.url} alt="GuiLove.shop" width={96} height={96} className="mx-auto h-20 w-20 rounded-3xl shadow-[var(--shadow-glow)] sm:h-24 sm:w-24" />
          <p className="mt-5 text-xs uppercase tracking-[0.3em] text-accent">GuiLove.shop</p>
          <h1 className="mx-auto mt-4 max-w-2xl text-4xl leading-tight sm:text-6xl">
            Offrez plus qu’un cadeau, <em className="text-primary">offrez une émotion.</em>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-muted-foreground">
            Composez jusqu’à 5 articles, programmez la livraison et laissez GuiLove Team créer la surprise.
          </p>
          <Link to="/boutique" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-glow)]">
            Composer mon cadeau <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          {(cats.data ?? []).map((c) => (
            <Link key={c.id} to="/boutique" search={{ categorie: c.slug }} className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm hover:border-primary">
              <span aria-hidden>{c.emoji}</span>{c.name}
            </Link>
          ))}
        </div>
      </section>

      {products.isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Chargement…</p>}
      <Row title="Cadeaux populaires" items={popular} />
      <Row title="Nouveautés" items={newest} />
      <Row title="Articles disponibles" items={inStock} />
    </div>
  );
}
