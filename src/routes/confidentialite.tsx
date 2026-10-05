import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

const T = "Politique de confidentialité — GuiLove Gifts";
const D = "Comment GuiLove Gifts protège vos données et la confidentialité de vos cadeaux.";
export const Route = createFileRoute("/confidentialite")({
  head: () => ({ meta: [{ title: T }, { name: "description", content: D }, { property: "og:title", content: T }, { property: "og:description", content: D }, { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <LegalPage title="Politique de confidentialité" intro="GuiLove Gifts protège vos informations et le secret de vos surprises.">
      <section>
        <h2>Informations traitées</h2>
        <p>Pour traiter et livrer une commande, GuiLove Gifts peut utiliser uniquement les informations nécessaires :</p>
        <ul className="mt-3">
          <li>nom, prénom, adresse e-mail et téléphone de l’expéditeur ;</li>
          <li>informations du destinataire (nom, téléphone, puis informations de livraison recueillies par notre équipe) ;</li>
          <li>contenu de la commande, carte ou message personnalisé ;</li>
          <li>date, créneau et options de livraison ;</li>
          <li>informations nécessaires au paiement (numéro payeur, référence et statut de la transaction).</li>
        </ul>
      </section>
      <section>
        <h2>Utilisation et protection</h2>
        <ul>
          <li>Vos données servent uniquement à exécuter votre commande, assurer le suivi, le service client et les remboursements.</li>
          <li>Vos données ne sont jamais vendues ni louées.</li>
          <li>L’accès est limité aux personnes autorisées, selon leur rôle.</li>
          <li>GuiLove Gifts ne demande jamais votre code PIN, mot de passe ou code secret Mobile Money.</li>
        </ul>
      </section>
      <section>
        <h2>Confidentialité des cadeaux</h2>
        <ul>
          <li>Le choix « Anonyme » est respecté : votre identité n’est pas révélée au destinataire.</li>
          <li>Le choix « Dévoilé après livraison » est respecté : votre identité n’est révélée qu’après la remise du cadeau.</li>
          <li>Les coordonnées et informations privées ne sont jamais communiquées à des personnes non autorisées.</li>
          <li>L’adresse et les informations logistiques du destinataire ne sont pas visibles par l’expéditeur.</li>
          <li>Administrateurs, livreurs et partenaires ne reçoivent que les informations nécessaires à leur mission.</li>
        </ul>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>Vous pouvez demander l’accès, la correction ou la suppression de vos données en contactant GuiLove Team via la page Contact.</p>
      </section>
    </LegalPage>
  );
}
