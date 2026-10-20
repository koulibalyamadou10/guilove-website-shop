import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Bell, Music2, ChevronRight, ShoppingBag, UserRound } from "lucide-react";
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
    // Back only when an in-app previous page exists; deep links from the GuiLove app open with no history.
    const idx = (window.history.state as { __TSR_index?: number } | null)?.__TSR_index ?? 0;
    if (idx > 0) router.history.back();
    else router.navigate({ to: "/", replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-primary/15 bg-background/80 shadow-[0_6px_20px_-16px_var(--primary)] backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-3 py-1 sm:px-4">
        <div className="flex min-w-0 flex-col items-start">
          <Link to="/" className="flex shrink-0 items-center gap-2 pr-1" aria-label="GuiLove Gifts — accueil">
            <img src={logoAsset.url} alt="" width={36} height={36} className="h-9 w-9 rounded-xl" />
            <span className="hidden font-display text-lg sm:inline">GuiLove <em className="text-accent">Gifts</em></span>
          </Link>
          {!isHome && (
            <button type="button" onClick={goBack} aria-label="Retour" data-testid="header-back"
              className="pressable -ml-0.5 mt-0.5 flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground">
              <ArrowLeft className="h-3.5 w-3.5" /> Retour
            </button>
          )}
        </div>
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Navigation principale">
          <Link to="/boutique" className="hidden h-10 items-center rounded-full px-3 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground md:flex" activeProps={{ className: "nav-active" }}>Boutique</Link>
          <Link to="/musique" aria-label="Musique" className="flex h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground sm:px-3" activeProps={{ className: "nav-active" }}>
            <Music2 className="h-4 w-4 text-accent" /><span className="hidden min-[400px]:inline">Musique</span>
          </Link>
          {staff && <Link to="/admin" className="hidden h-10 items-center rounded-full px-3 text-sm text-accent hover:bg-secondary sm:flex">Admin</Link>}
          <Link to="/panier" aria-label={`Panier, ${count} article(s)`}
            className="group relative flex h-11 items-center gap-1 rounded-full border border-primary/30 bg-gradient-to-b from-primary/15 to-primary/5 pl-3 pr-2.5 text-foreground shadow-sm transition-all duration-150 hover:border-primary/60 active:translate-y-px active:scale-[0.94] active:shadow-none"
            activeProps={{ className: "border-primary/70" }}>
            <ShoppingBag className="h-[18px] w-[18px] text-accent" strokeWidth={1.8} />
            <span className="hidden text-sm font-medium sm:inline">Panier</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            {count > 0 && (
              <span key={count} data-testid="cart-count"
                className="cart-pulse absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-success px-1 text-[11px] font-bold tabular-nums text-success-foreground ring-2 ring-background">
                {count}
              </span>
            )}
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
