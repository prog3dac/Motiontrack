import { describe, expect, it } from "vitest";
import { type MechDoc, type MotionStep } from "../src/model/doc";
import { closed, compile, defaultSpeed, flipLaw, type MovePlan, type Plan, type PlanStep, readPlan, scalePlan, type SpeedPlan, toPositions } from "../src/model/plan";
import { integrals } from "../src/model/profiles";
import { joinMotor } from "../src/model/motors";
import { EXAMPLES } from "../src/examples";
import { PROFILE_IDS } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { computeCycle } from "../src/sim/cycle";
import { lawTime, profile, runLaw } from "../src/sim/drive";
import { lawRange, lawSpan, troubles } from "../src/sim/law";
import { readFile } from "../src/ui/storage";

const hold = (v: number, time: number): PlanStep => ({ kind: "hold", v, time }), blend = (time: number, profile: "cycloidal" | "modsine" | "trapezoid" = "cycloidal"): PlanStep => ({ kind: "blend", time, profile }), ramp = (acc: number): PlanStep => ({ kind: "ramp", acc });
const plan = (...steps: PlanStep[]): SpeedPlan => ({ type: "speed", steps, total: 0 });
const law = (p: SpeedPlan) => { const l = compile(p); if (typeof l === "string") throw new Error(l); return l; };
/** posizione e velocità continue, derivate giuste; `acc` chiede anche l'accelerazione continua */
function smooth(l: MotionStep[], acc = false) {
  const T = lawTime(l), e = T * 1e-9, h = T * 1e-6, top = Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(runLaw(l, (T * i) / 400).a)));
  let u = 0;
  for (const s of l) {
    u += s.time;
    const a = runLaw(l, u - e), b = runLaw(l, u + e);
    expect(b.s).toBeCloseTo(a.s, 4); expect(b.v).toBeCloseTo(a.v, 3);
    if (acc) expect(Math.abs(b.a - a.a)).toBeLessThan(top * 1e-4);
    expect(runLaw(l, u - e).s).toBeCloseTo(s.to, 3);
  }
  const ends = l.reduce<number[]>((a, s) => [...a, a[a.length - 1]! + s.time], [0]);
  for (let k = 0.5; k < 100; k++) {
    const t = (T * k * 1.0037) / 101;
    if (ends.some((x) => Math.abs(x - t) < 2 * h)) continue;
    const [p, q, r] = [runLaw(l, t - h), runLaw(l, t), runLaw(l, t + h)];
    expect((r.s - p.s) / (2 * h) / 1000).toBeCloseTo(q.v / 1000, 5); expect((r.v - p.v) / (2 * h) / top).toBeCloseTo(q.a / top, 3);
  }
}

describe("profilo di velocità", () => {
  it("gli integrali delle leggi sono giusti", () => {
    for (const k of PROFILE_IDS) for (const x of [0.1, 0.3, 0.5, 0.62, 0.9, 1]) {
      const n = 4000; let P = 0, Q = 0;
      for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * x, p = (profile(k, t)[0] * x) / n; P += p; Q += p * (x - t); }
      const [a, b] = integrals(k, x);
      expect(a).toBeCloseTo(P, 6); expect(b).toBeCloseTo(Q, 6);
    }
  });

  it("da fermo a 300 g/min con rampa e raccordi: 0,4 s e un giro", () => {
    const l = law(plan(hold(0, 1), blend(0.1), ramp(6000), blend(0.1), hold(1800, 1), blend(0.1), ramp(6000), blend(0.1)));
    expect(l[2]!.time).toBeCloseTo(0.2, 9);
    expect(l[3]!.to).toBeCloseTo(360, 6);
    expect(runLaw(l, 1.2).a).toBeCloseTo(6000, 6);
    smooth(l, true);
  });

  it("raccordo diretto, rampa senza raccordi e inversione restano continui in velocità", () => {
    for (const p of ["cycloidal", "modsine", "trapezoid"] as const) smooth(law(plan(hold(10, 1), blend(0.3, p), hold(-25, 0.4), ramp(50))));
    const l = law(plan(hold(10, 1), blend(0.4), hold(-10, 1), blend(0.4)));
    // il raccordo che inverte torna dov'era, ma in mezzo va oltre
    expect(l[1]!.to).toBeCloseTo(l[0]!.to, 9);
    expect(lawRange(l, "time")[1]).toBeGreaterThan(10.5);
    expect(troubles(l, "time")).toEqual([]);
  });

  it("un tratto costante chiude il ciclo sulla corsa totale", () => {
    for (const p of [defaultSpeed(0, 180), defaultSpeed(0, -18000), defaultSpeed(40), defaultSpeed(-12.5)]) { const l = law(p); expect(l[l.length - 1]!.to).toBe(p.total); smooth(l); }
    const c = closed(plan(hold(0, 1), blend(0.2), hold(200, 1), blend(0.2)), 360)!;
    expect(c.close).toBe(2);
    expect(law(c)[2]!.time).toBeCloseTo(1.6, 9);
    expect(closed(plan(hold(0, 1)), 360)).toBeNull();
  });

  it("dice perché non si può fare", () => {
    const why = (p: SpeedPlan) => compile(p, "°");
    expect(why(plan(hold(0, 1), hold(10, 1)))).toMatch(/tratti 1 e 2 la velocità salta/);
    expect(why(plan(hold(0, 1), blend(0.1), blend(0.1), hold(10, 1), blend(0.1)))).toMatch(/2 e 3 sono uno dopo l'altro/);
    expect(why(plan(hold(0, 1), blend(1), ramp(100), hold(10, 1), blend(0.1)))).toMatch(/rampa 3 non ha spazio.*meno di 0,2 s/);
    expect(why(plan(hold(10, 1), ramp(5)))).toMatch(/stessa velocità/);
    expect(why(plan(ramp(5)))).toMatch(/almeno un tratto/);
    expect(why({ ...plan(hold(0, 1), blend(1), hold(10, 1), blend(1)), close: 2, total: 5 })).toMatch(/non può chiudere/);
    expect(why({ ...plan(hold(0, 1), blend(1), hold(10, 1), blend(1)), close: 0, total: 5 })).toMatch(/è fermo/);
  });

  it("girato, moltiplicato e riletto resta la stessa legge", () => {
    const p = defaultSpeed(0, 180), x = { plan: p as SpeedPlan, law: law(p) };
    flipLaw(x);
    law(x.plan).forEach((s, i) => { expect(s.to).toBeCloseTo(x.law[i]!.to, 6); expect(s.time).toBeCloseTo(x.law[i]!.time, 9); });
    expect(law(scalePlan(p, 3) as SpeedPlan).at(-1)!.to).toBe(1080);
    expect(readPlan(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(readPlan({ type: "speed", steps: [{ kind: "ramp", acc: 3 }] })).toBeUndefined();
    expect(readPlan({ type: "speed", steps: "x" })).toBeUndefined();
    expect(toPositions(law(p)).every((s) => !s.run && s.profile !== "const")).toBe(true);
  });
});

describe("profilo di velocità nel meccanismo", () => {
  const quad = (): MechDoc => EXAMPLES.find((e) => e.build().motors.length === 1 && !e.build().cams.length && !e.build().cylinders.length && !e.build().belts.length && !e.build().motions.length)!.build();
  it("il motore si simula, si salva e si riapre", () => {
    const d = quad(), m = d.motors[0]!;
    m.plan = defaultSpeed(0, 180); m.law = law(m.plan);
    expect(analyse(d).issues.filter((i) => i.level === "error")).toEqual([]);
    const c = computeCycle(d)!;
    expect([c.stop, c.closed]).toEqual([null, true]);
    expect(c.period).toBeCloseTo(lawSpan(m.law), 9);
    const r = readFile(JSON.stringify(d)).motors[0]!;
    expect(r.plan).toEqual(m.plan); expect(r.law).toEqual(m.law);
  });
  it("un profilo che non chiude è un errore con il suo rimedio", () => {
    const d = quad(), m = d.motors[0]!;
    m.plan = plan(hold(0, 1), blend(0.2), hold(200, 1), blend(0.2)); m.law = law(m.plan);
    const i = analyse(d).issues.find((x) => /non torna alla partenza/.test(x.text))!;
    expect(i.fix!.label).toMatch(/360°.*tratto 3/);
    (i.fix as { apply: (d: MechDoc) => void }).apply(d);
    expect(analyse(d).issues.filter((x) => x.level === "error")).toEqual([]);
  });
  it("chi segue il motore ha lo stesso profilo, e un file rovinato torna ai tratti", () => {
    const a = quad(), m = a.motors[0]!;
    m.plan = defaultSpeed(0, 180); m.law = law(m.plan);
    const d = structuredClone(a);
    d.motors.push({ id: "m99", name: "M99", pivot: m.pivot, link: m.link, rpm: 10 });
    expect(joinMotor(d, "m99", m.id)).toBeNull();
    expect(d.motors[1]!.plan).toEqual(m.plan);
    const broken = JSON.parse(JSON.stringify(a)); broken.motors[0].plan.steps[0].time = "x";
    const r = readFile(JSON.stringify(broken)).motors[0]!;
    expect([r.plan, r.law!.length]).toEqual([undefined, m.law.length]);
  });
  it("vale anche per un attuatore", () => {
    const d = EXAMPLES.map((e) => e.build()).find((x) => x.slides.length)!, { axis, point } = d.slides[0]!;
    axis.plan = defaultSpeed(40); axis.law = law(axis.plan);
    const c = computeCycle(d)!, k = c.index.get(point)! * 2, o = c.samples[0]!.q;
    expect(Math.max(...c.samples.map((p) => Math.hypot(p.q[k]! - o[k]!, p.q[k + 1]! - o[k + 1]!)))).toBeCloseTo(40, 1);
  });
});

describe("posizionamento", () => {
  const move = (h: number, x: Partial<MovePlan> = {}): MovePlan => ({ type: "move", moves: [{ to: h, hold: 0.2 }, { to: 0, hold: 0 }], speed: 200, acc: 1000, blend: 0.05, profile: "cycloidal", ...x });
  const run = (p: MovePlan) => compile(p) as MotionStep[], peak = (l: MotionStep[], k: "v" | "a") => Math.max(...Array.from({ length: 20000 }, (_, i) => Math.abs(runLaw(l, (lawTime(l) * i) / 20000)[k])));
  it("lungo: raggiunge i limiti, nel tempo h/V + V/A + raccordo", () => {
    const l = run(move(100));
    expect(lawTime(l)).toBeCloseTo(2 * (100 / 200 + 200 / 1000 + 0.05) + 0.2, 9);
    expect(peak(l, "v")).toBeCloseTo(200, 6); expect(peak(l, "a")).toBeCloseTo(1000, 6);
    smooth(l, true);
  });
  it("corto o lento: resta nei limiti e arriva comunque", () => {
    for (const p of [move(20), move(2), move(-0.5), move(100, { speed: 20 }), move(3, { speed: 20 }), move(30, { blend: 0 }), move(30, { profile: "modtrap" }), move(40, { acc: 5000, blend: 0.3 })]) {
      const l = run(p), ends = l.map((s) => s.to);
      expect(ends.some((x) => Math.abs(x - p.moves[0]!.to) < 1e-6)).toBe(true); expect(ends.at(-1)).toBe(0);
      expect(peak(l, "v")).toBeLessThanOrEqual(p.speed * (1 + 1e-9)); expect(peak(l, "a")).toBeLessThanOrEqual(p.acc * (1 + 1e-9));
      smooth(l, !!p.blend);
    }
  });
  it("si rilegge, si gira, torna a posizioni e si chiude", () => {
    const p = move(100), x: { plan: Plan; law: MotionStep[] } = { plan: p, law: run(p) };
    expect(readPlan(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(readPlan({ ...p, speed: 0 })).toBeUndefined(); expect(readPlan({ ...p, moves: [{ to: 0, hold: 1 }] })).toBeUndefined();
    flipLaw(x); expect((compile(x.plan) as MotionStep[]).map((s) => s.to)).toEqual(x.law.map((s) => s.to));
    expect(toPositions(run(p), p).map((s) => s.to)).toEqual([100, 100, 0]);
    expect(closed({ ...p, moves: [{ to: 50, hold: 1 }] }, 0)!.moves).toEqual([{ to: 50, hold: 1 }, { to: 0, hold: 1 }]);
  });
});
