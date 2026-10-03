import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loginWithPin } from "@/lib/account.functions";
import { SiteHeader } from "@/components/SiteHeader";
import { PinInput } from "@/components/PinInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  validateSearch: (s) => z.object({ redirect: z.string().optional(), expired: z.string().optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Connexion — GuiLove Gifts" },
      { name: "description", content: "Connectez-vous à GuiLove Gifts pour envoyer et suivre vos cadeaux." },
      { property: "og:title", content: "Connexion — GuiLove Gifts" },
      { property: "og:description", content: "Accédez à votre espace GuiLove Gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const safePath = (p?: string) => (p && p.startsWith("/") && !p.startsWith("//") ? p : "/");

function AuthPage() {
  const navigate = useNavigate();
  const { redirect, expired } = Route.useSearch();
  const dest = safePath(redirect);
  const pinLogin = useServerFn(loginWithPin);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [method, setMethod] = useState<"password" | "pin">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => data.user && navigate({ to: dest }));
  }, [navigate, dest]);

  async function signup(e: React.FormEvent) {
    e.preventDefault();
    if (first.trim().length < 1 || last.trim().length < 1) { toast.error("Prénom et nom obligatoires."); return; }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: window.location.origin, data: { first_name: first.trim(), last_name: last.trim(), full_name: `${first.trim()} ${last.trim()}` } },
    });
    setBusy(false);
    if (error) { toast.error(error.message.includes("registered") ? "Un compte existe déjà avec cet e-mail." : "Création impossible : " + error.message); return; }
    if (!data.session) { toast.error("Création impossible, réessayez."); return; }
    navigate({ to: "/creer-code", replace: true });
  }

  async function signinPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) toast.error("E-mail ou mot de passe incorrect.");
    else navigate({ to: dest });
  }

  async function signinPin(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length !== 5) { toast.error("Le code comporte 5 chiffres."); return; }
    setBusy(true);
    try {
      const r = await pinLogin({ data: { email: email.trim(), pin } });
      if (!r.ok) { toast.error(r.error); setPin(""); return; }
      const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: r.tokenHash });
      if (error) { toast.error("Connexion impossible."); return; }
      navigate({ to: dest });
    } catch { toast.error("Connexion impossible, réessayez."); }
    finally { setBusy(false); }
  }

  const emailField = (
    <div className="space-y-1.5"><Label htmlFor="e">Adresse e-mail</Label>
      <Input id="e" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-12">
        {expired && <p className="mb-4 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Vous avez été déconnecté après 48 h d’inactivité. Reconnectez-vous.</p>}
        <h1 className="text-3xl">{mode === "signin" ? "Connexion" : "Créer un compte"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Votre espace pour envoyer et suivre vos cadeaux.</p>

        {mode === "signup" ? (
          <form onSubmit={signup} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="fn">Prénom</Label><Input id="fn" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={60} /></div>
              <div className="space-y-1.5"><Label htmlFor="ln">Nom</Label><Input id="ln" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} required maxLength={60} /></div>
            </div>
            {emailField}
            <div className="space-y-1.5"><Label htmlFor="p">Mot de passe</Label>
              <Input id="p" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
              <p className="text-xs text-muted-foreground">8 caractères minimum.</p></div>
            <Button type="submit" className="w-full" disabled={busy}>Créer mon compte</Button>
          </form>
        ) : (
          <>
            <div role="tablist" className="mt-6 grid grid-cols-2 rounded-full bg-secondary p-1 text-sm">
              {(["password", "pin"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={method === m} onClick={() => setMethod(m)}
                  className={`rounded-full py-2 ${method === m ? "bg-background text-foreground" : "text-muted-foreground"}`}>
                  {m === "password" ? "Mot de passe" : "Code personnel"}
                </button>
              ))}
            </div>
            {method === "password" ? (
              <form onSubmit={signinPassword} className="mt-5 space-y-4">
                {emailField}
                <div className="space-y-1.5"><Label htmlFor="p">Mot de passe</Label>
                  <Input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
                <Button type="submit" className="w-full" disabled={busy}>Se connecter</Button>
              </form>
            ) : (
              <form onSubmit={signinPin} className="mt-5 space-y-4">
                {emailField}
                <div className="space-y-1.5"><Label htmlFor="pin">Code personnel (5 chiffres)</Label><PinInput id="pin" value={pin} onChange={setPin} /></div>
                <Button type="submit" className="w-full" disabled={busy || pin.length !== 5}>Se connecter avec mon code</Button>
              </form>
            )}
          </>
        )}
        <button className="mt-6 w-full text-center text-sm text-accent" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Pas encore de compte ? Créer un compte" : "Déjà inscrit ? Se connecter"}
        </button>
      </div>
    </div>
  );
}
