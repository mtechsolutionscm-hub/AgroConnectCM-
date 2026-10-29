import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { NEWS_CATEGORIES, type NewsCategory } from "@/lib/news";

export const Route = createFileRoute("/actualites/")({
  head: () => ({
    meta: [
      { title: "Actualités, blog et bulletins agricoles — AgroConnect" },
      { name: "description", content: "Actualités agricoles du Cameroun et de la CEMAC : prix, climat, emplois, formations et conseils pratiques par AgroConnect." },
      { property: "og:title", content: "Actualités et blog — AgroConnect" },
      { property: "og:description", content: "Les nouvelles de l'agriculture camerounaise et de la plateforme AgroConnect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  staticData: { sitemap: true },
  component: NewsList,
});

function NewsList() {
  const [cat, setCat] = useState<NewsCategory | "all">("all");
  const { data = [], isLoading } = useQuery({
    queryKey: ["news", "published"],
    queryFn: async () => (await supabase.from("news_posts").select("id,slug,title,excerpt,category,published_at").eq("status", "published").order("published_at", { ascending: false }).limit(60)).data ?? [],
  });
  const list = cat === "all" ? data : data.filter((p) => p.category === cat);
  return (
    <main className="mx-auto max-w-4xl p-4 pb-28 space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase text-primary">AgroConnect</p>
        <h1 className="font-display text-2xl font-bold">Actualités, blog & bulletins</h1>
      </header>
      <div className="flex flex-wrap gap-2">
        {(["all", ...Object.keys(NEWS_CATEGORIES)] as const).map((c) => (
          <button key={c} onClick={() => setCat(c as any)} className={`rounded-full border px-3 py-1.5 text-sm ${cat === c ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
            {c === "all" ? "Tout" : NEWS_CATEGORIES[c as NewsCategory]}
          </button>
        ))}
        <Link to="/agenda" className="rounded-full border px-3 py-1.5 text-sm bg-accent text-accent-foreground">📅 Agenda B2B</Link>
      </div>
      {isLoading ? <p className="text-muted-foreground">Chargement…</p> : list.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Aucune publication pour le moment.</Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((p) => (
            <Link key={p.id} to="/actualites/$slug" params={{ slug: p.slug }}>
              <Card className="p-4 h-full hover:border-primary transition-colors">
                <p className="text-xs font-semibold text-primary uppercase">{NEWS_CATEGORIES[p.category as NewsCategory]} · {p.published_at ? new Date(p.published_at).toLocaleDateString("fr-FR") : ""}</p>
                <h2 className="font-display font-bold mt-1">{p.title}</h2>
                {p.excerpt && <p className="text-sm text-muted-foreground mt-1 line-clamp-3">{p.excerpt}</p>}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
