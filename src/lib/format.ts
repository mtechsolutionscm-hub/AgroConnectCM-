export const fcfa = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " FCFA";

export const dateShort = (d: string | Date) =>
  new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

export const CATEGORIES = [
  "Fruits",
  "Céréales",
  "Légumineuses",
  "Tubercules",
  "Maraîchage",
  "Cultures de rente",
  "Élevage",
  "Pêche",
  "Apiculture",
  "Transformés",
] as const;

export type Category = (typeof CATEGORIES)[number];
