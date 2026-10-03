import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { fmtDateTime, notificationsQuery } from "@/lib/orders";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — GuiLove Gifts" },
      { name: "description", content: "Vos notifications GuiLove Gifts." },
      { property: "og:title", content: "Notifications — GuiLove Gifts" },
      { property: "og:description", content: "Notifications My Gifts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Notifs,
});

function Notifs() {
  const qc = useQueryClient();
  const { data } = useQuery(notificationsQuery);
  const unread = (data ?? []).filter((n) => !n.read_at);
  async function markRead(ids: string[]) {
    if (!ids.length) return;
    await supabase.from("gift_notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">Notifications</h1>
          {unread.length > 0 && <Button size="sm" variant="secondary" onClick={() => markRead(unread.map((n) => n.id))}>Tout marquer comme lu</Button>}
        </div>
        {data?.length === 0 && <p className="mt-8 text-muted-foreground">Aucune notification.</p>}
        <ul className="mt-6 space-y-2">
          {data?.map((n) => {
            const ref = (n.gift_orders as { reference: string } | null)?.reference;
            const body = (
              <div className={`rounded-2xl border p-3 ${n.read_at ? "border-border bg-card" : "border-primary/60 bg-primary/10"}`} data-notif>
                <div className="flex justify-between gap-2"><p className="text-sm font-semibold">{n.title}</p><p className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(n.created_at)}</p></div>
                <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>
              </div>
            );
            return (
              <li key={n.id} onClick={() => !n.read_at && markRead([n.id])}>
                {ref ? <Link to="/mes-cadeaux/$reference" params={{ reference: ref }}>{body}</Link> : body}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
