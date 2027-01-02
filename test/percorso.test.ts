import { describe, expect, it } from "vitest";
import { type MMotion, parseDoc } from "../src/model/doc";
import { compile } from "../src/model/plan";
import { dropPoint, firstRows, geoOf, insertPoint, type Route } from "../src/model/route";
import { type TablePlan } from "../src/model/table";
import { EXAMPLES } from "../src/examples";
import { computeCycle } from "../src/sim/cycle";
import { lawTime, targetLaw } from "../src/sim/drive";
import { editRoute, fastCorners, toPoints, toRoute } from "../src/sim/route";

const square = (o: Partial<Route> = {}): Route => ({ points: [{ x: 40, y: 0 }, { x: 40, y: 30 }, { x: 0, y: 30 }], r: 0, ...o });
const demo = (id: string) => { const d = EXAMPLES.find((e) => e.id === id)!.build(); return { d, w: d.motions.find((m) => m.on.type === "path")! }; };
const along = (route: Route, rows: TablePlan["rows"]): MMotion => { const plan: TablePlan = { type: "table", total: route.open ? 0 : geoOf(route).L, law: "cycloidal", rows }, law = compile(plan); if (typeof law === "string") throw new Error(law); return { id: "w1", driver: "", on: { type: "path", point: "p1" }, law, plan, route }; };
/** velocità e accelerazione dichiarate contro quelle ricavate dalle posizioni */
function slopes(w: MMotion) {
  const f = targetLaw(w), T = lawTime(w.law), h = 1e-5 * T;
  let v = 0, a = 0, top = 0, most = 0;
  for (let i = 1; i < 400; i++) for (const g of f) { const t = (T * (i + 0.37)) / 401, m = g(t), p = g(t + h), q = g(t - h); v = Math.max(v, Math.abs((p.s - q.s) / (2 * h) - m.v)); a = Math.max(a, Math.abs((p.v - q.v) / (2 * h) - m.a)); top = Math.max(top, Math.abs(m.v)); most = Math.max(most, Math.abs(m.a)); }
  return [v / top, a / (most || 1)];
}

describe("traiettoria a tabella", () => {
  it("misura il percorso e mette ogni punto alla sua distanza", () => {
    const g = geoOf(square());
    expect(g.L).toBeCloseTo(140, 9); expect(g.nodes).toEqual([0, 40, 70, 110]); expect(g.sharp).toEqual([0, 1, 2, 3]);
    expect(geoOf(square({ open: true })).L).toBeCloseTo(110, 9);
    expect(geoOf({ points: [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }], r: 0 }).sharp).toEqual([0, 2, 3]);
  });
  it("arrotonda gli angoli con il raggio chiesto, o con quello che ci sta", () => {
    const k = (r: Route) => { const g = geoOf(r); let m = 0; for (let i = 0; i < 4000; i++) { const p = g.at((g.L * i) / 4000); m = Math.max(m, Math.hypot(p.kx, p.ky)); } return 1 / m; };
    expect(k(square({ r: 5 }))).toBeCloseTo(5, 1);
    expect(geoOf(square({ r: 5 })).sharp).toEqual([0]);
    const big = geoOf(square({ r: 100 }));
    for (const v of big.radius.values()) expect(v).toBeLessThan(40);
    expect(k(square({ r: 100 }))).toBeCloseTo(Math.min(...big.radius.values()), 1);
  });
  it("velocità e accelerazione sono le derivate della posizione, anche in curva", () => {
    const rows = (L: number): TablePlan["rows"] => [{ k: "r", law: "cycloidal", d: 0.3 }, { k: "c", v: 100, d: L / 100, w: ["v", "d"] }, { k: "r", law: "poly5", d: 0.3 }, { k: "s", d: 0.2 }];
    for (const r of [square({ r: 6 }), square({ curve: true }), { points: [{ x: 30, y: 50 }, { x: -20, y: 70 }], r: 4 }] as Route[]) { const [v, a] = slopes(along(r, rows(geoOf(r).L))); expect(v).toBeLessThan(1e-3); expect(a).toBeLessThan(0.02); }
    expect(slopes(along(square({ open: true, r: 8 }), firstRows(square({ open: true, r: 8 })).rows))[0]).toBeLessThan(1e-3);
  });
  it("trova gli spigoli presi in corsa e tace dove ci si ferma", () => {
    const stop = (s: number) => ({ k: "r" as const, law: "cycloidal" as const, d: 0.4, s });
    expect(fastCorners(square(), along(square(), [stop(40), stop(70), stop(110), { k: "r", law: "cycloidal", d: 0.4 }]).law)).toEqual([]);
    expect(fastCorners(square(), along(square(), [stop(40), { k: "r", law: "cycloidal", d: 0.8 }]).law).map((x) => x.node)).toEqual([2, 3]);
    expect(fastCorners(square(), along(square(), [{ k: "c", v: 140, d: 1, w: ["d", "v"] }]).law).map((x) => x.node)).toEqual([0, 1, 2, 3]);
  });
  it("gli esempi passano alla tabella con lo stesso moto, e il meccanismo si muove uguale", () => {
    for (const id of ["traiettoria", "traiettoria-camme"]) {
      const { d, w } = demo(id), was = computeCycle(d)!, r = toRoute(w);
      if (typeof r === "string") throw new Error(`${id}: ${r}`);
      expect(r.changed).toBe(false);
      w.route = r.route; w.plan = r.plan; w.law = r.law;
      const now = computeCycle(d)!, i = was.index.get((w.on as { point: string }).point)! * 2;
      expect(now.stop).toBeNull(); expect(now.period).toBeCloseTo(was.period, 9);
      for (const s of was.samples) { const q = now.samples[Math.round((s.t / now.period) * (now.samples.length - 1))]!; if (Math.abs(q.t - s.t) < 1e-9) expect(Math.hypot(q.q[i]! - s.q[i]!, q.q[i + 1]! - s.q[i + 1]!)).toBeLessThan(0.05); }
      const back = parseDoc(JSON.stringify(d)).motions.find((m) => m.id === w.id)!;
      expect(back.route).toEqual(w.route); expect(back.plan).toEqual(w.plan); expect(back.law).toEqual(w.law);
    }
  });
  it("spostando un punto i tratti che ci arrivano lo seguono", () => {
    const stop = (s: number) => ({ k: "r" as const, law: "cycloidal" as const, d: 0.4, s }), w = along(square(), [stop(40), stop(55), { k: "r", law: "cycloidal", d: 0.8 }]);
    expect(editRoute(w, (r) => { r.points[0]!.x = 60; r.points[1]!.x = 60; })).toBeNull();
    const rows = (w.plan as TablePlan).rows;
    expect(rows[0]!.s).toBeCloseTo(60, 9); expect(rows[1]!.s).toBeCloseTo(75, 9); expect((w.plan as TablePlan).total).toBeCloseTo(geoOf(w.route!).L, 9);
    // un punto in più su un lato non cambia niente, toglierlo nemmeno
    const law = structuredClone(w.law);
    expect(editRoute(w, (r) => insertPoint(r, 30).keep)).toBeNull();
    expect(w.route!.points).toHaveLength(4); w.law.forEach((s, i) => expect(s.to).toBeCloseTo(law[i]!.to, 6));
    expect(editRoute(w, (r) => dropPoint(r, 1))).toBeNull(); w.law.forEach((s, i) => expect(s.to).toBeCloseTo(law[i]!.to, 6));
    expect(editRoute(w, (r) => dropPoint(r, 0))).toMatch(/partenza/);
  });
  it("torna a posizioni, e un percorso rovinato non blocca l'apertura", () => {
    const { d, w } = demo("traiettoria"), r = toRoute(w);
    if (typeof r === "string") throw new Error(r);
    Object.assign(w, { route: r.route, plan: r.plan, law: r.law });
    const back = toPoints(w);
    expect(typeof back).toBe("object"); expect(back[back.length - 1]).toMatchObject({ to: 0, y: 0 });
    (w.route as { points: unknown }).points = [];
    const bad = parseDoc(JSON.stringify(d)).motions.find((m) => m.id === w.id)!;
    expect(bad.route).toBeUndefined(); expect(bad.plan).toBeUndefined(); expect(bad.law.length).toBeGreaterThan(0);
  });
});
