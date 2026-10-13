import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { createThread, listThreads } from "@/lib/agribot-store";

export const Route = createFileRoute("/agribot/")({
  staticData: { sitemap: false },
  component: AgriBotIndex,
});

function AgriBotIndex() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const started = useRef(false);
  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;
    const uid = user?.id ?? null;
    (async () => {
      const list = await listThreads(uid).catch(() => []);
      const id = list[0]?.id ?? (await createThread(uid));
      nav({ to: "/agribot/$threadId", params: { threadId: id }, replace: true });
    })();
  }, [loading, user, nav]);
  return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
}
