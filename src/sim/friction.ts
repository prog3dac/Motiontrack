/**
 * Attrito nei perni e nelle guide (Coulomb). In un perno la coppia è μ·N·d/2, in una guida la forza è μ·N, sempre contro il moto relativo.
 * N è la reazione, che dipende a sua volta dall'attrito: `forces.ts` ripete il calcolo finché tornano uguali.
 */
import { cylinderOf, type MechDoc, pointOf } from "../model/doc";
import { frictionAt } from "../model/friction";
import { shaftOf } from "../model/shafts";
import type { Cycle } from "./cycle";
import { basePair, type System, type Vec } from "./system";

/** corpo rigido su due punti base: indici delle loro coordinate e forze che riceve */
interface Body { o: number; A: number; B: number }
/** un posto dove si striscia. `size`: reazione N dalle forze dei corpi; `apply`: aggiunge l'attrito di quella reazione */
export interface Rub {
  point: string; kind: "pin" | "guide";
  size(f: Float64Array[], lam: ArrayLike<number>): number;
  apply(N: number, q: Vec, v: Vec, f: Float64Array[], ext: Float64Array): void;
  /** potenza persa, W */
  loss(N: number, q: Vec, v: Vec): number;
}

const turnRate = (b: Body | null, q: Vec, v: Vec) => { if (!b) return 0; const x = q[b.B]! - q[b.A]!, y = q[b.B + 1]! - q[b.A + 1]!; return (x * (v[b.B + 1]! - v[b.A + 1]!) - y * (v[b.B]! - v[b.A]!)) / (x * x + y * y || 1); };
/** coppia su un corpo, N·mm: due forze opposte sui punti base */
function twist(b: Body, T: number, q: Vec, f: Float64Array[]) { const x = q[b.B]! - q[b.A]!, y = q[b.B + 1]! - q[b.A + 1]!, w = T / (x * x + y * y || 1), F = f[b.o]!; F[b.A]! += w * y; F[b.A + 1]! -= w * x; F[b.B]! -= w * y; F[b.B + 1]! += w * x; }
/** posizione di un punto nel riferimento di un corpo con la base lunga 1 */
function place(b: Body, p: number, q: Vec): [number, number] { const x = q[b.B]! - q[b.A]!, y = q[b.B + 1]! - q[b.A + 1]!, X = q[p]! - q[b.A]!, Y = q[p + 1]! - q[b.A + 1]!, L2 = x * x + y * y || 1; return [(X * x + Y * y) / L2, (Y * x - X * y) / L2]; }

export function rubs(doc: MechDoc, s: System, c: Cycle, owner: (id: string) => number): Rub[] {
  if (!doc.friction) return [];
  const at = (id: string) => s.index.get(id)! * 2, out: Rub[] = [];
  const body = (id: string): Body => { const y = cylinderOf(doc, id), [a, b] = y ? [y.a, y.b] : basePair(doc, id); return { o: owner(id), A: at(a), B: at(b) }; };
  // vicino all'inversione il verso cambia con continuità, come per la resistenza dei carichi
  const soft = (w: number, max: number) => (max > 1e-9 ? w / (Math.abs(w) + 1e-3 * max) : 0);
  for (const p of doc.points) {
    const { mu, d, guide } = frictionAt(doc, p.id)!, i = at(p.id), g = doc.guides.find((x) => x.point === p.id);
    const links = doc.links.filter((l) => l.points.includes(p.id)), groups: Body[][] = [];
    // gli elementi calettati sullo stesso albero girano insieme e caricano insieme il supporto
    const shafts = new Map<string, Body[]>();
    for (const l of links) {
      const k = l.shaft && shaftOf(doc, l.shaft)?.at === p.id ? l.shaft : null, b = body(l.id), had = k && shafts.get(k);
      if (had) had.push(b); else { const n = [b]; groups.push(n); if (k) shafts.set(k, n); }
    }
    for (const y of doc.cylinders) if (y.a === p.id || y.b === p.id) groups.push([body(y.id)]);
    // contro chi si gira: il telaio, il cursore della guida, o il primo elemento del perno
    const fixed = p.kind === "ground" || g?.on.type === "ground", rod = g?.on.type === "link" ? body(g.on.link) : null;
    const base = fixed ? null : rod ?? groups[0]?.[0] ?? null;
    if (mu > 0 && d > 0) for (const n of fixed || rod ? groups : groups.slice(1)) {
      const b = n[0]!, rate = (q: Vec, v: Vec) => turnRate(b, q, v) - turnRate(base, q, v), top = c.samples.reduce((m, k) => Math.max(m, Math.abs(rate(k.q, k.v))), 0), arm = (mu * d) / 2;
      if (top < 1e-9) continue;
      out.push({
        point: p.id, kind: "pin",
        size: (f) => { let x = 0, y = 0; for (const e of n) { x += f[e.o]![i]!; y += f[e.o]![i + 1]!; } return Math.hypot(x, y); },
        apply: (N, q, v, f) => { const T = -arm * N * soft(rate(q, v), top); twist(b, T, q, f); if (base) twist(base, -T, q, f); },
        loss: (N, q, v) => { const w = rate(q, v); return (arm * N * soft(w, top) * w) / 1000; },
      });
    }
    const row = s.rows.findIndex((r) => r.guide === p.id);
    if (!g || row < 0 || !(guide > 0)) continue;
    const slot = g.on.type === "slot" ? doc.slots.find((x) => x.id === (g.on as { slot: string }).slot) : null, on = rod ?? (slot ? body(slot.link) : null);
    const slip = (q: Vec, v: Vec): [number, number] => {
      if (!on) return [v[i]!, v[i + 1]!];
      const [x, y] = place(on, i, q), { A, B } = on, ux = v[B]! - v[A]!, uy = v[B + 1]! - v[A + 1]!;
      return [v[i]! - v[A]! - x * ux + y * uy, v[i + 1]! - v[A + 1]! - x * uy - y * ux];
    };
    const top = c.samples.reduce((m, k) => Math.max(m, Math.hypot(...slip(k.q, k.v))), 0);
    if (top < 1e-9) continue;
    out.push({
      point: p.id, kind: "guide",
      size: (_f, lam) => Math.abs(lam[row]!),
      apply: (N, q, v, f, ext) => {
        const [x, y] = slip(q, v), k = (-guide * N) / (Math.hypot(x, y) + 1e-3 * top), px = k * x, py = k * y;
        ext[i]! += px; ext[i + 1]! += py;
        if (on) { const [a, b] = place(on, i, q), F = f[on.o]!; F[on.A]! -= (1 - a) * px - b * py; F[on.A + 1]! -= (1 - a) * py + b * px; F[on.B]! -= a * px + b * py; F[on.B + 1]! -= a * py - b * px; }
      },
      loss: (N, q, v) => { const w = Math.hypot(...slip(q, v)); return (guide * N * w * w) / (w + 1e-3 * top) / 1000; },
    });
  }
  return out.filter((r) => pointOf(doc, r.point));
}

/**
 * Reazioni in equilibrio con il loro attrito: x = g(x). Prima per sostituzione, che di solito basta, poi con Newton.
 * null se non c'è soluzione: l'attrito cresce più della spinta e il meccanismo si impunta.
 */
export function balance(g: (x: number[]) => number[], start: number[]): number[] | null {
  const far = (a: number[], b: number[]) => a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i]!)), 0), ok = (a: number[], b: number[]) => far(a, b) <= 1e-9 * (1 + Math.max(...b));
  let x = start;
  for (let i = 0; i < 30; i++) { const y = g(x); if (!y.every(Number.isFinite)) break; if (ok(x, y)) return y; x = y; }
  const n = start.length;
  for (const from of [start, g(new Array<number>(n).fill(0))]) {
    x = from;
    for (let k = 0; k < 40; k++) {
      const y = g(x);
      if (!y.every(Number.isFinite)) break;
      if (ok(x, y)) return y;
      // (I − g′)·δ = g(x) − x
      const A = x.map((_, i) => x.map((_, j) => (i === j ? 1 : 0))), r = y.map((v, i) => v - x[i]!), scale = 1 + Math.max(...y);
      for (let j = 0; j < n; j++) { const h = 1e-5 * scale, z = [...x]; z[j]! += h; const e = g(z); for (let i = 0; i < n; i++) A[i]![j]! -= (e[i]! - y[i]!) / h; }
      const d = gauss(A, r);
      if (!d) break;
      x = x.map((v, i) => Math.max(0, v + d[i]!));
    }
  }
  return null;
}
function gauss(A: number[][], b: number[]): number[] | null {
  const n = b.length, x = [...b];
  for (let c = 0; c < n; c++) {
    let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(A[i]![c]!) > Math.abs(A[p]![c]!)) p = i;
    if (Math.abs(A[p]![c]!) < 1e-12) return null;
    [A[c], A[p]] = [A[p]!, A[c]!]; [x[c], x[p]] = [x[p]!, x[c]!];
    for (let i = c + 1; i < n; i++) { const k = A[i]![c]! / A[c]![c]!; for (let j = c; j < n; j++) A[i]![j]! -= k * A[c]![j]!; x[i]! -= k * x[c]!; }
  }
  for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) x[i]! -= A[i]![j]! * x[j]!; x[i]! /= A[i]![i]!; }
  return x;
}
