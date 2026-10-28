// Single source of truth mirroring the printed "Fiche de collecte des besoins" (v2).
export type SurveyProfile = "producteur" | "transformateur" | "consommateur";

export const SURVEY_PROFILES: Record<SurveyProfile, { label: string; section: string; questions: string[]; choiceQ: number; choices: string[]; otherLabel?: string }> = {
  producteur: {
    label: "Producteur / productrice", section: "A",
    questions: [
      "Quels produits cultivez-vous et dans quelle localité ?",
      "Quel volume produisez-vous habituellement par saison ?",
      "À qui vendez-vous généralement vos produits et comment trouvez-vous vos acheteurs ?",
      "Quelles sont vos principales difficultés pour vendre vos produits ?",
      "Quels services d'AgroConnect vous seraient les plus utiles ?",
    ],
    choiceQ: 4,
    choices: ["Trouver des acheteurs", "Publier mes produits", "Connaître les prix", "Alertes climatiques", "Formations", "Transport / logistique"],
    otherLabel: "Autre",
  },
  transformateur: {
    label: "Transformateur / transformatrice", section: "B",
    questions: [
      "Quels produits agricoles transformez-vous et quels produits finis commercialisez-vous ?",
      "Quelle est votre capacité habituelle de transformation ou d'achat de matières premières ?",
      "Dans quelles localités vous approvisionnez-vous et quelles difficultés rencontrez-vous ?",
      "Quelles sont vos exigences concernant la qualité, l'emballage et la livraison ?",
      "De quel accompagnement avez-vous besoin ?",
    ],
    choiceQ: 4,
    choices: ["Fournisseurs", "Clients", "Emballage", "Logistique", "Formation", "Financement", "Visibilité"],
    otherLabel: "Autre",
  },
  consommateur: {
    label: "Consommateur / acheteur", section: "C",
    questions: [
      "Quels produits agricoles achetez-vous le plus souvent ?",
      "À quelle fréquence achetez-vous ces produits et en quelles quantités ?",
      "Où ou auprès de qui vous approvisionnez-vous habituellement ?",
      "Quels critères influencent le plus vos achats ?",
      "Seriez-vous intéressé(e) par une plateforme pour découvrir des produits, comparer les offres et contacter les vendeurs ?",
    ],
    choiceQ: 3,
    choices: ["Prix", "Qualité", "Fraîcheur", "Origine", "Livraison", "Disponibilité", "Emballage"],
  },
};

// Producer Q4 (difficulties) is also multiple choice on the paper form.
export const PRODUCER_DIFFICULTIES = ["Trouver des acheteurs", "Connaître les prix", "Transport", "Stockage", "Informations"];
export const CONSUMER_INTEREST = ["Oui", "Non", "Peut-être"];
export const CONTACT_PREFS = ["Appel", "WhatsApp", "SMS"];
