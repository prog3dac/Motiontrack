import { describe, expect, it } from "vitest";
import { emptySketch } from "../src/model/doc";
import { contourOf } from "../src/model/outline";
import { momentsOf } from "../src/model/refs";
import { addLink, addPoint, emptyDoc } from "../src/model/doc";
import { type Anchor, arc, circle, line, polygon, rectangle } from "../src/sim/figures";
import { addConstraint, freedom, type Shape, solveShape, type XY } from "../src/sim/sketch";
import { applyCut, type Cut, cutAt } from "../src/sim/trim";

const blank = (): Shape => ({ points: [], slots: [], sketch: emptySketch(), world: true });
const at = (x: number, y: number): Anchor => ({ p: { x, y }, on: [] });
const pt = (s: Shape, id: string): XY => [...s.points, ...s.sketch.nodes].find((p) => p.id === id)!;
const cut = (s: Shape, id: string, x: number, y: number) => { const c = cutAt(s, id, { x, y }); if (typeof c === "string") throw new Error(c); return { c, s: applyCut(c)! }; };
const ends = (s: Shape, id: string) => { const l = [...s.sketch.lines, ...s.sketch.arcs].find((x) => x.id === id)!; return [pt(s, l.a), pt(s, l.b)].map((p) => [p.x, p.y].map((v) => Math.round(v * 1e6) / 1e6 || 0)); };
/** linea orizzontale da 0 a 100 e due che la incrociano a 30 e a 70 */
function comb(): Shape { let s = line(blank(), at(0, 0), at(100, 0))!.shape; s = line(s, at(30, -20), at(30, 20))!.shape; return line(s, at(70, -20), at(70, 20))!.shape; }

describe("taglio di una linea", () => {
  it("in mezzo la divide in due pezzi che restano sulla stessa retta", () => {
    const s = comb(), r = cut(s, "r1", 50, 1);
    expect(r.c.piece).toMatchObject({ a: { x: 30 }, b: { x: 70 } }); expect(r.c.lost).toEqual([]);
    expect(ends(r.s, "r1")).toEqual([[0, 0], [30, 0]]); expect(ends(r.s, "r4")).toEqual([[70, 0], [100, 0]]);
    expect(freedom(r.s).dof).toBe(freedom(s).dof);
    // spostando l'altra linea l'estremo tagliato la segue
    const n = r.s.sketch.lines.find((l) => l.id === "r2")!, m = solveShape(r.s, new Map([[n.a, { x: 40, y: -20 }], [n.b, { x: 40, y: 20 }]]))!;
    expect(ends(m, "r1")[1]![0]).toBeCloseTo(40, 5); expect(ends(m, "r1")[1]![1]).toBeCloseTo(ends(m, "r4")[0]![1]!, 5);
  });
  it("in fondo la accorcia, e un angolo si chiude con un punto solo", () => {
    let s = cut(comb(), "r1", 90, 0).s;
    expect(s.sketch.lines).toHaveLength(3); expect(ends(s, "r1")).toEqual([[0, 0], [70, 0]]);
    s = cut(s, "r3", 70, 15).s;
    const [a, b] = [s.sketch.lines[0]!, s.sketch.lines[2]!];
    expect([b.a, b.b]).toContain(a.b);
    expect(s.sketch.cons.some((c) => c.type === "coincident" && [a.a, a.b, b.a, b.b].includes(c.a) && [a.id, b.id].includes(c.b!) && (c.b === a.id ? [a.a, a.b] : [b.a, b.b]).includes(c.a))).toBe(false);
  });
  it("tiene i vincoli che valgono ancora e dice quali cadono", () => {
    let s = comb();
    for (const c of [{ type: "distance", a: "r1", value: 100 }, { type: "distance", a: "r2", b: "r3", value: 40, sign: -1 }] as const) { const r = addConstraint(s, c); if (r.ok) s = r.shape; }
    const n = s.sketch.cons.length, r = cut(s, "r1", 10, 0);
    expect(r.c.lost.map((c) => [c.type, c.a])).toEqual([["distance", "r1"]]);
    expect(r.s.sketch.cons.some((c) => c.type === "horizontal" && c.a === "r1")).toBe(true);
    expect(r.s.sketch.cons.length).toBeGreaterThanOrEqual(n - 1);
  });
  it("una quota presa a metà della linea non sposta il disegno", () => {
    let s = comb(); const r = addConstraint(s, { type: "distance", a: "Y", b: "r1", axis: "x", value: 50 }); if (r.ok) s = r.shape;
    const k = cut(s, "r1", 90, 0);
    expect(ends(k.s, "r1")).toEqual([[0, 0], [70, 0]]); expect(ends(k.s, "r3")).toEqual([[70, -20], [70, 20]]);
  });
  it("senza incroci non toglie niente", () => {
    const s = line(blank(), at(0, 0), at(100, 0))!.shape;
    expect(cutAt(s, "r1", { x: 50, y: 0 })).toMatch(/Elimina/);
    expect(cutAt(line(s, at(0, 0), at(0, 50))!.shape, "r1", { x: 50, y: 0 })).toMatch(/Elimina/); // si toccano solo agli estremi
  });
  it("i lati uguali di un poligono restano uguali tra loro", () => {
    let s = polygon(blank(), at(0, 0), at(50, 0), 6)!.shape; s = line(s, at(0, 0), at(80, 46.2))!.shape;
    const r = cut(s, "r1", 47, 5), L = (id: string) => { const [a, b] = ends(r.s, id) as [number[], number[]]; return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!); };
    expect(r.c.lost.map((c) => c.type)).toEqual(["equal"]);
    for (const id of ["r2", "r3", "r4", "r5", "r6"]) expect(L(id)).toBeCloseTo(50, 5);
    let t = polygon(blank(), at(0, 0), at(50, 0), 6)!.shape; t = line(t, at(0, 0), at(-80, 46.2))!.shape;
    const mid = cut(t, "r3", -47, 5);
    expect(mid.c.equal).toEqual([["r2", "r4"]]); expect(mid.s.sketch.cons.some((c) => c.type === "equal" && [c.a, c.b].includes("r2") && [c.a, c.b].includes("r4"))).toBe(true);
  });
});

describe("taglio di cerchi e archi", () => {
  /** cerchio di raggio 20 nell'origine, tagliato dalla linea x = 0 */
  const disc = () => line(circle(blank(), at(0, 0), at(20, 0))!.shape, at(0, -40), at(0, 40))!.shape;
  it("un cerchio diventa un arco, con le sue quote", () => {
    let s = disc(); const r = addConstraint(s, { type: "radius", a: "k1", value: 20, dia: true }); if (r.ok) s = r.shape;
    const k = cut(s, "k1", 20, 1);
    expect(k.s.sketch.circles).toHaveLength(0); expect(k.c.lost).toEqual([]);
    expect(k.s.sketch.cons.find((c) => c.type === "radius")).toMatchObject({ a: "a1", value: 20, dia: true });
    expect(ends(k.s, "a1")).toEqual([[0, 20], [0, -20]]); // il mezzo giro di sinistra
    expect(freedom(k.s).dof).toBe(freedom(s).dof);
    // anche dove l'arco che resta passa per l'angolo zero
    expect(ends(cut(s, "k1", -20, 1).s, "a1")).toEqual([[0, -20], [0, 20]]);
  });
  it("con meno di due incroci si ferma", () => {
    expect(cutAt(line(circle(blank(), at(0, 0), at(20, 0))!.shape, at(-40, 20), at(40, 20))!.shape, "k1", { x: 20, y: 0 })).toMatch(/due incroci/);
  });
  it("un arco si accorcia o si divide", () => {
    let s = arc(blank(), at(50, 0), at(-50, 0), at(0, 50))!.shape;
    for (const x of [-20, 20]) s = line(s, at(x, 0), at(x, 80))!.shape;
    const y = Math.round(Math.sqrt(2100) * 1e6) / 1e6, mid = cut(s, "a1", 0, 50);
    expect(ends(mid.s, "a1")).toEqual([[50, 0], [20, y]]); expect(ends(mid.s, "a2")).toEqual([[-20, y], [-50, 0]]);
    expect(freedom(mid.s).dof).toBe(freedom(s).dof);
    expect(ends(cut(s, "a1", 49, 10).s, "a1")).toEqual([[20, y], [-50, 0]]);
    expect(ends(cut(s, "a1", -49, 10).s, "a1")).toEqual([[50, 0], [-20, y]]);
  });
});

it("da un rettangolo e un cerchio sovrapposti esce un contorno solo, chiuso", () => {
  let s = rectangle({ ...blank(), world: false, points: [{ id: "p1", name: "A", x: 0, y: 0 }, { id: "p2", name: "B", x: 100, y: 0 }] } as Shape, at(0, -10), at(100, 10))!.shape;
  s = circle(s, { ref: "p2", p: { x: 100, y: 0 }, on: [] }, at(125, 0))!.shape;
  const near = (x: number, y: number) => { const l = s.sketch.lines.find((q) => { const [a, b] = ends(s, q.id) as [number[], number[]], d = (a[0]! - x) * (b[1]! - y) - (a[1]! - y) * (b[0]! - x); return Math.abs(d) < 1e-3 && Math.min(a[0]!, b[0]!) <= x && x <= Math.max(a[0]!, b[0]!) && Math.min(a[1]!, b[1]!) <= y && y <= Math.max(a[1]!, b[1]!); })!; return l.id; };
  // i due tratti dentro il cerchio, poi il lato rimasto isolato, poi l'arco dentro il rettangolo
  for (const y of [10, -10]) { const r: { s: Shape; c: Cut } = cut(s, near(90, y), 90, y); s = r.s; }
  s = cut(s, "k1", 75, 0).s;
  const right = s.sketch.lines.find((l) => ends(s, l.id).every((p) => p[0] === 100))!; s = { ...s, sketch: { ...s.sketch, lines: s.sketch.lines.filter((l) => l !== right) } };
  const d = emptyDoc(), a = addPoint(d, 0, 0), b = addPoint(d, 100, 0), l = addLink(d, [a.id, b.id]);
  for (const x of [...s.sketch.lines, ...s.sketch.arcs]) x.edge = true;
  d.links[0]!.sketch = { ...s.sketch, turn: 0 };
  const x0 = 100 - Math.sqrt(525), half = Math.asin(10 / 25), area = 20 * x0 + Math.PI * 625 - (625 * half - 10 * Math.sqrt(525));
  expect(s.sketch.lines).toHaveLength(3); expect(s.sketch.arcs).toHaveLength(1);
  expect(momentsOf(contourOf(d, d.links[0]!)!)!.area / area).toBeCloseTo(1, 3);
  expect(l.points).toHaveLength(2);
});
