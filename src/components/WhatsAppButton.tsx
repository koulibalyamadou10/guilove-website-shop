import { MessageCircle } from "lucide-react";
import { WHATSAPP_URL } from "@/lib/orders";
import { GUILOVE_TEAM_PHONE } from "@/lib/format";

export function WhatsAppButton({ reference }: { reference?: string }) {
  const text = reference ? `?text=${encodeURIComponent(`Bonjour GuiLove Team, commande ${reference}`)}` : "";
  return (
    <a href={WHATSAPP_URL + text} target="_blank" rel="noopener noreferrer"
      className="flex items-center justify-center gap-2 rounded-full bg-success px-4 py-3 text-sm font-semibold text-success-foreground">
      <MessageCircle className="h-4 w-4" /> WhatsApp GuiLove Team · {GUILOVE_TEAM_PHONE}
    </a>
  );
}
