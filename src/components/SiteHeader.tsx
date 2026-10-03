import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, LogOut, ShoppingBag } from "lucide-react";
import logoAsset from "@/assets/guilove-shop-logo.png.asset.json";
import { useUnreadCount } from "@/lib/orders";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/hooks/use-auth";
import { useCart } from "@/lib/cart";
import { useAccess } from "@/lib/admin";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  const { user } = useAuthUser();
  const { count } = useCart();
  const unread = useUnreadCount(user?.id);
  const { staff } = useAccess(!!user);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
        <Link to="/" className="flex items-center gap-2" aria-label="GuiLove.shop — accueil">
          <img src={logoAsset.url} alt="GuiLove.shop" width={40} height={40} className="h-10 w-10 rounded-xl" />
          <span className="font-display text-lg">GuiLove <em className="text-accent">Gifts</em></span>
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/boutique" className="hidden px-3 text-sm text-muted-foreground hover:text-foreground sm:block" activeProps={{ className: "text-foreground" }}>
            Boutique
          </Link>
          <Link to="/panier" aria-label={`Panier, ${count} article(s)`} className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-secondary">
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span data-testid="cart-count" className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {count}
              </span>
            )}
          </Link>
          {user && (
            <>
              {staff && <Link to="/admin" className="px-2 text-sm text-accent hover:text-foreground">Admin</Link>}
              <Link to="/mes-cadeaux" className="hidden px-2 text-sm text-muted-foreground hover:text-foreground sm:block" activeProps={{ className: "text-foreground" }}>My Gifts</Link>
              <Link to="/profil" className="px-2 text-sm text-muted-foreground hover:text-foreground" activeProps={{ className: "text-foreground" }}>Mon profil</Link>
              <Link to="/notifications" aria-label={`Notifications, ${unread} non lue(s)`} className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-secondary">
                <Bell className="h-5 w-5" />
                {unread > 0 && <span data-testid="unread-count" className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread}</span>}
              </Link>
            </>
          )}
          {user ? (
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Se déconnecter">
              <LogOut className="h-4 w-4" />
            </Button>
          ) : (
            <Button asChild size="sm" variant="secondary"><Link to="/auth">Connexion</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}
