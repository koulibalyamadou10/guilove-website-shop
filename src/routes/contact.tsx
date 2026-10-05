import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { LegalPage } from "@/components/LegalPage";
import { WHATSAPP_URL } from "@/lib/orders";

const T = "Contact — GuiLove Gifts";
const D = "Contactez GuiLove Team sur WhatsApp pour vos commandes et cadeaux.";
export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: T }, { name: "description", content: D }, { property: "og:title", content: T }, { property: "og:description", content: D }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <LegalPage title="Contact" intro="GuiLove Team vous répond pour toute question sur vos cadeaux.">
      <section>
        <h2>WhatsApp</h2>
        <p>Écrivez-nous au +224 627 14 14 88.</p>
        <a href={WHATSAPP_URL} target="_blank" rel="noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-rose-gradient px-5 py-2.5 font-semibold text-primary-foreground">
          <MessageCircle className="h-4 w-4" /> Écrire sur WhatsApp
        </a>
      </section>
      <section>
        <h2>Une question sur une commande ?</h2>
        <p>Ouvrez votre commande dans <Link to="/mes-cadeaux" className="text-primary underline">Mes cadeaux</Link> et utilisez la section d’aide : votre demande sera liée à la bonne commande.</p>
      </section>
      <section>
        <h2>Zone de livraison</h2>
        <p>Zone de livraison actuelle : Conakry, avec possibilité d’évolution ultérieure.</p>
      </section>
      <section>
        <h2>Sécurité</h2>
        <p>Nous ne demandons jamais votre code PIN, mot de passe ou code secret Mobile Money.</p>
      </section>
    </LegalPage>
  );
}
