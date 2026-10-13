import { createFileRoute } from "@tanstack/react-router";
import { CoopDashboardPage } from "./coop-dashboard";

// Alias : GIC / Associations utilisent la même infrastructure de comptes que les
// coopératives. Le libellé s'ajuste automatiquement selon `entity_type`.
export const Route = createFileRoute("/gic-dashboard")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Tableau de bord GIC / Association — AgroConnect" }],
  }),
  component: CoopDashboardPage,
});
