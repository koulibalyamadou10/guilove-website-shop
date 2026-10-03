import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Bell, Home, ShoppingBag, UserRound } from "lucide-react";
import { useEffect } from "react";
import logoAsset from "@/assets/guilove-shop-logo.png.asset.json";
import { useUnreadCount } from "@/lib/orders";
import { useAuthUser } from "@/hooks/use-auth";
import { useCart } from "@/lib/cart";
import { useAccess } from "@/lib/admin";
import { syncThemeFromAccount } from "@/lib/theme";

const iconBtn = "pressable relative grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground";
const badge = "pop absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground ring-2 ring-background";

export function SiteHeader() {
  const { user } = useAuthUser();
  const { count } = useCart();
  const unread = useUnreadCount(user?.id);
  const { staff } = useAccess(!!user);
  const { pathname } = useLocation();
  const router = useRouter();
  const isHome = pathname === "/";

  useEffect(() => { if (user) syncThemeFromAccount(user.user_metadata); }, [user]);

  function goBack() {
    if (window.history.length > 1) router.history.back();
    else router.navigate({ to: "/" });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-1">
          {!isHome && (
            <button type="button" onClick={goBack} aria-label="Retour" className={iconBtn}>
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <Link to="/" className="flex shrink-0 items-center gap-2 pr-1" aria-label="GuiLove Gifts — accueil">
            <img src={logoAsset.url} alt="" width={36} height={36} className="h-9 w-9 rounded-xl" />
            <span className="hidden font-display text-lg sm:inline">GuiLove <em className="text-accent">Gifts</em></span>
          </Link>
          <Link to="/" className="pressable flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
            activeOptions={{ exact: true }} activeProps={{ className: "bg-secondary text-foreground" }}>
            <Home className="h-4 w-4" /> Accueil
          </Link>
        </div>
        <nav className="flex items-center gap-0.5" aria-label="Navigation principale">
          <Link to="/boutique" className="hidden h-10 items-center rounded-full px-3 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground md:flex" activeProps={{ className: "text-foreground" }}>Boutique</Link>
          {staff && <Link to="/admin" className="hidden h-10 items-center rounded-full px-3 text-sm text-accent hover:bg-secondary sm:flex">Admin</Link>}
          <Link to="/panier" aria-label={`Panier, ${count} article(s)`} className={iconBtn}>
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && <span key={count} data-testid="cart-count" className={badge}>{count}</span>}
          </Link>
          {user && (
            <Link to="/notifications" aria-label={`Notifications, ${unread} non lue(s)`} className={iconBtn}>
              <Bell className="h-5 w-5" />
              {unread > 0 && <span key={unread} data-testid="unread-count" className={badge}>{unread}</span>}
            </Link>
          )}
          <Link to={user ? "/profil" : "/auth"} aria-label={user ? "Mon profil" : "Connexion"}
            className="pressable ml-1 flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium hover:border-primary/50">
            <UserRound className="h-4 w-4 text-accent" /> <span>{user ? "Profil" : "Connexion"}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
