import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { savePin } from "@/lib/account.functions";
import { useAuthUser } from "@/hooks/use-auth";
import { STATUS_LABELS, fmtDate, myOrdersQuery, statusTone } from "@/lib/orders";
import { formatGNF } from "@/lib/format";
import { SiteHeader } from "@/components/SiteHeader";
import { PinInput } from "@/components/PinInput";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { EmailChange } from "@/components/EmailChange";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => ({
    meta: [
      { title: "Mon profil — GuiLove Gifts" },
      { name: "description", content: "Vos informations, vos cadeaux et la sécurité de votre compte GuiLove Gifts." },
      { property: "og:title", content: "Mon profil — GuiLove Gifts" },
      { property: "og:description", content: "Gérez votre compte GuiLove Gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
});

const card = "rounded-2xl border border-border bg-card p-5";

function Profile() {
  const { user } = useAuthUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const changePin = useServerFn(savePin);
  const profile = useQuery({
    queryKey: ["my-profile", user?.id], enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("first_name, last_name, full_name, created_at").eq("id", user!.id).maybeSingle()).data,
  });
  const orders = useQuery(myOrdersQuery);
  const [first, setFirst] = useState(""); const [last, setLast] = useState("");
  const [curPw, setCurPw] = useState(""); const [newPw, setNewPw] = useState("");
  const [pinPw, setPinPw] = useState(""); const [pin, setPin] = useState(""); const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { if (profile.data) { setFirst(profile.data.first_name ?? ""); setLast(profile.data.last_name ?? ""); } }, [profile.data]);

  async function saveNames(e: React.FormEvent) {
    e.preventDefault();
    if (!first.trim() || !last.trim()) { toast.error("Prénom et nom obligatoires."); return; }
    setBusy("names");
    const { error } = await supabase.from("profiles").update({ first_name: first.trim(), last_name: last.trim(), full_name: `${first.trim()} ${last.trim()}` }).eq("id", user!.id);
    setBusy(null);
    if (error) toast.error("Enregistrement impossible."); else { toast.success("Informations mises à jour"); profile.refetch(); }
  }
  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPw.length < 8) { toast.error("8 caractères minimum."); return; }
    setBusy("pw");
    const { error } = await supabase.auth.updateUser({ password: newPw, current_password: curPw } as never);
    setBusy(null);
    if (error) toast.error(/current|incorrect|invalid/i.test(error.message) ? "Mot de passe actuel incorrect." : "Modification impossible : " + error.message);
    else { toast.success("Mot de passe modifié"); setCurPw(""); setNewPw(""); }
  }
  async function savePinCode(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length !== 5 || pin !== pin2) { toast.error("Saisissez deux fois le même code à 5 chiffres."); return; }
    setBusy("pin");
    const r = await changePin({ data: { pin, currentPassword: pinPw } }).catch(() => ({ ok: false as const, error: "Modification impossible." }));
    setBusy(null);
    if (!r.ok) toast.error(r.error); else { toast.success("Code personnel modifié"); setPin(""); setPin2(""); setPinPw(""); }
  }
  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen pb-16"><SiteHeader />
      <div className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
        <h1 className="text-3xl">Mon profil</h1>
        <nav className="flex gap-2 overflow-x-auto text-sm">
          {[["#infos", "Mes informations"], ["#cadeaux", "Mes cadeaux"], ["#securite", "Sécurité"], ["#code", "Modifier mon code"]].map(([h, l]) => (
            <a key={h} href={h} className="shrink-0 rounded-full bg-secondary px-3 py-1.5 text-muted-foreground hover:text-foreground">{l}</a>
          ))}
        </nav>

        <section id="infos" className={card}>
          <h2 className="text-xl">Mes informations</h2>
          <form onSubmit={saveNames} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="fn">Prénom</Label><Input id="fn" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={60} /></div>
              <div className="space-y-1.5"><Label htmlFor="ln">Nom</Label><Input id="ln" value={last} onChange={(e) => setLast(e.target.value)} maxLength={60} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="em">Adresse e-mail</Label><Input id="em" value={user?.email ?? ""} disabled />
              <p className={`text-xs ${user?.email_confirmed_at ? "text-emerald-400" : "text-destructive"}`}>{user?.email_confirmed_at ? "✓ Adresse e-mail vérifiée" : "Adresse e-mail non vérifiée"}</p></div>
            {profile.data?.created_at && <p className="text-xs text-muted-foreground">Compte créé le {new Date(profile.data.created_at).toLocaleDateString("fr-FR", { timeZone: "Africa/Conakry" })}</p>}
            <Button type="submit" disabled={busy === "names"}>Enregistrer</Button>
          </form>
          <EmailChange currentEmail={user?.email ?? ""} />
        </section>

        <section id="cadeaux" className={card}>
          <div className="flex items-center justify-between"><h2 className="text-xl">Mes cadeaux</h2>
            <Link to="/mes-cadeaux" className="text-sm text-accent">Tout voir</Link></div>
          {orders.data?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Vous n’avez encore envoyé aucun cadeau.</p>}
          <ul className="mt-3 space-y-2">
            {orders.data?.map((o) => (
              <li key={o.id}><Link to="/mes-cadeaux/$reference" params={{ reference: o.reference }} className="block rounded-xl border border-border p-3 hover:border-primary/50">
                <div className="flex justify-between gap-2 text-xs"><span className="font-mono text-muted-foreground">{o.reference}</span><span className={`font-semibold ${statusTone(o.status)}`}>{STATUS_LABELS[o.status]}</span></div>
                <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{fmtDate(o.delivery_date)}</span><span className="text-foreground">{formatGNF(o.total_gnf)}</span></div>
              </Link></li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link to="/notifications" className="rounded-full bg-secondary px-3 py-1.5">Notifications</Link>
            <Link to="/mes-cadeaux" className="rounded-full bg-secondary px-3 py-1.5">Suivi, messages et remboursements</Link>
          </div>
        </section>

        <section id="securite" className={card}>
          <h2 className="text-xl">Sécurité — mot de passe</h2>
          <form onSubmit={savePassword} className="mt-4 space-y-3">
            <div className="space-y-1.5"><Label htmlFor="cp">Mot de passe actuel</Label><Input id="cp" type="password" autoComplete="current-password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="np">Nouveau mot de passe</Label><Input id="np" type="password" autoComplete="new-password" minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} required /></div>
            <Button type="submit" disabled={busy === "pw"}>Changer le mot de passe</Button>
          </form>
        </section>

        <section id="code" className={card}>
          <h2 className="text-xl">Modifier mon code personnel</h2>
          <p className="mt-1 text-sm text-muted-foreground">Par sécurité, confirmez d’abord votre mot de passe actuel.</p>
          <form onSubmit={savePinCode} className="mt-4 space-y-3">
            <div className="space-y-1.5"><Label htmlFor="pp">Mot de passe actuel</Label><Input id="pp" type="password" autoComplete="current-password" value={pinPw} onChange={(e) => setPinPw(e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="np1">Nouveau code (5 chiffres)</Label><PinInput id="np1" value={pin} onChange={setPin} /></div>
            <div className="space-y-1.5"><Label htmlFor="np2">Confirmez le nouveau code</Label><PinInput id="np2" value={pin2} onChange={setPin2} /></div>
            <Button type="submit" disabled={busy === "pin"}>Enregistrer le nouveau code</Button>
          </form>
        </section>

        <Button variant="secondary" className="w-full" onClick={signOut}>Se déconnecter</Button>
        <WhatsAppButton />
      </div>
    </div>
  );
}
