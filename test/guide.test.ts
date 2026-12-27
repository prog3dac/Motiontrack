import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addLink, addPoint, guideOf, linkOf, type MechDoc, type MPoint, mergeDoc, mergePoints, pointOf } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { computeCycle } from "../src/sim/cycle";
import { rails } from "../src/sim/rails";
import { settle } from "../src/sim/settle";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const cycleOf = (d: MechDoc) => (analyse(d).ok ? computeCycle(d) : null);
/** distanza di un punto dalla retta di una guida su un corpo */
function off(d: MechDoc, point: string): number {
  const on = guideOf(d, point)!.on;
  if (on.type !== "link") throw new Error("guida a telaio");
  const p = pointOf(d, point)!, a = pointOf(d, on.a)!, b = pointOf(d, on.b)!;
  return ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
}

describe("unione di due punti", () => {
  it("unendo una cerniera a telaio a un altro punto restano le guide di tutti i corsoi", () => {
    const d = example("biella"), A = d.motors[0]!.pivot;
    const o = addPoint(d, 200, 200, "ground"), e = addPoint(d, 240, 200);
    addLink(d, [o.id, e.id]);
    const guides = structuredClone(d.guides);
    expect(guides).toHaveLength(1);
    expect(mergePoints(d, A, o.id)).toBeNull();
    expect(d.guides).toEqual(guides);
    expect(pointOf(d, A)).toBeUndefined();
    expect(d.motors[0]!.pivot).toBe(o.id);
    // anche quando l'altro punto è mobile e diventa a telaio
    expect(mergePoints(d, o.id, e.id)).toMatch(/stessa asta/);
    const f = addPoint(d, 0, 50);
    expect(mergePoints(d, o.id, f.id)).toBeNull();
    expect(pointOf(d, f.id)!.kind).toBe("ground");
    expect(d.guides).toEqual(guides);
  });
  it("un corsoio non si unisce a una cerniera a telaio né a un altro corsoio", () => {
    const d = example("biella"), C = d.guides[0]!.point, o = addPoint(d, 200, 0, "ground"), before = structuredClone(d);
    expect(mergePoints(d, C, o.id)).toMatch(/guida/);
    expect(mergePoints(d, o.id, C)).toMatch(/guida/);
    expect(d).toEqual(before);
    mergeDoc(d, example("biella"), 300, 0);
    expect(mergePoints(d, C, d.guides[1]!.point)).toMatch(/guida/);
    expect(d.guides).toHaveLength(2);
  });
  it("un punto senza guida unito a un corsoio ne prende la guida", () => {
    const d = example("biella"), C = d.guides[0]!.point, p = addPoint(d, 50, 50), q = addPoint(d, 90, 50);
    addLink(d, [p.id, q.id]);
    expect(mergePoints(d, C, p.id)).toBeNull();
    expect(d.guides).toHaveLength(1);
    expect(guideOf(d, p.id)!.on.type).toBe("ground");
  });
});

describe("tratto di guida disegnato", () => {
  it("resta lungo quando il meccanismo non è più calcolabile, fermo sul foglio mentre il corsoio scorre", () => {
    const d = example("biella"), C = d.guides[0]!.point, full = rails(d, cycleOf(d), new Map()).get(C)!;
    const [A, B] = d.links[0]!.points.map((id) => pointOf(d, id)!) as [MPoint, MPoint];
    expect(full.hi - full.lo).toBeCloseTo(2 * Math.hypot(B.x - A.x, B.y - A.y), 4);
    // un'asta sciolta aggiunge gradi di libertà: niente ciclo
    addLink(d, [addPoint(d, 0, 100).id, addPoint(d, 50, 100).id]);
    expect(cycleOf(d)).toBeNull();
    pointOf(d, C)!.x += 7; pointOf(d, C)!.y += 5;
    const r = rails(d, null, new Map([[C, full]])).get(C)!;
    expect(r.lo).toBeCloseTo(full.lo - 7, 9); expect(r.hi).toBeCloseTo(full.hi - 7, 9);
    const g = guideOf(d, C)!;
    if (g.on.type === "ground") g.on.angle = 30;
    expect(rails(d, null, new Map([[C, full]])).size).toBe(0);
  });
  it("su un corpo copre la corsa del corsoio, misurata dal primo punto della guida", () => {
    const d = example("scozzese"), g = d.guides.find((x) => x.on.type === "link")!, r = rails(d, cycleOf(d), new Map()).get(g.point)!;
    const [o, e] = linkOf(d, d.motors[0]!.link)!.points.map((id) => pointOf(d, id)!);
    expect(r.hi - r.lo).toBeCloseTo(2 * Math.hypot(o!.x - e!.x, o!.y - e!.y), 3);
  });
});

describe("corsoio lungo un'asta", () => {
  it("spostando l'asta il corsoio resta sulla sua retta", () => {
    const d = example("glifo"), g = d.guides.find((x) => x.on.type === "link")!, before = structuredClone(d);
    if (g.on.type !== "link") return;
    pointOf(d, g.on.a)!.x += 35; pointOf(d, g.on.a)!.y -= 20;
    expect(settle(before, d, new Set([g.on.a]))).toBe(true);
    expect(off(d, g.point)).toBeCloseTo(off(before, g.point), 6);
    expect(pointOf(d, g.on.a)!.x).toBeCloseTo(pointOf(before, g.on.a)!.x + 35, 9);
  });
  it("spostando il corsoio di lato la distanza dalla retta non cambia", () => {
    const d = example("glifo"), g = d.guides.find((x) => x.on.type === "link")!, before = structuredClone(d);
    pointOf(d, g.point)!.x += 25; pointOf(d, g.point)!.y += 10;
    expect(settle(before, d, new Set([g.point]))).toBe(true);
    expect(off(d, g.point)).toBeCloseTo(off(before, g.point), 6);
  });
});
