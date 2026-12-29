import { describe, expect, it } from "vitest";
import { addLink, addPoint, emptyDoc, hasOutline, linkOf, mergeDoc, type MechDoc, mirrorSketch, type MRef, parseDoc, pointOf, reframeSketch } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { readDxf, withIds } from "../src/model/dxfread";
import { boxOf, isInside, mirroredRef, outlineOf, TAU } from "../src/model/refs";
import { applyShape } from "../src/sim/apply";
import { settle, shapeChange } from "../src/sim/settle";
import { isDefined, missing, shapeOf } from "../src/sim/sketch";
import { drawMechanism, partExtent } from "../src/ui/render";

/** biella ad asola: fori in (0,0) e (100,0), con un asse che esce dai due lati */
const biella = (): MRef[] => withIds([{ l: [0, -15, 100, -15] }, { a: [100, 0, 15, 1.5 * Math.PI, Math.PI] }, { l: [100, 15, 0, 15] }, { a: [0, 0, 15, Math.PI / 2, Math.PI] }, { a: [0, 0, 6, 0, TAU] }, { a: [100, 0, 6, 0, TAU] }, { l: [-30, 0, 130, 0] }]);
function mech(): MechDoc {
  const d = emptyDoc(), a = addPoint(d, 10, 10, "ground"), b = addPoint(d, 10, 110), c = addPoint(d, 150, 110);
  const l = addLink(d, [a.id, b.id]); addLink(d, [b.id, c.id]);
  linkOf(d, l.id)!.sketch = { turn: 0, nodes: [], lines: [], circles: [], arcs: [], cons: [], refs: biella() };
  return d;
}
const area = (p: { x: number; y: number }[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0) / 2);

describe("contorni chiusi", () => {
  it("il bordo si chiude anche con le geometrie in disordine e un asse che finisce nel vuoto", () => {
    const r = biella(), o = outlineOf([r[2]!, r[6]!, r[0]!, r[4]!, r[3]!, r[1]!, r[5]!]);
    expect(o.polys).toHaveLength(3);
    expect(Math.max(...o.polys.map(area)) / (3000 + Math.PI * 225)).toBeCloseTo(1, 2);
    expect(isInside(o.polys, { x: 50, y: 5 })).toBe(true);
    expect(isInside(o.polys, { x: 1, y: 1 })).toBe(false); // nel foro
    expect(isInside(o.polys, { x: 125, y: 0 })).toBe(false);
  });
  it("due giri che si toccano in un vertice, e un lembo aperto", () => {
    const sq = (x: number, y: number) => [{ l: [x, y, x + 10, y] }, { l: [x + 10, y, x + 10, y + 10] }, { l: [x + 10, y + 10, x, y + 10] }, { l: [x, y + 10, x, y] }];
    expect(outlineOf(withIds([...sq(0, 0), ...sq(10, 10)])).polys.map(area).reduce((a, b) => a + b)).toBeCloseTo(200);
    expect(outlineOf(withIds(sq(0, 0).slice(0, 3))).polys).toHaveLength(0);
    // un CAD chiude a meno di un centesimo
    expect(outlineOf(withIds([{ l: [0, 0, 10, 0] }, { l: [10.004, 0.003, 5, 8] }, { l: [5, 8, 0.004, 0] }])).polys).toHaveLength(1);
  });
  it("migliaia di tratti in un attimo", () => {
    const n = 3000, p = (i: number) => [100 * Math.cos((TAU * i) / n), 100 * Math.sin((TAU * i) / n)], t = performance.now();
    const o = outlineOf(withIds(Array.from({ length: n }, (_, i) => ({ l: [...p(i), ...p((i + 1) % n)] }))));
    expect(o.polys).toHaveLength(1); expect(performance.now() - t).toBeLessThan(300);
  });
});

describe("elemento con il contorno di una parte", () => {
  it("è rigido senza quote, e torna libero se il contorno si toglie", () => {
    const d = mech(), l = d.links[0]!;
    expect(hasOutline(l)).toBe(true); expect(isDefined(d, l.id)).toBe(true); expect(isDefined(d, d.links[1]!.id)).toBe(false);
    const n = structuredClone(d), b = pointOf(n, l.points[1]!)!;
    b.x += 30; b.y += 30;
    settle(d, n, new Set([b.id]));
    expect(shapeChange(d, n, l.id)).toBeLessThan(1e-6);
    delete l.sketch;
    expect(isDefined(d, l.id)).toBe(false);
  });
  it("si salva, si duplica e segue il cambio di riferimento e lo specchio", () => {
    const d = mech();
    expect(parseDoc(JSON.stringify(d)).links[0]!.sketch!.refs).toEqual(biella());
    const two = structuredClone(d); mergeDoc(two, d, 300, 0);
    expect(two.links[2]!.sketch!.refs).toEqual(biella());
    const l = structuredClone(d.links[0]!);
    reframeSketch(l, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 100, y: 0 }, { x: 0, y: 0 }]);
    expect(boxOf(l.sketch!.refs![4]!)).toEqual({ x0: -106, y0: -6, x1: -94, y1: 6 });
    const r: MRef = { id: "d1", a: [5, 3, 10, 0, Math.PI / 2] }, m = mirroredRef(r) as { a: number[] };
    [5, -3, 10, 1.5 * Math.PI, Math.PI / 2].forEach((v, i) => expect(m.a[i]).toBeCloseTo(v, 9));
    const k = structuredClone(d.links[0]!.sketch!); mirrorSketch(k); mirrorSketch(k);
    expect(k.refs!.map(boxOf)).toEqual(biella().map(boxOf));
  });
  it("l'Editor lo riporta sul foglio senza girarlo né perderlo", () => {
    const d = mech(), l = d.links[0]!, s = shapeOf(d, l.id);
    expect(s.points[1]!.x).toBeCloseTo(100); expect(missing(s)).toBe(1);
    const r = applyShape(d, l.id, { ...s, points: s.points.map((p, i) => (i ? { ...p, x: 90 } : p)) })!;
    expect(r.doc.links[0]!.sketch!.refs).toEqual(biella());
    expect(pointOf(r.doc, l.points[1]!)!.y).toBeCloseTo(100);
  });
  it("sul foglio si disegna girato con l'asta, si può nascondere e sta sotto le altre", () => {
    const d = mech(), pos = (id: string) => pointOf(d, id)!, svg = drawMechanism(d, pos, { k: 1 });
    expect(svg).toMatch(/class="m-part"/); expect(svg).toMatch(/translate\(10 -10\) rotate\(-90\.00000\)/);
    expect(svg.indexOf("m-part")).toBeLessThan(svg.indexOf("m-body"));
    expect(drawMechanism(d, pos, { k: 1, outlines: false })).not.toMatch(/m-part/);
    const e = partExtent(d, d.links, pos); expect(Math.max(...e.map((p) => p.y))).toBeCloseTo(140); expect(Math.min(...e.map((p) => p.x))).toBeCloseTo(-5);
  });
  it("esce nel DXF sul suo layer, nella posizione mostrata", () => {
    const d = mech(), pos = (id: string) => pointOf(d, id)!, f = readDxf(toDxf(d, pos, [], new Map(), []));
    expect(f.layers.find((x) => x.name === "CONTORNI")!.count).toBe(7);
    const hole = f.items.filter((x) => x.layer === "CONTORNI").map((x) => x.ref).filter((r) => "a" in r && r.a[2] === 6).map((r) => (r as { a: number[] }).a.slice(0, 2));
    expect(hole.map((p) => p.map((v) => Math.round(v * 1e4) / 1e4))).toEqual([[10, 10], [10, 110]]);
    delete d.links[0]!.sketch;
    expect(toDxf(d, pos, [], new Map(), [])).not.toMatch(/CONTORNI/);
  });
});
