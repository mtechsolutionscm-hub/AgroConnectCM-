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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CloudRain, Plus, Trash2 } from "lucide-react";
import { dateShort } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/alerts")({
  head: () => ({ meta: [{ title: "Alertes climatiques — AgroConnect" }] }),
  component: AlertsPage,
});

function AlertsPage() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const isAdmin = roles.includes("admin");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ region: "", title: "", message: "", severity: "info" });

  const { data: alerts = [] } = useQuery({
    queryKey: ["alerts"],
    queryFn: async () => {
      const { data } = await supabase.from("climate_alerts").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const create = async () => {
    if (!user) return;
    if (!form.region || !form.title || !form.message) return toast.error("Champs requis");
    const { error } = await supabase.from("climate_alerts").insert({
      ...form, severity: form.severity as "info" | "warning" | "critical", created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Alerte publiée");
    setOpen(false);
    setForm({ region: "", title: "", message: "", severity: "info" });
    qc.invalidateQueries({ queryKey: ["alerts"] });
  };

  const remove = async (id: string) => {
    await supabase.from("climate_alerts").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["alerts"] });
  };

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Alertes climatiques</h1>
          <p className="text-muted-foreground">Informations météo et conseils techniques.</p>
        </div>
        {isAdmin && <Button onClick={() => setOpen(!open)}><Plus className="mr-1 h-4 w-4" />Nouvelle</Button>}
      </div>

      {isAdmin && open && (
        <Card className="mb-6 border-primary/30 bg-primary/5 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
            <div><Label>Sévérité</Label>
              <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">Info</SelectItem>
                  <SelectItem value="warning">Attention</SelectItem>
                  <SelectItem value="critical">Critique</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2"><Label>Titre</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Message</Label><Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
          </div>
          <Button className="mt-3" onClick={create}>Publier</Button>
        </Card>
      )}

      {alerts.length === 0 ? (
        <p className="text-muted-foreground">Aucune alerte pour le moment.</p>
      ) : (
        <ul className="grid gap-3">
          {(alerts as { id: string; region: string; title: string; message: string; severity: string; created_at: string }[]).map((a) => (
            <li key={a.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {a.severity === "critical" ? <AlertTriangle className="mt-1 h-5 w-5 text-destructive" /> : <CloudRain className="mt-1 h-5 w-5 text-primary" />}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-lg font-bold">{a.title}</h3>
                        <Badge variant={a.severity === "critical" ? "destructive" : "outline"}>{a.severity}</Badge>
                        <Badge variant="secondary">{a.region}</Badge>
                      </div>
                      <p className="mt-1 text-sm">{a.message}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{dateShort(a.created_at)}</p>
                    </div>
                  </div>
                  {isAdmin && <Button variant="ghost" size="icon" onClick={() => remove(a.id)}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
