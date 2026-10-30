export const B2B_REQUEST_TYPES = [
  "Ravitaillement régulier",
  "Approvisionnement en gros",
  "Contrat de production (pré-financement)",
  "Fourniture d'intrants / équipements",
  "Transport & logistique",
  "Transformation à façon",
];
export const B2B_SECTORS = ["Hôtellerie / restauration", "Supermarché / distribution", "Industrie agroalimentaire", "Institution / ONG", "Export", "École / hôpital / cantine", "Autre"];
export const B2B_FREQUENCIES = ["Ponctuel", "Hebdomadaire", "Mensuel", "Trimestriel", "Saisonnier"];
export const B2B_STATUSES: Record<string, string> = {
  new: "Nouvelle", contacted: "Contactée", negotiation: "En négociation", signed: "Contrat signé", declined: "Déclinée",
};
