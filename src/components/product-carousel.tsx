import { useState } from "react";
import { EcoImage } from "@/components/eco-image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import placeholder from "@/assets/placeholder-produce.jpg";

export function pickPrimaryImage(l: { image_urls?: string[] | null; image_url?: string | null }) {
  if (l.image_urls && l.image_urls.length > 0) return l.image_urls[0];
  return l.image_url || placeholder;
}

export function productImages(l: { image_urls?: string[] | null; image_url?: string | null }) {
  if (l.image_urls && l.image_urls.length > 0) return l.image_urls;
  if (l.image_url) return [l.image_url];
  return [placeholder];
}

export function ProductCarousel({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const list = images.length > 0 ? images : [placeholder];
  const prev = () => setI((k) => (k - 1 + list.length) % list.length);
  const next = () => setI((k) => (k + 1) % list.length);

  return (
    <div className="space-y-2">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-accent shadow-lg">
        <EcoImage src={list[i]} alt={alt} loading="eager" fetchPriority="high" sizes="(max-width: 767px) calc(100vw - 32px), 600px" className="h-full w-full object-cover" />
        {list.length > 1 && (
          <>
            <button
              type="button" onClick={prev}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow hover:bg-white"
              aria-label="Photo précédente"
            ><ChevronLeft className="h-4 w-4" /></button>
            <button
              type="button" onClick={next}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 shadow hover:bg-white"
              aria-label="Photo suivante"
            ><ChevronRight className="h-4 w-4" /></button>
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
              {i + 1} / {list.length}
            </div>
          </>
        )}
      </div>
      {list.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {list.map((src, k) => (
            <button
              key={src + k} type="button" onClick={() => setI(k)}
              className={`aspect-square overflow-hidden rounded-md border-2 transition ${
                k === i ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
              }`}
              aria-label={`Voir photo ${k + 1}`}
            >
              <EcoImage icon="" src={src} alt="" sizes="120px" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
