import { Link } from "@tanstack/react-router";

const LINKS = [
  { to: "/confidentialite", label: "Politique de confidentialité" },
  { to: "/conditions", label: "Conditions générales d’utilisation" },
  { to: "/remboursement", label: "Politique de remboursement" },
  { to: "/contact", label: "Contact" },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-card/40" data-testid="site-footer">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-8 text-center">
        <nav aria-label="Informations légales" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="text-muted-foreground transition hover:text-primary"
              activeProps={{ className: "text-primary" }}>{l.label}</Link>
          ))}
        </nav>
        <p className="text-xs text-muted-foreground">© 2026 GuiLove Gifts — Tous droits réservés</p>
        <p className="text-[11px] text-muted-foreground/70">GuiLove.shop</p>
      </div>
    </footer>
  );
}
