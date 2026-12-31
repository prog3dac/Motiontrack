import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { type MCamStep, type MotionStep, type Profile } from "../src/model/doc";
import { readFile } from "../src/ui/storage";
import { analyse } from "../src/sim/analysis";
import { camMotion } from "../src/sim/cam";
import { computeCycle } from "../src/sim/cycle";
import { runLaw, targetLaw } from "../src/sim/drive";
import { groupLanes, lanesOf, pieces, spots } from "../src/sim/lanes";
import { canFit, constSpeed, detach, type Draft, dropNode, endOf, fitBlends, hasKinks, isBlend, type LawMode, lawRange, lawSpan, type LawStep, lawValue, lift, liftGroup, setProfile, setSpeed, shiftEnd, shiftStep, split, topSpeed, troubles } from "../src/sim/law";

const cam = (...l: [number, number, Profile?][]): MCamStep[] => l.map(([deg, to, profile]) => ({ deg, to, profile: profile ?? "cycloidal" }));
const base = () => cam([110, 20], [70, 20], [110, 0], [70, 0]);
/** salita con tratto costante in mezzo a due raccordi */
const ramp = () => { const l = cam([40, 4], [100, 24], [40, 28], [30, 28], [110, 0], [40, 0]); setProfile(l[1]!, "const"); return l; };
const draft = (law: LawStep[], mode: LawMode = "loop", keep = true): Draft & { phase: number } => { const d = { law, mode, keep, phase: 0, shift: (x: number) => { d.phase += x; } }; return d; };
/** posizione e velocità continue ai cambi di tratto, e derivate giuste dappertutto */
function smooth(law: LawStep[], mode: LawMode = "loop") {
  const T = lawSpan(law), e = T * 1e-9;
  let u = 0;
  for (const s of law) {
    u += "deg" in s ? s.deg : s.time;
    const [a, b] = [lawValue(law, u - e, "to", mode), lawValue(law, u + e, "to", mode)];
    expect(b[0]).toBeCloseTo(a[0], 5); expect(b[1]).toBeCloseTo(a[1], 4);
  }
  const h = T * 1e-6;
  for (let k = 0.5; k < 100; k++) {
    const x = (T * k * 1.0037) / 101, [p, q, r] = [lawValue(law, x - h, "to", mode), lawValue(law, x, "to", mode), lawValue(law, x + h, "to", mode)];
    expect((r[0] - p[0]) / (2 * h)).toBeCloseTo(q[1], 4);
  }
}

describe("tratti a velocità costante", () => {
  it("senza raccordi resta com'era, con i raccordi parte e arriva ferma", () => {
    const l = base(); l[0]!.profile = "const";
    expect(lawValue(l, 55, "to", "loop")).toEqual([10, 20 / 110, 0]);
    expect(hasKinks(l, "loop")).toBe(true);
    l[0]!.ease = 0.25;
    smooth(l);
    expect(hasKinks(l, "loop")).toBe(false);
    expect(lawValue(l, 55, "to", "loop")[1]).toBeCloseTo(20 / 110 / 0.75, 9);
  });

  it("i tratti accanto fanno da raccordo e quello costante lo è per intero", () => {
    const l = ramp();
    for (const u of [40.01, 60, 139.9]) expect(lawValue(l, u, "to", "loop")[1]).toBeCloseTo(0.2, 9);
    expect([0, 1, 2, 3].map((i) => isBlend(l, i, "loop"))).toEqual([true, false, true, false]);
    expect(hasKinks(l, "loop")).toBe(false);
    expect(troubles(l, "loop")).toEqual([]);
    smooth(l);
  });

  it("una sosta resta ferma: da quel lato il raccordo è interno", () => {
    const l = base(); setProfile(l[0]!, "const");
    smooth(l);
    for (const u of [111, 150, 179]) expect(lawValue(l, u, "to", "loop")).toEqual([20, 0, 0]);
  });

  it("nei movimenti che si ripetono il raccordo passa da un ciclo all'altro", () => {
    const l: MotionStep[] = [{ time: 1, to: 90, profile: "const", join: true, ease: 0.2 }, { time: 1, to: 360, profile: "cycloidal" }];
    expect(runLaw(l, 0.5).v).toBeCloseTo(90, 9);
    expect(runLaw(l, 2 - 1e-9).v).toBeCloseTo(90, 4);
    expect(runLaw(l, 2.5).s).toBeCloseTo(405, 9);
  });

  it("una camma lineare agli estremi è ferma", () => {
    const l = cam([50, 10], [50, 20]); setProfile(l[0]!, "const");
    expect(lawValue(l, 1e-6, "to", "line")[1]).toBeCloseTo(0, 6);
    expect(lawValue(l, 100, "to", "line")).toEqual([20, 0, 0]);
    smooth(l.slice(0, 1), "line");
  });

  it("raggiunge la velocità chiesta cambiando durata, raccordi o arrivo", () => {
    const l = base(); setProfile(l[0]!, "const");
    expect(setSpeed(draft(l), 0, 0.3, "span")).toBeCloseTo(0.3, 5);
    expect(lawSpan(l)).toBeCloseTo(360, 9);
    expect(topSpeed(l, 0, "loop")).toBeCloseTo(0.3, 4);
    expect(setSpeed(draft(l), 0, 0.35, "ease")).toBeCloseTo(0.35, 5);
    expect(setSpeed(draft(l), 0, 0.2, "to")).toBeCloseTo(0.2, 5);
    expect(l[1]!.to).toBe(l[0]!.to);
    // fuori portata: si dice fin dove si arriva, senza rompere la legge
    expect(setSpeed(draft(l), 0, 0.001, "span")).toBeGreaterThan(0.001);
    expect(lawSpan(l)).toBeCloseTo(360, 9);
  });

  it("un movimento cambia la durata del ciclo se non è fissa", () => {
    const l: MotionStep[] = [{ time: 1, to: 30, profile: "cycloidal" }, { time: 1, to: 0, profile: "cycloidal" }]; setProfile(l[1]!, "const", true);
    expect(setSpeed(draft(l, "time", false), 1, 60, "span")).toBeCloseTo(60, 4);
    expect(l[0]!.time).toBe(1);
    expect(setSpeed(draft(l, "time", true), 1, 45, "span")).toBeCloseTo(45, 4);
    expect(l[0]!.time).toBeLessThan(1);
  });

  it("segnala alzate superate e salti di velocità, e adatta i raccordi", () => {
    const l = ramp();
    setSpeed(draft(l), 1, 20 / 75, "span");
    expect(troubles(l, "loop").map((x) => [x.kind, x.step])).toEqual([["over", 2]]);
    expect(lawRange(l, "loop")[1]).toBeGreaterThan(28.05);
    expect(canFit(l, 1, "loop")).toBe(true);
    const d = draft(l); fitBlends(d, 1);
    expect(troubles(l, "loop")).toEqual([]);
    expect(constSpeed(l, 1, "loop")).toBeCloseTo(20 / 75, 6);
    expect(lawSpan(l)).toBeCloseTo(360, 9);
    const two = cam([60, 5], [60, 20], [120, 20], [120, 0]); two.slice(0, 2).forEach((s) => setProfile(s, "const"));
    expect(troubles(two, "loop")[0]).toMatchObject({ kind: "jump", step: 0, next: 1 });
    expect(hasKinks(two, "loop")).toBe(true);
  });

  it("i raccordi separati danno la stessa velocità", () => {
    const l = base(); setProfile(l[0]!, "const");
    const v = constSpeed(l, 0, "loop"), i = detach(draft(l), 0);
    expect([i, l.length]).toEqual([1, 6]);
    expect(constSpeed(l, 1, "loop")).toBeCloseTo(v, 5);
    expect([0, 2].map((k) => isBlend(l, k, "loop"))).toEqual([true, true]);
    expect(l[2]!.to).toBe(20);
    smooth(l);
  });
});

describe("modifiche dei tratti", () => {
  it("la fine di un tratto si sposta senza muovere gli altri nodi", () => {
    const l = base(), d = draft(l);
    shiftEnd(d, 0, 13);
    expect(l.map((s) => s.deg)).toEqual([123, 57, 110, 70]);
    // il nodo che sta nell'origine sposta il punto di partenza, gli altri restano dove sono
    shiftEnd(d, 3, -9);
    expect([l.map((s) => s.deg), d.phase]).toEqual([[132, 57, 110, 61], 9]);
    expect([0, 1, 2].map((i) => endOf(l, i) - d.phase)).toEqual([123, 180, 290]);
    shiftEnd(d, 0, 1000);
    expect(l[1]!.deg).toBeCloseTo(2, 9);
  });

  it("un tratto si anticipa tra i vicini", () => {
    const l = base(), d = draft(l);
    shiftStep(d, 1, -10);
    expect(l.map((s) => s.deg)).toEqual([100, 70, 120, 70]);
    shiftStep(d, 0, 5);
    expect([l.map((s) => s.deg), d.phase]).toEqual([[100, 65, 120, 75], -5]);
  });

  it("le soste attaccate a un nodo lo seguono, la partenza non si sposta", () => {
    const l = base();
    expect(liftGroup(l, 0, "loop").sort()).toEqual([0, 1]);
    expect(liftGroup(l, 3, "loop").sort()).toEqual([2, 3]);
    const m: MotionStep[] = [[1, 0], [1, 30], [1, 0], [1, 0]].map(([time, to]) => ({ time: time!, to: to!, profile: "cycloidal" }));
    expect(lift(draft(m, "time"), liftGroup(m, 0, "time"), "to", 5)).toBe(false);
    expect(lift(draft(m, "time"), liftGroup(m, 2, "time"), "to", 5)).toBe(false);
    expect(lift(draft(m, "time"), liftGroup(m, 1, "time"), "to", 5)).toBe(true);
    expect(lift(draft(l), [0, 1], "to", -4)).toBe(true);
    expect(l[0]!.to).toBe(0);
  });

  it("togliere un nodo è l'inverso di dividere", () => {
    const l = base(), d = draft(l);
    expect(split(d, 145.4, 1)).toBe(1);
    expect(l.map((s) => s.deg)).toEqual([110, 35, 35, 110, 70]);
    // un nodo in mezzo a una sosta si alza da solo
    expect(liftGroup(l, 1, "loop")).toEqual([1]);
    dropNode(d, 1);
    expect(l).toEqual(base());
    dropNode(d, 3);
    expect([l.map((s) => s.deg), d.phase]).toEqual([[180, 70, 110], 70]);
  });
});

describe("raccordi nel meccanismo", () => {
  const camma = () => EXAMPLES.find((e) => e.id === "camma")!.build();
  it("la camma si simula, si salva e si riapre", () => {
    const d = camma(); d.cams[0]!.law = ramp();
    expect(analyse(d).ok).toBe(true);
    const c = computeCycle(d)!;
    expect([c.stop, c.limits]).toEqual([null, null]);
    expect(readFile(JSON.stringify(d)).cams[0]!.law).toEqual(d.cams[0]!.law);
    const old = camma(); old.cams[0]!.law[0]!.profile = "const";
    expect(readFile(JSON.stringify(old)).cams[0]!.law[0]).toEqual(old.cams[0]!.law[0]);
  });

  it("l'alzata massima conta anche quella dei raccordi, con un avviso", () => {
    const d = camma(), l = ramp(); setSpeed(draft(l), 1, 20 / 75, "span"); d.cams[0]!.law = l;
    expect(camMotion(d, d.cams[0]!)!.law.top).toBeGreaterThan(28.05);
    expect(analyse(d).issues.map((i) => i.text).join()).toMatch(/tratto 3 della camma K1 fa da raccordo/);
  });

  it("in una traiettoria il raccordo accanto piega il percorso, quello interno no", () => {
    const d = EXAMPLES.find((e) => e.id === "traiettoria")!.build(), w = d.motions[0]!, i = w.law.findIndex((s, k) => k > 0 && k < w.law.length - 1 && (s.to !== w.law[k - 1]!.to || s.y !== w.law[k - 1]!.y));
    delete w.smooth;
    setProfile(w.law[i]!, "const", true);
    expect(troubles(w.law, "time", true)).toEqual([]);
    w.law[i]!.join = true;
    const bent = troubles(w.law, "time", true);
    expect(bent.length === 0 || bent.every((x) => x.kind === "bend")).toBe(true);
    const [x, y] = targetLaw(w), t = endOf(w.law, i);
    for (const g of [x!, y!]) expect(g(t - 1e-9).v).toBeCloseTo(g(t + 1e-9).v, 4);
  });
});

describe("corsie", () => {
  const load = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
  it("mette in fase leggi con un ciclo comune e separa le altre", () => {
    const doc = load("camma"), [l] = lanesOf(doc);
    const g = groupLanes([l!, { ...l!, id: "b", period: l!.period! * 2 }, { ...l!, id: "c", period: l!.period! * Math.SQRT2 }, { ...l!, id: "d", period: null }]);
    expect(g.map((x) => x.lanes.length)).toEqual([2, 1, 1]);
    expect(g[0]!.span).toBeCloseTo(l!.period! * 2, 9);
    expect(spots(g[0]!, l!, endOf(l!.law, 0))).toHaveLength(2);
    // i pezzi di tutti i tratti coprono l'asse una volta sola
    const len = l!.law.flatMap((_, i) => pieces(g[0]!, l!, i)).reduce((a, p) => a + p.b - p.a, 0);
    expect(len).toBeCloseTo(g[0]!.span, 9);
  });
  it("tiene conto della fase della camma", () => {
    const doc = load("camma"); doc.cams[0]!.phase = 30;
    const [l] = lanesOf(doc), [g] = groupLanes([l!]);
    expect(spots(g!, l!, 120)[0]! / g!.span).toBeCloseTo(90 / 360, 9);
  });
  it("mostra soltanto le camme ricavate, dopo la traiettoria", () => {
    const l = lanesOf(load("traiettoria-camme"));
    expect(l.map((x) => [x.kind, !!x.fixed])).toEqual([["motion", false], ["cam", true], ["cam", true]]);
    expect(groupLanes(l)).toHaveLength(1);
  });
});
