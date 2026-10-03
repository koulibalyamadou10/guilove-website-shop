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
type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";
const RESEND_S = 60;

function AuthPage() {
  const navigate = useNavigate();
  const { redirect, expired } = Route.useSearch();
  const dest = safePath(redirect);
  const pinLogin = useServerFn(loginWithPin);
  const [mode, setMode] = useState<Mode>("signin");
  const [method, setMethod] = useState<"password" | "pin">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [otp, setOtp] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => data.user?.email_confirmed_at && navigate({ to: dest }));
  }, [navigate, dest]);
  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown(cooldown - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const go = (m: Mode) => { setOtp(""); setMode(m); };

  async function signup(e: React.FormEvent) {
    e.preventDefault();
    if (first.trim().length < 1 || last.trim().length < 1) { toast.error("Prénom et nom obligatoires."); return; }
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: window.location.origin, data: { first_name: first.trim(), last_name: last.trim(), full_name: `${first.trim()} ${last.trim()}` } },
    });
    setBusy(false);
    if (error) {
      if (error.message.toLowerCase().includes("registered")) { toast.error("Cette adresse e-mail ne peut pas être utilisée. Connectez-vous ou utilisez « Mot de passe oublié »."); return; }
      toast.error("Création impossible : " + error.message); return;
    }
    setCooldown(RESEND_S);
    go("verify");
  }

  async function verifyEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: "signup" });
    setBusy(false);
    if (error || !data.session) { toast.error("Code incorrect ou expiré. Demandez un nouveau code si besoin."); return; }
    toast.success("Adresse e-mail vérifiée.");
    navigate({ to: "/creer-code", replace: true });
  }

  async function resend() {
    if (cooldown > 0) return;
    setBusy(true);
    const { error } = await supabase.auth.resend({ type: mode === "reset" ? "signup" : "signup", email: email.trim() });
    setBusy(false);
    setCooldown(RESEND_S);
    if (error && error.status === 429) toast.error("Trop de demandes. Patientez avant de redemander un code.");
    else toast.success("Si un compte en attente existe pour cette adresse, un nouveau code a été envoyé.");
  }

  async function signinPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      if (error.code === "email_not_confirmed") {
        await supabase.auth.resend({ type: "signup", email: email.trim() });
        setCooldown(RESEND_S);
        toast.message("Votre adresse e-mail n’est pas encore vérifiée. Un code vient de vous être envoyé.");
        go("verify");
        return;
      }
      toast.error("E-mail ou mot de passe incorrect.");
    } else navigate({ to: dest });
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

  async function forgot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth` });
    setBusy(false);
    if (error && error.status === 429) { toast.error("Trop de demandes. Patientez avant de réessayer."); return; }
    setCooldown(RESEND_S);
    toast.success("Si un compte existe pour cette adresse, un code vous a été envoyé.");
    go("reset");
  }

  async function resetPw(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { toast.error("8 caractères minimum."); return; }
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: "recovery" });
    if (error) { setBusy(false); toast.error("Code incorrect ou expiré."); return; }
    const { error: e2 } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e2) { toast.error("Nouveau mot de passe refusé : " + e2.message); return; }
    toast.success("Mot de passe modifié. Vous êtes connecté.");
    navigate({ to: dest, replace: true });
  }

  const emailField = (
    <div className="space-y-1.5"><Label htmlFor="e">Adresse e-mail</Label>
      <Input id="e" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
  );
  const otpField = (
    <div className="space-y-1.5"><Label htmlFor="otp">Code reçu par e-mail</Label>
      <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 10))} className="text-center font-mono text-2xl tracking-[0.4em]" required /></div>
  );
  const titles: Record<Mode, string> = { signin: "Connexion", signup: "Créer un compte", verify: "Vérifiez votre adresse e-mail", forgot: "Mot de passe oublié", reset: "Nouveau mot de passe" };

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-12">
        {expired && mode === "signin" && <p className="mb-4 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Vous avez été déconnecté après 48 h d’inactivité. Reconnectez-vous.</p>}
        <h1 className="text-3xl">{titles[mode]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "verify" ? <>Un code a été envoyé à <strong className="text-foreground">{email}</strong>. Saisissez-le pour activer votre compte.</>
            : mode === "reset" ? <>Saisissez le code reçu à <strong className="text-foreground">{email}</strong> et votre nouveau mot de passe.</>
            : "Votre espace pour envoyer et suivre vos cadeaux."}
        </p>

        {mode === "signup" && (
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
        )}

        {mode === "verify" && (
          <form onSubmit={verifyEmail} className="mt-6 space-y-4">
            {otpField}
            <Button type="submit" className="w-full" disabled={busy || otp.length < 6}>Vérifier mon e-mail</Button>
            <Button type="button" variant="outline" className="w-full" disabled={busy || cooldown > 0} onClick={resend}>
              {cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : "Renvoyer le code"}
            </Button>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={forgot} className="mt-6 space-y-4">
            {emailField}
            <Button type="submit" className="w-full" disabled={busy}>Recevoir un code</Button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={resetPw} className="mt-6 space-y-4">
            {otpField}
            <div className="space-y-1.5"><Label htmlFor="np">Nouveau mot de passe</Label>
              <Input id="np" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            <Button type="submit" className="w-full" disabled={busy || otp.length < 6}>Changer mon mot de passe</Button>
            <Button type="button" variant="outline" className="w-full" disabled={busy || cooldown > 0} onClick={(e) => forgot(e as unknown as React.FormEvent)}>
              {cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : "Renvoyer le code"}
            </Button>
          </form>
        )}

        {mode === "signin" && (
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
                <button type="button" className="w-full text-center text-sm text-muted-foreground underline" onClick={() => go("forgot")}>Mot de passe oublié ?</button>
              </form>
            ) : (
              <form onSubmit={signinPin} className="mt-5 space-y-4">
                {emailField}
                <div className="space-y-1.5"><Label htmlFor="pin">Code personnel (5 chiffres)</Label><PinInput id="pin" value={pin} onChange={setPin} /></div>
                <Button type="submit" className="w-full" disabled={busy || pin.length !== 5}>Se connecter avec mon code</Button>
                <p className="text-center text-xs text-muted-foreground">Code oublié ? Connectez-vous avec votre mot de passe puis changez-le dans Mon profil.</p>
              </form>
            )}
          </>
        )}

        <button className="mt-6 w-full text-center text-sm text-accent" onClick={() => go(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Pas encore de compte ? Créer un compte" : mode === "signup" ? "Déjà inscrit ? Se connecter" : "Retour à la connexion"}
        </button>
      </div>
    </div>
  );
}
