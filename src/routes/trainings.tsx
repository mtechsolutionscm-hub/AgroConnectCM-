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
import { GraduationCap, Plus, Trash2, CheckCircle2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { MediaEmbed } from "@/components/media-embed";

export const Route = createFileRoute("/trainings")({
  staticData: { sitemap: true },
  head: () => ({ meta: [{ title: "Formations — AgroConnect" }] }),
  component: TrainingsPage,
});

function TrainingsPage() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const canAuthor = user && (roles.includes("cooperative") || roles.includes("admin") || roles.includes("farmer"));
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", category: "agroecologie", content_url: "", duration_min: 30 });

  const { data: modules = [] } = useQuery({
    queryKey: ["trainings"],
    queryFn: async () => {
      const { data } = await supabase.from("training_modules").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: myEnrollments = [] } = useQuery({
    queryKey: ["my-enroll", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("training_enrollments").select("*").eq("user_id", user!.id);
      return data ?? [];
    },
  });

  const enrollStatus = new Map((myEnrollments as { module_id: string; status: string }[]).map((e) => [e.module_id, e.status]));
  const enrolledIds = new Set(enrollStatus.keys());

  const create = async () => {
    if (!user) return;
    if (!form.title) return toast.error("Titre requis");
    const { error } = await supabase.from("training_modules").insert({ ...form, author_id: user.id });
    if (error) return toast.error(error.message);
    toast.success("Formation publiée");
    setOpen(false);
    setForm({ title: "", description: "", category: "agroecologie", content_url: "", duration_min: 30 });
    qc.invalidateQueries({ queryKey: ["trainings"] });
  };

  const enroll = async (id: string) => {
    if (!user) return toast.error("Connectez-vous");
    const { error } = await supabase.from("training_enrollments").insert({ module_id: id, user_id: user.id, progress: 0 });
    if (error) return toast.error(error.message);
    toast.success("Inscription réussie");
    qc.invalidateQueries({ queryKey: ["my-enroll"] });
  };

  const remove = async (id: string) => {
    await supabase.from("training_modules").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["trainings"] });
  };

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Formations</h1>
          <p className="text-muted-foreground">Agroécologie, numérique, entrepreneuriat.</p>
        </div>
        {canAuthor && <Button onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouvelle</Button>}
      </div>

      {canAuthor && open && (
        <Card className="mb-6 border-primary/30 bg-primary/5 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div><Label>Catégorie</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div><Label>Durée (min)</Label><Input type="number" value={form.duration_min} onChange={(e) => setForm({ ...form, duration_min: +e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>URL contenu</Label><Input value={form.content_url} onChange={(e) => setForm({ ...form, content_url: e.target.value })} /></div>
          </div>
          <Button className="mt-3" onClick={create}>Publier</Button>
        </Card>
      )}

      {modules.length === 0 ? (
        <p className="text-muted-foreground">Aucune formation disponible.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(modules as { id: string; title: string; description: string | null; category: string; duration_min: number | null; author_id: string; content_url: string | null }[]).map((m) => (
            <li key={m.id}>
              <Card className="p-4 h-full">
                <div className="flex items-start justify-between gap-2">
                  <GraduationCap className="mt-1 h-5 w-5 text-primary" />
                  {user?.id === m.author_id && <Button variant="ghost" size="icon" onClick={() => remove(m.id)}><Trash2 className="h-4 w-4" /></Button>}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold">{m.title}</h3>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge variant="secondary">{m.category}</Badge>
                  {m.duration_min && <Badge variant="outline">{m.duration_min} min</Badge>}
                </div>
                {m.description && <p className="mt-2 text-sm text-muted-foreground">{m.description}</p>}
                {m.content_url && <TrainingPlayer url={m.content_url} title={m.title} />}
                <div className="mt-3 flex gap-2">
                  {user && (enrolledIds.has(m.id) ? (
                    <Button size="sm" variant="secondary" disabled><CheckCircle2 className="mr-1 h-4 w-4" />{enrollStatus.get(m.id) === "approved" ? "Inscription validée" : enrollStatus.get(m.id) === "rejected" ? "Inscription refusée" : "En attente de validation"}</Button>
                  ) : (
                    <Button size="sm" onClick={() => enroll(m.id)}>S'inscrire</Button>
                  ))}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TrainingPlayer({ url, title }: { url: string; title: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button size="sm" variant="outline" className="mt-3" onClick={() => setOpen(true)}>
        <PlayCircle className="mr-1 h-4 w-4" />Lire la vidéo
      </Button>
    );
  }
  return <div className="mt-3"><MediaEmbed url={url} title={title} /></div>;
}
