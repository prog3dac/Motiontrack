import { describe, expect, it } from "vitest";
import { fourBar } from "../src/examples";
import { addCam, addCamBody, addGroundGuide, addLink, addPoint, defaultLaw, emptyDoc, linkOf, type MechDoc, mergeDoc, mergedInto, parseDoc, pointOf, removeItems, setLoad } from "../src/model/doc";
import { disconnect } from "../src/model/joints";
import { nameMotors } from "../src/model/motors";
import { alignShafts, addShaft, coaxialLinks, joinShaft, linksOn, motorAt, motorOn, removeShaft, renameShaft, shaftGroups, shaftLinks, shaftOf, splitShaft } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { camDir } from "../src/sim/cam";
import { computeCycle, withPose } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { applyShape } from "../src/sim/apply";
import { shapeChange } from "../src/sim/settle";
import { shapeOf } from "../src/sim/sketch";

/** quadrilatero con una seconda leva D–E sulla cerniera del bilanciere, carica in punta */
function twoLevers(rigid = false) {
  const d = fourBar(40, 120, 80, 100), [crank, , rocker] = d.links.map((l) => l.id) as [string, string, string], D = d.points.find((p) => p.kind === "ground" && p.x === 100)!;
  const e = addPoint(d, 150, -60);
  const lever = rigid ? rocker : addLink(d, [D.id, e.id]).id;
  if (rigid) linkOf(d, rocker)!.points.push(e.id);
  setLoad(d, e.id, { fx: 30, fy: -50, mass: 2 });
  nameMotors(d); alignShafts(d);
  return { d, crank, rocker, lever, D: D.id, e: e.id };
}
const nameOf = (d: MechDoc, link: string) => shaftOf(d, linkOf(d, link)!.shaft)?.name;
const angle = (d: MechDoc, a: string, b: string, q: ArrayLike<number>) => { const i = (id: string) => 2 * d.points.findIndex((p) => p.id === id); return Math.atan2(q[i(b) + 1]! - q[i(a) + 1]!, q[i(b)]! - q[i(a)]!); };

describe("alberi", () => {
  it("due leve sulla stessa cerniera sono folli finché non si calettano; poi si comportano come un corpo solo", () => {
    const { d, rocker, lever, D, e } = twoLevers();
    expect(d.links.map((l) => nameOf(d, l.id))).toEqual(["AL1", undefined, "AL2", "AL3"]);
    expect(analyse(d)).toMatchObject({ dof: 2, ok: false });
    expect(joinShaft(d, lever, rocker)).toBeNull();
    expect(shaftLinks(d, lever).map((l) => l.id)).toEqual([rocker, lever]);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true });
    const one = twoLevers(true).d, a = computeCycle(d)!, b = computeCycle(one)!;
    expect(a.samples).toHaveLength(b.samples.length);
    const C = linkOf(d, rocker)!.points.find((p) => p !== D)!, key = (q: ArrayLike<number>) => Math.cos(angle(d, D, e, q) - angle(d, D, C, q));
    a.samples.forEach((s, i) => {
      s.q.forEach((v, k) => { expect(v).toBeCloseTo(b.samples[i]!.q[k]!, 5); });
      s.a.forEach((v, k) => { expect(Math.abs(v - b.samples[i]!.a[k]!)).toBeLessThan(1e-3 * (1 + Math.abs(v))); });
      expect(key(s.q)).toBeCloseTo(key(a.samples[0]!.q), 9);
    });
    const F = computeForces(d, a)!, G = computeForces(one, b)!, near = (x: number[], y: number[]) => x.forEach((v, i) => expect(Math.abs(v - y[i]!)).toBeLessThan(1e-3 * (1 + Math.abs(v))));
    expect(Math.max(...F.drivers[0]!.effort.map(Math.abs))).toBeGreaterThan(0.1);
    near(F.drivers[0]!.effort, G.drivers[0]!.effort);
    for (const j of F.joints) near(j.force, G.joints.find((x) => x.point === j.point)!.force);
  });
  it("un albero ha un centro solo: chi gira altrove non si caletta e niente cambia", () => {
    const { d, crank, rocker } = twoLevers(), was = structuredClone(d);
    expect(joinShaft(d, crank, rocker)).toMatch(/un centro solo/);
    expect(joinShaft(d, d.links[1]!.id, rocker)).toMatch(/cerniera a telaio/);
    expect(d).toEqual(was);
  });
  it("cerniere sovrapposte diventano una sola", () => {
    const { d, rocker } = twoLevers(), o = addPoint(d, 100, 0, "ground"), p = addPoint(d, 100, 70), l = addLink(d, [o.id, p.id]).id;
   
    expect(coaxialLinks(d, l)).toHaveLength(3);
    expect(joinShaft(d, l, rocker)).toBeNull();
    expect(pointOf(d, o.id)).toBeUndefined();
    expect(shaftLinks(d, rocker)).toHaveLength(2);
    expect(analyse(d).dof).toBe(2);
  });
  it("un motore solo per albero: resta quello di chi riceve, altrimenti arriva con l'elemento", () => {
    const { d, rocker, lever, D } = twoLevers();
    d.motors = [{ id: "m1", name: "M1", pivot: D, link: lever, rpm: 30 }, { id: "m2", name: "M2", pivot: D, link: rocker, rpm: 50 }];
    const one = structuredClone(d);
    expect(joinShaft(one, lever, rocker)).toBeNull();
    expect(one.motors.map((m) => m.id)).toEqual(["m2"]);
    expect(motorAt(one, lever)!.id).toBe("m2");
    d.motors.pop();
    expect(joinShaft(d, lever, rocker)).toBeNull();
    expect(motorAt(d, rocker)!.id).toBe("m1");
    // reso folle chi lo portava, il motore resta all'albero
    splitShaft(d, lever);
    expect(motorAt(d, lever)).toBeUndefined(); expect(motorAt(d, rocker)!.id).toBe("m1");
    expect(linkOf(d, lever)!.shaft).not.toBe(linkOf(d, rocker)!.shaft);
  });
  it("un motore che segue un movimento voluto non si toglie da solo", () => {
    const { d, rocker, lever, D } = twoLevers();
    d.motors = [{ id: "m1", name: "M1", pivot: D, link: lever, rpm: 30 }, { id: "m2", name: "M2", pivot: D, link: rocker, rpm: 50 }];
    d.motions.push({ id: "w1", driver: "m1", on: { type: "turn", link: lever, pivot: D }, law: [{ t: 1, to: 0, profile: "cycloidal" }] as never });
    expect(joinShaft(d, lever, rocker)).toMatch(/M1 segue un movimento voluto/);
    expect(d.motors).toHaveLength(2);
  });
  it("eliminando o staccando l'elemento che porta il motore, il motore resta all'albero", () => {
    const make = () => { const x = twoLevers(); x.d.motors = [{ id: "m1", name: "M1", pivot: x.D, link: x.lever, rpm: 30 }]; joinShaft(x.d, x.lever, x.rocker); return x; };
    let x = make();
    removeItems(x.d, new Set([x.lever]));
    expect(x.d.motors).toMatchObject([{ id: "m1", link: x.rocker }]);
    x = make();
    disconnect(x.d, { type: "hinge", element: x.lever, at: x.D, others: [x.rocker] });
    alignShafts(x.d);
    expect(x.d.motors).toMatchObject([{ id: "m1", link: x.rocker }]);
    expect(linkOf(x.d, x.lever)!.shaft).toBeUndefined();
    // tolta la cerniera dall'Editor
    x = make();
    const s = shapeOf(x.d, x.rocker);
    expect(applyShape(x.d, x.rocker, s)!.doc.motors).toHaveLength(1);
  });
  it("il nome si cambia per tutto l'albero; uno già usato non caletta", () => {
    const { d, rocker, lever } = twoLevers();
    joinShaft(d, lever, rocker);
    expect(renameShaft(d, linkOf(d, lever)!.shaft!, "Uscita")).toBe(true);
    expect(nameOf(d, rocker)).toBe("Uscita");
    expect(renameShaft(d, linkOf(d, lever)!.shaft!, "uscita")).toBe(true);
    expect(renameShaft(d, linkOf(d, lever)!.shaft!, "al1")).toBe(false);
    expect(shaftGroups(d).map((g) => g.length)).toEqual([1, 2]);
  });
  it("salvataggio e copia: gli elementi restano calettati, la copia su un albero nuovo", () => {
    const { d, rocker, lever } = twoLevers();
    joinShaft(d, lever, rocker);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    mergeDoc(d, structuredClone(d), 400, 0); alignShafts(d);
    expect(shaftGroups(d).map((g) => g.length)).toEqual([1, 2, 1, 2]);
    expect(new Set(shaftGroups(d).map((g) => g[0]!.shaft)).size).toBe(4);
    expect(analyse(d)).toMatchObject({ dof: 2, ok: true });
  });
  it("nei file di prima lo stesso nome su centri diversi non vale; senza nomi gli elementi sono folli", () => {
    const { d, crank, rocker, lever } = twoLevers();
    for (const l of [crank, rocker, lever]) linkOf(d, l)!.shaft = "AL1";
    d.links[1]!.shaft = "X";
    const old = () => { const { shafts: _, ...x } = structuredClone(d); return JSON.stringify({ ...x, version: 1 }); };
    const r = parseDoc(old());
    expect(r.links.map((l) => nameOf(r, l.id))).toEqual(["AL2", undefined, "AL1", "AL1"]);
    for (const l of d.links) delete l.shaft;
    expect(shaftGroups(parseDoc(old())).map((g) => g.length)).toEqual([1, 1, 1]);
  });
  it("tolta la manovella restano supporto, albero e motore; l'asta nuova li ritrova", () => {
    const { d, crank } = twoLevers(), A = linkOf(d, crank)!.points[0]!, [m] = structuredClone(d.motors);
    removeItems(d, new Set([crank]));
    expect(d.shafts.find((s) => s.at === A)).toMatchObject({ name: "AL1" });
    expect(d.motors).toEqual([{ ...m, link: "" }]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    // un motore che non muove niente non entra nel calcolo, ma si dice
    expect(analyse(d).drivers).toBe(0);
    expect(analyse(d).issues.map((i) => i.text).join()).toMatch(/M1 è sull'albero AL1, che non porta niente/);
    expect(computeCycle(d)).toBeNull();
    const l = addLink(d, [A, addPoint(d, 0, 30).id]); alignShafts(d);
    expect(motorAt(d, l.id)).toMatchObject({ id: "m1", link: l.id });
    expect(d.shafts.filter((s) => s.at === A)).toHaveLength(1);
  });
  it("un albero vuoto messo a mano resta; quello di un'asta folle se ne va con lei", () => {
    const { d, lever, D } = twoLevers(), s = addShaft(d, D, true);
    removeItems(d, new Set([lever]));
    expect(d.shafts.filter((x) => x.at === D).map((x) => x.id)).toEqual([linkOf(d, d.links[2]!.id)!.shaft, s.id]);
    expect(joinShaft(d, d.links[2]!.id, s.id)).toBeNull();
    expect(linksOn(d, s.id)).toHaveLength(1);
    splitShaft(d, d.links[2]!.id);
    expect(linksOn(d, s.id)).toHaveLength(0);
    removeShaft(d, s.id);
    expect(motorOn(d, s.id)).toBeUndefined(); expect(shaftOf(d, s.id)).toBeUndefined();
    // senza supporto l'albero non sta in piedi
    const t = addShaft(d, D, true); pointOf(d, D)!.kind = "free"; alignShafts(d);
    expect(shaftOf(d, t.id)).toBeUndefined();
  });
  it("l'angolo tra due elementi calettati si può cambiare", () => {
    const { d, rocker, lever, D, e } = twoLevers();
    joinShaft(d, lever, rocker);
    const C = linkOf(d, rocker)!.points.find((p) => p !== D)!, q = withPose(d, { type: "angle", a: rocker, b: lever }, 90)!;
    expect(q).not.toBeNull();
    expect(Math.abs(Math.sin(angle(d, D, e, q) - angle(d, D, C, q)))).toBeCloseTo(1, 6);
  });
  it("due camme calettate hanno un motore solo e lo stesso verso", () => {
    const d = twoLevers().d;
    d.points = []; d.links = []; d.shafts = []; d.motors = []; d.guides = []; d.loads = [];
    const o = addPoint(d, 0, 0, "ground"), bodies = [90, 210].map((deg) => {
      const a = (deg * Math.PI) / 180, body = addCamBody(d, o.id, 20), q = addPoint(d, 60 * Math.cos(a), 60 * Math.sin(a)), t = addPoint(d, 130 * Math.cos(a), 130 * Math.sin(a));
      addLink(d, [q.id, t.id]); addGroundGuide(d, q.id, deg); addGroundGuide(d, t.id, deg);
      addCam(d, body.id, o.id, q.id, 8, defaultLaw(10));
      return body.id;
    }) as [string, string];
    d.motors = [{ id: "m1", name: "M1", pivot: o.id, link: bodies[0], rpm: -40 }];
   
    expect(joinShaft(d, bodies[1], bodies[0])).toBeNull();
    expect(d.cams.map((c) => camDir(d, c))).toEqual([-1, -1]);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true, issues: [] });
    expect(computeCycle(d)!.period).toBeCloseTo(1.5, 9);
  });
});

describe("supporti sovrapposti", () => {
  it("calettare li unisce: la cerniera confluita si riconosce, quella eliminata no", () => {
    const d = emptyDoc(), A = addPoint(d, 0, 0, "ground"), B = addPoint(d, 0, 0, "ground");
    A.locked = B.locked = true;
    const a = addLink(d, [A.id, addPoint(d, 50, 0).id]), b = addLink(d, [B.id, addPoint(d, 0, 50).id]);
    alignShafts(d);
    const before = structuredClone(d), cut = structuredClone(d);
    expect(joinShaft(d, b.id, a.id)).toBeNull();
    expect(mergedInto(before, d, B.id)).toMatchObject({ id: A.id, locked: true });
    expect(shapeChange(before, d, b.id)).toBeLessThan(1e-9);
    removeItems(cut, new Set([B.id, b.id]));
    expect(mergedInto(before, cut, B.id)).toBeUndefined();
  });
});
