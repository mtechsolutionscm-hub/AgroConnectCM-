import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Upload, X, Loader2, Star, AlertCircle, CheckCircle2 } from "lucide-react";

const BUCKET = "listing-images";
const MIN_IMAGES = 5;
const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
// Tous les formats d'image courants sont acceptés (le navigateur peut laisser le type vide
// sur certains appareils : on retombe alors sur l'extension du fichier).
const ALLOWED_MIME = new Set([
  "image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp", "image/gif",
  "image/avif", "image/bmp", "image/tiff", "image/svg+xml", "image/heic", "image/heif",
]);
const ALLOWED_EXT = new Set([
  "jpg", "jpeg", "jfif", "png", "webp", "gif", "avif", "bmp", "tif", "tiff", "svg", "heic", "heif",
]);

export const IMAGE_CONSTRAINTS = { MIN_IMAGES, MAX_IMAGES, MAX_BYTES, ALLOWED_MIME };

export function validateImageFile(f: { size: number; type: string; name?: string }): string | null {
  const ext = (f.name?.split(".").pop() ?? "").toLowerCase();
  const okType = f.type ? f.type.startsWith("image/") && ALLOWED_MIME.has(f.type) : false;
  const okExt = ALLOWED_EXT.has(ext);
  if (!okType && !okExt) return "Format non supporté (images uniquement)";
  if (f.size > MAX_BYTES) return `Fichier trop volumineux (max ${Math.round(MAX_BYTES / 1024 / 1024)} Mo)`;
  return null;
}


const formatMB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} Mo`;

type Rejection = { name: string; reason: string };
type ProgressState = { name: string; index: number; total: number };

type Props = {
  value: string[];
  onChange: (urls: string[]) => void;
  /** Optional stable listing id used in the storage path. Falls back to "draft-<ts>". */
  listingId?: string;
};

export function ListingImageUploader({ value, onChange, listingId }: Props) {
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [lastSuccess, setLastSuccess] = useState<number>(0);
  const draftKey = listingId ?? `draft-${Date.now()}`;

  const remaining = MAX_IMAGES - value.length;
  const needed = Math.max(0, MIN_IMAGES - value.length);

  const uploadFiles = async (files: FileList | File[]) => {
    if (!user) return toast.error("Connectez-vous d'abord");
    const arr = Array.from(files);
    if (arr.length === 0) return;

    setRejections([]);
    setLastSuccess(0);

    // Enforce max count up front so users see why extras were dropped.
    let accepted = arr;
    const overflowCount = Math.max(0, value.length + arr.length - MAX_IMAGES);
    if (overflowCount > 0) {
      const keep = Math.max(0, MAX_IMAGES - value.length);
      const dropped = arr.slice(keep);
      accepted = arr.slice(0, keep);
      const overflow: Rejection[] = dropped.map((f) => ({
        name: f.name,
        reason: `Limite de ${MAX_IMAGES} photos atteinte`,
      }));
      setRejections((r) => [...r, ...overflow]);
      toast.error(`${overflowCount} photo${overflowCount > 1 ? "s" : ""} ignorée${overflowCount > 1 ? "s" : ""} — max ${MAX_IMAGES}`);
      if (accepted.length === 0) {
        if (inputRef.current) inputRef.current.value = "";
        return;
      }
    }

    setBusy(true);
    const added: string[] = [];
    const localRejections: Rejection[] = [];
    for (let i = 0; i < accepted.length; i++) {
      const f = accepted[i];
      setProgress({ name: f.name, index: i + 1, total: accepted.length });
      const err = validateImageFile(f);
      if (err) {
        localRejections.push({ name: f.name, reason: `${err} (${formatMB(f.size)})` });
        continue;
      }
      const ext = f.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/${draftKey}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, {
        contentType: f.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (error) {
        localRejections.push({ name: f.name, reason: `Échec de l'envoi — ${error.message}` });
        continue;
      }
      // Bucket is private (workspace blocks public buckets), use a long-lived signed URL
      const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (signed?.signedUrl) added.push(signed.signedUrl);
      else localRejections.push({ name: f.name, reason: "URL signée introuvable" });
    }
    if (added.length) {
      onChange([...value, ...added]);
      setLastSuccess(added.length);
      toast.success(`${added.length} photo${added.length > 1 ? "s" : ""} ajoutée${added.length > 1 ? "s" : ""}`);
    }
    if (localRejections.length) {
      setRejections((r) => [...r, ...localRejections]);
      toast.error(`${localRejections.length} fichier${localRejections.length > 1 ? "s" : ""} rejeté${localRejections.length > 1 ? "s" : ""}`);
    }
    setBusy(false);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeAt = async (idx: number) => {
    const url = value[idx];
    try {
      const marker = `/${BUCKET}/`;
      const i = url.indexOf(marker);
      if (i !== -1) {
        let path = url.slice(i + marker.length);
        const q = path.indexOf("?");
        if (q !== -1) path = path.slice(0, q);
        await supabase.storage.from(BUCKET).remove([path]);
      }
    } catch { /* noop */ }
    onChange(value.filter((_, k) => k !== idx));
  };

  const makePrimary = (idx: number) => {
    if (idx === 0) return;
    const next = [...value];
    const [pick] = next.splice(idx, 1);
    next.unshift(pick);
    onChange(next);
  };

  const pct = progress ? Math.round(((progress.index - 1) / progress.total) * 100) : 0;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragOver(false);
          if (e.dataTransfer.files) uploadFiles(e.dataTransfer.files);
        }}
        className={`rounded-lg border-2 border-dashed p-6 text-center transition ${
          dragOver ? "border-primary bg-primary/5" : remaining <= 0 ? "border-amber-400 bg-amber-50/40" : "border-border"
        }`}
      >
        {busy ? (
          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center justify-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>
                Envoi {progress?.index}/{progress?.total} — {progress?.name}
              </span>
            </div>
            <Progress value={pct} className="h-2" />
          </div>
        ) : (
          <>
            <Upload className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">
              {remaining <= 0 ? "Limite atteinte — retirez une photo pour en ajouter" : "Glissez vos photos ici, ou"}
            </p>
            <Button
              type="button" variant="outline" size="sm" className="mt-2"
              disabled={remaining <= 0}
              onClick={() => inputRef.current?.click()}
            >
              Sélectionner des fichiers
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Entre {MIN_IMAGES} et {MAX_IMAGES} photos · tous formats d'image (JPG, PNG, WebP, HEIC, GIF, AVIF…) · 5 Mo max chacune
            </p>
            <input
              ref={inputRef} type="file" accept="image/*"

              multiple className="hidden"
              onChange={(e) => e.target.files && uploadFiles(e.target.files)}
            />
          </>
        )}
      </div>

      {rejections.length > 0 && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs">
          <div className="mb-1 flex items-center gap-1 font-medium text-destructive">
            <AlertCircle className="h-3.5 w-3.5" />
            {rejections.length} fichier{rejections.length > 1 ? "s" : ""} non ajouté{rejections.length > 1 ? "s" : ""}
          </div>
          <ul className="space-y-0.5 text-destructive/90">
            {rejections.slice(0, 5).map((r, i) => (
              <li key={i}><span className="font-medium">{r.name}</span> — {r.reason}</li>
            ))}
            {rejections.length > 5 && <li>… et {rejections.length - 5} de plus</li>}
          </ul>
          <button
            type="button" onClick={() => setRejections([])}
            className="mt-2 text-[11px] font-medium text-destructive/80 underline hover:text-destructive"
          >Masquer</button>
        </div>
      )}

      {!busy && lastSuccess > 0 && rejections.length === 0 && (
        <div className="flex items-center gap-1.5 text-xs text-emerald-600">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {lastSuccess} photo{lastSuccess > 1 ? "s" : ""} envoyée{lastSuccess > 1 ? "s" : ""} avec succès
        </div>
      )}

      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {value.map((url, i) => (
            <Card key={url} className="group relative overflow-hidden">
              <div className="aspect-square">
                <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              </div>
              {i === 0 && (
                <div className="absolute left-1 top-1 flex items-center gap-1 rounded bg-primary/90 px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  <Star className="h-3 w-3 fill-current" /> Principale
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-black/50 p-1 opacity-0 transition group-hover:opacity-100">
                {i !== 0 && (
                  <button
                    type="button" onClick={() => makePrimary(i)}
                    className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                  >Principale</button>
                )}
                <button
                  type="button" onClick={() => removeAt(i)}
                  className="ml-auto rounded bg-red-500/90 p-1 text-white"
                  aria-label="Supprimer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-xs">
        <span className={
          value.length > MAX_IMAGES ? "text-destructive"
            : needed > 0 ? "text-amber-600"
            : "text-emerald-600"
        }>
          {value.length}/{MAX_IMAGES} photos
          {needed > 0 && ` — encore ${needed} pour publier`}
          {needed === 0 && value.length <= MAX_IMAGES && " — minimum atteint"}
        </span>
        <span className="text-muted-foreground">Cliquez « Principale » pour définir la photo mise en avant</span>
      </div>
    </div>
  );
}

