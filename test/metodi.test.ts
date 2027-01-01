import { describe, expect, it } from "vitest";
import type { MotionStep } from "../src/model/doc";
import { compile, defaultMove, defaultSpeed, type MovePlan, type Plan, type SpeedPlan } from "../src/model/plan";
import { dropPart, partAt, setDuration, setSpeed, splitPart, stepOfPart } from "../src/model/planedit";
import { lawTime, runLaw } from "../src/sim/drive";

const law = (p: Plan): MotionStep[] => { const l = compile(p); if (typeof l === "string") throw new Error(l); return l; };

describe("modifiche di un metodo dalla finestra Tratti", () => {
  it("la durata cambia e il tratto resta scritto com'era", () => {
    const p = defaultSpeed(0, 360) as SpeedPlan, before = law(p);
    setDuration(p, before, 2, 0.3);
    expect(p.steps[2]).not.toHaveProperty("time"); expect(law(p)[2]!.time).toBeCloseTo(0.3, 5); expect(law(p)[7]!.to).toBe(360);
    setDuration(p, before, 1, 0.08); expect(law(p)[1]!.time).toBe(0.08);
    expect(setDuration(p, before, 4, 1)).toMatch(/chiude il ciclo/);
    const q: SpeedPlan = { type: "speed", total: 0, steps: [{ kind: "hold", v: 50, dist: 50 }, { kind: "blend", time: 0.1, profile: "cycloidal" }, { kind: "hold", v: 0, time: 1 }, { kind: "blend", time: 0.1, profile: "cycloidal" }] };
    setDuration(q, law(q), 0, 2); expect(q.steps[0]).toEqual({ kind: "hold", v: 50, dist: 100 });
    setSpeed(q, law(q), 0, -50); expect(q.steps[0]).toEqual({ kind: "hold", v: -50, dist: -100 });
    setSpeed(q, law(q), 0, 0); expect(q.steps[0]).toEqual({ kind: "hold", v: 0, time: 2 });
    expect(setSpeed(q, law(q), 1, 3)).toMatch(/tratti costanti/);
  });
  it("dividere un tratto costante non cambia il moto, e togliere il pezzo lo riporta valido", () => {
    for (const u of [0.2, 0.95, 1.1]) {
      const p = defaultSpeed(0, 360) as SpeedPlan, a = law(p), at = splitPart(p, a, u, 0), b = law(p);
      expect(at).toEqual({ n: u < 0.5 ? 2 : 6, rest: false }); expect(p.close).toBe(6);
      expect(b).toHaveLength(10); expect(lawTime(b)).toBeCloseTo(lawTime(a), 5);
      for (let t = 0; t < lawTime(a); t += 0.07) expect(runLaw(b, t).s).toBeCloseTo(runLaw(a, t).s, 2);
      if (u < 0.5) { expect(dropPart(p, 2)).toBeUndefined(); expect(p.close).toBe(4); expect(law(p)).toHaveLength(8); } else expect(dropPart(p, 6)).toMatch(/chiude il ciclo/);
    }
    const p = defaultSpeed(0, 360); expect(splitPart(p, law(p), 0.6, 0)).toMatch(/divide un tratto costante/);
  });
  it("posizionamento: parti, arrivi in più e soste", () => {
    const p = defaultMove(100) as MovePlan, l = law(p);
    expect(partAt(p, 0)).toEqual({ n: 0, rest: false }); expect(partAt(p, l.length - 1)).toEqual({ n: 1, rest: true });
    for (const n of [0, 1]) for (const rest of [true, false]) expect(partAt(p, stepOfPart(p, { n, rest }))).toEqual({ n, rest });
    expect(splitPart(p, l, 0.3, 40)).toEqual({ n: 0, rest: false }); expect(p.moves.map((m) => m.to)).toEqual([40, 100, 0]);
    setDuration(p, l, 0, 0); expect(partAt(p, stepOfPart(p, { n: 0, rest: false }))).toEqual({ n: 0, rest: false });
    expect(typeof splitPart(p, law(p), lawTime(law(p)) - 0.01, 50)).toBe("string");
    dropPart(p, 0); dropPart(p, 0); expect(dropPart(p, 0)).toMatch(/almeno uno/);
  });
});
