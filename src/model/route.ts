/**
 * Percorso di una traiettoria scritta a tabella: i punti danno la forma, la legge dice quanti millimetri si sono percorsi.
 * Qui c'è solo la geometria: `geoOf` dà posizione, direzione e curvatura a una certa distanza dalla partenza.
 */
import { envOf, rest, blend, settleTable, type TablePlan } from "./table";

interface Pt { x: number; y: number }
export interface Route {
  /** punti dopo la partenza, che è la posizione disegnata: spostamenti in mm da lì */
  points: Pt[];
  /** raggio minimo con cui si arrotondano gli angoli, mm. Zero: spigoli vivi, dove bisogna fermarsi */
  r: number;
  /** curva morbida per i punti invece di tratti dritti */
  curve?: true;
  /** non si richiude: si va fino all'ultimo punto e si torna per la stessa strada */
  open?: true;
}
export const MAX_POINTS = 25;
/** nome di un punto del percorso; P0 è la partenza. Le lettere sono già dei punti del meccanismo */
export const spotName = (i: number) => `P${i}`;
export interface Spot { x: number; y: number; /** direzione */ tx: number; ty: number; /** curvatura, 1/mm, verso l'interno della curva */ kx: number; ky: number }
export interface Geo {
  L: number;
  /** distanza dalla partenza di ogni punto, la partenza per prima. Di un angolo arrotondato è il mezzo della curva */
  nodes: number[];
  /** punti in cui la direzione cambia di colpo */
  sharp: number[];
  /** raggio ottenuto in ogni angolo arrotondato */
  radius: Map<number, number>;
  /** tratti curvi degli angoli, mm lungo il percorso */
  bends: [number, number][];
  at: (s: number) => Spot;
}
type Six = [number, number, number, number, number, number];
interface Bit { s0: number; L: number; at: (s: number) => Spot }

const GX = [0, 0.5384693101056831, 0.906179845938664], GW = [0.5688888888888889, 0.47862867049936647, 0.23692688505618908];
/** tratto di curva misurato in millimetri: `f` ne dà posizione e derivate, `u` va da 0 a `U` */
function measured(f: (u: number) => Six, U: number): (s0: number) => Bit {
  const N = 24, h = U / N, speed = (u: number) => { const d = f(u); return Math.hypot(d[2], d[3]); };
  const len = (a: number, b: number) => { const m = (a + b) / 2, w = (b - a) / 2; return w * GX.reduce((t, x, i) => t + GW[i]! * (x ? speed(m - w * x) + speed(m + w * x) : speed(m)), 0); };
  const sum = [0];
  for (let i = 0; i < N; i++) sum.push(sum[i]! + len(i * h, (i + 1) * h));
  const L = sum[N]!;
  return (s0) => ({ s0, L, at: (s) => {
    let i = 0;
    while (i < N - 1 && s > sum[i + 1]!) i++;
    const a = i * h, left = s - sum[i]!;
    let u = a + (h * left) / (sum[i + 1]! - sum[i]! || 1);
    for (let k = 0; k < 5; k++) { const e = (len(a, u) - left) / (speed(u) || 1); u = Math.max(0, Math.min(U, u - e)); if (Math.abs(e) < 1e-12 * U) break; }
    const [x, y, dx, dy, ax, ay] = f(u), v = Math.hypot(dx, dy) || 1e-9, tx = dx / v, ty = dy / v, along = ax * tx + ay * ty;
    return { x, y, tx, ty, kx: (ax - along * tx) / v ** 2, ky: (ay - along * ty) / v ** 2 };
  } });
}
const line = (a: Pt, b: Pt) => (s0: number): Bit => { const L = Math.hypot(b.x - a.x, b.y - a.y), tx = (b.x - a.x) / L, ty = (b.y - a.y) / L; return { s0, L, at: (s) => ({ x: a.x + tx * s, y: a.y + ty * s, tx, ty, kx: 0, ky: 0 }) }; };
/** angolo arrotondato che comincia e finisce a distanza `d` dallo spigolo. La curvatura parte da zero: l'accelerazione non salta */
function corner(c: Pt, a: Pt, b: Pt, d: number): (u: number) => Six {
  const on = (t: Pt, k: number): Pt => ({ x: c.x + t.x * d * k, y: c.y + t.y * d * k }), q = [on(a, -1), on(a, -0.7), on(a, -0.4), on(b, 0.4), on(b, 0.7), on(b, 1)];
  const bez = (p: Pt[], u: number): Pt => { let l = p; while (l.length > 1) l = l.slice(1).map((z, i) => ({ x: l[i]!.x + (z.x - l[i]!.x) * u, y: l[i]!.y + (z.y - l[i]!.y) * u })); return l[0]!; };
  const diff = (p: Pt[]) => p.slice(1).map((z, i) => ({ x: (z.x - p[i]!.x) * (p.length - 1), y: (z.y - p[i]!.y) * (p.length - 1) })), q1 = diff(q), q2 = diff(q1);
  return (u) => { const p = bez(q, u), v = bez(q1, u), w = bez(q2, u); return [p.x, p.y, v.x, v.y, w.x, w.y]; };
}
/** raggio minimo di un angolo arrotondato con distanza 1 */
function unitRadius(a: Pt, b: Pt): number {
  const bit = measured(corner({ x: 0, y: 0 }, a, b, 1), 1)(0);
  let k = 0;
  for (let i = 0; i <= 40; i++) { const p = bit.at((bit.L * i) / 40); k = Math.max(k, Math.hypot(p.kx, p.ky)); }
  return 1 / Math.max(k, 1e-9);
}
/** curva per tutti i punti, con curvatura continua: polinomi di terzo grado */
function spline(p: Pt[], open: boolean): ((u: number) => Six)[] & { U: number[] } {
  const n = p.length, m = open ? n - 1 : n, h = Array.from({ length: m }, (_, i) => Math.sqrt(Math.hypot(p[(i + 1) % n]!.x - p[i]!.x, p[(i + 1) % n]!.y - p[i]!.y)));
  const solve = (c: "x" | "y") => {
    const M = p.map((_, i) => {
      const r = new Array<number>(n + 1).fill(0);
      if (open && (!i || i === n - 1)) { r[i] = 1; return r; }
      const a = h[(i + m - 1) % m]!, b = h[i]!, A = (i + n - 1) % n, B = (i + 1) % n;
      r[A]! += a; r[i]! += 2 * (a + b); r[B]! += b; r[n] = 6 * ((p[B]![c] - p[i]![c]) / b - (p[i]![c] - p[A]![c]) / a);
      return r;
    });
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const k = M[j]![i]! / M[i]![i]!; if (k) for (let q = i; q <= n; q++) M[j]![q]! -= k * M[i]![q]!; }
    return M.map((r, i) => r[n]! / r[i]!);
  };
  const ax = solve("x"), ay = solve("y");
  return Object.assign(h.map((d, i) => (u: number): Six => {
    const j = (i + 1) % n, one = (a: number, b: number, k: number, l: number) => { const v = (b - a) / d - (d * (2 * k + l)) / 6, e = (l - k) / d; return [a + u * (v + u * (k / 2 + (u * e) / 6)), v + u * (k + (u * e) / 2), k + u * e] as const; };
    const X = one(p[i]!.x, p[j]!.x, ax[i]!, ax[j]!), Y = one(p[i]!.y, p[j]!.y, ay[i]!, ay[j]!);
    return [X[0], Y[0], X[1], Y[1], X[2], Y[2]];
  }), { U: h });
}

const cache = new Map<string, Geo>();
export function geoOf(r: Route): Geo {
  const key = JSON.stringify(r), old = cache.get(key);
  if (old) return old;
  const g = build(r);
  if (cache.size > 40) cache.clear();
  cache.set(key, g);
  return g;
}
function build(r: Route): Geo {
  // due punti uguali di seguito valgono uno solo
  const all = [{ x: 0, y: 0 }, ...r.points], p: Pt[] = [], who: number[] = [];
  for (const q of all) { const z = p[p.length - 1]; if (!z || Math.hypot(q.x - z.x, q.y - z.y) > 1e-6) p.push(q); who.push(p.length - 1); }
  if (!r.open) while (p.length > 1 && Math.hypot(p[p.length - 1]!.x, p[p.length - 1]!.y) <= 1e-6) p.pop();
  const n = p.length, m = r.open ? n - 1 : n, bits: Bit[] = [], own = new Array<number>(n).fill(0), cut = new Set<number>(), radius = new Map<number, number>(), bends: [number, number][] = [];
  let L = 0;
  const add = (f: (s0: number) => Bit) => { const b = f(L); bits.push(b); L += b.L; };
  if (n < 2) return { L: 0, nodes: all.map(() => 0), sharp: [], radius, bends, at: () => ({ x: 0, y: 0, tx: 1, ty: 0, kx: 0, ky: 0 }) };
  if (r.curve && n > 2) {
    const s = spline(p, !!r.open);
    s.forEach((f, i) => { own[i] = L; add(measured(f, s.U[i]!)); });
  } else {
    const len = (i: number) => Math.hypot(p[(i + 1) % n]!.x - p[i]!.x, p[(i + 1) % n]!.y - p[i]!.y), way = (i: number): Pt => { const l = len(i), b = p[(i + 1) % n]!; return { x: (b.x - p[i]!.x) / l, y: (b.y - p[i]!.y) / l }; };
    const turn = (i: number) => { const a = way((i + m - 1) % m), b = way(i % m); return Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)); };
    // la partenza è la posizione disegnata: un angolo lì non si arrotonda, perché il percorso non ci passerebbe più
    const round = p.map((_, i) => i > 0 && i < (r.open ? n - 1 : n) && r.r > 0 && turn(i) > 1e-4 && turn(i) < 3.1);
    p.forEach((_, i) => { if (!round[i] && (r.open ? i > 0 && i < n - 1 : true) && turn(i) > 1e-4) cut.add(i); });
    const back = new Array<number>(n).fill(0);
    round.forEach((on, i) => {
      if (!on) return;
      const g = unitRadius(way(i - 1), way(i)), free = Math.min(...[i - 1, i].map((e) => len(e) / (round[e] && round[(e + 1) % n] ? 2 : 1))), d = Math.min(r.r / g, free);
      back[i] = d; radius.set(i, d * g);
    });
    for (let i = 0; i < m; i++) {
      const a = way(i), b = p[(i + 1) % n]!, d = back[i]!, e = back[(i + 1) % n]!;
      if (d) { const s = L; add(measured(corner(p[i]!, way(i - 1), a, d), 1)); own[i] = (s + L) / 2; bends.push([s, L]); } else own[i] = L;
      if (len(i) - d - e > 1e-9) add(line({ x: p[i]!.x + a.x * d, y: p[i]!.y + a.y * d }, { x: b.x - a.x * e, y: b.y - a.y * e }));
    }
  }
  if (r.open) own[n - 1] = L;
  const at = (s: number): Spot => {
    if (!r.open) s = ((s % L) + L) % L;
    let i = 0;
    while (i < bits.length - 1 && s >= bits[i + 1]!.s0) i++;
    // oltre le estremità di un percorso aperto si va dritti
    const b = bits[i]!, u = s - b.s0, c = Math.max(0, Math.min(b.L, u)), q = b.at(c), e = u - c;
    return Math.abs(e) > 1e-9 ? { ...q, x: q.x + q.tx * e, y: q.y + q.ty * e, kx: 0, ky: 0 } : q;
  };
  const last = own.length;
  return { L, at, nodes: who.map((i) => (i < last ? own[i]! : L)), sharp: [...cut].map((i) => who.indexOf(i)).sort((a, b) => a - b), radius: new Map([...radius].map(([i, v]) => [who.indexOf(i), v])), bends };
}

/** il percorso come linea spezzata, da disegnare */
export function routeWay(r: Route): Pt[] {
  const g = geoOf(r), cuts = new Set([...g.nodes, g.L, ...g.bends.flatMap(([a, b]) => Array.from({ length: 25 }, (_, i) => a + ((b - a) * i) / 24)), ...(r.curve ? Array.from({ length: 181 }, (_, i) => (g.L * i) / 180) : [])]);
  return [...cuts].filter((s) => r.curve || g.nodes.indexOf(s) < 0 || !g.bends.some(([a, b]) => s > a && s < b)).sort((a, b) => a - b).map((s) => g.at(r.open ? s : Math.min(s, g.L * (1 - 1e-12))));
}
/** aggiunge un punto a distanza `s` dalla partenza, senza cambiare la forma dei tratti dritti. Torna dove va ogni punto di prima e dov'è quello nuovo */
export function insertPoint(r: Route, s: number): { keep: number[]; at: number } {
  if (r.points.length >= MAX_POINTS) throw `Al massimo ${MAX_POINTS + 1} punti`;
  const g = geoOf(r), p = g.at(s), tidy = (v: number) => Math.round(v * 1e6) / 1e6 || 0;
  let i = g.nodes.length - 1;
  while (i > 0 && g.nodes[i]! > s) i--;
  if (r.open && i === g.nodes.length - 1) i--;
  r.points.splice(i, 0, { x: tidy(p.x), y: tidy(p.y) });
  return { keep: g.nodes.map((_, j) => (j > i ? j + 1 : j)), at: i + 1 };
}
/** toglie il punto `i`, che non è la partenza. Torna dove va ogni punto di prima */
export function dropPoint(r: Route, i: number): (number | null)[] {
  if (!i) throw "La partenza è la posizione disegnata e non si toglie";
  if (r.points.length < 2) throw "Il percorso ha bisogno di almeno un punto oltre alla partenza";
  const keep = [0, ...r.points.map((_, j) => j + 1)].map((j) => (j === i ? null : j > i ? j - 1 : j));
  r.points.splice(i - 1, 1);
  return keep;
}
/** quanto si percorre in un ciclo: tutto il giro, o niente se si torna per la stessa strada */
export const lap = (r: Route) => (r.open ? 0 : geoOf(r).L);
/** moto di partenza: va fino in fondo e, se il percorso è aperto, torna */
export function firstRows(r: Route): TablePlan {
  const { L } = geoOf(r), t = Math.max(0.5, Math.round(L / 10) / 10);
  return { type: "table", total: lap(r), law: "cycloidal", rows: r.open ? [blend(t, "cycloidal", { s: L }), rest(0.3), blend(t), rest(0.3)] : [blend(t), rest(0.3)] };
}
/**
 * Cambia la forma del percorso. I tratti che finiscono in un punto lo seguono, gli altri restano alla stessa altezza tra i due punti
 * che hanno accanto. `keep` dice dove va ogni punto di prima; senza, restano gli stessi. Lancia il motivo se il moto non ci sta.
 */
export function reshape(x: { route?: Route; plan?: unknown }, next: Route, keep?: (number | null)[]): void {
  const was = geoOf(x.route!), now = geoOf(next), plan = x.plan as TablePlan;
  if (!(now.L > 0.01)) throw "Il percorso ha bisogno di almeno un punto diverso dalla partenza";
  if (!!x.route!.open !== !!next.open) { x.route = next; x.plan = { ...firstRows(next), ...(plan.space ? { space: true } : {}), ...(plan.ends ? { ends: true } : {}) }; return; }
  const knots: [number, number][] = [];
  was.nodes.forEach((s, i) => { const j = keep ? keep[i]! : i; if (j !== null && now.nodes[j] !== undefined) knots.push([s, now.nodes[j]!]); });
  knots.push([was.L, now.L]);
  knots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const map = (s: number): number => {
    if (!next.open) { const k = Math.floor(s / was.L + 1e-9); if (k) return k * now.L + map(s - k * was.L); }
    let i = 0;
    while (i < knots.length - 2 && s > knots[i + 1]![0] + 1e-9) i++;
    const [a, A] = knots[i]!, [b, B] = knots[i + 1]!;
    return b - a < 1e-9 ? A : A + ((s - a) / (b - a)) * (B - A);
  };
  const m = settleTable(plan, envOf(plan));
  plan.rows.forEach((r, i) => { const g = m.seg[i]!; if (r.s !== undefined) r.s = map(r.s); if (r.h !== undefined) r.h = map(g.s0 + g.h) - map(g.s0); });
  plan.total = lap(next);
  x.route = next;
}
/** percorso letto da un file; undefined se non è valido */
export function readRoute(raw: unknown): Route | undefined {
  const r = raw as Partial<Route> | null, num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  if (!r || !Array.isArray(r.points) || !r.points.length || r.points.length > MAX_POINTS || r.points.some((p) => !num(p?.x) || !num(p?.y))) return undefined;
  const route: Route = { points: r.points.map((p) => ({ x: p.x, y: p.y })), r: num(r.r) && r.r > 0 ? r.r : 0, ...(r.curve === true ? { curve: true } : {}), ...(r.open === true ? { open: true } : {}) };
  return geoOf(route).L > 0.01 ? route : undefined;
}
