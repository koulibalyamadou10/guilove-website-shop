import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { useAccess, type Perm } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Administration — GuiLove.shop" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

const NAV: { to: string; label: string; perm?: Perm; superOnly?: boolean }[] = [
  { to: "/admin", label: "Tableau de bord" },
  { to: "/admin/commandes", label: "Commandes", perm: "orders" },
  { to: "/admin/livraisons", label: "Livraisons", perm: "deliveries" },
  { to: "/admin/remboursements", label: "Remboursements", perm: "refunds" },
  { to: "/admin/produits", label: "Produits", perm: "products" },
  { to: "/admin/categories", label: "Catégories", perm: "products" },
  { to: "/admin/stock", label: "Stock", perm: "stock" },
  { to: "/admin/rapports", label: "Rapports", perm: "reports" },
  { to: "/admin/parametres", label: "Paramètres", perm: "settings" },
  { to: "/admin/equipe", label: "Équipe", superOnly: true },
  { to: "/admin/journal", label: "Journal d’audit", superOnly: true },
];

function AdminLayout() {
  const { access, can, staff, loading } = useAccess();
  if (loading) return <div className="min-h-screen"><SiteHeader /><p className="p-8 text-center text-sm text-muted-foreground">Chargement…</p></div>;
  if (!staff)
    return (
      <div className="min-h-screen"><SiteHeader />
        <div className="mx-auto max-w-md p-10 text-center">
          <h1 className="text-2xl">Accès réservé</h1>
          <p className="mt-2 text-sm text-muted-foreground">Cet espace est réservé à l’équipe GuiLove.shop.</p>
        </div>
      </div>
    );
  const items = NAV.filter((n) => (n.superOnly ? access?.super : !n.perm || can(n.perm)));
  return (
    <div className="min-h-screen pb-16">
      <SiteHeader />
      <div className="mx-auto max-w-7xl px-4">
        <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 py-2" aria-label="Administration">
          {items.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: n.to === "/admin" }}
              className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-secondary text-foreground" }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="py-6"><Outlet /></div>
      </div>
    </div>
  );
}
