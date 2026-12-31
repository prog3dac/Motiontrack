/** Grafico delle grandezze nel ciclo: una sola scala verticale, cursore trascinabile, valori nella legenda. */
import type { MechDoc } from "../model/doc";
import { mainMotor } from "../sim/drive";
import { crankAngle } from "../sim/results";
import { type Cycle, type LinkQuantity, linkValue, type PointQuantity, pointValue, unwrap } from "../sim/cycle";
import { fmt } from "./render";

export type Quantity = PointQuantity | LinkQuantity | "stroke" | "rate" | "lift" | "press" | "contact" | "spring" | "twist" | "mu" | "torque" | "thrust" | "power" | "reaction";
export const QUANTITIES: { id: Quantity; of: "point" | "link" | "other"; name: string; unit: string; dec: number }[] = [
  { id: "x", of: "point", name: "Posizione X", unit: "mm", dec: 1 },
  { id: "y", of: "point", name: "Posizione Y", unit: "mm", dec: 1 },
  { id: "v", of: "point", name: "Velocità", unit: "m/s", dec: 3 },
  { id: "vx", of: "point", name: "Velocità X", unit: "m/s", dec: 3 },
  { id: "vy", of: "point", name: "Velocità Y", unit: "m/s", dec: 3 },
  { id: "a", of: "point", name: "Accelerazione", unit: "m/s²", dec: 2 },
  { id: "angle", of: "link", name: "Angolo aste", unit: "°", dec: 1 },
  { id: "omega", of: "link", name: "Velocità angolare", unit: "rad/s", dec: 2 },
  { id: "alpha", of: "link", name: "Accelerazione angolare", unit: "rad/s²", dec: 1 },
  { id: "stroke", of: "other", name: "Corsa cilindri e attuatori", unit: "mm", dec: 1 },
  { id: "rate", of: "other", name: "Velocità cilindri e attuatori", unit: "mm/s", dec: 1 },
  { id: "lift", of: "other", name: "Alzata camme", unit: "mm", dec: 2 },
  { id: "press", of: "other", name: "Angolo di pressione camme", unit: "°", dec: 1 },
  { id: "mu", of: "other", name: "Angolo di trasmissione", unit: "°", dec: 1 },
  { id: "torque", of: "other", name: "Coppia motori", unit: "N·m", dec: 3 },
  { id: "thrust", of: "other", name: "Spinta cilindri e attuatori", unit: "N", dec: 1 },
  { id: "spring", of: "other", name: "Forza di molle e smorzatori", unit: "N", dec: 1 },
  { id: "twist", of: "other", name: "Coppia delle molle di torsione", unit: "N·mm", dec: 0 },
  { id: "contact", of: "other", name: "Spinta delle camme sul cedente", unit: "N", dec: 1 },
  { id: "power", of: "other", name: "Potenza", unit: "W", dec: 2 },
  { id: "reaction", of: "other", name: "Reazioni nelle cerniere", unit: "N", dec: 1 },
];
export interface Series { id: string; name: string; color: string; values: number[]; /** stessa grandezza nella variante di confronto */ ref?: number[] }

/** valori di una grandezza cinematica di un punto o di un'asta lungo il ciclo */
export function valuesOf(doc: MechDoc, c: Cycle, q: Quantity, id: string): number[] {
  const i = c.index.get(id)!;
  if (QUANTITIES.find((x) => x.id === q)!.of === "point") return c.samples.map((s) => pointValue(s, i, q as PointQuantity));
  const v = c.samples.map((s) => linkValue(doc, c, s, id, q as LinkQuantity));
  return q === "angle" ? unwrap(v) : v;
}

/** estremi della scala; vicino ai fine corsa velocità e accelerazioni tendono all'infinito e si tagliano */
export function range(values: number[], clip: boolean): [number, number] {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (clip) {
    const abs = values.map(Math.abs).sort((a, b) => a - b), p = abs[Math.floor(abs.length * 0.9)]! * 2;
    lo = Math.max(lo, -p); hi = Math.min(hi, p);
  }
  // una curva costante resta una retta anche con il rumore di calcolo
  const min = Math.max(1e-6, Math.max(Math.abs(lo), Math.abs(hi)) * 1e-4);
  if (hi - lo < min) { const m = (hi + lo) / 2, e = Math.max(Math.abs(m) * 0.1, 1e-3); return [m - e, m + e]; }
  return [lo, hi];
}

/** divisioni «tonde» della scala: 1, 2 o 5 × 10ⁿ */
export function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  const step = (m > 5 ? 10 : m > 2 ? 5 : m > 1 ? 2 : 1) * p, out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) out.push(k * step);
  return out;
}

export class Graph {
  private series: Series[] = [];
  private frac = 0;
  constructor(private root: HTMLElement, onScrub: (frac: number) => void) {
    root.innerHTML = `<div id="graph-legend"></div><svg role="img"></svg>`;
    const svg = root.querySelector("svg")!;
    const go = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      onScrub(Math.min(1, Math.max(0, (e.clientX - r.left - 56) / (r.width - 72))));
    };
    svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); go(e); });
    svg.addEventListener("pointermove", (e) => { if (e.buttons) go(e); });
  }

  draw(doc: MechDoc, c: Cycle, q: Quantity, series: Series[], empty: string) {
    const info = QUANTITIES.find((x) => x.id === q)!, svg = this.root.querySelector("svg")!;
    this.series = series;
    const legend = this.root.querySelector("#graph-legend")!;
    if (!this.series.length) {
      svg.innerHTML = "";
      legend.textContent = empty;
      return;
    }
    const W = svg.clientWidth || 800, H = svg.clientHeight || 190, x0 = 56, x1 = W - 16, y0 = 12, y1 = H - 24;
    const [lo, hi] = range(this.series.flatMap((s) => [...s.values, ...(s.ref ?? [])]), (!!c.limits || c.stop !== null) && !["x", "y", "angle", "stroke", "lift", "press", "mu"].includes(q));
    const pad = (hi - lo) * 0.05, a = lo - pad, b = hi + pad;
    const X = (f: number) => x0 + f * (x1 - x0), Y = (v: number) => y1 - ((v - a) / (b - a)) * (y1 - y0);
    let s = "";
    const ys = ticks(a, b), dec = Math.max(0, -Math.floor(Math.log10((ys[1] ?? 1) - (ys[0] ?? 0)) + 1e-9));
    for (const v of ys) s += `<line class="${Math.abs(v) < 1e-12 ? "g-zero" : "g-grid"}" x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="g-text" text-anchor="end" x="${x0 - 6}" y="${(Y(v) + 4).toFixed(1)}">${fmt(v, dec)}</text>`;
    const mark = (f: number, t: string) => { s += `<line class="g-grid" y1="${y0}" y2="${y1}" x1="${X(f).toFixed(1)}" x2="${X(f).toFixed(1)}"/><text class="g-text" text-anchor="${f > 0.98 ? "end" : "middle"}" x="${X(f).toFixed(1)}" y="${H - 8}">${t}</text>`; };
    if (!c.byAngle) for (const t of ticks(0, c.period, 6)) mark(t / c.period, `${fmt(t, 2)} s`);
    else {
      // angolo di manovella a valori tondi
      const total = c.samples[c.samples.length - 1]!.angle, step = total > 720 ? 180 : total > 360 ? 90 : W < 600 ? 90 : 45;
      const first = crankAngle(doc, 0), dir = Math.sign(mainMotor(doc)!.rpm);
      let off = dir > 0 ? Math.ceil(first / step - 1e-9) * step - first : first - Math.floor(first / step + 1e-9) * step;
      for (; off <= total + 1e-6; off += step) mark(off / total, `${Math.round(crankAngle(doc, off)) % 360}°`);
    }
    s += `<clipPath id="g-clip"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath><g clip-path="url(#g-clip)">`;
    const n = c.samples.length - 1, skip = Math.max(1, Math.floor(n / 1500));
    const path = (v: number[]) => v.map((y, i) => (i % skip === 0 || i === n ? `${i ? "L" : "M"}${X(i / n).toFixed(1)} ${Math.min(1e5, Math.max(-1e5, Y(y))).toFixed(1)}` : "")).join("");
    for (const l of this.series) if (l.ref) s += `<path class="g-line g-ref" stroke="${l.color}" d="${path(l.ref)}"/>`;
    for (const l of this.series) s += `<path class="g-line" stroke="${l.color}" d="${path(l.values)}"/>`;
    s += `</g><line id="g-now" class="g-now" y1="${y0}" y2="${y1}"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("aria-label", `${info.name} di ${this.series.map((x) => x.name).join(", ")}`);
    svg.innerHTML = s;
    legend.replaceChildren(Object.assign(document.createElement("div"), { textContent: `${info.name} [${info.unit}]` }), ...this.series.map((l) => {
      const div = document.createElement("div");
      div.innerHTML = `<span class="swatch" style="background:${l.color}"></span><span></span><b></b>`;
      div.children[1]!.textContent = l.name;
      return div;
    }));
    this.root.dataset.dec = String(info.dec);
    this.width = [x0, x1];
    this.cursor(this.frac);
  }
  private width: [number, number] = [0, 0];

  /** posizione corrente e valori accanto ai nomi */
  cursor(frac: number) {
    this.frac = frac;
    const line = this.root.querySelector("#g-now"), x = String(this.width[0] + frac * (this.width[1] - this.width[0]));
    line?.setAttribute("x1", x); line?.setAttribute("x2", x);
    this.root.querySelectorAll("#graph-legend b").forEach((b, i) => {
      const v = this.series[i]!.values, x = frac * (v.length - 1), j = Math.min(v.length - 2, Math.floor(x));
      b.textContent = fmt(v[j]! + (x - j) * (v[j + 1]! - v[j]!), Number(this.root.dataset.dec));
    });
  }
}
