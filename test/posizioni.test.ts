import { describe, expect, it } from "vitest";
import { analyse } from "../src/sim/analysis";
import { computeCycle, sampleAt } from "../src/sim/cycle";
import { center, defaultZone, fitPoses, place, type Pose, worst } from "../src/sim/poses";

const go = async () => true, rad = (d: number) => (d * Math.PI) / 180;
type Three = [Pose, Pose, Pose];
const cases: [string, Three, number][] = [
  ["ribaltatore", [{ x: 0, y: 0, a: 0 }, { x: 60, y: 90, a: rad(45) }, { x: 180, y: 120, a: rad(100) }], 200],
  ["sportello", [{ x: 0, y: 0, a: rad(90) }, { x: 80, y: 60, a: rad(60) }, { x: 120, y: 160, a: rad(10) }], 300],
  ["traslazione", [{ x: 0, y: 0, a: 0 }, { x: 60, y: 40, a: 0 }, { x: 130, y: 50, a: 0 }], 100],
  ["oltre 180°", [{ x: 0, y: 0, a: rad(170) }, { x: 50, y: 70, a: rad(215) }, { x: 140, y: 60, a: rad(-90) }], 120],
];
/** quanto il pezzo manca la posizione `q` nel punto del ciclo in cui ci passa più vicino, rispetto alla sua lunghezza */
function miss(doc: Parameters<typeof computeCycle>[0], q: Pose, L: number, poses: Three): number {
  const c = computeCycle(doc, 1)!, M = doc.points[1]!, N = doc.points[2]!, p1 = poses[0], loc = (P: { x: number; y: number }) => { const dx = P.x - p1.x, dy = P.y - p1.y; return [dx * Math.cos(p1.a) + dy * Math.sin(p1.a), dy * Math.cos(p1.a) - dx * Math.sin(p1.a)] as const; };
  const m = place(q, ...loc(M)), n = place(q, ...loc(N)), i = doc.points.indexOf(M) * 2, j = doc.points.indexOf(N) * 2;
  const off = (t: number) => { const { q: s } = sampleAt(c, t); return Math.hypot(s[i]! - m.x, s[i + 1]! - m.y) + Math.hypot(s[j]! - n.x, s[j + 1]! - n.y); };
  let best = c.samples.reduce((a, s) => (off(s.t) < off(a) ? s.t : a), 0);
  for (let h = c.period / 100; h > 1e-6; h /= 2) for (const t of [best - h, best + h]) if (t >= 0 && t < c.period && off(t) < off(best)) best = t;
  return off(best) / L;
}

describe("ricerca da 3 posizioni", () => {
  it("il centro per tre punti è quello della circonferenza", () => {
    const c = center({ x: 5, y: 2 }, { x: 2, y: 5 }, { x: -1, y: 2 })!;
    expect(c.x).toBeCloseTo(2, 9); expect(c.y).toBeCloseTo(2, 9);
    expect(center({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 3, y: 3 })).toBeNull();
  });
  for (const [name, poses, L] of cases) it(`${name}: la simulazione passa davvero per le tre posizioni`, async () => {
    const { found, why } = await fitPoses(poses, L, { reach: L / 2 }, go);
    expect(why).toBeUndefined(); expect(found.length).toBeGreaterThan(0);
    const z = defaultZone(poses, L);
    for (const s of found) {
      expect(s.mu).toBeGreaterThanOrEqual(name === "oltre 180°" ? 12 : 30);
      expect(analyse(s.doc).dof).toBe(1);
      const c = computeCycle(s.doc, 1)!; expect(c.closed).toBe(true);
      for (const q of poses) expect(miss(s.doc, q, L, poses)).toBeLessThan(s.mu < 30 ? 0.005 : 0.002);
      for (const p of s.doc.points.filter((p) => p.kind === "ground")) { expect(p.x).toBeGreaterThanOrEqual(z.x0); expect(p.x).toBeLessThanOrEqual(z.x1); expect(p.y).toBeGreaterThanOrEqual(z.y0); expect(p.y).toBeLessThanOrEqual(z.y1); }
    }
  });
  it("una rotazione semplice si risolve con una cerniera", async () => {
    const at = (t: number): Pose => ({ x: 100 * Math.cos(t), y: 100 * Math.sin(t), a: t + 0.3 });
    const { found } = await fitPoses([at(0.1), at(0.7), at(1.5)], 80, { reach: 40 }, go);
    expect(found[0]!.kind).toBe("hinge"); expect(found[0]!.turn).toBeCloseTo((1.4 * 180) / Math.PI, 6);
    expect(found[0]!.doc.points[0]!.x).toBeCloseTo(0, 6); expect(computeCycle(found[0]!.doc, 2)).toBeTruthy();
  });
  it("i supporti restano nella zona scelta, e se non si può lo dice", async () => {
    const [, poses, L] = cases[0]!, free = (await fitPoses(poses, L, { reach: 100 }, go)).found[2]!.doc.points.filter((p) => p.kind === "ground");
    const zone = { x0: Math.min(...free.map((p) => p.x)) - 15, x1: Math.max(...free.map((p) => p.x)) + 15, y0: Math.min(...free.map((p) => p.y)) - 15, y1: Math.max(...free.map((p) => p.y)) + 15 };
    const { found } = await fitPoses(poses, L, { reach: 100, zone }, go);
    expect(found.length).toBeGreaterThan(0);
    for (const s of found) for (const p of s.doc.points.filter((p) => p.kind === "ground")) { expect(p.x).toBeGreaterThanOrEqual(zone.x0); expect(p.x).toBeLessThanOrEqual(zone.x1); expect(p.y).toBeGreaterThanOrEqual(zone.y0); expect(p.y).toBeLessThanOrEqual(zone.y1); }
    expect((await fitPoses(poses, L, { reach: 100, zone: { x0: 5000, y0: 5000, x1: 5001, y1: 5001 } }, go)).why).toMatch(/zona dei supporti/);
  });
  it("l'angolo di trasmissione peggiore coincide con quello misurato lungo la corsa", () => {
    // manovella 40, biella 100, bilanciere 80, telaio 110: da 20° a 200°
    const O = { x: 0, y: 0 }, Q = { x: 110, y: 0 }, at = (t: number) => { const m = { x: 40 * Math.cos(t), y: 40 * Math.sin(t) }, dx = Q.x - m.x, dy = Q.y - m.y, d = Math.hypot(dx, dy), s = (d * d + 1e4 - 6400) / (2 * d), h = Math.sqrt(1e4 - s * s); return { m, n: { x: m.x + (s * dx - h * dy) / d, y: m.y + (s * dy + h * dx) / d }, mu: (Math.acos((1e4 + 6400 - d * d) / 16000) * 180) / Math.PI }; };
    const t = [20, 100, 200].map(rad), q = t.map(at), rod = (o: typeof O, p: { x: number; y: number }[]) => ({ u: 0, v: 0, at: p as [typeof O, typeof O, typeof O], o, r: Math.hypot(p[0]!.x - o.x, p[0]!.y - o.y), th: Math.atan2(p[0]!.y - o.y, p[0]!.x - o.x) });
    let w = 90; for (let i = 0; i <= 1800; i++) { const mu = at(rad(20 + i / 10)).mu; w = Math.min(w, mu, 180 - mu); }
    expect(worst(rod(O, q.map((x) => x.m)), rod(Q, q.map((x) => x.n)), rad(180))).toBeCloseTo(w, 3);
  });
});
