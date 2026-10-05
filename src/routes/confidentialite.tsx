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
          <li>« Totalement anonyme » : l’identité de l’expéditeur n’est pas communiquée au destinataire.</li>
          <li>« Dévoilé après livraison » : l’identité n’est révélée qu’après la livraison.</li>
          <li>« Dévoilé immédiatement » : l’identité peut être communiquée dès le traitement du cadeau.</li>
          <li>Les coordonnées et informations privées ne sont jamais communiquées à des personnes non autorisées.</li>
          <li>L’adresse et le numéro du destinataire restent confidentiels et ne sont jamais communiqués à l’expéditeur sans l’autorisation du destinataire.</li>
          <li>Administrateurs, livreurs et partenaires ne reçoivent que les informations strictement nécessaires à leur mission.</li>
        </ul>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>Vous pouvez demander l’accès, la correction ou la suppression de vos données personnelles en contactant GuiLove Team via la page Contact, sous réserve des données que GuiLove Gifts doit conserver pour des raisons légales, comptables, de sécurité, de prévention de la fraude ou de traitement d’une commande. La suppression n’est donc pas automatique dans tous les cas.</p>
      </section>
    </LegalPage>
  );
}
