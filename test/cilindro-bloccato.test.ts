/** Lunghezza e corsa bloccate di cilindri e attuatori: sul foglio la misura resta, o la modifica non si fa. */
import { expect, it } from "vitest";
import { addCylinder, addLink, addPoint, cylinderFoot, defaultSteps, emptyDoc, holdCylinders, type MCylinder, type MechDoc, mergeDoc, parseDoc, pointOf } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { computeCycle, withPose } from "../src/sim/cycle";
import { fixDrive } from "../src/sim/inverse";
import { nudge, settle } from "../src/sim/settle";
import { EXAMPLES } from "../src/examples";

const len = (d: MechDoc, c: { a: string; b: string }) => { const a = pointOf(d, c.a)!, b = pointOf(d, c.b)!; return Math.hypot(a.x - b.x, a.y - b.y); };
/** leva incernierata in O (0, 0) con la punta in B (100, 0), spinta da un cilindro con il supporto in A (40, −80) */
function lever() {
  const d = emptyDoc("t"), O = addPoint(d, 0, 0), B = addPoint(d, 100, 0), A = addPoint(d, 40, -80);
  O.kind = A.kind = "ground";
  const l = addLink(d, [O.id, B.id]), c = addCylinder(d, A.id, B.id);
  c.length = 100; c.stroke = 20;
  return { d, O, A, B, l, c };
}
/** come il trascinamento: sposta, riassesta, riporta il cilindro alla sua misura */
function drag(d: MechDoc, id: string, x: number, y: number): MCylinder | null | false {
  const was = structuredClone(d); Object.assign(pointOf(d, id)!, { x, y });
  return settle(was, d, new Set([id])) && holdCylinders(d, was);
}

it("trascinando la leva il supporto segue, e trascinando il supporto il cilindro gira", () => {
  const { d, A, B, c } = lever();
  expect(cylinderFoot(d, c)!.id).toBe(A.id);
  expect(drag(d, B.id, 90, 40)).toBeNull(); expect([B.x, B.y]).toEqual([90, 40]); expect(len(d, c)).toBeCloseTo(100, 6);
  const at = { ...A }; expect(drag(d, A.id, 90, -200)).toBeNull(); expect([B.x, B.y]).toEqual([90, 40]); expect(A.x).toBeCloseTo(90, 6); expect(A.y).toBeCloseTo(-60, 6); expect(A).not.toEqual(at);
});
it("senza blocco la lunghezza segue il disegno", () => {
  const { d, B, c, A } = lever(); delete c.length; expect(drag(d, B.id, 90, 40)).toBeNull(); expect([A.x, A.y]).toEqual([40, -80]); expect(len(d, c)).toBeCloseTo(130, 6);
});
it("con il supporto Fisso l'attacco gira attorno, e se la leva è fissa anche lei non si muove", () => {
  const { d, A, B, c } = lever(); A.locked = true;
  expect(drag(d, B.id, 90, 40)).toBeNull(); expect([A.x, A.y]).toEqual([40, -80]); expect(len(d, c)).toBeCloseTo(100, 6); expect(B.y).toBeGreaterThan(5);
  const q = structuredClone(d); expect(nudge(d, [B.id], 0, 5)).toBe(true); expect(len(d, c)).toBeCloseTo(100, 6); expect(d).not.toEqual(q);
  // il supporto con un altro elemento non si sposta da solo
  delete A.locked; const E = addPoint(d, 0, -100); addLink(d, [A.id, E.id]); expect(cylinderFoot(d, c)).toBeUndefined();
  pointOf(d, A.id)!.x += 30; expect(holdCylinders(d)).toBe(c);
});
it("un cilindro senza attacchi liberi resta rigido anche quando si gira il resto", () => {
  const { d, O, A, B, l, c } = lever(); A.locked = true;
  const E = addPoint(d, 60, 80), G = addPoint(d, 160, 80); G.kind = "ground"; const m = addLink(d, [B.id, E.id]), n = addLink(d, [E.id, G.id]);
  const q = withPose(d, { type: "angle", a: m.id, b: n.id }, 20);
  expect(q).toBeNull(); delete c.length; expect(withPose(d, { type: "angle", a: l.id, b: m.id }, 110)).not.toBeNull(); expect(O.x).toBe(0);
});
it("un corsoio mosso da un cilindro bloccato resta sulla sua guida", () => {
  const d = emptyDoc("t"), A = addPoint(d, 0, 0), S = addPoint(d, 100, 0), P = addPoint(d, 160, 60), O = addPoint(d, 220, 0); A.kind = O.kind = "ground"; A.locked = true;
  d.guides.push({ id: "g1", point: S.id, on: { type: "ground", angle: 0 } }); addLink(d, [S.id, P.id]); addLink(d, [P.id, O.id]);
  const c = addCylinder(d, A.id, S.id); c.length = 100;
  expect(drag(d, P.id, 170, 70)).toBeNull(); expect([S.x, S.y]).toEqual([100, 0]); expect(len(d, c)).toBeCloseTo(100, 9);
});
it("appena disegnato, segue l'attacco che non si trascina", () => {
  const d = emptyDoc("t"), a = addPoint(d, 0, 0), b = addPoint(d, 100, 0), c = addCylinder(d, a.id, b.id); c.length = 100;
  expect(drag(d, a.id, 0, 50)).toBeNull(); expect([a.x, a.y]).toEqual([0, 50]); expect(len(d, c)).toBeCloseTo(100, 6);
  expect(drag(d, b.id, 200, 50)).toBeNull(); expect([b.x, b.y]).toEqual([200, 50]); expect(len(d, c)).toBeCloseTo(100, 6);
});
it("in Simula il cilindro fa la sua corsa lo stesso", () => {
  const { d, c } = lever(); expect(analyse(d).ok).toBe(true); const y = computeCycle(d)!, i = y.index.get(c.a)! * 2, j = y.index.get(c.b)! * 2;
  const L = y.samples.map((s) => Math.hypot(s.q[i]! - s.q[j]!, s.q[i + 1]! - s.q[j + 1]!)); expect(Math.min(...L)).toBeCloseTo(100, 5); expect(Math.max(...L)).toBeCloseTo(120, 5);
});
it("file, copia e file che non tornano con il disegno", () => {
  const { d, c } = lever(); c.hold = true; c.axis = { law: defaultSteps(20), stroke: 30, hold: true };
  const r = parseDoc(JSON.stringify(d)); expect(r.cylinders[0]).toEqual(c);
  const two = structuredClone(d); mergeDoc(two, d, 300, 0); expect(two.cylinders[1]).toMatchObject({ length: 100, hold: true, axis: { stroke: 30, hold: true } });
  c.length = 90; delete c.axis.stroke; const x = parseDoc(JSON.stringify(d)).cylinders[0]!; expect(x.length).toBeUndefined(); expect(x.axis!.hold).toBeUndefined();
});
it("la corsa bloccata non cambia nemmeno con «Fissa»", () => {
  const d = EXAMPLES.find((e) => e.id === "voluto-leva")!.build(), c = d.cylinders[0]!; delete c.axis; d.motions[0]!.law = [{ time: 1, to: 20, profile: "cycloidal" }, { time: 1, to: 0, profile: "cycloidal" }];
  c.stroke = 7; const y = computeCycle(d)!, free = fixDrive(d, y, d.motions[0]!.id); if (typeof free === "string") throw new Error(free);
  const S = free.doc.cylinders[0]!.stroke; expect(S).not.toBeCloseTo(7, 1);
  c.hold = true; expect(fixDrive(d, y, d.motions[0]!.id)).toMatch(/corsa bloccata a 7,0 mm/);
  c.stroke = S; expect(typeof fixDrive(d, y, d.motions[0]!.id)).toBe("object");
});
