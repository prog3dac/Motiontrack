import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { linkOf, type MechDoc, pointOf } from "../src/model/doc";
import { computeCycle } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { evolve, goals, keeps, measure, optimize, type Request, refusal, variables, withValues } from "../src/sim/optimize";

const example = (id: string) => EXAMPLES.find((e) => e.id === id)!.build(), go = async () => true;
const len = (d: MechDoc, l: string) => { const [a, b] = linkOf(d, l)!.points.map((p) => pointOf(d, p)!); return Math.hypot(a!.x - b!.x, a!.y - b!.y); };
const ask = (d: MechDoc, goal: string, more: Partial<Request> = {}): Request => {
  const c = computeCycle(d)!;
  return { variables: variables(d).filter((v) => v.kind === "length").map((v) => v.id), goal: goals(d, c).find((g) => g.id.startsWith(goal))!.id, keeps: keeps(d, c).filter((k) => k.on).map((k) => k.id), range: 0.2, tolerance: 0.01, ...more };
};

describe("migliora le misure", () => {
  it("la ricerca trova il minimo di una valle curva", async () => {
    // Rosenbrock, con il minimo in (0,4; 0,16)
    const r = await evolve(([x, y]) => (0.4 - x!) ** 2 + 100 * (y! - x! * x!) ** 2, [-0.8, 0.8], 0.3, 1500, 3, go);
    expect(r.x[0]).toBeCloseTo(0.4, 2); expect(r.x[1]).toBeCloseTo(0.16, 2);
  });

  it("biella-manovella: a parità di corsa l'accelerazione più bassa è con la biella più lunga", async () => {
    const d = example("biella"), before = JSON.stringify(d), r = (await optimize(d, ask(d, "acc/"), go))!;
    expect(JSON.stringify(d)).toBe(before);
    expect(r.better).toBe(true);
    const a = len(r.doc, "l1"), b = len(r.doc, "l2"), w = (30 * 2 * Math.PI) / 60;
    expect(b).toBeCloseTo(144, 1); expect(Math.abs(a / 40 - 1)).toBeLessThan(0.0101);
    // formula esatta al punto morto esterno: r·ω²·(1 + r/L)
    expect(r.goal.after).toBeCloseTo((a * w * w * (1 + a / b)) / 1000, 4);
    expect(r.changes.find((x) => x.after > 143)!.edge).toBe(true);
  }, 30000);

  it("raggiunge un valore voluto, e dice il vero quando rifà il conto", async () => {
    const d = example("biella"), r = (await optimize(d, ask(d, "stroke/", { target: 90, keeps: [] }), go))!;
    expect(r.goal.after).toBeCloseTo(90, 0); expect(len(r.doc, "l1")).toBeCloseTo(45, 0);
    expect(measure(r.doc, computeCycle(r.doc)!, null, "stroke/p3")).toBeCloseTo(r.goal.after, 9);
  }, 30000);

  it("con le forze: la coppia scende e quello da mantenere resta", async () => {
    const d = example("biella");
    for (const l of d.links) l.mass = 1;
    d.loads.push({ point: "p3", fx: 0, fy: 0, resist: 50, mass: 0 } as MechDoc["loads"][number]);
    const r = (await optimize(d, ask(d, "drive/"), go))!, c = computeCycle(r.doc)!;
    expect(r.goal.after).toBeLessThanOrEqual(r.goal.before);
    expect(measure(r.doc, c, computeForces(r.doc, c), "drive/m1")).toBeCloseTo(r.goal.after, 9);
    for (const k of r.keeps) if (k.id !== "mu") expect(Math.abs(k.after / k.before - 1)).toBeLessThan(0.0101);
  }, 30000);

  it("misure quotate e supporti fissi restano fuori, e senza moto si dice perché", () => {
    const d = example("quadrilatero"), all = variables(d);
    expect(all.some((v) => v.id.startsWith("Gp4") || v.kind === "ground")).toBe(true);
    for (const p of d.points) if (p.kind === "ground") p.locked = true;
    expect(variables(d).some((v) => v.kind === "ground")).toBe(false);
    expect(refusal(d, null)).toMatch(/muoversi/);
    // misure impossibili: il meccanismo non si chiude
    expect(withValues(d, all.filter((v) => v.kind === "length").slice(0, 1), [900])).toBeNull();
  });

  it("si interrompe", async () => {
    const d = example("biella"); let n = 0;
    expect(await optimize(d, ask(d, "acc/"), async () => ++n < 20)).toBeNull();
    expect(n).toBe(20);
  });
});
