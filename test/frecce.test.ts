import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addLink, addPoint, emptyDoc, type MechDoc, pointOf } from "../src/model/doc";
import { nudge, shapeChange } from "../src/sim/settle";
import { applyShape } from "../src/sim/apply";
import { defineAll, shapeOf } from "../src/sim/sketch";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const at = (d: MechDoc, id: string) => { const p = pointOf(d, id)!; return [p.x, p.y]; };
/** asta O–B, orizzontale, lunga 40 e vincolata del tutto */
function rod(locked: boolean) {
  const e = emptyDoc(), o = addPoint(e, 0, 0, "ground"), b = addPoint(e, 40, 0), l = addLink(e, [o.id, b.id]);
  if (locked) o.locked = true;
  const d = applyShape(e, l.id, defineAll(shapeOf(e, l.id)))!.doc;
  return { d, o: o.id, b: b.id, l: l.id };
}

describe("spostamento con le frecce", () => {
  it("sposta solo i punti scelti, senza code di cifre dopo molti passi", () => {
    const d = example("quadrilatero"), was = structuredClone(d), p = d.points[1]!;
    for (let i = 0; i < 30; i++) expect(nudge(d, [p.id], 0.1, 0)).toBe(true);
    expect(p.x).toBe(Math.round((was.points[1]!.x + 3) * 1e9) / 1e9);
    for (const q of was.points) if (q.id !== p.id) expect(at(d, q.id)).toEqual([q.x, q.y]);
  });
  it("tutto il foglio trasla senza cambiare forma, in ogni meccanismo pronto", () => {
    for (const x of EXAMPLES) {
      const d = x.build(), was = structuredClone(d);
      expect(nudge(d, d.points.map((p) => p.id), 10, -1), x.id).toBe(true);
      for (const p of was.points) { expect(pointOf(d, p.id)!.x, x.id).toBeCloseTo(p.x + 10, 6); expect(pointOf(d, p.id)!.y, x.id).toBeCloseTo(p.y - 1, 6); }
      for (const l of was.links) expect(shapeChange(was, d, l.id), x.id).toBeLessThan(1e-6);
    }
  });
  it("un elemento vincolato del tutto si sposta intero e non cambia forma", () => {
    const { d, o, b, l } = rod(false), was = structuredClone(d);
    expect(nudge(d, [o, b], 0, 1)).toBe(true);
    expect([...at(d, o), ...at(d, b)]).toEqual([0, 1, 40, 1]);
    expect(shapeChange(was, d, l)).toBeLessThan(1e-6);
  });
  it("con la cerniera «Fisso» l'elemento le gira attorno, e se non può resta com'è", () => {
    const { d, o, b, l } = rod(true), was = structuredClone(d);
    expect(nudge(d, [o, b], 1, 0)).toBe(false);
    expect(d).toEqual(was);
    expect(nudge(d, [o, b], 0, 1)).toBe(true);
    expect(at(d, o)).toEqual([0, 0]);
    expect(at(d, b)[1]).toBeGreaterThan(0.9);
    expect(shapeChange(was, d, l)).toBeLessThan(1e-6);
    expect(nudge(d, [o], 1, 0)).toBe(false);
  });
});
