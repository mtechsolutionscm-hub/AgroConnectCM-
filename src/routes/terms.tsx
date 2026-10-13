import { createFileRoute, Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { useCommissionPct } from "@/hooks/use-commission-pct";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Conditions d'utilisation — AgroConnect" },
      { name: "description", content: "Conditions générales d'utilisation et de vente d'AgroConnect : commission plateforme configurée par l’administration, paiement, livraison optionnelle, obligations des vendeurs." },
      { property: "og:title", content: "Conditions d'utilisation — AgroConnect" },
      { property: "og:description", content: "Conditions générales de vente et d'utilisation d'AgroConnect." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold md:text-xl">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function TermsPage() {
  const pct = useCommissionPct() ?? "…";
  return (
    <div className="container-app py-6 md:py-10">
      <Card className="mx-auto max-w-3xl space-y-6 p-5 md:p-8">
        <header className="space-y-1">
          <h1 className="font-display text-2xl font-black md:text-3xl">Conditions d'utilisation & politique de vente</h1>
          <p className="text-xs text-muted-foreground">Dernière mise à jour : août 2026</p>
        </header>

        <Section title="1. Objet">
          <p>
            AgroConnect est une place de marché agricole mettant en relation producteurs, coopératives,
            transformateurs, transporteurs et acheteurs au Cameroun. L'utilisation de la plateforme
            implique l'acceptation pleine et entière des présentes conditions.
          </p>
        </Section>

        <Section title={`2. Politique de commission — ${pct} % sur le prix affiché`}>
          <p>
            Une <strong>commission de service de {pct} %</strong> est appliquée par la plateforme sur le prix
            de chaque article vendu. Cette commission est <strong>prélevée automatiquement lors de la commande</strong>,
            sur le montant payé par l'acheteur, avant reversement au vendeur.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Le prix affiché à l'acheteur est le prix fixé par le vendeur (commission incluse).</li>
            <li>Le vendeur perçoit : <strong>prix × 93 %</strong>, moins une éventuelle commission coopérative.</li>
            <li>Le vendeur doit accepter cette politique <strong>avant la publication</strong> de chaque annonce.</li>
            <li>Le vendeur est invité à intégrer les {pct} % dans son prix de vente pour préserver sa marge.</li>
            <li>Les frais de livraison ne sont pas soumis à la commission plateforme ; ils reviennent à l'agence choisie.</li>
            <li>Le taux peut être ajusté par la plateforme ; le taux applicable est celui affiché au moment de la publication et de la commande.</li>
          </ul>
        </Section>

        <Section title="3. Validation des commandes — paiement obligatoire">
          <p>
            Une commande n'est <strong>validée qu'après confirmation effective du paiement</strong>
            (Mobile Money / portefeuille AgroConnect). Tant que le paiement n'est pas confirmé, la commande
            reste au statut « en attente de paiement » : le vendeur n'est pas engagé, aucune préparation
            n'est déclenchée, et le code de livraison à 8 chiffres n'est pas activé.
          </p>
          <p>
            Les fonds sont conservés en séquestre (escrow) jusqu'à la confirmation de la remise, puis
            répartis entre le vendeur, la coopérative, l'agence de livraison et la plateforme.
          </p>
        </Section>

        <Section title="4. Livraison optionnelle">
          <p>
            La livraison est <strong>optionnelle</strong>. L'acheteur choisit librement entre le
            <strong> retrait sur place</strong> (aucun frais de livraison) et la
            <strong> livraison à domicile</strong> via une agence urbaine ou interurbaine.
            Les frais de livraison dépendent du poids et de la grille tarifaire de l'agence sélectionnée.
          </p>
        </Section>

        <Section title="5. Obligations du vendeur">
          <ul className="list-disc space-y-1 pl-5">
            <li>Publier des informations exactes (photos réelles, poids, stock, état sanitaire pour l'élevage).</li>
            <li>Honorer les commandes payées dans les délais annoncés.</li>
            <li>Respecter la réglementation applicable aux produits agricoles et d'élevage.</li>
          </ul>
        </Section>

        <Section title="6. Litiges et remboursements">
          <p>
            En cas de litige, l'acheteur peut ouvrir une réclamation depuis le détail de la commande.
            Tant que les fonds sont en séquestre, la plateforme peut procéder à un remboursement total
            ou partiel après examen des preuves de remise (photos, signatures, horodatage).
          </p>
        </Section>

        <Section title="7. Contact">
          <p>
            Support : <Link to="/support" className="text-primary underline">page d'assistance</Link> ·
            Voir aussi la <Link to="/privacy" className="text-primary underline">politique de confidentialité</Link>.
          </p>
        </Section>
      </Card>
    </div>
  );
}
