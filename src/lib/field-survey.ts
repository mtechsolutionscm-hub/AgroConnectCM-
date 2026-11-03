// Fiche de collecte terrain AgroConnect — 10 questions.
// Stored in needs_surveys with activity = FIELD_SURVEY_TAG and this column mapping:
// q1 département · q2 filière · q3 volume · q4 services · q5 délai · choices besoins
// preferred_contact canal · agent collecteur · organization organisation.
export const FIELD_SURVEY_TAG = "fiche-terrain-10";

export const REGIONS: Record<string, string[]> = {
  Adamaoua: ["Djérem", "Faro-et-Déo", "Mayo-Banyo", "Mbéré", "Vina"],
  Centre: ["Haute-Sanaga", "Lekié", "Mbam-et-Inoubou", "Mbam-et-Kim", "Méfou-et-Afamba", "Méfou-et-Akono", "Mfoundi", "Nyong-et-Kéllé", "Nyong-et-Mfoumou", "Nyong-et-So'o"],
  Est: ["Boumba-et-Ngoko", "Haut-Nyong", "Kadey", "Lom-et-Djérem"],
  "Extrême-Nord": ["Diamaré", "Logone-et-Chari", "Mayo-Danay", "Mayo-Kani", "Mayo-Sava", "Mayo-Tsanaga"],
  Littoral: ["Moungo", "Nkam", "Sanaga-Maritime", "Wouri"],
  Nord: ["Bénoué", "Faro", "Mayo-Louti", "Mayo-Rey"],
  "Nord-Ouest": ["Boyo", "Bui", "Donga-Mantung", "Menchum", "Mezam", "Momo", "Ngo-Ketunjia"],
  Ouest: ["Bamboutos", "Haut-Nkam", "Hauts-Plateaux", "Koung-Khi", "Menoua", "Mifi", "Ndé", "Noun"],
  Sud: ["Dja-et-Lobo", "Mvila", "Océan", "Vallée-du-Ntem"],
  "Sud-Ouest": ["Fako", "Koupé-Manengouba", "Lebialem", "Manyu", "Meme", "Ndian"],
};

export const ACTOR_PROFILES = ["Producteur agricole", "Coopérative / GIC", "Acheteur / commerçant", "Transformateur", "Transporteur / logisticien", "Fournisseur d'intrants", "Institution / partenaire", "Autre acteur agricole"];
export const FILIERES = ["Maïs", "Manioc", "Cacao", "Café", "Banane plantain", "Riz", "Arachide", "Haricot", "Pomme de terre", "Oignon", "Tomate", "Huile de palme", "Élevage", "Pisciculture", "Autre"];
export const UNITS = ["Tonnes", "Kg", "Sacs", "Litres", "Hectares", "Têtes"];
export const NEEDS = ["Trouver des acheteurs", "Connaître les prix du marché", "Transport / livraison", "Stockage / conservation", "Accès aux intrants", "Financement agricole", "Formation agricole", "Conseils techniques / alertes climatiques", "Trouver des fournisseurs", "Suivi des commandes et paiements"];
export const SERVICES = ["Marketplace agricole", "Information sur les prix", "Mise en relation commerciale", "Logistique et transport", "Solutions de stockage", "Accès aux intrants", "AgroConnect Academy / formation", "Informations climatiques", "Services de gestion pour coopératives", "Services de données et tableaux de bord"];
export const DELAYS = ["Immédiatement", "Dans les 30 jours", "Cette saison agricole", "À moyen terme"];
export const CHANNELS = ["WhatsApp", "Appel téléphonique", "SMS", "Visite terrain", "E-mail"];

// ---- Formulaire dynamique v2 (cahier des charges) ----
export const FIELD_SURVEY_V2_TAG = "fiche-dynamique-v2";
export const RELATIONS = ["Producteurs", "Acheteurs", "Coopératives", "Transformateurs", "Transporteurs", "Fournisseurs", "Institutions / partenaires"];
export const INFO_TOPICS = ["Prix du marché", "Opportunités commerciales", "Formations", "Alertes climatiques"];
type Qs = { k: string; label: string; qty?: boolean }[];
const q = (k: string, label: string, qty = false) => ({ k, label, qty });
export const PROFILE_BLOCKS: Record<string, Qs> = {
  "Producteur agricole": [q("cultures", "Principales cultures ou productions"), q("superficie", "Superficie exploitée (hectares)"), q("production", "Production moyenne par campagne", true), q("dispo", "Quantité disponible / prévisionnelle à la vente", true), q("periodes", "Périodes de récolte / commercialisation"), q("lieu_exploitation", "Localité de l'exploitation"), q("stockage", "Espace de stockage ou équipements (lesquels ?)"), q("besoins_specifiques", "Besoins (acheteurs, intrants, équipements, financement, transport, stockage, formation, conseils, alertes)")],
  "Coopérative / GIC": [q("statut", "Statut / type d'organisation"), q("membres", "Membres total / actifs"), q("filieres", "Principales filières"), q("volume", "Volume moyen de production ou collecte par campagne", true), q("regroupable", "Quantités regroupables et commercialisables", true), q("infrastructures", "Magasin, entrepôt ou équipement collectif"), q("partenaires", "Acheteurs, transformateurs ou partenaires actuels"), q("besoins_specifiques", "Besoins (marchés, contrats, stockage, transport, équipements, intrants, financement, formation)")],
  "Acheteur / commerçant": [q("produits", "Produits agricoles recherchés"), q("quantite", "Quantité par commande ou période", true), q("frequence", "Fréquence d'achat (ponctuel, semaine, mois, campagne)"), q("zones", "Zones d'approvisionnement souhaitées"), q("prix", "Prix d'achat indicatif / fourchette"), q("qualite", "Exigences qualité, conditionnement, calibrage"), q("transport", "Transport propre ou besoin de livraison"), q("recherche", "Fournisseurs réguliers, coopératives ou contrats recherchés")],
  Transformateur: [q("produits", "Produits transformés ou à transformer"), q("capacite", "Capacité de transformation (par jour/semaine/mois)", true), q("matieres", "Matières premières recherchées", true), q("frequence", "Fréquence d'approvisionnement"), q("equipements", "Équipements possédés"), q("equipements_recherches", "Équipements supplémentaires recherchés"), q("stockage", "Stockage et conservation"), q("besoins_specifiques", "Besoins (fournisseurs, équipements, maintenance, emballages, financement, formation, transport, débouchés)")],
  "Transporteur / logisticien": [q("service", "Type de transport / service logistique"), q("vehicules", "Véhicules (camion, camionnette, tricycle, moto, autre)"), q("capacite", "Capacité de chargement par véhicule", true), q("zones", "Zones desservies"), q("itineraires", "Destinations / itinéraires habituels"), q("produits", "Produits transportables"), q("formule", "Ponctuel, régulier ou contrats"), q("perissables", "Moyens pour produits périssables / sensibles"), q("besoins_specifiques", "Besoins (clients, contrats, retours, équipements, entretien, financement)")],
  "Fournisseur d'intrants": [q("produits", "Produits fournis (semences, engrais, phyto, aliments, matériel…)"), q("marques", "Marques, catégories ou références"), q("stock", "Quantités habituellement en stock", true), q("zones", "Zones de distribution"), q("livraison", "Livraison ? Zones"), q("vente", "Détail, gros ou les deux"), q("clients", "Clients ciblés"), q("souhaits", "Devis, référencement ou réseau de distribution")],
  "Institution / partenaire": [q("nature", "Nature de l'organisation"), q("domaines", "Domaines d'intervention"), q("zones", "Régions et localités d'intervention"), q("publics", "Publics accompagnés"), q("services", "Services proposés"), q("programmes", "Programmes / opportunités à diffuser"), q("collaboration", "Collaboration recherchée avec AgroConnect"), q("contact", "Nom et fonction de la personne de contact")],
  "Autre acteur agricole": [q("role", "Activité / rôle dans la chaîne de valeur"), q("offre", "Produits, services ou compétences"), q("clients", "Clients ou partenaires habituels"), q("zones", "Zones d'intervention"), q("capacites", "Capacités ou ressources principales"), q("besoins_specifiques", "Besoins et collaborations recherchées")],
};

// ---- Rubrique transversale Confiance, collaboration et paix ----
export const TRUST_DIFFICULTIES = ["Manque de confiance entre les acteurs", "Difficultés à établir des partenariats durables", "Conflits liés aux transactions commerciales", "Manque de transparence dans les échanges", "Difficultés de communication et de dialogue", "Conflits liés à l'accès aux terres ou aux ressources", "Absence de mécanismes de médiation", "Aucune difficulté particulière", "Autre"];
export const TRUST_SUPPORT = ["Formation sur la confiance et la collaboration", "Dialogue et rapprochement entre acteurs", "Médiation et résolution pacifique des conflits", "Accompagnement à la construction de partenariats", "Sensibilisation à la paix et à la cohésion sociale", "Non, pas pour le moment"];
export const TRUST_DIALOGUE = ["Oui, régulièrement", "Oui, occasionnellement", "Non"];
