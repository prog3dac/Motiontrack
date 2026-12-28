import { describe, expect, it } from "vitest";
import { defineAll, shapeOf } from "../src/sim/sketch";
import { EXAMPLES, fourBar } from "../src/examples";
import { addCylinder, addLink, addPoint, addSlot, emptyDoc, guideOf, linkOf, type MechDoc, mergePoints, parseDoc, pointOf, putInSlot, setLoad } from "../src/model/doc";
import { disconnect, elementsAt, jointsOf, sharedPoints, splitAll, splitPoint } from "../src/model/joints";
import { shapeChange } from "../src/sim/settle";
import { alignShafts } from "../src/model/shafts";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const lengths = (d: MechDoc) => d.links.map((l) => { const [a, b] = l.points.map((p) => pointOf(d, p)!); return Math.hypot(a!.x - b!.x, a!.y - b!.y); });
const kinds = (d: MechDoc, id: string) => jointsOf(d, id).map((j) => `${j.type} ${pointOf(d, j.at)!.name}${j.type === "hinge" ? ` ${j.others.length}` : ""}`);

describe("elenco dei collegamenti", () => {
  it("biella-manovella: telaio, cerniera, guida e motore", () => {
    const d = example("biella"), [crank, rod] = d.links.map((l) => l.id) as [string, string], [A, B, C] = d.points.map((p) => p.id) as [string, string, string];
    expect(kinds(d, crank)).toEqual(["hinge A 0", "hinge B 1"]);
    expect(kinds(d, rod)).toEqual(["hinge B 1", "hinge C 0"]);
    expect(kinds(d, A)).toEqual(["hold A", "motor A"]);
    expect(kinds(d, B)).toEqual(["hinge B 1", "hinge B 1"]);
    expect(kinds(d, C)).toEqual(["hold C"]);
    expect(jointsOf(d, "boh")).toEqual([]);
  });
  it("un'asta e la sua asola elencano i perni che vi scorrono, non gli estremi dell'asola", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0), b = addPoint(d, 100, 0), l = addLink(d, [a.id, b.id]), s = addSlot(d, l.id, { x: 20, y: 0 }, { x: 80, y: 0 }, 5);
    const p = addPoint(d, 50, 0), q = addPoint(d, 50, 40), pin = addLink(d, [p.id, q.id]);
    putInSlot(d, p.id, s.id);
    for (const id of [l.id, s.id]) expect(jointsOf(d, id)).toEqual([{ type: "hold", at: p.id }]);
    expect(disconnect(d, jointsOf(d, s.id)[0]!)).toBe(p.id);
    expect(d.guides).toEqual([]); expect(d.slots).toHaveLength(1); expect(linkOf(d, pin.id)!.points).toEqual([p.id, q.id]);
  });
});

describe("scollegare", () => {
  it("separa due aste, anche vincolate, senza eliminarle né cambiarle, e si possono riunire", () => {
    const d = fourBar(40, 120, 80, 100); alignShafts(d);
    for (const l of d.links) l.sketch = defineAll(shapeOf(d, l.id)).sketch;
    const before = structuredClone(d), [crank, rod] = d.links.map((l) => l.id) as [string, string], B = linkOf(d, crank)!.points[1]!;
    const q = disconnect(d, jointsOf(d, rod).find((j) => j.at === B)!)!;
    expect(q).not.toBe(B);
    expect(pointOf(d, q)).toMatchObject({ x: pointOf(d, B)!.x, y: pointOf(d, B)!.y, kind: "free" });
    expect(d.links).toHaveLength(3); expect(lengths(d)).toEqual(lengths(before));
    expect(shapeChange(before, d, crank)).toBe(0);
    expect(elementsAt(d, B)).toEqual([crank]); expect(elementsAt(d, q)).toEqual([rod]);
    expect(d.motors).toEqual(before.motors);
    expect(parseDoc(JSON.stringify(d)).links).toEqual(d.links);
    expect(mergePoints(d, q, B)).toBeNull();
    expect(d).toEqual(before);
  });
  it("con più elementi sulla stessa cerniera a telaio si stacca solo quello scelto; il motore resta sul suo albero", () => {
    const d = example("biella"), A = d.motors[0]!.pivot, crank = d.motors[0]!.link, other = addLink(d, [A, addPoint(d, 0, 80).id]).id;
    alignShafts(d);
    setLoad(d, A, { mass: 2 });
    const c = addCylinder(d, A, addPoint(d, -60, 0).id).id;
    expect(jointsOf(d, crank).find((j) => j.at === A)).toMatchObject({ others: [other, c] });
    const q = splitPoint(d, A, crank);
    expect(pointOf(d, A)!.kind).toBe("ground"); expect(pointOf(d, q)!.kind).toBe("free");
    expect(elementsAt(d, A)).toEqual([other, c]); expect(d.motors).toMatchObject([{ id: "m1", pivot: A, link: "" }]); expect(d.loads).toMatchObject([{ point: A }]);
    // il cilindro si stacca allo stesso modo
    const k = splitPoint(d, A, c);
    expect(d.cylinders[0]!.a).toBe(k); expect(elementsAt(d, A)).toEqual([other]);
  });
  it("un'asta sola sul telaio o su una guida diventa libera, il motore si toglie da solo", () => {
    const d = example("biella"), [A, , C] = d.points.map((p) => p.id) as [string, string, string], [crank, rod] = d.links.map((l) => l.id) as [string, string];
    expect(disconnect(d, jointsOf(d, rod).find((j) => j.at === C)!)).toBe(C);
    expect(guideOf(d, C)).toBeUndefined();
    expect(disconnect(d, jointsOf(d, A).find((j) => j.type === "motor")!)).toBeNull();
    expect(d.motors).toEqual([]); expect(pointOf(d, A)!.kind).toBe("ground");
    disconnect(d, jointsOf(d, crank).find((j) => j.at === A)!);
    expect(pointOf(d, A)!.kind).toBe("free"); expect(d.points).toHaveLength(3); expect(d.links).toHaveLength(2);
  });
  it("staccando un'asta che fa da guida, la guida e lo schizzo passano al punto nuovo", () => {
    const d = example("glifo"), g = d.guides.find((x) => x.on.type === "link")!;
    if (g.on.type !== "link") return;
    const lever = linkOf(d, g.on.link)!, at = lever.points.find((p) => elementsAt(d, p).length > 1)!;
    lever.sketch = { nodes: [], lines: [{ id: "r1", a: lever.points[0]!, b: lever.points[1]! }], circles: [], arcs: [], cons: [] };
    const q = splitPoint(d, at, lever.id);
    expect([g.on.a, g.on.b]).toContain(q); expect([g.on.a, g.on.b]).not.toContain(at);
    expect(d.guides).toContainEqual(g);
    expect([lever.sketch.lines[0]!.a, lever.sketch.lines[0]!.b]).toEqual(lever.points);
  });
  it("separare tutto in un punto lascia ogni elemento con il suo", () => {
    const d = fourBar(40, 120, 80, 100), B = d.links[0]!.points[1]!, extra = addLink(d, [B, addPoint(d, 0, 90).id]), n = d.points.length;
    expect(sharedPoints(d, new Set([B, d.links[0]!.points[0]!]))).toEqual([B]);
    expect(sharedPoints(d, new Set([B, extra.id]))).toEqual([]);
    splitAll(d, B);
    expect(d.points).toHaveLength(n + 2); expect(elementsAt(d, B)).toHaveLength(1); expect(sharedPoints(d, new Set([B]))).toEqual([]);
  });
});
