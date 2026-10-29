export const NEWS_CATEGORIES = { news: "Actualités", blog: "Blog", bulletin: "Bulletin" } as const;
export type NewsCategory = keyof typeof NEWS_CATEGORIES;

export const EVENT_TYPES = ["Rencontre B2B", "Salon / Foire", "Atelier", "Webinaire", "Mission commerciale", "Appel d'offres"];

export function slugify(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) + "-" + Math.random().toString(36).slice(2, 6);
}

/** Rendu Markdown minimal et sûr (texte échappé). */
export function mdToHtml(md: string) {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
  const out: string[] = []; let list = false;
  for (const line of md.split("\n")) {
    const l = line.trim();
    const li = /^[-*•]\s+(.*)/.exec(l) || /^\d+\.\s+(.*)/.exec(l);
    if (li) { if (!list) { out.push("<ul>"); list = true; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    if (list) { out.push("</ul>"); list = false; }
    if (!l) continue;
    const h = /^(#{1,3})\s+(.*)/.exec(l);
    out.push(h ? `<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>` : `<p>${inline(l)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("");
}
