import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { updateOfflineVolume } from "@/lib/admin.functions";

const FIELDS = [
  ["offline_gmv_24h", "Ventes retrait 24 h (FCFA)"],
  ["offline_gmv_7d", "Ventes retrait 7 jours (FCFA)"],
  ["offline_gmv_30d", "Ventes retrait 30 jours (FCFA)"],
  ["offline_gmv_total", "Ventes retrait total cumulé (FCFA)"],
  ["offline_orders_24h", "Commandes retrait 24 h"],
  ["offline_orders_total", "Commandes retrait total"],
] as const;

export function AdminOfflineVolume({ settings }: { settings: any }) {
  const qc = useQueryClient();
  const fn = useServerFn(updateOfflineVolume);
  const [v, setV] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!settings) return;
    setV(Object.fromEntries(FIELDS.map(([k]) => [k, String(settings[k] ?? 0)])));
  }, [settings]);
  const mut = useMutation({
    mutationFn: () => fn({ data: Object.fromEntries(FIELDS.map(([k]) => [k, Math.max(0, Math.round(Number(v[k]) || 0))])) as any }),
    onSuccess: () => { toast.success("Volumes retrait enregistrés"); qc.invalidateQueries({ queryKey: ["platform-settings"] }); qc.invalidateQueries({ queryKey: ["public-platform-stats"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card className="mt-4 max-w-lg p-6">
      <h2 className="font-display text-lg font-bold">Ventes physiques & retraits (pick-up)</h2>
      <p className="mb-4 text-xs text-muted-foreground">Ces montants s'ajoutent aux ventes de la plateforme dans les chiffres affichés sur l'accueil. Les commandes existantes ne sont pas modifiées.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <div key={k}>
            <Label className="text-xs">{label}</Label>
            <Input type="number" min="0" value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <Button className="mt-4" onClick={() => mut.mutate()} disabled={mut.isPending}>Enregistrer</Button>
    </Card>
  );
}
