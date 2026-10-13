import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/jobs")({
  staticData: { sitemap: true },
  component: JobsLayout,
});

function JobsLayout() {
  const { user } = useAuth();
  const tab = "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted";
  const active = { className: "rounded-md px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground" };
  return (
    <div className="container-app py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">AgroJobs</h1>
          <p className="text-muted-foreground">Offres d'emploi, stages et opportunités du secteur agricole.</p>
        </div>
        <nav className="flex flex-wrap gap-1">
          <Link to="/jobs" className={tab} activeOptions={{ exact: true }} activeProps={active}>Offres</Link>
          {user && <Link to="/jobs/me" className={tab} activeProps={active}>Mon espace candidat</Link>}
          {user && <Link to="/jobs/recruiter" className={tab} activeProps={active}>Espace recruteur</Link>}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
