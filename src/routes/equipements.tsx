import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/equipements")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Équipements agricoles — AgroConnect" },
      { name: "description", content: "Catalogue d'équipements pour coopératives, producteurs et transformateurs au Cameroun : recherche par filière et demande de devis." },
      { property: "og:title", content: "Équipements agricoles — AgroConnect" },
      { property: "og:description", content: "Trouvez l'équipement adapté à votre besoin et demandez un devis." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Layout,
});

function Layout() {
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("admin");
  const tab = "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted";
  const active = { className: "rounded-md px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground" };
  return (
    <div className="container-app py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Équipements</h1>
          <p className="text-muted-foreground">Du besoin réel de votre coopérative à l'équipement adapté.</p>
        </div>
        <nav className="flex flex-wrap gap-1">
          <Link to="/equipements" className={tab} activeOptions={{ exact: true }} activeProps={active}>Catalogue</Link>
          {user && <Link to="/equipements/mes-devis" className={tab} activeProps={active}>Mes devis & favoris</Link>}
          {isAdmin && <Link to="/equipements/admin" className={tab} activeProps={active}>Administration</Link>}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
