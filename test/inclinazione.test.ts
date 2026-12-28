import { describe, expect, it } from "vitest";
import { addLink, addPoint, addSlot, emptyDoc, linkOf, type MConstraint, type MechDoc, mergeDoc, mirrorSketch, parseDoc, pointOf, removeItems } from "../src/model/doc";
import { applyShape } from "../src/sim/apply";
import { settle } from "../src/sim/settle";
import { addConstraint, canTurn, defineAll, emptySketch, freedom, holds, isDefined, isSet, missing, newDimension, resize, setValue, type Shape, shapeOf, solveShape, upgradeSketches } from "../src/sim/sketch";

/** elemento A–B con altri punti, girato sul foglio */
function bar(...more: [number, number][]) {
  const d = emptyDoc(), t = 0.6, at = (x: number, y: number) => addPoint(d, 10 + x * Math.cos(t) - y * Math.sin(t), 20 + x * Math.sin(t) + y * Math.cos(t)).id;
  const ids = [at(0, 0), at(100, 0), ...more.map(([x, y]) => at(x, y))], l = addLink(d, ids);
  return { d, l, ids, s: shapeOf(d, l.id) };
}
const must = (r: ReturnType<typeof addConstraint>): Shape => { if (!r.ok) throw new Error(r.why); return r.shape; };
const add = (s: Shape, c: Omit<MConstraint, "id">) => must(addConstraint(s, c));
const dim = (s: Shape, a: string, b: string, v: number, axis?: "x" | "y") => { const r = addConstraint(s, newDimension(s, a, b, axis)!); if (!r.ok) throw new Error(r.why); return setValue(r.shape, r.id, v)!; };
const sheet = (d: MechDoc) => d.points.flatMap((p) => [p.x, p.y]);
const same = (a: number[], b: number[], n = 6) => { expect(a).toHaveLength(b.length); a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, n)); };
const drag = (s: Shape, id: string, x: number, y: number) => solveShape(s, new Map([[id, { x, y }]]))!;

describe("inclinazione di un elemento nell'Editor", () => {
  it("il secondo punto va ovunque, il primo resta nell'origine e gli altri dove sono", () => {
    const { s, ids: [a, b] } = bar([50, 0]), m = drag(s, b!, -20, 70);
    expect(m.points.map((p) => [p.x, p.y])).toEqual([[0, 0], [-20, 70], [expect.closeTo(50, 9), expect.closeTo(0, 9)]]);
    expect(drag(s, a!, 10, 10).points[0]).toMatchObject({ x: 0, y: 0 });
  });
  it("a un'asta semplice basta la lunghezza; si può comunque fissarne l'inclinazione", () => {
    const { s: s0, ids: [a, b] } = bar(), s = dim(s0, a!, b!, 100);
    expect(missing(s0)).toBe(1); expect(missing(s)).toBe(0); expect(canTurn(s)).toBe(true); expect(freedom(s).fixed.has(b!)).toBe(true);
    const up = drag(s, b!, 60, 90);
    expect(Math.hypot(up.points[1]!.x, up.points[1]!.y)).toBeCloseTo(100, 7); expect(up.points[1]!.y).toBeGreaterThan(70);
    for (const from of [s, up]) for (const type of ["horizontal", "vertical"] as const) {
      const r = add(from, { type, a: a!, b: b! });
      expect(r.points[1]![type === "vertical" ? "x" : "y"]).toBeCloseTo(0, 7); expect(canTurn(r)).toBe(false); expect(missing(r)).toBe(0);
      expect(addConstraint(r, { type, a: a!, b: b! })).toEqual({ ok: false, why: "redundant" });
    }
  });
  it("si quota in X e Y", () => {
    const { d, l, s: s0, ids: [a, b] } = bar();
    let s = dim(s0, a!, b!, 80, "x");
    expect(missing(s)).toBe(1);
    s = dim(s, a!, b!, 15, "y");
    expect(missing(s)).toBe(0); expect(s.points[1]).toMatchObject({ x: expect.closeTo(80, 7), y: expect.closeTo(15, 7) });
    const r = applyShape(d, l.id, s)!.doc;
    expect(isDefined(r, l.id)).toBe(true); expect(holds(r, l.id)).toBe(true);
    const [A, B] = [a!, b!].map((p) => pointOf(r, p)!), back = shapeOf(r, l.id).points[1]!;
    expect(Math.hypot(A!.x - B!.x, A!.y - B!.y)).toBeCloseTo(Math.hypot(80, 15), 7);
    expect(Math.atan2(B!.y - A!.y, B!.x - A!.x)).toBeCloseTo(0.6, 3); // sul foglio la direzione non cambia
    expect([back.x, back.y]).toEqual([expect.closeTo(80, 7), expect.closeTo(15, 7)]);
    expect(upgradeSketches(parseDoc(JSON.stringify(r)))).toEqual(r);
  });
  it("cambiando solo l'inclinazione il foglio resta identico, e riaprendo la si ritrova", () => {
    const { d, l, s, ids } = bar([50, 30], [20, -10]), t = 1.1, c = Math.cos(t), n = Math.sin(t);
    const turned: Shape = { ...s, points: s.points.map((p) => ({ ...p, x: c * p.x - n * p.y, y: n * p.x + c * p.y })) };
    turned.points.push({ id: "p99", name: "Z", x: 0, y: 40 });
    const r = applyShape(d, l.id, turned)!.doc, again = shapeOf(r, l.id);
    same(sheet(r).slice(0, 8), sheet(d));
    expect(linkOf(r, l.id)!.sketch!.turn).toBeCloseTo((t * 180) / Math.PI, 7);
    again.points.forEach((p, i) => { expect(p.x).toBeCloseTo(turned.points[i]!.x, 6); expect(p.y).toBeCloseTo(turned.points[i]!.y, 6); });
    expect(ids).toHaveLength(4); expect(parseDoc(JSON.stringify(r)).links[0]!.sketch).toEqual(linkOf(r, l.id)!.sketch);
    expect(linkOf(applyShape(d, l.id, s)!.doc, l.id)!.sketch).toBeUndefined();
  });
  it("le quote sugli assi chiedono l'inclinazione; anche con i fori sull'asse il conto è giusto", () => {
    const { s: s0, ids: [a, b, c] } = bar([50, 0]);
    let s = dim(s0, a!, b!, 100); expect(missing(s)).toBe(2);
    s = dim(s, a!, c!, 50, "x"); expect(missing(s)).toBe(2);
    s = add(s, { type: "horizontal", a: a!, b: c! }); expect(missing(s)).toBe(1);
    s = add(s, { type: "horizontal", a: a!, b: b! }); expect(missing(s)).toBe(0);
  });
  it("le costruzioni legate agli assi ma non ai punti non contano", () => {
    const { s: s0, ids: [a, b] } = bar();
    let s: Shape = { ...s0, sketch: { ...emptySketch(), nodes: [{ id: "n1", x: 10, y: 20 }, { id: "n2", x: 40, y: 22 }], lines: [{ id: "r1", a: "n1", b: "n2" }] } };
    s = dim(add(s, { type: "horizontal", a: "r1" }), a!, b!, 90);
    expect(canTurn(s)).toBe(true); expect(missing(s)).toBe(0);
  });
  it("cambiare un angolo muove l'altro punto, non la base", () => {
    const { s: s0, ids: [a, b, c] } = bar([30, 40]);
    let s: Shape = { ...s0, sketch: { ...emptySketch(), lines: [{ id: "r1", a: a!, b: b! }, { id: "r2", a: a!, b: c! }] } };
    s = dim(dim(dim(s, a!, b!, 100), a!, c!, 50), "r1", "r2", 120);
    expect(s.points[1]!.y).toBeCloseTo(0, 7); expect(s.points[2]!.y).toBeCloseTo(50 * Math.sin((120 * Math.PI) / 180), 6);
  });
  it("nel pannello le misure lungo la base e di lato non dipendono dall'inclinazione", () => {
    const { s: s0, ids: [a, b, c] } = bar([30, 40]), s1 = drag(s0, b!, 60, 80), s = dim(s1, a!, b!, 100);
    const local = (x: Shape) => { const e = x.points[1]!, p = x.points[2]!, L = Math.hypot(e.x, e.y); return [(p.x * e.x + p.y * e.y) / L, (p.y * e.x - p.x * e.y) / L]; };
    const [u, v] = local(s) as [number, number], x = resize(s, a!, c!, -25, "x")!, y = resize(s, a!, c!, 12, "y")!;
    same(local(x), [-25, v]); same(local(y), [u, 12]); expect(x.sketch.cons).toEqual(s.sketch.cons); expect(x.sketch.lines).toEqual([]);
    for (const r of [x, y]) expect([r.points[1]!.x, r.points[1]!.y]).toEqual([expect.closeTo(60, 7), expect.closeTo(80, 7)]);
    expect(isSet(s, a!, c!, "x")).toBe(false); expect(isSet(defineAll(s), a!, c!, "y")).toBe(true);
    expect(missing(defineAll(s1))).toBe(0);
  });
  it("sul foglio un elemento quotato in parte sugli assi segue il punto e cambia inclinazione quanto serve", () => {
    const { d, l, s, ids: [a, b] } = bar([50, 30]); pointOf(d, a!)!.kind = "ground";
    const m = applyShape(d, l.id, dim(s, a!, b!, 80, "x"))!.doc, w = structuredClone(m), A = pointOf(w, a!)!;
    Object.assign(pointOf(w, b!)!, { x: A.x + 60, y: A.y + 80 });
    expect(settle(m, w, new Set([b!]))).toBe(true);
    expect([pointOf(w, b!)!.x - A.x, pointOf(w, b!)!.y - A.y]).toEqual([expect.closeTo(60, 6), expect.closeTo(80, 6)]);
    expect(holds(w, l.id)).toBe(true); expect(Math.abs(linkOf(w, l.id)!.sketch!.turn!)).toBeCloseTo((Math.acos(0.8) * 180) / Math.PI, 5);
  });
  it("specchio, copia e cambio del punto di riferimento conservano le quote sugli assi", () => {
    const { d, l, s, ids: [a, b, c] } = bar([50, 30], [20, 60]);
    const r = applyShape(d, l.id, defineAll(drag(s, b!, 90, 25)))!.doc, copy = emptyDoc();
    mergeDoc(copy, r, 5, 5); expect(holds(copy, copy.links[0]!.id)).toBe(true); expect(copy.links[0]!.sketch!.turn).toBe(r.links[0]!.sketch!.turn);
    const m = structuredClone(r); for (const p of m.points) p.x = -p.x;
    mirrorSketch(m.links[0]!.sketch!); expect(holds(m, l.id)).toBe(true); expect(isDefined(m, l.id)).toBe(true);
    let q = dim(shapeOf(d, l.id), b!, c!, 40, "x"); q = add(q, { type: "horizontal", a: b!, b: c! });
    const k = applyShape(d, l.id, q)!.doc; removeItems(k, new Set([a!]));
    expect(k.links[0]!.sketch!.cons).toHaveLength(2); expect(holds(k, l.id)).toBe(true);
  });
  it("con un'asola il foglio resta identico cambiando inclinazione", () => {
    const { d, l } = bar([50, 30]); addSlot(d, l.id, { x: 20, y: 30 }, { x: 40, y: 40 }, 8);
    const s = shapeOf(d, l.id), r = applyShape(d, l.id, { ...s, points: s.points.map((p) => ({ ...p, x: -p.y, y: p.x })) })!;
    same(sheet(r.doc), sheet(d)); expect(r.adapted).toEqual([]);
  });
  it("i file di prima si aprono uguali: dove le quote usavano l'asse il blocco diventa un vincolo che si può togliere", () => {
    const { d, l, s, ids: [a, b, c] } = bar([50, 30]), old = defineAll(s).sketch, base = old.cons.find((x) => x.type === "horizontal")!;
    const { turn: _, ...plain } = old;
    l.sketch = { ...plain, cons: old.cons.filter((x) => x !== base) };
    const at = sheet(d), up = upgradeSketches(parseDoc(JSON.stringify(d))), k = up.links[0]!.sketch!;
    expect(sheet(up)).toEqual(at); expect(k.turn).toBe(0); expect(k.cons.at(-1)).toMatchObject({ type: "horizontal", a, b }); expect(isDefined(up, l.id)).toBe(true);
    expect(upgradeSketches(parseDoc(JSON.stringify(up)))).toEqual(up);
    // senza quote sugli assi non serve niente
    l.sketch = { ...emptySketch(), cons: [{ id: "q1", type: "distance", a: a!, b: b!, value: 100 }, { id: "q2", type: "distance", a: a!, b: c!, value: Math.hypot(50, 30) }] };
    const free = upgradeSketches(parseDoc(JSON.stringify(d))); expect(free.links[0]!.sketch!.cons).toHaveLength(2);
  });
});
