import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";

const T = "Conditions générales d’utilisation — GuiLove Gifts";
const D = "Règles d’utilisation de GuiLove Gifts : commande, paiement, livraison, anonymat et responsabilités.";
export const Route = createFileRoute("/conditions")({
  head: () => ({ meta: [{ title: T }, { name: "description", content: D }, { property: "og:title", content: T }, { property: "og:description", content: D }, { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

function Page() {
  return (
    <LegalPage title="Conditions générales d’utilisation" intro="En utilisant GuiLove Gifts, vous acceptez les règles suivantes.">
      <section>
        <h2>Le service</h2>
        <p>GuiLove Gifts est une boutique en ligne de cadeaux romantiques livrés par GuiLove Team à Conakry.</p>
      </section>
      <section>
        <h2>Commande</h2>
        <ul>
          <li>Une commande contient de 1 à 5 articles, selon le stock disponible.</li>
          <li>Les articles sont réservés pendant une durée limitée pendant le paiement.</li>
          <li>La commande est confirmée seulement après confirmation du paiement.</li>
        </ul>
      </section>
      <section>
        <h2>Paiement</h2>
        <p>Les prix sont affichés en francs guinéens (FG). Le paiement se fait par Mobile Money via notre partenaire de paiement. Les moyens disponibles peuvent dépendre du pays du numéro payeur.</p>
      </section>
      <section>
        <h2>Livraison</h2>
        <ul>
          <li>La livraison est programmée au moins 48 heures à l’avance (heure de Conakry), sur un créneau choisi.</li>
          <li>La date et le créneau sont verrouillés une fois le paiement confirmé.</li>
          <li>GuiLove Team contacte le destinataire avant la livraison.</li>
          <li>Si le destinataire est injoignable, une nouvelle tentative ou une reprogrammation est proposée.</li>
          <li>Une fois la commande lancée, l’expéditeur ne peut normalement plus l’annuler.</li>
        </ul>
      </section>
      <section>
        <h2>Anonymat</h2>
        <p>Le choix d’identité (anonyme, dévoilé après livraison ou identité visible) est respecté. Voir la <Link to="/confidentialite" className="text-primary underline">politique de confidentialité</Link>.</p>
      </section>
      <section>
        <h2>Refus du destinataire</h2>
        <p>Le destinataire peut accepter ou refuser le cadeau. En cas de refus, la commande est alors remboursée selon la <Link to="/remboursement" className="text-primary underline">politique de remboursement</Link>.</p>
      </section>
      <section>
        <h2>Responsabilité du client</h2>
        <ul>
          <li>Vous êtes responsable de l’exactitude des informations fournies (nom et téléphone du destinataire, WhatsApp, numéro payeur).</li>
          <li>Un numéro erroné peut retarder ou empêcher la livraison.</li>
        </ul>
      </section>
      <section>
        <h2>Utilisation correcte</h2>
        <ul>
          <li>Les messages offensants, menaçants ou harcelants sont interdits.</li>
          <li>Toute tentative de fraude ou d’usage abusif peut entraîner l’annulation de la commande et la suspension du compte.</li>
          <li>Gardez votre mot de passe et votre code personnel secrets.</li>
        </ul>
      </section>
    </LegalPage>
  );
}
