import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  validateSearch: (s) => z.object({ redirect: z.string().optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Connexion — GuiLove Gifts" },
      { name: "description", content: "Connectez-vous à GuiLove Gifts pour envoyer et suivre vos cadeaux." },
      { property: "og:title", content: "Connexion — GuiLove Gifts" },
      { property: "og:description", content: "Accédez à votre espace My Gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const safePath = (p?: string) => (p && p.startsWith("/") && !p.startsWith("//") ? p : "/");

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const dest = safePath(redirect);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  async function sendCode() {
    if (!email) { toast.error("Indiquez votre email."); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + dest } });
    setBusy(false);
    if (error) toast.error("Envoi impossible, réessayez.");
    else { setOtpSent(true); toast.success("Lien et code envoyés par email."); }
  }
  async function verifyCode() {
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: otp.trim(), type: "email" });
    setBusy(false);
    if (error) toast.error("Code invalide ou expiré.");
    else navigate({ to: dest });
  }
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => data.user && navigate({ to: dest }));
  }, [navigate, dest]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email, password,
        options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
      });
      if (error) toast.error(error.message);
      else toast.success("Vérifiez votre email pour confirmer votre compte.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error("Email ou mot de passe incorrect.");
      else navigate({ to: dest });
    }
    setBusy(false);
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) toast.error("Connexion Google impossible.");
    else if (!r.redirected) navigate({ to: dest });
  }

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-14">
        <h1 className="text-3xl">{mode === "signin" ? "Bon retour" : "Créer un compte"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Votre espace pour envoyer et suivre vos cadeaux.</p>
        <Button variant="secondary" className="mt-6 w-full" onClick={google}>Continuer avec Google</Button>
        <div className="my-5 text-center text-xs text-muted-foreground">ou</div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && (
            <div className="space-y-1.5"><Label htmlFor="n">Nom</Label><Input id="n" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /></div>
          )}
          <div className="space-y-1.5"><Label htmlFor="e">Email</Label><Input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="space-y-1.5"><Label htmlFor="p">Mot de passe</Label><Input id="p" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <Button type="submit" className="w-full" disabled={busy}>{mode === "signin" ? "Se connecter" : "Créer mon compte"}</Button>
        </form>
        <div className="mt-6 space-y-2 rounded-2xl border border-border p-4">
          <p className="text-sm font-semibold">Sans mot de passe</p>
          {!otpSent ? (
            <Button variant="secondary" className="w-full" disabled={busy} onClick={sendCode}>Recevoir un lien / code par email</Button>
          ) : (
            <div className="flex gap-2">
              <Input aria-label="Code reçu" inputMode="numeric" maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="Code" />
              <Button disabled={busy || otp.length < 6} onClick={verifyCode}>Valider</Button>
            </div>
          )}
        </div>
        <button className="mt-4 w-full text-center text-sm text-accent" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Pas encore de compte ? Inscription" : "Déjà inscrit ? Connexion"}
        </button>
      </div>
    </div>
  );
}
