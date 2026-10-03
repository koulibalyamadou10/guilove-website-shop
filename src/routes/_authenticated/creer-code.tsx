import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getPinStatus, savePin } from "@/lib/account.functions";
import { SiteHeader } from "@/components/SiteHeader";
import { PinInput } from "@/components/PinInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/creer-code")({
  head: () => ({
    meta: [
      { title: "Créez votre code personnel — GuiLove Gifts" },
      { name: "description", content: "Choisissez votre code à 5 chiffres pour vos prochaines connexions." },
      { property: "og:title", content: "Code personnel — GuiLove Gifts" },
      { property: "og:description", content: "Connexion rapide avec votre code personnel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CreatePin,
});

function CreatePin() {
  const navigate = useNavigate();
  const status = useServerFn(getPinStatus);
  const save = useServerFn(savePin);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { status().then((r) => { if (r.hasPin) navigate({ to: "/", replace: true }); }).catch(() => {}); }, [status, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pin.length !== 5) { toast.error("Le code doit comporter 5 chiffres."); return; }
    if (pin !== pin2) { toast.error("Les deux codes ne correspondent pas."); return; }
    setBusy(true);
    const r = await save({ data: { pin } }).catch(() => ({ ok: false as const, error: "Enregistrement impossible." }));
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success("Code personnel enregistré. Bienvenue sur GuiLove.shop !");
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="min-h-screen"><SiteHeader />
      <form onSubmit={submit} className="mx-auto max-w-sm space-y-5 px-4 py-12">
        <div>
          <h1 className="text-3xl">Créez votre code personnel</h1>
          <p className="mt-2 text-sm text-muted-foreground">Choisissez 5 chiffres. Ce code restera valable pour vos prochaines connexions, jusqu’à ce que vous le changiez dans Mon profil. Ne le communiquez à personne.</p>
        </div>
        <div className="space-y-1.5"><Label htmlFor="pin1">Code à 5 chiffres</Label><PinInput id="pin1" value={pin} onChange={setPin} /></div>
        <div className="space-y-1.5"><Label htmlFor="pin2">Confirmez le code</Label><PinInput id="pin2" value={pin2} onChange={setPin2} /></div>
        <Button type="submit" className="w-full" disabled={busy}>Enregistrer mon code</Button>
      </form>
    </div>
  );
}
