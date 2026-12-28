import { describe, expect, it } from "vitest";
import { EXAMPLES, fourBar, sliderCrank } from "../src/examples";
import { addLink, addMotion, addPoint, addSlide, emptyDoc, type MechDoc, mergeDoc, type MotionStep, parseDoc, removeItems, setLoad } from "../src/model/doc";
import { alignShafts } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { computeCycle, type Cycle, withMeasure } from "../src/sim/cycle";
import { lawTime, runLaw } from "../src/sim/drive";
import { computeForces } from "../src/sim/forces";
import { checkDrives, driveSeries, fixDrive } from "../src/sim/inverse";

const go = (d: MechDoc): Cycle => { const a = analyse(d); expect(a.issues.filter((i) => i.level === "error")).toEqual([]); return computeCycle(d)!; };
const steps = (...l: [number, number, MotionStep["profile"]?][]): MotionStep[] => l.map(([time, to, profile]) => ({ time, to, profile: profile ?? "cycloidal" }));
const top = (v: number[]) => Math.max(...v.map(Math.abs));
const example = (name: string) => EXAMPLES.find((e) => e.name === name)!.build();
/** derivate per differenze centrali, lontano dagli estremi dei tratti */
function checkRates(c: Cycle, s: { pos: number[]; vel: number[]; acc: number[] }) {
  const dt = c.samples[1]!.t - c.samples[0]!.t, v = top(s.vel), a = top(s.acc);
  for (let i = 1; i < s.pos.length - 1; i++) {
    expect(Math.abs((s.pos[i + 1]! - s.pos[i - 1]!) / (2 * dt) - s.vel[i]!)).toBeLessThan(0.01 * v);
    expect(Math.abs((s.vel[i + 1]! - s.vel[i - 1]!) / (2 * dt) - s.acc[i]!)).toBeLessThan(0.05 * a);
  }
}

describe("legge a posizioni", () => {
  it("passa per le posizioni ai tempi scritti e si ripete", () => {
    const l = steps([1, 30], [0.5, 30], [2, -10, "poly5"], [1, 0]);
    expect(lawTime(l)).toBe(4.5);
    for (const [t, s] of [[0, 0], [1, 30], [1.3, 30], [3.5, -10], [4.5, 0], [5.5, 30], [0.5, 15]] as const) expect(runLaw(l, t).s).toBeCloseTo(s, 9);
    expect(runLaw(steps([1, 360]), 2.5).s).toBeCloseTo(900, 9);
  });
});

describe("dal movimento voluto al motore", () => {
  const build = (to: number) => { const d = sliderCrank(40, 120, 0, 60); addMotion(d, { type: "slide", point: d.points[2]!.id }).law = steps([1, to], [0.5, to], [1, 0], [0.5, 0]); return d; };
  it("la manovella ricavata rispetta la formula esatta del biella-manovella", () => {
    const d = build(-45), c = go(d), s = driveSeries(d, c, d.motors[0]!.id), x0 = d.points[2]!.x;
    c.samples.forEach((k, i) => { const th = Math.PI / 3 + (s.pos[i]! * Math.PI) / 180; expect(40 * Math.cos(th) + Math.sqrt(14400 - (40 * Math.sin(th)) ** 2)).toBeCloseTo(x0 + runLaw(d.motions[0]!.law, k.t).s, 6); });
    expect(top(s.pos)).toBeCloseTo(71.017, 2);
    checkRates(c, s);
    expect(checkDrives(d, c)).toEqual([]);
  });
  it("la potenza del motore ricavato è quella del carico", () => {
    const d = build(-45);
    setLoad(d, d.points[2]!.id, { fx: 50 });
    const c = go(d), F = computeForces(d, c)!, i = c.index.get(d.points[2]!.id)! * 2;
    c.samples.forEach((k, j) => expect(F.drivers[0]!.power[j]!).toBeCloseTo((-50 * k.v[i]!) / 1000, 6));
    c.samples.forEach((_, j) => expect(F.drivers[0]!.effort[j]! * (driveSeries(d, c, "m1").vel[j]! * Math.PI) / 180).toBeCloseTo(F.drivers[0]!.power[j]!, 6));
  });
  it("oltre la portata dice dove si ferma", () => {
    const d = build(-60), c = go(d), [w] = checkDrives(d, c);
    expect(c.stop).not.toBeNull();
    expect(w!.text).toMatch(/non è raggiungibile.*si ferma a -54,\d mm/);
  });
  it("alla corsa intera avvisa che la richiesta al motore cresce senza limite", () => {
    const d = build(-54.891), w = checkDrives(d, go(d));
    expect(w.map((i) => /crescono senza limite/.test(i.text))).toEqual([true]);
    expect(checkDrives(build(-50), go(build(-50)))).toEqual([]);
  });
  it("un movimento che non torna non si simula, uno senza azionamento è sospeso", () => {
    const d = build(-45);
    d.motions[0]!.law = steps([1, -20]);
    expect(analyse(d).issues.some((i) => /non torna alla partenza/.test(i.text))).toBe(true);
    d.motions[0]!.law = steps([1, -20], [1, 0]);
    addMotion(d, { type: "turn", link: d.links[0]!.id, pivot: d.points[0]!.id });
    expect(analyse(d)).toMatchObject({ ok: true, issues: [{ level: "warning" }] });
    expect(analyse(d).issues[0]!.text).toMatch(/sospeso/);
  });
  it("un bilanciere imposto fa ricavare la manovella, e la legge fissata passa per le stesse posizioni", () => {
    const d = fourBar(40, 120, 80, 100, 60), rocker = d.links[2]!;
    addMotion(d, { type: "turn", link: rocker.id, pivot: d.points[3]!.id }).law = steps([1, 10], [0.5, 10], [1, -8], [1, 0]);
    const c = go(d), f = fixDrive(d, c, d.motions[0]!.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.doc.motions).toEqual([]);
    expect(f.gap!.value).toBeGreaterThan(0.01);
    expect(f.gap!.value).toBeLessThan(3);
    const k = go(f.doc), a = driveSeries(d, c, "m1").pos, b = driveSeries(f.doc, k, "m1").pos;
    expect(k.period).toBeCloseTo(c.period, 9);
    for (const t of [1, 1.4, 2.5, 3.5]) { const i = Math.round((t / c.period) * (a.length - 1)), j = Math.round((t / k.period) * (b.length - 1)); expect(b[j]!).toBeCloseTo(a[i]!, 1); }
  });
});

describe("cilindri e attuatori", () => {
  const lift = () => { const d = example("Sollevatore"), l = d.links[0]!; addMotion(d, { type: "turn", link: l.id, pivot: l.points[0]! }).law = steps([1, 30], [0.5, 30], [1, 0], [0.5, 0]); return d; };
  it("il cilindro ricavato, ridotto a corsa e tempi, dice di quanto si scosta", () => {
    const d = lift(), c = go(d), s = driveSeries(d, c, d.cylinders[0]!.id), f = fixDrive(d, c, d.motions[0]!.id);
    checkRates(c, s);
    if (typeof f === "string") throw new Error(f);
    const y = f.doc.cylinders[0]!;
    expect(y.stroke).toBeCloseTo(Math.max(...s.pos), 3);
    expect([y.from, y.program.out, y.program.hold, y.program.back, y.program.rest]).toEqual(["in", 1, 0.5, 1, 0.5]);
    expect(f.gap!.value).toBeGreaterThan(0.2); expect(f.gap!.value).toBeLessThan(3);
  });
  it("un pneumatico non può fare tre posizioni, un attuatore sì", () => {
    const d = lift();
    d.motions[0]!.law = steps([1, 10], [1, 30], [1, 0]);
    expect(fixDrive(d, go(d), d.motions[0]!.id)).toMatch(/due posizioni/);
    d.cylinders[0]!.axis = { law: steps([1, 10], [1, 0]) };
    const f = fixDrive(d, go(d), d.motions[0]!.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.doc.cylinders[0]!.axis!.law.map((x) => x.time)).toEqual([1, 1, 1]);
    expect(f.gap!.value).toBeLessThan(2);
  });
  it("l'elettrocilindro va alle posizioni scritte", () => {
    const d = example("Sollevatore");
    d.cylinders[0]!.axis = { law: steps([1, 20], [1, 45], [1, 0]) };
    const c = go(d), s = driveSeries(d, c, d.cylinders[0]!.id);
    c.samples.forEach((k, i) => expect(s.pos[i]!).toBeCloseTo(runLaw(d.cylinders[0]!.axis!.law, k.t).s, 6));
  });
  const slide = () => { const d = sliderCrank(40, 120, 0, 60); d.motors = []; addSlide(d, d.points[2]!.id).axis.law = steps([1, -30], [1, 0]); return d; };
  it("l'attuatore su guida muove il corsoio e ne porta il carico", () => {
    const d = slide();
    setLoad(d, d.points[2]!.id, { fx: 50, mass: 2 });
    d.gravity = false;
    const c = go(d), s = driveSeries(d, c, "x1"), F = computeForces(d, c)!;
    c.samples.forEach((k, i) => { expect(s.pos[i]!).toBeCloseTo(runLaw(d.slides[0]!.axis.law, k.t).s, 6); expect(F.drivers[0]!.effort[i]!).toBeCloseTo(-50 + (2 * s.acc[i]!) / 1000, 6); });
    expect(F.guides.length).toBe(1);
  });
  it("i limiti dell'asse danno un avviso solo se superati", () => {
    const d = slide(), a = d.slides[0]!.axis;
    a.stroke = 30; a.speed = 60; a.accel = 0.2;
    expect(checkDrives(d, go(d))).toEqual([]);
    a.stroke = 29; a.speed = 59; a.accel = 0.18;
    expect(checkDrives(d, go(d)).map((i) => i.text.match(/corsa|velocità|accelerazione/)![0])).toEqual(["corsa", "velocità", "accelerazione"]);
  });
  it("avvisa quando l'attuatore dovrebbe spingere la manovella oltre il punto morto", () => {
    const d = slide(), on = { type: "turn" as const, link: d.links[0]!.id, pivot: d.points[0]!.id };
    addMotion(d, on).law = steps([1, 90], [1, 0]);
    expect(checkDrives(d, go(d))).toEqual([]);
    d.motions[0]!.law = steps([1, 150], [1, 0]);
    expect(checkDrives(d, go(d))[0]!.text).toMatch(/punto morto.*da solo non decide/);
  });
  it("due motori portano la punta dove dicono due movimenti", () => {
    const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), q = addPoint(d, 200, 0, "ground"), a = addPoint(d, 20, 80), b = addPoint(d, 180, 80), t = addPoint(d, 100, 140);
    const l1 = addLink(d, [o.id, a.id]), l2 = addLink(d, [q.id, b.id]);
    addLink(d, [a.id, t.id]); addLink(d, [b.id, t.id]);
    d.motors.push({ id: "m1", pivot: o.id, link: l1.id, rpm: 30 }, { id: "m2", pivot: q.id, link: l2.id, rpm: 30 });
    addMotion(d, { type: "turn", link: l2.id, pivot: q.id }).law = steps([1, 15], [1, 0]);
    addMotion(d, { type: "turn", link: l1.id, pivot: o.id }).law = steps([1, -10], [1, 0]);
    // ogni motore è ricavato dal movimento dell'altra leva: la catena chiusa a 5 aste li tiene insieme solo se si risolvono insieme
    const c = go(d);
    expect(top(driveSeries(d, c, "m1").pos)).toBeCloseTo(10, 6);
    expect(top(driveSeries(d, c, "m2").pos)).toBeCloseTo(15, 6);
  });
});

describe("modifiche al foglio", () => {
  const both = () => { const d = sliderCrank(40, 120, 0, 60); addMotion(d, { type: "slide", point: d.points[2]!.id }); addSlide(d, d.points[2]!.id).axis.speed = 200; alignShafts(d); return d; };
  it("file e copia conservano attuatori, limiti e movimenti", () => {
    const d = both();
    d.motors[0]!.law = steps([1, 90], [1, 0]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    const n = emptyDoc();
    addPoint(n, 0, 0);
    mergeDoc(n, d, 0, 0);
    expect(n.motions[0]!.driver).toBe(n.motors[0]!.id);
    expect(n.slides[0]!.axis).toEqual(d.slides[0]!.axis);
    expect(n.motors[0]!.law).toEqual(d.motors[0]!.law);
  });
  it("i file di prima si aprono senza attuatori né movimenti", () => {
    const { slides: _s, motions: _m, ...old } = sliderCrank();
    expect(parseDoc(JSON.stringify(old))).toMatchObject({ slides: [], motions: [] });
  });
  it("tolto l'azionamento il movimento resta in attesa, tolto l'elemento sparisce", () => {
    const d = both(), a = structuredClone(d);
    a.motors = []; removeItems(a, new Set());
    expect(a.motions[0]!.driver).toBe("");
    removeItems(d, new Set([d.points[2]!.id]));
    expect([d.motions, d.slides]).toEqual([[], []]);
  });
  it("le misure si cambiano anche con un movimento imposto", () => {
    const d = lifted(), q = withMeasure(d, { link: d.cylinders[0]!.id, length: 130 })!, i = d.points.findIndex((p) => p.id === d.cylinders[0]!.a), j = d.points.findIndex((p) => p.id === d.cylinders[0]!.b);
    expect(Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!)).toBeCloseTo(130, 6);
  });
  const lifted = () => { const d = example("Sollevatore"), l = d.links[0]!; addMotion(d, { type: "turn", link: l.id, pivot: l.points[0]! }); return d; };
});
