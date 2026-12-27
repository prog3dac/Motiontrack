import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { emptyDoc, parseDoc } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { features, lineAngleAt, snapTo } from "../src/model/skeleton";
import { type Anchor, arc, circle, line, mark, polygon, rectangle } from "../src/sim/figures";
import { addConstraint, freedom, measured, newDimension, removeFromShape, setValue, type Shape, skeletonShape, solveShape } from "../src/sim/sketch";

const blank = () => skeletonShape(emptyDoc());
const pt = (x: number, y: number, on: string[] = []): Anchor => ({ p: { x, y }, on }), ref = (s: Shape, id: string): Anchor => ({ ref: id, p: s.sketch.nodes.find((n) => n.id === id)!, on: [] });
const xy = (s: Shape, id: string) => s.sketch.nodes.find((n) => n.id === id)!;
/** aggiunge una quota e le dà un valore */
function dim(s: Shape, v: number, a: string, b?: string, prefer: "auto" | "x" | "y" | "angle" = "auto"): Shape {
  const r = addConstraint(s, newDimension(s, a, b, prefer)!);
  if (!r.ok) throw new Error(r.why);
  return setValue(r.shape, r.id, v)!;
}

describe("figure dello scheletro", () => {
  it("il rettangolo resta tale: posizione, base e altezza lo definiscono", () => {
    let s = rectangle(blank(), pt(10, 20), pt(90, 60))!.shape;
    expect(freedom(s).dof).toBe(4);
    s = dim(dim(s, 120, "r1"), 45, "r2");
    expect(freedom(s).dof).toBe(2);
    const fix = addConstraint(s, { type: "fix", a: "n1", at: [xy(s, "n1").x, xy(s, "n1").y] });
    expect(fix.ok).toBe(true);
    s = (fix as { shape: Shape }).shape;
    expect(freedom(s).dof).toBe(0);
    const v = ["n1", "n3", "n2", "n4"].map((id) => xy(s, id));
    expect(v[1]!.y).toBeCloseTo(v[0]!.y, 8); expect(Math.abs(v[1]!.x - v[0]!.x)).toBeCloseTo(120, 8); expect(Math.abs(v[2]!.y - v[1]!.y)).toBeCloseTo(45, 8);
    expect(addConstraint(s, newDimension(s, "r3")!)).toEqual({ ok: false, why: "redundant" });
    // un punto fisso non si trascina
    const moved = solveShape(s, new Map([["n1", { x: 500, y: 500 }]]))!;
    expect(xy(moved, "n1").x).toBeCloseTo(v[0]!.x, 6);
  });
  it("poligono regolare: quattro gradi di libertà, lati uguali anche cambiando il raggio", () => {
    for (const n of [3, 6, 12]) {
      let s = polygon(blank(), pt(5, 5), pt(45, 15), n)!.shape;
      expect(freedom(s).dof).toBe(4);
      s = dim(s, 70, "k1");
      const sides = s.sketch.lines.map((l) => Math.hypot(xy(s, l.a).x - xy(s, l.b).x, xy(s, l.a).y - xy(s, l.b).y));
      for (const l of sides) expect(l).toBeCloseTo(2 * 70 * Math.sin(Math.PI / n), 6);
    }
  });
  it("arco per tre punti: passa dal terzo da entrambe le parti e tiene gli estremi sul raggio", () => {
    for (const y of [30, -30, 80]) {
      let s = arc(blank(), pt(-40, 0), pt(40, 0), pt(0, y))!.shape;
      const { arcs: [a] } = features(s.sketch), t = Math.atan2(y - a!.c.y, -a!.c.x);
      expect(Math.hypot(a!.c.x, y - a!.c.y)).toBeCloseTo(a!.r, 6);
      expect(snapTo(s.sketch, { x: 0.2, y: y + 0.1 }, 1e-9, 1)!.p.y).toBeCloseTo(a!.c.y + a!.r * Math.sin(t), 2);
      expect(snapTo(s.sketch, { x: 0, y: a!.c.y - Math.sign(y) * a!.r }, 1e-9, 1)).toBeNull();
      expect(freedom(s).dof).toBe(5);
      s = dim(s, 55, "a1");
      const k = s.sketch.arcs[0]!;
      for (const e of [k.a, k.b]) expect(Math.hypot(xy(s, e).x - xy(s, k.c).x, xy(s, e).y - xy(s, k.c).y)).toBeCloseTo(55, 7);
    }
    expect(arc(blank(), pt(0, 0), pt(10, 0), pt(5, 0))).toBeNull();
  });
  it("simmetria rispetto a un asse, anche inclinato", () => {
    let s = line(blank(), pt(0, 0), pt(30, 60), true)!.shape;
    s = circle(s, pt(-20, 30), pt(-10, 30))!.shape;
    s = circle(s, pt(50, 20), pt(60, 20))!.shape;
    const r = addConstraint(s, { type: "symmetric", a: "k1", b: "k2", c: "r1" });
    expect(r.ok).toBe(true);
    s = (r as { shape: Shape }).shape;
    const a = xy(s, "n1"), b = xy(s, "n2"), p = xy(s, "n3"), q = xy(s, "n4"), ux = b.x - a.x, uy = b.y - a.y;
    expect((q.x - p.x) * ux + (q.y - p.y) * uy).toBeCloseTo(0, 5);
    expect(((p.x + q.x) / 2 - a.x) * uy - ((p.y + q.y) / 2 - a.y) * ux).toBeCloseTo(0, 5);
    expect(removeFromShape(s, new Set(["r1"])).sketch.cons.some((c) => c.type === "symmetric")).toBe(false);
  });
  it("polilinea chiusa, tangenza con un arco e punto isolato", () => {
    let s = blank(), m = line(s, pt(0, 0), pt(80, 0))!;
    m = line(m.shape, ref(m.shape, m.end!), pt(80, 50))!;
    m = line(m.shape, ref(m.shape, m.end!), ref(m.shape, "n1"))!;
    s = m.shape;
    expect(s.sketch.nodes.length).toBe(3);
    expect(s.sketch.cons.map((c) => c.type)).toEqual(["horizontal", "vertical"]);
    s = arc(s, pt(100, 10), pt(100, 90), pt(140, 50))!.shape;
    const t = addConstraint(s, { type: "tangent", a: "r2", b: "a1", sign: -1 });
    expect(t.ok).toBe(true);
    s = mark((t as { shape: Shape }).shape, pt(7, 9))!.shape;
    const id = s.sketch.nodes.find((n) => n.mark)!.id;
    expect(removeFromShape(s, new Set(["r1"])).sketch.nodes.some((n) => n.id === id)).toBe(true);
    expect(removeFromShape(s, new Set([id])).sketch.nodes.some((n) => n.id === id)).toBe(false);
  });
  it("uno scheletro grande si risolve in fretta", () => {
    let s = blank();
    for (let i = 0; i < 12; i++) s = rectangle(s, pt(i * 50, 0), pt(i * 50 + 40, 30))!.shape;
    for (let i = 0; i < 12; i++) s = dim(s, 35, `r${i * 4 + 1}`);
    const t = performance.now();
    s = solveShape(s, new Map([["n5", { x: 90, y: 40 }]]))!; freedom(s);
    expect(performance.now() - t).toBeLessThan(400);
    expect(measured(s, s.sketch.cons.find((c) => c.type === "distance")!)).toBeCloseTo(35, 7);
  });
});

describe("scheletro e foglio", () => {
  const skel = () => {
    let s = line(blank(), pt(0, 0), pt(100, 100), false, false)!.shape;
    s = circle(s, pt(0, 0, []), pt(50, 0))!.shape;
    return s.sketch;
  };
  it("aggancio a estremi, punti medi, incroci, quadranti, poi alle curve", () => {
    const k = skel(), h = 50 / Math.SQRT2;
    expect(snapTo(k, { x: h + 1, y: h - 1 }, 4, 2)).toMatchObject({ kind: "point" });
    expect(snapTo(k, { x: h + 1, y: h - 1 }, 4, 2)!.p.x).toBeCloseTo(h, 9);
    expect(snapTo(k, { x: 51, y: 49 }, 4, 2)!.p).toEqual({ x: 50, y: 50 });
    expect(snapTo(k, { x: 1, y: 52 }, 4, 2)!.p.y).toBeCloseTo(50, 9);
    const c = snapTo(k, { x: 71, y: 70 }, 4, 2)!;
    expect(c.kind).toBe("curve"); expect(c.p.x).toBeCloseTo(70.5, 9);
    expect(snapTo(k, { x: 200, y: 0 }, 4, 2)).toBeNull();
    expect(lineAngleAt(k, { x: 70, y: 70 })).toBeCloseTo(45, 9); expect(lineAngleAt(k, { x: 50, y: 0 })).toBeNull();
  });
  it("resta nel file; i file di prima e i dati rotti si aprono lo stesso", () => {
    const d = EXAMPLES[1]!.build(), old = JSON.parse(JSON.stringify(d));
    expect(parseDoc(JSON.stringify(old)).skeleton).toBeUndefined();
    let s = rectangle(blank(), pt(0, 0), pt(60, 30))!.shape;
    s = mark(arc(s, pt(0, 0), pt(60, 0), pt(30, -20), true)!.shape, pt(5, 5))!.shape;
    const f = addConstraint(s, { type: "fix", a: "n1", at: [0, 0] }) as { shape: Shape };
    d.skeleton = f.shape.sketch;
    expect(parseDoc(JSON.stringify(d)).skeleton).toEqual(JSON.parse(JSON.stringify(d.skeleton)));
    const bad = JSON.parse(JSON.stringify(d));
    bad.skeleton.nodes = bad.skeleton.nodes.filter((n: { id: string }) => n.id !== "n1");
    bad.skeleton.cons.push({ id: "q99", type: "symmetric", a: "n2", b: "n3" }, { id: "q98", type: "fix", a: "n2" });
    const p = parseDoc(JSON.stringify(bad)).skeleton!;
    expect(p.lines.length).toBe(2); expect(p.cons.some((c) => c.a === "n1" || c.id === "q99" || c.id === "q98")).toBe(false);
    expect(freedom({ points: [], slots: [], sketch: p, world: true }).dof).toBeGreaterThan(0);
    // elementi quotati salvati prima degli archi
    const l = old.links[1]; l.sketch = { nodes: [], lines: [], circles: [], cons: [{ id: "q1", type: "distance", a: l.points[0], b: l.points[1], value: 5 }] };
    expect(parseDoc(JSON.stringify(old)).links[1]!.sketch!.arcs).toEqual([]);
  });
  it("va nel DXF su un layer suo", () => {
    const d = EXAMPLES[1]!.build();
    d.skeleton = arc({ points: [], slots: [], sketch: skel(), world: true }, pt(0, 0), pt(60, 0), pt(30, -20))!.shape.sketch;
    const t = toDxf(d, (id) => d.points.find((p) => p.id === id)!, [], new Map());
    expect(t.match(/\nLINE\n8\nSCHELETRO/g)!.length).toBe(1); expect(t.match(/\nCIRCLE\n8\nSCHELETRO/g)!.length).toBe(1); expect(t.match(/\nARC\n8\nSCHELETRO/g)!.length).toBe(1);
  });
});

it("vista dello scheletro: si salva nel file e sparisce con lui", () => {
  const d = emptyDoc();
  d.skeleton = circle(blank(), pt(0, 0), pt(30, 0))!.shape.sketch;
  d.skeletonOff = d.skeletonFront = true;
  const again = parseDoc(JSON.stringify(d));
  expect([again.skeletonOff, again.skeletonFront]).toEqual([true, true]);
  delete d.skeleton;
  expect(JSON.stringify(parseDoc(JSON.stringify(d)))).not.toContain("skeleton");
});
