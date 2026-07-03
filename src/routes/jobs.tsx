import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { fcfa, dateShort } from "@/lib/format";
import { Briefcase, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/jobs")({
  head: () => ({ meta: [{ title: "AgroJobs — AgroConnect" }] }),
  component: JobsPage,
});

function JobsPage() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", category: "agriculture", location: "", salary_cfa: 0 });
  const canPost = !!user && (roles.includes("cooperative") || roles.includes("farmer") || roles.includes("transformer") || roles.includes("admin"));
  const canApply = !!user && !roles.includes("admin");

  const { data: jobs = [] } = useQuery({
    queryKey: ["jobs"],
    queryFn: async () => {
      const { data } = await supabase.from("jobs").select("*").eq("status", "open").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const create = async () => {
    if (!user) return toast.error("Connectez-vous");
    if (!form.title) return toast.error("Titre requis");
    const { error } = await supabase.from("jobs").insert({ ...form, poster_id: user.id, salary_cfa: form.salary_cfa || null });
    if (error) return toast.error(error.message);
    toast.success("Offre publiée");
    setOpen(false);
    setForm({ title: "", description: "", category: "agriculture", location: "", salary_cfa: 0 });
    qc.invalidateQueries({ queryKey: ["jobs"] });
  };

  const apply = async (jobId: string) => {
    if (!user) return toast.error("Connectez-vous pour postuler");
    const { error } = await supabase.from("job_applications").insert({ job_id: jobId, applicant_id: user.id });
    if (error) return toast.error(error.message);
    toast.success("Candidature envoyée");
  };

  const remove = async (id: string) => {
    await supabase.from("jobs").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["jobs"] });
  };

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">AgroJobs Match</h1>
          <p className="text-muted-foreground">Métiers verts, numériques et agricoles.</p>
        </div>
        {canPost && <Button onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Publier</Button>}
      </div>

      {open && canPost && (
        <Card className="mb-6 border-primary/30 bg-primary/5 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div><Label>Catégorie</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div><Label>Lieu</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div><Label>Salaire (FCFA)</Label><Input type="number" value={form.salary_cfa} onChange={(e) => setForm({ ...form, salary_cfa: +e.target.value })} /></div>
          </div>
          <Button className="mt-3" onClick={create}>Publier</Button>
        </Card>
      )}

      {jobs.length === 0 ? (
        <p className="text-muted-foreground">Aucune offre disponible.</p>
      ) : (
        <ul className="grid gap-3">
          {(jobs as { id: string; title: string; description: string | null; category: string; location: string | null; salary_cfa: number | null; poster_id: string; created_at: string }[]).map((j) => (
            <li key={j.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Briefcase className="mt-1 h-5 w-5 text-primary" />
                    <div>
                      <h3 className="font-display text-lg font-bold">{j.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{j.category}</Badge>
                        {j.location && <Badge variant="outline">{j.location}</Badge>}
                        {j.salary_cfa && <Badge className="bg-gold text-gold-foreground">{fcfa(j.salary_cfa)}/mois</Badge>}
                      </div>
                      {j.description && <p className="mt-2 text-sm">{j.description}</p>}
                      <p className="mt-2 text-xs text-muted-foreground">{dateShort(j.created_at)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {canApply && user && user.id !== j.poster_id && <Button size="sm" onClick={() => apply(j.id)}>Postuler</Button>}
                    {user?.id === j.poster_id && <Button variant="ghost" size="icon" onClick={() => remove(j.id)}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
