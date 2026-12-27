import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCylinder, emptyDoc, type MechDoc, mergeDoc, parseDoc, prune } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { type Cycle, computeCycle } from "../src/sim/cycle";
import { lawTime, targetLaw } from "../src/sim/drive";
import { checkDrives, driveSeries, fixDrive } from "../src/sim/inverse";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
/** scarto massimo del punto dalla sua traiettoria */
function gap(d: MechDoc, cy: Cycle = computeCycle(d)!): number {
  const w = d.motions[0]!, on = w.on, [x, y] = targetLaw(w);
  if (on.type !== "path") throw new Error("serve una traiettoria");
  const i = cy.index.get(on.point)! * 2, a = cy.samples[0]!.q, T = lawTime(w.law);
  return Math.max(...cy.samples.map((s) => { const t = (s.t / cy.period) * T; return Math.hypot(s.q[i]! - a[i]! - x!(t).s, s.q[i + 1]! - a[i + 1]! - y!(t).s); }));
}

describe("traiettoria con due azionamenti", () => {
  it("due motori portano la punta lungo tratti dritti", () => {
    const d = example("traiettoria"), cy = computeCycle(d)!;
    expect(analyse(d)).toMatchObject({ ok: true, dof: 2, issues: [] });
    expect(gap(d, cy)).toBeLessThan(1e-6);
    expect(checkDrives(d, cy)).toEqual([]);
    // i motori rifanno il moto: posizione coerente con la velocità
    for (const m of d.motors) {
      const s = driveSeries(d, cy, m.id), dt = cy.samples[1]!.t;
      for (let i = 5; i < s.pos.length - 5; i += 7) expect((s.pos[i + 1]! - s.pos[i - 1]!) / (2 * dt)).toBeCloseTo(s.vel[i]!, -0.5);
    }
  });
  it("la curva continua passa per le posizioni con velocità e accelerazione senza salti", () => {
    const d = example("traiettoria"), w = d.motions[0]!;
    w.smooth = true;
    w.law = [[0.5, 30, 20], [0.7, 50, -10], [0.5, 20, -25], [0.6, 0, 0]].map(([time, to, y]) => ({ time: time!, to: to!, y: y!, profile: "poly5" }));
    const law = targetLaw(w), T = lawTime(w.law), h = 1e-6;
    let t = 0;
    for (const s of w.law) {
      t += s.time;
      law.forEach((f, k) => {
        const p = f(t - h), q = f(t + h);
        expect(q.s).toBeCloseTo(k ? s.y! : s.to, 3); expect(q.v).toBeCloseTo(p.v, 2); expect(q.a).toBeCloseTo(p.a, 1);
      });
    }
    for (let u = 0.03; u < T; u += 0.11) for (const f of law) { const [a, b, c] = [f(u - 1e-4), f(u), f(u + 1e-4)]; expect((c.s - a.s) / 2e-4).toBeCloseTo(b.v, 3); expect((c.v - a.v) / 2e-4).toBeCloseTo(b.a, 1); }
    expect(gap(d)).toBeLessThan(1e-6);
    expect(fixDrive(d, computeCycle(d)!, w.id)).toMatch(/curva continua/);
  });
  it("Fissa dà una legge a tutti e due i motori", () => {
    const d = example("traiettoria"), f = fixDrive(d, computeCycle(d)!, d.motions[0]!.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.doc.motions).toEqual([]);
    expect(f.doc.motors.every((m) => m.law?.length === 8 && m.law.every((s) => s.y === undefined))).toBe(true);
    expect(analyse(f.doc).ok).toBe(true);
    expect(f.gap!.value).toBeGreaterThan(0.01);
    expect(f.gap!.value).toBeLessThan(15);
  });
  it("due camme sullo stesso albero fanno la stessa cosa", () => {
    const d = example("traiettoria-camme"), a = analyse(d);
    expect(a).toMatchObject({ ok: true, dof: 1 });
    expect(gap(d)).toBeLessThan(1e-4);
    expect(checkDrives(d, computeCycle(d)!)).toEqual([]);
    const f = fixDrive(d, computeCycle(d)!, d.motions[0]!.id);
    if (typeof f === "string") throw new Error(f);
    expect(f.gap!.value).toBeLessThan(1);
  });
  it("con un azionamento solo è sospesa, con una camma e un motore si spiega", () => {
    const d = example("traiettoria");
    delete d.motions[0]!.second;
    expect(analyse(d)).toMatchObject({ ok: true });
    expect(analyse(d).issues.map((i) => i.text).join()).toMatch(/due azionamenti/);
    expect(computeCycle(d)).not.toBeNull();
    const c = example("traiettoria-camme");
    c.motions[0]!.second = c.motors[0]!.id;
    expect(analyse(c).ok).toBe(false);
    expect(analyse(c).issues.map((i) => i.text).join()).toMatch(/due camme oppure due azionamenti/);
  });
  it("posizioni fuori portata o che non tornano", () => {
    const d = example("traiettoria");
    for (const s of d.motions[0]!.law) if (s.y) s.y = 200;
    expect(checkDrives(d, computeCycle(d)!).map((i) => i.text).join()).toMatch(/non è raggiungibile: .* X .*, Y /);
    const e = example("traiettoria");
    e.motions[0]!.law.at(-1)!.y = 5;
    expect(analyse(e).issues.map((i) => i.text).join()).toMatch(/non torna alla partenza/);
  });
  it("un punto su un'asta incernierata non può seguirla", () => {
    const d = example("traiettoria"), w = d.motions[0]!;
    w.on = { type: "path", point: d.links[0]!.points[1]! };
    expect(analyse(d).ok).toBe(false);
  });
  it("si salva, si duplica e perde solo quello che non c'è più", () => {
    for (const id of ["traiettoria", "traiettoria-camme"]) {
      const d = example(id), copy = emptyDoc("copia");
      d.motions[0]!.smooth = true;
      expect(parseDoc(JSON.stringify(d)).motions).toEqual(d.motions);
      mergeDoc(copy, d, 0, 0);
      expect(copy.motions[0]).toMatchObject({ smooth: true, second: (id === "traiettoria" ? copy.motors : copy.cams)[1]!.id });
      expect(gap(copy)).toBeLessThan(1e-3);
    }
    const d = example("traiettoria");
    d.motors.pop(); prune(d);
    expect(d.motions[0]!.second).toBeUndefined();
    expect(d.motions[0]!.driver).toBe(d.motors[0]!.id);
    addCylinder(d, d.points[0]!.id, d.points[2]!.id);
    d.points.find((p) => p.id === (d.motions[0]!.on as { point: string }).point)!.kind = "ground"; prune(d);
    expect(d.motions).toEqual([]);
  });
});
