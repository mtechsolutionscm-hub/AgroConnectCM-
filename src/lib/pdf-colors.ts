// html2canvas can't parse modern CSS colors (oklch/oklab/color-mix) used by Tailwind v4.
// This converts every computed color on the cloned document to plain rgb() before rendering.
const PROPS = [
  "color", "background-color", "border-top-color", "border-right-color",
  "border-bottom-color", "border-left-color", "outline-color",
  "text-decoration-color", "fill", "stroke", "caret-color", "column-rule-color",
];

let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, string>();

function toRgb(value: string): string {
  if (!/oklch|oklab|lab\(|lch\(|color\(|color-mix/i.test(value)) return value;
  const hit = cache.get(value);
  if (hit) return hit;
  if (!ctx) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    ctx = c.getContext("2d", { willReadFrequently: true });
  }
  let out = "rgb(0,0,0)";
  if (ctx) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    out = a === 255 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
  }
  cache.set(value, out);
  return out;
}

export function sanitizeColorsForCanvas(clonedDoc: Document) {
  const win = clonedDoc.defaultView ?? window;
  clonedDoc.querySelectorAll<HTMLElement>("*").forEach((el) => {
    const cs = win.getComputedStyle(el);
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      if (v && /oklch|oklab|lab\(|lch\(|color\(|color-mix/i.test(v)) {
        el.style.setProperty(p, toRgb(v), "important");
      }
    }
    const shadow = cs.getPropertyValue("box-shadow");
    if (shadow && /oklch|oklab|color-mix|lab\(/i.test(shadow)) el.style.setProperty("box-shadow", "none", "important");
    const bgImg = cs.getPropertyValue("background-image");
    if (bgImg && /oklch|oklab|color-mix|lab\(/i.test(bgImg)) el.style.setProperty("background-image", "none", "important");
    for (const attr of ["fill", "stroke", "stop-color"]) {
      const a = el.getAttribute(attr);
      if (a && /oklch|oklab/i.test(a)) el.setAttribute(attr, toRgb(a));
    }
  });
}
