import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

const T = "Politique de remboursement — GuiLove Gifts";
const D = "Règles de remboursement GuiLove Gifts : refus du destinataire, indisponibilité, report de livraison.";
export const Route = createFileRoute("/remboursement")({
  head: () => ({ meta: [{ title: T }, { name: "description", content: D }, { property: "og:title", content: T }, { property: "og:description", content: D }, { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <LegalPage title="Politique de remboursement" intro="Des règles claires pour que chaque cadeau reste une belle expérience.">
      <section>
        <h2>Refus du destinataire</h2>
        <ul>
          <li>Si le destinataire refuse le cadeau, la commande passe au statut « Refusé ».</li>
          <li>Le remboursement est effectué sur le même moyen de paiement ou le même numéro utilisé lors du paiement, lorsque cela est techniquement possible.</li>
        </ul>
      </section>
      <section>
        <h2>Délai de traitement</h2>
        <p>Lorsqu’un remboursement est approuvé, GuiLove Gifts traite le remboursement dans un délai maximum de 48 heures. Le délai d’apparition effective des fonds peut ensuite dépendre du prestataire de paiement.</p>
      </section>
      <section>
        <h2>Annulation</h2>
        <p>Une commande payée et lancée en préparation ne peut normalement plus être annulée par l’expéditeur.</p>
      </section>
      <section>
        <h2>Destinataire injoignable</h2>
        <p>Si le destinataire est injoignable le jour prévu, il n’y a pas de remboursement automatique. Nous proposons une nouvelle livraison le lendemain ou à une nouvelle date convenue.</p>
      </section>
      <section>
        <h2>Produit indisponible ou erreur de notre part</h2>
        <ul>
          <li>Si un produit devient indisponible et qu’aucune alternative n’est acceptée, le produit ou la commande est remboursé selon le cas.</li>
          <li>Si une erreur de GuiLove Gifts rend la commande impossible, nous proposons un remplacement, une nouvelle livraison ou un remboursement.</li>
        </ul>
      </section>
      <section>
        <h2>Sécurité</h2>
        <p>GuiLove Gifts ne vous demandera jamais votre code PIN, mot de passe ou code secret Mobile Money, y compris pour un remboursement.</p>
      </section>
    </LegalPage>
  );
}
