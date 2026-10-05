import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { haptic } from "@/lib/haptics";
import { ConfirmSheet } from "@/components/ConfirmSheet";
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
import { createGiftOrder, startSimulatedPayment, startDjomyPayment, getPaymentMode } from "@/lib/payments.functions";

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
  const startDjomy = useServerFn(startDjomyPayment);
  const fetchMode = useServerFn(getPaymentMode);
  const mode = useQuery({ queryKey: ["payment-mode"], queryFn: () => fetchMode(), staleTime: 60_000 });
  const [busy, setBusy] = useState(false);
  const [serverTotal, setServerTotal] = useState<{ items: number; ok: boolean } | null>(null);
  const [order, setOrder] = useState<{ payment_reference: string; reference: string; total_gnf: number } | null>(null);
  const slotList = slots.data ?? [];
  const go = (n: number) => navigate({ to: "/commande", search: { etape: n } });
  const prevStep = useRef(step);
  const dir = step >= prevStep.current ? "slide-from-right" : "slide-from-left";
  useEffect(() => { prevStep.current = step; window.scrollTo({ top: 0, behavior: "smooth" }); }, [step]);
  const [touched, setTouched] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  useEffect(() => setTouched(false), [step]);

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
    if (err) { haptic("error"); setTouched(true); return; }
    haptic("tap");
    go(step + 1);
  }

  async function pay(scenario: "success" | "failed" | "cancelled" | "pending" | "timeout" | "djomy") {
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
    if (scenario === "djomy") {
      const d = await startDjomy({ data: { paymentReference: o.payment_reference, origin: window.location.origin } });
      if (!d.ok) { setBusy(false); haptic("error"); toast.error(d.error); return; }
      if (d.redirectUrl) { window.location.href = d.redirectUrl; return; }
      setBusy(false);
      navigate({ to: "/paiement/$ref", params: { ref: o.payment_reference } });
      return;
    }
    const p = await startPay({ data: { paymentReference: o.payment_reference, scenario } });
    setBusy(false);
    if (!p.ok) { haptic("error"); toast.error(p.error); return; }
    haptic("success");
    navigate({ to: "/paiement/$ref", params: { ref: o.payment_reference } });
  }

  const choice = (active: boolean) => `relative w-full rounded-2xl border p-4 pr-12 text-left transition duration-200 active:scale-[0.98] ${active ? "-translate-y-0.5 border-success bg-success/10" : "border-border bg-card hover:border-primary/50"}`;
  const Tick = ({ on }: { on: boolean }) => on ? <span className="scale-in-soft absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-success text-success-foreground" aria-label="Choix enregistré"><Check className="h-3.5 w-3.5" /></span> : null;
  const okCls = (on: boolean) => on ? "border-success pr-10 focus-visible:ring-success/40" : "";
  const V = ({ on, top }: { on: boolean; top?: boolean }) => on ? <span className={`scale-in-soft pointer-events-none absolute right-3 grid h-5 w-5 place-items-center rounded-full bg-success text-success-foreground ${top ? "top-3" : "top-1/2 -translate-y-1/2"}`} aria-label="Validé"><Check className="h-3 w-3" /></span> : null;
  const nameOk = s.recipientName.trim().length >= 2;
  const phoneOk = PHONE_RE.test(s.recipientPhone.trim());
  const msgOk = s.message.trim().length > 0;
  const dateOk = !!s.deliveryDate && s.deliveryDate >= minDate;
  const waOk = PHONE_RE.test(s.senderWhatsapp.trim());
  const payOk = PHONE_RE.test((s.payerPhone || "").trim());
  const pick = (patch: Partial<CheckoutState>) => { haptic("tap"); update(patch); };
  const stepError = step < 6 ? validate(step, s, slotList) : null;
  const fieldErr = (bad: boolean) => touched && bad;
  const Err = ({ show, children }: { show: boolean; children: React.ReactNode }) => show ? <p className="shake text-xs text-destructive">{children}</p> : null;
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
          <div className="h-full rounded-full bg-rose-gradient transition-[width] duration-500 ease-out" style={{ width: `${(step / 6) * 100}%` }} />
        </div>
        <ol className="mt-3 flex justify-between" aria-hidden>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <li key={i} className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold transition-colors duration-300 ${i < step ? "bg-success text-success-foreground" : i === step ? "border-2 border-primary text-accent" : "bg-secondary text-muted-foreground"}`}>
              {i < step ? <Check key={`c${i}`} className="scale-in-soft h-3 w-3" /> : i}
            </li>
          ))}
        </ol>
        <div key={step} className={dir} onBlur={() => setTouched(true)}>

        {step === 2 && (
          <section className="mt-6 space-y-4">
            <h1 className="text-3xl">À qui offrez-vous ce cadeau ?</h1>
            <p className="text-sm text-muted-foreground">Indiquez simplement le nom et le numéro du destinataire. L’équipe GuiLove Gifts le contactera directement pour organiser la livraison en toute discrétion. Vous n’avez pas besoin de renseigner son adresse.</p>
            <div className="space-y-1.5"><Label htmlFor="rn">Nom du destinataire</Label><div className="relative"><Input id="rn" maxLength={100} placeholder="Ex. : Aïssatou Bah" className={okCls(nameOk)} aria-invalid={fieldErr(!nameOk)} value={s.recipientName} onChange={(e) => update({ recipientName: e.target.value })} /><V on={nameOk} /></div><Err show={fieldErr(!nameOk)}>Merci d’indiquer le nom du destinataire (2 caractères minimum).</Err></div>
            <div className="space-y-1.5"><Label htmlFor="rp">Numéro de téléphone du destinataire</Label><div className="relative"><Input id="rp" type="tel" inputMode="tel" placeholder="+224 6XX XX XX XX" className={okCls(phoneOk)} aria-invalid={fieldErr(!phoneOk)} value={s.recipientPhone} onChange={(e) => update({ recipientPhone: e.target.value })} /><V on={phoneOk} /></div><Err show={fieldErr(!phoneOk)}>Ce numéro semble incomplet. Exemple : +224 6XX XX XX XX</Err></div>
          </section>
        )}

        {step === 3 && (
          <section className="mt-6 space-y-4">
            <h1 className="text-3xl">Votre message</h1>
            <p className="text-sm text-muted-foreground">Écrivez quelques mots du cœur, puis choisissez comment votre identité sera présentée au destinataire.</p>
            <div className="space-y-1.5">
              <Label htmlFor="msg">Message pour le destinataire</Label>
              <div className="relative"><Textarea id="msg" rows={5} maxLength={1000} placeholder="Écrivez ici votre message…" className={okCls(msgOk)} value={s.message} onChange={(e) => update({ message: e.target.value })} /><V on={msgOk} top /></div>
              <p className="text-right text-xs text-muted-foreground">{s.message.length}/1000</p>
            </div>
            <div className="space-y-2" role="radiogroup" aria-label="Identité">
              {(Object.keys(IDENTITY_LABELS) as (keyof typeof IDENTITY_LABELS)[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={s.identityMode === k} className={choice(s.identityMode === k)} onClick={() => pick({ identityMode: k })}>
                  <Tick on={s.identityMode === k} />
                  <p className="font-semibold">{IDENTITY_LABELS[k]}</p>
                  <p className="text-xs text-muted-foreground">
                    {k === "revealed" && "Le destinataire saura dès la remise que ce cadeau vient de vous."}
                    {k === "anonymous" && "Votre identité restera strictement confidentielle, à aucun moment elle ne sera révélée."}
                    {k === "revealed_after" && "Laissez planer le mystère : votre nom sera dévoilé une fois le cadeau remis."}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="mt-6 space-y-5">
            <h1 className="text-3xl">Livraison</h1>
            <p className="text-sm text-muted-foreground">Choisissez la façon dont votre cadeau sera remis, puis la date et le créneau qui vous conviennent.</p>
            <div className="space-y-2">
              <button type="button" className={choice(s.deliveryMode === "simple")} role="radio" aria-checked={s.deliveryMode === "simple"} onClick={() => pick({ deliveryMode: "simple" })}>
                <Tick on={s.deliveryMode === "simple"} />
                <div className="flex justify-between gap-2"><p className="font-semibold">Livraison simple</p><p className="text-accent">{formatGNF(fees.simple)}</p></div>
                <p className="text-xs text-muted-foreground">Votre cadeau est remis avec soin par un livreur GuiLove Gifts.</p>
              </button>
              <button type="button" className={choice(s.deliveryMode === "romantic")} role="radio" aria-checked={s.deliveryMode === "romantic"} onClick={() => pick({ deliveryMode: "romantic" })}>
                <Tick on={s.deliveryMode === "romantic"} />
                <div className="flex justify-between gap-2"><p className="font-semibold">Livraison romantique</p><p className="text-accent">{formatGNF(fees.romantic)}</p></div>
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
                    <button key={t.key} type="button" onClick={() => pick({ cardTemplate: t.key })} className={`flex-1 rounded-xl border p-2 text-xs transition active:scale-95 ${s.cardTemplate === t.key ? "border-success bg-success/10" : "border-border"}`}>{s.cardTemplate === t.key && <Check className="mr-1 inline h-3 w-3 text-success" />}{t.emoji} {t.label}</button>
                  ))}</div>
                  <div className="relative"><Textarea rows={3} maxLength={300} placeholder="Le texte qui figurera sur votre carte" className={okCls(!!s.cardText.trim())} value={s.cardText} onChange={(e) => update({ cardText: e.target.value })} /><V on={!!s.cardText.trim()} top /></div>
                  <div className="rounded-xl bg-gradient-to-br from-primary/30 to-accent/20 p-5 text-center" aria-label="Aperçu de la carte">
                    <p className="text-3xl">{CARD_TEMPLATES.find((t) => t.key === s.cardTemplate)?.emoji}</p>
                    <p className="mt-2 whitespace-pre-line font-display italic">{s.cardText || "Votre texte apparaîtra ici"}</p>
                  </div>
                </>)}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="dd">Date de livraison</Label>
              <div className="relative"><Input id="dd" type="date" min={minDate} className={okCls(dateOk)} value={s.deliveryDate} onChange={(e) => update({ deliveryDate: e.target.value })} /><V on={dateOk} /></div>
              <p className="text-xs text-muted-foreground">Pour une préparation soignée, la livraison se programme au moins 48 heures à l’avance (heure de Conakry).</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {slotList.filter((x) => x.enabled).map((x) => {
                const ok = !!s.deliveryDate && isSlotAllowed(s.deliveryDate, x.start);
                const sel = s.deliverySlot === x.key && ok;
                return (
                  <button key={x.key} type="button" disabled={!ok} onClick={() => pick({ deliverySlot: x.key })} aria-pressed={sel}
                    className={`relative rounded-xl border p-2.5 text-xs transition duration-200 active:scale-95 disabled:opacity-40 ${sel ? "-translate-y-0.5 border-success bg-success/10" : "border-border"}`}>
                    {sel && <span className="scale-in-soft absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-success text-success-foreground"><Check className="h-3 w-3" /></span>}
                    <p className="font-semibold">{x.label}</p><p className="text-muted-foreground">{x.start}–{x.end}</p>
                  </button>
                );
              })}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa">Votre numéro WhatsApp</Label>
              <div className="relative"><Input id="wa" type="tel" inputMode="tel" placeholder="+224 6XX XX XX XX" className={okCls(waOk)} aria-invalid={fieldErr(!waOk)} value={s.senderWhatsapp} onChange={(e) => update({ senderWhatsapp: e.target.value })} /><V on={waOk} /></div>
              <Err show={fieldErr(!waOk)}>Merci d’indiquer un numéro WhatsApp valide.</Err>
              <p className="text-xs text-muted-foreground">Nous vous tiendrons informé de chaque étape de votre commande{s.deliveryMode === "romantic" ? " et vous enverrons la vidéo souvenir" : ""}.</p>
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
            <h1 className="text-3xl">Paiement sécurisé</h1>
            <div className="space-y-1.5">
              <Label htmlFor="pp">Numéro Mobile Money du payeur</Label>
              <div className="relative"><Input id="pp" type="tel" inputMode="tel" placeholder={s.senderWhatsapp} className={okCls(payOk)} value={s.payerPhone} onChange={(e) => update({ payerPhone: e.target.value })} /><V on={payOk} /></div>
              <p className="text-xs text-muted-foreground">Laissez vide pour utiliser votre numéro WhatsApp. En cas de remboursement, il sera effectué sur ce même numéro.</p>
            </div>
            <p className="text-lg">Montant : <strong>{order ? formatGNF(order.total_gnf) : serverTotal ? formatGNF(serverTotal.items + fee) : "…"}</strong></p>
            <div className="rounded-2xl border border-warning/60 bg-warning/10 p-4">
              {busy && <p className="mb-3 flex items-center gap-2 text-sm font-semibold" role="status"><Loader2 className="h-4 w-4 animate-spin" /> Vérification du paiement…</p>}
              {mode.data?.djomy ? (<>
                <p className="text-sm font-semibold text-warning">Paiement sécurisé Djomy{mode.data.env === "sandbox" ? " — mode test (sandbox), aucun débit réel" : ""}</p>
                <Button disabled={busy} size="lg" className="mt-3 w-full" onClick={() => pay("djomy")}>Payer avec Djomy</Button>
              </>) : (<>
              <p className="text-sm font-semibold text-warning">Mode simulation — aucun débit réel, aucun appel à Djomy</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button disabled={busy} onClick={() => pay("success")}>Simuler : succès</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("pending")}>Simuler : en cours</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("failed")}>Simuler : échec</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("cancelled")}>Simuler : annulation</Button>
                <Button disabled={busy} variant="secondary" onClick={() => pay("timeout")} className="col-span-2">Simuler : délai dépassé</Button>
              </div>
              </>)}
            </div>
          </section>
        )}
        </div>
      </div>

      {step < 6 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
          <div className="mx-auto max-w-xl px-4 pt-3 pb-4">
            {stepError && <p className="mb-2 text-center text-xs text-muted-foreground">{stepError}</p>}
            <div className="flex gap-3">
              <Button variant="secondary" size="lg" className="w-[34%]" onClick={() => { haptic("tap"); step === 2 ? setLeaveOpen(true) : go(step - 1); }}>← Retour</Button>
              <Button size="lg" className="flex-1 transition-[filter,opacity,transform] duration-300" aria-disabled={!!stepError}
                disabled={!!stepError || (step === 5 && (!serverTotal || !serverTotal.ok))} onClick={next}>Suivant →</Button>
            </div>
          </div>
        </div>
      )}
      {step === 6 && (
        <div className="mx-auto max-w-xl px-4 pt-4"><Button variant="ghost" disabled={busy} onClick={() => go(5)}>← Retour au récapitulatif</Button></div>
      )}
      <ConfirmSheet open={leaveOpen} onOpenChange={setLeaveOpen} title="Revenir au panier ?"
        description="Vos informations saisies sont conservées. Vous pourrez reprendre à tout moment."
        confirmLabel="Revenir au panier" cancelLabel="Rester ici" onConfirm={() => navigate({ to: "/panier" })} />
    </div>
  );
}
