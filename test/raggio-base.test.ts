import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { type MechDoc, mergeDoc, parseDoc, pointOf } from "../src/model/doc";
import { alignShafts } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { holdBases } from "../src/sim/apply";
import { camMotion, followerOf } from "../src/sim/cam";
import { nudge } from "../src/sim/settle";

const load = (id: string): MechDoc => { const d = EXAMPLES.find((e) => e.id === id)!.build(); alignShafts(d); return d; };
const base = (d: MechDoc, i = 0) => camMotion(d, d.cams[i]!)!.base;
const lock = (d: MechDoc) => { for (const c of d.cams) c.base = camMotion(d, c)!.base; return d; };
const ALL = EXAMPLES.filter((e) => e.build().cams.length).map((e) => e.id);

describe("raggio base bloccato", () => {
  for (const id of ALL) it(`${id}: spostando il cedente il raggio base resta e il meccanismo si muove ancora`, () => {
    for (const [dx, dy] of [[0, 6], [4, 0], [-3, -5]] as const) {
      const d = lock(load(id)), was = structuredClone(d), want = d.cams.map((c) => c.base!);
      if (!nudge(d, [d.cams[0]!.point], dx, dy)) continue;
      expect(holdBases(was, d)).toBeNull();
      d.cams.forEach((_, i) => expect(base(d, i)).toBeCloseTo(want[i]!, 5));
      expect(analyse(d)).toMatchObject({ dof: analyse(was).dof, ok: true });
    }
  });
  it("lungo la guida il cedente torna dov'era, di lato cambia solo il disassamento", () => {
    const d = lock(load("camma")), was = structuredClone(d), c = d.cams[0]!, g = followerOf(d, c)!, a = ((g.type === "slide" ? g.angle : 0) * Math.PI) / 180;
    const stem = d.links.filter((l) => l.points.includes(c.point)).flatMap((l) => l.points), ids = new Set([c.point, ...stem]);
    nudge(d, ids, 8 * Math.cos(a), 8 * Math.sin(a));
    expect(holdBases(was, d)).toBeNull();
    expect(d.points).toEqual(was.points);
    nudge(d, ids, -5 * Math.sin(a), 5 * Math.cos(a));
    expect(holdBases(was, d)).toBeNull();
    expect(camMotion(d, d.cams[0]!)!.offset).toBeCloseTo(Math.abs(camMotion(was, c)!.offset + 5), 5);
    expect(base(d)).toBeCloseTo(c.base!, 5);
  });
  it("spostando il supporto il cedente segue la camma", () => {
    const d = lock(load("camma")), was = structuredClone(d), c = d.cams[0]!, body = d.links.find((l) => l.id === c.link)!;
    nudge(d, body.points, 0, -7);
    expect(Math.abs(base(d) - c.base!)).toBeGreaterThan(1);
    expect(holdBases(was, d)).toBeNull();
    expect(base(d)).toBeCloseTo(c.base!, 5);
    expect(pointOf(d, c.pivot)!.y).toBeCloseTo(pointOf(was, c.pivot)!.y - 7, 9);
  });
  it("se il cedente non ci arriva lo dice", () => {
    const d = load("camma"), was = structuredClone(d), c = d.cams[0]!, stem = d.links.filter((l) => l.points.includes(c.point)).flatMap((l) => l.points);
    lock(d);
    const g = followerOf(d, c)!, a = ((g.type === "slide" ? g.angle : 0) * Math.PI) / 180;
    nudge(d, new Set([c.point, ...stem]), -500 * Math.sin(a), 500 * Math.cos(a));
    expect(holdBases(was, d)?.id).toBe(c.id);
  });
  it("senza blocco non cambia niente", () => {
    const d = load("camma"), was = structuredClone(d);
    nudge(d, [d.cams[0]!.point], 0, 5);
    const now = structuredClone(d);
    expect(holdBases(was, d)).toBeNull();
    expect(d).toEqual(now);
  });
  it("si salva e si copia; un valore rotto si scarta", () => {
    const d = lock(load("camma"));
    expect(parseDoc(JSON.stringify(d)).cams[0]!.base).toBe(d.cams[0]!.base);
    mergeDoc(d, structuredClone(d), 300, 0);
    expect(d.cams[1]!.base).toBe(d.cams[0]!.base);
    d.cams[0]!.base = -3;
    expect(parseDoc(JSON.stringify(d)).cams[0]!.base).toBeUndefined();
  });
});
