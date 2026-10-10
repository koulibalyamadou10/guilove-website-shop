import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { savePin } from "@/lib/account.functions";
import { useAuthUser } from "@/hooks/use-auth";
import { STATUS_LABELS, fmtDate, myOrdersQuery, statusPill, statusProgress } from "@/lib/orders";
import { currentTheme, setTheme, type Theme } from "@/lib/theme";
import { LogOut } from "lucide-react";
import { formatGNF } from "@/lib/format";
import { SiteHeader } from "@/components/SiteHeader";
import { PinInput } from "@/components/PinInput";
import { Mail } from "lucide-react";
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

const card = "fade-up rounded-3xl border border-border/70 bg-card p-5 shadow-card sm:p-6";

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
  const [theme, setThemeState] = useState<Theme>("dark");
  useEffect(() => {
    setThemeState(currentTheme());
    const on = (e: Event) => setThemeState((e as CustomEvent<Theme>).detail);
    window.addEventListener("guilove-theme", on);
    return () => window.removeEventListener("guilove-theme", on);
  }, []);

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

  const fullName = [profile.data?.first_name, profile.data?.last_name].filter(Boolean).join(" ") || profile.data?.full_name || "";
  const initials = (fullName || user?.email || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen pb-16"><SiteHeader />
      <div className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
        <header className="fade-up flex items-center gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-card">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-rose-gradient font-display text-2xl text-primary-foreground shadow-[var(--shadow-glow)]" aria-hidden>{initials}</div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl">{fullName || "Mon profil"}</h1>
            <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            <p className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${user?.email_confirmed_at ? "bg-success/12 text-success" : "bg-destructive/12 text-destructive"}`}>
              {user?.email_confirmed_at ? "✓ E-mail vérifié" : "E-mail non vérifié"}</p>
          </div>
        </header>
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 text-sm">
          {[["#musiques", "🎵 Mes musiques"], ["#cadeaux", "Mes cadeaux"], ["#infos", "Mes informations"], ["#securite", "Sécurité"], ["#code", "Mon code"], ["#apparence", "Apparence"], ["#aide", "Assistance"]].map(([h, l]) => (
            <a key={h} href={h} className="pressable shrink-0 rounded-full border border-border bg-card px-4 py-2 text-muted-foreground hover:text-foreground">{l}</a>
          ))}
        </nav>

        <section id="musiques" className={card}>
          <div className="flex items-center justify-between"><h2 className="text-xl">🎵 Mes musiques</h2>
            <Link to="/mes-musiques" className="text-sm font-medium text-accent">Tout voir</Link></div>
          <p className="mt-3 text-sm text-muted-foreground">Retrouvez ici vos chansons personnalisées GuiLove Music.</p>
          <Link to="/musique" className="mt-4 inline-flex rounded-full bg-secondary px-3 py-1.5 text-sm">Créer une musique</Link>
        </section>

        <section id="cadeaux" className={card}>
          <div className="flex items-center justify-between"><h2 className="text-xl">Mes cadeaux</h2>
            <Link to="/mes-cadeaux" className="text-sm font-medium text-accent">Tout voir</Link></div>
          {orders.data?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Vous n’avez encore envoyé aucun cadeau.</p>}
          <ul className="mt-4 space-y-2.5">
            {orders.data?.slice(0, 4).map((o) => (
              <li key={o.id}><Link to="/mes-cadeaux/$reference" params={{ reference: o.reference }} className="pressable block rounded-2xl border border-border p-3.5 hover:border-primary/40">
                <div className="flex items-center justify-between gap-2 text-xs"><span className="font-mono text-muted-foreground">{o.reference}</span><span className={statusPill(o.status)}>{STATUS_LABELS[o.status]}</span></div>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{fmtDate(o.delivery_date)}</span><span className="font-semibold text-foreground">{formatGNF(o.total_gnf)}</span></div>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-rose-gradient" style={{ width: `${statusProgress(o.status)}%` }} /></div>
              </Link></li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <Link to="/notifications" className="rounded-full bg-secondary px-3 py-1.5">Notifications</Link>
            <Link to="/mes-cadeaux" className="rounded-full bg-secondary px-3 py-1.5">Suivi, messages et remboursements</Link>
          </div>
        </section>

        <section id="infos" className={card}>
          <h2 className="text-xl">Mes informations</h2>
          <form onSubmit={saveNames} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="fn">Prénom</Label><Input id="fn" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={60} /></div>
              <div className="space-y-1.5"><Label htmlFor="ln">Nom</Label><Input id="ln" value={last} onChange={(e) => setLast(e.target.value)} maxLength={60} /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="em">Adresse e-mail</Label><Input id="em" value={user?.email ?? ""} disabled /></div>
            {profile.data?.created_at && <p className="text-xs text-muted-foreground">Compte créé le {new Date(profile.data.created_at).toLocaleDateString("fr-FR", { timeZone: "Africa/Conakry" })}</p>}
            <Button type="submit" disabled={busy === "names"}>Enregistrer</Button>
          </form>
          <EmailChange currentEmail={user?.email ?? ""} />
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

        <section id="apparence" className={card}>
          <h2 className="text-xl">Apparence</h2>
          <p className="mt-1 text-sm text-muted-foreground">Mémorisée sur cet appareil et dans votre compte.</p>
          <div className="mt-4 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Apparence">
            {([["light", "☀️", "Clair"], ["dark", "🌙", "Sombre"]] as const).map(([t, ic, l]) => (
              <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => { setThemeState(t); void setTheme(t); }}
                className={`pressable flex h-14 items-center justify-center gap-2 rounded-2xl border text-sm font-semibold ${theme === t ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                <span aria-hidden>{ic}</span>{l}
              </button>
            ))}
          </div>
        </section>

        <section id="aide" className={card}>
          <h2 className="text-xl">Assistance</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Une question sur un cadeau ? GuiLove Team vous répond.</p>
          <a href="mailto:GuiLovelovable@gmail.com?subject=Assistance%20GuiLove.shop"
            className="pressable inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium hover:border-primary/50">
            <Mail className="h-4 w-4 text-accent" /> GuiLovelovable@gmail.com
          </a>
        </section>

        <Button variant="secondary" className="w-full" onClick={signOut}><LogOut /> Se déconnecter</Button>
      </div>
    </div>
  );
}
