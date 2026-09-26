import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ChevronRight, ChevronDown, Landmark, MapPin, Building, UserPlus, Copy, KeyRound, Power } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  CAMEROON_REGIONS, CAMEROON_DEPARTMENTS, HIERARCHY_LEVELS, titlesFor, levelLabel,
  type HierarchyLevel,
} from "@/lib/cameroon-admin";
import {
  getMyHierarchyProfile, listHierarchy, createSubAccount, setSubAccountActive,
} from "@/lib/institution-hierarchy.functions";

const norm = (x: string) => (x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const TOTAL_DEPTS = Object.values(CAMEROON_DEPARTMENTS).reduce((s, d) => s + d.length, 0);

type Member = any;

export function InstitutionOrgChart({ institutionId }: { institutionId?: string | null }) {
  const qc = useQueryClient();
  const profileFn = useServerFn(getMyHierarchyProfile);
  const listFn = useServerFn(listHierarchy);
  const createFn = useServerFn(createSubAccount);
  const activeFn = useServerFn(setSubAccountActive);

  const profile = useQuery({ queryKey: ["hier-profile"], queryFn: () => profileFn() });
  const effInst = profile.data?.membership?.institution_id ?? institutionId ?? undefined;
  const roster = useQuery({
    queryKey: ["hier-list", effInst],
    queryFn: () => listFn({ data: { institution_id: effInst } }),
    enabled: !!effInst,
  });

  const kindQ = useQuery({
    queryKey: ["inst-kind", effInst],
    enabled: !!effInst,
    queryFn: async () => {
      const { data } = await (supabase as any).from("institutions").select("kind").eq("id", effInst).maybeSingle();
      return (data?.kind as string) ?? null;
    },
  });
  const kind = profile.data?.institution?.kind ?? kindQ.data ?? null;
  const communesQ = useQuery({
    queryKey: ["geo-communes-tree"],
    staleTime: 3600_000,
    queryFn: async () => {
      const { data } = await (supabase as any).from("geo_communes").select("name, geo_departments(name)").order("name");
      const map: Record<string, string[]> = {};
      for (const c of data ?? []) {
        const k = norm(c.geo_departments?.name ?? "");
        (map[k] ||= []).push(c.name);
      }
      return map;
    },
  });
  const arrOf = (d: string) => communesQ.data?.[norm(d)] ?? [];
  const totalArr = communesQ.data ? Object.values(communesQ.data).reduce((s, a) => s + a.length, 0) : 360;
  const T = (l: HierarchyLevel) => titlesFor(kind, l);

  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState<null | {
    hierarchy_level: HierarchyLevel; title: string; region: string; department: string;
    full_name: string; email: string; arrondissement: string;
  }>(null);
  const [issued, setIssued] = useState<{ email: string; password: string | null } | null>(null);

  const members: Member[] = roster.data ?? [];
  const canCreate: HierarchyLevel[] = (profile.data?.can_create ?? []) as HierarchyLevel[];
  const myM = profile.data?.membership;

  const byLevel = useMemo(() => {
    const national = members.filter((m) => m.hierarchy_level === "national");
    const reg = (r: string) => members.filter((m) => m.hierarchy_level === "regional" && m.region === r);
    const dep = (r: string, d: string) => members.filter((m) => m.region === r && m.department === d &&
      (m.hierarchy_level === "departmental" || (m.hierarchy_level === "local" && !m.arrondissement)));
    const arr = (r: string, d: string, a: string) => members.filter((m) => m.hierarchy_level === "local" &&
      m.region === r && m.department === d && m.arrondissement === a);
    return { national, reg, dep, arr };
  }, [members]);

  const visibleRegions = CAMEROON_REGIONS.filter((r) =>
    !myM || profile.data?.is_admin || myM.hierarchy_level === "national" || myM.region === r);

  const save = useMutation({
    mutationFn: () => createFn({
      data: {
        email: form!.email.trim(), full_name: form!.full_name.trim(),
        hierarchy_level: form!.hierarchy_level, title: form!.title,
        region: form!.region || null, department: form!.department || null,
        arrondissement: form!.arrondissement || null,
        institution_id: effInst,
      },
    }),
    onSuccess: (r: any) => {
      setIssued({ email: r.email, password: r.password });
      setForm(null);
      qc.invalidateQueries({ queryKey: ["hier-list"] });
      toast.success("Nomination enregistrée");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: (v: { member_id: string; is_active: boolean }) => activeFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hier-list"] }),
    onError: (e: any) => toast.error(e.message),
  });

  const nominate = (level: HierarchyLevel, region = "", department = "", arrondissement = "") =>
    setForm({ hierarchy_level: level, title: T(level)[0], region, department, arrondissement, full_name: "", email: "" });

  if (!effInst) {
    return <Card className="p-6 text-center text-sm text-muted-foreground">
      Sélectionnez ou créez d’abord une institution, puis rattachez-y un compte national.
    </Card>;
  }

  const MemberRow = ({ m }: { m: Member }) => (
    <div className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{m.profile?.full_name || m.profile?.email}</p>
        <p className="truncate text-xs text-muted-foreground">{m.title || levelLabel(m.hierarchy_level)}{m.arrondissement ? ` · ${m.arrondissement}` : ""} · {m.profile?.email}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Badge variant={m.is_active ? "default" : "outline"}>{m.is_active ? "Actif" : "Suspendu"}</Badge>
        {m.can_manage && m.id !== myM?.id && (
          <Button size="icon" variant="ghost" aria-label="Suspendre ou réactiver"
            disabled={toggle.isPending && toggle.variables?.member_id === m.id}
            onClick={() => toggle.mutate({ member_id: m.id, is_active: !m.is_active })}>
            <Power className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <h3 className="mb-3 font-display text-base font-bold sm:text-lg">Organisation administrative</h3>
        <div className="grid grid-cols-3 gap-2">
          {[["Régions", CAMEROON_REGIONS.length], ["Départements", TOTAL_DEPTS], ["Arrondissements", totalArr]].map(([l, v]) => (
            <div key={l as string} className="rounded-lg border bg-muted/30 p-3 text-center">
              <p className="font-display text-2xl font-black text-primary">{v}</p>
              <p className="text-xs text-muted-foreground">{l}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Votre échelon : <b>{profile.data?.is_admin && !myM ? "Administrateur" : levelLabel(myM?.hierarchy_level ?? "")}</b>
          {myM?.region ? ` · ${myM.region}` : ""}{myM?.department ? ` · ${myM.department}` : ""}
        </p>
      </Card>

      {issued && (
        <Card className="border-primary/30 bg-primary/5 p-4">
          <div className="mb-2 flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 text-primary" />Identifiants du nouveau compte</div>
          <p className="text-sm">Identifiant : <code>{issued.email}</code></p>
          <p className="text-sm">Mot de passe : <code>{issued.password ?? "compte existant — mot de passe inchangé"}</code></p>
          <p className="text-sm">Connexion : <code>/institution-login</code></p>
          <Button size="sm" variant="outline" className="mt-2" onClick={async () => {
            await navigator.clipboard.writeText(`Identifiant: ${issued.email}\nMot de passe: ${issued.password ?? "-"}\nConnexion: https://agroconnectcm.com/institution-login`);
            toast.success("Copié");
          }}><Copy className="mr-1 h-4 w-4" />Copier</Button>
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold"><Landmark className="h-5 w-5 text-primary" />Cabinet du Ministre / Administration centrale</h3>
          {canCreate.includes("national") && <Button size="sm" onClick={() => nominate("national")}><UserPlus className="mr-1 h-4 w-4" />Nommer</Button>}
        </div>
        <div className="space-y-1.5">
          {byLevel.national.map((m) => <MemberRow key={m.id} m={m} />)}
          {byLevel.national.length === 0 && <p className="text-xs text-muted-foreground">Aucun compte national.</p>}
        </div>
      </Card>

      <div className="space-y-2">
        {visibleRegions.map((r) => {
          const depts = CAMEROON_DEPARTMENTS[r] ?? [];
          const regMembers = byLevel.reg(r);
          const isOpen = !!open[r];
          return (
            <Card key={r} className="p-3">
              <div className="flex items-center justify-between gap-2">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setOpen((o) => ({ ...o, [r]: !o[r] }))}>
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <MapPin className="h-4 w-4 text-primary" />
                  <span className="truncate font-semibold">Délégation Régionale — {r}</span>
                  <Badge variant="outline" className="shrink-0">{depts.length} dép. · {regMembers.length} cpt</Badge>
                </button>
                {canCreate.includes("regional") && (
                  <Button size="sm" variant="outline" onClick={() => nominate("regional", r)}><UserPlus className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Nommer</span></Button>
                )}
              </div>
              {isOpen && (
                <div className="mt-3 space-y-2 border-l-2 border-primary/20 pl-3">
                  {regMembers.map((m) => <MemberRow key={m.id} m={m} />)}
                  {depts.filter((d) => profile.data?.is_admin || !myM || !["departmental", "local"].includes(myM.hierarchy_level) || norm(myM.department ?? "") === norm(d)).map((d) => {
                    const dm = byLevel.dep(r, d);
                    const dk = `${r}::${d}`;
                    const dOpen = !!open[dk];
                    const arrs = arrOf(d);
                    return (
                      <div key={d} className="rounded-lg border bg-muted/20 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium"
                            onClick={() => setOpen((o) => ({ ...o, [dk]: !o[dk] }))}>
                            {dOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                            <Building className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate">Dél. Départementale — {d}</span>
                            <Badge variant="outline" className="shrink-0">{arrs.length} arr.</Badge>
                          </button>
                          <div className="flex shrink-0 gap-1">
                            {canCreate.includes("departmental") && <Button size="sm" variant="ghost" onClick={() => nominate("departmental", r, d)}>Délégué</Button>}
                          </div>
                        </div>
                        {dm.length > 0 && <div className="mt-2 space-y-1.5">{dm.map((m) => <MemberRow key={m.id} m={m} />)}</div>}
                        {dOpen && (
                          <div className="mt-2 grid gap-1.5 border-l-2 border-muted pl-3 sm:grid-cols-2">
                            {arrs.map((a) => {
                              const am = byLevel.arr(r, d, a);
                              return (
                                <div key={a} className="rounded-md border bg-background p-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                                      <MapPin className="h-3 w-3 shrink-0 text-muted-foreground" /><span className="truncate">{a}</span>
                                      {am.length > 0 && <Badge variant="secondary" className="h-4 px-1 text-[10px]">{am.length}</Badge>}
                                    </span>
                                    {canCreate.includes("local") && (
                                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => nominate("local", r, d, a)}>Poste</Button>
                                    )}
                                  </div>
                                  {am.length > 0 && <div className="mt-1.5 space-y-1">{am.map((m) => <MemberRow key={m.id} m={m} />)}</div>}
                                </div>
                              );
                            })}
                            {arrs.length === 0 && <p className="text-xs text-muted-foreground">Arrondissements en cours de chargement…</p>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Nomination officielle</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-3">
              <div>
                <Label>Échelon</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.hierarchy_level}
                  onChange={(e) => { const l = e.target.value as HierarchyLevel; setForm({ ...form, hierarchy_level: l, title: T(l)[0] }); }}>
                  {HIERARCHY_LEVELS.filter((l) => canCreate.includes(l.id)).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </div>
              <div>
                <Label>Fonction</Label>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}>
                  {T(form.hierarchy_level).map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              {form.hierarchy_level !== "national" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Région</Label>
                    <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.region}
                      onChange={(e) => setForm({ ...form, region: e.target.value, department: "", arrondissement: "" })}>
                      <option value="">—</option>
                      {visibleRegions.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </div>
                  {form.hierarchy_level !== "regional" && (
                    <div>
                      <Label>Département</Label>
                      <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.department}
                        onChange={(e) => setForm({ ...form, department: e.target.value, arrondissement: "" })}>
                        <option value="">—</option>
                        {(CAMEROON_DEPARTMENTS[form.region] ?? []).map((d) => <option key={d}>{d}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              )}
              {form.hierarchy_level === "local" && form.department && (
                <div>
                  <Label>Arrondissement</Label>
                  <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.arrondissement}
                    onChange={(e) => setForm({ ...form, arrondissement: e.target.value })}>
                    <option value="">— Tout le département —</option>
                    {arrOf(form.department).map((a) => <option key={a}>{a}</option>)}
                  </select>
                </div>
              )}
              <div><Label>Nom complet</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div><Label>E-mail officiel</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Annuler</Button>
            <Button disabled={!form?.email || !form?.full_name || save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? "Création…" : "Nommer et créer le compte"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
