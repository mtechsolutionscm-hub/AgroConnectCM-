import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/orders")({
  staticData: { sitemap: false },
  component: () => <Outlet />,
});
