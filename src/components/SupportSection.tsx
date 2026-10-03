import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, MessageCircle, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/hooks/use-auth";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WHATSAPP_URL, fmtDateTime } from "@/lib/orders";

export const SUPPORT_REASONS = [
  "Suivi de commande", "Livraison", "Destinataire injoignable", "Modification liée à la livraison",
  "Paiement", "Remboursement", "Problème avec un article", "Vidéo souvenir", "Autre",
] as const;
export const SUPPORT_STATUS: Record<string, string> = { new: "Nouvelle", in_progress: "En cours", resolved: "Résolue", closed: "Fermée" };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

type Req = { id: string; reference: string; reason: string; status: string; created_at: string };

export function SupportSection({ orderId, orderReference, senderWhatsapp }: { orderId: string; orderReference: string; senderWhatsapp?: string }) {
  const { user } = useAuthUser();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [wa, setWa] = useState("");
  const [reason, setReason] = useState("");
  const [desc, setDesc] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ref: string; url: string } | null>(null);

  const history = useQuery({
    queryKey: ["support", orderId],
    queryFn: async () => ((await supabase.from("gift_support_requests" as never).select("id, reference, reason, status, created_at").eq("order_id", orderId).order("created_at", { ascending: false })).data ?? []) as Req[],
  });
  const profile = useQuery({
    queryKey: ["support-profile", user?.id], enabled: !!user,
    queryFn: async () => (await supabase.from("profiles").select("first_name, last_name, full_name").eq("id", user!.id).maybeSingle()).data,
  });

  useEffect(() => {
    if (!open) return;
    const p = profile.data;
    setName((v) => v || [p?.first_name, p?.last_name].filter(Boolean).join(" ") || p?.full_name || "");
    setEmail((v) => v || user?.email || "");
    setWa((v) => v || senderWhatsapp || "");
  }, [open, profile.data, user, senderWhatsapp]);

  const valid = name.trim().length >= 2 && EMAIL_RE.test(email.trim()) && /^\d{8,15}$/.test(wa.replace(/\D/g, "")) && !!reason && desc.trim().length >= 5;

  async function submit() {
    if (!valid || busy || !user) return;
    if (file && (!ALLOWED.includes(file.type) || file.size > 10 * 1024 * 1024)) { toast.error("Pièce jointe : image ou PDF de 10 Mo maximum."); return; }
    setBusy(true);
    const win = window.open("", "_blank");
    try {
      let path: string | null = null;
      if (file) {
        path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_").slice(-60)}`;
        const { error } = await supabase.storage.from("support-attachments").upload(path, file);
        if (error) throw new Error("Envoi de la pièce jointe impossible.");
      }
      const { data, error } = await supabase.rpc("gift_create_support_request" as never, {
        _order_reference: orderReference, _full_name: name, _email: email, _whatsapp: wa,
        _reason: reason, _description: desc, _attachment_path: path,
      } as never);
      if (error) throw new Error(error.message);
      const ref = (data as { reference: string }).reference;
      const text = `Bonjour GuiLove Team,\n\nJe vous contacte concernant ma commande #${orderReference}.\n\nRéférence assistance : ${ref}\n\nNom : ${name.trim()}\n\nMotif : ${reason}\n\nProblème : ${desc.trim()}\n\nMerci de m'aider concernant cette demande.`;
      const url = `${WHATSAPP_URL}?text=${encodeURIComponent(text)}`;
      setDone({ ref, url });
      if (win) win.location.href = url;
      qc.invalidateQueries({ queryKey: ["support", orderId] });
      setDesc(""); setReason(""); setFile(null);
    } catch (e) {
      win?.close();
      toast.error(e instanceof Error ? e.message : "Erreur, réessayez.");
    } finally { setBusy(false); }
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-4" data-testid="support">
      <h2 className="flex items-center gap-2 text-lg"><LifeBuoy className="h-5 w-5 text-accent" /> Assistance</h2>
      <Button className="mt-3 w-full" onClick={() => { setDone(null); setOpen(true); }}>Contacter GuiLove Team</Button>
      {(history.data?.length ?? 0) > 0 && (
        <ul className="mt-4 space-y-2">
          {history.data!.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-secondary/50 px-3 py-2 text-sm">
              <div><p className="font-mono text-xs">{r.reference}</p><p>{r.reason}</p><p className="text-xs text-muted-foreground">{fmtDateTime(r.created_at)}</p></div>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs">{SUPPORT_STATUS[r.status] ?? r.status}</span>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="text-left">
            <SheetTitle>Besoin d'aide pour votre cadeau ?</SheetTitle>
            <SheetDescription>Remplissez ce formulaire avant de contacter GuiLove Team sur WhatsApp.</SheetDescription>
          </SheetHeader>
          {done ? (
            <div className="space-y-4 py-6 text-center">
              <p className="text-sm">Demande enregistrée</p>
              <p className="font-mono text-lg font-semibold">{done.ref}</p>
              <a href={done.url} target="_blank" rel="noopener noreferrer"
                className="pressable flex items-center justify-center gap-2 rounded-full bg-success px-4 py-3 text-sm font-semibold text-success-foreground">
                <MessageCircle className="h-4 w-4" /> Ouvrir WhatsApp
              </a>
            </div>
          ) : (
            <div className="space-y-3 py-4">
              <div className="space-y-1.5"><Label htmlFor="s-order">Numéro de commande</Label><Input id="s-order" value={orderReference} readOnly disabled /></div>
              <div className="space-y-1.5"><Label htmlFor="s-name">Nom et prénom</Label><Input id="s-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="s-email">Adresse e-mail</Label><Input id="s-email" type="email" maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="s-wa">Numéro WhatsApp</Label><Input id="s-wa" type="tel" inputMode="tel" placeholder="+224 6XX XX XX XX" value={wa} onChange={(e) => setWa(e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Motif de la demande</Label>
                <div className="flex flex-wrap gap-2">
                  {SUPPORT_REASONS.map((r) => (
                    <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r}
                      className={`pressable rounded-full border px-3 py-1.5 text-xs ${reason === r ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground"}`}>{r}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="s-desc">Décrivez votre problème</Label><Textarea id="s-desc" rows={4} maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label htmlFor="s-file" className="flex items-center gap-1.5"><Paperclip className="h-4 w-4" /> Pièce jointe (facultative)</Label>
                <Input id="s-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              <Button className="w-full" disabled={!valid || busy} onClick={submit}>
                <MessageCircle /> {busy ? "Enregistrement…" : "Continuer vers WhatsApp"}
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}
