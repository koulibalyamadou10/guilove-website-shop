import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errMsg } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/admin/categories")({ component: Page });

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function Page() {
  const q = useQuery({ queryKey: ["admin-categories"], queryFn: async () => (await supabase.from("gift_categories").select("*").order("sort_order")).data ?? [] });
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("🎁");
  const list = q.data ?? [];
  const done = (error: unknown, ok: string) => { if (error) toast.error(errMsg(error)); else { toast.success(ok); q.refetch(); } };
  async function add() {
    if (name.trim().length < 2) return;
    const { error } = await supabase.from("gift_categories").insert({ name: name.trim(), slug: slugify(name), emoji, sort_order: (list.at(-1)?.sort_order ?? 0) + 1 });
    done(error, "Catégorie créée"); if (!error) setName("");
  }
  async function swap(i: number, j: number) {
    const a = list[i], b = list[j];
    if (!a || !b) return;
    const r1 = await supabase.from("gift_categories").update({ sort_order: b.sort_order }).eq("id", a.id);
    const r2 = await supabase.from("gift_categories").update({ sort_order: a.sort_order }).eq("id", b.id);
    done(r1.error ?? r2.error, "Ordre mis à jour");
  }
  async function del(id: string) {
    const { count } = await supabase.from("gift_products").select("id", { count: "exact", head: true }).eq("category_id", id);
    if (count) { toast.error(`Impossible : ${count} produit(s) utilisent cette catégorie. Désactivez-la plutôt.`); return; }
    const { error } = await supabase.from("gift_categories").delete().eq("id", id);
    done(error, "Catégorie supprimée");
  }
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-3xl">Catégories</h1>
      <div className="flex gap-2">
        <Input className="w-16" value={emoji} onChange={(e) => setEmoji(e.target.value)} aria-label="Emoji" />
        <Input placeholder="Nouvelle catégorie" value={name} onChange={(e) => setName(e.target.value)} />
        <Button onClick={add}>Créer</Button>
      </div>
      <ul className="space-y-2">
        {list.map((c, i) => <CatRow key={c.id} c={c} first={i === 0} last={i === list.length - 1} up={() => swap(i, i - 1)} down={() => swap(i, i + 1)} del={() => del(c.id)} done={done} />)}
      </ul>
    </div>
  );
}

function CatRow({ c, first, last, up, down, del, done }: { c: { id: string; name: string; emoji: string | null; is_active: boolean }; first: boolean; last: boolean; up: () => void; down: () => void; del: () => void; done: (e: unknown, ok: string) => void }) {
  const [name, setName] = useState(c.name);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2">
      <span className="w-6 text-center">{c.emoji}</span>
      <Input className="h-8 flex-1" value={name} onChange={(e) => setName(e.target.value)} />
      {name !== c.name && <Button size="sm" onClick={async () => done((await supabase.from("gift_categories").update({ name }).eq("id", c.id)).error, "Catégorie renommée")}>Renommer</Button>}
      <Button size="sm" variant="secondary" onClick={async () => done((await supabase.from("gift_categories").update({ is_active: !c.is_active }).eq("id", c.id)).error, c.is_active ? "Désactivée" : "Activée")}>{c.is_active ? "Désactiver" : "Activer"}</Button>
      <Button size="sm" variant="ghost" disabled={first} onClick={up} aria-label="Monter">↑</Button>
      <Button size="sm" variant="ghost" disabled={last} onClick={down} aria-label="Descendre">↓</Button>
      <Button size="sm" variant="ghost" onClick={del} className="text-destructive">Supprimer</Button>
    </li>
  );
}
