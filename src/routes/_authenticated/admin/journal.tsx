import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rpc } from "@/lib/admin";
import { fmtDateTime } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/admin/journal")({ component: Page });

const PAGE = 50;
const show = (v: unknown) => (v == null ? "—" : typeof v === "string" ? v : JSON.stringify(v));

function Page() {
  const [page, setPage] = useState(0);
  const staff = useQuery({ queryKey: ["admin-staff"], queryFn: () => rpc<{ user_id: string; email: string }[]>("gift_admin_list_staff") });
  const emails = new Map((staff.data ?? []).map((s) => [s.user_id, s.email]));
  const q = useQuery({
    queryKey: ["admin-audit", page],
    queryFn: async () => (await supabase.from("gift_admin_audit_logs").select("*").order("created_at", { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)).data ?? [],
  });
  return (
    <div className="space-y-4">
      <h1 className="text-3xl">Journal d’audit</h1>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[800px] text-xs">
          <thead className="bg-secondary/50 text-left text-muted-foreground"><tr><th className="p-2">Date / heure</th><th className="p-2">Administrateur</th><th className="p-2">Action</th><th className="p-2">Élément</th><th className="p-2">Ancienne valeur</th><th className="p-2">Nouvelle valeur</th><th className="p-2">Motif</th></tr></thead>
          <tbody>
            {(q.data ?? []).map((l) => (
              <tr key={l.id} className="border-t border-border align-top">
                <td className="p-2 whitespace-nowrap">{fmtDateTime(l.created_at)}</td>
                <td className="p-2">{l.admin_id ? emails.get(l.admin_id) ?? l.admin_id.slice(0, 8) : "système"}</td>
                <td className="p-2">{l.action}</td>
                <td className="p-2">{l.entity} {l.entity_id?.slice(0, 8)}</td>
                <td className="max-w-[200px] break-words p-2">{show(l.old_value)}</td>
                <td className="max-w-[200px] break-words p-2">{show(l.new_value)}</td>
                <td className="p-2">{l.reason ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-3 text-sm">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="text-accent disabled:opacity-40">← Plus récent</button>
        <button disabled={(q.data ?? []).length < PAGE} onClick={() => setPage(page + 1)} className="text-accent disabled:opacity-40">Plus ancien →</button>
      </div>
    </div>
  );
}
