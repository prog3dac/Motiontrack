import { describe, expect, it } from "vitest";
import { addLink, addPoint, emptyDoc, hasOutline, linkOf, type MechDoc, mergeDoc, parseDoc, pointOf, type MSketch } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { readDxf, withIds } from "../src/model/dxfread";
import { bodyMass, computedMass, contourMoments, contourOf } from "../src/model/outline";
import { momentsOf, outlineOf, TAU } from "../src/model/refs";
import { computeCycle } from "../src/sim/cycle";
import { sliderCrank } from "../src/examples";
import { computeForces, G, massOf } from "../src/sim/forces";
import { settle, shapeChange } from "../src/sim/settle";
import { isDefined } from "../src/sim/sketch";
import { drawMechanism } from "../src/ui/render";

const empty = (): MSketch => ({ turn: 0, nodes: [], lines: [], circles: [], arcs: [], cons: [] });
/** asta da (10,10) lunga 100 verso l'alto */
function rod(): { d: MechDoc; l: MechDoc["links"][number] } {
  const d = emptyDoc(), a = addPoint(d, 10, 10, "ground"), b = addPoint(d, 10, 110), l = addLink(d, [a.id, b.id]);
  return { d, l: linkOf(d, l.id)! };
}
/** rettangolo 100 × 20 attorno alla base, con le linee segnate come contorno */
function plate(): ReturnType<typeof rod> {
  const r = rod(), n = [[0, -10], [100, -10], [100, 10], [0, 10]];
  r.l.sketch = { ...empty(), nodes: n.map(([x, y], i) => ({ id: `n${i + 1}`, x: x!, y: y! })), lines: n.map((_, i) => ({ id: `r${i + 1}`, a: `n${i + 1}`, b: `n${((i + 1) % 4) + 1}`, edge: true })) };
  return r;
}

describe("contorno automatico da una larghezza", () => {
  it("ha le estremità tonde, segue la lunghezza e non blocca l'elemento", () => {
    const { d, l } = rod(); l.width = 20;
    const c = contourOf(d, l)!;
    expect(c).toHaveLength(4); expect(contourOf(d, l)).toBe(c);
    expect(momentsOf(c)!.area / (2000 + Math.PI * 100)).toBeCloseTo(1, 4);
    expect(hasOutline(l)).toBe(false); expect(isDefined(d, l.id)).toBe(false);
    pointOf(d, l.points[1]!)!.y = 210;
    expect(momentsOf(contourOf(d, l)!)!.area / (4000 + Math.PI * 100)).toBeCloseTo(1, 4);
    delete l.width; expect(contourOf(d, l)).toBeNull();
  });
  it("su un corpo di tre punti gira attorno a tutti", () => {
    const { d, l } = rod(), p = addPoint(d, 60, 10); l.points.push(p.id); l.width = 20;
    expect(outlineOf(contourOf(d, l)!).polys).toHaveLength(1);
    expect(momentsOf(contourOf(d, l)!)!.area / (2500 + 10 * (150 + Math.hypot(100, 50)) + Math.PI * 100)).toBeCloseTo(1, 4);
  });
  it("si salva, si duplica, si disegna ed esce nel DXF", () => {
    const { d, l } = rod(); Object.assign(l, { width: 20, thick: 8, density: 2700 });
    expect(parseDoc(JSON.stringify(d)).links[0]).toMatchObject({ width: 20, thick: 8, density: 2700 });
    expect(parseDoc(JSON.stringify(d).replace('"width":20', '"width":-3')).links[0]!.width).toBeUndefined();
    const two = structuredClone(d); mergeDoc(two, d, 300, 0); expect(two.links[1]).toMatchObject({ width: 20, thick: 8, density: 2700 });
    const pos = (id: string) => pointOf(d, id)!;
    expect(drawMechanism(d, pos, { k: 1 })).toMatch(/m-part/); expect(drawMechanism(d, pos, { k: 1, outlines: false })).not.toMatch(/m-part/);
    expect(readDxf(toDxf(d, pos, [], new Map(), [])).layers.find((x) => x.name === "CONTORNI")!.count).toBe(4);
  });
});

describe("contorno disegnato", () => {
  it("vale solo quello che è segnato; rende rigido l'elemento e si salva", () => {
    const { d, l } = plate();
    expect(hasOutline(l)).toBe(true); expect(isDefined(d, l.id)).toBe(true);
    expect(momentsOf(contourOf(d, l)!)).toMatchObject({ area: 2000, x: 50 });
    expect(parseDoc(JSON.stringify(d)).links[0]!.sketch!.lines.every((x) => x.edge)).toBe(true);
    const n = structuredClone(d), b = pointOf(n, l.points[1]!)!; b.x += 30; b.y += 30;
    settle(d, n, new Set([b.id])); expect(shapeChange(d, n, l.id)).toBeLessThan(1e-6);
    delete l.sketch!.lines[2]!.edge; expect(momentsOf(contourOf(d, l)!)).toBeNull();
    for (const x of l.sketch!.lines) delete x.edge;
    expect(hasOutline(l)).toBe(false); expect(contourOf(d, l)).toBeNull();
  });
  it("può usare i punti dell'elemento e unirsi a geometrie importate", () => {
    const { d, l } = rod(), [a, b] = l.points as [string, string];
    l.sketch = { ...empty(), nodes: [{ id: "n1", x: 0, y: 40 }], lines: [{ id: "r1", a, b, edge: true }, { id: "r2", a: b, b: "n1", edge: true }], circles: [{ id: "k1", c: a, r: 200 }], refs: [{ id: "d1", l: [0, 40, 0, 0] }] };
    expect(contourOf(d, l)).toHaveLength(3); expect(momentsOf(contourOf(d, l)!)!.area).toBeCloseTo(2000);
    const before = contourOf(d, l); l.sketch.refs = [{ id: "d1", l: [0, 40, 1, 1] }]; expect(contourOf(d, l)).not.toBe(before);
  });
});

describe("massa dal contorno", () => {
  it("area, fori, isole e doppioni", () => {
    const ring = [{ a: [500, 300, 50, 0, TAU] }, { a: [500, 300, 30, 0, TAU] }], m = momentsOf(withIds(ring))!;
    expect(m.area / (Math.PI * 1600)).toBeCloseTo(1, 3); expect(m.x).toBeCloseTo(500); expect(m.y).toBeCloseTo(300);
    expect((m.r2 - 500 ** 2 - 300 ** 2) / ((50 ** 2 + 30 ** 2) / 2)).toBeCloseTo(1, 3);
    expect(momentsOf(withIds([...ring, { a: [500, 300, 10, 0, TAU] }]))!.area / (Math.PI * 1700)).toBeCloseTo(1, 3);
    expect(momentsOf(withIds([...ring, ...ring]))!.area).toBeCloseTo(m.area);
    const sq = [{ l: [0, 0, 10, 0] }, { l: [10, 0, 10, 10] }, { l: [10, 10, 0, 10] }, { l: [0, 10, 0, 0] }];
    expect(momentsOf(withIds([...sq, { l: [10, 0, 0, 0] }]))!.area).toBeCloseTo(100);
  });
  it("migliaia di fori in un attimo", () => {
    const holes = Array.from({ length: 2900 }, (_, i) => ({ a: [10 * (i % 60) + 5, 10 * Math.floor(i / 60) + 5, 3, 0, TAU] })), t = performance.now();
    const m = momentsOf(withIds([{ l: [0, 0, 600, 0] }, { l: [600, 0, 600, 500] }, { l: [600, 500, 0, 500] }, { l: [0, 500, 0, 0] }, ...holes]))!;
    expect(m.area / (300000 - 2900 * Math.PI * 9)).toBeCloseTo(1, 3); expect(performance.now() - t).toBeLessThan(2000);
  });
  it("spessore e densità danno i kg; senza spessore vale quella scritta", () => {
    const { d, l } = plate(); l.mass = 3;
    expect(bodyMass(d, l)).toBe(3); expect(computedMass(d, l)).toBeNull();
    l.thick = 10; expect(bodyMass(d, l)).toBeCloseTo(0.157, 9);
    l.density = 2700; expect(bodyMass(d, l)).toBeCloseTo(0.054, 9);
    delete l.sketch!.lines[0]!.edge; expect(bodyMass(d, l)).toBe(3);
  });
  it.each([[false], [true]])("un'asola si toglie una volta sola (ad arco: %s)", (bent) => {
    const { d, l } = plate(), a = addPoint(d, 10, 40), b = addPoint(d, 10, 60), c = addPoint(d, 110, 50);
    l.points.push(a.id, b.id, ...(bent ? [c.id] : []));
    d.slots.push({ id: "s1", name: "1", link: l.id, a: a.id, b: b.id, ...(bent ? { c: c.id } : {}), width: 6 });
    const R = Math.hypot(100, 10), long = bent ? 2 * Math.asin(10 / R) * R : 20, cut = long * 6 + Math.PI * 9;
    expect(contourMoments(d, l)!.area).toBeCloseTo(2000 - cut, 1);
    // la stessa asola già disegnata nel contorno
    if (bent) return;
    l.sketch!.refs = withIds([{ l: [30, -3, 50, -3] }, { a: [50, 0, 3, 1.5 * Math.PI, Math.PI] }, { l: [50, 3, 30, 3] }, { a: [30, 0, 3, Math.PI / 2, Math.PI] }]);
    expect(contourMoments(d, l)!.area).toBeCloseTo(2000 - cut, 1);
  });
  it("baricentro e inerzia nel riferimento della base, anche girata e con la base tra altri punti", () => {
    const { d, l } = plate(); l.mass = 1;
    let m = massOf(d, l); // rettangolo 100 × 20 dal primo punto
    expect(m.x).toBeCloseTo(0.5); expect(m.y).toBeCloseTo(0); expect(m.r2).toBeCloseTo((100 ** 2 / 3 + 20 ** 2 / 12) / 100 ** 2);
    const p = addPoint(d, 10, -2990); l.points.push(p.id); m = massOf(d, l); // con un punto lontano la base va da B a quello
    expect([m.a, m.b]).toEqual([l.points[1], p.id]);
    const from = 50, L = 3100;
    expect(m.x).toBeCloseTo(from / L, 6); expect(m.r2).toBeCloseTo((from ** 2 + 100 ** 2 / 12 + 20 ** 2 / 12) / L ** 2, 8);
  });
  it("il peso e l'inerzia arrivano al motore", () => {
    const run = (set: (d: MechDoc) => void) => { const d = sliderCrank(40, 120, 0, 60); set(d); return computeForces(d, computeCycle(d)!)!.drivers[0]!.effort; };
    // un'asta larga quasi niente si comporta come quella uniforme
    const thin = run((d) => { d.links[1]!.mass = 2; d.links[1]!.width = 0.1; }), bar = run((d) => { d.links[1]!.mass = 2; });
    thin.forEach((v, i) => expect(v).toBeCloseTo(bar[i]!, 2));
    // manovella con il baricentro sull'asse: il contorno è simmetrico attorno al supporto e il peso non chiede coppia
    const still = run((d) => { const k = d.links[0]!; k.mass = 5; k.sketch = { ...empty(), refs: withIds([{ a: [0, 0, 60, 0, TAU] }]) }; });
    expect(Math.max(...still.map(Math.abs))).toBeLessThan(1e-6);
    const off = run((d) => { d.links[0]!.mass = 5; });
    expect(Math.max(...off.map(Math.abs))).toBeCloseTo((5 * G * 20) / 1000, 2);
  });
});
