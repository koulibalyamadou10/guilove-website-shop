import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { exchangeSsoCode } from "@/lib/sso.functions";
import { SiteHeader } from "@/components/SiteHeader";

export const Route = createFileRoute("/sso")({
  validateSearch: (s) => z.object({ code: z.string().optional() }).parse(s),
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

function SsoPage() {
  const { code: searchCode } = Route.useSearch();
  const exchange = useServerFn(exchangeSsoCode);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const code = new URLSearchParams(window.location.search).get("code") ?? searchCode;
    // remove the code from the address bar / history immediately
    window.history.replaceState(null, "", "/sso");
    if (!code) { setError("Lien de connexion invalide."); return; }
    (async () => {
      const r = await exchange({ data: { code } });
      if (!r.ok) { setError(r.error); return; }
      const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: r.tokenHash });
      if (error) { setError("Connexion impossible."); return; }
      navigate({ to: "/", replace: true });
    })();
  }, [searchCode, exchange, navigate]);

  return (
    <div className="min-h-screen"><SiteHeader />
      <div className="mx-auto max-w-sm px-4 py-20 text-center">
        {error ? (<><p>{error}</p><Link to="/auth" className="mt-4 inline-block text-accent">Se connecter autrement</Link></>)
          : <p className="text-muted-foreground">Connexion sécurisée depuis GuiLove…</p>}
      </div>
    </div>
  );
}
