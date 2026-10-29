import { useEffect, useRef, useState } from "react";
import { Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/** Adds +1 view once per mount and shows the live count. */
export function ViewCounter({ kind, id, initial }: { kind: "listing" | "news"; id: string; initial?: number | null }) {
  const [count, setCount] = useState<number>(initial ?? 0);
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (done.current === id) return;
    done.current = id;
    supabase.rpc("increment_view", { _kind: kind, _id: id }).then(({ data }) => {
      if (typeof data === "number") setCount(data);
    });
  }, [kind, id]);
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <Eye className="h-4 w-4" /> {count.toLocaleString("fr-FR")} vues
    </span>
  );
}
