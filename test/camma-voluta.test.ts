import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addMotion, emptyDoc, type MechDoc, mergeDoc, parseDoc } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { camMotion, camReport, lawAt, pressLimit } from "../src/sim/cam";
import { computeCycle, withBase, withRotation } from "../src/sim/cycle";
import { runLaw } from "../src/sim/drive";
import { checkDrives, fixDrive, proposeBase } from "../src/sim/inverse";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
/** scarto massimo tra la slitta e il suo movimento, con la camma ricavata che gira davvero */
function gap(d: MechDoc): number {
  const w = d.motions[0]!, cy = computeCycle(d)!, on = w.on, T = w.law.reduce((a, s) => a + s.time, 0);
  if (on.type !== "slide") throw new Error("serve un corsoio");
  const i = cy.index.get(on.point)! * 2 + 1, y0 = cy.samples[0]!.q[i]!;
  return Math.max(...cy.samples.map((s) => Math.abs(s.q[i]! - y0 - runLaw(w.law, (s.t / cy.period) * T).s)));
}

describe("camma dal movimento voluto", () => {
  it("la slitta fa quello che si chiede, attraverso leva e biella", () => {
    const d = example("voluto-camma");
    expect(analyse(d)).toMatchObject({ ok: true, dof: 1 });
    expect(d.motions[0]!.driver).toBe(d.cams[0]!.id);
    expect(gap(d)).toBeLessThan(1e-4);
    expect(checkDrives(d, computeCycle(d)!)).toEqual([]);
  });
  it("anche con il motore al contrario o a un'altra velocità", () => {
    for (const rpm of [-60, 17, -240]) { const d = example("voluto-camma"); d.motors[0]!.rpm = rpm; expect(gap(d)).toBeLessThan(1e-4); }
  });
  it("imponendo il cedente stesso ritrova la legge scritta", () => {
    const d = example("camma"), c = d.cams[0]!, on = d.guides.find((g) => g.point === c.point) ? c.point : "";
    expect(on).not.toBe("");
    const law = c.law.map((s) => ({ time: s.deg / 360, to: s.to, profile: s.profile }));
    expect(c.phase).toBe(0);
    const w = addMotion(d, { type: "slide", point: on }), m = camMotion({ ...d, motions: [] }, c)!, q = d.points.find((p) => p.id === on)!, angle = d.guides.find((g) => g.point === on)!.on, th = angle.type === "ground" ? (angle.angle * Math.PI) / 180 : 0;
    // le posizioni si misurano nel verso della guida, l'alzata allontanandosi dalla camma
    const o = d.points.find((p) => p.id === c.pivot)!, sign = Math.sign((q.x - o.x) * Math.cos(th) + (q.y - o.y) * Math.sin(th));
    w.law = law.map((s) => ({ ...s, to: s.to * sign }));
    const k = camMotion(d, c)!;
    expect(k.base).toBeCloseTo(m.base, 6);
    for (let u = 0.3; u < 360; u += 7.7) k.law.at(u).forEach((x, i) => expect(x).toBeCloseTo(lawAt(c.law, u)[i]!, 3));
  });
  it("cambiando raggio base o girando l'albero il movimento resta quello voluto", () => {
    const d = example("voluto-camma"), c = d.cams[0]!, put = (q: Float64Array | null) => { expect(q).not.toBeNull(); d.points.forEach((p, i) => { if (p.kind !== "ground") { p.x = q![2 * i]!; p.y = q![2 * i + 1]!; } }); };
    put(withBase(d, c.id, camMotion(d, c)!.base + 8));
    expect(gap(d)).toBeLessThan(1e-4);
    put(withRotation(d, c.link, c.pivot, 40));
    expect(gap(d)).toBeLessThan(1e-4);
  });
  it("il raggio base proposto non dà avvisi", () => {
    const d = example("voluto-camma"), c = d.cams[0]!, base = proposeBase(d, c.id)!;
    for (let i = 0; i < 6; i++) { const q = withBase(d, c.id, base)!; d.points.forEach((p, j) => { if (p.kind !== "ground") { p.x = q[2 * j]!; p.y = q[2 * j + 1]!; } }); }
    const m = camMotion(d, c)!, r = camReport(c, m);
    expect(m.base).toBeCloseTo(base, 5);
    expect(r.press).toBeLessThanOrEqual(pressLimit(m) + 1e-6);
    expect(r.radius).toBeGreaterThanOrEqual(0);
  });
  it("Fissa lascia una legge a tratti con lo scarto", () => {
    const d = example("voluto-camma"), f = fixDrive(d, computeCycle(d)!, d.motions[0]!.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.doc.motions).toEqual([]);
    expect(f.doc.cams[0]!.law.reduce((a, s) => a + s.deg, 0)).toBeCloseTo(360, 9);
    expect(analyse(f.doc).ok).toBe(true);
    expect(f.gap!.value).toBeGreaterThan(0);
    expect(f.gap!.value).toBeLessThan(1);
  });
  it("dice perché non si può ricavare", () => {
    const why = (fn: (d: MechDoc) => void) => { const d = example("voluto-camma"); fn(d); const a = analyse(d); expect(a.ok).toBe(false); return a.issues.map((i) => i.text).join(" "); };
    expect(why((d) => { d.motors[0]!.law = [{ time: 1, to: 90, profile: "poly5" }, { time: 1, to: 0, profile: "poly5" }]; })).toMatch(/rotazione continua/);
    expect(why((d) => { d.motions[0]!.law[2]!.to = 400; })).toMatch(/non è raggiungibile/);
  });
  it("si salva, si riapre e si duplica con il suo movimento", () => {
    const d = example("voluto-camma"), back = parseDoc(JSON.stringify(d)), copy = emptyDoc("copia");
    expect(back.motions).toEqual(d.motions);
    mergeDoc(copy, d, 0, 0);
    expect(copy.motions[0]!.driver).toBe(copy.cams[0]!.id);
    expect(gap(copy)).toBeLessThan(1e-4);
  });
});
