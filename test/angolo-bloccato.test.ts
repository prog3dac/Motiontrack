import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { camMotion } from "../src/sim/cam";
import { computeCycle } from "../src/sim/cycle";
import { addLink, addPoint, emptyDoc, type MechDoc, pointOf } from "../src/model/doc";
import { alignShafts, joinShaft, shaftOf } from "../src/model/shafts";
import { keyedHold, nudge, settle, turnKeyed } from "../src/sim/settle";

/** due aste A–B e A–C sullo stesso supporto, a 90°; una terza, folle, A–D */
function three(key = true) {
  const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 40, 0), c = addPoint(d, 0, 30), e = addPoint(d, -20, 0);
  const l1 = addLink(d, [a.id, b.id]), l2 = addLink(d, [a.id, c.id]), l3 = addLink(d, [a.id, e.id]);
  alignShafts(d);
  if (key) expect(joinShaft(d, l2.id, l1.id)).toBeNull();
  return { d, a: a.id, b: b.id, c: c.id, e: e.id, l1, l2, l3 };
}
const xy = (d: MechDoc, id: string) => { const p = pointOf(d, id)!; return [p.x, p.y].map((v) => Math.round(v * 1e6) / 1e6 || 0); };
const drag = (d: MechDoc, id: string, x: number, y: number) => {
  const was = structuredClone(d); Object.assign(pointOf(d, id)!, { x, y });
  const more = turnKeyed(was, d, new Set([id]));
  return settle(was, d, new Set([id, ...more])) && keyedHold(was, d, more);
};

describe("angolo bloccato tra elementi calettati", () => {
  it("trascinando una punta gira tutto l'albero; cambia lunghezza solo l'asta trascinata, e quella folle resta ferma", () => {
    const { d, b, c, e } = three();
    expect(drag(d, b, 0, 50)).toBe(true);
    expect([xy(d, b), xy(d, c), xy(d, e)]).toEqual([[0, 50], [-30, 0], [-20, 0]]);
  });
  it("su alberi diversi non si segue nessuno", () => {
    const { d, b, c } = three(false);
    drag(d, b, 0, 50);
    expect(xy(d, c)).toEqual([0, 30]);
  });
  it("spostando il supporto gli elementi calettati tengono l'angolo e le altre misure", () => {
    const { d, a, b, c } = three();
    drag(d, a, 40, -40);
    expect(xy(d, b)).toEqual([40, 0]);
    expect(xy(d, c)).toEqual([10, -40]);
  });
  it("vale anche con le frecce, e due punte spostate insieme restano dove le si mette", () => {
    const { d, b, c, l1 } = three();
    expect(nudge(d, [b], 0, 40)).toBe(true);
    expect(Math.atan2(pointOf(d, c)!.y, pointOf(d, c)!.x) - Math.atan2(40, 40)).toBeCloseTo(Math.PI / 2, 9);
    expect(Math.hypot(pointOf(d, c)!.x, pointOf(d, c)!.y)).toBeCloseTo(30, 9);
    expect(shaftOf(d, l1.shaft)).toBeTruthy();
    const was = structuredClone(d);
    expect(turnKeyed(was, d, new Set([b, c])).size).toBe(0);
  });
});

describe("camme sull'albero che gira", () => {
  const load = (name: string) => { const d = EXAMPLES.find((e) => e.name === name)!.build(); alignShafts(d); return d; };
  /** aggiunge una manovella calettata sull'albero della camma */
  const crank = (d: MechDoc) => { const c = d.cams[0]!, O = pointOf(d, c.pivot)!, tip = addPoint(d, O.x + 30, O.y), l = addLink(d, [c.pivot, tip.id]); alignShafts(d); expect(joinShaft(d, l.id, c.link)).toBeNull(); return tip.id; };
  for (const name of ["Camma con punteria", "Camma con leva oscillante", "Camma a gola", "Camme coniugate"]) it(`${name}: la fase avanza dell'angolo, il cedente segue la legge e il raggio base resta`, () => {
    const d = load(name), tip = crank(d), c = d.cams[0]!, O = pointOf(d, c.pivot)!, was = structuredClone(d), m0 = camMotion(d, c)!;
    for (const deg of [35, 100, -70]) {
      Object.assign(d, structuredClone(was));
      const t = (deg * Math.PI) / 180;
      expect(drag(d, tip, O.x + 30 * Math.cos(t), O.y + 30 * Math.sin(t))).toBe(true);
      const k = d.cams[0]!, m = camMotion(d, k)!, q = m0.at(m0.phase + t * m0.dir), Q = pointOf(d, k.point)!;
      expect(m.base).toBeCloseTo(m0.base, 6);
      expect(Math.sin(((k.phase - was.cams[0]!.phase - deg * m0.dir) * Math.PI) / 360)).toBeCloseTo(0, 9);
      expect([Q.x - O.x, Q.y - O.y].map((v) => v.toFixed(6))).toEqual([q.x, q.y].map((v) => v.toFixed(6)));
      // il moto è quello di prima, solo disegnato in un altro istante
      const A = computeCycle(was)!, B = computeCycle(d)!, lift = (y: typeof A) => { const i = y.index.get(k.point)! * 2, p = y.samples.map((s) => Math.hypot(s.q[i]! - O.x, s.q[i + 1]! - O.y)); return [Math.min(...p), Math.max(...p)]; };
      lift(A).forEach((v, i) => expect(lift(B)[i]!).toBeCloseTo(v, 2));
    }
  });
});
