import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** New address applies only after its code is verified; the current address stays active meanwhile. */
export function EmailChange({ currentEmail }: { currentEmail: string }) {
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [oldCode, setOldCode] = useState("");
  const [busy, setBusy] = useState(false);
  const target = newEmail.trim().toLowerCase();

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (target === currentEmail.toLowerCase()) { toast.error("C’est déjà votre adresse actuelle."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ email: target });
    setBusy(false);
    if (error) {
      toast.error(/registered|exists|already/i.test(error.message) ? "Cette adresse e-mail est déjà utilisée par un autre compte."
        : error.status === 429 ? "Trop de demandes. Patientez avant de réessayer." : "Demande impossible : " + error.message);
      return;
    }
    setSent(true);
    toast.success("Code envoyé. Votre adresse actuelle reste active jusqu’à la validation.");
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r1 = await supabase.auth.verifyOtp({ email: target, token: code.trim(), type: "email_change" });
    if (r1.error) { setBusy(false); toast.error("Code incorrect ou expiré."); return; }
    if (oldCode.trim()) await supabase.auth.verifyOtp({ email: currentEmail, token: oldCode.trim(), type: "email_change" });
    const { data } = await supabase.auth.getUser();
    setBusy(false);
    if (data.user?.email?.toLowerCase() === target) { toast.success("Nouvelle adresse e-mail enregistrée."); window.location.reload(); }
    else toast.message("Code accepté. Saisissez aussi le code reçu sur votre adresse actuelle pour terminer.");
  }

  if (!open) return <button type="button" className="mt-4 text-sm text-accent" onClick={() => setOpen(true)}>Changer d’adresse e-mail</button>;
  return (
    <div className="mt-5 space-y-3 border-t border-border pt-4">
      <h3 className="text-base">Changer d’adresse e-mail</h3>
      {!sent ? (
        <form onSubmit={request} className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="ne">Nouvelle adresse e-mail</Label>
            <Input id="ne" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required maxLength={200} /></div>
          <p className="text-xs text-muted-foreground">Votre adresse actuelle reste utilisée tant que la nouvelle n’est pas vérifiée par un code.</p>
          <Button type="submit" disabled={busy}>Recevoir un code</Button>
        </form>
      ) : (
        <form onSubmit={confirm} className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="nc">Code reçu sur {target}</Label>
            <Input id="nc" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))} required /></div>
          <div className="space-y-1.5"><Label htmlFor="oc">Code reçu sur {currentEmail} (si vous en avez reçu un)</Label>
            <Input id="oc" inputMode="numeric" value={oldCode} onChange={(e) => setOldCode(e.target.value.replace(/\D/g, "").slice(0, 10))} /></div>
          <Button type="submit" disabled={busy || code.length < 6}>Valider la nouvelle adresse</Button>
        </form>
      )}
    </div>
  );
}
