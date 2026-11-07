import { useState, type ImgHTMLAttributes } from "react";
import { ImageIcon } from "lucide-react";
import { useEcoMode } from "@/hooks/use-eco-mode";
import { productImageUrl, productImageSrcSet } from "@/lib/product-image";
import { Button } from "@/components/ui/button";

type Props = ImgHTMLAttributes<HTMLImageElement> & { icon?: string };

/** Image qui, en mode éco-données, affiche un pictogramme et ne se charge qu'à la demande. */
export function EcoImage({ icon = "🌾", className, alt, src, sizes = "(max-width: 767px) 50vw, 320px", onError, ...rest }: Props) {
  const { eco } = useEcoMode();
  const [loaded, setLoaded] = useState(false);
  const [failedSource, setFailedSource] = useState<string>();
  const optimized = failedSource !== src;
  if (!eco || loaded) return <img alt={alt} className={className} decoding="async" loading="lazy" {...rest}
    src={optimized ? productImageUrl(src, 480) : src}
    srcSet={optimized ? productImageSrcSet(src) : undefined} sizes={sizes}
    onError={(event) => { if (optimized && productImageSrcSet(src)) setFailedSource(src); else onError?.(event); }} />;
  return (
    <Button variant="ghost"
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setLoaded(true); }}
      className="flex h-full w-full flex-col items-center justify-center gap-1 bg-muted text-muted-foreground"
      aria-label={`Afficher la photo${alt ? ` : ${alt}` : ""}`}
    >
      <span className="text-4xl leading-none" aria-hidden="true">{icon}</span>
      <span className="flex items-center gap-1 text-[10px] font-semibold">
        <ImageIcon className="h-3 w-3" aria-hidden="true" /> Voir la photo
      </span>
    </Button>
  );
}
