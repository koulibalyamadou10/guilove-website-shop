import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { rpc, useAccess } from "@/lib/admin";
import { formatGNF } from "@/lib/format";
import { IDENTITY_LABELS } from "@/lib/checkout";
import { STATUS_LABELS, SLOT_LABELS, fmtDateTime, statusTone } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/commandes/$id")({ component: Page });

const VIDEO_LABELS: Record<string, string> = {
  not_applicable: "Non concernée", pending: "Consentement à demander", refused: "Refusée par le destinataire",
  authorized: "Autorisée par le destinataire", done: "Vidéo réalisée", sent: "Vidéo envoyée",
};
const TEMPLATES = [
  "Bonjour, GuiLove Team a bien reçu votre commande et s’en occupe.",
  "Nous essayons de joindre le destinataire, nous revenons vers vous très vite.",
  "La livraison est confirmée pour la date prévue.",
  "Votre cadeau a été préparé avec soin 💝",
];

const Box = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-3 text-lg">{title}</h2>{children}</section>
);
const Row = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-3 py-0.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="text-right">{v}</span></div>
);
const sel = "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm";

function Page() {
  const { id } = Route.useParams();
  const { can } = useAccess();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-order", id],
    queryFn: async () => {
      const { data: o, error } = await supabase.from("gift_orders").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!o) return null;
      const [items, rec, pay, hist, msgs, del, refunds, priv, cust] = await Promise.all([
        supabase.from("gift_order_items").select("*").eq("order_id", id),
        supabase.from("gift_recipients").select("name, phone").eq("order_id", id).maybeSingle(),
        supabase.from("gift_payments").select("reference, status, amount_gnf, payer_phone, djomy_transaction_id, is_simulated, created_at").eq("order_id", id).order("created_at"),
        supabase.from("gift_order_status_history").select("*").eq("order_id", id).order("created_at"),
        supabase.from("gift_official_messages").select("*").eq("order_id", id).order("created_at", { ascending: false }),
        supabase.from("gift_deliveries").select("*").eq("order_id", id).maybeSingle(),
        supabase.from("gift_refunds").select("*").eq("order_id", id),
        supabase.from("gift_delivery_private_info").select("*").eq("order_id", id).maybeSingle(),
        supabase.rpc("gift_admin_customer", { _order: id }),
      ]);
      return { o, items: items.data ?? [], rec: rec.data, pay: pay.data ?? [], hist: hist.data ?? [], msgs: msgs.data ?? [],
        del: del.data, refunds: refunds.data ?? [], priv: priv.data, cust: cust.data as { email?: string; name?: string } | null };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-order", id] });
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); refresh(); } catch { /* toast already shown */ } };

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  const d = q.data;
  if (!d) return <p>Commande introuvable.</p>;
  const { o } = d;
  const romantic = o.delivery_mode === "romantic";

  return (
    <div className="space-y-4">
      <Link to="/admin/commandes" className="text-sm text-accent">← Commandes</Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl">{o.reference}</h1>
          <p className={`text-sm ${statusTone(o.status)}`}>{STATUS_LABELS[o.status]}</p>
        </div>
        <p className="text-2xl font-semibold">{formatGNF(o.total_gnf)}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Commande">
          <Row k="Client" v={`${d.cust?.name ?? "—"} · ${d.cust?.email ?? ""}`} />
          <Row k="WhatsApp expéditeur" v={o.sender_whatsapp} />
          <Row k="Destinataire" v={d.rec?.name} />
          <Row k="Téléphone destinataire" v={d.rec?.phone} />
          <Row k="Livraison" v={romantic ? "💖 Romantique" : "Simple"} />
          <Row k="Date / créneau" v={`${o.delivery_date} · ${SLOT_LABELS[o.delivery_slot]}`} />
          <Row k="Anonymat" v={IDENTITY_LABELS[o.identity_mode as keyof typeof IDENTITY_LABELS]} />
          <Row k="Carte personnalisée" v={o.card_enabled ? `Oui (${o.card_template})` : "Non"} />
          <Row k="Créée" v={fmtDateTime(o.created_at)} />
          <div className="mt-3 rounded-xl bg-secondary/50 p-3 text-sm"><p className="text-xs text-muted-foreground">Message</p><p className="whitespace-pre-wrap">{o.message || "Aucun message (non demandé)"}</p>
            {o.card_enabled && o.card_text && <><p className="mt-2 text-xs text-muted-foreground">Texte de la carte</p><p className="whitespace-pre-wrap">{o.card_text}</p></>}
          </div>
        </Box>
        <Box title="Articles et paiement">
          {d.items.map((i) => <Row key={i.id} k={`${i.quantity} × ${i.product_name}`} v={formatGNF(i.unit_price_gnf * i.quantity)} />)}
          <Row k="Frais de livraison" v={formatGNF(o.delivery_fee_gnf)} />
          <Row k="Total" v={<strong>{formatGNF(o.total_gnf)}</strong>} />
          <div className="mt-3 border-t border-border pt-3">
            {d.pay.map((p) => (
              <Row key={p.reference} k={`${p.is_simulated ? "Simulé" : "Djomy"} · ${p.payer_phone}`} v={`${p.status} · ${p.djomy_transaction_id ?? "—"}`} />
            ))}
          </div>
        </Box>
      </div>

      {can("orders") && <ContactBox orderId={id} log={(d.del?.contact_log as { at: string; outcome: string; reason?: string }[]) ?? []} agreed={d.del?.recipient_agreed ?? null} act={act} />}
      {can("private_info") && <PrivateBox orderId={id} priv={d.priv} act={act} />}
      {can("deliveries") && d.del && <DeliveryBox orderId={id} del={d.del} status={o.status} act={act} />}

      {romantic && (
        <Box title="Livraison romantique">
          <ul className="mb-3 grid grid-cols-2 gap-1 text-sm">
            <li>✓ Accompagnateur requis {d.del?.companion_name ? `(${d.del.companion_name})` : "— à affecter"}</li>
            <li>✓ Présentation romantique</li><li>✓ Musique douce</li><li>✓ Lecture du message</li>
            <li>{o.card_enabled ? "✓ Carte personnalisée" : "— Pas de carte"}</li>
            <li>Vidéo : <strong>{VIDEO_LABELS[o.video_status]}</strong></li>
          </ul>
          {can("deliveries") && (
            <div className="flex flex-wrap gap-2">
              {(["authorized", "refused", "done", "sent"] as const).map((v) => (
                <Button key={v} size="sm" variant="secondary" disabled={o.video_status === v}
                  onClick={() => act(() => rpc("gift_admin_set_video", { _order: id, _status: v }), "Vidéo mise à jour")}>
                  {v === "authorized" ? "Consentement donné" : v === "refused" ? "Consentement refusé" : v === "done" ? "Vidéo réalisée" : "Vidéo envoyée"}
                </Button>
              ))}
            </div>
          )}
        </Box>
      )}

      {d.refunds.length > 0 && (
        <Box title="Remboursement">
          {d.refunds.map((r) => <Row key={r.id} k={`${formatGNF(r.amount_gnf)} → ${r.destination_phone}`} v={`${r.status} · échéance ${fmtDateTime(r.due_at)}`} />)}
          <Link to="/admin/remboursements" className="mt-2 inline-block text-sm text-accent">Gérer dans Remboursements →</Link>
        </Box>
      )}

      {can("messages") && <MessageBox orderId={id} act={act} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Messages officiels envoyés">
          {d.msgs.map((m) => <p key={m.id} className="border-b border-border py-2 text-sm last:border-0"><span className="block text-xs text-muted-foreground">{fmtDateTime(m.created_at)}</span>{m.body}</p>)}
        </Box>
        <Box title="Historique">
          {d.hist.map((h) => <p key={h.id} className="border-b border-border py-2 text-sm last:border-0"><span className="block text-xs text-muted-foreground">{fmtDateTime(h.created_at)}</span><strong>{STATUS_LABELS[h.status]}</strong>{h.note ? ` — ${h.note}` : ""}</p>)}
        </Box>
      </div>
    </div>
  );
}

type Act = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

function ContactBox({ orderId, log, agreed, act }: { orderId: string; log: { at: string; outcome: string; reason?: string }[]; agreed: boolean | null; act: Act }) {
  const [reason, setReason] = useState("");
  const L: Record<string, string> = { attempt: "Contact tenté", reached: "Destinataire joint", accepted: "Accepté", refused: "Refusé", unreachable: "Injoignable" };
  return (
    <Box title="Contact du destinataire">
      <p className="mb-2 text-sm text-muted-foreground">Accord du destinataire : <strong>{agreed === null ? "pas encore" : agreed ? "oui" : "non"}</strong></p>
      <Input placeholder="Motif éventuel (obligatoire pour un refus)" value={reason} onChange={(e) => setReason(e.target.value)} className="mb-2" />
      <div className="flex flex-wrap gap-2">
        {Object.entries(L).map(([k, v]) => (
          <Button key={k} size="sm" variant={k === "accepted" ? "default" : k === "refused" ? "destructive" : "secondary"}
            onClick={() => act(() => rpc("gift_admin_contact", { _order: orderId, _outcome: k, _reason: reason || null }), v).then(() => setReason(""))}>
            {v}
          </Button>
        ))}
      </div>
      {log.length > 0 && <ul className="mt-3 space-y-1 text-xs text-muted-foreground">{log.map((l, i) => <li key={i}>{fmtDateTime(l.at)} — {L[l.outcome]}{l.reason ? ` : ${l.reason}` : ""}</li>)}</ul>}
    </Box>
  );
}

type Priv = { address: string | null; district: string | null; landmark: string | null; availability: string | null; logistics_notes: string | null } | null;
function PrivateBox({ orderId, priv, act }: { orderId: string; priv: Priv; act: Act }) {
  const [f, setF] = useState({ address: "", district: "", landmark: "", availability: "", notes: "" });
  useEffect(() => { if (priv) setF({ address: priv.address ?? "", district: priv.district ?? "", landmark: priv.landmark ?? "", availability: priv.availability ?? "", notes: priv.logistics_notes ?? "" }); }, [priv]);
  return (
    <Box title="Coordonnées confidentielles 🔒">
      <p className="mb-2 text-xs text-muted-foreground">Visibles uniquement par les administrateurs autorisés. Jamais montrées à l’expéditeur.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input placeholder="Adresse" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <Input placeholder="Quartier" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} />
        <Input placeholder="Repère" value={f.landmark} onChange={(e) => setF({ ...f, landmark: e.target.value })} />
        <Input placeholder="Disponibilité" value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })} />
      </div>
      <Textarea placeholder="Notes logistiques" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="mt-2" />
      <Button size="sm" className="mt-2" onClick={() => act(() => rpc("gift_admin_save_private_info", { _order: orderId, _address: f.address, _district: f.district, _landmark: f.landmark, _availability: f.availability, _notes: f.notes }), "Coordonnées enregistrées")}>Enregistrer</Button>
    </Box>
  );
}

type Del = { courier_name: string | null; companion_name: string | null; scheduled_date: string; scheduled_slot: string; date_confirmed: boolean; attempts: number; postpone_reason: string | null; failure_reason: string | null; original_date: string };
function DeliveryBox({ orderId, del, status, act }: { orderId: string; del: Del; status: string; act: Act }) {
  const [f, setF] = useState({ courier: del.courier_name ?? "", companion: del.companion_name ?? "", date: del.scheduled_date, slot: del.scheduled_slot, confirmed: del.date_confirmed, reason: "" });
  useEffect(() => { setF((x) => ({ ...x, courier: del.courier_name ?? "", companion: del.companion_name ?? "", date: del.scheduled_date, slot: del.scheduled_slot, confirmed: del.date_confirmed })); }, [del]);
  const [fail, setFail] = useState("");
  const moved = f.date !== del.scheduled_date || f.slot !== del.scheduled_slot;
  const step = (s: string, label: string) => (
    <Button size="sm" variant="secondary" disabled={status === s} onClick={() => act(() => rpc("gift_admin_set_status", { _order: orderId, _status: s, _note: null }), label)}>{label}</Button>
  );
  return (
    <Box title="Livraison">
      <div className="grid gap-2 sm:grid-cols-2">
        <Input placeholder="Livreur" value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })} />
        <Input placeholder="Accompagnateur" value={f.companion} onChange={(e) => setF({ ...f, companion: e.target.value })} />
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={sel} />
        <select value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })} className={sel}>
          {Object.entries(SLOT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.confirmed} onChange={(e) => setF({ ...f, confirmed: e.target.checked })} /> Date confirmée avec le destinataire</label>
      {moved && <Input placeholder="Motif du report (obligatoire)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className="mt-2" />}
      <Button size="sm" className="mt-2" onClick={() => act(() => rpc("gift_admin_update_delivery", { _order: orderId, _courier: f.courier, _companion: f.companion, _date: f.date, _slot: f.slot, _date_confirmed: f.confirmed, _reason: f.reason || null }), moved ? "Livraison reportée" : "Livraison enregistrée")}>
        {moved ? "Reporter la livraison" : "Enregistrer"}
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">Date initiale : {del.original_date} · Tentatives échouées : {del.attempts}{del.postpone_reason ? ` · Dernier report : ${del.postpone_reason}` : ""}{del.failure_reason ? ` · Dernier échec : ${del.failure_reason}` : ""}</p>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
        {step("preparing", "En préparation")}
        {step("out_for_delivery", status === "postponed" ? "Nouvelle tentative (en livraison)" : "En livraison")}
        {step("delivered", "Livré")}
      </div>
      <div className="mt-2 flex gap-2">
        <Input placeholder="Motif de l’échec de livraison" value={fail} onChange={(e) => setFail(e.target.value)} />
        <Button size="sm" variant="destructive" onClick={() => act(() => rpc("gift_admin_delivery_failed", { _order: orderId, _reason: fail }), "Échec enregistré").then(() => setFail(""))}>Échec</Button>
      </div>
    </Box>
  );
}

function MessageBox({ orderId, act }: { orderId: string; act: Act }) {
  const [body, setBody] = useState("");
  return (
    <Box title="Envoyer un message officiel">
      <select className={sel + " mb-2"} value="" onChange={(e) => e.target.value && setBody(e.target.value)}>
        <option value="">Choisir un modèle…</option>
        {TEMPLATES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Texte personnalisé" maxLength={2000} />
      <p className="mt-1 text-xs text-muted-foreground">Le client reçoit aussi une notification My Gifts. Ne jamais y écrire l’adresse du destinataire.</p>
      <Button size="sm" className="mt-2" disabled={body.trim().length < 2} onClick={() => act(() => rpc("gift_admin_send_message", { _order: orderId, _body: body }), "Message envoyé").then(() => setBody(""))}>Envoyer</Button>
    </Box>
  );
}
