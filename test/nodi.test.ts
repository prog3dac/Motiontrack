import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { type MCamStep, type MotionStep, type Profile } from "../src/model/doc";
import { compile, defaultSpeed, scaleStep, stretchTime, toPositions } from "../src/model/plan";
import { computeCycle } from "../src/sim/cycle";
import { profile, runLaw, targetLaw } from "../src/sim/drive";
import { fixDrive } from "../src/sim/inverse";
import { canPass, type Draft, dropNode, lawRange, lawSpan, type LawStep, type LawMode, lawValue, passSpeed, setProfile, split, troubles } from "../src/sim/law";
import { readFile } from "../src/ui/storage";

const SOFT: Profile[] = ["cycloidal", "poly5", "harmonic", "trapezoid", "modtrap", "modsine"];
const steps = (p: Profile, ...l: [number, number, ("auto" | number)?][]): MotionStep[] => l.map(([time, to, pass]) => ({ time, to, profile: p, ...(pass === undefined ? {} : { pass }) }));
const draft = (law: LawStep[], mode: LawMode = "time"): Draft => ({ law, mode, keep: true, shift: () => {} });
function smooth(law: LawStep[], mode: LawMode) {
  const T = lawSpan(law), e = T * 1e-9, h = T * 1e-6;
  let u = 0;
  for (const s of law) { u += "deg" in s ? s.deg : s.time; const a = lawValue(law, u - e, "to", mode), b = lawValue(law, u + e, "to", mode); expect(b[1]).toBeCloseTo(a[1], 4); expect(a[0]).toBeCloseTo(s.to, 4); }
  for (let k = 0.5; k < 60; k++) { const x = (T * k * 1.0037) / 61, [p, q, r] = [lawValue(law, x - h, "to", mode), lawValue(law, x, "to", mode), lawValue(law, x + h, "to", mode)]; expect((r[0] - p[0]) / (2 * h)).toBeCloseTo(q[1], 4); }
}
const peak = (l: MotionStep[]) => Math.max(...Array.from({ length: 4000 }, (_, i) => Math.abs(runLaw(l, (lawSpan(l) * i) / 4000).a)));

describe("velocità nei nodi", () => {
  it("senza scelta ci si ferma, come nei file di prima", () => {
    const l = steps("cycloidal", [1, 10], [1, 20], [1, 0]);
    expect(runLaw(l, 1).v).toBe(0);
    expect(runLaw(l, 0.3).s).toBeCloseTo(10 * profile("cycloidal", 0.3)[0], 12);
  });
  it("automatica: il moto prosegue, non torna mai indietro e accelera meno", () => {
    for (const p of SOFT) for (const [t1, h1, t2, h2] of [[1, 10, 1, 10], [1, 1, 1, 30], [0.2, 10, 3, 1], [2, 5, 0.1, 5]] as const) {
      const l = steps(p, [t1, h1, "auto"], [t2, h1 + h2], [1, 0]);
      smooth(l, "time");
      expect(passSpeed(l, 0, "time")).toBeGreaterThan(0);
      for (let i = 0; i <= 500; i++) expect(runLaw(l, ((t1 + t2) * i) / 501).v).toBeGreaterThan(-1e-6 * (h1 / t1 + h2 / t2));
      expect(lawRange(l, "time")[1]).toBeCloseTo(h1 + h2, 6);
      expect(troubles(l, "time")).toEqual([]);
    }
    const two = (pass?: "auto") => steps("cycloidal", [1, 10, pass], [1, 20], [5, 0]);
    expect(peak(two())).toBeCloseTo(62.8, 1); expect(peak(two("auto"))).toBeCloseTo(43, 0);
  });
  it("soste, inversioni e tratti costanti restano come sono", () => {
    const l = steps("cycloidal", [1, 10, "auto"], [1, 10, "auto"], [1, 20, "auto"], [1, 0, "auto"]);
    expect([0, 1, 2, 3].map((i) => passSpeed(l, i, "time"))).toEqual([0, 0, 0, 0]);
    const c = steps("cycloidal", [1, 5, 3], [1, 15], [1, 20, "auto"], [2, 0]); setProfile(c[1]!, "const");
    expect(passSpeed(c, 0, "time")).toBe(0); expect(runLaw(c, 1).v).toBeCloseTo(10, 9);
  });
  it("scritta: vale in tutti e due i versi, e se è troppa avvisa", () => {
    const l = steps("modsine", [1, 0], [1, -20, 12], [1, -40], [1, 0]);
    expect(runLaw(l, 2).v).toBeCloseTo(-12, 6);
    l[1]!.pass = 90;
    expect(troubles(l, "time").map((t) => t.kind)).toContain("fast");
  });
  it("passa da un ciclo all'altro, in una camma e in un giro intero", () => {
    const m = steps("cycloidal", [1, 180, "auto"], [1, 360, "auto"]);
    expect(runLaw(m, 2).v).toBeCloseTo(180, 6); expect(runLaw(m, 2.5).s).toBeCloseTo(450, 6);
    const cam: MCamStep[] = [[90, 5, "auto"], [60, 12], [30, 12], [180, 0]].map(([deg, to, pass]) => ({ deg: deg as number, to: to as number, profile: "modtrap", ...(pass ? { pass: pass as "auto" } : {}) }));
    smooth(cam, "loop"); expect(canPass(cam, 0, "loop")).toBe(true); expect(canPass(cam, 3, "loop")).toBe(false);
  });
  it("dividere un tratto non ferma più il moto", () => {
    const l = steps("cycloidal", [2, 20], [1, 0]), d = draft(l);
    expect(split(d, 0.9, 0.01)).toBe(0);
    expect(runLaw(l, 0.9).v).toBeGreaterThan(5);
    dropNode(d, 0); expect(l).toEqual(steps("cycloidal", [2, 20], [1, 0]));
  });
  it("cambia scala e tempo insieme alla legge", () => {
    const l = steps("poly5", [1, 10, 8], [1, 20], [1, 0]), v = runLaw(l, 1.1).v;
    expect(runLaw(l.map((s) => scaleStep(s, -3)), 1.1).v).toBeCloseTo(-3 * v, 9);
    expect(runLaw(l.map((s) => stretchTime(s, 2)), 2.2).v).toBeCloseTo(v / 2, 9);
  });
  it("un profilo di velocità passato a posizioni tiene le velocità", () => {
    const law = compile(defaultSpeed(40)) as MotionStep[], l = toPositions(law);
    for (let i = 0; i < 50; i++) { const t = (lawSpan(law) * i) / 50; expect(runLaw(l, t).s).toBeCloseTo(runLaw(law, t).s, 3); }
  });
});

describe("velocità nei nodi, nel meccanismo", () => {
  it("in una traiettoria si passa solo lungo la stessa retta, e il percorso resta dritto", () => {
    const d = EXAMPLES.find((e) => e.id === "traiettoria")!.build(), w = d.motions[0]!;
    delete w.smooth;
    w.law = [[1, 30, 15, "auto"], [1, 60, 30, "auto"], [1, 60, 0], [1, 0, 0]].map(([time, to, y, pass]) => ({ time: time as number, to: to as number, y: y as number, profile: "cycloidal", ...(pass ? { pass: pass as "auto" } : {}) }));
    expect([0, 1].map((i) => passSpeed(w.law, i, "time") > 0)).toEqual([true, false]);
    const [x, y] = targetLaw(w);
    for (let i = 0; i < 40; i++) expect(y!(i / 20).s).toBeCloseTo(x!(i / 20).s / 2, 6);
    expect(readFile(JSON.stringify(d)).motions[0]!.law).toEqual(w.law);
  });
  it("«Fissa» tiene la velocità nei nodi dell'azionamento", () => {
    const d = EXAMPLES.map((e) => e.build()).find((x) => x.motions.length === 1 && x.motions[0]!.on.type !== "path" && !x.cams.length && !x.cylinders.length)!, w = d.motions[0]!;
    const h = w.law.reduce((a, s) => (Math.abs(s.to) > Math.abs(a) ? s.to : a), 0);
    const gap = (pass?: "auto") => { w.law = steps("cycloidal", [1, h / 2, pass], [1, h], [1, h / 2, pass], [1, 0]); const f = fixDrive(d, computeCycle(d)!, w.id); if (typeof f === "string") throw new Error(f); return f; };
    const f = gap("auto"), law = f.doc.motors.find((m) => m.id === w.driver)?.law ?? f.doc.slides.find((m) => m.id === w.driver)!.axis.law;
    expect(typeof law[0]!.pass).toBe("number");
    expect(f.gap!.value).toBeLessThan(Math.abs(h) * 0.05);
  });
});
