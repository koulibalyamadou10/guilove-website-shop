import { CategoryRail } from "@/components/CategoryRail";
import { HowItWorks } from "@/components/HowItWorks";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Gift, Music2 } from "lucide-react";
import coverAsset from "@/assets/guilove-cover-notext.png.asset.json";
import logoAsset from "@/assets/guilove-shop-logo.png.asset.json";
import { SiteHeader } from "@/components/SiteHeader";
import { ProductCard } from "@/components/ProductCard";
import { ProductMarquee } from "@/components/ProductMarquee";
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
  const inStock = all.filter((p) => available(p) > 0).slice(0, 8);

  const Row = ({ title, items, marquee }: { title: string; items: typeof all; marquee?: boolean }) =>
    items.length ? (
      <section className="mx-auto max-w-6xl overflow-hidden px-4 py-10">
        <div className="mb-5 flex items-end justify-between">
          <h2 className="text-2xl sm:text-3xl">{title}</h2>
          <Link to="/boutique" className="flex items-center gap-1 text-sm font-medium text-accent">Tout voir <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {marquee ? <ProductMarquee items={items} catById={catById} /> : (
        <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
          {items.map((p) => <ProductCard key={p.id} product={p} category={catById.get(p.category_id)} />)}
        </div>)}
      </section>
    ) : null;

  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <section className="theme-dark relative overflow-hidden">
        <img src={coverAsset.url} alt="" aria-hidden fetchPriority="high"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center blur-[1px]" />
        <div className="pointer-events-none absolute inset-0 bg-background/25" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 text-center [text-shadow:0_2px_12px_rgb(0_0_0/0.75)] sm:pb-24 sm:pt-16">
          <img src={logoAsset.url} alt="GuiLove.shop" width={96} height={96} className="fade-up mx-auto h-20 w-20 rounded-3xl shadow-[var(--shadow-glow)] sm:h-24 sm:w-24" />
          <p className="mt-5 text-xs uppercase tracking-[0.3em] text-accent">GuiLove.shop</p>
          <h1 className="fade-up mx-auto mt-4 max-w-2xl text-4xl leading-tight sm:text-6xl">
            Offrez plus qu’un cadeau, <em className="text-primary">offrez une émotion.</em>
          </h1>
          <p className="mx-auto mt-5 max-w-md text-muted-foreground">
            Composez jusqu’à 5 articles, programmez la livraison et laissez GuiLove Team créer la surprise.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-5">
          <Link to="/boutique" data-testid="compose-cta"
            className="group inline-flex items-center gap-4 rounded-full bg-rose-gradient py-3 pl-3 pr-7 text-left text-primary-foreground shadow-[var(--shadow-glow)] transition duration-300 [text-shadow:none] hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.97]">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-primary-foreground/20 transition group-hover:rotate-[-8deg]"><Gift className="h-5 w-5" /></span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-bold">Composer un cadeau</span>
              <span className="text-xs opacity-85">Créez une attention unique</span>
            </span>
          </Link>
          <Link to="/musique" data-testid="music-cta"
            className="group relative inline-flex items-center gap-2 rounded-full border border-primary/50 bg-gradient-to-r from-primary/15 via-background/30 to-accent/15 px-6 py-3 text-sm font-semibold text-foreground shadow-[0_0_24px_-6px_var(--color-primary)] ring-1 ring-inset ring-foreground/10 backdrop-blur-md transition duration-300 [text-shadow:none] hover:-translate-y-0.5 hover:border-primary hover:shadow-[0_0_32px_-4px_var(--color-primary)] active:scale-[0.97]">
            <span className="absolute -top-2.5 right-5 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-foreground shadow-md">✦ Nouveauté</span>
            <Music2 className="h-4 w-4 shrink-0 text-accent transition group-hover:rotate-12" /> Créer une musique personnalisée à 45 000 FG
          </Link>
          </div>
        </div>
      </section>

      <HowItWorks />


      <section className="mx-auto max-w-6xl px-4">
        <h2 className="mb-1 mt-2 text-xl">Catégories</h2>
        <CategoryRail categories={cats.data ?? []} />
      </section>

      {products.isLoading && (
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-10 md:grid-cols-4" aria-label="Chargement">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-3xl bg-card" />)}
        </div>
      )}
      <Row title="Cadeaux populaires" items={popular} />
      <Row title="Nouveautés" items={all.slice(0, 10)} marquee />
      <Row title="Articles disponibles" items={inStock} />
    </div>
  );
}
