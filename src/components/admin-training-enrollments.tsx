import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, X, RotateCcw } from "lucide-react";
import { toast } from "sonner";

type Row = {
  id: string; module_id: string; user_id: string; status: string; progress: number;
  completed_at: string | null; created_at: string; review_note: string | null;
};
type Mod = { id: string; title: string };
type Prof = { id: string; full_name: string | null; email: string | null; phone: string | null; region: string | null };

const LABEL: Record<string, string> = { pending: "En attente", approved: "Validée", rejected: "Refusée" };

export function AdminTrainingEnrollments() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [mod, setMod] = useState("all");
  const [q, setQ] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ["cms-enroll-review"],
    queryFn: async () => {
      const [{ data: rows }, { data: mods }] = await Promise.all([
        supabase.from("training_enrollments").select("id,module_id,user_id,status,progress,completed_at,created_at,review_note").order("created_at", { ascending: false }),
        supabase.from("training_modules").select("id,title"),
      ]);
      const ids = [...new Set((rows ?? []).map((r) => r.user_id))];
      const { data: profs } = ids.length
        ? await supabase.from("profiles").select("id,full_name,email,phone,region").in("id", ids)
        : { data: [] as Prof[] };
      return { rows: (rows ?? []) as Row[], mods: (mods ?? []) as Mod[], profs: (profs ?? []) as Prof[] };
    },
  });

  const rows = data?.rows ?? [];
  const modName = new Map((data?.mods ?? []).map((m) => [m.id, m.title]));
  const prof = new Map((data?.profs ?? []).map((p) => [p.id, p]));
  const counts = { pending: 0, approved: 0, rejected: 0 } as Record<string, number>;
  rows.forEach((r) => { counts[r.status] = (counts[r.status] ?? 0) + 1; });

  const filtered = rows.filter((r) => {
    if (status !== "all" && r.status !== status) return false;
    if (mod !== "all" && r.module_id !== mod) return false;
    if (q) {
      const p = prof.get(r.user_id);
      const hay = `${p?.full_name ?? ""} ${p?.email ?? ""} ${p?.phone ?? ""}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const decide = async (id: string, next: string) => {
    const { error } = await supabase.from("training_enrollments").update({
      status: next, review_note: notes[id] ?? null,
      reviewed_at: next === "pending" ? null : new Date().toISOString(),
      reviewed_by: next === "pending" ? null : user?.id ?? null,
    }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(next === "approved" ? "Candidature validée" : next === "rejected" ? "Candidature refusée" : "Remise en attente");
    qc.invalidateQueries({ queryKey: ["cms-enroll-review"] });
  };

  return (
    <Card className="mt-4 p-4">
      <h3 className="font-display text-lg font-bold">Candidatures aux formations</h3>
      <p className="mb-3 text-xs text-muted-foreground">
        {counts.pending} en attente · {counts.approved} validée(s) · {counts.rejected} refusée(s)
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder="Nom, e-mail, téléphone…" value={q} onChange={(e) => setQ(e.target.value)} className="w-56" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes</SelectItem>
            <SelectItem value="pending">En attente</SelectItem>
            <SelectItem value="approved">Validées</SelectItem>
            <SelectItem value="rejected">Refusées</SelectItem>
          </SelectContent>
        </Select>
        <Select value={mod} onValueChange={setMod}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes les formations</SelectItem>
            {(data?.mods ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Aucune candidature.</p>}
      <ul className="divide-y divide-border">
        {filtered.map((r) => {
          const p = prof.get(r.user_id);
          return (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {p?.full_name || "Sans nom"}
                  <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"} className="ml-2">{LABEL[r.status] ?? r.status}</Badge>
                </p>
                <p className="text-xs text-muted-foreground">
                  {modName.get(r.module_id) ?? "Formation supprimée"} · inscrit le {new Date(r.created_at).toLocaleDateString("fr-FR")} · progression {r.progress}%{r.completed_at ? " · terminée" : ""}
                </p>
                <p className="text-xs text-muted-foreground">{[p?.email, p?.phone, p?.region].filter(Boolean).join(" · ")}</p>
                {r.review_note && <p className="mt-1 text-xs italic">Note : {r.review_note}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input placeholder="Note (optionnel)" className="h-8 w-44" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                {r.status !== "approved" && <Button size="sm" onClick={() => decide(r.id, "approved")}><Check className="mr-1 h-4 w-4" />Valider</Button>}
                {r.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => decide(r.id, "rejected")}><X className="mr-1 h-4 w-4" />Refuser</Button>}
                {r.status !== "pending" && <Button size="sm" variant="ghost" onClick={() => decide(r.id, "pending")} aria-label="Remettre en attente"><RotateCcw className="h-4 w-4" /></Button>}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
