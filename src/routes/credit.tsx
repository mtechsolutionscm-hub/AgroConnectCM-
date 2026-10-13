import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { fcfa, dateShort } from "@/lib/format";
import { Wallet, Calculator, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";
import { RoleGuard } from "@/components/role-guard";

export const Route = createFileRoute("/credit")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Crédit agricole — AgroConnect" },
      { name: "description", content: "Simulateur de crédit agricole et demande de financement pour producteurs et transformateurs." },
    ],
  }),
  component: () => <RoleGuard allow={["farmer", "cooperative", "transformer", "admin"]}><CreditPage /></RoleGuard>,
});

const RATE_ANNUAL = 0.08; // 8% indicative

function monthlyPayment(amount: number, months: number, annualRate = RATE_ANNUAL) {
  const r = annualRate / 12;
  if (r === 0) return amount / months;
  return (amount * r) / (1 - Math.pow(1 + r, -months));
}

function CreditPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const [form, setForm] = useState({
    amount_fcfa: 500000, term_months: 12, purpose: "", monthly_income_fcfa: 0,
  });

  const { data: apps = [] } = useQuery({
    queryKey: ["my-credit", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("credit_applications").select("*").eq("user_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const submit = async () => {
    if (!user) return;
    if (!form.purpose.trim()) return toast.error("Décrivez l'objet du financement");
    const { error } = await supabase.from("credit_applications").insert({
      user_id: user.id,
      amount_fcfa: form.amount_fcfa,
      term_months: form.term_months,
      purpose: form.purpose,
      monthly_income_fcfa: form.monthly_income_fcfa || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Demande envoyée");
    setForm({ ...form, purpose: "" });
    qc.invalidateQueries({ queryKey: ["my-credit"] });
  };

  if (!user) return null;

  const monthly = Math.round(monthlyPayment(form.amount_fcfa, form.term_months));
  const total = monthly * form.term_months;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:py-12">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-black lg:text-4xl">Crédit agricole</h1>
        <p className="mt-1 text-muted-foreground">Simulez votre financement et soumettez une demande à nos partenaires.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-bold">Simulateur & demande</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Montant souhaité (FCFA)</label>
              <Input type="number" min={50000} step={50000} value={form.amount_fcfa}
                onChange={(e) => setForm({ ...form, amount_fcfa: +e.target.value })} />
              <input type="range" min={50000} max={5000000} step={50000} value={form.amount_fcfa}
                onChange={(e) => setForm({ ...form, amount_fcfa: +e.target.value })}
                className="mt-2 w-full accent-primary" />
            </div>

            <div>
              <label className="text-sm font-medium">Durée (mois)</label>
              <Input type="number" min={1} max={60} value={form.term_months}
                onChange={(e) => setForm({ ...form, term_months: Math.max(1, Math.min(60, +e.target.value)) })} />
              <div className="mt-2 flex flex-wrap gap-2">
                {[6, 12, 18, 24, 36].map((m) => (
                  <button key={m} onClick={() => setForm({ ...form, term_months: m })}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${form.term_months === m ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    {m} mois
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium">Revenu mensuel estimé (FCFA)</label>
              <Input type="number" value={form.monthly_income_fcfa}
                onChange={(e) => setForm({ ...form, monthly_income_fcfa: +e.target.value })} />
            </div>

            <div>
              <label className="text-sm font-medium">Objet du financement</label>
              <Textarea rows={3} placeholder="Ex : achat de semences améliorées et système d'irrigation goutte-à-goutte pour 2 hectares de maraîchage…"
                value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
            </div>

            <Button onClick={submit} size="lg" className="w-full bg-gold text-forest hover:bg-gold/90">
              <Wallet className="mr-2 h-4 w-4" /> Soumettre la demande
            </Button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="bg-forest p-6 text-cream">
            <p className="text-sm text-cream/70">Mensualité estimée</p>
            <p className="mt-1 font-display text-4xl font-black text-leaf">{fcfa(monthly)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-cream/60">Taux indicatif</p><p className="font-bold">{(RATE_ANNUAL * 100).toFixed(1)}% / an</p></div>
              <div><p className="text-cream/60">Coût total</p><p className="font-bold">{fcfa(total)}</p></div>
              <div><p className="text-cream/60">Intérêts</p><p className="font-bold">{fcfa(total - form.amount_fcfa)}</p></div>
              <div><p className="text-cream/60">Durée</p><p className="font-bold">{form.term_months} mois</p></div>
            </div>
            <p className="mt-4 text-xs text-cream/50">Estimation basée sur un taux moyen partenaire. Le taux final dépend du dossier.</p>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 font-display text-lg font-bold">Mes demandes</h3>
            {apps.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune demande en cours.</p>
            ) : (
              <ul className="space-y-2">
                {(apps as { id: string; amount_fcfa: number; term_months: number; status: string; created_at: string; decision_note: string | null }[]).map((a) => {
                  const statusIcon = a.status === "approved" || a.status === "disbursed" ? CheckCircle2 : Clock;
                  const statusColor = a.status === "approved" || a.status === "disbursed" ? "text-emerald-600" : a.status === "rejected" ? "text-red-600" : "text-amber-600";
                  return (
                    <li key={a.id} className="rounded-lg border border-border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold">{fcfa(a.amount_fcfa)} <span className="text-xs font-normal text-muted-foreground">· {a.term_months} mois</span></p>
                          <p className="text-xs text-muted-foreground">{dateShort(a.created_at)}</p>
                        </div>
                        <Badge variant="outline" className={statusColor}>
                          {(() => { const Icon = statusIcon; return <Icon className="mr-1 h-3 w-3" />; })()}
                          {a.status}
                        </Badge>
                      </div>
                      {a.decision_note && <p className="mt-2 text-xs italic text-muted-foreground">« {a.decision_note} »</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
