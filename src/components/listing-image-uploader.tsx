import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Upload, X, Loader2, Star } from "lucide-react";

const BUCKET = "listing-images";
const MIN_IMAGES = 5;
const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export const IMAGE_CONSTRAINTS = { MIN_IMAGES, MAX_IMAGES, MAX_BYTES, ALLOWED_MIME };

export function validateImageFile(f: { size: number; type: string }): string | null {
  if (!ALLOWED_MIME.has(f.type)) return "Format non supporté (JPG, PNG ou WebP uniquement)";
  if (f.size > MAX_BYTES) return `Fichier trop volumineux (max ${Math.round(MAX_BYTES / 1024 / 1024)} Mo)`;
  return null;
}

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
  const draftKey = listingId ?? `draft-${Date.now()}`;

  const remaining = MAX_IMAGES - value.length;
  const needed = Math.max(0, MIN_IMAGES - value.length);

  const uploadFiles = async (files: FileList | File[]) => {
    if (!user) return toast.error("Connectez-vous d'abord");
    const arr = Array.from(files);
    if (arr.length === 0) return;
    if (value.length + arr.length > MAX_IMAGES) {
      toast.error(`Maximum ${MAX_IMAGES} photos par annonce`);
      return;
    }

    setBusy(true);
    const added: string[] = [];
    for (const f of arr) {
      const err = validateImageFile(f);
      if (err) { toast.error(`${f.name}: ${err}`); continue; }
      const ext = f.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/${draftKey}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, {
        contentType: f.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (error) { toast.error(`${f.name}: ${error.message}`); continue; }
      // Bucket is private (workspace blocks public buckets), use a long-lived signed URL
      const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (signed?.signedUrl) added.push(signed.signedUrl);
    }
    if (added.length) {
      onChange([...value, ...added]);
      toast.success(`${added.length} photo${added.length > 1 ? "s" : ""} ajoutée${added.length > 1 ? "s" : ""}`);
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeAt = async (idx: number) => {
    const url = value[idx];
    // Best-effort delete from storage; ignore errors. Path is between /listing-images/ and ? (signed) or end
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
          dragOver ? "border-primary bg-primary/5" : "border-border"
        }`}
      >
        {busy ? (
          <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" /> Envoi en cours…
          </div>
        ) : (
          <>
            <Upload className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">Glissez vos photos ici, ou</p>
            <Button
              type="button" variant="outline" size="sm" className="mt-2"
              disabled={remaining <= 0}
              onClick={() => inputRef.current?.click()}
            >
              Sélectionner des fichiers
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Entre {MIN_IMAGES} et {MAX_IMAGES} photos · JPG/PNG/WebP · 5 Mo max chacune
            </p>
            <input
              ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp"
              multiple className="hidden"
              onChange={(e) => e.target.files && uploadFiles(e.target.files)}
            />
          </>
        )}
      </div>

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
        <span className={needed > 0 ? "text-amber-600" : "text-emerald-600"}>
          {value.length}/{MAX_IMAGES} photos
          {needed > 0 && ` — encore ${needed} pour publier`}
        </span>
        {value.length > MAX_IMAGES && (
          <span className="text-destructive">Trop de photos ({value.length})</span>
        )}
      </div>
    </div>
  );
}
