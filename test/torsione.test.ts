import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { addPoint, addLink, linkOf, mergeDoc, mergePoints, parseDoc, pointOf, removeItems, type MechDoc } from "../src/model/doc";
import { addTorsion, arms, coil, deflection, fitTorsion, torsionPairs, torsionState, torsionTorque, tuneTorsions } from "../src/model/torsion";
import { toDxf } from "../src/model/dxf";
import { byKind } from "../src/model/kinds";
import { mechanisms, ownersOf } from "../src/model/layers";
import { branch, buildTree } from "../src/model/tree";
import { computeCycle, linkValue, unwrap } from "../src/sim/cycle";
import { computeForces, torsionBends } from "../src/sim/forces";
import { csv } from "../src/sim/results";
import { EXAMPLES } from "../src/examples";

const file = (id: string): MechDoc => parseDoc(readFileSync(new URL(`./e2e/dati/molla-${id}.motiontrack`, import.meta.url), "utf8"));
const four = () => EXAMPLES.find((e) => e.id === "quadrilatero")!.build();
const run = (d: MechDoc) => { const c = computeCycle(d)!; return { c, F: computeForces(d, c)! }; };
const spin = (d: MechDoc, a: number, link: string, o: string) => { const O = pointOf(d, o)!, c = Math.cos(a), s = Math.sin(a); for (const id of linkOf(d, link)!.points) if (id !== o) { const p = pointOf(d, id)!, x = p.x - O.x, y = p.y - O.y; p.x = O.x + c * x - s * y; p.y = O.y + s * x + c * y; } };
/** leva a 0° su un supporto, senza altro */
const lever = () => { const d = four(); d.points = []; d.links = []; d.motors = []; d.shafts = []; const o = addPoint(d, 0, 0, "ground"), p = addPoint(d, 100, 0), l = addLink(d, [o.id, p.id]); return { d, o, p, l, t: addTorsion(d, o.id, null, l.id) }; };

it("coppia, stato, bracci e spira", () => {
  const { d, t } = lever(), at = (id: string) => pointOf(d, id)!;
  expect([torsionTorque(t, 30), torsionTorque(t, -5)]).toEqual([3000, 0]);
  expect([torsionState(t, -1), torsionState(t, 0), torsionState(t, 120), torsionState(t, 121)]).toEqual(["slack", "ok", "ok", "over"]);
  expect(arms(d, t, at)).toEqual({ a: -150, b: 0 }); t.dir = -1; expect(arms(d, t, at).a).toBe(150);
  // caricandosi si avvolge di più, e finisce sul braccio mobile
  for (const dir of [1, -1] as const) { t.dir = dir; const w = (a1: number) => { t.a1 = a1; const g = arms(d, t, at), c = coil(t, g); expect(Math.abs(((c.at(-2)!.deg - g.b) % 360 + 540) % 360 - 180)).toBeLessThan(1e-9); return Math.abs(c.at(-2)!.deg - c[1]!.deg); }; expect(w(50) - w(20)).toBeCloseTo(30, 9); }
});
it("girando l'elemento cambia α1 e il braccio fisso resta; bloccata, il braccio segue", () => {
  for (const dir of [1, -1] as const) {
    const { d, o, l, t } = lever(), at = (id: string) => pointOf(d, id)!; t.dir = dir; const was = structuredClone(d), a = arms(d, t, at).a;
    spin(d, Math.PI / 9, l.id, o.id); tuneTorsions(d, was); expect(t.a1).toBeCloseTo(30 - 20 * dir, 6); expect(arms(d, t, at).a).toBeCloseTo(a, 6);
    // trascinando avanti e indietro si torna al valore di prima, anche passando da scarica
    spin(d, (dir * Math.PI) / 2, l.id, o.id); tuneTorsions(d, was, true); expect(t.a1).toBeLessThan(0);
    for (const p of d.points) Object.assign(p, pointOf(was, p.id)!); tuneTorsions(d, was, true); expect(t.a1).toBe(30);
    t.locks = ["a1"]; spin(d, 0.3, l.id, o.id); tuneTorsions(d, was); expect(t.a1).toBe(30);
  }
});
it("un α1 scritto a mano resta, e una molla girata intera non cambia", () => {
  const { d, o, l, t } = lever(), was = structuredClone(d); t.a1 = 45; tuneTorsions(d, was); expect(t.a1).toBe(45);
  spin(d, 1, l.id, o.id); tuneTorsions(d, was, false, new Set([t.id])); expect(t.a1).toBe(45);
});
it("telaio: la coppia del motore cambia di quella della molla per il rapporto delle velocità", () => {
  const d = four(), a = run({ ...d, loads: [{ point: d.links[1]!.points[0]!, fx: 0, fy: 0, resist: 0, mass: 0.001 }] });
  const rocker = d.links.find((l) => l.points.some((p) => pointOf(d, p)!.kind === "ground") && l.id !== d.motors[0]!.link)!, o = rocker.points.find((p) => pointOf(d, p)!.kind === "ground")!;
  for (const dir of [1, -1] as const) {
    const e = structuredClone(d); e.loads = [{ point: d.links[1]!.points[0]!, fx: 0, fy: 0, resist: 0, mass: 0.001 }]; const t = addTorsion(e, o, null, rocker.id); t.dir = dir; t.a1 = 90; t.am = 200;
    const b = run(e), ang = unwrap(b.c.samples.map((s) => linkValue(e, b.c, s, rocker.id, "angle")));
    b.c.samples.forEach((s, i) => {
      expect(b.F.torsions[0]!.bend[i]!).toBeCloseTo(90 - dir * (ang[i]! - ang[0]!), 5);
      const W = (dir * b.F.torsions[0]!.torque[i]!) / 1000 * linkValue(e, b.c, s, rocker.id, "omega");
      expect(b.F.drivers[0]!.power[i]! - a.F.drivers[0]!.power[i]!).toBeCloseTo(-W, 6);
    });
  }
});
it("tra due aste: lavora l'angolo relativo, e la potenza torna", () => {
  const d = four(), crank = linkOf(d, d.motors[0]!.link)!, rod = d.links.find((l) => l !== crank && l.points.some((p) => crank.points.includes(p)))!, at = rod.points.find((p) => crank.points.includes(p))!;
  const rocker = d.links.find((l) => l !== crank && l !== rod)!, pin = rocker.points.find((p) => rod.points.includes(p))!;
  expect(torsionPairs(d, at)).toEqual([{ a: crank.id, b: rod.id }]);
  const t = addTorsion(d, pin, rod.id, rocker.id); t.a1 = 100; t.k = 50; const { c, F } = run(d);
  c.samples.forEach((s, i) => { const w = linkValue(d, c, s, rocker.id, "omega") - linkValue(d, c, s, rod.id, "omega"); expect(F.drivers[0]!.power[i]!).toBeCloseTo((-F.torsions[0]!.torque[i]! / 1000) * w, 6); });
  // sulla manovella che gira la molla si avvolge di un giro intero
  const e = four(); const x = addTorsion(e, crank.points.find((p) => pointOf(e, p)!.kind === "ground")!, null, crank.id), b = torsionBends(e, computeCycle(e)!, x); expect(Math.abs(b.at(-1)! - b[0]!)).toBeCloseTo(360, 4);
});
it("cerniere ammesse, unione, eliminazione e copia", () => {
  const { d, o, p, l, t } = lever(); expect(torsionPairs(d, o.id)).toEqual([{ a: null, b: l.id }]); expect(torsionPairs(d, p.id)).toEqual([]);
  const q = addPoint(d, 0, 0, "ground"), m = addLink(d, [q.id, addPoint(d, 0, 80).id]); expect(mergePoints(d, o.id, q.id)).toBeNull(); expect(t.at).toBe(q.id); expect(torsionPairs(d, q.id)).toHaveLength(3);
  addTorsion(d, q.id, l.id, m.id).a1 = 12; expect(mechanisms(d)).toHaveLength(1);
  const two = structuredClone(d); mergeDoc(two, d, 300, 0); expect(two.torsions.map((x) => x.name)).toEqual(["MT1", "MT2", "MT3", "MT4"]); expect(two.torsions[3]!.a1).toBe(12); expect(linkOf(two, two.torsions[3]!.a!)!.points).toContain(two.torsions[3]!.at);
  removeItems(d, new Set([m.id])); expect(d.torsions).toEqual([t]);
  expect(parseDoc(JSON.stringify(d)).torsions).toEqual(d.torsions);
  removeItems(d, new Set([t.id])); expect(d.torsions).toEqual([]); expect(pointOf(d, q.id)).toBeDefined();
  const broken = JSON.parse(JSON.stringify(two)); broken.torsions[0].b = "zzz"; expect(parseDoc(JSON.stringify(broken)).torsions).toHaveLength(3);
});
it("tipi, gerarchia, DXF e CSV; adattamento alla corsa", () => {
  const d = file("leva"), g = d.points.filter((p) => p.kind === "ground").find((p) => torsionPairs(d, p.id).some((x) => x.a === null && linkOf(d, x.b)!.id !== d.motors[0]!.link))!, x = torsionPairs(d, g.id)[0]!, t = addTorsion(d, g.id, x.a, x.b);
  expect(byKind(d).spring).toEqual([{ id: t.id, pick: [t.id] }]); expect(ownersOf(d, t.id)).toEqual([t]);
  expect(buildTree(d).flatMap(branch).filter((n) => n.id === t.id)).toHaveLength(1);
  expect(toDxf(d, (id) => pointOf(d, id)!, [], new Map())).toContain("8\nMOLLE");
  const { c, F } = run(d); expect(csv(d, c, F).split("\n")[0]).toContain("molla MT1 coppia [N·mm]");
  const b = F.torsions[0]!.bend; fitTorsion(t, Math.min(...b), Math.max(...b), true); const now = torsionBends(d, c, t); expect(Math.min(...now)).toBeGreaterThanOrEqual(9.99); expect(t.am).toBeGreaterThan(Math.max(...now));
  expect(deflection(d, t, (id) => pointOf(d, id)!)).toBe(t.a1);
});
