import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { addPoint, addSpring, fitSpring, mergeDoc, pointOf, removeItems, tuneSprings, type MechDoc, parseDoc, springForce, springState } from "../src/model/doc";
import { computeCycle, pointValue } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { toDxf } from "../src/model/dxf";
import { filterKinds, byKind } from "../src/model/kinds";
import { addLayer, layerIds, ownersOf, putInLayer, visibleIds } from "../src/model/layers";
import { branch, buildTree } from "../src/model/tree";
import { csv } from "../src/sim/results";
/** meccanismi di prova, usati anche nel browser: camma che perde il rullo, leva con un peso, ribalta con cilindro */
const trialDoc = (id: string): MechDoc => parseDoc(readFileSync(new URL(`./e2e/dati/molla-${id}.motiontrack`, import.meta.url), "utf8"));
const run = (d: MechDoc) => { const c = computeCycle(d)!; return { c, F: computeForces(d, c)! }; };
const make = (over: object) => { const d = trialDoc("camma"), g = addPoint(d, 0, 180, "ground"), top = d.points.find((p) => p.y === 110)!; return { d, top, r: Object.assign(addSpring(d, g.id, top.id), over) }; };
it("forza e stato dei tre tipi", () => {
  const a = make({ type: "push", lo: 80, lb: 30, k: 2 }).r;
  expect([springForce(a, 80), springForce(a, 50), springForce(a, 90)]).toEqual([0, 60, 0]);
  expect([springState(a, 85), springState(a, 50), springState(a, 30), springState(a, 29)]).toEqual(["slack", "ok", "ok", "short"]);
  const b = make({ type: "pull", lo: 50, p: 10, k: 3 }).r;
  expect([springForce(b, 50), springForce(b, 60), springForce(b, 40)]).toEqual([-10, -40, 0]);
  const c = make({ type: "gas", l1: 300, c: 100, f: 200, i: 30 }).r;
  expect(springForce(c, 300)).toBe(200); expect(springForce(c, 250)).toBeCloseTo(230, 9); expect(springForce(c, 200)).toBeCloseTo(260, 9);
  expect([springState(c, 301), springState(c, 300), springState(c, 200), springState(c, 199)]).toEqual(["long", "ok", "ok", "short"]);
});
it("camma: contatto = m(g+a) + molla", () => {
  const { d, top } = make({ lo: 85, lb: 20, k: 2, locks: ["lo", "k"] }), { c, F } = (tuneSprings(d), run(d)), i = c.index.get(top.id)!;
  let n = 0;
  F.cams[0]!.force.forEach((f, j) => { const s = c.samples[j]!, S = 2 * (85 - (180 - s.q[2 * i + 1]!)); expect(F.springs[0]!.force[j]!).toBeCloseTo(S, 5); if (Math.abs(pointValue(s, i, "v")) < 1e-9) { n++; expect(f).toBeCloseTo(1.5 * (9.80665 + s.a[2 * i + 1]! / 1000) + S, 5); } });
  expect(n).toBeGreaterThan(20);
  expect(parseDoc(JSON.stringify(d)).springs).toEqual(d.springs);
});
it("la potenza della molla si ritrova nell'azionamento", () => {
  for (const id of ["leva", "ribalta"]) for (const type of ["push", "pull", "gas"] as const) {
    const d = trialDoc(id), a = run(d), p = d.points.find((x) => x.trace)!, g = addPoint(d, p.x - 40, p.y + 350, "ground"), r = addSpring(d, g.id, p.id);
    r.type = type; const i = a.c.index.get(p.id)!, Ls = a.c.samples.map((s) => Math.hypot(s.q[2 * i]! - g.x, s.q[2 * i + 1]! - g.y)); r.lo = type === "pull" ? Math.min(...Ls) - 1 : Math.max(...Ls) + 1; r.l1 = Math.max(...Ls); r.locks = ["lo"]; fitSpring(r, Math.min(...Ls), Ls[0]!);
    for (const L of Ls) expect(springState(r, L)).toBe("ok");
    const b = run(d);
    b.c.samples.forEach((s, j) => { const dx = s.q[2 * i]! - g.x, dy = s.q[2 * i + 1]! - g.y, W = (b.F.springs[0]!.force[j]! * (dx * s.v[2 * i]! + dy * s.v[2 * i + 1]!)) / Math.hypot(dx, dy) / 1000; expect(b.F.drivers[0]!.power[j]! - a.F.drivers[0]!.power[j]!).toBeCloseTo(-W, 4); });
  }
});
it("spostando gli attacchi cambia f1, Lo cambia solo con f1 bloccata", () => {
  for (const [type, lo, f] of [["push", 90, 20], ["pull", 50, 20]] as const) {
    const { d, r } = make({ type, lo, k: 2, p: 5 }), foot = d.points.find((p) => p.id === r.a)!, up = type === "push" ? 10 : -10;
    tuneSprings(d); expect([r.lo, r.f1]).toEqual([lo, f]); expect(Math.abs(springForce(r, 70))).toBe(type === "push" ? 40 : 45);
    foot.y += up; tuneSprings(d); expect([r.lo, r.f1]).toEqual([lo, 10]);
    r.locks = ["lo"]; foot.y -= up; tuneSprings(d); expect([r.lo, r.f1]).toEqual([lo, 20]);
    r.locks = ["f1"]; foot.y += 10; tuneSprings(d); expect([r.lo, r.f1]).toEqual([lo + 10, 20]);
  }
});
it("Lo e f1 bloccate: resta lunga uguale, o la modifica non si fa", () => {
  const { d, r, top } = make({ lo: 90 }), foot = d.points.find((p) => p.id === r.a)!; tuneSprings(d); r.locks = ["lo", "f1"];
  const before = structuredClone(d); foot.x = 50; expect(tuneSprings(d, before)).toBeNull(); expect(Math.hypot(foot.x - top.x, foot.y - top.y)).toBeCloseTo(70, 6); expect([r.lo, r.f1]).toEqual([90, 20]);
  expect(parseDoc(JSON.stringify(d)).springs[0]).toEqual(r);
  foot.locked = true; top.y = 100; expect(tuneSprings(d, before)).toBe(r);
});
it("oltre Lo la freccia è zero; a gas L1 segue il disegno se è libera", () => {
  const { d, r } = make({ lo: 60 }), foot = d.points.find((p) => p.id === r.a)!; tuneSprings(d); expect(r.f1).toBe(0); expect(springState(r, 70)).toBe("slack");
  r.type = "gas"; foot.y = 200; tuneSprings(d); expect(r.l1).toBe(90); r.locks = ["l1"]; const was = structuredClone(d); foot.x = 60; expect(tuneSprings(d, was)).toBeNull(); expect(r.l1).toBe(90); expect(Math.hypot(foot.x, foot.y - 110)).toBeCloseTo(90, 6); foot.locked = true; foot.x = 0; foot.y = 180; expect(tuneSprings(d, was)).toBe(r); delete foot.locked;
  r.type = "pull"; r.locks = []; fitSpring(r, 50, 70); r.type = "push"; fitSpring(r, 50, 70); expect(r.lo).toBe(77); r.type = "pull"; fitSpring(r, 50, 70); expect(r.lo).toBe(63);
});
it("livelli, tipi e gerarchia: la molla è un elemento come gli altri", () => {
  const { d, r } = make({}); tuneSprings(d);
  const y = addLayer(d); expect(layerIds(d, r)).toEqual(["y1"]); putInLayer(d, [r.id], y.id, true); putInLayer(d, [r.id], "y1", false);
  expect(ownersOf(d, r.a)).toEqual([r]); y.hidden = true;
  const on = visibleIds(d)!; expect([on.has(r.id), on.has(r.a), on.has(r.b)]).toEqual([false, false, true]);
  expect(byKind(d).spring).toEqual([{ id: r.id, pick: [r.id] }]);
  const f = filterKinds(d, null, new Set(["spring"]))!; expect([f.has(r.id), f.has(r.b)]).toEqual([false, true]);
  const rows = buildTree(d), foot = rows.find((n) => n.id === r.a)!; expect(foot.kids.map((n) => [n.kind, n.id])).toEqual([["spring", r.id]]);
  expect(rows.flatMap(branch).filter((n) => n.id === r.id)).toHaveLength(1);
  expect(parseDoc(JSON.stringify(d)).springs[0]!.layers).toEqual([y.id]);
});
it("copia, eliminazione, DXF e CSV", () => {
  const { d, r } = make({ locks: ["lo", "f1"] }), n = d.points.length; tuneSprings(d);
  const dxf = (x: MechDoc) => toDxf(x, (id) => pointOf(x, id)!, [], new Map());
  expect(dxf(d)).toContain("8\nMOLLE"); expect(dxf(trialDoc("camma"))).not.toContain("MOLLE");
  const { c, F } = run(d); expect(csv(d, c, F).split("\n").find((x) => x.includes("forza [N]"))).toContain("molla ML1 lunghezza [mm]");
  const two = structuredClone(d); mergeDoc(two, d, 300, 0); expect(two.springs.map((x) => x.name)).toEqual(["ML1", "ML2"]); expect(two.springs[1]!.locks).not.toBe(d.springs[0]!.locks); expect(two.springs[1]!.lo).toBe(r.lo);
  removeItems(d, new Set([r.id])); expect(d.springs).toEqual([]); expect(d.points).toHaveLength(n - 1);
});
