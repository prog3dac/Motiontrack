/**
 * Ricerca di un meccanismo che fa seguire a un punto di biella la curva disegnata.
 * Si confronta la curva con quelle di molti quadrilateri e biella-manovella, a meno di posizione,
 * rotazione, scala e verso (Procuste); i migliori si affinano con Nelder–Mead.
 */
import { addGroundGuide, addLink, addPoint, emptyDoc, type MechDoc } from "../model/doc";

export interface XY { x: number; y: number }
type Kind = "fourbar" | "slider";
/** misure con telaio 1 (quadrilatero: manovella, biella, bilanciere, u, v) o manovella 1 (biella-manovella: biella, disassamento, u, v) */
interface Cand { kind: Kind; p: number[] }
interface Match { cost: number; start: number; frac: number; reverse: boolean; mirror: boolean }
export interface Solution {
  doc: MechDoc;
  kind: Kind;
  /** scostamento della curva disegnata da quella ottenuta, mm */
  mean: number;
  max: number;
}

const N = 96; // punti per curva, equidistanti
const FRACTIONS = [1, 0.85, 0.7, 0.55, 0.42, 0.32, 0.24];
const MIN_MU = Math.cos((25 * Math.PI) / 180); // angolo di trasmissione minimo accettato: 25°

/** generatore ripetibile: la stessa curva dà sempre gli stessi risultati */
function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** posizioni delle cerniere B, C e del punto P per un angolo di manovella; null se il giro non è completo o trasmette male */
function pose(c: Cand, th: number): { B: XY; C: XY; P: XY } | null {
  const p = c.p;
  if (c.kind === "fourbar") {
    const [a, b, k, u, v] = p as [number, number, number, number, number];
    const B = { x: a * Math.cos(th), y: a * Math.sin(th) }, dx = 1 - B.x, dy = -B.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
    const cosMu = (b * b + k * k - d2) / (2 * b * k);
    if (Math.abs(cosMu) > MIN_MU) return null;
    const s = (d2 + b * b - k * k) / (2 * d), h = Math.sqrt(Math.max(0, b * b - s * s));
    const ex = (s * dx - h * dy) / d / b, ey = (s * dy + h * dx) / d / b;
    return { B, C: { x: B.x + b * ex, y: B.y + b * ey }, P: { x: B.x + u * ex - v * ey, y: B.y + u * ey + v * ex } };
  }
  const [b, e, u, v] = p as [number, number, number, number];
  const B = { x: Math.cos(th), y: Math.sin(th) }, h = (e - B.y) / b;
  if (Math.abs(h) > MIN_MU) return null;
  const ex = Math.sqrt(1 - h * h), ey = h;
  return { B, C: { x: B.x + b * ex, y: e }, P: { x: B.x + u * ex - v * ey, y: B.y + u * ey + v * ex } };
}

/** curva chiusa del punto P, a passi uguali di lunghezza; `th` è l'angolo di manovella di ogni punto */
function curve(c: Cand, steps: number): { x: Float64Array; y: Float64Array; th: Float64Array } | null {
  const px = new Float64Array(steps + 1), py = new Float64Array(steps + 1), len = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const q = pose(c, (2 * Math.PI * i) / steps);
    if (!q) return null;
    px[i] = q.P.x; py[i] = q.P.y;
    if (i) len[i] = len[i - 1]! + Math.hypot(px[i]! - px[i - 1]!, py[i]! - py[i - 1]!);
  }
  const L = len[steps]!;
  if (!(L > 1e-6)) return null;
  const x = new Float64Array(N), y = new Float64Array(N), th = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = (L * i) / N;
    while (len[j + 1]! < s) j++;
    const f = (s - len[j]!) / (len[j + 1]! - len[j]! || 1);
    x[i] = px[j]! + f * (px[j + 1]! - px[j]!); y[i] = py[j]! + f * (py[j + 1]! - py[j]!); th[i] = (2 * Math.PI * (j + f)) / steps;
  }
  return { x, y, th };
}

/** punti a distanza uguale lungo una spezzata */
export function resample(pts: XY[], n: number, closed: boolean): XY[] {
  const p = closed ? [...pts, pts[0]!] : pts, len = [0];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1]! + Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y));
  const L = len[len.length - 1]!, out: XY[] = [];
  for (let i = 0, j = 0; i < n; i++) {
    const s = (L * i) / (closed ? n : n - 1);
    while (j < p.length - 2 && len[j + 1]! < s) j++;
    const f = Math.min(1, (s - len[j]!) / (len[j + 1]! - len[j]! || 1));
    out.push({ x: p[j]!.x + f * (p[j + 1]!.x - p[j]!.x), y: p[j]!.y + f * (p[j + 1]!.y - p[j]!.y) });
  }
  return out;
}

interface Target { n: number; closed: boolean; x: Float64Array; y: Float64Array; cx: number; cy: number; norm: number }
function target(pts: XY[], closed: boolean, n: number): Target {
  const r = resample(pts, n, closed);
  const cx = r.reduce((s, p) => s + p.x, 0) / n, cy = r.reduce((s, p) => s + p.y, 0) / n;
  const norm = Math.sqrt(r.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0)) || 1;
  return { n, closed, cx, cy, norm, x: Float64Array.from(r, (p) => (p.x - cx) / norm), y: Float64Array.from(r, (p) => (p.y - cy) / norm) };
}

/** errore relativo tra curva e tratto della curva candidata, con la migliore rototraslazione e scala */
function windowCost(t: Target, c: { x: Float64Array; y: Float64Array }, start: number, frac: number, reverse: boolean, mirror: boolean): number {
  let sx = 0, sy = 0, ss = 0, re = 0, im = 0;
  const step = (N * frac) / (t.closed ? t.n : t.n - 1);
  for (let j = 0; j < t.n; j++) {
    const s = (((start + (reverse ? -1 : 1) * j * step) % N) + N) % N, i = Math.floor(s), f = s - i, i2 = i + 1 === N ? 0 : i + 1;
    const x = c.x[i]! + f * (c.x[i2]! - c.x[i]!), y = (c.y[i]! + f * (c.y[i2]! - c.y[i]!)) * (mirror ? -1 : 1);
    sx += x; sy += y; ss += x * x + y * y;
    re += x * t.x[j]! + y * t.y[j]!; im += x * t.y[j]! - y * t.x[j]!;
  }
  const v = ss - (sx * sx + sy * sy) / t.n;
  return v > 1e-12 ? 1 - (re * re + im * im) / v : 1;
}

function best(t: Target, c: { x: Float64Array; y: Float64Array }, stride: number, near?: Match): Match {
  let m: Match = near ? { ...near, cost: Infinity } : { cost: Infinity, start: 0, frac: 1, reverse: false, mirror: false };
  const ways = near ? [[near.reverse, near.mirror] as const] : [[false, false], [true, false], [false, true], [true, true]] as const;
  for (const [reverse, mirror] of ways) {
    const fr = t.closed ? [1] : near ? [near.frac * 0.96, near.frac, Math.min(1, near.frac * 1.04)] : FRACTIONS;
    const from = near ? near.start - 3 : 0, to = near ? near.start + 3 : N - 1e-9;
    for (const frac of fr) for (let start = from; start <= to; start += stride) {
      const cost = windowCost(t, c, start, frac, reverse, mirror);
      if (cost < m.cost) m = { cost, start, frac, reverse, mirror };
    }
  }
  return m;
}

let atlas: { c: Cand; k: NonNullable<ReturnType<typeof curve>> }[] | null = null;
function buildAtlas(size: number) {
  const r = random(7), out: NonNullable<typeof atlas> = [], log = (a: number, b: number) => a * (b / a) ** r();
  while (out.length < size) {
    const slider = r() < 0.2;
    const b = slider ? log(1.4, 6) : log(0.35, 3);
    const uv = [b * (r() * 3 - 1), b * (r() * 3 - 1.5)];
    const c: Cand = slider ? { kind: "slider", p: [b, (r() * 2 - 1) * (b - 1), ...uv] } : { kind: "fourbar", p: [log(0.1, 2.2), b, log(0.35, 3), ...uv] };
    const k = curve(c, 72);
    if (k) out.push({ c, k });
  }
  return out;
}

/** minimizzazione senza derivate */
function nelderMead(f: (p: number[]) => number, p0: number[], iters: number): { p: number[]; v: number } {
  const n = p0.length;
  let S = [p0, ...p0.map((_, i) => p0.map((x, j) => (i === j ? x + (Math.abs(x) * 0.06 + 0.02) : x)))].map((p) => ({ p, v: f(p) }));
  for (let it = 0; it < iters; it++) {
    S.sort((a, b) => a.v - b.v);
    const w = S[n]!, c = p0.map((_, j) => S.slice(0, n).reduce((s, q) => s + q.p[j]!, 0) / n);
    const go = (k: number) => { const p = c.map((x, j) => x + k * (w.p[j]! - x)); return { p, v: f(p) }; };
    const r = go(-1);
    if (r.v < S[0]!.v) { const e = go(-2); S[n] = e.v < r.v ? e : r; }
    else if (r.v < S[n - 1]!.v) S[n] = r;
    else {
      const k = go(r.v < w.v ? -0.5 : 0.5);
      if (k.v < Math.min(w.v, r.v)) S[n] = k;
      else S = S.map((q, i) => (i ? (() => { const p = q.p.map((x, j) => (x + S[0]!.p[j]!) / 2); return { p, v: f(p) }; })() : q));
    }
  }
  return S.sort((a, b) => a.v - b.v)[0]!;
}

/** meccanismo nelle coordinate del foglio, con il punto di biella all'inizio della curva */
function build(t: Target, c: Cand, m: Match): MechDoc | null {
  const k = curve(c, 360);
  if (!k) return null;
  // stessa trasformazione di windowCost: w = s·z + d
  let sx = 0, sy = 0, ss = 0, re = 0, im = 0;
  const step = (N * m.frac) / (t.closed ? t.n : t.n - 1), f = m.mirror ? -1 : 1;
  let th0 = 0;
  for (let j = 0; j < t.n; j++) {
    const s = (((m.start + (m.reverse ? -1 : 1) * j * step) % N) + N) % N, i = Math.floor(s), g = s - i, i2 = i + 1 === N ? 0 : i + 1;
    const x = k.x[i]! + g * (k.x[i2]! - k.x[i]!), y = (k.y[i]! + g * (k.y[i2]! - k.y[i]!)) * f;
    if (!j) th0 = k.th[i]! + g * ((i2 ? k.th[i2]! : 2 * Math.PI) - k.th[i]!);
    sx += x; sy += y; ss += x * x + y * y; re += x * t.x[j]! + y * t.y[j]!; im += x * t.y[j]! - y * t.x[j]!;
  }
  const v = ss - (sx * sx + sy * sy) / t.n, a = (re / v) * t.norm, b = (im / v) * t.norm, mx = sx / t.n, my = sy / t.n;
  const map = (p: XY): XY => { const x = p.x - mx, y = p.y * f - my; return { x: t.cx + a * x - b * y, y: t.cy + b * x + a * y }; };
  const q = pose(c, th0);
  if (!q) return null;
  const d = emptyDoc(c.kind === "fourbar" ? "Quadrilatero da traiettoria" : "Biella-manovella da traiettoria");
  const add = (p: XY, ground = false, trace = false) => { const w = map(p); return addPoint(d, w.x, w.y, ground ? "ground" : "free", trace); };
  const A = add({ x: 0, y: 0 }, true), B = add(q.B), C = add(q.C);
  const crank = addLink(d, [A.id, B.id]);
  if (c.kind === "fourbar") { const D = add({ x: 1, y: 0 }, true), P = add(q.P, false, true); addLink(d, [B.id, C.id, P.id]); addLink(d, [C.id, D.id]); }
  else {
    const P = add(q.P, false, true);
    addLink(d, [B.id, C.id, P.id]);
    addGroundGuide(d, C.id, (Math.atan2(b, a) * 180) / Math.PI);
  }
  // il verso del motore segue quello in cui è stata disegnata la curva
  d.motors.push({ id: "m1", pivot: A.id, link: crank.id, rpm: 30 * (m.reverse ? -1 : 1) * f });
  return d;
}

/** distanza di ogni punto della curva disegnata dalla spezzata della curva ottenuta */
export function deviation(pts: XY[], line: XY[]): { mean: number; max: number } {
  let sum = 0, max = 0;
  for (const p of pts) {
    let d = Infinity;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!, b = line[i]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1e-12;
      const f = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
      d = Math.min(d, Math.hypot(p.x - a.x - f * (b.x - a.x), p.y - a.y - f * (b.y - a.y)));
    }
    sum += d; max = Math.max(max, d);
  }
  return { mean: sum / pts.length, max };
}

/** curva del punto di traccia di una soluzione, per l'anteprima e per l'errore */
export function solutionCurve(doc: MechDoc, steps = 180): XY[] {
  const at = (id: string) => doc.points.find((p) => p.id === id)!, A = at("p1"), B = at("p2"), C = at("p3"), P = doc.points.find((p) => p.trace)!;
  const len = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y), r = len(A, B), b = len(B, C);
  const u = ((P.x - B.x) * (C.x - B.x) + (P.y - B.y) * (C.y - B.y)) / b, v = ((C.x - B.x) * (P.y - B.y) - (C.y - B.y) * (P.x - B.x)) / b;
  const D = doc.points.find((p) => p.kind === "ground" && p.id !== "p1"), g = doc.guides[0], out: XY[] = [];
  const t0 = Math.atan2(B.y - A.y, B.x - A.x);
  // la configurazione è quella disegnata: C resta dallo stesso lato di B–D, o davanti a B lungo la guida
  const side = D ? Math.sign((D.x - B.x) * (C.y - B.y) - (D.y - B.y) * (C.x - B.x)) : 0, k = D ? len(C, D) : 0;
  const th = g?.on.type === "ground" ? (g.on.angle * Math.PI) / 180 : 0, gx = Math.cos(th), gy = Math.sin(th), way = Math.sign((C.x - B.x) * gx + (C.y - B.y) * gy);
  for (let i = 0; i <= steps; i++) {
    const t = t0 + (2 * Math.PI * i) / steps, bx = A.x + r * Math.cos(t), by = A.y + r * Math.sin(t);
    let ex: number, ey: number;
    if (D) {
      const dx = D.x - bx, dy = D.y - by, d = Math.hypot(dx, dy), s = (d * d + b * b - k * k) / (2 * d), h = side * Math.sqrt(Math.max(0, b * b - s * s));
      ex = (s * dx - h * dy) / d / b; ey = (s * dy + h * dx) / d / b;
    } else {
      const e = -(bx - C.x) * -gy - (by - C.y) * gx, w = way * Math.sqrt(Math.max(0, b * b - e * e));
      ex = (w * gx - e * gy) / b; ey = (w * gy + e * gx) / b;
    }
    out.push({ x: bx + u * ex - v * ey, y: by + u * ey + v * ex });
  }
  return out;
}

/** cerca i meccanismi; `tick` riceve l'avanzamento (0…1) e lascia respirare la pagina, false interrompe */
export async function synthesize(pts: XY[], closed: boolean, tick: (f: number) => Promise<boolean>, size = 14000): Promise<Solution[]> {
  atlas ??= buildAtlas(size);
  if (!(await tick(0.05))) return [];
  const coarse = target(pts, closed, 14), fine = target(pts, closed, 48), check = resample(pts, 60, closed);
  const top: { c: Cand; m: Match }[] = [];
  const KEEP = 60;
  for (let i = 0; i < atlas.length; i++) {
    const m = best(coarse, atlas[i]!.k, 6);
    if (top.length < KEEP || m.cost < top[top.length - 1]!.m.cost) {
      top.push({ c: atlas[i]!.c, m });
      top.sort((a, b) => a.m.cost - b.m.cost);
      if (top.length > KEEP) top.pop();
    }
    if (i % 1000 === 999 && !(await tick(0.05 + (0.55 * i) / atlas.length))) return [];
  }
  const found: Solution[] = [];
  for (let i = 0; i < top.length; i++) {
    const { c, m: m0 } = top[i]!;
    let m = m0;
    const cost = (p: number[]) => {
      if (p.slice(0, c.kind === "fourbar" ? 3 : 1).some((x) => x < 0.04)) return 9;
      // un punto di traccia sul corsoio fa sempre una retta: soluzione banale, si scarta
      if (c.kind === "slider" && Math.hypot(p[2]! - p[0]!, p[3]!) < 0.2 * p[0]!) return 9;
      const k = curve({ kind: c.kind, p }, 96);
      if (!k) return 9;
      const n = best(fine, k, 1, m);
      return n.cost;
    };
    let p = c.p;
    for (let round = 0; round < 3; round++) {
      p = nelderMead(cost, p, 45).p;
      const k = curve({ kind: c.kind, p }, 96);
      if (k) m = best(fine, k, 0.5, m);
    }
    const d = build(fine, { kind: c.kind, p }, m);
    if (d) {
      const e = deviation(check, solutionCurve(d));
      if (Number.isFinite(e.max)) found.push({ doc: d, kind: c.kind, ...e });
    }
    if (!(await tick(0.6 + (0.4 * (i + 1)) / top.length))) return [];
  }
  found.sort((a, b) => a.mean - b.mean);
  // si tengono soluzioni davvero diverse: le cerniere a telaio non devono coincidere
  const span = fine.norm / Math.sqrt(fine.n), out: Solution[] = [];
  for (const s of found) {
    const far = (o: Solution) => o.kind !== s.kind || [0, 2, 3].some((i) => Math.hypot(o.doc.points[i]!.x - s.doc.points[i]!.x, o.doc.points[i]!.y - s.doc.points[i]!.y) > 0.35 * span);
    if (out.every(far) && out.filter((o) => o.kind === s.kind).length < 4) out.push(s);
    if (out.length === 6) break;
  }
  return out;
}
