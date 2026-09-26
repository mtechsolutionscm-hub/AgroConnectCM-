import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Landmark, Plus, Trash2, Users, Check, Pencil, KeyRound, Copy, ExternalLink } from "lucide-react";
import {
  INSTITUTION_MODULES, INSTITUTION_KINDS, INSTITUTION_PRESETS,
  DEFAULT_INSTITUTION_MODULES, KIND_DEFAULT_MODULES, slugify,
  type InstitutionModuleId,
} from "@/lib/institution-modules";
import {
  listInstitutions, upsertInstitution, deleteInstitution, setInstitutionModules,
  listInstitutionMembers, addInstitutionMember, removeInstitutionMember, createInstitutionAccount,
} from "@/lib/institutions-admin.functions";

type Form = {
  id?: string;
  name: string; acronym: string; slug: string; kind: string;
  description: string; region: string; contact_email: string; contact_phone: string;
  modules: InstitutionModuleId[]; is_active: boolean;
};

const emptyForm = (): Form => ({
  name: "", acronym: "", slug: "", kind: "ministere",
  description: "", region: "", contact_email: "", contact_phone: "",
  modules: [...DEFAULT_INSTITUTION_MODULES], is_active: true,
});

export function InstitutionsAdminPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listInstitutions);
  const upsertFn = useServerFn(upsertInstitution);
  const delFn = useServerFn(deleteInstitution);
  const modulesFn = useServerFn(setInstitutionModules);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm());
  const [membersOf, setMembersOf] = useState<{ id: string; name: string } | null>(null);

  const institutions = useQuery({ queryKey: ["admin-institutions"], queryFn: () => listFn() });

  const save = useMutation({
    mutationFn: (f: Form) => upsertFn({
      data: {
        id: f.id,
        name: f.name.trim(),
        acronym: f.acronym.trim() || null,
        slug: f.slug.trim() || slugify(f.acronym || f.name),
        kind: f.kind,
        description: f.description.trim() || null,
        region: f.region.trim() || null,
        contact_email: f.contact_email.trim() || null,
        contact_phone: f.contact_phone.trim() || null,
        modules: f.modules,
        is_active: f.is_active,
      } as any,
    }),
    onSuccess: () => {
      toast.success("Institution enregistrée");
      setOpen(false); setForm(emptyForm());
      qc.invalidateQueries({ queryKey: ["admin-institutions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Institution supprimée");
      qc.invalidateQueries({ queryKey: ["admin-institutions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggleModule = useMutation({
    mutationFn: (v: { id: string; modules: InstitutionModuleId[] }) =>
      modulesFn({ data: v as any }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-institutions"] }),
    onError: (e: any) => toast.error(e.message),
  });

  const edit = (i: any) => {
    setForm({
      id: i.id, name: i.name, acronym: i.acronym ?? "", slug: i.slug, kind: i.kind,
      description: i.description ?? "", region: i.region ?? "",
      contact_email: i.contact_email ?? "", contact_phone: i.contact_phone ?? "",
      modules: (i.modules ?? []) as InstitutionModuleId[], is_active: i.is_active,
    });
    setOpen(true);
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-bold sm:text-lg">
            <Landmark className="h-5 w-5 text-primary" /> Institutions partenaires
          </h3>
          <Button size="sm" onClick={() => { setForm(emptyForm()); setOpen(true); }}>
            <Plus className="mr-1 h-4 w-4" />Nouvelle institution
          </Button>
        </div>

        <p className="mb-2 text-xs text-muted-foreground">Modèles rapides — cliquez pour pré-remplir :</p>
        <div className="flex flex-wrap gap-2">
          {INSTITUTION_PRESETS.map((p) => (
            <Button
              key={p.slug} variant="outline" size="sm"
              onClick={() => {
                setForm({ ...emptyForm(), name: p.name, acronym: p.acronym, slug: p.slug, kind: p.kind, modules: [...(KIND_DEFAULT_MODULES[p.kind] ?? DEFAULT_INSTITUTION_MODULES)] });
                setOpen(true);
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />{p.acronym}
            </Button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {(institutions.data ?? []).map((i: any) => (
          <Card key={i.id} className="p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="truncate font-semibold">
                  {i.acronym ? `${i.acronym} — ` : ""}{i.name}
                </h4>
                <p className="truncate text-xs text-muted-foreground">
                  /{i.slug} · {i.kind} · {i.region || i.country || "National"}
                </p>
              </div>
              <Badge variant={i.is_active ? "default" : "outline"} className="shrink-0">
                {i.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>

            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Menus du tableau de bord (cliquez pour activer/désactiver)
            </p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {INSTITUTION_MODULES.map((m) => {
                const active = (i.modules ?? []).includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    title={m.description}
                    disabled={toggleModule.isPending}
                    onClick={() => {
                      const next = active
                        ? (i.modules ?? []).filter((x: string) => x !== m.id)
                        : [...(i.modules ?? []), m.id];
                      toggleModule.mutate({ id: i.id, modules: next });
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {active ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <a href="/institution-login" target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-3.5 w-3.5" />Page d’accès</a>
              </Button>
              <Button size="sm" variant="outline" onClick={() => edit(i)}>
                <Pencil className="mr-1 h-3.5 w-3.5" />Modifier
              </Button>
              <Button size="sm" variant="outline" onClick={() => setMembersOf({ id: i.id, name: i.name })}>
                <Users className="mr-1 h-3.5 w-3.5" />Comptes ({i.member_count ?? 0})
              </Button>
              <Button
                size="sm" variant="destructive"
                onClick={() => { if (confirm(`Supprimer ${i.name} ?`)) remove.mutate(i.id); }}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" />Supprimer
              </Button>
            </div>
          </Card>
        ))}
        {(institutions.data ?? []).length === 0 && (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            Aucune institution. Utilisez un modèle rapide (MINADER, FAO, IRAD…).
          </Card>
        )}
      </div>

      {/* --- Création / édition --- */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Modifier l'institution" : "Nouvelle institution"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <Label>Nom complet</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({
                  ...f, name: e.target.value,
                  slug: f.slug || slugify(f.acronym || e.target.value),
                }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Sigle</Label>
                <Input value={form.acronym} onChange={(e) => setForm((f) => ({ ...f, acronym: e.target.value }))} />
              </div>
              <div>
                <Label>Identifiant</Label>
                <Input value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Type</Label>
                <select
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.kind}
                  onChange={(e) => setForm((f) => ({
                    ...f, kind: e.target.value,
                    modules: f.id ? f.modules : [...(KIND_DEFAULT_MODULES[e.target.value] ?? f.modules)],
                  }))}
                >
                  {INSTITUTION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
              </div>
              <div>
                <Label>Région / portée</Label>
                <Input value={form.region} onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))} placeholder="National" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>E-mail</Label>
                <Input type="email" value={form.contact_email} onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))} />
              </div>
              <div>
                <Label>Téléphone</Label>
                <Input value={form.contact_phone} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>

            <div>
              <Label className="mb-2 block">Menus du tableau de bord</Label>
              <div className="flex flex-wrap gap-1.5">
                {INSTITUTION_MODULES.map((m) => {
                  const active = form.modules.includes(m.id);
                  return (
                    <button
                      key={m.id} type="button" title={m.description}
                      onClick={() => setForm((f) => ({
                        ...f,
                        modules: active ? f.modules.filter((x) => x !== m.id) : [...f.modules, m.id],
                      }))}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                        active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {active ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}{m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <span className="text-sm">Institution active</span>
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(form)}>
              {save.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {membersOf && (
        <MembersDialog institution={membersOf} onClose={() => setMembersOf(null)} />
      )}
    </div>
  );
}

function MembersDialog({ institution, onClose }: { institution: { id: string; name: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listInstitutionMembers);
  const addFn = useServerFn(addInstitutionMember);
  const createAccountFn = useServerFn(createInstitutionAccount);
  const rmFn = useServerFn(removeInstitutionMember);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("agent");
  const [issued, setIssued] = useState<{ email: string; password: string; login_url: string } | null>(null);

  const members = useQuery({
    queryKey: ["inst-members", institution.id],
    queryFn: () => listFn({ data: { institution_id: institution.id } }),
  });

  const add = useMutation({
    mutationFn: () => addFn({ data: { institution_id: institution.id, email: email.trim(), role } }),
    onSuccess: () => {
      toast.success("Compte rattaché (rôle institution attribué)");
      setEmail("");
      qc.invalidateQueries({ queryKey: ["inst-members", institution.id] });
      qc.invalidateQueries({ queryKey: ["admin-institutions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const createAccount = useMutation({
    mutationFn: () => createAccountFn({
      data: { institution_id: institution.id, email: email.trim(), full_name: fullName.trim(), role: role as "agent" | "analyste" | "responsable" },
    }),
    onSuccess: (result) => {
      setIssued(result);
      setEmail("");
      setFullName("");
      qc.invalidateQueries({ queryKey: ["inst-members", institution.id] });
      qc.invalidateQueries({ queryKey: ["admin-institutions"] });
      toast.success("Compte institutionnel créé");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const rm = useMutation({
    mutationFn: (id: string) => rmFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inst-members", institution.id] });
      qc.invalidateQueries({ queryKey: ["admin-institutions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Comptes — {institution.name}</DialogTitle></DialogHeader>

        {issued && (
          <Card className="border-primary/30 bg-primary/5 p-4">
            <div className="mb-2 flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 text-primary" />Identifiants temporaires</div>
            <p className="text-xs text-muted-foreground">Copiez-les maintenant. Le mot de passe ne sera plus affiché après fermeture.</p>
            <div className="mt-3 space-y-2 text-sm">
              <CredentialRow label="Lien" value={issued.login_url} />
              <CredentialRow label="Identifiant" value={issued.email} />
              <CredentialRow label="Mot de passe" value={issued.password} />
            </div>
          </Card>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Nom complet" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input type="email" placeholder="email@institution.cm" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={role} onChange={(e) => setRole(e.target.value)}
          >
            <option value="agent">Agent</option>
            <option value="analyste">Analyste</option>
            <option value="responsable">Responsable</option>
          </select>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!email.trim() || !fullName.trim() || createAccount.isPending} onClick={() => createAccount.mutate()}>
              <KeyRound className="mr-1 h-4 w-4" />Créer avec mot de passe
            </Button>
            <Button variant="outline" disabled={!email.trim() || add.isPending} onClick={() => add.mutate()}>Inviter un compte existant</Button>
          </div>
        </div>

        <div className="space-y-2">
          {(members.data ?? []).map((m: any) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{m.profile?.full_name || m.profile?.email || m.user_id}</p>
                <p className="truncate text-xs text-muted-foreground">{m.profile?.email} · {m.role}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => rm.mutate(m.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {(members.data ?? []).length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">Aucun compte rattaché.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CredentialRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md border bg-background p-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <code className="min-w-0 truncate text-xs">{value}</code>
      <Button type="button" size="icon" variant="ghost" aria-label={`Copier ${label}`} onClick={async () => {
        await navigator.clipboard.writeText(value);
        toast.success(`${label} copié`);
      }}><Copy className="h-4 w-4" /></Button>
    </div>
  );
}
