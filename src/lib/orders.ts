import { useEffect } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "En attente de paiement", payment_failed: "Paiement non effectué", paid: "Paiement confirmé",
  received: "Commande reçue", contacting: "Prise de contact", awaiting_response: "Attente de réponse",
  accepted: "Accepté", refused: "Refusé", refund_pending: "Remboursement en cours", refunded: "Remboursement effectué",
  preparing: "Préparation", out_for_delivery: "En livraison", unreachable: "Destinataire injoignable",
  postponed: "Livraison reportée", delivered: "Livré", video_done: "Vidéo réalisée", video_sent: "Vidéo envoyée", cancelled: "Annulée",
};
export const SLOT_LABELS: Record<string, string> = { morning: "Matin", afternoon: "Après-midi", evening: "Soirée" };
export const statusTone = (s: string) =>
  ["refused", "payment_failed", "cancelled", "unreachable"].includes(s) ? "text-destructive"
  : ["delivered", "video_sent", "video_done", "accepted", "refunded"].includes(s) ? "text-success"
  : ["refund_pending", "postponed", "awaiting_payment"].includes(s) ? "text-warning" : "text-accent";

/** Soft pill colours for statuses (text + tinted background). */
export const statusPill = (s: string) => {
  const t = statusTone(s);
  const bg = t === "text-destructive" ? "bg-destructive/12" : t === "text-success" ? "bg-success/12" : t === "text-warning" ? "bg-warning/15" : "bg-primary/12";
  return `${t} ${bg} rounded-full px-2.5 py-1 text-[11px] font-semibold`;
};

const PROGRESS: Record<string, number> = {
  awaiting_payment: 5, payment_confirmed: 15, order_received: 20, contacting: 30, awaiting_reply: 35, unreachable: 35,
  accepted: 50, preparing: 65, postponed: 65, out_for_delivery: 80, delivered: 95, video_done: 98, video_sent: 100,
  refused: 100, refund_pending: 100, refunded: 100, payment_failed: 0, cancelled: 0,
};
export const statusProgress = (s: string) => PROGRESS[s] ?? 20;

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Conakry" });
export const fmtDate = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Conakry" });

export const myOrdersQuery = queryOptions({
  queryKey: ["my-orders"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("gift_orders")
      .select("id, reference, status, total_gnf, delivery_mode, delivery_date, delivery_slot, created_at, gift_order_items(product_name, quantity)")
      .not("status", "in", "(awaiting_payment,payment_failed)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data ?? [];
  },
});

export const orderDetailQuery = (reference: string) =>
  queryOptions({
    queryKey: ["my-order", reference],
    queryFn: async () => {
      const { data: o, error } = await supabase
        .from("gift_orders")
        .select("id, reference, status, total_gnf, items_total_gnf, delivery_fee_gnf, delivery_mode, delivery_date, delivery_slot, message, identity_mode, card_enabled, card_text, video_status, sender_whatsapp, created_at, paid_at")
        .eq("reference", reference).maybeSingle();
      if (error) throw error;
      if (!o) return null;
      const [items, history, messages, refunds, recipient] = await Promise.all([
        supabase.from("gift_order_items").select("id, product_name, product_image, unit_price_gnf, quantity").eq("order_id", o.id),
        supabase.from("gift_order_status_history").select("id, status, note, created_at").eq("order_id", o.id).order("created_at"),
        supabase.from("gift_official_messages").select("id, body, created_at").eq("order_id", o.id).order("created_at", { ascending: false }),
        supabase.from("gift_refunds").select("id, amount_gnf, destination_phone, status, due_at, processed_at").eq("order_id", o.id),
        supabase.from("gift_recipients").select("name, phone").eq("order_id", o.id).maybeSingle(),
      ]);
      return { order: o, items: items.data ?? [], history: history.data ?? [], messages: messages.data ?? [], refunds: refunds.data ?? [], recipient: recipient.data };
    },
  });

export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("gift_notifications").select("id, title, body, read_at, created_at, order_id, gift_orders(reference)")
      .order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return data ?? [];
  },
});

/** Unread counter + realtime refresh, only mounted when signed in. */
export function useUnreadCount(userId: string | undefined) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["notifications", "unread"],
    enabled: !!userId,
    queryFn: async () => {
      const { count } = await supabase.from("gift_notifications").select("id", { count: "exact", head: true }).is("read_at", null);
      return count ?? 0;
    },
  });
  useEffect(() => {
    if (!userId) return;
    const ch = supabase.channel("gift-notifs-" + userId)
      .on("postgres_changes", { event: "*", schema: "public", table: "gift_notifications", filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["my-orders"] });
        qc.invalidateQueries({ queryKey: ["my-order"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId, qc]);
  return q.data ?? 0;
}

export const WHATSAPP_URL = "https://wa.me/224627141488";
