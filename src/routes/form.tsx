import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { verifyKycDocument } from "@/lib/kyc-ai.functions";
import { validateMemberRoster, type ValidatedMember } from "@/lib/coop-members-ai.functions";
import { parseSheetFile, exportCsv, exportXlsx, downloadTemplate } from "@/lib/spreadsheet";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Building2, FileText, Upload, Check, Clock, ShieldCheck, AlertTriangle, Loader2, Users, Download } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";



export const Route = createFileRoute("/form")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Enregistrer une coopérative — AgroConnect" },
      {
        name: "description",
        content:
          "Formulaire KYC pour enregistrer votre coopérative ou GIC sur AgroConnect. Après validation par l'administration, ajoutez vos produits au marché.",
      },
      { property: "og:title", content: "Enregistrer une coopérative — AgroConnect" },
      {
        property: "og:description",
        content: "Formulaire KYC pour enregistrer votre coopérative ou GIC sur AgroConnect.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FormPage,
});

const ENTITY_TYPES = [
  { value: "cooperative", label: "Coopérative" },
  { value: "gic", label: "GIC (Groupe d'Initiative Commune)" },
  { value: "association", label: "Association agricole" },
  { value: "union", label: "Union / fédération" },
];

const FILIERES = [
  "Cacao",
  "Café",
  "Maïs",
  "Riz",
  "Manioc",
  "Igname",
  "Haricot",
  "Arachide",
  "Palmier à huile",
  "Élevage",
  "Aviculture",
  "Pisciculture",
  "Maraîchage",
  "Fruits",
  "Apiculture",
];

function FormPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [uploadingId, setUploadingId] = useState(false);
  const [uploadingReg, setUploadingReg] = useState(false);
  const [kycChecking, setKycChecking] = useState(false);
  const [kycResult, setKycResult] = useState<null | {
    readable: boolean;
    name_match: boolean;
    id_match: boolean;
    full_name: string;
    id_number: string;
    doc_type: string;
    confidence: number;
    notes: string;
  }>(null);
  const verifyFn = useServerFn(verifyKycDocument);
  const rosterFn = useServerFn(validateMemberRoster);
  const [roster, setRoster] = useState<ValidatedMember[]>([]);
  const [rosterSummary, setRosterSummary] = useState("");
  const [rosterLoading, setRosterLoading] = useState(false);

  const ROSTER_HEADERS = ["full_name", "phone", "role", "id_number", "region", "filiere"];

  const onRosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRosterLoading(true);
    setRosterSummary("");
    try {
      const rows = await parseSheetFile(file);
      if (rows.length === 0) throw new Error("Fichier vide ou illisible");
      const mapped = rows.slice(0, 500).map((r) => ({
        full_name: r["full_name"] ?? r["nom"] ?? r["nom complet"] ?? r["noms"] ?? "",
        phone: r["phone"] ?? r["telephone"] ?? r["téléphone"] ?? r["tel"] ?? "",
        role: r["role"] ?? r["rôle"] ?? r["fonction"] ?? "",
        id_number: r["id_number"] ?? r["cni"] ?? r["numero cni"] ?? "",
        region: r["region"] ?? r["région"] ?? "",
        filiere: r["filiere"] ?? r["filière"] ?? "",
      }));
      const res = await rosterFn({ data: { rows: mapped } });
      setRoster(res.members);
      setRosterSummary(res.summary);
      toast.success(`${res.valid_count}/${res.total} membres validés par l'IA`);
    } catch (err: any) {
      toast.error(err?.message ?? "Import impossible");
    } finally {
      setRosterLoading(false);
      e.target.value = "";
    }
  };



  const [f, setF] = useState({
    legal_name: "",
    entity_type: "cooperative",
    description: "",
    region: "",
    department: "",
    commune: "",
    country: "Cameroun",
    filieres: [] as string[],
    member_count: "",
    representative_name: "",
    representative_role: "Président",
    representative_phone: "",
    representative_email: "",
    id_number: "",
    id_doc_url: "",
    registration_number: "",
    registration_doc_url: "",
    bank_info: "",
  });

  const { data: myApps = [] } = useQuery({
    queryKey: ["my-coop-apps", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("cooperative_applications")
        .select("*")
        .eq("applicant_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const toggleFiliere = (fi: string) =>
    setF((s) => ({
      ...s,
      filieres: s.filieres.includes(fi) ? s.filieres.filter((x) => x !== fi) : [...s.filieres, fi],
    }));

  const uploadDoc = async (file: File, kind: "id" | "reg") => {
    if (!user) return null;
    const setLoad = kind === "id" ? setUploadingId : setUploadingReg;
    setLoad(true);
    try {
      const ext = file.name.split(".").pop() || "pdf";
      const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("kyc-documents").upload(path, file, { upsert: true });
      if (error) throw error;
      return path;
    } catch (e: any) {
      toast.error(`Upload échoué : ${e.message}`);
      return null;
    } finally {
      setLoad(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>, kind: "id" | "reg") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const path = await uploadDoc(file, kind);
    if (path) {
      setF((s) => ({ ...s, [kind === "id" ? "id_doc_url" : "registration_doc_url"]: path }));
      toast.success("Document téléversé");
      // Lancer la vérification IA uniquement sur la pièce d'identité.
      if (kind === "id" && f.representative_name.trim()) {
        setKycChecking(true);
        setKycResult(null);
        try {
          const res = await verifyFn({
            data: {
              storage_path: path,
              expected_name: f.representative_name.trim(),
              expected_id_number: f.id_number || null,
            },
          });
          setKycResult(res);
          if (!res.readable) toast.warning("Document peu lisible — reprenez la photo si possible");
          else if (!res.name_match) toast.warning("Le nom sur la pièce ne correspond pas au représentant");
          else toast.success("Pièce d'identité vérifiée par l'IA");
        } catch (err: any) {
          toast.error(err?.message ?? "Vérification IA impossible");
        } finally {
          setKycChecking(false);
        }
      }
    }

  };

  const submit = async () => {
    if (!user) {
      nav({ to: "/auth", search: { next: "/form" } as any });
      return;
    }
    if (!f.legal_name.trim()) return toast.error("Nom légal requis");
    if (!f.representative_name.trim() || !f.representative_phone.trim() || !f.representative_email.trim())
      return toast.error("Informations du représentant obligatoires");
    if (f.filieres.length === 0) return toast.error("Sélectionnez au moins une filière");

    setSubmitting(true);
    const { error } = await supabase.from("cooperative_applications").insert({
      applicant_id: user.id,
      legal_name: f.legal_name.trim(),
      entity_type: f.entity_type,
      description: f.description || null,
      region: f.region || null,
      department: f.department || null,
      commune: f.commune || null,
      country: f.country,
      filieres: f.filieres,
      member_count: f.member_count ? Number(f.member_count) : null,
      representative_name: f.representative_name.trim(),
      representative_role: f.representative_role,
      representative_phone: f.representative_phone.trim(),
      representative_email: f.representative_email.trim(),
      id_number: f.id_number || null,
      id_doc_url: f.id_doc_url || null,
      registration_number: f.registration_number || null,
      registration_doc_url: f.registration_doc_url || null,
      bank_info: f.bank_info || null,
      members_roster: roster,

    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    const kycOk = kycResult?.readable && kycResult?.name_match;
    if (kycOk) {
      toast.success("Dossier soumis et pièce validée par l'IA. Redirection vers votre espace coopérative…");
    } else {
      toast.success("Demande envoyée. L'administration vous notifiera après validation KYC.");
    }
    qc.invalidateQueries({ queryKey: ["my-coop-apps"] });
    setF({ ...f, legal_name: "", description: "", filieres: [] });
    setTimeout(() => { nav({ to: "/coop-login" }); }, kycOk ? 800 : 1500);
  };

  if (!user) {
    if (typeof window !== "undefined") {
      nav({ to: "/auth", search: { next: "/form" } as any, replace: true });
    }
    return (
      <div className="container-app py-16">
        <Card className="mx-auto max-w-md p-8 text-center">
          <Building2 className="mx-auto mb-4 h-10 w-10 text-primary" />
          <h1 className="font-display text-2xl font-bold">Enregistrer une coopérative</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Redirection vers la connexion… Vous reviendrez ici automatiquement pour compléter votre dossier KYC.
          </p>
          <Button asChild className="mt-4">
            <Link to="/auth" search={{ next: "/form" } as any}>Se connecter maintenant</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="container-app py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold">Enregistrer une coopérative</h1>
          <p className="mt-1 text-muted-foreground">
            Complétez le dossier KYC ci-dessous. Après validation par l'administration, votre coopérative sera activée
            et vous pourrez ajouter vos produits au marché depuis votre tableau de bord.
          </p>
          <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
            <p className="font-semibold text-primary">Étapes</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted-foreground">
              <li>Remplissez ce formulaire KYC (identité, filières, documents).</li>
              <li>L'admin examine votre dossier et vous notifie de la décision.</li>
              <li>Une fois approuvée, votre coopérative est active et l'onglet <strong>« Ajouter un produit »</strong> apparaît dans votre tableau de bord.</li>
            </ol>
          </div>
        </div>


        {myApps.length > 0 && (
          <Card className="p-4">
            <h2 className="mb-2 font-semibold">Mes demandes</h2>
            <ul className="space-y-2 text-sm">
              {myApps.map((a: any) => (
                <li key={a.id} className="flex items-center justify-between rounded-lg border p-2">
                  <div>
                    <p className="font-medium">{a.legal_name}</p>
                    <p className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</p>
                    {a.admin_note && <p className="mt-1 text-xs italic text-muted-foreground">Note : {a.admin_note}</p>}
                  </div>
                  {a.status === "pending" && (
                    <Badge variant="secondary">
                      <Clock className="mr-1 h-3 w-3" />
                      En attente
                    </Badge>
                  )}
                  {a.status === "approved" && (
                    <Badge className="bg-primary text-primary-foreground">
                      <Check className="mr-1 h-3 w-3" />
                      Approuvée
                      {a.cooperative_id && (
                        <Link to="/cooperatives/$id" params={{ id: a.cooperative_id }} className="ml-2 underline">
                          Ouvrir
                        </Link>
                      )}
                    </Badge>
                  )}
                  {a.status === "rejected" && <Badge variant="destructive">Refusée</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="space-y-6 p-6">
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <Building2 className="h-4 w-4" />
              Informations générales
            </h2>
            <div>
              <Label>Nom légal *</Label>
              <Input value={f.legal_name} onChange={(e) => setF({ ...f, legal_name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Type d'entité *</Label>
                <select
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={f.entity_type}
                  onChange={(e) => setF({ ...f, entity_type: e.target.value })}
                >
                  {ENTITY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Nombre de membres</Label>
                <Input
                  type="number"
                  value={f.member_count}
                  onChange={(e) => setF({ ...f, member_count: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Description / activités</Label>
              <Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} />
            </div>
            <div>
              <Label>Filières *</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {FILIERES.map((fi) => (
                  <button
                    key={fi}
                    type="button"
                    onClick={() => toggleFiliere(fi)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${f.filieres.includes(fi) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted"}`}
                  >
                    {fi}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Localisation</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Région</Label>
                <Input value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} />
              </div>
              <div>
                <Label>Pays</Label>
                <Input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} />
              </div>
              <div>
                <Label>Département</Label>
                <Input value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} />
              </div>
              <div>
                <Label>Commune</Label>
                <Input value={f.commune} onChange={(e) => setF({ ...f, commune: e.target.value })} />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Représentant légal</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Nom complet *</Label>
                <Input
                  value={f.representative_name}
                  onChange={(e) => setF({ ...f, representative_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Fonction</Label>
                <Input
                  value={f.representative_role}
                  onChange={(e) => setF({ ...f, representative_role: e.target.value })}
                />
              </div>
              <div>
                <Label>Téléphone *</Label>
                <Input
                  value={f.representative_phone}
                  onChange={(e) => setF({ ...f, representative_phone: e.target.value })}
                />
              </div>
              <div>
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={f.representative_email}
                  onChange={(e) => setF({ ...f, representative_email: e.target.value })}
                />
              </div>
              <div>
                <Label>N° pièce d'identité</Label>
                <Input value={f.id_number} onChange={(e) => setF({ ...f, id_number: e.target.value })} />
              </div>
              <div>
                <Label>Copie pièce d'identité recto verso scanne de la CNI/PASSEPORT</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => onFile(e, "id")}
                    disabled={uploadingId}
                  />
                  {f.id_doc_url && !kycChecking && <Check className="h-4 w-4 text-primary" />}
                  {kycChecking && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
                </div>
                {kycResult && (
                  <div className={`mt-2 rounded-lg border p-3 text-xs ${
                    kycResult.readable && kycResult.name_match
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  }`}>
                    <div className="mb-1 flex items-center gap-2 font-semibold">
                      {kycResult.readable && kycResult.name_match ? (
                        <><ShieldCheck className="h-4 w-4" /> Pièce vérifiée par l'IA</>
                      ) : (
                        <><AlertTriangle className="h-4 w-4" /> Vérification à revoir</>
                      )}
                      <Badge variant="outline" className="ml-auto">{Math.round(kycResult.confidence * 100)}%</Badge>
                    </div>
                    <p>Nom détecté : <strong>{kycResult.full_name || "—"}</strong></p>
                    <p>N° détecté : <strong>{kycResult.id_number || "—"}</strong> · {kycResult.doc_type}</p>
                    <p>Correspondance nom : {kycResult.name_match ? "✓" : "✗"} · N° : {kycResult.id_match ? "✓" : "✗"}</p>
                    {kycResult.notes && <p className="mt-1 italic">« {kycResult.notes} »</p>}
                  </div>
                )}
              </div>

            </div>
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <FileText className="h-4 w-4" />
              Documents officiels
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>N° d'enregistrement / agrément SCANNE DES DOCUMENTS LEGALES</Label>
                <Input
                  value={f.registration_number}
                  onChange={(e) => setF({ ...f, registration_number: e.target.value })}
                />
              </div>
              <div>
                <Label>Document d'enregistrement</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => onFile(e, "reg")}
                    disabled={uploadingReg}
                  />
                  {f.registration_doc_url && <Check className="h-4 w-4 text-primary" />}
                </div>
              </div>
            </div>
            <div>
              <Label>Informations bancaires / MoMo (facultatif)</Label>
              <Textarea value={f.bank_info} onChange={(e) => setF({ ...f, bank_info: e.target.value })} rows={2} />
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <Users className="h-4 w-4" />
              Liste des membres (CSV / Excel)
            </h2>
            <p className="text-sm text-muted-foreground">
              Importez la liste de vos membres. L'IA normalise les noms, téléphones et rôles, puis signale les lignes
              incomplètes avant transmission à l'administration.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="max-w-xs"
                onChange={onRosterFile}
                disabled={rosterLoading}
              />
              {rosterLoading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadTemplate(ROSTER_HEADERS, "modele-membres-coop.xlsx")}
              >
                <Download className="mr-1 h-3 w-3" />
                Modèle Excel
              </Button>
              {roster.length > 0 && (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={() => exportCsv(roster, "membres-coop.csv")}>
                    CSV
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => exportXlsx(roster, "membres-coop.xlsx", "Membres")}>
                    Excel
                  </Button>
                </>
              )}
            </div>
            {rosterSummary && <p className="text-xs italic text-muted-foreground">« {rosterSummary} »</p>}
            {roster.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[560px] text-xs">
                  <thead className="bg-muted/50">
                    <tr className="text-left">
                      <th className="p-2">Nom</th>
                      <th className="p-2">Téléphone</th>
                      <th className="p-2">Rôle</th>
                      <th className="p-2">CNI</th>
                      <th className="p-2">Statut IA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((m, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2 font-medium">{m.full_name || "—"}</td>
                        <td className="p-2">{m.phone || "—"}</td>
                        <td className="p-2">{m.role || "member"}</td>
                        <td className="p-2">{m.id_number || "—"}</td>
                        <td className="p-2">
                          {m.valid ? (
                            <Badge className="bg-primary text-primary-foreground">Valide</Badge>
                          ) : (
                            <Badge variant="destructive" title={m.issues}>À corriger</Badge>
                          )}
                          {m.issues && <span className="ml-2 text-muted-foreground">{m.issues}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>



          <Button className="w-full" size="lg" onClick={submit} disabled={submitting}>
            <Upload className="mr-2 h-4 w-4" />
            {submitting ? "Envoi…" : "Soumettre la demande KYC"}
          </Button>
        </Card>
      </div>
    </div>
  );
}
