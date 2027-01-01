/** Leggi di moto normalizzate: una corsa unitaria nel tempo unitario, con derivate e integrali. */
import type { Profile } from "./doc";

/** corsa unitaria nel tempo unitario: [posizione, velocità, accelerazione] per x tra 0 e 1 */
export function profile(kind: Profile, x: number): [number, number, number] {
  switch (kind) {
    case "const": return [x, 1, 0];
    case "harmonic": return [(1 - Math.cos(Math.PI * x)) / 2, (Math.PI / 2) * Math.sin(Math.PI * x), (Math.PI ** 2 / 2) * Math.cos(Math.PI * x)];
    case "cycloidal": return [x - Math.sin(2 * Math.PI * x) / (2 * Math.PI), 1 - Math.cos(2 * Math.PI * x), 2 * Math.PI * Math.sin(2 * Math.PI * x)];
    case "poly5": return [x ** 3 * (10 - 15 * x + 6 * x * x), 30 * x * x * (1 - x) ** 2, 60 * x * (1 - x) * (1 - 2 * x)];
    case "trapezoid": {
      // un terzo del tempo per accelerare, un terzo a velocità costante (1,5), un terzo per frenare
      if (x < 1 / 3) return [2.25 * x * x, 4.5 * x, 4.5];
      if (x <= 2 / 3) return [1.5 * x - 0.25, 1.5, 0];
      return [1 - 2.25 * (1 - x) ** 2, 4.5 * (1 - x), -4.5];
    }
    // la seconda metà è la prima girata: basta calcolare fino a 1/2
    case "modtrap": return half(modTrapezoid, x);
    case "modsine": return half(modSine, x);
  }
}

const half = (f: (x: number) => [number, number, number], x: number): [number, number, number] => {
  if (x <= 0.5) return f(x);
  const [s, v, a] = f(1 - x);
  return [1 - s, v, -a];
};
const W = 4 * Math.PI;
/** ottavo iniziale delle due leggi modificate: l'accelerazione sale da 0 ad `A` come un quarto di sinusoide */
const rise = (A: number, x: number): [number, number, number] => [(A / W) * (x - Math.sin(W * x) / W), (A / W) * (1 - Math.cos(W * x)), A * Math.sin(W * x)];
function modTrapezoid(x: number): [number, number, number] {
  const A = (8 * Math.PI) / (Math.PI + 2);
  if (x < 1 / 8) return rise(A, x);
  const [s1, v1] = rise(A, 1 / 8), u = Math.min(x, 3 / 8) - 1 / 8, s2 = s1 + v1 * u + (A * u * u) / 2, v2 = v1 + A * u;
  if (x <= 3 / 8) return [s2, v2, A];
  const w = x - 3 / 8;
  return [s2 + v2 * w + (A / W ** 2) * (1 - Math.cos(W * w)), v2 + (A / W) * Math.sin(W * w), A * Math.cos(W * w)];
}
function modSine(x: number): [number, number, number] {
  const A = (4 * Math.PI ** 2) / (Math.PI + 4);
  if (x < 1 / 8) return rise(A, x);
  const [s1, v1] = rise(A, 1 / 8), k = W / 3, w = x - 1 / 8;
  return [s1 + v1 * w + (A / k ** 2) * (1 - Math.cos(k * w)), v1 + (A / k) * Math.sin(k * w), A * Math.cos(k * w)];
}

/** punti in cui le leggi a pezzi cambiano formula, nella prima metà */
const BREAKS = [0, 1 / 8, 1 / 3, 3 / 8, 1 / 2];
/** punti e pesi di Gauss a 8 punti tra -1 e 1 */
const GAUSS: [number, number][] = [[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]].flatMap(([x, w]) => [[x!, w!], [-x!, w!]] as [number, number][]);
/** primo e secondo integrale della legge, da 0 a `x`: servono quando la legge regola la velocità o l'accelerazione invece della posizione */
export function integrals(kind: Profile, x: number): [number, number] {
  if (kind === "const") return [(x * x) / 2, x ** 3 / 6];
  if (x > 0.5) {
    // la seconda metà è la prima girata: p(1 − x) = 1 − p(x)
    const y = 1 - x, [P, Q] = integrals(kind, y), [, half] = integrals(kind, 0.5);
    return [x - 0.5 + P, 2 * half + 1 / 8 - (y / 2 - (y * y) / 2 + Q)];
  }
  let P = 0, Q = 0;
  for (let k = 0; k < BREAKS.length - 1 && BREAKS[k]! < x; k++) {
    const a = BREAKS[k]!, b = Math.min(x, BREAKS[k + 1]!), r = (b - a) / 2, m = (a + b) / 2;
    for (const [g, w] of GAUSS) { const t = m + r * g, p = profile(kind, t)[0] * w * r; P += p; Q += p * (x - t); }
  }
  return [P, Q];
}
