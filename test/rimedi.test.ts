import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addPoint, type MechDoc } from "../src/model/doc";
import { analyse, type Issue } from "../src/sim/analysis";
import { computeCycle } from "../src/sim/cycle";

const example = (id: string) => EXAMPLES.find((e) => e.id === id)!.build();
/** il rimedio c'è, dice che cosa fa, toglie il suo problema e non ne crea altri */
function cure(d: MechDoc, about: RegExp, label: RegExp): MechDoc {
  const now = analyse(d).issues, bad = now.find((i) => about.test(i.text))!;
  expect(bad, String(about)).toBeTruthy(); expect(bad.fix?.label).toMatch(label);
  if (!bad.fix || !("apply" in bad.fix)) throw new Error("rimedio da applicare");
  bad.fix.apply(d);
  const left = analyse(d).issues;
  expect(left.some((i) => i.text === bad.text)).toBe(false);
  expect(left.filter((i) => !now.some((x) => x.text === i.text)).map((i) => i.text)).toEqual([]);
  return d;
}
const steps = (...to: number[]) => to.map((t) => ({ time: 1, to: t, profile: "cycloidal" as const }));

describe("rimedi dei problemi", () => {
  it("gli esempi non hanno errori, e un rimedio c'è solo accanto a un problema", () => {
    for (const e of EXAMPLES) expect(analyse(e.build()).issues.filter((i: Issue) => i.level === "error"), e.id).toEqual([]);
  });
  it("manca il motore: va sull'asta più corta, e il meccanismo gira", () => {
    const d = example("quadrilatero"); d.motors = [];
    cure(d, /Manca il motore/, /^Metti un motore in A, asta A–/);
    const c = computeCycle(d)!; expect(c.stop).toBeNull(); expect(c.limits).toBeNull();
  });
  it("motore: velocità zero, legge che non torna, albero vuoto", () => {
    const d = example("quadrilatero"); d.motors[0]!.rpm = 0;
    expect(cure(d, /velocità zero/, /30 g\/min/).motors[0]!.rpm).toBe(30);
    d.motors[0]!.law = steps(90, 40);
    expect(cure(d, /non torna alla partenza/, /torna a 0°/).motors[0]!.law!.map((s) => s.to)).toEqual([90, 40, 0]);
    // oltre mezzo giro si finisce il giro, invece di tornare indietro
    d.motors[0]!.law = steps(120, 300);
    expect(cure(d, /non torna alla partenza/, /torna a 360°/).motors[0]!.law!.at(-1)!.to).toBe(360);
  });
  it("punto isolato: si elimina, ma non se porta un carico", () => {
    const d = example("quadrilatero"), n = d.points.length, p = addPoint(d, 300, 300);
    expect(cure(d, /non è collegato a nessuna/, /^Elimina /).points.length).toBe(n);
    const q = addPoint(d, 300, 300); d.loads.push({ point: q.id, fx: 1, fy: 0, resist: 0, mass: 0 });
    expect(analyse(d).issues.find((i) => i.ids.includes(q.id))!.fix).toBeUndefined(); expect(p.id).toBeTruthy();
  });
  it("camma: i gradi che mancano vanno alla sosta più lunga", () => {
    const d = example("camma"), c = d.cams[0]!; c.law = [{ deg: 100, to: 10, profile: "cycloidal" }, { deg: 40, to: 10, profile: "cycloidal" }, { deg: 100, to: 0, profile: "cycloidal" }, { deg: 60, to: 0, profile: "cycloidal" }];
    expect(cure(d, /invece di 360/, /tratto 4 a 120°/).cams[0]!.law.map((s) => s.deg)).toEqual([100, 40, 100, 120]);
    // troppi gradi da togliere: nessun rimedio sensato
    c.law[0]!.deg = 400; expect(analyse(d).issues.find((i) => /invece di 360/.test(i.text))!.fix).toBeUndefined();
  });
  it("cilindro con la corsa più lunga di lui", () => {
    const d = EXAMPLES.map((e) => e.build()).find((x) => x.cylinders.some((c) => !c.axis))!, c = d.cylinders.find((x) => !x.axis)!;
    c.from = "out"; c.stroke = 1e4; delete c.hold;
    const was = analyse(d).issues.find((i) => /più lunga del cilindro/.test(i.text))!; expect(was.fix!.label).toMatch(/^Riduci la corsa a \d+ mm$/);
    if (was.fix && "apply" in was.fix) was.fix.apply(d);
    expect(analyse(d).issues.some((i) => /più lunga del cilindro/.test(i.text))).toBe(false);
  });
});
