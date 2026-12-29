/** Scheletro di riferimento visto dal foglio: punti notevoli e curve a cui si agganciano gli elementi. */
import type { MSketch } from "./doc";
import { boxes, keyPoints, near, parts } from "./refs";

interface XY { x: number; y: number }
export interface SkelArc { id: string; c: XY; r: number; from: number; sweep: number; aux: boolean }
export interface SkelLine { id: string; a: XY; b: XY; aux: boolean }

const TAU = 2 * Math.PI, turn = (t: number) => ((t % TAU) + TAU) % TAU;
/** linee e archi con le coordinate; una circonferenza è un arco di un giro intero */
export function curves(k: MSketch): { lines: SkelLine[]; arcs: SkelArc[] } {
  const p = new Map(k.nodes.map((n) => [n.id, n])), at = (id: string): XY => { const n = p.get(id)!; return { x: n.x, y: n.y }; };
  return {
    lines: k.lines.map((l) => ({ id: l.id, a: at(l.a), b: at(l.b), aux: !!l.aux })),
    arcs: [...k.circles.map((c) => ({ id: c.id, c: at(c.c), r: c.r, from: 0, sweep: TAU, aux: !!c.aux })), ...k.arcs.map((q) => {
      const c = at(q.c), a = at(q.a), b = at(q.b), from = Math.atan2(a.y - c.y, a.x - c.x);
      return { id: q.id, c, r: Math.hypot(a.x - c.x, a.y - c.y), from, sweep: turn(Math.atan2(b.y - c.y, b.x - c.x) - from), aux: !!q.aux };
    })],
  };
}
/** la direzione `t` cade dentro l'arco */
export const within = (a: SkelArc, t: number, tol = 1e-6) => a.sweep >= TAU - 1e-9 || turn(t - a.from + tol) <= a.sweep + 2 * tol;
export const onArc = (a: SkelArc, t: number): XY => ({ x: a.c.x + a.r * Math.cos(t), y: a.c.y + a.r * Math.sin(t) });
export function nearestOnLine(l: { a: XY; b: XY }, p: XY): XY {
  const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, t = Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { x: l.a.x + t * dx, y: l.a.y + t * dy };
}
export function nearestOnArc(a: SkelArc, p: XY): XY {
  const t = Math.atan2(p.y - a.c.y, p.x - a.c.x);
  if (within(a, t)) return onArc(a, t);
  const [s, e] = [onArc(a, a.from), onArc(a, a.from + a.sweep)];
  return Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(p.x - e.x, p.y - e.y) ? s : e;
}

/** incroci tra linee, archi e circonferenze */
function crossings(lines: SkelLine[], arcs: SkelArc[]): XY[] {
  const out: XY[] = [], e = 1e-9;
  lines.forEach((l, i) => {
    const ux = l.b.x - l.a.x, uy = l.b.y - l.a.y, L = Math.hypot(ux, uy) || 1;
    for (const m of lines.slice(i + 1)) {
      const wx = m.b.x - m.a.x, wy = m.b.y - m.a.y, d = ux * wy - uy * wx;
      if (Math.abs(d) < e * L * Math.hypot(wx, wy)) continue;
      const t = ((m.a.x - l.a.x) * wy - (m.a.y - l.a.y) * wx) / d, s = ((m.a.x - l.a.x) * uy - (m.a.y - l.a.y) * ux) / d;
      if (t > -e && t < 1 + e && s > -e && s < 1 + e) out.push({ x: l.a.x + t * ux, y: l.a.y + t * uy });
    }
    for (const c of arcs) {
      const h = ((c.c.x - l.a.x) * ux + (c.c.y - l.a.y) * uy) / (L * L), px = l.a.x + h * ux, py = l.a.y + h * uy, q = c.r * c.r - (px - c.c.x) ** 2 - (py - c.c.y) ** 2;
      if (q < -1e-6 * c.r * c.r) continue;
      for (const g of [1, -1]) {
        const t = h + (g * Math.sqrt(Math.max(0, q))) / L, p = { x: l.a.x + t * ux, y: l.a.y + t * uy };
        if (t > -e && t < 1 + e && within(c, Math.atan2(p.y - c.c.y, p.x - c.c.x))) out.push(p);
      }
    }
  });
  arcs.forEach((a, i) => {
    for (const b of arcs.slice(i + 1)) {
      const dx = b.c.x - a.c.x, dy = b.c.y - a.c.y, d = Math.hypot(dx, dy);
      if (d < 1e-9 || d > (a.r + b.r) * (1 + 1e-9) || d < Math.abs(a.r - b.r) * (1 - 1e-9)) continue;
      const h = (d * d + a.r * a.r - b.r * b.r) / (2 * d), w = Math.sqrt(Math.max(0, a.r * a.r - h * h));
      for (const g of [1, -1]) {
        const p = { x: a.c.x + (dx * h - g * dy * w) / d, y: a.c.y + (dy * h + g * dx * w) / d };
        if (within(a, Math.atan2(p.y - a.c.y, p.x - a.c.x)) && within(b, Math.atan2(p.y - b.c.y, p.x - b.c.x))) out.push(p);
      }
    }
  });
  return out;
}
interface Features { lines: SkelLine[]; arcs: SkelArc[]; points: XY[] }
const cache = new WeakMap<MSketch, Features>();
/** estremi, centri, punti, punti medi delle linee, quadranti delle circonferenze e incroci */
export function features(k: MSketch): Features {
  let f = cache.get(k);
  if (!f) {
    const { lines, arcs } = curves(k);
    f = { lines, arcs, points: [...k.nodes.map((n) => ({ x: n.x, y: n.y })), ...lines.map((l) => ({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 })),
      ...arcs.flatMap((a) => [0, 1, 2, 3].map((i) => (i * Math.PI) / 2).filter((t) => within(a, t)).map((t) => onArc(a, t))), ...crossings(lines, arcs)] };
    cache.set(k, f);
  }
  return f;
}
/** geometrie importate vicine a un punto, con i loro punti notevoli e gli incroci tra loro e con quelle disegnate: con migliaia di geometrie non si calcolano tutti */
export function importedNear(k: MSketch, f: Features, w: XY, d: number): Features {
  const list = near(k.refs, w, d), out: Features = { lines: [], arcs: [], points: [] };
  if (!list.length) return out;
  const touches = (l: { a: XY; b: XY }) => { const q = nearestOnLine(l, w); return Math.hypot(q.x - w.x, q.y - w.y) < d; };
  for (const r of list) {
    const p = parts(r);
    out.points.push(...keyPoints(r));
    for (const l of p.lines) if (touches(l)) out.lines.push({ id: r.id, ...l, aux: false });
    for (const a of p.arcs) out.arcs.push({ id: r.id, ...a, aux: false });
  }
  out.points.push(...crossings([...out.lines, ...f.lines.filter(touches)], [...out.arcs, ...f.arcs]).filter((p) => Math.hypot(p.x - w.x, p.y - w.y) < d));
  return out;
}
export interface Snap { p: XY; kind: "point" | "curve" }
/** aggancio più vicino: prima i punti entro `tp`, poi le curve entro `tc` */
export function snapTo(k: MSketch, w: XY, tp: number, tc: number): Snap | null {
  const f = features(k), r = importedNear(k, f, w, Math.max(tp, tc));
  const best = (list: XY[], max: number) => { let out: XY | null = null, d = max; for (const p of list) { const e = Math.hypot(p.x - w.x, p.y - w.y); if (e < d) { d = e; out = p; } } return out; };
  const p = best([...f.points, ...r.points], tp);
  if (p) return { p, kind: "point" };
  const c = best([...f.lines, ...r.lines].map((l) => nearestOnLine(l, w)).concat([...f.arcs, ...r.arcs].map((a) => nearestOnArc(a, w))), tc);
  return c && { p: c, kind: "curve" };
}
/** direzione in gradi della linea che passa per il punto, tra −90° e 90°; null se non ce n'è */
export function lineAngleAt(k: MSketch, p: XY): number | null {
  const f = features(k), l = [...f.lines, ...importedNear(k, f, p, 1e-3).lines].find((x) => { const q = nearestOnLine(x, p); return Math.hypot(q.x - p.x, q.y - p.y) < 1e-6; });
  if (!l) return null;
  const t = (Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x) * 180) / Math.PI;
  return t > 90 ? t - 180 : t <= -90 ? t + 180 : t;
}
/** ingombro, con circonferenze e archi */
export const skeletonExtent = (k: MSketch): XY[] => { const f = features(k); return [...k.nodes.map((n) => ({ x: n.x, y: n.y })), ...f.points.slice(k.nodes.length + k.lines.length), ...(k.refs ? boxes(k.refs).flatMap((b) => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]) : [])]; };
