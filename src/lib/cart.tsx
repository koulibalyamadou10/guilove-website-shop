import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export const MAX_ITEMS = 5;
export type CartLine = { product_id: string; quantity: number };

type CartCtx = {
  lines: CartLine[];
  count: number;
  /** Returns an error message, or null on success. */
  add: (productId: string, available: number) => string | null;
  setQty: (productId: string, qty: number, available: number) => string | null;
  remove: (productId: string) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "guilove-gifts-cart";

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines(JSON.parse(raw));
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(lines));
  }, [lines, loaded]);

  const count = lines.reduce((s, l) => s + l.quantity, 0);

  function setQty(productId: string, qty: number, avail: number): string | null {
    const current = lines.find((l) => l.product_id === productId)?.quantity ?? 0;
    if (qty < 1) {
      setLines((ls) => ls.filter((l) => l.product_id !== productId));
      return null;
    }
    if (count - current + qty > MAX_ITEMS) return `Maximum ${MAX_ITEMS} articles par commande.`;
    if (qty > avail) return avail <= 0 ? "Article en rupture de stock." : `Seulement ${avail} disponible(s).`;
    setLines((ls) =>
      ls.some((l) => l.product_id === productId)
        ? ls.map((l) => (l.product_id === productId ? { ...l, quantity: qty } : l))
        : [...ls, { product_id: productId, quantity: qty }],
    );
    return null;
  }

  const value: CartCtx = {
    lines,
    count,
    add: (id, avail) => setQty(id, (lines.find((l) => l.product_id === id)?.quantity ?? 0) + 1, avail),
    setQty,
    remove: (id) => setLines((ls) => ls.filter((l) => l.product_id !== id)),
    clear: () => setLines([]),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
