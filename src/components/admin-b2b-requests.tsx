import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { B2B_STATUSES } from "@/lib/b2b";

export function AdminB2BRequests() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["admin-b2b-requests"],
    queryFn: async () => (await supabase.from("b2b_requests").select("*").order("created_at", { ascending: false }).limit(200)).data ?? [],
  });
  async function update(id: string, patch: { status?: string; admin_note?: string }) {
    const { error } = await supabase.from("b2b_requests").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Demande mise à jour");
    qc.invalidateQueries({ queryKey: ["admin-b2b-requests"] });
  }
  return (
    <Card className="p-4 space-y-3">
      <p className="font-display font-bold">🤝 Demandes de contrat B2B ({data.length})</p>
      {data.length === 0 && <p className="text-sm text-muted-foreground">Aucune demande pour le moment.</p>}
      {data.map((r) => (
        <div key={r.id} className="rounded-lg border p-3 text-sm space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{r.company} · {r.request_type}</strong>
            <select className="h-8 rounded-md border bg-background px-2 text-xs" value={r.status} onChange={(e) => update(r.id, { status: e.target.value })}>
              {Object.entries(B2B_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <p className="text-muted-foreground">{new Date(r.created_at).toLocaleString("fr-FR")} · {r.sector ?? "—"}</p>
          <p>👤 {r.contact_name} · 📞 <a className="text-primary" href={`tel:${r.phone}`}>{r.phone}</a>{r.email && <> · ✉️ <a className="text-primary" href={`mailto:${r.email}`}>{r.email}</a></>}</p>
          <p>📦 {r.products}{r.volume && ` — ${r.volume}`}{r.frequency && ` · ${r.frequency}`}</p>
          <p>📍 {r.delivery_region ?? "—"}{r.start_date && ` · début ${new Date(r.start_date).toLocaleDateString("fr-FR")}`}{r.duration && ` · ${r.duration}`}{r.budget && ` · budget ${r.budget}`}</p>
          {r.message && <p className="whitespace-pre-line">{r.message}</p>}
          <Textarea rows={2} placeholder="Note interne" defaultValue={r.admin_note ?? ""} onBlur={(e) => e.target.value !== (r.admin_note ?? "") && update(r.id, { admin_note: e.target.value })} />
        </div>
      ))}
    </Card>
  );
}
