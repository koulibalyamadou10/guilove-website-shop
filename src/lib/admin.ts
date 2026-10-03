import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type Perm = "products" | "stock" | "orders" | "private_info" | "deliveries" | "messages" | "refunds" | "reports" | "settings";
export const PERM_LABELS: Record<Perm, string> = {
  products: "Produits", stock: "Stocks", orders: "Commandes", private_info: "Coordonnées privées",
  deliveries: "Livraisons", messages: "Messages", refunds: "Remboursements", reports: "Rapports", settings: "Paramètres",
};
export type Access = { super: boolean; perms: Perm[] };

export const accessQuery = {
  queryKey: ["admin-access"],
  staleTime: 60_000,
  queryFn: async (): Promise<Access> => {
    const { data, error } = await supabase.rpc("gift_my_access");
    if (error) throw error;
    return data as unknown as Access;
  },
};
export function useAccess(enabled = true) {
  const q = useQuery({ ...accessQuery, enabled, retry: false });
  const a = q.data;
  const can = (p: Perm) => !!a && (a.super || a.perms.includes(p));
  const staff = !!a && (a.super || a.perms.length > 0);
  return { access: a, can, staff, loading: q.isLoading };
}

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Vous n’avez pas la permission pour cette action.",
  REASON_REQUIRED: "Un motif est obligatoire.",
  BELOW_RESERVED: "Impossible : le stock ne peut pas descendre sous le stock réservé.",
  INVALID_QUANTITY: "Quantité invalide.",
  NOT_ACCEPTED: "Le destinataire doit d’abord avoir accepté le cadeau.",
  ORDER_CLOSED: "Cette commande est clôturée.",
  ORDER_REFUSED: "Commande refusée : passez par la section Remboursements.",
  STATUS_NOT_ALLOWED: "Ce statut ne peut pas être appliqué manuellement.",
  NOT_ROMANTIC: "Réservé à la livraison romantique.",
  NO_CONSENT: "Le destinataire n’a pas autorisé la vidéo.",
  TX_REF_REQUIRED: "La référence du remboursement est obligatoire.",
  REFUND_ALREADY_DONE: "Ce remboursement est déjà effectué.",
  DUPLICATE_MESSAGE: "Ce message vient déjà d’être envoyé.",
  USER_NOT_FOUND: "Aucun compte avec cet email. La personne doit d’abord créer son compte sur GuiLove.shop.",
  SUPER_ADMIN_LOCKED: "L’administrateur principal garde toujours le contrôle complet.",
  DATE_PAST: "La date ne peut pas être dans le passé.",
  INVALID_VALUE: "Valeur invalide.",
  USE_STOCK_ADJUST: "Le stock se modifie uniquement depuis la page Stock, avec un motif.",
  "23503": "Impossible : des produits ou commandes utilisent encore cet élément.",
};
export function errMsg(e: unknown) {
  const err = e as { message?: string; code?: string };
  const m = err?.message ?? "";
  const key = Object.keys(ERRORS).find((k) => m.includes(k) || err?.code === k);
  return key ? ERRORS[key] : m || "Une erreur est survenue.";
}

/** Calls an admin RPC, shows a toast on error, returns data or throws. */
export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name as never, args as never);
  if (error) {
    toast.error(errMsg(error));
    throw error;
  }
  return data as T;
}

async function toWebp(bmp: ImageBitmap, max: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Compression impossible"))), "image/webp", quality));
}
async function putSigned(path: string, blob: Blob) {
  const up = await supabase.storage.from("product-images").upload(path, blob, { contentType: "image/webp" });
  if (up.error) throw up.error;
  const signed = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}
/** Compress to WebP (max 1600px) plus a 480px thumbnail for lists; returns both long-lived URLs. */
export async function uploadProductImage(file: File): Promise<{ url: string; thumb: string }> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Formats acceptés : JPEG, PNG, WebP.");
  const bmp = await createImageBitmap(file);
  const id = crypto.randomUUID();
  const [full, small] = await Promise.all([toWebp(bmp, 1600, 0.82), toWebp(bmp, 480, 0.75)]);
  const [url, thumb] = await Promise.all([putSigned(`products/${id}.webp`, full), putSigned(`products/${id}.thumb.webp`, small)]);
  return { url, thumb };
}
export async function deleteProductImage(url: string) {
  const m = url.match(/product-images\/(products\/[^?.]+)/);
  if (m?.[1]) await supabase.storage.from("product-images").remove([`${m[1]}.webp`, `${m[1]}.thumb.webp`]);
}

export const todayConakry = () => new Date().toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(new Date(d + "T12:00:00Z").getTime() + n * 86400_000).toISOString().slice(0, 10);
