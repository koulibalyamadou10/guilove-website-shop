import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/invitation")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Accepter l’invitation — GuiLove Gifts" },
      { name: "description", content: "Finalisez votre compte GuiLove Gifts après invitation." },
      { property: "og:title", content: "Invitation — GuiLove Gifts" },
      { property: "og:description", content: "Rejoignez l’équipe GuiLove Gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: InvitationPage,
});

function InvitationPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "ready" | "invalid">("loading");
  const [email, setEmail] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error")) { setState("invalid"); return; }
    let done = false;
    const accept = (s: { user: { email?: string } } | null) => { if (s && !done) { done = true; setEmail(s.user.email ?? ""); setState("ready"); } };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => accept(s));
    supabase.auth.getSession().then(({ data }) => accept(data.session));
    const t = setTimeout(() => { if (!done) setState("invalid"); }, 6000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!first.trim() || !last.trim()) { toast.error("Prénom et nom obligatoires."); return; }
    if (pw.length < 8) { toast.error("8 caractères minimum."); return; }
    if (pw !== pw2) { toast.error("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    const full = `${first.trim()} ${last.trim()}`;
    const { data, error } = await supabase.auth.updateUser({ password: pw, data: { first_name: first.trim(), last_name: last.trim(), full_name: full } });
    if (!error && data.user) await supabase.from("profiles").update({ first_name: first.trim(), last_name: last.trim(), full_name: full }).eq("id", data.user.id);
    setBusy(false);
    if (error) { toast.error("Mot de passe refusé : " + error.message); return; }
    toast.success("Compte finalisé. Créez maintenant votre code personnel.");
    navigate({ to: "/creer-code", replace: true });
  }

  return (
    <div className="min-h-screen"><SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-12">
        <h1 className="text-3xl">Bienvenue dans l’équipe</h1>
        {state === "loading" && <p className="mt-4 text-sm text-muted-foreground">Vérification de votre invitation…</p>}
        {state === "invalid" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">Ce lien d’invitation est invalide, expiré ou déjà utilisé. Demandez une nouvelle invitation à l’administrateur.</p>
            <Button className="w-full" onClick={() => navigate({ to: "/auth" })}>Aller à la connexion</Button>
          </div>
        )}
        {state === "ready" && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <p className="text-sm text-muted-foreground">Compte : <strong className="text-foreground">{email}</strong>. Choisissez votre mot de passe pour terminer.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="fn">Prénom</Label><Input id="fn" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={60} required /></div>
              <div className="space-y-1.5"><Label htmlFor="ln">Nom</Label><Input id="ln" value={last} onChange={(e) => setLast(e.target.value)} maxLength={60} required /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="p1">Mot de passe</Label><Input id="p1" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
            <div className="space-y-1.5"><Label htmlFor="p2">Confirmez le mot de passe</Label><Input id="p2" type="password" autoComplete="new-password" minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} required /></div>
            <Button type="submit" className="w-full" disabled={busy}>Terminer mon compte</Button>
          </form>
        )}
      </div>
    </div>
  );
}
