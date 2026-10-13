import { createFileRoute, Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Politique de confidentialité — AgroConnect" },
      { name: "description", content: "Comment AgroConnect collecte, protège et utilise vos données : compte, KYC coopérative, paiements, géolocalisation de livraison." },
      { property: "og:title", content: "Politique de confidentialité — AgroConnect" },
      { property: "og:description", content: "Protection des données personnelles sur AgroConnect." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold md:text-xl">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function PrivacyPage() {
  return (
    <div className="container-app py-6 md:py-10">
      <Card className="mx-auto max-w-3xl space-y-6 p-5 md:p-8">
        <header className="space-y-1">
          <h1 className="font-display text-2xl font-black md:text-3xl">Politique de confidentialité</h1>
          <p className="text-xs text-muted-foreground">Dernière mise à jour : août 2026</p>
        </header>

        <Section title="1. Données que nous collectons">
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Compte</strong> : nom, e-mail, téléphone, région, langue, photo de profil.</li>
            <li><strong>Activité</strong> : annonces publiées, commandes, messages, notifications.</li>
            <li><strong>Paiement</strong> : références de transaction, méthode utilisée, montants. Nous ne stockons jamais vos codes secrets Mobile Money.</li>
            <li><strong>KYC coopérative</strong> : documents d'enregistrement et pièces d'identité des responsables, conservés dans un espace de stockage privé accessible uniquement à l'équipe de validation.</li>
            <li><strong>Livraison</strong> : adresse renseignée et position du livreur pendant une livraison active uniquement.</li>
          </ul>
        </Section>

        <Section title="2. Utilisation">
          <p>
            Vos données servent exclusivement à faire fonctionner le service : création de compte,
            mise en relation, traitement des paiements et litiges, suivi de livraison, alertes climatiques
            et notifications que vous avez activées. Aucune revente de données à des tiers.
          </p>
        </Section>

        <Section title="3. Sécurité">
          <ul className="list-disc space-y-1 pl-5">
            <li>Accès aux données protégé par authentification et règles de sécurité par ligne (chaque utilisateur ne voit que ses données).</li>
            <li>Codes de livraison et codes PIN stockés sous forme de hachage, jamais en clair.</li>
            <li>Webhooks de paiement vérifiés par signature cryptographique.</li>
            <li>Documents KYC et preuves de livraison dans des espaces privés, accessibles uniquement aux parties concernées.</li>
          </ul>
        </Section>

        <Section title="4. Conservation">
          <p>
            Les données de compte sont conservées tant que le compte est actif. Les données comptables
            (commandes, transactions, écritures du grand livre) sont conservées pour répondre aux
            obligations légales et de traçabilité, même après suppression du compte.
          </p>
        </Section>

        <Section title="5. Vos droits">
          <p>
            Vous pouvez consulter et modifier vos données depuis votre profil, désactiver les notifications
            à tout moment, et demander la suppression de votre compte via le support.
          </p>
        </Section>

        <Section title="6. Contact">
          <p>
            Support : <Link to="/support" className="text-primary underline">page d'assistance</Link> ·
            Voir aussi les <Link to="/terms" className="text-primary underline">conditions d'utilisation</Link>.
          </p>
        </Section>
      </Card>
    </div>
  );
}
