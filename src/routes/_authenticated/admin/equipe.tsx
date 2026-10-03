import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PERM_LABELS, rpc, useAccess, type Perm } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/admin/equipe")({ component: Page });

type Staff = { user_id: string; email: string; super: boolean; perms: Perm[] };
const ALL = Object.keys(PERM_LABELS) as Perm[];

function Page() {
  const { access } = useAccess();
  const q = useQuery({ queryKey: ["admin-staff"], enabled: !!access?.super, queryFn: () => rpc<Staff[]>("gift_admin_list_staff") });
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<Perm[]>([]);
  if (!access?.super) return <p>Réservé à l’administrateur principal.</p>;
  const save = async (e: string, p: Perm[]) => { try { await rpc("gift_admin_set_staff", { _email: e, _perms: p }); toast.success("Permissions enregistrées"); q.refetch(); } catch { /* toast */ } };
  const toggle = (arr: Perm[], p: Perm) => (arr.includes(p) ? arr.filter((x) => x !== p) : [...arr, p]);
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-3xl">Équipe et permissions</h1>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg">Ajouter un membre</h2>
        <p className="text-xs text-muted-foreground">La personne doit d’abord avoir créé son compte sur GuiLove.shop.</p>
        <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="flex flex-wrap gap-2">{ALL.map((p) => <label key={p} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={perms.includes(p)} onChange={() => setPerms(toggle(perms, p))} />{PERM_LABELS[p]}</label>)}</div>
        <Button size="sm" disabled={!email.includes("@") || perms.length === 0} onClick={() => save(email, perms).then(() => { setEmail(""); setPerms([]); })}>Ajouter</Button>
      </section>
      {(q.data ?? []).map((s) => (
        <section key={s.user_id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <p className="font-semibold">{s.email} {s.super && <span className="text-xs text-accent">· Administrateur principal (contrôle complet)</span>}</p>
          {!s.super && (
            <>
              <div className="flex flex-wrap gap-2">{ALL.map((p) => <label key={p} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={s.perms.includes(p)} onChange={() => save(s.email, toggle(s.perms, p))} />{PERM_LABELS[p]}</label>)}</div>
              <Button size="sm" variant="destructive" onClick={() => save(s.email, [])}>Retirer de l’équipe</Button>
            </>
          )}
        </section>
      ))}
    </div>
  );
}
