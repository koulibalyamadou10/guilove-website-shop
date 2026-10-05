import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PERM_LABELS, rpc, useAccess, type Perm } from "@/lib/admin";
import { inviteStaff } from "@/lib/staff.functions";

export const Route = createFileRoute("/_authenticated/admin/equipe")({ component: Page });

type Staff = { user_id: string; email: string; super: boolean; perms: Perm[] };
const ALL = Object.keys(PERM_LABELS) as Perm[];

function Page() {
  const { access } = useAccess();
  const invite = useServerFn(inviteStaff);
  const q = useQuery({ queryKey: ["admin-staff"], enabled: !!access?.super, queryFn: () => rpc<Staff[]>("gift_admin_list_staff") });
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<Perm[]>([]);
  const [busy, setBusy] = useState(false);
  if (!access?.super) return <p>Réservé à l’administrateur principal.</p>;
  const save = async (e: string, p: Perm[]) => { try { await rpc("gift_admin_set_staff", { _email: e, _perms: p }); toast.success("Permissions enregistrées"); q.refetch(); } catch { /* toast */ } };
  const add = async () => {
    setBusy(true);
    const r = await invite({ data: { email: email.trim(), perms, origin: window.location.origin } }).catch(() => ({ ok: false as const, error: "Échec de l’envoi de l’invitation : connexion au serveur impossible, réessayez." }));
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(r.outcome === "invited" ? "Invitation envoyée par e-mail." : r.outcome === "reinvited" ? "Invitation renvoyée par e-mail." : "Utilisateur déjà inscrit. Les permissions d’équipe ont été ajoutées sans envoyer d’e-mail.");
    setEmail(""); setPerms([]); q.refetch();
  };
  const toggle = (arr: Perm[], p: Perm) => (arr.includes(p) ? arr.filter((x) => x !== p) : [...arr, p]);
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-3xl">Équipe et permissions</h1>
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg">Inviter ou ajouter un membre</h2>
        <p className="text-xs text-muted-foreground">Nouvelle adresse : un e-mail d’invitation est envoyé. Compte existant : les permissions sont attribuées directement.</p>
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="flex flex-wrap gap-2">{ALL.map((p) => <label key={p} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={perms.includes(p)} onChange={() => setPerms(toggle(perms, p))} />{PERM_LABELS[p]}</label>)}</div>
        <Button size="sm" disabled={busy || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) || perms.length === 0} onClick={add}>Inviter / ajouter</Button>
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
