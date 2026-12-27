/** Risolutore per il disegno: porta delle incognite a rispettare i vincoli spostandole il meno possibile. */

/** jacobiano per differenze centrali: i vincoli del disegno sono pochi e non servono derivate scritte a mano */
export function numericJacobian(x: Float64Array, res: (x: Float64Array) => number[], free: number[], h = 1e-5): Float64Array[] {
  const y = Float64Array.from(x), cols = free.map((i) => {
    y[i] = x[i]! + h; const p = res(y);
    y[i] = x[i]! - h; const m = res(y);
    y[i] = x[i]!;
    return p.map((v, k) => (v - m[k]!) / (2 * h));
  });
  return Array.from({ length: cols[0]?.length ?? res(x).length }, (_, r) => Float64Array.from(cols, (c) => c[r]!));
}

/** gruppo di residui che dipende solo da alcune incognite */
export interface Block { deps: number[]; f: (x: Float64Array) => number[] }
export const blockResidual = (blocks: Block[]) => (x: Float64Array) => blocks.flatMap((b) => b.f(x));
/** come numericJacobian, ma deriva ogni gruppo solo rispetto alle sue incognite: con tante geometrie è molto più veloce */
export function blockJacobian(x: Float64Array, blocks: Block[], free: number[], h = 1e-5): Float64Array[] {
  const y = Float64Array.from(x), col = new Map(free.map((i, k) => [i, k])), out: Float64Array[] = [];
  for (const b of blocks) {
    const n = b.f(y).length, rows = Array.from({ length: n }, () => new Float64Array(free.length));
    for (const i of b.deps) {
      const c = col.get(i);
      if (c === undefined) continue;
      y[i] = x[i]! + h; const p = b.f(y);
      y[i] = x[i]! - h; const m = b.f(y);
      y[i] = x[i]!;
      for (let k = 0; k < n; k++) rows[k]![c] = (p[k]! - m[k]!) / (2 * h);
    }
    out.push(...rows);
  }
  return out;
}

/** spostamento più piccolo che risolve J·d = b: d = Jᵀ(JJᵀ + ε)⁻¹b. Regge vincoli ripetuti ma compatibili */
function minNorm(J: Float64Array[], b: number[], n: number): Float64Array {
  const m = J.length, A = J.map((r, i) => Float64Array.from({ length: m }, (_, j) => { let s = i === j ? 1e-11 : 0; const q = J[j]!; for (let k = 0; k < n; k++) s += r[k]! * q[k]!; return s; }));
  for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) {
    let s = A[i]![j]!;
    for (let k = 0; k < j; k++) s -= A[i]![k]! * A[j]![k]!;
    A[i]![j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / A[j]![j]!;
  }
  const y = Float64Array.from(b);
  for (let i = 0; i < m; i++) { for (let k = 0; k < i; k++) y[i]! -= A[i]![k]! * y[k]!; y[i]! /= A[i]![i]!; }
  for (let i = m - 1; i >= 0; i--) { for (let k = i + 1; k < m; k++) y[i]! -= A[k]![i]! * y[k]!; y[i]! /= A[i]![i]!; }
  const d = new Float64Array(n);
  J.forEach((r, i) => { for (let k = 0; k < n; k++) d[k]! += r[k]! * y[i]!; });
  return d;
}

/** Newton con passo dimezzato quando l'errore non scende; null se i vincoli non si possono rispettare */
export function project(x0: Float64Array, res: (x: Float64Array) => number[], free: number[], tol = 1e-9, maxStep = Infinity,
  jac = (x: Float64Array) => numericJacobian(x, res, free)): Float64Array | null {
  let x = Float64Array.from(x0), r = res(x);
  const worst = (v: number[]) => v.reduce((m, e) => (Number.isFinite(e) ? Math.max(m, Math.abs(e)) : Infinity), 0);
  for (let it = 0; it < 60; it++) {
    const e = worst(r);
    if (e < tol) return x;
    if (!free.length || !Number.isFinite(e)) return null;
    const d = minNorm(jac(x), r.map((v) => -v), free.length);
    let f = Math.min(1, maxStep / (Math.max(...d.map(Math.abs)) || 1)), ok = false;
    for (let h = 0; h < 12 && !ok; h++, f /= 2) {
      const y = Float64Array.from(x);
      free.forEach((i, k) => { y[i]! += f * d[k]!; });
      const q = res(y);
      if (worst(q) < e * (1 - 0.1 * f) || worst(q) < tol) { x = y; r = q; ok = true; }
    }
    if (!ok) return null;
  }
  return null;
}

/** base ortonormale delle righe: serve per il rango e per sapere quali incognite sono già determinate */
export function rowBasis(J: Float64Array[], tol = 1e-5): Float64Array[] {
  const out: Float64Array[] = [];
  for (const r of J) {
    const v = Float64Array.from(r), n0 = Math.hypot(...v);
    for (let pass = 0; pass < 2; pass++) for (const u of out) { let s = 0; for (let i = 0; i < v.length; i++) s += u[i]! * v[i]!; for (let i = 0; i < v.length; i++) v[i]! -= s * u[i]!; }
    const n = Math.hypot(...v);
    if (n > tol * Math.max(1, n0)) out.push(v.map((e) => e / n));
  }
  return out;
}
