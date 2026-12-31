/** Urti tra elementi sullo stesso piano, lungo il ciclo. Senza piani assegnati non si calcola niente. */
import { guideOf, isCamBody, type MechDoc, type MLink, type MRef, pointOf, slotOf } from "../model/doc";
import { contourOf, frameOf, hull } from "../model/outline";
import { isInside, outlineOf, parts, type RefShape } from "../model/refs";
import { curves } from "../model/skeleton";
import { type Issue, linkCall } from "./analysis";
import type { Cycle, Sample } from "./cycle";
import { crankAngle } from "./results";

interface XY { x: number; y: number }
/** tratti uno dopo l'altro: x1, y1, x2, y2 */
type Segs = Float64Array;
type Box = [x0: number, y0: number, x1: number, y1: number];
/** sotto questa distanza, in mm, due pezzi si toccano */
export const TOUCHING = 1e-3;
/** posizioni controllate al massimo: nei cicli lunghi se ne salta qualcuna, a passi uguali */
const MOST = 1440;

export interface Clash {
  a: string;
  /** null: lo scheletro */
  b: string | null;
  /** tratti del ciclo in cui si toccano, come indici dei campioni. Se la fine viene prima dell'inizio il tratto passa dalla ripartenza */
  spans: [from: number, to: number][];
  /** distanza minima tra due elementi che non si toccano, e campione in cui cade */
  gap?: { d: number; i: number };
}
export interface Collisions {
  list: Clash[];
  /** coppie sullo stesso piano collegate tra loro: non si controllano */
  joined: [string, string][];
  /** ogni quanti campioni si è controllato */
  stride: number;
}

/** elementi con un piano. Il disco di una camma si disegna a parte e non conta */
export const planed = (d: MechDoc): MLink[] => d.links.filter((l) => l.plane && !isCamBody(d, l));
/** due elementi uniti da un punto, da un perno in un'asola o da uno stesso albero si sovrappongono sempre vicino al collegamento */
function linked(d: MechDoc, a: MLink, b: MLink): boolean {
  if (a.points.some((p) => b.points.includes(p)) || (a.shaft && a.shaft === b.shaft)) return true;
  const rides = (x: MLink, y: MLink) => x.points.some((p) => { const g = guideOf(d, p)?.on; return !!g && (g.type === "link" ? g.link === y.id : g.type === "slot" && slotOf(d, g.slot)?.link === y.id); });
  return rides(a, b) || rides(b, a);
}
/** coppie di elementi sullo stesso piano */
function pairs(d: MechDoc): { free: [MLink, MLink][]; joined: [string, string][] } {
  const all = planed(d), free: [MLink, MLink][] = [], joined: [string, string][] = [], still = (l: MLink) => l.points.every((p) => pointOf(d, p)!.kind === "ground");
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (a.plane === b.plane && !(still(a) && still(b))) { if (linked(d, a, b)) joined.push([a.id, b.id]); else free.push([a, b]); } });
  return { free, joined };
}
/** c'è qualcosa da controllare */
export const hasPlanes = (d: MechDoc): boolean => d.links.some((l) => l.plane);

function flat(refs: readonly RefShape[]): Segs {
  const out: number[] = [];
  for (const r of refs) {
    const p = parts(r);
    for (const { a, b } of p.lines) out.push(a.x, a.y, b.x, b.y);
    for (const q of p.arcs) {
      const n = Math.max(1, Math.ceil(q.sweep / (Math.PI / 36) - 1e-9)), at = (i: number) => q.from + (q.sweep * i) / n;
      for (let i = 0; i < n; i++) out.push(q.c.x + q.r * Math.cos(at(i)), q.c.y + q.r * Math.sin(at(i)), q.c.x + q.r * Math.cos(at(i + 1)), q.c.y + q.r * Math.sin(at(i + 1)));
    }
  }
  return Float64Array.from(out);
}
const loop = (p: readonly XY[]) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length]!; return [a.x, a.y, b.x, b.y]; });

interface Shape { l: MLink; /** nel riferimento dell'elemento */ segs: Segs; polys: XY[][]; /** un punto per ogni giro: se è dentro l'altro pezzo, il giro lo è tutto */ seeds: XY[] }
/** forma di un elemento: il contorno, o senza contorno l'asta sottile o il poligono tra i suoi punti */
function shapeOf(d: MechDoc, l: MLink): Shape {
  const refs = contourOf(d, l) as readonly MRef[] | null;
  let polys = refs ? outlineOf(refs).polys : [], segs: Segs;
  if (refs) segs = polys.length ? Float64Array.from(polys.flatMap(loop)) : flat(refs);
  else {
    const { o, turn } = frameOf(d, l), cs = Math.cos(turn), sn = Math.sin(turn);
    const h = hull(l.points.map((id) => { const p = pointOf(d, id)!, x = p.x - o.x, y = p.y - o.y; return { x: x * cs + y * sn, y: y * cs - x * sn }; }));
    polys = h.length > 2 ? [h] : [];
    segs = Float64Array.from(h.length > 2 ? loop(h) : [h[0]!.x, h[0]!.y, h[h.length - 1]!.x, h[h.length - 1]!.y]);
  }
  return { l, segs, polys, seeds: polys.length ? polys.map((p) => p[0]!) : segs.length ? [{ x: segs[0]!, y: segs[1]! }] : [] };
}
interface Place { x: number; y: number; cs: number; sn: number }
function placeOf(l: MLink, c: Cycle, s: Sample): Place {
  const i = c.index.get(l.points[0]!)! * 2, j = c.index.get(l.points[1]!)! * 2, x = s.q[i]!, y = s.q[i + 1]!, t = Math.atan2(s.q[j + 1]! - y, s.q[j]! - x) - ((l.sketch?.turn ?? 0) * Math.PI) / 180;
  return { x, y, cs: Math.cos(t), sn: Math.sin(t) };
}
const out = (p: Place, q: XY): XY => ({ x: p.x + p.cs * q.x - p.sn * q.y, y: p.y + p.sn * q.x + p.cs * q.y });
const into = (p: Place, q: XY): XY => ({ x: (q.x - p.x) * p.cs + (q.y - p.y) * p.sn, y: (q.y - p.y) * p.cs - (q.x - p.x) * p.sn });
function moved(s: Segs, p: Place): Segs {
  const r = new Float64Array(s.length);
  for (let i = 0; i < s.length; i += 2) { r[i] = p.x + p.cs * s[i]! - p.sn * s[i + 1]!; r[i + 1] = p.y + p.sn * s[i]! + p.cs * s[i + 1]!; }
  return r;
}
function boxOf(s: Segs): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.length; i += 2) { b[0] = Math.min(b[0], s[i]!); b[1] = Math.min(b[1], s[i + 1]!); b[2] = Math.max(b[2], s[i]!); b[3] = Math.max(b[3], s[i + 1]!); }
  return b;
}
/** distanza tra due riquadri; 0 se si sovrappongono */
const apart = (a: Box, b: Box) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

function toSeg(px: number, py: number, s: Segs, j: number): number {
  const x = s[j]!, y = s[j + 1]!, dx = s[j + 2]! - x, dy = s[j + 3]! - y, t = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x + t * dx - px, y + t * dy - py);
}
/** distanza tra il tratto `i` di `a` e il tratto `j` di `b`; 0 se si incrociano */
function between(a: Segs, i: number, b: Segs, j: number): number {
  const side = (s: Segs, k: number, x: number, y: number) => (s[k + 2]! - s[k]!) * (y - s[k + 1]!) - (s[k + 3]! - s[k + 1]!) * (x - s[k]!);
  if (side(a, i, b[j]!, b[j + 1]!) * side(a, i, b[j + 2]!, b[j + 3]!) < 0 && side(b, j, a[i]!, a[i + 1]!) * side(b, j, a[i + 2]!, a[i + 3]!) < 0) return 0;
  return Math.min(toSeg(a[i]!, a[i + 1]!, b, j), toSeg(a[i + 2]!, a[i + 3]!, b, j), toSeg(b[j]!, b[j + 1]!, a, i), toSeg(b[j + 2]!, b[j + 3]!, a, i));
}
/** distanza minima tra due gruppi di tratti, se è sotto `limit`; altrimenti `limit` */
function distance(a: Segs, b: Segs, bb: Box, limit: number): number {
  let best = limit;
  for (let i = 0; i < a.length && best > TOUCHING; i += 4) {
    const x0 = Math.min(a[i]!, a[i + 2]!), x1 = Math.max(a[i]!, a[i + 2]!), y0 = Math.min(a[i + 1]!, a[i + 3]!), y1 = Math.max(a[i + 1]!, a[i + 3]!);
    if (x0 - best > bb[2] || x1 + best < bb[0] || y0 - best > bb[3] || y1 + best < bb[1]) continue;
    for (let j = 0; j < b.length; j += 4) {
      if ((b[j]! > x1 + best && b[j + 2]! > x1 + best) || (b[j]! < x0 - best && b[j + 2]! < x0 - best) || (b[j + 1]! > y1 + best && b[j + 3]! > y1 + best) || (b[j + 1]! < y0 - best && b[j + 3]! < y0 - best)) continue;
      best = Math.min(best, between(a, i, b, j));
    }
  }
  return best;
}
/** toglie dai tratti quello che sta entro `r` da `p` */
function cut(s: Segs, p: XY, r: number): Segs {
  const o: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const [x, y, X, Y] = [s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!], dx = X - x, dy = Y - y, A = dx * dx + dy * dy, B = (x - p.x) * dx + (y - p.y) * dy, D = B * B - A * ((x - p.x) ** 2 + (y - p.y) ** 2 - r * r);
    if (A === 0 || D <= 0) { o.push(x, y, X, Y); continue; }
    const t0 = (-B - Math.sqrt(D)) / A, t1 = (-B + Math.sqrt(D)) / A;
    if (t0 >= 1 || t1 <= 0) { o.push(x, y, X, Y); continue; }
    if (t0 > 0) o.push(x, y, x + t0 * dx, y + t0 * dy);
    if (t1 < 1) o.push(x + t1 * dx, y + t1 * dy, X, Y);
  }
  return Float64Array.from(o);
}
/** lo scheletro come ostacolo: linee, archi e geometrie importate, senza gli assi */
export function wallsOf(d: MechDoc): Segs {
  if (!d.skeleton) return new Float64Array();
  const c = curves(d.skeleton);
  return flat([...c.lines.filter((l) => !l.aux).map((l) => ({ l: [l.a.x, l.a.y, l.b.x, l.b.y] })), ...c.arcs.filter((a) => !a.aux).map((a) => ({ a: [a.c.x, a.c.y, a.r, a.from, a.sweep] })), ...(d.skeleton.refs ?? [])]);
}
/** campioni consecutivi in cui c'è contatto. In un ciclo chiuso l'ultimo tratto si unisce al primo */
function spansOf(on: number[], stride: number, last: number, closed: boolean): [number, number][] {
  const r: [number, number][] = [];
  for (const i of on) { const z = r[r.length - 1]; if (z && i - z[1] <= stride) z[1] = i; else r.push([i, i]); }
  if (closed && r.length > 1 && r[0]![0] === 0 && r[r.length - 1]![1] >= last) { r[0] = [r.pop()![0], r[0]![1]]; }
  return r;
}

export function collide(d: MechDoc, c: Cycle): Collisions {
  const n = c.samples.length, stride = Math.max(1, Math.ceil((n - 1) / MOST)), steps: number[] = [];
  for (let i = 0; i < n; i += stride) steps.push(i);
  const { free, joined } = pairs(d), list: Clash[] = [], walls = d.walls ? wallsOf(d) : new Float64Array(), last = steps[steps.length - 1]!;
  const need = new Set([...free.flat(), ...(walls.length ? planed(d) : [])]), track = new Map([...need].map((l) => {
    const shape = shapeOf(d, l);
    return [l.id, { shape, at: steps.map((i) => { const place = placeOf(l, c, c.samples[i]!), segs = moved(shape.segs, place); return { place, segs, box: boxOf(segs) }; }) }] as const;
  }));
  for (const [a, b] of free) {
    const A = track.get(a.id)!, B = track.get(b.id)!, on: number[] = [];
    let gap = { d: Infinity, i: 0 };
    steps.forEach((i, k) => {
      const p = A.at[k]!, q = B.at[k]!, far = apart(p.box, q.box);
      // finché non c'è un urto si cerca la distanza minima; dopo basta sapere se si toccano
      const limit = on.length ? 2 * TOUCHING : gap.d;
      if (far >= limit) return;
      const inside = () => A.shape.seeds.some((s) => isInside(B.shape.polys, into(q.place, out(p.place, s)))) || B.shape.seeds.some((s) => isInside(A.shape.polys, into(p.place, out(q.place, s))));
      const g = distance(p.segs, q.segs, q.box, limit);
      if (g <= TOUCHING || (far === 0 && inside())) on.push(i); else if (g < gap.d) gap = { d: g, i };
    });
    list.push({ a: a.id, b: b.id, spans: spansOf(on, stride, last, c.closed), ...(on.length ? {} : { gap }) });
  }
  if (walls.length) for (const l of planed(d)) {
    if (l.points.every((p) => pointOf(d, p)!.kind === "ground")) continue;
    const T = track.get(l.id)!, on: number[] = [], seg = T.shape.segs;
    // attorno ai propri supporti il pezzo sta per forza sul telaio: lì lo scheletro non conta
    let mine = walls;
    const first = T.at[0]!.place;
    for (const id of l.points) {
      const p = pointOf(d, id)!;
      if (p.kind !== "ground") continue;
      const w = into(first, p);
      let r = Infinity;
      for (let j = 0; j < seg.length; j += 4) r = Math.min(r, toSeg(w.x, w.y, seg, j));
      mine = cut(mine, p, Math.max(1, 1.5 * r));
    }
    // solo quello che il pezzo può raggiungere
    const reach = T.at.reduce<Box>((b, x) => [Math.min(b[0], x.box[0]), Math.min(b[1], x.box[1]), Math.max(b[2], x.box[2]), Math.max(b[3], x.box[3])], [Infinity, Infinity, -Infinity, -Infinity]), kept: number[] = [];
    for (let j = 0; j < mine.length; j += 4) if (apart(boxOf(mine.subarray(j, j + 4)), reach) <= TOUCHING) kept.push(...mine.subarray(j, j + 4));
    const near = Float64Array.from(kept);
    steps.forEach((i, k) => {
      const { place, segs, box } = T.at[k]!;
      if (distance(near, segs, box, 2 * TOUCHING) <= TOUCHING) { on.push(i); return; }
      if (T.shape.polys.length) for (let j = 0; j < near.length; j += 4) {
        const x = near[j]!, y = near[j + 1]!;
        if (x > box[0] && x < box[2] && y > box[1] && y < box[3] && isInside(T.shape.polys, into(place, { x, y }))) { on.push(i); return; }
      }
    });
    list.push({ a: l.id, b: null, spans: spansOf(on, stride, last, c.closed) });
  }
  return { list, joined, stride };
}
/** elementi che si toccano nel campione `i` */
export function clashAt(x: Collisions, i: number): Set<string> {
  const s = new Set<string>(), half = x.stride / 2;
  for (const c of x.list) if (c.spans.some(([p, q]) => (p <= q ? i >= p - half && i <= q + half : i >= p - half || i <= q + half))) { s.add(c.a); if (c.b) s.add(c.b); }
  return s;
}
/** tratti in cui si toccano, a parole */
export function spanText(d: MechDoc, c: Cycle, x: Clash, stride = 1): string {
  const n = (v: number, k: number) => String(+v.toFixed(k)).replace(".", ",").replace("-", "\u2212"), at = (i: number) => { const s = c.samples[i]!; return c.byAngle ? `${n(crankAngle(d, s.angle), 0)}°` : `${n(s.t, 2)} s`; };
  const last = c.samples.length - 1;
  if (x.spans.length === 1 && x.spans[0]![0] === 0 && x.spans[0]![1] + stride > last) return "in tutto il ciclo";
  const say = x.spans.slice(0, 3).map(([p, q]) => (p === q ? `a ${at(p)}` : `da ${at(p)} a ${at(q)}`));
  return say.join(", ") + (x.spans.length > 3 ? ` e altre ${x.spans.length - 3} volte` : "");
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** nome della coppia: «Asta A–B e asta C–D» */
export function clashName(d: MechDoc, a: string, b: string | null): string {
  const of = (id: string) => linkCall(d, d.links.find((l) => l.id === id)!);
  return `${cap(of(a))} e ${b ? of(b) : "scheletro"}`;
}
export const checkCollisions = (d: MechDoc, c: Cycle, x: Collisions): Issue[] => x.list.filter((k) => k.spans.length)
  .map((k) => ({ level: "warning", text: `${clashName(d, k.a, k.b)} si urtano ${spanText(d, c, k, x.stride)}.`, ids: k.b ? [k.a, k.b] : [k.a] }));
