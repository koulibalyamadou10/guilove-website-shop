import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart } from "@/lib/cart";
import { productsQuery } from "@/lib/catalog";
import { formatGNF, GUILOVE_TEAM_PHONE } from "@/lib/format";
import {
  CARD_TEMPLATES, DELIVERY_FEES, IDENTITY_LABELS, PHONE_RE, isSlotAllowed, minDeliveryDate, useCheckoutState,
  type CheckoutState, type SlotConfig,
} from "@/lib/checkout";
import { createGiftOrder, startSimulatedPayment } from "@/lib/payments.functions";

export const Route = createFileRoute("/_authenticated/commande")({
  validateSearch: (s) => z.object({ etape: z.number().int().min(2).max(6).optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Commande — GuiLove Gifts" },
      { name: "description", content: "Destinataire, message, livraison et paiement de votre cadeau." },
      { property: "og:title", content: "Commande — GuiLove Gifts" },
      { property: "og:description", content: "Finalisez votre cadeau." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

const feesQuery = {
  queryKey: ["delivery-fees"],
  queryFn: async (): Promise<Record<"simple" | "romantic", number>> => {
    const { data } = await supabase.from("gift_settings").select("value").eq("key", "delivery_fees").maybeSingle();
    return { ...DELIVERY_FEES, ...((data?.value as Record<string, number> | undefined) ?? {}) };
  },
};

const slotsQuery = {
  queryKey: ["delivery-slots"],
  queryFn: async (): Promise<SlotConfig[]> => {
    const { data } = await supabase.from("gift_settings").select("value").eq("key", "delivery_slots").maybeSingle();
    return (data?.value as SlotConfig[] | undefined) ?? [];
  },
};

function validate(step: number, s: CheckoutState, slots: SlotConfig[]): string | null {
  if (step === 2) {
    if (s.recipientName.trim().length < 2) return "Indiquez le nom du destinataire.";
    if (!PHONE_RE.test(s.recipientPhone.trim())) return "Numéro du destinataire invalide.";
  }
  if (step === 3) {
    if (!s.message.trim()) return "Écrivez votre message.";
    if (!s.identityMode) return "Choisissez comment votre identité sera présentée.";
  }
  if (step === 4) {
    if (!s.deliveryMode) return "Choisissez un mode de livraison.";
    const slot = slots.find((x) => x.key === s.deliverySlot && x.enabled);
    if (!s.deliveryDate || !slot) return "Choisissez une date et un créneau.";
    if (!isSlotAllowed(s.deliveryDate, slot.start)) return "La livraison doit être programmée au moins 48 heures à l’avance.";
    if (!PHONE_RE.test(s.senderWhatsapp.trim())) return "Votre numéro WhatsApp est obligatoire.";
  }
  return null;
}

function Checkout() {
  const { etape } = Route.useSearch();
  const step = etape ?? 2;
  const navigate = useNavigate();
  const cart = useCart();
  const { state: s, update, loaded } = useCheckoutState();
  const products = useQuery(productsQuery);
  const slots = useQuery(slotsQuery);
  const createOrder = useServerFn(createGiftOrder);
  const startPay = useServerFn(startSimulatedPayment);
  const [busy, setBusy] = useState(false);
  const [serverTotal, setServerTotal] = useState<{ items: number; ok: boolean } | null>(null);
  const [order, setOrder] = useState<{ payment_reference: string; reference: string; total_gnf: number } | null>(null);
  const slotList = slots.data ?? [];
  const go = (n: number) => navigate({ to: "/commande", search: { etape: n } });

  useEffect(() => { if (loaded && cart.count === 0 && !order) navigate({ to: "/panier" }); }, [loaded, cart.count, order, navigate]);
  useEffect(() => {
    if (step < 5) return;
    supabase.rpc("gift_check_cart", { _items: cart.lines }).then(({ data }) => {
      const r = data as { ok: boolean; items: { price_gnf: number; requested: number }[] } | null;
      if (r) setServerTotal({ ok: r.ok, items: r.items.reduce((t, i) => t + (i.price_gnf ?? 0) * i.requested, 0) });
    });
  }, [step, cart.lines]);
  useEffect(() => { if (s.deliveryMode === "simple" && s.cardEnabled) update({ cardEnabled: false }); }, [s.deliveryMode, s.cardEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = new Map((products.data ?? []).map((p) => [p.id, p]));
  const fees = useQuery(feesQuery).data ?? DELIVERY_FEES;
  const fee = s.deliveryMode ? fees[s.deliveryMode] : 0;
  const minDate = minDeliveryDate(slotList);

  function next() {
    const err = validate(step, s, slotList);
    if (err) { toast.error(err); return; }
    go(step + 1);
  }

  async function pay(scenario: "success" | "failed" | "cancelled" | "pending" | "timeout") {
    for (const st of [2, 3, 4]) { const e = validate(st, s, slotList); if (e) { toast.error(e); go(st); return; } }
    if (!PHONE_RE.test((s.payerPhone || s.senderWhatsapp).trim())) { toast.error("Numéro de paiement invalide."); return; }
    setBusy(true);
    let o = order;
    if (!o) {
      const r = await createOrder({ data: {
        items: cart.lines, recipientName: s.recipientName, recipientPhone: s.recipientPhone.trim(), message: s.message,
        identityMode: s.identityMode as "revealed", deliveryMode: s.deliveryMode as "simple", deliveryDate: s.deliveryDate,
        deliverySlot: s.deliverySlot as "morning", senderWhatsapp: s.senderWhatsapp.trim(), payerPhone: (s.payerPhone || s.senderWhatsapp).trim(),
        cardEnabled: s.cardEnabled, cardTemplate: s.cardTemplate || null, cardText: s.cardText || null,
      } });
      if (!r.ok) { setBusy(false); toast.error(r.error); return; }
      o = r; setOrder(r);
    }
    const p = await startPay({ data: { paymentReference: o.payment_reference, scenario } });
    setBusy(false);
    if (!p.ok) { toast.error(p.error); return; }
    navigate({ to: "/paiement/$ref", params: { ref: o.payment_reference } });
  }

  const choice = (active: boolean) => `w-full rounded-2xl border p-4 text-left transition ${active ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/50"}`;
  const slotLabel = slotList.find((x) => x.key === s.deliverySlot);

  return (
    <div className="min-h-screen pb-36">
      <SiteHeader />
      <div className="mx-auto max-w-xl px-4 pt-6">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent" data-testid="step">Étape {step}/6</p>
          <p className="text-xs text-muted-foreground">{Math.round((step / 6) * 100)} %</p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={1} aria-valuemax={6} aria-valuenow={step}>
          <div className="h-full rounded-full bg-rose-gradient transition-[width] duration-500" style={{ width: `${(step / 6) * 100}%` }} />
        </div>

        {step === 2 && (
          <section className="mt-6 space-y-4">
            <h1 className="text-3xl">Destinataire</h1>
            <p className="text-sm text-muted-foreground">GuiLove Team contactera cette personne pour organiser la remise. Aucune adresse ne vous est demandée.</p>
            <div className="space-y-1.5"><Label htmlFor="rn">Nom du destinataire</Label><Input id="rn" maxLength={100} value={s.recipientName} onChange={(e) => update({ recipientName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="rp">Numéro de téléphone</Label><Input id="rp" type="tel" inputMode="tel" placeholder="+224 6XX XX XX XX" value={s.recipientPhone} onChange={(e) => update({ recipientPhone: e.target.value })} /></div>
          </section>
        )}

        {step === 3 && (
          <section className="mt-6 space-y-4">
            <h1 className="text-3xl">Message et identité</h1>
            <div className="space-y-1.5">
              <Label htmlFor="msg">Votre message</Label>
              <Textarea id="msg" rows={5} maxLength={1000} value={s.message} onChange={(e) => update({ message: e.target.value })} />
              <p className="text-right text-xs text-muted-foreground">{s.message.length}/1000</p>
            </div>
            <div className="space-y-2" role="radiogroup" aria-label="Identité">
              {(Object.keys(IDENTITY_LABELS) as (keyof typeof IDENTITY_LABELS)[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={s.identityMode === k} className={choice(s.identityMode === k)} onClick={() => update({ identityMode: k })}>
                  <p className="font-semibold">{IDENTITY_LABELS[k]}</p>
                  <p className="text-xs text-muted-foreground">
                    {k === "revealed" && "Le destinataire sait que le cadeau vient de vous."}
                    {k === "anonymous" && "GuiLove Team ne révélera jamais votre identité."}
                    {k === "revealed_after" && "Votre identité est dévoilée seulement à la fin de la remise."}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="mt-6 space-y-5">
            <h1 className="text-3xl">Livraison</h1>
            <div className="space-y-2">
              <button type="button" className={choice(s.deliveryMode === "simple")} onClick={() => update({ deliveryMode: "simple" })}>
                <div className="flex justify-between"><p className="font-semibold">Livraison simple</p><p className="text-accent">{formatGNF(fees.simple)}</p></div>
                <p className="text-xs text-muted-foreground">Remise normale par un livreur.</p>
              </button>
              <button type="button" className={choice(s.deliveryMode === "romantic")} onClick={() => update({ deliveryMode: "romantic" })}>
                <div className="flex justify-between"><p className="font-semibold">Livraison romantique</p><p className="text-accent">{formatGNF(fees.romantic)}</p></div>
                <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                  <li>Accompagnateur et présentation romantique</li><li>Musique douce et lecture de votre message</li>
                  <li>Vidéo souvenir si le destinataire accepte</li><li>Carte personnalisée gratuite et facultative</li>
                </ul>
              </button>
            </div>

            {s.deliveryMode === "romantic" && (
              <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={s.cardEnabled} onChange={(e) => update({ cardEnabled: e.target.checked })} /> Ajouter une carte personnalisée (gratuite)
                </label>
                {s.cardEnabled && (<>
                  <div className="flex gap-2">{CARD_TEMPLATES.map((t) => (
                    <button key={t.key} type="button" onClick={() => update({ cardTemplate: t.key })} className={`flex-1 rounded-xl border p-2 text-xs ${s.cardTemplate === t.key ? "border-primary" : "border-border"}`}>{t.emoji} {t.label}</button>
                  ))}</div>
                  <Textarea rows={3} maxLength={300} placeholder="Texte de la carte" value={s.cardText} onChange={(e) => update({ cardText: e.target.value })} />
                  <div className="rounded-xl bg-gradient-to-br from-primary/30 to-accent/20 p-5 text-center" aria-label="Aperçu de la carte">
                    <p className="text-3xl">{CARD_TEMPLATES.find((t) => t.key === s.cardTemplate)?.emoji}</p>
                    <p className="mt-2 whitespace-pre-line font-display italic">{s.cardText || "Votre texte apparaîtra ici"}</p>
                  </div>
                </>)}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="dd">Date de livraison</Label>
              <Input id="dd" type="date" min={minDate} value={s.deliveryDate} onChange={(e) => update({ deliveryDate: e.target.value })} />
              <p className="text-xs text-muted-foreground">Minimum 48 heures à l’avance (heure de Conakry).</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {slotList.filter((x) => x.enabled).map((x) => {
                const ok = !!s.deliveryDate && isSlotAllowed(s.deliveryDate, x.start);
                return (
                  <button key={x.key} type="button" disabled={!ok} onClick={() => update({ deliverySlot: x.key })}
                    className={`rounded-xl border p-2 text-xs disabled:opacity-40 ${s.deliverySlot === x.key && ok ? "border-primary bg-primary/10" : "border-border"}`}>
                    <p className="font-semibold">{x.label}</p><p className="text-muted-foreground">{x.start}–{x.end}</p>
                  </button>
                );
              })}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa">Votre numéro WhatsApp</Label>
              <Input id="wa" type="tel" inputMode="tel" placeholder="+224 6XX XX XX XX" value={s.senderWhatsapp} onChange={(e) => update({ senderWhatsapp: e.target.value })} />
              <p className="text-xs text-muted-foreground">Pour les informations de commande{s.deliveryMode === "romantic" ? " et la vidéo souvenir" : ""}. GuiLove Team : {GUILOVE_TEAM_PHONE}.</p>
            </div>
          </section>
        )}

        {step === 5 && (
          <section className="mt-6 space-y-4" data-testid="summary">
            <h1 className="text-3xl">Récapitulatif</h1>
            <div className="rounded-2xl border border-border bg-card p-4 text-sm">
              {cart.lines.map((l) => { const p = byId.get(l.product_id); return p && (
                <div key={l.product_id} className="flex justify-between py-1"><span>{p.name} × {l.quantity}</span><span>{formatGNF(p.price_gnf * l.quantity)}</span></div>
              ); })}
            </div>
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 rounded-2xl border border-border bg-card p-4 text-sm">
              <dt className="text-muted-foreground">Destinataire</dt><dd>{s.recipientName}</dd>
              <dt className="text-muted-foreground">Numéro</dt><dd>{s.recipientPhone}</dd>
              <dt className="text-muted-foreground">Message</dt><dd className="whitespace-pre-line">{s.message}</dd>
              <dt className="text-muted-foreground">Identité</dt><dd>{s.identityMode && IDENTITY_LABELS[s.identityMode]}</dd>
              <dt className="text-muted-foreground">Livraison</dt><dd>{s.deliveryMode === "romantic" ? "Romantique" : "Simple"} — {formatGNF(fee)}</dd>
              {s.deliveryMode === "romantic" && s.cardEnabled && (<><dt className="text-muted-foreground">Carte</dt><dd>{CARD_TEMPLATES.find((t) => t.key === s.cardTemplate)?.label} — « {s.cardText} »</dd></>)}
              <dt className="text-muted-foreground">Date</dt><dd>{s.deliveryDate && new Date(s.deliveryDate + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Conakry" })}</dd>
              <dt className="text-muted-foreground">Créneau</dt><dd>{slotLabel ? `${slotLabel.label} (${slotLabel.start}–${slotLabel.end})` : ""}</dd>
              <dt className="text-muted-foreground">WhatsApp</dt><dd>{s.senderWhatsapp}</dd>
            </dl>
            <div className="rounded-2xl border border-primary/50 bg-card p-4 text-sm">
              <div className="flex justify-between"><span>Total articles</span><span>{serverTotal ? formatGNF(serverTotal.items) : "…"}</span></div>
              <div className="flex justify-between"><span>Frais de livraison</span><span>{formatGNF(fee)}</span></div>
              <div className="mt-2 flex justify-between text-lg font-semibold"><span>Total</span><span data-testid="final-total">{serverTotal ? formatGNF(serverTotal.items + fee) : "…"}</span></div>
              <p className="mt-1 text-xs text-muted-foreground">Prix vérifiés par le serveur. Après paiement, la date ne pourra plus être modifiée par vous.</p>
              {serverTotal && !serverTotal.ok && <p className="mt-2 text-destructive">Un article n’est plus disponible. <Link to="/panier" className="underline">Modifier le panier</Link></p>}
            </div>
          </section>
        )}

        {step === 6 && (
          <section className="mt-6 space-y-4">
            <h1 className="text-3xl">Paiement Djomy</h1>
            <div className="space-y-1.5">
              <Label htmlFor="pp">Numéro Mobile Money payeur</Label>
              <Input id="pp" type="tel" inputMode="tel" placeholder={s.senderWhatsapp} value={s.payerPhone} onChange={(e) => update({ payerPhone: e.target.value })} />
              <p className="text-xs text-muted-foreground">En cas de remboursement, il sera effectué sur ce même numéro.</p>
            </div>
            <p className="text-lg">Montant : <strong>{order ? formatGNF(order.total_gnf) : serverTotal ? formatGNF(serverTotal.items + fee) : "…"}</strong></p>
            <div className="rounded-2xl border border-warning/60 bg-warning/10 p-4">
              <p className="text-sm font-semibold text-warning">Mode simulation — aucun débit réel, aucun appel à Djomy</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button disabled={busy} onClick={() => pay("success")}>Simuler : succès</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("pending")}>Simuler : en cours</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("failed")}>Simuler : échec</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("cancelled")}>Simuler : annulation</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("timeout")} className="col-span-2">Simuler : délai dépassé</Button>
              </div>
            </div>
          </section>
        )}
      </div>

      {step < 6 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-xl gap-2 p-4">
            <Button variant="secondary" className="flex-1" onClick={() => (step === 2 ? navigate({ to: "/panier" }) : go(step - 1))}>Retour</Button>
            <Button className="flex-1" disabled={step === 5 && !!serverTotal && !serverTotal.ok} onClick={next}>Continuer</Button>
          </div>
        </div>
      )}
      {step === 6 && (
        <div className="mx-auto max-w-xl px-4 pt-4"><Button variant="ghost" onClick={() => go(5)}>Retour au récapitulatif</Button></div>
      )}
    </div>
  );
}
