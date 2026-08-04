/**
 * Utilitaires d'import / export CSV et Excel (côté navigateur).
 * Utilisés par le CMS coopératives (/admin) et le formulaire d'adhésion (/form).
 */
import * as XLSX from "xlsx";

export type SheetRow = Record<string, string>;

/** Lit un fichier .csv / .xlsx / .xls et retourne des lignes clé → valeur (texte). */
export async function parseSheetFile(file: File): Promise<SheetRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const first = wb.SheetNames[0];
  if (!first) return [];
  const sheet = wb.Sheets[first];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  return rows.map((r) => {
    const out: SheetRow = {};
    for (const [k, v] of Object.entries(r)) {
      out[String(k).trim().toLowerCase()] = String(v ?? "").trim();
    }
    return out;
  });
}

function sanitize(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  // Neutralise l'injection de formules dans Excel/Sheets.
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Exporte des objets en CSV (UTF-8 BOM pour Excel FR). */
export function exportCsv(rows: Array<Record<string, unknown>>, filename: string) {
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => `"${sanitize(v).replace(/"/g, '""')}"`;
  const csv = [headers.join(";"), ...rows.map((r) => headers.map((h) => esc(r[h])).join(";"))].join("\n");
  download(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }), filename);
}

/** Exporte des objets en classeur Excel (.xlsx). */
export function exportXlsx(rows: Array<Record<string, unknown>>, filename: string, sheetName = "Données") {
  const clean = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, sanitize(v)])));
  const ws = XLSX.utils.json_to_sheet(clean);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  download(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

/** Modèle vide téléchargeable (en-têtes seules). */
export function downloadTemplate(headers: string[], filename: string) {
  exportXlsx([Object.fromEntries(headers.map((h) => [h, ""]))], filename, "Modèle");
}
