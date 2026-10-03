import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Loader2, Plus, Star, Trash2 } from "lucide-react";

const photoBtn = "grid h-10 place-items-center text-muted-foreground transition hover:bg-secondary hover:text-foreground active:scale-90 disabled:opacity-30";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProductCard } from "@/components/ProductCard";
import { deleteProductImage, errMsg, uploadProductImage } from "@/lib/admin";
import { formatGNF } from "@/lib/format";
import type { Product } from "@/lib/catalog";
import { PRODUCT_STATUS } from "./produits.index";

export const Route = createFileRoute("/_authenticated/admin/produits/$id")({ component: Page });

type Form = { name: string; slug: string; category_id: string; description: string; price_gnf: number; stock_physical: number; low_stock_threshold: number; images: string[]; thumbnails: string[]; main: number; is_featured: boolean; status: string };
const EMPTY: Form = { name: "", slug: "", category_id: "", description: "", price_gnf: 0, stock_physical: 0, low_stock_threshold: 2, images: [], thumbnails: [], main: 0, is_featured: false, status: "draft" };
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function Page() {
  const { id } = Route.useParams();
  const isNew = id === "nouveau";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [f, setF] = useState<Form>(EMPTY);
  const [stock, setStock] = useState({ physical: 0, reserved: 0 });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [pending, setPending] = useState(0);
  const cats = useQuery({ queryKey: ["admin-categories"], queryFn: async () => (await supabase.from("gift_categories").select("id, name, is_active").order("sort_order")).data ?? [] });
  const prod = useQuery({
    queryKey: ["admin-product", id], enabled: !isNew,
    queryFn: async () => (await supabase.from("gift_products").select("*").eq("id", id).maybeSingle()).data,
  });
  useEffect(() => {
    const p = prod.data;
    if (p) {
      setF({ name: p.name, slug: p.slug, category_id: p.category_id, description: p.description, price_gnf: p.price_gnf, stock_physical: p.stock_physical, low_stock_threshold: p.low_stock_threshold, images: p.images, thumbnails: p.thumbnails ?? [], main: p.main_image_index ?? 0, is_featured: p.is_featured, status: p.status });
      setStock({ physical: p.stock_physical, reserved: p.stock_reserved });
    }
  }, [prod.data]);

  function check(): string | null {
    if (f.name.trim().length < 2) return "Nom obligatoire.";
    if (!f.category_id) return "Choisissez une catégorie.";
    if (!Number.isInteger(f.price_gnf) || f.price_gnf <= 0) return "Prix invalide.";
    if (f.low_stock_threshold < 0) return "Seuil invalide.";
    return null;
  }
  async function save(status?: string) {
    const err = check();
    if (err && status !== "archived") { toast.error(err); return; }
    if (status === "published" && f.images.length === 0) { toast.error("Ajoutez au moins une photo avant de publier."); return; }
    setBusy(true);
    const row = { name: f.name.trim(), slug: f.slug || slugify(f.name), category_id: f.category_id, description: f.description, price_gnf: f.price_gnf,
      low_stock_threshold: f.low_stock_threshold, images: f.images, thumbnails: pad(f), main_image_index: f.images.length ? Math.min(f.main, f.images.length - 1) : 0, is_featured: f.is_featured, status: (status ?? f.status) as never, is_demo: false };
    const res = isNew
      ? await supabase.from("gift_products").insert({ ...row, stock_physical: Math.max(0, f.stock_physical) }).select("id").single()
      : await supabase.from("gift_products").update(row).eq("id", id).select("id").single();
    setBusy(false);
    if (res.error) { toast.error(res.error.code === "23505" ? "Ce lien (slug) existe déjà." : errMsg(res.error)); return; }
    toast.success(status === "published" ? "Produit publié" : status === "draft" ? "Enregistré en brouillon" : status === "archived" ? "Produit archivé" : "Produit enregistré");
    qc.invalidateQueries({ queryKey: ["admin-products"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    if (isNew) navigate({ to: "/admin/produits/$id", params: { id: res.data.id }, replace: true });
    else { setF((x) => ({ ...x, status: status ?? x.status })); prod.refetch(); }
  }
  async function addPhotos(files: FileList) {
    setBusy(true);
    try {
      const ups: { url: string; thumb: string }[] = [];
      for (const file of Array.from(files)) ups.push(await uploadProductImage(file));
      setF((x) => ({ ...x, images: [...x.images, ...ups.map((u) => u.url)], thumbnails: [...pad(x), ...ups.map((u) => u.thumb)] }));
      toast.success(`${ups.length} photo(s) ajoutée(s) — pensez à enregistrer`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  const pad = (x: Form) => x.images.map((u, i) => x.thumbnails[i] || u);
  const apply = (x: Form, fn: (a: [string, string][]) => [string, string][]) => {
    const pairs = fn(x.images.map((u, i) => [u, pad(x)[i]!] as [string, string]));
    return { ...x, images: pairs.map((p) => p[0]), thumbnails: pairs.map((p) => p[1]) };
  };
  const move = (i: number, d: number) => setF((x) => ({ ...apply(x, (a) => { const t = a[i]!; a[i] = a[i + d]!; a[i + d] = t; return a; }), main: x.main === i ? i + d : x.main === i + d ? i : x.main }));
  const makeMain = (i: number) => { setF((x) => ({ ...x, main: i })); toast.success("Photo principale choisie — pensez à enregistrer"); };
  const remove = async (i: number) => {
    const url = f.images[i];
    const wasMain = f.main === i;
    setF((x) => ({ ...apply(x, (a) => a.filter((_, j) => j !== i)), main: wasMain ? 0 : x.main > i ? x.main - 1 : x.main }));
    if (wasMain && f.images.length > 1) toast.info("La photo principale a été supprimée : la première photo restante devient la photo principale.");
    if (url?.includes("product-images")) await deleteProductImage(url!);
  };

  const previewProduct: Product = { id: "preview", name: f.name || "Nom du produit", slug: "preview", description: f.description, price_gnf: f.price_gnf, stock_physical: stock.physical || f.stock_physical, stock_reserved: stock.reserved, low_stock_threshold: f.low_stock_threshold, images: f.images, thumbnails: pad(f), main_image_index: f.main, is_featured: f.is_featured, category_id: f.category_id, created_at: "" };
  const field = "block text-sm";

  return (
    <div className="space-y-4">
      <Link to="/admin/produits" className="text-sm text-accent">← Produits</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl">{isNew ? "Nouveau produit" : f.name}</h1>
        {!isNew && <span className="rounded-full bg-secondary px-3 py-1 text-sm">{PRODUCT_STATUS[f.status]}</span>}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <label className={field}>Nom<Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={120} /></label>
          <label className={field}>Catégorie
            <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })} className="h-10 w-full rounded-lg border border-input bg-background px-2">
              <option value="">Choisir…</option>{(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? "" : " (désactivée)"}</option>)}
            </select>
          </label>
          <label className={field}>Description<Textarea rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className={field}>Prix (GNF)<Input type="number" min={1} value={f.price_gnf || ""} onChange={(e) => setF({ ...f, price_gnf: Math.round(Number(e.target.value)) })} /></label>
            <label className={field}>Seuil de stock faible<Input type="number" min={0} value={f.low_stock_threshold} onChange={(e) => setF({ ...f, low_stock_threshold: Number(e.target.value) })} /></label>
          </div>
          {isNew ? (
            <label className={field}>Quantité en stock<Input type="number" min={0} value={f.stock_physical} onChange={(e) => setF({ ...f, stock_physical: Math.max(0, Number(e.target.value)) })} /></label>
          ) : (
            <p className="rounded-xl bg-secondary/50 p-3 text-sm">Stock physique {stock.physical} · réservé {stock.reserved} · disponible {stock.physical - stock.reserved}. <Link to="/admin/stock" className="text-accent">Modifier dans Stock (avec motif) →</Link></p>
          )}
          <p className="text-xs text-muted-foreground">Changer le prix ne modifie jamais les commandes déjà passées.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_featured} onChange={(e) => setF({ ...f, is_featured: e.target.checked })} /> Mettre en avant (Cadeaux populaires)</label>

          <div className="rounded-2xl border border-border bg-card/60 p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">Photos <span className="font-normal text-muted-foreground">({f.images.length})</span></p>
                <p className="text-xs text-muted-foreground">JPEG, PNG, WebP — compressées automatiquement. Aucune limite de nombre.</p>
              </div>
              <label className={`pressable inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm ${busy ? "pointer-events-none opacity-60" : ""}`}>
                <Plus className="h-4 w-4" /> Ajouter une photo
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} className="sr-only" data-testid="add-photo"
                  onChange={(e) => { const fl = e.target.files; if (fl?.length) { setPending(fl.length); addPhotos(fl).finally(() => setPending(0)); } e.target.value = ""; }} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {f.images.map((u, i) => (
                <div key={u} className={`overflow-hidden rounded-2xl border-2 bg-background ${i === f.main ? "border-primary ring-2 ring-primary/40" : "border-border"}`}>
                  <div className="relative">
                    <img src={pad(f)[i]} alt={`Photo ${i + 1}`} loading="lazy" className="aspect-square w-full object-cover" />
                    <span className="absolute left-2 top-2 rounded-full bg-background/85 px-2 py-0.5 text-[10px] font-semibold backdrop-blur">{i + 1}</span>
                    {i === f.main && <span className="absolute bottom-2 left-2 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">Photo principale</span>}
                  </div>
                  <div className="grid grid-cols-4 border-t border-border">
                    <button type="button" className={photoBtn} aria-label="Déplacer à gauche" onClick={() => move(i, -1)} disabled={i === 0}><ArrowLeft className="h-4 w-4" /></button>
                    <button type="button" className={photoBtn} aria-label="Choisir comme photo principale" onClick={() => makeMain(i)} disabled={i === f.main}><Star className={`h-4 w-4 ${i === f.main ? "fill-primary text-primary" : ""}`} /></button>
                    <button type="button" className={photoBtn} aria-label="Déplacer à droite" onClick={() => move(i, 1)} disabled={i === f.images.length - 1}><ArrowRight className="h-4 w-4" /></button>
                    <button type="button" className={photoBtn} aria-label="Supprimer la photo" onClick={() => remove(i)}><Trash2 className="h-4 w-4 text-destructive" /></button>
                  </div>
                </div>
              ))}
              {Array.from({ length: pending }).map((_, k) => (
                <div key={`p${k}`} className="grid aspect-square place-items-center rounded-2xl border-2 border-dashed border-primary/40 bg-secondary/40">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </div>
              ))}
              {f.images.length === 0 && pending === 0 && (
                <p className="col-span-full rounded-2xl border-2 border-dashed border-border p-6 text-center text-sm text-muted-foreground">Aucune photo. Appuyez sur « Ajouter une photo ».</p>
              )}
            </div>
            {f.images.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Pensez à enregistrer pour appliquer les changements de photos.</p>}
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button disabled={busy} variant="secondary" onClick={() => save("draft")}>Enregistrer en brouillon</Button>
            <Button disabled={busy} variant="secondary" onClick={() => setPreview(!preview)}>Prévisualiser</Button>
            {f.status !== "published" && <Button disabled={busy} onClick={() => save("published")}>Publier</Button>}
            {f.status === "published" && <Button disabled={busy} onClick={() => save()}>Enregistrer</Button>}
            {f.status === "published" && <Button disabled={busy} variant="secondary" onClick={() => save("draft")}>Dépublier</Button>}
            {!isNew && f.status !== "archived" && <Button disabled={busy} variant="destructive" onClick={() => save("archived")}>Archiver</Button>}
          </div>
        </div>
        {preview && (
          <aside className="space-y-2">
            <p className="text-sm text-muted-foreground">Aperçu client (non visible en boutique tant que non publié)</p>
            <div className="pointer-events-none"><ProductCard product={previewProduct} /></div>
            <p className="text-sm">{formatGNF(f.price_gnf)}</p>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{f.description}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
