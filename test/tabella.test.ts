/** Tabella dei tratti: il ciclo resta chiuso e senza salti, le leggi di prima si riscrivono uguali, la camma lavora in gradi. */
import { describe, expect, it } from "vitest";
import { defaultLaw, defaultSteps, type MotionStep, parseDoc, mergeDoc } from "../src/model/doc";
import { compile, defaultMove, defaultSpeed } from "../src/model/plan";
import { addRow, copyRows, type Env, envOf, LAWS, pieces, proposeCopy, removeRow, type Row, setRowArrival, setRowEnd, setRowLaw, setRowSpeed, setRowTime, settleTable, setSpace, setTurn, splitRow, tableCam, tableLaw, type TablePlan } from "../src/model/table";
import { toTable } from "../src/sim/totable";
import { type LawMode, lawSpan, type LawStep, lawValue } from "../src/sim/law";
import { EXAMPLES } from "../src/examples";

/** quanti giri di comandi a caso: di più quando si cambia il calcolo */
const RUNS = Number(process.env.GIRI ?? 15), SEED = Number(process.env.SEME ?? 7);
const table = (rows: Row[], o: Partial<TablePlan> = {}): TablePlan => ({ type: "table", rows, total: 0, law: "cycloidal", ...o });
const steps = (d: TablePlan): LawStep[] => { const law = d.deg || d.line ? tableCam(d) : tableLaw(d); if (typeof law === "string") throw new Error(law); return d.deg || d.line ? (law as LawStep[]) : (law as ReturnType<typeof pieces>).map(({ span, to, profile, run }): MotionStep => ({ time: span, to, profile, run })); };
/** massima differenza tra due leggi, rispetto alla corsa */
function gap(a: LawStep[], b: LawStep[], mode: LawMode, n = 1500) {
  const T = lawSpan(a); let lo = Infinity, hi = -Infinity, d = 0;
  for (let k = 0; k < n; k++) { const t = (T * (k + 0.5)) / n, x = lawValue(a, t, "to", mode)[0], y = lawValue(b, t, "to", mode)[0]; lo = Math.min(lo, x); hi = Math.max(hi, x); d = Math.max(d, Math.abs(x - y)); }
  return d / (hi - lo);
}
/** salti di posizione e di velocità nei nodi della legge, come la legge il resto dell'app */
function jumps(law: LawStep[], mode: LawMode, total: number) {
  const T = lawSpan(law); let at = 0, ds = 0, dv = 0, top = 1e-9, wide = 1;
  law.forEach((s, i) => {
    const span = "deg" in s ? s.deg : s.time;
    for (let k = 0; k < 6; k++) { const [x, v] = lawValue(law, at + (span * (k + 0.5)) / 6, "to", mode); top = Math.max(top, Math.abs(v)); wide = Math.max(wide, Math.abs(x)); }
    at += span;
    const end = i === law.length - 1, e = T * 1e-9, a = lawValue(law, at - e, "to", mode), b = lawValue(law, end && mode !== "line" ? e : at + e, "to", mode);
    ds = Math.max(ds, Math.abs(a[0] - b[0] - (end && mode === "time" ? total : 0))); dv = Math.max(dv, Math.abs(a[1] - b[1]));
  });
  // una camma lineare è ferma prima del primo tratto
  if (mode === "line") dv = Math.max(dv, Math.abs(lawValue(law, T * 1e-9, "to", mode)[1]));
  return Math.max(ds / wide, dv / top);
}
const demo = () => table([{ k: "s", d: 0.3 }, { k: "r", law: "cycloidal", d: 0.2 }, { k: "c", v: 120, d: 0.4, w: ["v", "d"] }, { k: "r", law: "modsine", d: 0.25 }, { k: "c", v: 40, d: 0.5, w: ["v", "d"] }, { k: "r", law: "cycloidal", d: 0.15 }, { k: "s", d: 0.4 }, { k: "r", law: "modtrap", d: 0.9 }]);
const cam = () => table([{ k: "r", law: "cycloidal", d: 90, s: 20 }, { k: "s", d: 60 }, { k: "r", law: "modsine", d: 108 }, { k: "s", d: 102 }], { deg: true });
const plate = () => table([{ k: "r", law: "cycloidal", d: 60, s: 20 }, { k: "s", d: 20 }, { k: "r", law: "modsine", d: 30 }, { k: "c", v: -0.2, d: 20, w: ["d", "v"] }, { k: "r", law: "cycloidal", d: 10 }, { k: "s", d: 20 }], { line: true, ends: true, total: 8 });
const motor = () => table([{ k: "s", d: 0.4 }, { k: "r", law: "cycloidal", d: 0.2 }, { k: "c", v: 180, d: 1.8, w: ["v", "d"] }, { k: "r", law: "cycloidal", d: 0.2 }], { total: 360 });

describe("tabella dei tratti", () => {
  it("il raccordo unisce le velocità dei tratti accanto, e il ritorno chiude il ciclo", () => {
    const d = demo(), law = steps(d) as MotionStep[];
    expect(law[3]!.run).toEqual([120, 40, 0, 0]);
    expect(law.map((s) => Math.round(s.to * 1e6) / 1e6)).toEqual([0, 12, 60, 80, 100, 103, 103, 0]);
    expect(jumps(law, "time", 0)).toBeLessThan(1e-6);
  });
  it("la rampa dolce ha l'accelerazione costante al centro e senza salti agli estremi", () => {
    const d = demo(); d.rows[1] = { k: "r", law: "ramp", q: 0.25, d: 0.2 };
    const law = steps(d);
    expect(law.length).toBe(10);
    const a = (t: number) => lawValue(law, t, "to", "time")[2];
    expect(a(0.3 + 1e-7)).toBeLessThan(1); expect(a(0.4)).toBeCloseTo(a(0.37), 6); expect(a(0.4)).toBeCloseTo(120 / (0.2 * 0.75), 6);
  });
  it("riscrive uguali le leggi degli esempi e dei metodi", () => {
    const list: [string, LawStep[], LawMode][] = [["a posizioni", defaultSteps(60), "time"], ["profilo, motore", compile(defaultSpeed(40, 180)) as MotionStep[], "time"], ["profilo", compile(defaultSpeed(40)) as MotionStep[], "time"], ["posizionamento", compile(defaultMove(40)) as MotionStep[], "time"], ["camma", defaultLaw(10), "loop"],
      ["nodo di passaggio", [{ time: 0.5, to: 30, profile: "cycloidal", pass: "auto" }, { time: 0.8, to: 60, profile: "poly5" }, { time: 1, to: 0, profile: "modsine" }], "time"],
      ["costante con raccordi interni", [{ time: 1, to: 60, profile: "const", ease: 0.2 }, { time: 0.5, to: 60, profile: "cycloidal" }, { time: 1, to: 0, profile: "const", ease: 0.1 }], "time"]];
    for (const e of EXAMPLES) { const d = e.build(); for (const c of d.cams) list.push([`${e.id} ${c.name}`, c.law, c.linear ? "line" : "loop"]); for (const m of d.motions) if (m.on.type !== "path") list.push([`${e.id} ${m.id}`, m.law, "time"]); for (const s of d.slides) list.push([`${e.id} ${s.name}`, s.axis.law, "time"]); }
    for (const [name, law, mode] of list) {
      const d = toTable(law, mode);
      expect(typeof d, name).toBe("object");
      const now = steps(d as TablePlan);
      expect(gap(law, now, mode), name).toBeLessThan(1e-3);
      expect(jumps(now, mode, law[law.length - 1]!.to), name).toBeLessThan(1e-4);
    }
  });
  it("una legge senza tabella equivalente resta com'è", () => {
    expect(typeof toTable([{ time: 0.5, to: 20, profile: "cycloidal" }, { time: 1, to: 80, profile: "const", join: true }, { time: 0.5, to: 100, profile: "cycloidal" }, { time: 1, to: 0, profile: "cycloidal" }], "time")).toBe("string");
  });
  it("si salva e si rilegge, anche nella camma; una tabella rovinata lascia i tratti", () => {
    const d = EXAMPLES.find((e) => e.build().cams.some((c) => !c.linear))!.build(), c = d.cams.find((x) => !x.linear)!;
    c.plan = cam(); c.law = tableCam(c.plan) as typeof c.law;
    const back = parseDoc(JSON.stringify(d)), k = back.cams.find((x) => x.id === c.id)!;
    expect(k.plan).toEqual(c.plan); expect(k.law).toEqual(c.law);
    (c.plan.rows[0] as { d: number }).d = -1;
    const bad = parseDoc(JSON.stringify(d)).cams.find((x) => x.id === c.id)!;
    expect(bad.plan).toBeUndefined(); expect(bad.law.length).toBe(c.law.length);
  });
  it("la camma lineare parte da zero, resta all'ultimo valore e cresce senza rubare ai tratti dopo", () => {
    const d = plate(), e = envOf(d), law = steps(d);
    expect(lawSpan(law)).toBe(160); expect(law[law.length - 1]!.to).toBe(8);
    expect(lawValue(law, -5, "to", "line")).toEqual([0, 0, 0]); expect(lawValue(law, 500, "to", "line")[0]).toBe(8);
    // l'ultimo arrivo è libero: niente ritorno aggiunto
    setRowArrival(d, settleTable(d, e), e, 4, 3); settleTable(d, e);
    expect(d.rows.length).toBe(6); expect(steps(d).at(-1)!.to).toBe(3);
    setRowEnd(d, settleTable(d, e), e, 5, 200);
    expect(lawSpan(steps(d))).toBeCloseTo(200, 9);
    // tolta la discesa si resta in alto
    const up = table([{ k: "r", law: "cycloidal", d: 60, s: 20 }, { k: "s", d: 20 }, { k: "r", law: "cycloidal", d: 60 }], { line: true }), f = envOf(up);
    removeRow(up, settleTable(up, f), f, 2);
    expect(steps(up).map((s) => s.to)).toEqual([20, 20]);
    // e copiata al contrario torna
    const g = envOf(up); copyRows(up, settleTable(up, g), g, 0, 0, true);
    expect(steps(up).map((s) => s.to)).toEqual([20, 20, 0]);
  });
  it("una tabella di cui restano solo i tratti si ricostruisce uguale", () => {
    for (const d of [cam(), plate()]) { const law = steps(d), mode: LawMode = d.line ? "line" : "loop", back = toTable(law, mode); expect(typeof back).toBe("object"); expect(gap(law, steps(back as TablePlan), mode)).toBeLessThan(1e-6); }
  });
  it("la tabella di una camma segue il suo tipo, e resta quando si copia", () => {
    const d = EXAMPLES.find((e) => e.id === "camma-lineare")!.build(), c = d.cams[0]!;
    c.plan = plate(); c.law = tableCam(c.plan) as typeof c.law;
    const back = parseDoc(JSON.stringify(d));
    expect(back.cams[0]!.plan).toEqual(c.plan); expect(back.cams[0]!.law).toEqual(c.law);
    expect(mergeDoc(back, d, 300, 0)).toBeTruthy(); expect(back.cams[1]!.plan).toEqual(c.plan);
    c.plan = cam();
    expect(parseDoc(JSON.stringify(d)).cams[0]!.plan).toBeUndefined();
  });
  it("il ritorno copiato al contrario è uguale all'andata", () => {
    const d = demo(), e = envOf(d), m = settleTable(d, e), [a, b] = proposeCopy(d, m, e, true, false, 3);
    expect([a, b]).toEqual([1, 5]);
    copyRows(d, m, e, a, b, true);
    const q = settleTable(d, e);
    expect(q.seg.slice(7).map((g) => Math.round(g.h * 1e6))).toEqual(q.seg.slice(1, 6).map((g) => Math.round(-g.h * 1e6)).reverse());
    expect(q.end).toBeCloseTo(0, 6);
  });
  it("migliaia di comandi a caso: nessun salto, ciclo chiuso, e rifare i conti non cambia niente", () => {
    let seed = SEED, done = 0, no = 0;
    const rnd = (n = 1) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * n; }, one = <T>(l: readonly T[]) => l[Math.floor(rnd(l.length))]!;
    for (let run = 0; run < RUNS; run++) {
      const kind = run % 4;
      let d = [demo, cam, motor, plate][kind]!(), mode: LawMode = d.deg ? "loop" : d.line ? "line" : "time";
      for (let n = 0; n < 40; n++) {
        const was = structuredClone(d), e: Env = envOf(d, { turns: kind === 2, sel: 0 });
        try {
          const m = settleTable(d, e), i = Math.floor(rnd(d.rows.length)), u = e.period ? 360 / 3 : d.line ? 40 : 1;
          const act = one([
            () => setRowSpeed(d, m, e, i, (rnd(400) - 150) / (e.period || d.line ? 100 : 1)), () => setRowTime(d, m, i, (0.05 + rnd(0.6)) * u), () => setRowEnd(d, m, e, i, m.seg[i]!.t0 + (0.05 + rnd(0.6)) * u), () => setRowArrival(d, m, e, i, rnd(150) - (kind ? 0 : 20)), () => setRowArrival(d, m, e, i, rnd(80) - 30, true),
            () => setRowLaw(d, m, e, i, one([...LAWS, "stop", "const"] as const)), () => addRow(d, m, e, i), () => splitRow(d, m, e, i, rnd(m.seg[i]!.T)), () => removeRow(d, m, e, i), () => { const back = rnd() > 0.5, [a, b] = proposeCopy(d, m, e, back, rnd() > 0.5, i); copyRows(d, m, e, a, b, back); },
            () => { if (!d.deg && !d.line) setSpace(d, m, rnd() > 0.5); }, () => { if (!d.deg && !d.line) setTurn(d, m, rnd() > 0.5 ? 3 : undefined); }]);
          act();
          const law = steps(d), total = d.deg || d.rows.some((x) => x.k !== "s") ? d.total : 0;
          expect(jumps(law, mode, total), JSON.stringify([was, d])).toBeLessThan(2e-5);
          expect(law[law.length - 1]!.to).toBeCloseTo(total, 6);
          if (e.period) expect(lawSpan(law)).toBeCloseTo(e.period === 360 ? 360 : lawSpan(law), 6);
          expect(gap(law, steps(structuredClone(d)), mode, 60) || 0).toBeLessThan(1e-6);
          done++;
        } catch (x) {
          if (typeof x !== "string" && !(x instanceof Error && /^(Nel tratto|Il tratto|Con questi|I tratti|Un tratto)/.test(x.message))) throw x;
          d = was; no++;
        }
      }
    }
    expect(done).toBeGreaterThan(no);
  }, 60000);
});
