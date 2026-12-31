/**
 * Quadrilateri che portano un pezzo in tre posizioni date (generazione di corpo rigido).
 * Un attacco scelto sul pezzo occupa tre punti del foglio: il supporto della sua asta è il centro della circonferenza che
 * ci passa. Si provano molte coppie di attacchi e si tengono quelle che si muovono davvero dalla prima alla terza posizione,
 * passando per la seconda, senza smontarsi e senza punti morti.
 */
import { addLink, addPoint, emptyDoc, type MechDoc } from "../model/doc";
import type { XY } from "./synthesis";

/** posizione del pezzo: il suo punto A e la direzione verso B, rad */
export interface Pose { x: number; y: number; a: number }
export interface Zone { x0: number; y0: number; x1: number; y1: number }
export interface PoseSolution {
  doc: MechDoc;
  /** `hinge`: le tre posizioni sono una rotazione attorno a un punto fisso, basta una cerniera */
  kind: "fourbar" | "hinge";
  /** angolo di trasmissione più sfavorevole lungo la corsa, gradi */
  mu: number;
  /** rotazione dell'asta mossa dal motore, gradi */
  turn: number;
}
const TAU = 2 * Math.PI, deg = (r: number) => (r * 180) / Math.PI;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
/** punto del pezzo (u lungo A→B, v di lato) nella posizione `p` */
export const place = (p: Pose, u: number, v: number): XY => ({ x: p.x + u * Math.cos(p.a) - v * Math.sin(p.a), y: p.y + u * Math.sin(p.a) + v * Math.cos(p.a) });
/** centro della circonferenza per tre punti; null se sono allineati o coincidono */
export function center(a: XY, b: XY, c: XY): XY | null {
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, d = 2 * (bx * cy - by * cx), B = bx * bx + by * by, C = cx * cx + cy * cy;
  if (Math.abs(d) < 1e-9 * Math.max(B, C, 1e-9)) return null;
  return { x: a.x + (cy * B - by * C) / d, y: a.y + (bx * C - cx * B) / d };
}

/** un'asta possibile: attacco sul pezzo, supporto, e gli angoli dell'asta nelle tre posizioni */
interface Rod { u: number; v: number; at: [XY, XY, XY]; o: XY; r: number; th: number }
/** rotazione con segno che porta l'asta da 1 a 3 passando per 2, nel verso `way`; null se fa più di un giro */
function sweep(r: Rod, way: 1 | -1): number | null {
  const t = r.at.map((p) => Math.atan2(p.y - r.o.y, p.x - r.o.x)), s = wrap(way * (t[1]! - t[0]!)) + wrap(way * (t[2]! - t[1]!));
  return s < TAU - 1e-6 ? way * s : null;
}
const side = (d: XY, m: XY, n: XY) => (n.x - m.x) * (d.y - m.y) - (n.y - m.y) * (d.x - m.x);
/** angolo di trasmissione peggiore (gradi) con l'asta `d` mossa e `f` trascinata, per la rotazione `s`; null se non ci arriva */
export function worst(d: Rod, f: Rod, s: number): number | null {
  // la biella deve restare sempre dalla stessa parte: altrimenti le posizioni si raggiungono solo smontando e rimontando
  const k = d.at.map((m, i) => Math.sign(side(f.o, m, f.at[i]!)));
  if (!k[0] || k[0] !== k[1] || k[0] !== k[2]) return null;
  const c = Math.hypot(d.at[0].x - f.at[0].x, d.at[0].y - f.at[0].y), gx = f.o.x - d.o.x, gy = f.o.y - d.o.y, g = Math.hypot(gx, gy), way = Math.sign(s);
  const cosAt = (t: number) => (c * c + f.r * f.r - (d.r * d.r + g * g - 2 * d.r * g * Math.cos(t))) / (2 * c * f.r);
  // la distanza tra l'attacco mosso e il supporto dell'altra asta ha gli estremi agli estremi della corsa, o in linea con il telaio
  const from = d.th - Math.atan2(gy, gx), ends = [from, from + s];
  for (const x of [0, Math.PI]) if (wrap(way * (x - from)) < Math.abs(s)) ends.push(x);
  let w = 90;
  for (const t of ends) { const q = cosAt(t); if (Math.abs(q) >= 1) return null; const mu = deg(Math.acos(q)); w = Math.min(w, mu, 180 - mu); }
  return w;
}

/** angolo di trasmissione sotto cui un quadrilatero spinge male, gradi. Si propone solo se non c'è di meglio, fino a `POOR_MU` */
export const GOOD_MU = 30, POOR_MU = 12;
export interface PoseOptions {
  /** quanto lontano dal pezzo possono stare gli attacchi, mm */
  reach: number;
  /** dove possono stare i supporti; senza, attorno alle posizioni */
  zone?: Zone;
  /** angolo di trasmissione minimo accettato, gradi */
  least?: number;
}
/** poli delle rotazioni tra le posizioni: se coincidono basta una cerniera */
function pole(p: Pose, q: Pose): XY | null {
  const h = Math.tan((q.a - p.a) / 2);
  if (Math.abs(h) < 1e-4) return null;
  return { x: (p.x + q.x) / 2 - (q.y - p.y) / (2 * h), y: (p.y + q.y) / 2 + (q.x - p.x) / (2 * h) };
}
const inside = (z: Zone, p: XY) => p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1;
/** senza una zona scelta i supporti stanno entro una lunghezza del pezzo dal suo ingombro */
export function defaultZone(poses: Pose[], length: number): Zone {
  const p = poses.flatMap((q) => [place(q, 0, 0), place(q, length, 0)]), xs = p.map((q) => q.x), ys = p.map((q) => q.y);
  return { x0: Math.min(...xs) - length, x1: Math.max(...xs) + length, y0: Math.min(...ys) - length, y1: Math.max(...ys) + length };
}

function motor(doc: MechDoc, pivot: string, link: string, turn: number) {
  doc.motors.push({ id: "m1", pivot, link, rpm: 10, swing: { angle: Math.round(turn * 1000) / 1000, program: { delay: 0, out: 2, hold: 1, back: 2, rest: 1, profile: "cycloidal" } } });
}

/** costo: conta soprattutto come spinge, poi quanto è ingombrante; una corsa di pochi gradi o quasi un giro intero è scomoda da comandare */
function cost(mu: number, turn: number, rods: [Rod, Rod], length: number): number {
  const t = Math.abs(deg(turn)), size = (rods[0].r + rods[1].r + Math.hypot(rods[0].o.x - rods[1].o.x, rods[0].o.y - rods[1].o.y)) / length;
  return (90 - mu) / 60 + 0.18 * size + Math.max(0, 25 - t) / 25 + Math.max(0, t - 150) / 100;
}
interface Found { d: [number, number]; f: [number, number]; mu: number; turn: number; cost: number }

/** cerca i quadrilateri; `tick` lascia respirare la pagina, false interrompe. `why` dice perché non ce ne sono */
export async function fitPoses(poses: [Pose, Pose, Pose], length: number, o: PoseOptions, tick: (f: number) => Promise<boolean>): Promise<{ found: PoseSolution[]; why?: string }> {
  const L = length, zone = o.zone ?? defaultZone(poses, L), least = o.least ?? GOOD_MU, unit = L >= 100 ? 1 : L >= 10 ? 0.1 : 0.01, R = Math.max(o.reach, 0);
  const out: PoseSolution[] = [];
  // una rotazione semplice: il quadrilatero è di troppo
  const poles = [pole(poses[0], poses[1]), pole(poses[1], poses[2]), pole(poses[0], poses[2])];
  if (poles.every((p) => p) && poles.every((p) => Math.hypot(p!.x - poles[0]!.x, p!.y - poles[0]!.y) < 0.005 * L)) {
    const c = poles[0]!, s = [1, -1].map((w) => w * (wrap(w * (poses[1].a - poses[0].a)) + wrap(w * (poses[2].a - poses[1].a)))).find((x) => Math.abs(x) < TAU - 1e-6);
    if (s !== undefined && inside(zone, c)) {
      const d = emptyDoc(), O = addPoint(d, c.x, c.y, "ground"), A = addPoint(d, poses[0].x, poses[0].y), e = place(poses[0], L, 0), B = addPoint(d, e.x, e.y);
      const pins = [A, B].filter((p) => Math.hypot(p.x - O.x, p.y - O.y) > 1e-6 * L);
      if (pins.length < 2) d.points = d.points.filter((p) => p === O || pins.includes(p));
      motor(d, O.id, addLink(d, [O.id, ...pins.map((p) => p.id)]).id, deg(s));
      out.push({ doc: d, kind: "hinge", mu: 90, turn: deg(s) });
    }
  }
  const rod = (u: number, v: number): Rod | null => {
    if (Math.hypot(u - Math.max(0, Math.min(L, u)), v) > R + 1e-9) return null;
    const at = poses.map((p) => place(p, u, v)) as [XY, XY, XY], c = center(...at);
    if (!c || !inside(zone, c)) return null;
    const r = Math.hypot(at[0].x - c.x, at[0].y - c.y);
    return r < 0.1 * L || r > 4 * L ? null : { u, v, at, o: c, r, th: Math.atan2(at[0].y - c.y, at[0].x - c.x) };
  };
  const pair = (d: Rod, f: Rod): Found | null => {
    if (Math.hypot(d.u - f.u, d.v - f.v) < 0.15 * L || Math.hypot(d.o.x - f.o.x, d.o.y - f.o.y) < 0.1 * L) return null;
    let b: Found | null = null;
    for (const way of [1, -1] as const) {
      const s = sweep(d, way);
      if (s === null) continue;
      const mu = worst(d, f, s);
      if (mu === null || mu < least) continue;
      const k = cost(mu, s, [d, f], L);
      if (!b || k < b.cost) b = { d: [d.u, d.v], f: [f.u, f.v], mu, turn: s, cost: k };
    }
    return b;
  };
  // griglia di attacchi, con un passo che ne lascia un migliaio
  const step = Math.max(Math.sqrt(((L + 2 * R) * 2 * R) / 1200), L / 60), rods: Rod[] = [];
  let tried = 0;
  for (let u = -Math.floor(R / step) * step; u <= L + R + 1e-9; u += step) for (let v = -Math.floor(R / step) * step; v <= R + 1e-9; v += step) { tried++; const r = rod(u, v); if (r) rods.push(r); }
  // e il contrario: scelto il supporto, l'attacco è il centro delle tre posizioni che il supporto ha visto dal pezzo. Con una zona piccola la griglia di prima ci cade di rado
  const w = zone.x1 - zone.x0, h = zone.y1 - zone.y0, gs = Math.max(Math.sqrt((w * h) / 1200), w / 200, h / 200, 1e-6 * L);
  for (let x = zone.x0 + gs / 2; x < zone.x1; x += gs) for (let y = zone.y0 + gs / 2; y < zone.y1; y += gs) {
    const m = center(...(poses.map((p) => ({ x: (x - p.x) * Math.cos(p.a) + (y - p.y) * Math.sin(p.a), y: (y - p.y) * Math.cos(p.a) - (x - p.x) * Math.sin(p.a) })) as [XY, XY, XY])), r = m && rod(m.x, m.y);
    if (r) rods.push(r);
  }
  let best: Found[] = [];
  for (let i = 0; i < rods.length; i++) {
    for (let j = 0; j < rods.length; j++) if (i !== j) { const p = pair(rods[i]!, rods[j]!); if (p) best.push(p); }
    if (best.length > 4000) best = best.sort((a, b) => a.cost - b.cost).slice(0, 2000);
    if (i % 25 === 24 && !(await tick((0.8 * i) / rods.length))) return { found: [] };
  }
  best.sort((a, b) => a.cost - b.cost);
  // soluzioni davvero diverse: scambiare le due aste non basta
  const gap = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]), apart = (a: Found, b: Found) => Math.min(Math.max(gap(a.d, b.d), gap(a.f, b.f)), Math.max(gap(a.d, b.f), gap(a.f, b.d))) > 0.3 * L;
  const kept: Found[] = [], fine = (x: number) => Math.round(x / unit) * unit;
  for (const b of best) {
    if (kept.length === 6) break;
    if (!kept.every((k) => apart(k, b))) continue;
    let now = b;
    for (let h = step / 2; h > unit; h /= 2) for (let k = 0; k < 8; k++) {
      const t = [0, 1, 2, 3].map((x) => (x === k >> 1 ? (k & 1 ? h : -h) : 0)), d = rod(now.d[0] + t[0]!, now.d[1] + t[1]!), f = rod(now.f[0] + t[2]!, now.f[1] + t[3]!), p = d && f && pair(d, f);
      if (p && p.cost < now.cost) now = p;
    }
    // attacchi a misure tonde, se vanno ancora bene: i supporti restano dove servono
    const d = rod(fine(now.d[0]), fine(now.d[1])), f = rod(fine(now.f[0]), fine(now.f[1])), p = d && f && pair(d, f);
    if (p) now = p;
    if (kept.every((k) => apart(k, now))) kept.push(now);
  }
  kept.sort((a, b) => a.cost - b.cost);
  for (const k of kept) {
    const a = rod(...k.d)!, b = rod(...k.f)!, d = emptyDoc(), O = addPoint(d, a.o.x, a.o.y, "ground"), M = addPoint(d, a.at[0].x, a.at[0].y), N = addPoint(d, b.at[0].x, b.at[0].y), Q = addPoint(d, b.o.x, b.o.y, "ground");
    const ends = [place(poses[0], 0, 0), place(poses[0], L, 0)].filter((p) => [M, N].every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 1e-6 * L)).map((p) => addPoint(d, p.x, p.y).id);
    const l = addLink(d, [O.id, M.id]); addLink(d, [M.id, N.id, ...ends]); addLink(d, [Q.id, N.id]);
    motor(d, O.id, l.id, deg(k.turn));
    out.push({ doc: d, kind: "fourbar", mu: k.mu, turn: deg(k.turn) });
  }
  if (!out.length && rods.length && least > POOR_MU) return fitPoses(poses, length, { ...o, least: POOR_MU }, tick);
  await tick(1);
  const why = out.length ? undefined : !rods.length ? (tried ? "nessun supporto cade dove è permesso. Allarga la zona dei supporti o la distanza degli attacchi" : "la distanza degli attacchi è troppo piccola") : "in tutti i quadrilateri provati il pezzo si blocca o andrebbe smontato lungo la corsa. Sposta un po' la posizione 2, o allarga la zona dei supporti";
  return { found: out, ...(why ? { why } : {}) };
}
