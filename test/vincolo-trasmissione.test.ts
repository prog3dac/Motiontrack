import { describe, expect, it } from "vitest";
import { fourBar } from "../src/examples";
import { addBelt, alignBelts, beltNet } from "../src/model/belts";
import { chainTo, isMoved, netSource } from "../src/model/chain";
import { addCam, addCylinder, addLink, addMotion, addPoint, emptyDoc, linkOf, type MBeltWheel, type MechDoc, motionOf, parseDoc, pointOf, removeItems, setLoad, sourceIds } from "../src/model/doc";
import { nameMotors } from "../src/model/motors";
import { alignShafts, linksOn } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { camDir } from "../src/sim/cam";
import { computeCycle, type Cycle, linkValue, unwrap, withRotation } from "../src/sim/cycle";
import { computeForces, driverTotals } from "../src/sim/forces";
import { driveSeries, fixDrive } from "../src/sim/inverse";

const G = 9.80665;
const errors = (d: MechDoc) => analyse(d).issues.filter((i) => i.level === "error").map((i) => i.text);
/** manovella libera su un supporto nuovo */
function crank(d: MechDoc, x: number, y: number, r = 20) {
  const o = addPoint(d, x, y, "ground"), p = addPoint(d, x + r, y), l = addLink(d, [o.id, p.id]);
  alignShafts(d);
  return { at: o.id, tip: p.id, link: l.id };
}
const wheel = (at: string, d: number, more: Partial<MBeltWheel> = {}): MBeltWheel => ({ point: at, d, ...more });
/** quadrilatero con una cinghia dal bilanciere a una manovella libera */
function fromRocker(ratio = 2, bar: [number, number, number, number] = [40, 120, 80, 100]) {
  const d = fourBar(...bar), at = d.points.filter((p) => p.kind === "ground")[1]!.id, rocker = d.links.find((l) => l.points.includes(at))!.id;
  alignShafts(d); nameMotors(d);
  const out = crank(d, 300, 0);
  addBelt(d, [wheel(at, 20 * ratio), wheel(out.at, 20)]);
  return { d, rocker, pivot: at, ...out };
}
const angles = (d: MechDoc, c: Cycle, l: string) => { const a = unwrap(c.samples.map((s) => linkValue(d, c, s, l, "angle"))); return a.map((x) => x - a[0]!); };
/** un albero gira k volte l'altro, in posizione, velocità e accelerazione, a ogni passo */
function geared(d: MechDoc, c: Cycle, a: string, b: string, k: number) {
  const x = angles(d, c, a), y = angles(d, c, b);
  c.samples.forEach((s, i) => {
    expect(y[i]!).toBeCloseTo(k * x[i]!, 5);
    for (const q of ["omega", "alpha"] as const) { const v = k * linkValue(d, c, s, a, q); expect(Math.abs(linkValue(d, c, s, b, q) - v)).toBeLessThan(1e-6 * Math.max(1, Math.abs(v))); }
  });
}
/** potenza chiesta da carichi, masse e pesi, calcolata senza passare dai vincoli */
function needed(d: MechDoc, c: Cycle, i: number): number {
  const { v, a } = c.samples[i]!;
  let P = 0;
  for (const l of d.loads) { const k = 2 * c.index.get(l.point)!; P -= ((l.fx - (l.mass * a[k]!) / 1000) * v[k]! + (l.fy - (l.mass * a[k + 1]!) / 1000 - l.mass * (d.gravity ? G : 0)) * v[k + 1]!) / 1000; }
  return P;
}

describe("trasmissione: moto dal meccanismo", () => {
  it("da un bilanciere: rapporto esatto a ogni passo, e il ciclo resta quello della manovella", () => {
    const { d, rocker, link } = fromRocker();
    expect(errors(d)).toEqual([]);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1 });
    const c = computeCycle(d)!, solo = computeCycle(fourBar(40, 120, 80, 100))!;
    geared(d, c, rocker, link, 2);
    expect([c.closed, c.limits]).toEqual([true, null]);
    expect(c.period).toBeCloseTo(solo.period, 9);
  });
  it("velocità e accelerazioni sono le derivate delle posizioni", () => {
    const { d, tip } = fromRocker(3), c = computeCycle(d)!, dt = c.samples[1]!.t, k = 2 * c.index.get(tip)!;
    for (let i = 5; i < c.samples.length - 5; i += 23) for (const j of [k, k + 1]) {
      const at = (n: number) => c.samples[i + n]!.q[j]!, s = c.samples[i]!;
      // differenze centrali del quarto ordine
      const v = (at(-2) - 8 * at(-1) + 8 * at(1) - at(2)) / (12 * dt), a = (-at(-2) + 16 * at(-1) - 30 * at(0) + 16 * at(1) - at(2)) / (12 * dt * dt);
      expect(Math.abs(s.v[j]! - v)).toBeLessThan(1e-3 * Math.max(1, Math.abs(v)));
      expect(Math.abs(s.a[j]! - a)).toBeLessThan(1e-2 * Math.max(10, Math.abs(a)));
    }
  });
  it("la potenza del motore è quella chiesta dai carichi a valle", () => {
    const { d, tip, link } = fromRocker();
    d.gravity = true; setLoad(d, tip, { fx: 7, fy: -40, mass: 3 });
    const c = computeCycle(d)!, all = computeForces(d, c)!, F = driverTotals(d, all), t = all.shafts.find((x) => x.id === linkOf(d, link)!.shaft)!.torque;
    expect(F).toHaveLength(1);
    // la coppia che passa dalla trasmissione è quella che serve al suo albero
    for (let i = 0; i < c.samples.length; i += 19) expect(t[i]! * linkValue(d, c, c.samples[i]!, link, "omega")).toBeCloseTo(needed(d, c, i), 6);
    for (let i = 0; i < c.samples.length; i += 19) expect(F[0]!.power[i]!).toBeCloseTo(needed(d, c, i), 6);
  });
  it("da un cilindro: due stadi, con un albero vuoto in mezzo", () => {
    const d = emptyDoc(), a = crank(d, 0, 0, 50), base = addPoint(d, 40, -90, "ground");
    const y = addCylinder(d, base.id, a.tip); y.stroke = 20;
    const mid = addPoint(d, 120, 0, "ground"), z = crank(d, 240, 0);
    addBelt(d, [wheel(a.at, 60), wheel(mid.id, 30)]);
    d.shafts.push({ id: "h9", name: "AL9", at: mid.id, keep: true }); alignBelts(d);
    addBelt(d, [wheel(mid.id, 40), wheel(z.at, 20, { out: true })]);
    expect(errors(d)).toEqual([]);
    d.gravity = true; setLoad(d, z.tip, { mass: 2, fx: 3 });
    const c = computeCycle(d)!, F = driverTotals(d, computeForces(d, c)!);
    expect(c.stop).toBeNull();
    geared(d, c, a.link, z.link, -4);
    expect(F.map((x) => x.type)).toEqual(["cylinder"]);
    for (let i = 0; i < c.samples.length; i += 13) expect(F[0]!.power[i]!).toBeCloseTo(needed(d, c, i), 6);
    // anche l'albero vuoto ha il suo angolo
    const t = c.turns.get("h9")!, x = angles(d, c, a.link);
    c.samples.forEach((s, i) => expect(((s.q[t.i]! / t.r) * 180) / Math.PI).toBeCloseTo(2 * x[i]!, 5));
  });
  it("se l'uscita del meccanismo fa giri interi il ciclo dura finché tutti tornano alla partenza", () => {
    // doppia manovella: anche il cedente fa il giro completo
    const { d, rocker, link } = fromRocker(2 / 3, [100, 120, 110, 50]);
    expect(analyse(d).ok).toBe(true);
    const c = computeCycle(d)!, one = computeCycle(fourBar(100, 120, 110, 50))!;
    expect(c.limits).toBeNull();
    expect(c.period).toBeCloseTo(3 * one.period, 6);
    expect(c.closed).toBe(true);
    geared(d, c, rocker, link, 2 / 3);
  });
  it("con un rapporto alto il passo si infittisce", () => {
    const { d, link, rocker } = fromRocker(20), c = computeCycle(d)!, a = angles(d, c, link);
    expect(Math.max(...a.slice(1).map((x, i) => Math.abs(x - a[i]!)))).toBeLessThan(6);
    geared(d, c, rocker, link, 20);
  });
  it("due manovelle ingranate chiudono un cinque aste con un motore solo", () => {
    const d = emptyDoc(), a = crank(d, 0, 0), b = crank(d, 100, 0), m = addPoint(d, 60, 90);
    addLink(d, [a.tip, m.id]); addLink(d, [b.tip, m.id]);
    d.motors.push({ id: "m1", pivot: a.at, link: a.link, rpm: 60 }); alignShafts(d); nameMotors(d);
    expect(errors(d).join()).toMatch(/gradi di libertà/);
    addBelt(d, [wheel(a.at, 30), wheel(b.at, 30, { out: true })]);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true });
    geared(d, computeCycle(d)!, a.link, b.link, -1);
  });
  it("tra manovella e bilanciere dello stesso quadrilatero blocca tutto, e lo dice", () => {
    const d = fourBar(40, 120, 80, 100); alignShafts(d); nameMotors(d);
    const [a, b] = d.points.filter((p) => p.kind === "ground").map((p) => p.id);
    addBelt(d, [wheel(a!, 20), wheel(b!, 20)]);
    expect(errors(d).join()).toMatch(/bloccato.*togli una trasmissione/);
  });
});

describe("trasmissione: chi dà il moto", () => {
  it("il motore dell'albero mosso va via, quello che muove il bilanciere resta", () => {
    const d = fourBar(40, 120, 80, 100); alignShafts(d); nameMotors(d);
    const at = d.points.filter((p) => p.kind === "ground")[1]!.id, o = crank(d, 300, 0);
    d.motors.push({ id: "m9", pivot: o.at, link: o.link, rpm: 50 }); alignShafts(d); nameMotors(d);
    expect(addBelt(d, [wheel(at, 40), wheel(o.at, 20)]).lost.map((m) => m.id)).toEqual(["m9"]);
    expect(d.motors).toHaveLength(1);
    expect(errors(d)).toEqual([]);
  });
  it("il moto arriva anche dopo un meccanismo mosso da un'altra trasmissione", () => {
    const { d, link, pivot: at } = fromRocker(), g = addPoint(d, 420, 0, "ground"), p = addPoint(d, 420, 60), m = linkOf(d, link)!.points[1]!;
    const rocker = addLink(d, [g.id, p.id]).id; addLink(d, [m, p.id]); alignShafts(d);
    const last = crank(d, 560, 0);
    addBelt(d, [wheel(g.id, 20), wheel(last.at, 20)]);
    const s = linkOf(d, rocker)!.shaft!;
    expect(isMoved(d, s)).toBe(true);
    expect(netSource(d, linkOf(d, last.link)!.shaft!)).toEqual({ shaft: s });
    expect(beltNet(d, s).has(linkOf(d, d.links.find((l) => l.points.includes(at))!.id)!.shaft!)).toBe(false);
    expect(errors(d)).toEqual([]);
    geared(d, computeCycle(d)!, rocker, last.link, 1);
  });
  it("in disegno un elemento si gira da solo, senza trascinare quelli collegati", () => {
    const { d, link, rocker } = fromRocker(), q = withRotation(d, link, linkOf(d, link)!.points[0]!, 90)!, i = d.points.findIndex((p) => p.id === linkOf(d, link)!.points[1]);
    expect([q[2 * i]!, q[2 * i + 1]!]).toEqual([expect.closeTo(300, 6), expect.closeTo(20, 6)]);
    for (const id of linkOf(d, rocker)!.points) { const p = pointOf(d, id)!, k = d.points.indexOf(p); expect(q[2 * k]!).toBeCloseTo(p.x, 6); }
  });
  it("salva e rilegge; tolta la trasmissione l'albero resta senza moto", () => {
    const { d, link } = fromRocker();
    alignBelts(d);
    expect(d.motors).toHaveLength(1);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    removeItems(d, new Set([d.belts[0]!.id])); alignBelts(d);
    expect(d.motors).toHaveLength(1);
    expect(chainTo(d, linkOf(d, link)!.shaft!)).toHaveLength(1);
  });
});

describe("trasmissione e movimento voluto", () => {
  /** M1 su un albero, una cinghia 1:2 al contrario, e il movimento voluto sull'albero condotto */
  function wanted(bare = false) {
    const d = emptyDoc(), a = crank(d, 0, 0), b = crank(d, 120, 0);
    d.motors.push({ id: "m1", pivot: a.at, link: a.link, rpm: 60 }); alignShafts(d); nameMotors(d);
    addBelt(d, [wheel(a.at, 20), wheel(b.at, 40, { out: true })]);
    if (bare) { removeItems(d, new Set([a.link])); alignBelts(d); }
    expect(sourceIds(d)).toEqual(["m1"]);
    const w = addMotion(d, { type: "turn", link: b.link, pivot: b.at });
    w.law = [{ to: 50, time: 1, profile: "poly5" }, { to: 0, time: 1, profile: "poly5" }];
    alignBelts(d);
    return { d, a, b, w };
  }
  it.each([false, true])("il motore a monte fa quello che serve, anche se il suo albero è vuoto: %s", (bare) => {
    const { d, b, w } = wanted(bare);
    expect(motionOf(d, "m1")).toBe(w);
    expect(d.motors).toHaveLength(1);
    expect(errors(d)).toEqual([]);
    d.gravity = true; setLoad(d, b.tip, { mass: 4, fy: -10 });
    const c = computeCycle(d)!, s = driveSeries(d, c, "m1"), x = angles(d, c, b.link), F = driverTotals(d, computeForces(d, c)!)[0]!;
    expect(c.period).toBeCloseTo(2, 9);
    expect(Math.max(...x)).toBeCloseTo(50, 4);
    s.pos.forEach((p, i) => expect(p).toBeCloseTo(-2 * x[i]!, 5));
    for (let i = 0; i < c.samples.length; i += 11) {
      expect(F.power[i]!).toBeCloseTo(needed(d, c, i), 6);
      expect((F.effort[i]! * s.vel[i]! * Math.PI) / 180).toBeCloseTo(F.power[i]!, 6);
    }
    const f = fixDrive(d, c, w.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.doc.motors[0]!.law!.map((k) => k.to)).toEqual([expect.closeTo(-100, 3), expect.closeTo(0, 3)]);
    expect(f.gap!.value).toBeLessThan(1e-3);
  });
  it("il verso di una camma a valle resta quello che ha con il motore", () => {
    const d = emptyDoc(), a = crank(d, 0, 0), b = crank(d, 120, 0), t = addPoint(d, 120, 60);
    d.guides.push({ id: "g9", point: t.id, on: { type: "ground", angle: 90 } });
    d.motors.push({ id: "m1", pivot: a.at, link: a.link, rpm: 60 }); alignShafts(d); nameMotors(d);
    addBelt(d, [wheel(a.at, 20), wheel(b.at, 40, { out: true })]);
    const k = addCam(d, b.link, b.at, t.id, 5, [{ deg: 180, to: 10, profile: "poly5" }, { deg: 180, to: 0, profile: "poly5" }]), was = camDir(d, k);
    expect(was).toBe(-1);
    const w = addMotion(d, { type: "turn", link: a.link, pivot: a.at }); w.driver = "m1"; alignBelts(d);
    expect(linksOn(d, linkOf(d, b.link)!.shaft!)).toHaveLength(1);
    expect(camDir(d, k)).toBe(was);
  });
});
