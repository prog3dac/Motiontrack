import { describe, expect, it } from "vitest";
import { EXAMPLES, fourBar } from "../src/examples";
import { addLink, addPoint, addSlot, emptyDoc, guideOf, linkOf, mergeDoc, type MechDoc, mirrorSketch, parseDoc, pointOf, putInSlot, removeItems, slotOf } from "../src/model/doc";
import { slotPath } from "../src/model/slots";
import { analyse } from "../src/sim/analysis";
import { computeCycle, linkAngle, linkValue, withMeasure, withPose } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { slotUse } from "../src/sim/results";
import { settle, shapeChange } from "../src/sim/settle";
import { applyShape } from "../src/sim/apply";
import { defineAll, holds, isDefined, missing, resize, upgradeSketches, addConstraint, emptySketch, freedom, measured, newDimension, removeFromShape, setValue, type Shape, shapeOf, solveShape, syncValues } from "../src/sim/sketch";

const d2 = (d: MechDoc, a: string, b: string) => { const p = pointOf(d, a)!, q = pointOf(d, b)!; return Math.hypot(p.x - q.x, p.y - q.y); };
/** manovella O–B di raggio r, leva con cerniera Q (0, −h) e asola da u0 a u1 lungo il suo asse */
function whitworth(r = 30, h = 80, u0 = 40, u1 = 120) {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), b = addPoint(d, r, 0), q = addPoint(d, 0, -h, "ground");
  const th = Math.atan2(h, r), at = (u: number) => ({ x: u * Math.cos(th), y: -h + u * Math.sin(th) }), t = at(140), e = addPoint(d, t.x, t.y, "free", true);
  const crank = addLink(d, [o.id, b.id]), lever = addLink(d, [q.id, e.id]);
  const s = addSlot(d, lever.id, at(u0), at(u1), 10);
  putInSlot(d, b.id, s.id);
  d.motors.push({ id: "m1", pivot: o.id, link: crank.id, rpm: 60 });
  return { d, o, b, q, e, crank, lever, s };
}

describe("asole", () => {
  it("perno in un'asola diritta: angolo, velocità e accelerazione della leva come nelle formule del glifo", () => {
    const { d, lever, b } = whitworth();
    expect(analyse(d)).toMatchObject({ ok: true, dof: 1 });
    const c = computeCycle(d)!;
    expect(c.limits).toBeNull();
    const w = 2 * Math.PI, r = 30, h = 80;
    for (const s of c.samples) {
      const t = (s.angle * Math.PI) / 180, x = r * Math.cos(t), y = h + r * Math.sin(t), q2 = x * x + y * y;
      const om = (w * (r * r + r * h * Math.sin(t))) / q2;
      expect(linkValue(d, c, s, lever.id, "omega")).toBeCloseTo(om, 6);
      const al = (w * w * r * h * Math.cos(t) * (h * h - r * r)) / (q2 * q2);
      expect(linkValue(d, c, s, lever.id, "alpha")).toBeCloseTo(al, 5);
    }
    const u = slotUse(d, c, b.id)!;
    expect(u.length).toBeCloseTo(80, 9);
    expect(u.min).toBeCloseTo(50 - 40, 6); expect(u.max).toBeCloseTo(110 - 40, 6);
  });
  it("il perno si ferma in fondo all'asola: il motore inverte lì", () => {
    const { d, b } = whitworth(30, 80, 40, 100), c = computeCycle(d)!;
    expect(c.limits).not.toBeNull();
    expect(c.slotEnd).toEqual([b.id]);
    expect(slotUse(d, c, b.id)!.max).toBeLessThanOrEqual(60 + 1e-6);
    // distanza 100 dalla cerniera: 80² + 30² + 2·80·30·sen θ = 100²
    expect(c.limits!.max).toBeCloseTo((Math.asin((1e4 - 6400 - 900) / 4800) * 180) / Math.PI, 2);
  });
  it("asola ad arco concentrica alla cerniera: la leva resta ferma mentre il perno la percorre", () => {
    const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), b = addPoint(d, 50, 0), g = addPoint(d, 0, -60, "ground");
    const crank = addLink(d, [o.id, b.id]), plate = addLink(d, [o.id, g.id]);
    plate.points = [g.id, o.id];
    const s = addSlot(d, plate.id, { x: 50 * Math.cos(-0.5), y: 50 * Math.sin(-0.5) }, { x: 50 * Math.cos(0.7), y: 50 * Math.sin(0.7) }, 8, o.id);
    putInSlot(d, b.id, s.id);
    d.motors.push({ id: "m1", pivot: o.id, link: crank.id, rpm: 10 });
    const c = computeCycle(d)!;
    expect(c.limits!.min).toBeCloseTo((-0.5 * 180) / Math.PI, 2); expect(c.limits!.max).toBeCloseTo((0.7 * 180) / Math.PI, 2);
  });
  it("percorso ad arco: posizione, estremi e punti fuori", () => {
    const w = slotPath({ x: 10, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 0 });
    expect(w.length).toBeCloseTo(5 * Math.PI, 9);
    expect(w.along({ x: 10, y: -1 })).toBeLessThan(0); expect(w.along({ x: -1, y: 10 })).toBeGreaterThan(w.length);
    expect(w.at(w.length / 2).x).toBeCloseTo(Math.SQRT1_2 * 10, 9);
    const back = slotPath({ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 0 });
    expect(back.along({ x: 10, y: 0 })).toBeCloseTo(back.length, 9);
  });
  it("fuori dall'asola è un errore; eliminando l'asola spariscono estremi e guida", () => {
    const { d, b, s } = whitworth(30, 80, 90, 120);
    expect(analyse(d).issues.map((i) => i.text).join()).toMatch(/fuori dall'asola/);
    removeItems(d, new Set([s.id]));
    expect(d.slots).toEqual([]); expect(guideOf(d, b.id)).toBeUndefined(); expect(d.points).toHaveLength(4); expect(d.links).toHaveLength(2);
  });
  it("salvataggio, copia e file senza asole", () => {
    const src = EXAMPLES.find((x) => x.id === "asola")!.build(), back = parseDoc(JSON.stringify(src));
    expect(back).toEqual(src);
    const twice = structuredClone(src);
    mergeDoc(twice, src, 500, 0);
    expect(twice.slots).toHaveLength(2);
    const l = twice.links.find((x) => x.sketch && x.id !== src.links.find((y) => y.sketch)!.id)!;
    expect(freedom(shapeOf(twice, l.id)).dof).toBe(0);
    expect(syncValues(shapeOf(twice, l.id))).toBe(0);
    expect(analyse(twice)).toMatchObject({ ok: true, dof: 2 });
    const old = JSON.parse(JSON.stringify(fourBar(40, 120, 80, 100))); delete old.slots;
    expect(parseDoc(JSON.stringify(old)).slots).toEqual([]);
  });
  it("forze: la coppia della manovella equilibra il carico sulla leva (lavoro virtuale)", () => {
    const { d, e } = whitworth();
    d.gravity = false;
    d.loads.push({ point: e.id, fx: 50, fy: -20, resist: 0, mass: 0 });
    const c = computeCycle(d)!, F = computeForces(d, c)!, i = c.index.get(e.id)! * 2;
    c.samples.forEach((s, k) => expect(F.drivers[0]!.power[k]! + (50 * s.v[i]! - 20 * s.v[i + 1]!) / 1000).toBeCloseTo(0, 6));
  });
});

/** vincola del tutto un elemento com'è disegnato */
const define = (d: MechDoc, id: string) => { linkOf(d, id)!.sketch = defineAll(shapeOf(d, id)).sketch; expect(isDefined(d, id)).toBe(true); };

describe("quote e vincoli sul foglio", () => {
  it("trascinare un punto di un'asta vincolata la fa ruotare senza cambiarla", () => {
    const d = fourBar(40, 120, 80, 100), before = structuredClone(d), crank = d.links[0]!, B = crank.points[1]!;
    define(d, crank.id); define(before, crank.id);
    Object.assign(pointOf(d, B)!, { x: 10, y: 90 });
    expect(settle(before, d, new Set([B]))).toBe(true);
    expect(shapeChange(before, d, crank.id)).toBeLessThan(1e-7);
    expect(pointOf(d, B)!.y).toBeGreaterThan(39);
    expect(pointOf(d, crank.points[0]!)).toMatchObject({ x: 0, y: 0 });
  });
  it("due aste vincolate in catena restano tutte e due uguali", () => {
    const d = fourBar(40, 120, 80, 100);
    for (const l of d.links) define(d, l.id);
    const before = structuredClone(d), C = d.links[1]!.points[1]!;
    pointOf(d, C)!.x += 15; pointOf(d, C)!.y -= 9;
    expect(settle(before, d, new Set([C]))).toBe(true);
    for (const l of d.links) expect(shapeChange(before, d, l.id)).toBeLessThan(1e-7);
    expect(d2(d, C, d.links[2]!.points[1]!)).toBeCloseTo(80, 7);
  });
  it("la leva con asola segue il perno trascinato e resta rigida", () => {
    const { d, b, lever, s } = whitworth(), before = structuredClone(d);
    Object.assign(pointOf(d, b.id)!, { x: -5, y: 33 });
    expect(settle(before, d, new Set([b.id]))).toBe(true);
    expect(pointOf(d, b.id)).toMatchObject({ x: -5, y: 33 });
    expect(shapeChange(before, d, lever.id)).toBeLessThan(1e-7);
    const w = slotPath(pointOf(d, s.a)!, pointOf(d, s.b)!), p = pointOf(d, b.id)!, n = w.at(w.along(p));
    expect(Math.hypot(n.x - p.x, n.y - p.y)).toBeLessThan(1e-7);
  });
  it("allungando una leva senza quote l'asola resta sull'asse, alla stessa distanza dalla cerniera", () => {
    const { d, e, q, s } = whitworth(), before = structuredClone(d);
    Object.assign(pointOf(d, e.id)!, { x: 60, y: 70 });
    settle(before, d, new Set([e.id]));
    expect(d2(d, q.id, s.a)).toBeCloseTo(40, 7); expect(d2(d, q.id, s.b)).toBeCloseTo(120, 7);
    const Q = pointOf(d, q.id)!, E = pointOf(d, e.id)!, A = pointOf(d, s.a)!;
    expect((E.x - Q.x) * (A.y - Q.y) - (E.y - Q.y) * (A.x - Q.x)).toBeCloseTo(0, 5);
  });
});

/** piastra con tre fori */
function plate() {
  const d = emptyDoc(), a = addPoint(d, 10, 20, "ground"), b = addPoint(d, 70, 60), c = addPoint(d, 20, 90), l = addLink(d, [a.id, b.id, c.id]);
  return { d, a, b, c, l, s: shapeOf(d, l.id) };
}
const must = (r: ReturnType<typeof addConstraint>): Shape => { if (!r.ok) throw new Error(r.why); return r.shape; };
const dim = (s: Shape, a: string, b: string | undefined, v: number, prefer?: "x" | "y") => {
  const r = addConstraint(s, newDimension(s, a, b, prefer)!);
  if (!r.ok) throw new Error(r.why);
  return setValue(r.shape, r.id, v)!;
};

describe("schizzo dell'elemento", () => {
  it("riferimento: primo punto nell'origine, secondo sull'asse X, distanze uguali al foglio", () => {
    const { d, a, b, c, s } = plate();
    expect(s.points[0]).toMatchObject({ x: 0, y: 0 }); expect(s.points[1]!.y).toBe(0);
    const p = (i: number) => s.points[i]!, D = (i: number, j: number) => Math.hypot(p(i).x - p(j).x, p(i).y - p(j).y);
    expect(D(0, 1)).toBeCloseTo(d2(d, a.id, b.id), 9); expect(D(1, 2)).toBeCloseTo(d2(d, b.id, c.id), 9); expect(p(2).y).toBeGreaterThan(0);
  });
  it("due lati e un angolo definiscono tutto; una quota in più è rifiutata", () => {
    const { a, b, c, s: s0 } = plate();
    let s: Shape = { ...s0, sketch: { ...emptySketch(), lines: [{ id: "r1", a: a.id, b: b.id }, { id: "r2", a: a.id, b: c.id }] } };
    expect(freedom(s).dof).toBe(3);
    s = dim(s, "r1", undefined, 80); s = dim(s, "r2", undefined, 50); s = dim(s, "r1", "r2", 120);
    expect(freedom(s)).toMatchObject({ dof: 0 });
    expect(s.points[1]!.x).toBeCloseTo(80, 8);
    expect(s.points[2]!.x).toBeCloseTo(50 * Math.cos((120 * Math.PI) / 180), 7); expect(s.points[2]!.y).toBeCloseTo(50 * Math.sin((120 * Math.PI) / 180), 7);
    expect(addConstraint(s, newDimension(s, b.id, c.id)!)).toEqual({ ok: false, why: "redundant" });
    expect(addConstraint(s, { type: "perpendicular", a: "r1", b: "r2" })).toEqual({ ok: false, why: "conflict" });
    // angoli oltre 180° e ritorno
    const id = s.sketch.cons.find((x) => x.type === "angle")!.id, wide = setValue(s, id, 200)!;
    expect(wide.points[2]!.y).toBeCloseTo(50 * Math.sin((200 * Math.PI) / 180), 6);
  });
  it("foro all'incrocio di una circonferenza e di una linea a 45°", () => {
    const { a, b, c, s: s0 } = plate();
    let s: Shape = { ...s0, sketch: { nodes: [{ id: "n1", x: 60, y: 50 }], lines: [{ id: "r1", a: a.id, b: "n1" }], circles: [{ id: "k1", c: a.id, r: 40 }], arcs: [], cons: [] } };
    s = must(addConstraint(s, { type: "coincident", a: c.id, b: "k1" })); s = must(addConstraint(s, { type: "coincident", a: c.id, b: "r1" }));
    s = dim(s, "k1", undefined, 65); s = dim(s, "X", "r1", 45); s = dim(s, a.id, b.id, 100);
    expect(missing(s)).toBe(1); // l'angolo parte dall'asse X: serve anche l'inclinazione della base
    s = must(addConstraint(s, { type: "horizontal", a: a.id, b: b.id }));
    expect(s.points[2]!.x).toBeCloseTo(65 * Math.SQRT1_2, 6); expect(s.points[2]!.y).toBeCloseTo(65 * Math.SQRT1_2, 6);
    expect(freedom(s).fixed.has(c.id)).toBe(true);
    expect(freedom(s).dof).toBe(1); // resta libera solo la lunghezza della linea di costruzione
  });
  it("quote orizzontali e verticali, parallele, tangente, uguale, punto medio", () => {
    const { a, c, s: s0 } = plate();
    let s = dim(s0, a.id, c.id, 25, "x"); s = dim(s, a.id, c.id, 33, "y");
    expect(s.points[2]).toMatchObject({ x: expect.closeTo(25, 7), y: expect.closeTo(33, 7) });
    s = { ...s, sketch: { ...s.sketch, nodes: [{ id: "n1", x: 5, y: 40 }, { id: "n2", x: 60, y: 48 }, { id: "n3", x: 30, y: 70 }], lines: [{ id: "r1", a: "n1", b: "n2" }], circles: [{ id: "k1", c: "n3", r: 10 }] } };
    s = must(addConstraint(s, { type: "horizontal", a: "r1" }));
    expect(s.sketch.nodes[0]!.y).toBeCloseTo(s.sketch.nodes[1]!.y, 8);
    expect(newDimension(s, "X", "r1")).toMatchObject({ type: "distance" });
    s = must(addConstraint(s, { type: "tangent", a: "r1", b: "k1", sign: 1 }));
    expect(s.sketch.nodes[2]!.y - s.sketch.nodes[0]!.y).toBeCloseTo(s.sketch.circles[0]!.r, 7);
    // il centro di un cerchio tangente non può stare sulla linea
    expect(addConstraint(s, { type: "midpoint", a: "n3", b: "r1" }).ok).toBe(false);
    s.sketch.nodes.push({ id: "n4", x: 0, y: 90 }); s.sketch.lines.push({ id: "r2", a: "n3", b: "n4" });
    s = must(addConstraint(s, { type: "equal", a: "r1", b: "r2" }));
    expect(measured(s, { id: "", type: "distance", a: "r1" })).toBeCloseTo(measured(s, { id: "", type: "distance", a: "r2" }), 7);
    const e = plate(), m = must(addConstraint({ ...e.s, sketch: { ...emptySketch(), lines: [{ id: "r1", a: e.a.id, b: e.b.id }] } }, { type: "midpoint", a: e.c.id, b: "r1" }));
    expect(m.points[2]!.x).toBeCloseTo(m.points[1]!.x / 2, 7); expect(m.points[2]!.y).toBeCloseTo(0, 7);
  });
  it("trascinare rispetta le quote; togliere un elemento toglie le quote che lo usano", () => {
    const { a, c, s: s0 } = plate();
    const s = dim(s0, a.id, c.id, 60), m = solveShape(s, new Map([[c.id, { x: 200, y: 10 }]]))!;
    expect(Math.hypot(m.points[2]!.x, m.points[2]!.y)).toBeCloseTo(60, 7);
    expect(m.points[2]!.x).toBeGreaterThan(50);
    expect(removeFromShape(s, new Set([c.id])).sketch.cons).toEqual([]);
  });
  it("l'asola ad arco tiene gli estremi alla stessa distanza dal centro", () => {
    const { a, s: s0 } = plate();
    let s: Shape = { ...s0, points: [...s0.points, { id: "p8", name: "S1a", x: 40, y: 5 }, { id: "p9", name: "S1b", x: 10, y: 38 }], slots: [{ id: "s1", name: "S1", link: "l1", a: "p8", b: "p9", c: a.id, width: 6 }] };
    s = dim(s, a.id, "p8", 45);
    expect(Math.hypot(s.points[4]!.x, s.points[4]!.y)).toBeCloseTo(45, 7);
  });
});

describe("schizzo e foglio insieme", () => {
  it("allo specchio le quote valgono ancora", () => {
    const d = EXAMPLES.find((x) => x.id === "asola")!.build(), l = d.links.find((x) => x.sketch)!;
    l.sketch!.nodes.push({ id: "n1", x: 30, y: -25 }); l.sketch!.lines.push({ id: "r3", a: l.points[0]!, b: "n1" });
    const r = addConstraint(shapeOf(d, l.id), newDimension(shapeOf(d, l.id), "r1", "n1")!);
    if (!r.ok) throw new Error(r.why);
    l.sketch = r.shape.sketch;
    for (const p of d.points) p.x = -p.x;
    mirrorSketch(l.sketch);
    const s = shapeOf(d, l.id), t = solveShape(s)!;
    expect(syncValues(structuredClone(s))).toBe(0);
    s.points.forEach((p, i) => { expect(t.points[i]!.x).toBeCloseTo(p.x, 7); expect(t.points[i]!.y).toBeCloseTo(p.y, 7); });
  });
  it("togliendo il punto di riferimento lo schizzo passa al nuovo riferimento", () => {
    const { d, a, b, c, l } = plate(), e = addPoint(d, 90, 120);
    l.points.push(e.id);
    const s0 = shapeOf(d, l.id), n = { x: 30, y: 12 };
    l.sketch = { nodes: [{ id: "n1", ...n }], lines: [{ id: "r1", a: b.id, b: "n1" }], circles: [], arcs: [], cons: [{ id: "q1", type: "distance", a: c.id, b: "n1", value: Math.hypot(s0.points[2]!.x - n.x, s0.points[2]!.y - n.y) }] };
    const far = Math.hypot(s0.points[3]!.x - n.x, s0.points[3]!.y - n.y);
    removeItems(d, new Set([a.id]));
    const s = shapeOf(d, l.id), m = s.sketch.nodes[0]!, q = s.points[2]!;
    expect(syncValues(s)).toBe(0);
    expect(Math.hypot(q.x - m.x, q.y - m.y)).toBeCloseTo(far, 8);
  });
});

describe("dall'ambiente al foglio", () => {
  it("il meccanismo si richiude con la nuova forma e le altre aste restano uguali", () => {
    const d = fourBar(40, 120, 80, 100, 60, [60, 45]), rod = d.links[1]!, s0 = shapeOf(d, rod.id);
    const s = dim(dim(s0, rod.points[0]!, rod.points[1]!, 130), rod.points[0]!, rod.points[2]!, 70), r = applyShape(d, rod.id, s)!;
    expect(r.adapted).toEqual([]);
    expect(d2(r.doc, rod.points[0]!, rod.points[1]!)).toBeCloseTo(130, 6); expect(d2(r.doc, rod.points[0]!, rod.points[2]!)).toBeCloseTo(70, 6);
    for (const i of [0, 2]) expect(shapeChange(d, r.doc, d.links[i]!.id)).toBeLessThan(1e-6);
    expect(holds(r.doc, rod.id)).toBe(true);
    expect(syncValues(shapeOf(r.doc, rod.id))).toBe(0);
  });
  it("se non si chiude si adattano le aste libere, dicendo quali; se sono vincolate non si applica", () => {
    const d = fourBar(40, 120, 80, 100), rod = d.links[1]!, s = dim(shapeOf(d, rod.id), rod.points[0]!, rod.points[1]!, 400), r = applyShape(d, rod.id, s)!;
    expect(d2(r.doc, rod.points[0]!, rod.points[1]!)).toBeCloseTo(400, 6);
    expect(r.adapted.length).toBeGreaterThan(0);
    define(d, d.links[0]!.id); define(d, d.links[2]!.id);
    expect(applyShape(d, rod.id, s)).toBeNull();
  });
  it("fori e asole aggiunti nell'ambiente arrivano nel foglio, quelli tolti spariscono", () => {
    const { d, c, l, s } = plate(), n = removeFromShape(s, new Set([c.id]));
    n.points.push({ id: "p7", name: "S1a", x: 20, y: 0 }, { id: "p8", name: "S1b", x: 50, y: 0 }, { id: "p9", name: "D", x: 0, y: 30 });
    n.slots.push({ id: "s1", name: "S1", link: l.id, a: "p7", b: "p8", width: 9 });
    const r = applyShape(d, l.id, n)!.doc;
    expect(pointOf(r, c.id)).toBeUndefined(); expect(slotOf(r, "s1")!.width).toBe(9);
    expect(d2(r, "p7", "p8")).toBeCloseTo(30, 7); expect(d2(r, l.points[0]!, "p9")).toBeCloseTo(30, 7);
    expect(parseDoc(JSON.stringify(r))).toEqual(r);
  });
  it("una leva a telaio in due punti sposta la cerniera non fissa", () => {
    const d = fourBar(40, 120, 80, 100), extra = addLink(d, [d.links[0]!.points[0]!, d.links[2]!.points[1]!]);
    const s = dim(shapeOf(d, extra.id), extra.points[0]!, extra.points[1]!, 110), r = applyShape(d, extra.id, s)!;
    expect(d2(r.doc, extra.points[0]!, extra.points[1]!)).toBeCloseTo(110, 6);
  });
});

describe("misure tra elementi diversi", () => {
  it("angolo tra due aste e distanza tra due punti, con i corpi rigidi", () => {
    const d = fourBar(40, 120, 80, 100), [a, b] = [d.links[0]!, d.links[1]!];
    const put = (q: Float64Array) => { const n = structuredClone(d); n.points.forEach((p, i) => { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; }); return n; };
    const now = linkAngle(d, a.id, b.id), n = put(withPose(d, { type: "angle", a: a.id, b: b.id }, now - 12)!);
    expect(linkAngle(n, a.id, b.id)).toBeCloseTo(now - 12, 6);
    for (const l of d.links) expect(shapeChange(d, n, l.id)).toBeLessThan(1e-6);
    const A = a.points[0]!, C = b.points[1]!, m = put(withPose(d, { type: "distance", a: A, b: C }, d2(d, A, C) - 8)!);
    expect(d2(m, A, C)).toBeCloseTo(d2(d, A, C) - 8, 6);
    expect(withPose(d, { type: "distance", a: A, b: C }, 300)).toBeNull();
  });
  it("withMeasure conserva la forma con l'asola", () => {
    const { d, lever, q, s } = whitworth(), r = withMeasure(d, { link: lever.id, length: 150 })!;
    const n = structuredClone(d); n.points.forEach((p, i) => { p.x = r[2 * i]!; p.y = r[2 * i + 1]!; });
    expect(d2(n, q.id, s.a)).toBeCloseTo(40, 6);
  });
});

describe("elementi vincolati in parte e file di prima", () => {
  const D = (d: MechDoc, a: string, b: string) => d2(d, a, b);
  it("senza quote un'asta si allunga; con la sola lunghezza è vincolata del tutto", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0), b = addPoint(d, 60, 0), l = addLink(d, [a.id, b.id]);
    let before = structuredClone(d);
    b.x = 90; settle(before, d, new Set([b.id]));
    expect(D(d, a.id, b.id)).toBeCloseTo(90, 9);
    expect(isDefined(d, l.id)).toBe(false);
    l.sketch = dim(shapeOf(d, l.id), a.id, b.id, 90).sketch;
    expect(isDefined(d, l.id)).toBe(true);
    before = structuredClone(d); b.x = 200;
    expect(settle(before, d, new Set([b.id]))).toBe(true);
    expect(D(d, a.id, b.id)).toBeCloseTo(90, 7);
  });
  it("con una quota sola si muove il resto e la quota resta; la costruzione segue", () => {
    const { d, a, b, c, l } = plate();
    let s = dim(shapeOf(d, l.id), a.id, c.id, 60);
    s.sketch.nodes.push({ id: "n1", x: 5, y: 40 }); s.sketch.lines.push({ id: "r1", a: a.id, b: "n1" });
    s = must(addConstraint(s, newDimension(s, c.id, "n1")!));
    expect(missing(s)).toBe(2);
    const m = applyShape(d, l.id, s)!.doc, before = structuredClone(m), gap = m.links[0]!.sketch!.cons[1]!.value!;
    Object.assign(pointOf(m, c.id)!, { x: 150, y: 40 });
    expect(settle(before, m, new Set([c.id]))).toBe(true);
    expect(D(m, a.id, c.id)).toBeCloseTo(60, 6); expect(holds(m, l.id)).toBe(true);
    const t = shapeOf(m, l.id), p = t.points[2]!, n = t.sketch.nodes[0]!;
    expect(Math.hypot(p.x - n.x, p.y - n.y)).toBeCloseTo(gap, 6);
    const w = structuredClone(m); Object.assign(pointOf(w, b.id)!, { x: 120, y: 30 });
    expect(settle(m, w, new Set([b.id]))).toBe(true);
    expect(pointOf(w, b.id)!.x).toBeCloseTo(120, 6); expect(D(w, a.id, c.id)).toBeCloseTo(60, 6);
  });
  it("una misura libera si cambia senza diventare quota, una determinata no", () => {
    const { a, b, c, s: s0 } = plate(), s = dim(s0, a.id, c.id, 60), r = resize(s, a.id, b.id, 100)!;
    expect(r.points[1]!.x).toBeCloseTo(100, 7); expect(r.sketch.cons).toEqual(s.sketch.cons);
    expect(Math.hypot(r.points[2]!.x, r.points[2]!.y)).toBeCloseTo(60, 7);
    expect(resize(s, a.id, c.id, 80)).toBeNull();
    const u = resize(s, a.id, c.id, -20, "x")!;
    expect(u.points[2]!.x).toBeCloseTo(-20, 7); expect(Math.hypot(u.points[2]!.x, u.points[2]!.y)).toBeCloseTo(60, 7);
  });
  it("un elemento bloccato di un file di prima riceve le quote mancanti e resta uguale, anche nelle varianti", () => {
    for (const x of EXAMPLES) {
      const old = x.build();
      for (const l of old.links) l.locked = true;
      old.variants.push({ id: "v1", name: "V", doc: structuredClone(old) });
      const d = upgradeSketches(parseDoc(JSON.stringify(old)));
      for (const m of [d, d.variants[0]!.doc]) {
        expect(m.points.map((p) => [p.x, p.y])).toEqual(old.points.map((p) => [p.x, p.y]));
        for (const l of m.links) { expect(l.locked).toBeUndefined(); expect(isDefined(m, l.id), `${x.name} ${l.id}`).toBe(true); expect(holds(m, l.id)).toBe(true); }
      }
      expect(upgradeSketches(parseDoc(JSON.stringify(d)))).toEqual(d);
    }
  });
  it("quote rimaste indietro in un file di prima: comanda il disegno, e i vincoli non più rispettati decadono", () => {
    const { d, a, b, c, l } = plate();
    l.sketch = { ...emptySketch(), cons: [{ id: "q1", type: "distance", a: a.id, b: b.id, value: 10 }, { id: "q2", type: "horizontal", a: a.id, b: c.id }] };
    const at = structuredClone(d.points);
    upgradeSketches(d);
    expect(d.points).toEqual(at); expect(l.sketch.cons).toHaveLength(1); expect(l.sketch.cons[0]!.value).toBeCloseTo(D(d, a.id, b.id), 8);
  });
});
