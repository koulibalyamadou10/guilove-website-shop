import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rpc } from "@/lib/admin";
import { formatGNF } from "@/lib/format";
import { fmtDateTime } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/remboursements")({ component: Page });

const ST: Record<string, string> = { pending: "En attente", processing: "En cours", done: "Remboursé" };

function Page() {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-refunds", filter],
    queryFn: async () => {
      let r = supabase.from("gift_refunds").select("*, gift_orders(id, reference), gift_payments(reference)").order("due_at");
      if (filter === "open") r = r.neq("status", "done");
      const { data, error } = await r.limit(200);
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((x) => x.handled_by).filter(Boolean))] as string[];
      return data ?? [];
    },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-3xl">Remboursements</h1>
        <select value={filter} onChange={(e) => setFilter(e.target.value as "open" | "all")} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
          <option value="open">À traiter</option><option value="all">Tous</option>
        </select>
      </div>
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucun remboursement.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {(q.data ?? []).map((r) => <RefundCard key={r.id} r={r} onDone={() => qc.invalidateQueries({ queryKey: ["admin-refunds"] })} />)}
      </div>
    </div>
  );
}

type R = {
  id: string; status: string; amount_gnf: number; destination_phone: string; reason: string | null; refused_at: string | null; due_at: string;
  transaction_reference: string | null; proof_url: string | null; processed_at: string | null; handled_by: string | null; note: string | null;
  gift_orders: { id: string; reference: string } | null; gift_payments: { reference: string } | null;
};
function RefundCard({ r, onDone }: { r: R; onDone: () => void }) {
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const late = r.status !== "done" && new Date(r.due_at) < new Date();
  async function upload(file: File) {
    setBusy(true);
    try {
      const path = `${r.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("refund-proofs").upload(path, file);
      if (error) throw error;
      setProof(path);
      toast.success("Preuve ajoutée");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function viewProof() {
    if (!r.proof_url) return;
    const { data } = await supabase.storage.from("refund-proofs").createSignedUrl(r.proof_url, 300);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function set(status: string) {
    try { await rpc("gift_admin_refund", { _refund: r.id, _status: status, _tx_ref: tx || null, _proof_url: proof, _note: null }); toast.success("Remboursement mis à jour"); onDone(); } catch { /* toast */ }
  }
  return (
    <div className={`rounded-2xl border bg-card p-4 text-sm ${late ? "border-destructive" : "border-border"}`}>
      <div className="flex justify-between">
        {r.gift_orders && <Link to="/admin/commandes/$id" params={{ id: r.gift_orders.id }} className="font-semibold text-accent">{r.gift_orders.reference}</Link>}
        <span className={r.status === "done" ? "text-success" : late ? "text-destructive" : "text-warning"}>{ST[r.status] ?? r.status}{late ? " · en retard" : ""}</span>
      </div>
      <dl className="mt-2 space-y-0.5">
        <div className="flex justify-between"><dt className="text-muted-foreground">Motif</dt><dd>{r.reason ?? "Refus du destinataire"}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Montant</dt><dd className="font-semibold">{formatGNF(r.amount_gnf)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Numéro payeur d’origine</dt><dd>{r.destination_phone}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Référence paiement</dt><dd className="truncate">{r.gift_payments?.reference ?? "—"}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Heure du refus</dt><dd>{r.refused_at ? fmtDateTime(r.refused_at) : "—"}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Échéance 48 h</dt><dd>{fmtDateTime(r.due_at)}</dd></div>
        {r.transaction_reference && <div className="flex justify-between"><dt className="text-muted-foreground">Référence remboursement</dt><dd>{r.transaction_reference}</dd></div>}
        {r.processed_at && <div className="flex justify-between"><dt className="text-muted-foreground">Effectué le</dt><dd>{fmtDateTime(r.processed_at)}</dd></div>}
        {r.handled_by && <div className="flex justify-between"><dt className="text-muted-foreground">Administrateur responsable</dt><dd className="truncate">{r.handled_by.slice(0, 8)}</dd></div>}
      </dl>
      {r.proof_url && <button onClick={viewProof} className="mt-2 text-accent">Voir la preuve</button>}
      {r.status !== "done" && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <Input placeholder="Référence du remboursement" value={tx} onChange={(e) => setTx(e.target.value)} />
          <label className="block text-xs text-muted-foreground">Preuve (image ou PDF)
            <input type="file" accept="image/*,application/pdf" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} className="mt-1 block text-xs" />
          </label>
          <div className="flex gap-2">
            {r.status === "pending" && <Button size="sm" variant="secondary" onClick={() => set("processing")}>Marquer en cours</Button>}
            <Button size="sm" disabled={!tx.trim()} onClick={() => set("done")}>Valider le remboursement</Button>
          </div>
        </div>
      )}
    </div>
  );
}
