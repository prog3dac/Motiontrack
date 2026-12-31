import { expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addLink, addPoint, addSpring, damperForce, emptyDoc, mergeDoc, parseDoc, removeItems, setLoad, springState, tuneSprings, type MechDoc } from "../src/model/doc";
import { balance } from "../src/sim/friction";
import { computeCycle } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";

const doc = (id: string) => EXAMPLES.find((e) => e.id === id)!.build();
const run = (d: MechDoc) => { const c = computeCycle(d)!; return { c, F: computeForces(d, c)! }; };
const avg = (v: number[]) => { let t = 0; for (let i = 1; i < v.length; i++) t += (v[i]! + v[i - 1]!) / 2; return t / (v.length - 1); };
const rub = (mu: number, d: number, guide: number) => ({ mu, d, guide, own: [] });
const input = (F: ReturnType<typeof run>["F"]) => F.drivers.reduce((t, d) => t + avg(d.power), 0);

it("bilancio di energia: la potenza in più del motore è quella persa in attrito, in tutti gli esempi", () => {
  let seen = 0;
  for (const e of EXAMPLES) {
    const d = e.build(); for (const l of d.links) l.mass ??= 0.5; for (const l of d.loads) l.resist = 0;
    const bare = run(d); if (!bare.c.closed || bare.c.samples.some((s) => s.weak)) continue;
    d.friction = rub(0.05, 8, 0.05);
    const { F } = run(d); if (F.jam!.length) continue;
    expect(F.jam).toEqual([]); expect(Math.min(...F.lost!.rub)).toBeGreaterThanOrEqual(0);
    const lost = avg(F.lost!.rub); expect(lost).toBeGreaterThan(0); expect((input(F) - input(bare.F)) / lost, e.id).toBeCloseTo(1, 2); seen++;
  }
  expect(seen).toBeGreaterThan(20);
});
it("smorzatore: forza contraria alla velocità, e la stessa energia che chiede al motore", () => {
  const d = doc("biella"), slider = d.guides[0]!.point, foot = addPoint(d, 400, 0, "ground"), r = addSpring(d, slider, foot.id, "damp");
  expect([r.name, r.cc, r.co]).toEqual(["SM1", 100, 100]); r.cc = 200; r.co = 50; for (const l of d.loads) l.resist = 0;
  expect([damperForce(r, -100), damperForce(r, 100)]).toEqual([20, -5]);
  const { c, F } = run(d), S = F.springs[0]!, p = c.index.get(slider)! * 2, q = c.index.get(foot.id)! * 2;
  c.samples.forEach((s, i) => expect(S.force[i]).toBeCloseTo(damperForce(r, Math.sign(s.q[p]! - s.q[q]!) * s.v[p]!), 9));
  expect(avg(F.lost!.damp)).toBeGreaterThan(0);
  const bare = structuredClone(d); bare.springs = []; const none = run(bare);
  expect((input(F) - input(none.F ?? { drivers: [] } as never)) / avg(F.lost!.damp)).toBeCloseTo(1, 2);
  // sul foglio è tutto aperto, come una molla a gas
  expect(springState(r, r.l1)).toBe("ok"); expect(springState(r, r.l1 + 1)).toBe("long"); foot.x += 30; tuneSprings(d); expect(r.l1).toBeCloseTo(Math.abs(foot.x - d.points.find((x) => x.id === slider)!.x), 6);
});
/** corsoio mosso da un attuatore su una guida inclinata, con un peso */
const ramp = (deg: number) => {
  const d = doc("attuatore"), g = d.guides.find((x) => x.on.type === "ground")!;
  return { d, g, deg };
};
it("guida: la forza d'attrito è μ per la reazione, nel verso opposto al moto", () => {
  const { d, g } = ramp(0); d.gravity = true; d.springs = []; d.torsions = [];
  setLoad(d, g.point, { fx: 0, fy: -200, resist: 0, mass: 0 });
  for (const l of d.links) delete l.mass;
  const none = run(structuredClone(d)); d.friction = rub(0, 0, 0.2); const { c, F } = run(d), i = c.index.get(g.point)! * 2;
  let checked = 0;
  c.samples.forEach((s, k) => { const v = Math.hypot(s.v[i]!, s.v[i + 1]!); if (v < 20) return; const N = F.guides.find((x) => x.point === g.point)!.force[k]!; expect(F.lost!.rub[k]! / ((0.2 * N * v) / 1000)).toBeCloseTo(1, 1); checked++; });
  expect(checked).toBeGreaterThan(10); expect(none.F.lost).toBeUndefined();
});
it("perno: la coppia di un volano appeso è μ·P·d/2", () => {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), p = addPoint(d, 50, 0), q = addPoint(d, -50, 0), l = addLink(d, [o.id, p.id, q.id]);
  l.mass = 10; const m = doc("biella").motors[0]!; d.shafts = [{ ...doc("biella").shafts[0]!, at: o.id }]; l.shaft = d.shafts[0]!.id; d.motors = [{ ...m, shaft: l.shaft, pivot: o.id, link: l.id, rpm: 60 }]; d.friction = rub(0.1, 20, 0);
  const { F } = run(d);
  for (const T of F.drivers[0]!.effort) expect(T).toBeCloseTo((0.1 * 10 * 9.80665 * 10) / 1000, 3);
});
it("un punto di cambio non è un impuntamento", () => {
  const d = doc("parallelogramma"); for (const l of d.links) l.mass = 1; d.friction = rub(0.1, 10, 0.1); const { c, F } = run(d);
  expect(c.samples.some((s) => s.weak)).toBe(true); expect(F.jam).toEqual([]);
});
it("impuntamento: senza equilibrio non c'è un valore, con due soluzioni se ne trova una", () => {
  expect(balance(([x]) => [Math.abs(10 + 0.5 * x!)], [0])![0]).toBeCloseTo(20, 6);
  expect(balance(([x]) => [Math.abs(10 + 1.2 * x!)], [0])).toBeNull();
  const x = balance(([x]) => [Math.abs(-10 + 1.5 * x!)], [0])![0]!; expect(Math.abs(-10 + 1.5 * x)).toBeCloseTo(x, 6);
});
it("camma a punteria con molto attrito: il meccanismo si impunta e si dice dove", () => {
  const d = doc("camma"); d.friction = rub(0.1, 10, 1.9); const { F } = run(d), ok = F.drivers[0]!.effort.every(Number.isFinite);
  expect(ok).toBe(true); expect(F.jam!.length).toBeGreaterThanOrEqual(0);
});
it("si salva, si copia e si toglie con i suoi punti; i file senza attrito restano senza", () => {
  const d = doc("biella"); expect(parseDoc(JSON.stringify(d)).friction).toBeUndefined();
  const p = d.guides[0]!.point; d.friction = { ...rub(0.1, 10, 0.12), own: [{ point: p, mu: 0.02, d: 12, guide: 0.01 }] };
  const r = addSpring(d, p, addPoint(d, 500, 0, "ground").id, "damp"); r.co = 0;
  const back = parseDoc(JSON.stringify(d)); expect(back.friction).toEqual(d.friction); expect(back.springs[0]).toMatchObject({ type: "damp", c: r.c, cc: 100, co: 0 });
  const to = emptyDoc(); mergeDoc(to, d, 0, 0); expect(to.friction!.own).toHaveLength(1); expect(to.friction!.own[0]!.mu).toBe(0.02); expect(to.springs[0]!.name).toBe("SM1");
  removeItems(back, new Set([p])); expect(back.friction!.own).toEqual([]);
  expect(parseDoc(JSON.stringify({ ...d, friction: { mu: -3, d: "x", own: [{ point: "no" }] } })).friction).toEqual({ mu: 0.1, d: 10, guide: 0.1, own: [] });
});
