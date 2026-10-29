import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { NEWS_CATEGORIES, mdToHtml, type NewsCategory } from "@/lib/news";
import { ViewCounter } from "@/components/view-counter";

export const Route = createFileRoute("/actualites/$slug")({
  head: () => ({
    meta: [
      { title: "Article — AgroConnect" },
      { name: "description", content: "Actualité agricole publiée par AgroConnect pour le Cameroun et la CEMAC." },
      { property: "og:title", content: "Article — AgroConnect" },
      { property: "og:description", content: "Actualité agricole publiée par AgroConnect." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: false },
  component: Article,
});

function Article() {
  const { slug } = Route.useParams();
  const { data: p, isLoading } = useQuery({
    queryKey: ["news", slug],
    queryFn: async () => (await supabase.from("news_posts").select("*").eq("slug", slug).maybeSingle()).data,
  });
  if (isLoading) return <main className="p-6 text-muted-foreground">Chargement…</main>;
  if (!p) return <main className="p-6">Article introuvable. <Link to="/actualites" className="text-primary">Retour</Link></main>;
  return (
    <main className="mx-auto max-w-3xl p-4 pb-28">
      <Link to="/actualites" className="text-sm text-primary">← Toutes les actualités</Link>
      <p className="mt-4 text-xs font-semibold uppercase text-primary">{NEWS_CATEGORIES[p.category as NewsCategory]} · {p.published_at ? new Date(p.published_at).toLocaleDateString("fr-FR") : "Brouillon"}</p>
      <h1 className="font-display text-3xl font-bold mt-1">{p.title}</h1>
      <div className="mt-1"><ViewCounter kind="news" id={p.id} initial={p.view_count} /></div>
      {p.excerpt && <p className="text-lg text-muted-foreground mt-2">{p.excerpt}</p>}
      <article className="mt-6 space-y-3 leading-relaxed [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: mdToHtml(p.body) }} />
    </main>
  );
}
