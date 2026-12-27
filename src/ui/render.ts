/** Disegno del meccanismo in SVG. Coordinate in mm con Y verso il basso (−y del modello); i simboli hanno misura costante sullo schermo. */
import { type MechDoc, guideOf, linksAt, pointOf } from "../model/doc";

export interface Pt { x: number; y: number }
export interface RenderOptions {
  /** mm per pixel: 1 / zoom */
  k: number;
  sel?: ReadonlySet<string>;
  bad?: ReadonlySet<string>;
  names?: boolean;
  lengths?: boolean;
  /** traiettorie: punto, posizioni, colore */
  traces?: { points: Pt[]; color: string; closed: boolean; dashed?: boolean }[];
  vectors?: { at: Pt; v: Pt; color: string }[];
  /** corsa dei punti sulle guide a telaio, lungo la guida e rispetto alla posizione disegnata */
  travel?: ReadonlyMap<string, [number, number]>;
  /** frecce dei carichi */
  loads?: boolean;
  colors?: ReadonlyMap<string, string>;
}

const f = (n: number) => String(Math.round(n * 1000) / 1000);
export const fmt = (n: number, dec = 1) => {
  const s = n.toFixed(dec);
  return (Number(s) === 0 ? s.replace("-", "") : s).replace(".", ",").replace("-", "−");
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** inviluppo convesso, in senso antiorario; con punti allineati restano i due estremi */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const side = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const q of list) {
      while (h.length >= 2 && side(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-9) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

const pathOf = (pts: Pt[], close: boolean) => "M" + pts.map((p) => `${f(p.x)} ${f(-p.y)}`).join("L") + (close ? "Z" : "");

/** terreno: linea con tratteggio obliquo sotto, da x0 a x1 (coordinate locali) */
function hatched(x0: number, x1: number, y: number, k: number): string {
  let h = "";
  for (let x = x0 + 5 * k; x <= x1 + 1e-9; x += 6 * k) h += `M${f(x)} ${f(y)}l${f(-5 * k)} ${f(6 * k)}`;
  return `<path class="m-hatch" stroke-width="${f(k)}" d="${h}"/><path class="m-thin" stroke-width="${f(1.4 * k)}" d="M${f(x0)} ${f(y)}H${f(x1)}"/>`;
}

export function drawMechanism(doc: MechDoc, pos: (id: string) => Pt, o: RenderOptions): string {
  const { k } = o, sel = o.sel ?? new Set<string>();
  const out: string[] = [];

  for (const g of doc.guides) if (g.on.type === "ground") {
    const p0 = pointOf(doc, g.point)!, [lo, hi] = o.travel?.get(g.point) ?? [0, 0];
    out.push(`<g transform="translate(${f(p0.x)} ${f(-p0.y)}) rotate(${f(-g.on.angle)})">${hatched(lo - 26 * k, hi + 26 * k, 9 * k, k)}</g>`);
  }
  for (const t of o.traces ?? []) out.push(`<path class="m-trace" stroke="${t.color}" stroke-width="${f(1.8 * k)}"${t.dashed ? ` stroke-dasharray="${f(5 * k)} ${f(4 * k)}"` : ""} d="${pathOf(t.points, t.closed)}"/>`);

  const drivers = new Set(doc.motors.map((m) => m.link));
  // i corpi grandi sotto, le aste sopra
  for (const l of [...doc.links].sort((a, b) => b.points.length - a.points.length)) {
    const d = pathOf(hull(l.points.map(pos)), l.points.length > 2);
    const bad = o.bad?.has(l.id) ? " m-bad" : "";
    let s = `<path class="m-edge${bad}" stroke-width="${f(13 * k)}" d="${d}"/><path class="m-body" stroke-width="${f(10.6 * k)}" d="${d}"/>`;
    for (const g of doc.guides) if (g.on.type === "link" && g.on.link === l.id) {
      s += `<path class="m-slot" stroke-width="${f(5 * k)}" d="${pathOf([pos(g.on.a), pos(g.on.b)], false)}"/>`;
    }
    out.push(`<g class="m-link${drivers.has(l.id) ? " driver" : ""}${sel.has(l.id) ? " sel" : ""}">${s}</g>`);
  }

  for (const c of doc.cylinders) {
    const a = pos(c.a), b = pos(c.b), L = Math.hypot(b.x - a.x, b.y - a.y);
    const p = pointOf(doc, c.a)!, q = pointOf(doc, c.b)!, L0 = Math.hypot(q.x - p.x, q.y - p.y);
    const closed = c.from === "in" ? L0 : L0 - c.stroke, ear = Math.min(12 * k, closed * 0.1), end = Math.max(ear * 2, closed - ear * 1.6);
    // lo stantuffo percorre la camicia in proporzione alla corsa
    const x = ear + 3 * k + Math.max(0, Math.min(1, (L - closed) / (c.stroke || 1))) * Math.max(0, end - ear - 6 * k), h = 9 * k;
    const w = f(1.6 * k);
    out.push(`<g class="m-cyl${sel.has(c.id) ? " sel" : ""}${o.bad?.has(c.id) ? " bad" : ""}" transform="translate(${f(a.x)} ${f(-a.y)}) rotate(${f((Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI)})">` +
      `<path class="m-edge" stroke-width="${f(4 * k)}" d="M0 0H${f(ear)}"/>` +
      `<rect class="m-barrel" stroke-width="${w}" x="${f(ear)}" y="${f(-h)}" width="${f(end - ear)}" height="${f(2 * h)}"/>` +
      `<path class="m-edge" stroke-width="${f(5.6 * k)}" d="M${f(x)} 0H${f(L)}"/><path class="m-rod" stroke-width="${f(2.8 * k)}" d="M${f(x)} 0H${f(L)}"/>` +
      `<path class="m-edge" stroke-width="${f(4 * k)}" stroke-linecap="butt" d="M${f(x)} ${f(-h)}V${f(h)}"/></g>`);
    if (o.names !== false) {
      const m = (ear + end) / 2 / (L || 1), ux = -(b.y - a.y) / (L || 1), uy = (b.x - a.x) / (L || 1), up = uy < 0 ? -1 : 1;
      out.push(`<text class="m-len" x="${f(a.x + (b.x - a.x) * m + ux * up * 21 * k)}" y="${f(-(a.y + (b.y - a.y) * m + uy * up * 21 * k) + 4 * k)}" font-size="${f(12 * k)}" stroke-width="${f(3 * k)}">${esc(c.name)}</text>`);
    }
  }
  for (const g of doc.guides) {
    const p = pos(g.point);
    let deg = 0;
    if (g.on.type === "ground") deg = g.on.angle;
    else { const a = pos(g.on.a), b = pos(g.on.b); deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; }
    const h = g.on.type === "ground" ? 9 : 5.5, w = g.on.type === "ground" ? 15 : 9;
    out.push(`<rect class="m-block" stroke-width="${f(1.4 * k)}" x="${f(-w * k)}" y="${f(-h * k)}" width="${f(2 * w * k)}" height="${f(2 * h * k)}" rx="${f(1.5 * k)}" transform="translate(${f(p.x)} ${f(-p.y)}) rotate(${f(-deg)})"/>`);
  }
  for (const p of doc.points) {
    const q = pos(p.id);
    if (p.kind === "ground") {
      out.push(`<g transform="translate(${f(q.x)} ${f(-q.y)})"><path class="m-block" stroke-linejoin="round" stroke-width="${f(1.4 * k)}" d="M0 0L${f(-9 * k)} ${f(15 * k)}H${f(9 * k)}Z"/>${hatched(-14 * k, 14 * k, 15 * k, k)}</g>`);
    }
  }
  for (const m of doc.motors) {
    const q = pos(m.pivot), r = 17 * k, c = Math.cos(0.6) * r, s = Math.sin(0.6) * r, ccw = m.rpm >= 0 ? 1 : -1;
    // arco da −34° a 214° con la freccia dalla parte del verso di rotazione
    out.push(`<g transform="translate(${f(q.x)} ${f(-q.y)}) scale(${ccw} 1)"><path class="m-motor" stroke-width="${f(2.2 * k)}" d="M${f(c)} ${f(s)}A${f(r)} ${f(r)} 0 1 0 ${f(-c)} ${f(s)}"/>` +
      `<path class="m-motor-tip" d="M${f(-c + 5 * k)} ${f(s + 6.5 * k)}L${f(-c - 6 * k)} ${f(s + 1 * k)}L${f(-c + 3.5 * k)} ${f(s - 4 * k)}Z"/></g>`);
  }
  for (const p of doc.points) {
    const q = pos(p.id), color = o.colors?.get(p.id);
    const tracer = color && p.kind !== "ground" && !guideOf(doc, p.id) && linksAt(doc, p.id).length + doc.cylinders.filter((c) => c.a === p.id || c.b === p.id).length < 2;
    out.push(`<circle class="m-pin${sel.has(p.id) ? " sel" : ""}${o.bad?.has(p.id) ? " m-bad" : ""}" cx="${f(q.x)}" cy="${f(-q.y)}" r="${f(4.2 * k)}" stroke-width="${f(1.6 * k)}"${tracer && !sel.has(p.id) ? ` style="fill:${color}"` : ""}/>`);
  }
  if (o.loads) for (const l of doc.loads) {
    const q = pos(l.point), F = Math.hypot(l.fx, l.fy);
    if (F) {
      // la punta tocca il punto: la forza «spinge» sul perno
      const ux = l.fx / F, uy = -l.fy / F, x = q.x - ux * 8 * k, y = -q.y - uy * 8 * k;
      out.push(`<path class="m-force" stroke-width="${f(2.4 * k)}" d="M${f(x - ux * 44 * k)} ${f(y - uy * 44 * k)}L${f(x - ux * 8 * k)} ${f(y - uy * 8 * k)}"/><path class="m-force-tip" d="M${f(x)} ${f(y)}L${f(x - ux * 10 * k - uy * 5 * k)} ${f(y - uy * 10 * k + ux * 5 * k)}L${f(x - ux * 10 * k + uy * 5 * k)} ${f(y - uy * 10 * k - ux * 5 * k)}Z"/>` +
        `<text class="m-load" x="${f(x - ux * 52 * k + 4 * k)}" y="${f(y - uy * 52 * k + 4 * k)}" font-size="${f(12 * k)}" stroke-width="${f(3 * k)}">${fmt(F, F % 1 ? 1 : 0)} N</text>`);
    }
    if (l.mass) out.push(`<text class="m-load" x="${f(q.x + 9 * k)}" y="${f(-q.y + 17 * k)}" font-size="${f(12 * k)}" stroke-width="${f(3 * k)}">${fmt(l.mass, l.mass % 1 ? 2 : 0)} kg</text>`);
  }
  for (const v of o.vectors ?? []) {
    const len = Math.hypot(v.v.x, v.v.y);
    if (len < 4 * k) continue;
    const ux = v.v.x / len, uy = -v.v.y / len, x = v.at.x + v.v.x, y = -v.at.y - v.v.y, s = 7 * k;
    out.push(`<path class="m-vec" stroke="${v.color}" stroke-width="${f(2 * k)}" d="M${f(v.at.x)} ${f(-v.at.y)}L${f(x)} ${f(y)}"/><path fill="${v.color}" d="M${f(x + ux * s)} ${f(y + uy * s)}L${f(x - uy * s * 0.5)} ${f(y + ux * s * 0.5)}L${f(x + uy * s * 0.5)} ${f(y - ux * s * 0.5)}Z"/>`);
  }
  if (o.lengths) for (const l of doc.links) if (l.points.length === 2) {
    const [a, b] = l.points.map(pos) as [Pt, Pt], L = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    // accanto all'asta, dal lato che sta in alto
    let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const x = (a.x + b.x) / 2 + nx * 17 * k, y = (a.y + b.y) / 2 + ny * 17 * k;
    out.push(`<text class="m-len" x="${f(x)}" y="${f(-y + 4 * k)}" font-size="${f(11.5 * k)}" stroke-width="${f(3 * k)}">${fmt(L, 1)}</text>`);
  }
  if (o.names !== false) for (const p of doc.points) {
    const q = pos(p.id);
    out.push(`<text class="m-name" x="${f(q.x + 9 * k)}" y="${f(-q.y - 9 * k)}" font-size="${f(12.5 * k)}" stroke-width="${f(3.5 * k)}">${esc(p.name)}</text>`);
  }
  return out.join("");
}

/** rettangolo che contiene i punti dati */
export function bounds(pts: Pt[]): { x0: number; y0: number; x1: number; y1: number } | null {
  if (!pts.length) return null;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of pts) { b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y); }
  return b;
}

/** miniatura per la palette, con lo stesso disegno del foglio */
export function thumbnail(doc: MechDoc, w = 88, h = 62, trace: Pt[] = []): string {
  const b = bounds([...doc.points, ...trace])!, k = Math.max((b.x1 - b.x0) / (w - 14), (b.y1 - b.y0) / (h - 18), 0.1);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return `<svg class="mech-thumb" viewBox="${f(cx - (w * k) / 2)} ${f(-cy - (h * k) / 2)} ${f(w * k)} ${f(h * k)}" aria-hidden="true">${
    drawMechanism({ ...doc, motors: [], loads: [] }, (id) => pointOf(doc, id)!, { k: k * 0.45, names: false, traces: trace.length ? [{ points: trace, color: "var(--sel)", closed: true }] : [] })}</svg>`;
}
