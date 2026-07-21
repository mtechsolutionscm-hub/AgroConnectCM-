import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Lecteur média interne — détecte YouTube, TikTok, Vimeo, Facebook, MP4 direct.
 * Affiche l'iframe embarquée pour lire sans quitter la plateforme.
 */
export function MediaEmbed({ url, title = "Vidéo", className = "" }: { url: string; title?: string; className?: string }) {
  const embed = toEmbedUrl(url);

  if (!embed) {
    return (
      <div className={`rounded-lg border bg-muted/30 p-4 text-sm ${className}`}>
        <p className="mb-2 text-muted-foreground">Format non pris en charge pour la lecture intégrée.</p>
        <Button asChild size="sm" variant="outline">
          <a href={url} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Ouvrir le lien</a>
        </Button>
      </div>
    );
  }

  if (embed.kind === "video") {
    return (
      <video controls className={`w-full rounded-lg bg-black ${className}`} src={embed.src} title={title} />
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-lg bg-black ${className}`} style={{ paddingTop: embed.aspect }}>
      <iframe
        src={embed.src}
        title={title}
        className="absolute inset-0 h-full w-full"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

function toEmbedUrl(raw: string): { kind: "iframe"; src: string; aspect: string } | { kind: "video"; src: string } | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");

    // YouTube
    if (host === "youtube.com" || host === "m.youtube.com") {
      const v = u.searchParams.get("v");
      if (v) return { kind: "iframe", src: `https://www.youtube.com/embed/${v}`, aspect: "56.25%" };
      if (u.pathname.startsWith("/shorts/")) return { kind: "iframe", src: `https://www.youtube.com/embed/${u.pathname.split("/")[2]}`, aspect: "177%" };
      if (u.pathname.startsWith("/embed/")) return { kind: "iframe", src: raw, aspect: "56.25%" };
    }
    if (host === "youtu.be") {
      return { kind: "iframe", src: `https://www.youtube.com/embed${u.pathname}`, aspect: "56.25%" };
    }

    // TikTok
    if (host.endsWith("tiktok.com")) {
      const m = u.pathname.match(/\/video\/(\d+)/);
      const id = m?.[1] ?? u.pathname.split("/").pop();
      if (id) return { kind: "iframe", src: `https://www.tiktok.com/embed/v2/${id}`, aspect: "177%" };
    }

    // Vimeo
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean).pop();
      if (id) return { kind: "iframe", src: `https://player.vimeo.com/video/${id}`, aspect: "56.25%" };
    }

    // Facebook
    if (host.endsWith("facebook.com") || host === "fb.watch") {
      return { kind: "iframe", src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(raw)}&show_text=false`, aspect: "56.25%" };
    }

    // Fichier vidéo direct
    if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(u.pathname)) {
      return { kind: "video", src: raw };
    }

    return null;
  } catch {
    return null;
  }
}
