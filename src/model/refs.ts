/** Geometrie importate nello scheletro: forma, ingombro, agganci e conversione. Non passano mai dal calcolo di quote e vincoli. */
import type { MRef } from "./doc";

interface XY { x: number; y: number }
interface Line { a: XY; b: XY }
interface Arc { c: XY; r: number; from: number; sweep: number }
export const TAU = 2 * Math.PI;
export type RefShape = MRef extends infer R ? (R extends unknown ? Omit<R, "id"> : never) : never;

export const isFull = (a: number[]) => a[4]! >= TAU - 1e-9;
const at = (a: number[], t: number): XY => ({ x: a[0]! + a[2]! * Math.cos(t), y: a[1]! + a[2]! * Math.sin(t) });
const arcEnds = (a: number[]): [XY, XY] => [at(a, a[3]!), at(a, a[3]! + a[4]!)];
/** la direzione `t` cade dentro l'arco */
const holds = (a: number[], t: number) => isFull(a) || ((((t - a[3]! + 1e-9) % TAU) + TAU) % TAU) <= a[4]! + 2e-9;

/** linee e archi di cui è fatta: una curva per punti dà i suoi tratti */
export function parts(r: RefShape): { lines: Line[]; arcs: Arc[] } {
  if ("l" in r) return { lines: [{ a: { x: r.l[0]!, y: r.l[1]! }, b: { x: r.l[2]!, y: r.l[3]! } }], arcs: [] };
  if ("a" in r) return { lines: [], arcs: [{ c: { x: r.a[0]!, y: r.a[1]! }, r: r.a[2]!, from: r.a[3]!, sweep: r.a[4]! }] };
  const lines: Line[] = [];
  if ("p" in r) for (let i = 2; i < r.p.length; i += 2) lines.push({ a: { x: r.p[i - 2]!, y: r.p[i - 1]! }, b: { x: r.p[i]!, y: r.p[i + 1]! } });
  return { lines, arcs: [] };
}
/** punti a cui agganciarsi: estremi, centri, punti medi, quadranti. Di una curva per punti contano solo gli estremi */
export function keyPoints(r: RefShape): XY[] {
  if ("x" in r) return [{ x: r.x[0]!, y: r.x[1]! }];
  if ("l" in r) { const [x1, y1, x2, y2] = r.l as [number, number, number, number]; return [{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }]; }
  if ("p" in r) return [{ x: r.p[0]!, y: r.p[1]! }, { x: r.p[r.p.length - 2]!, y: r.p[r.p.length - 1]! }];
  return [{ x: r.a[0]!, y: r.a[1]! }, ...(isFull(r.a) ? [] : arcEnds(r.a)), ...quadrants(r.a)];
}
const quadrants = (a: number[]) => [0, 1, 2, 3].map((i) => (i * Math.PI) / 2).filter((t) => holds(a, t)).map((t) => at(a, t));

export interface Box { x0: number; y0: number; x1: number; y1: number }
export function boxOf(r: RefShape): Box {
  const p: XY[] = "a" in r ? [...arcEnds(r.a), ...quadrants(r.a)] : "p" in r ? parts(r).lines.flatMap((l) => [l.a, l.b]) : keyPoints(r), b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const q of p) { b.x0 = Math.min(b.x0, q.x); b.y0 = Math.min(b.y0, q.y); b.x1 = Math.max(b.x1, q.x); b.y1 = Math.max(b.y1, q.y); }
  return b;
}
const cache = new WeakMap<readonly MRef[], Box[]>();
/** ingombro di ognuna. Il risultato vale finché l'elenco resta lo stesso: chi lo cambia ne fa uno nuovo */
export function boxes(refs: readonly MRef[]): Box[] {
  let b = cache.get(refs);
  if (!b) cache.set(refs, b = refs.map(boxOf));
  return b;
}
export function extentOf(all: Box[]): Box | null {
  if (!all.length) return null;
  const b = { ...all[0]! };
  for (const q of all) { b.x0 = Math.min(b.x0, q.x0); b.y0 = Math.min(b.y0, q.y0); b.x1 = Math.max(b.x1, q.x1); b.y1 = Math.max(b.y1, q.y1); }
  return b;
}
/** quelle che possono passare entro `d` da un punto; il centro di un arco conta anche se è fuori dal suo ingombro */
export function near(refs: readonly MRef[] | undefined, w: XY, d: number): MRef[] {
  if (!refs?.length) return [];
  const b = boxes(refs);
  return refs.filter((r, i) => { const q = b[i]!; return (w.x > q.x0 - d && w.x < q.x1 + d && w.y > q.y0 - d && w.y < q.y1 + d) || ("a" in r && Math.abs(w.x - r.a[0]!) < d && Math.abs(w.y - r.a[1]!) < d); });
}
/** distanza dal tratto disegnato */
export function distanceTo(r: RefShape, w: XY): number {
  if ("x" in r) return Math.hypot(w.x - r.x[0]!, w.y - r.x[1]!);
  if ("a" in r) {
    const [cx, cy, R] = r.a as [number, number, number];
    if (holds(r.a, Math.atan2(w.y - cy, w.x - cx))) return Math.abs(Math.hypot(w.x - cx, w.y - cy) - R);
    return Math.min(...arcEnds(r.a).map((p) => Math.hypot(w.x - p.x, w.y - p.y)));
  }
  let out = Infinity;
  for (const { a, b } of parts(r).lines) {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((w.x - a.x) * dx + (w.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    out = Math.min(out, Math.hypot(a.x + t * dx - w.x, a.y + t * dy - w.y));
  }
  return out;
}
/** sposta e gira attorno all'origine: prima la rotazione, in radianti, poi lo spostamento */
export function movedRef(r: MRef, dx: number, dy: number, turn = 0): MRef {
  // un quarto di giro esatto non lascia code di arrotondamento
  const q = turn / (Math.PI / 2), whole = Math.abs(q - Math.round(q)) < 1e-12, cs = whole ? [1, 0, -1, 0][((Math.round(q) % 4) + 4) % 4]! : Math.cos(turn), sn = whole ? [0, 1, 0, -1][((Math.round(q) % 4) + 4) % 4]! : Math.sin(turn);
  const all = (v: number[]) => v.map((_, i) => tidy(i % 2 ? sn * v[i - 1]! + cs * v[i]! + dy : cs * v[i]! - sn * v[i + 1]! + dx));
  if ("l" in r) return { id: r.id, l: all(r.l) };
  if ("p" in r) return { id: r.id, p: all(r.p) };
  if ("x" in r) return { id: r.id, x: all(r.x) };
  return { id: r.id, a: [...all(r.a.slice(0, 2)), r.a[2]!, isFull(r.a) ? 0 : angle(r.a[3]! + turn), r.a[4]!] };
}
/** un centomillesimo di millimetro basta, e il file resta corto */
export const tidy = (v: number) => Math.round(v * 1e5) / 1e5 || 0;
export const angle = (t: number) => ((t % TAU) + TAU) % TAU;
/** tracciato SVG, con la Y verso il basso. Un punto è un tratto nullo, che con le estremità tonde si vede a ogni zoom */
export function refPath(r: RefShape): string {
  const n = (v: number) => String(Math.round(v * 1e4) / 1e4 || 0);
  if ("x" in r) return `M${n(r.x[0]!)} ${n(-r.x[1]!)}h0`;
  if ("a" in r) {
    const [x, y, R] = r.a as [number, number, number];
    if (isFull(r.a)) return `M${n(x + R)} ${n(-y)}A${n(R)} ${n(R)} 0 1 0 ${n(x - R)} ${n(-y)}A${n(R)} ${n(R)} 0 1 0 ${n(x + R)} ${n(-y)}`;
    const [p, q] = arcEnds(r.a);
    return `M${n(p.x)} ${n(-p.y)}A${n(R)} ${n(R)} 0 ${r.a[4]! > Math.PI ? 1 : 0} 0 ${n(q.x)} ${n(-q.y)}`;
  }
  const v = "l" in r ? r.l : r.p;
  let s = "M";
  for (let i = 0; i < v.length; i += 2) s += `${i ? "L" : ""}${n(v[i]!)} ${n(-v[i + 1]!)}`;
  return s;
}
const drawn = new WeakMap<readonly MRef[], string>();
/** tracciato di tutte: si rifà solo quando cambia l'elenco */
export function refsPath(refs: readonly MRef[]): string {
  let d = drawn.get(refs);
  if (d === undefined) drawn.set(refs, d = refs.map(refPath).join(""));
  return d;
}
/** vista allo specchio rispetto all'asse X */
export function mirroredRef(r: MRef): MRef {
  const flip = (v: number[]) => v.map((n, i) => (i % 2 ? -n || 0 : n));
  if ("a" in r) return { id: r.id, a: [r.a[0]!, -r.a[1]! || 0, r.a[2]!, isFull(r.a) ? 0 : angle(-(r.a[3]! + r.a[4]!)), r.a[4]!] };
  return "l" in r ? { id: r.id, l: flip(r.l) } : "p" in r ? { id: r.id, p: flip(r.p) } : { id: r.id, x: flip(r.x) };
}

/** contorni chiusi di una parte: tracciato SVG da riempire con la regola pari e dispari, e gli stessi come poligoni */
export interface Outline { d: string; polys: XY[][] }
const closed = new WeakMap<readonly MRef[], Outline>();
/** scarto ammesso tra due estremi che si toccano, in mm */
const TOUCH = 0.01;
/** Mette in fila le geometrie che si toccano per gli estremi, finché si chiudono. Quelle che finiscono nel vuoto (assi, tratti isolati) non contano */
export function outlineOf(refs: readonly MRef[]): Outline {
  const old = closed.get(refs);
  if (old) return old;
  const polys = loopsOf(refs, Math.PI / 36), s = (v: number) => String(Math.round(v * 1e3) / 1e3 || 0);
  const out = { d: polys.map((p) => `M${p.map((q) => `${s(q.x)} ${s(-q.y)}`).join("L")}Z`).join(""), polys };
  closed.set(refs, out);
  return out;
}
/** giri chiusi, con gli archi divisi in tratti ampi al massimo `step` radianti */
function loopsOf(refs: readonly MRef[], step: number): XY[][] {
  const polys: XY[][] = [];
  type Edge = { pts: XY[]; ends: [number, number]; gone?: boolean };
  // gli estremi vicini diventano un nodo solo: si cerca nelle caselle accanto
  const cells = new Map<string, number[]>(), nodes: XY[] = [], cell = (v: number) => Math.floor(v / TOUCH);
  const node = (p: XY): number => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of cells.get(`${cell(p.x) + i} ${cell(p.y) + j}`) ?? []) if (Math.hypot(nodes[k]!.x - p.x, nodes[k]!.y - p.y) <= TOUCH) return k;
    const key = `${cell(p.x)} ${cell(p.y)}`, n = nodes.push(p) - 1;
    cells.set(key, [...(cells.get(key) ?? []), n]);
    return n;
  };
  const edges: Edge[] = [];
  // la stessa geometria disegnata due volte conta una volta: altrimenti pieno e vuoto si scambierebbero
  const met = new Set<string>(), twice = (...v: number[]) => { const k = v.map((x) => Math.round(x / TOUCH)).join(" "); return met.has(k) || !met.add(k); };
  for (const r of refs) {
    if ("x" in r) continue;
    let pts: XY[];
    if ("a" in r) { const n = Math.max(8, Math.ceil(r.a[4]! / step - 1e-9)); pts = Array.from({ length: n + 1 }, (_, i) => at(r.a, r.a[3]! + (r.a[4]! * i) / n)); }
    else { const v = "l" in r ? r.l : r.p; pts = Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[2 * i]!, y: v[2 * i + 1]! })); }
    if ("a" in r && isFull(r.a)) { if (!twice(r.a[0]!, r.a[1]!, r.a[2]!)) polys.push(pts.slice(0, -1)); continue; }
    const ends: [number, number] = [node(pts[0]!), node(pts[pts.length - 1]!)];
    if (ends[0] === ends[1]) { if (pts.length > 3 && !twice(ends[0] * TOUCH, pts.length * TOUCH, pts[1]!.x, pts[1]!.y)) polys.push(pts.slice(0, -1)); continue; }
    const mid = "a" in r ? at(r.a, r.a[3]! + r.a[4]! / 2) : pts.length % 2 ? pts[(pts.length - 1) / 2]! : { x: (pts[pts.length / 2]!.x + pts[pts.length / 2 - 1]!.x) / 2, y: (pts[pts.length / 2]!.y + pts[pts.length / 2 - 1]!.y) / 2 };
    if (!twice(Math.min(...ends) * TOUCH, Math.max(...ends) * TOUCH, mid.x, mid.y)) edges.push({ pts, ends });
  }
  const on: Edge[][] = nodes.map(() => []);
  for (const e of edges) for (const n of e.ends) on[n]!.push(e);
  const alive = (n: number) => on[n]!.filter((e) => !e.gone);
  // via i rami che finiscono nel vuoto, uno dopo l'altro
  const loose = nodes.map((_, i) => i).filter((n) => alive(n).length === 1);
  while (loose.length) { const [e] = alive(loose.pop()!); if (!e) continue; e.gone = true; for (const n of e.ends) if (alive(n).length === 1) loose.push(n); }
  for (const first of edges) {
    if (first.gone) continue;
    const way: { e: Edge; from: number }[] = [{ e: first, from: first.ends[0] }], seen = new Map<number, number>([[first.ends[0], 0]]);
    let n = first.ends[1];
    first.gone = true;
    while (way.length) {
      const back = seen.get(n);
      if (back !== undefined) {
        // il giro si chiude qui: quello che lo precede resta da continuare
        const loop = way.splice(back), p = loop.flatMap((s) => (s.from === s.e.ends[0] ? s.e.pts : [...s.e.pts].reverse()).slice(0, -1));
        for (const s of loop) if (s.from !== n) seen.delete(s.from);
        if (p.length > 2) polys.push(p);
        if (!way.length) break;
      } else seen.set(n, way.length);
      const e = alive(n)[0];
      if (!e) { const s = way.pop()!; seen.delete(n); n = s.from; seen.delete(n); if (!way.length) break; continue; }
      e.gone = true;
      way.push({ e, from: n });
      n = e.ends[0] === n ? e.ends[1] : e.ends[0];
    }
  }
  return polys;
}
/** area, baricentro e media di x² + y² di una figura piana piena */
export interface Moments { area: number; x: number; y: number; r2: number }
export function polyMoments(p: readonly XY[]): Moments {
  let S = 0, x = 0, y = 0, r2 = 0;
  // riferito al primo vertice: lontano dall'origine non si perdono cifre
  const o = p[0]!;
  p.forEach((g, i) => {
    const h = p[(i + 1) % p.length]!, ax = g.x - o.x, ay = g.y - o.y, bx = h.x - o.x, by = h.y - o.y, k = ax * by - bx * ay;
    S += k / 2; x += (k * (ax + bx)) / 6; y += (k * (ay + by)) / 6;
    r2 += (k * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by)) / 12;
  });
  if (!S) return { area: 0, x: o.x, y: o.y, r2: 0 };
  x /= S; y /= S; r2 /= S;
  return { area: Math.abs(S), x: x + o.x, y: y + o.y, r2: r2 + 2 * (x * o.x + y * o.y) + o.x * o.x + o.y * o.y };
}
/** somma di pieni (segno 1) e vuoti (segno −1); null se non resta niente */
export function addMoments(all: [Moments, 1 | -1][]): Moments | null {
  let S = 0, x = 0, y = 0, r2 = 0;
  for (const [m, k] of all) { const a = k * m.area; S += a; x += a * m.x; y += a * m.y; r2 += a * m.r2; }
  return S > 1e-6 ? { area: S, x: x / S, y: y / S, r2: r2 / S } : null;
}
const weighed = new WeakMap<readonly MRef[], Moments | null>();
/** del pieno di un contorno: un giro dentro un altro è un vuoto, uno dentro un vuoto torna pieno. I giri non devono incrociarsi */
export function momentsOf(refs: readonly MRef[]): Moments | null {
  const old = weighed.get(refs);
  if (old !== undefined) return old;
  const polys = loopsOf(refs, Math.PI / 180), box = polys.map((p) => p.reduce((b, q) => ({ x0: Math.min(b.x0, q.x), y0: Math.min(b.y0, q.y), x1: Math.max(b.x1, q.x), y1: Math.max(b.y1, q.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }));
  const out = addMoments(polys.map((p, i) => {
    const w = { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 };
    const depth = polys.filter((q, j) => j !== i && w.x > box[j]!.x0 && w.x < box[j]!.x1 && w.y > box[j]!.y0 && w.y < box[j]!.y1 && isInside([q], w)).length;
    return [polyMoments(p), depth % 2 ? -1 : 1];
  }));
  weighed.set(refs, out);
  return out;
}
/** il punto è nel pieno della parte: dentro il bordo e fuori dai vuoti */
export function isInside(polys: XY[][], w: XY): boolean {
  let inside = false;
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a.y > w.y !== b.y > w.y && w.x < ((b.x - a.x) * (w.y - a.y)) / (b.y - a.y) + a.x) inside = !inside; }
  return inside;
}
