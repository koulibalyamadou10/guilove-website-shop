import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { exchangeSsoCode, completeSsoLink } from "@/lib/sso.functions";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/sso")({
  // Only `code` is accepted; any other URL parameter is ignored.
  validateSearch: (s) => z.object({ code: z.string().optional() }).parse({ code: typeof s["code"] === "string" ? s["code"] : undefined }),
  head: () => ({
    meta: [
      { title: "Connexion depuis GuiLove — GuiLove Gifts" },
      { name: "description", content: "Connexion sécurisée depuis l’application GuiLove." },
      { property: "og:title", content: "Connexion — GuiLove Gifts" },
      { property: "og:description", content: "Connexion sécurisée depuis GuiLove." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SsoPage,
});

type Pending = { pending: string; firstName: string; lastName: string };

function SsoPage() {
  const { code: searchCode } = Route.useSearch();
  const exchange = useServerFn(exchangeSsoCode);
  const complete = useServerFn(completeSsoLink);
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const code = new URLSearchParams(window.location.search).get("code") ?? searchCode;
    window.history.replaceState(null, "", "/sso");
    // Never stay on an endless spinner (slow WebView / network).
    const withTimeout = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 15_000))]);
    (async () => {
      try {
        const { data: s } = await withTimeout(supabase.auth.getSession());
        if (!code) { if (s.session) navigate({ to: "/", replace: true }); else setFailed(true); return; }
        const r = await withTimeout(exchange({ data: { code } }));
        if (r.ok) {
          const { error } = await withTimeout(supabase.auth.verifyOtp({ type: "magiclink", token_hash: r.tokenHash }));
          if (error) { if (s.session) navigate({ to: "/", replace: true }); else setFailed(true); return; }
          navigate({ to: "/", replace: true });
        } else if ("needEmail" in r) setPending({ pending: r.pending, firstName: r.firstName, lastName: r.lastName });
        else if (s.session) navigate({ to: "/", replace: true }); // already signed in: open the shop
        else setFailed(true);
      } catch { setFailed(true); }
    })();
  }, [searchCode, exchange, navigate]);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setBusy(true);
    const full = `${pending.firstName} ${pending.lastName}`.trim();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, data: { first_name: pending.firstName, last_name: pending.lastName, full_name: full || undefined } },
    });
    setBusy(false);
    if (error) { toast.error(error.status === 429 ? "Trop de demandes. Patientez un instant." : "Envoi impossible. Vérifiez l’adresse."); return; }
    setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: "email" });
    if (error) { setBusy(false); toast.error("Code incorrect ou expiré."); return; }
    const r = await complete({ data: { pending: pending.pending } });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="min-h-screen"><SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-16">
        {failed ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-[var(--shadow-card)]">
            <p className="text-lg">La connexion automatique n’a pas pu être terminée.</p>
            <div className="mt-6 space-y-3">
              <Button asChild className="w-full"><a href="https://guilove.lovable.app">Réessayer depuis GuiLove</a></Button>
              <Button asChild variant="outline" className="w-full"><Link to="/">Continuer vers la boutique</Link></Button>
              <Button asChild variant="outline" className="w-full"><Link to="/auth">Se connecter normalement</Link></Button>
            </div>
          </div>
        ) : pending ? (
          <div>
            <h1 className="text-2xl">Ajoutez votre adresse e-mail</h1>
            <p className="mt-1 text-sm text-muted-foreground">Une seule fois : vérifiez une adresse e-mail pour relier votre compte GuiLove à GuiLove Gifts.</p>
            {!sent ? (
              <form onSubmit={sendCode} className="mt-6 space-y-4">
                <div className="space-y-1.5"><Label htmlFor="e">Adresse e-mail</Label>
                  <Input id="e" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                <Button type="submit" className="w-full" disabled={busy}>Recevoir un code</Button>
              </form>
            ) : (
              <form onSubmit={verify} className="mt-6 space-y-4">
                <div className="space-y-1.5"><Label htmlFor="otp">Code reçu à {email}</Label>
                  <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 10))} className="text-center font-mono text-2xl tracking-[0.4em]" required /></div>
                <Button type="submit" className="w-full" disabled={busy || otp.length < 6}>Vérifier et continuer</Button>
              </form>
            )}
          </div>
        ) : (
          <p className="text-center text-muted-foreground">Connexion sécurisée à GuiLove Gifts…</p>
        )}
      </div>
    </div>
  );
}
