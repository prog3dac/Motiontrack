import { describe, expect, it } from "vitest";
import { EXAMPLES, fourBar, sliderCrank } from "../src/examples";
import { addGroundGuide, addLink, addPoint, emptyDoc, freePoints, heldPoints, linkOf, mergeDoc, parseDoc, pointOf, removeItems, type MechDoc } from "../src/model/doc";
import { alignShafts } from "../src/model/shafts";
import { analyse, describe as family } from "../src/sim/analysis";
import { computeCycle, linkValue, pointValue, sampleAt, withMeasure, withRotation } from "../src/sim/cycle";

const rad = (d: number) => (d * Math.PI) / 180;

/** lunghezze di tutte le coppie di punti di ogni corpo restano quelle disegnate */
function checkRigid(d: MechDoc) {
  const c = computeCycle(d)!;
  for (const s of c.samples) for (const l of d.links) for (const a of l.points) for (const b of l.points) {
    const i = c.index.get(a)! * 2, j = c.index.get(b)! * 2, p = pointOf(d, a)!, q = pointOf(d, b)!;
    const now = Math.hypot(s.q[i]! - s.q[j]!, s.q[i + 1]! - s.q[j + 1]!);
    if (Math.abs(now - Math.hypot(p.x - q.x, p.y - q.y)) > 1e-6) throw new Error(`asta ${l.name} deformata a ${s.angle}°`);
  }
  return c;
}

describe("biella-manovella: confronto con la soluzione esatta", () => {
  for (const e of [0, 10, -30]) it(`disassamento ${e} mm`, () => {
    const r = 40, L = 120, w = Math.PI; // 30 giri/min
    const c = computeCycle(sliderCrank(r, L, e, 60))!;
    expect(c.limits).toBeNull();
    expect(c.closed).toBe(true);
    for (const s of c.samples) {
      const th = rad(60 + s.angle), k = r * Math.sin(th) - e, R = Math.sqrt(L * L - k * k), kd = r * w * Math.cos(th), kdd = -r * w * w * Math.sin(th);
      const x = r * Math.cos(th) + R;
      const Rd = (-k * kd) / R, Rdd = -(kd * kd + k * kdd) / R - (k * kd) ** 2 / R ** 3;
      expect(Math.abs(pointValue(s, 2, "x") - x)).toBeLessThan(1e-7);
      expect(Math.abs(pointValue(s, 2, "vx") * 1000 - (-r * w * Math.sin(th) + Rd))).toBeLessThan(1e-6);
      expect(Math.abs(s.a[4]! - (-r * w * w * Math.cos(th) + Rdd))).toBeLessThan(1e-5);
    }
  });
});

describe("quadrilatero 40-120-80-100", () => {
  const d = fourBar(40, 120, 80, 100);
  it("coincide con l'intersezione di circonferenze", () => {
    const c = computeCycle(d)!;
    for (const s of c.samples) {
      const th = rad(60 + s.angle), bx = 40 * Math.cos(th), by = 40 * Math.sin(th);
      const dx = 100 - bx, dy = -by, D = Math.hypot(dx, dy), u = (D * D + 120 ** 2 - 80 ** 2) / (2 * D), h = Math.sqrt(120 ** 2 - u * u);
      expect(Math.abs(s.q[4]! - (bx + (u * dx - h * dy) / D))).toBeLessThan(1e-7);
      expect(Math.abs(s.q[5]! - (by + (u * dy + h * dx) / D))).toBeLessThan(1e-7);
    }
  });
  it("velocità e accelerazioni angolari sono le derivate degli angoli", () => {
    const c = computeCycle(d)!, dt = c.period / (c.samples.length - 1);
    for (let i = 1; i < c.samples.length - 1; i++) {
      const [a, b, e] = [c.samples[i - 1]!, c.samples[i]!, c.samples[i + 1]!];
      const g = (k: "omega" | "alpha", s = b) => linkValue(d, c, s, "l3", k);
      let da = linkValue(d, c, e, "l3", "angle") - linkValue(d, c, a, "l3", "angle");
      if (Math.abs(da) > 180) da -= 360 * Math.sign(da);
      expect(rad(da) / (2 * dt)).toBeCloseTo(g("omega"), 2);
      expect((g("omega", e) - g("omega", a)) / (2 * dt)).toBeCloseTo(g("alpha"), 1);
    }
  });
});

describe("esempi", () => {
  for (const e of EXAMPLES) it(e.name, () => {
    const d = e.build(), a = analyse(d);
    expect(a.issues).toEqual([]);
    expect(a.dof).toBe(["sequenza", "traiettoria"].includes(e.id) ? 2 : 1);
    const c = checkRigid(d);
    expect(c.closed).toBe(true);
    expect(!!c.limits).toBe(e.id === "bilanciere");
    expect(c.stop).toBeNull();
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("il quadro scozzese dà un moto sinusoidale", () => {
    const d = EXAMPLES.find((e) => e.id === "scozzese")!.build(), c = computeCycle(d)!, i = c.index.get("p6")!;
    for (const s of c.samples) expect(pointValue(s, i, "x")).toBeCloseTo(40 * Math.cos(rad(50 + s.angle)) + 150, 6);
  });
  it("Hoecken ha un tratto quasi rettilineo", () => {
    const d = EXAMPLES.find((e) => e.id === "hoecken")!.build(), c = computeCycle(d)!, i = c.index.get("p5")!;
    const top = Math.max(...c.samples.map((s) => s.q[2 * i + 1]!)), lo = Math.min(...c.samples.map((s) => s.q[2 * i + 1]!));
    const flat = (y: number) => { const xs = c.samples.filter((s) => Math.abs(s.q[2 * i + 1]! - y) < 1).map((s) => s.q[2 * i]!); return Math.max(...xs) - Math.min(...xs); };
    expect(Math.max(flat(top), flat(lo))).toBeGreaterThan(100);
  });
});

describe("casi difficili", () => {
  it("il parallelogramma attraversa i punti di cambio senza ribaltarsi", () => {
    // parte da 0°: i punti di cambio cadono esattamente sui campioni
    const d = fourBar(50, 120, 50, 120, 60), c = computeCycle(d)!;
    for (const s of c.samples) {
      expect(s.q[4]! - s.q[2]!).toBeCloseTo(120, 5);
      expect(Math.hypot(s.v[4]!, s.v[5]!)).toBeCloseTo(50 * Math.PI, 2);
    }
  });
  it("tre manovelle parallele: vincoli ridondanti, un grado di libertà", () => {
    const d = fourBar(50, 120, 50, 120, 60), b = pointOf(d, "p2")!;
    const g = addPoint(d, 60, 0, "ground"), m = addPoint(d, b.x + 60, b.y);
    linkOf(d, "l2")!.points.push(m.id);
    addLink(d, [g.id, m.id]);
    const a = analyse(d);
    expect(a.dof).toBe(1);
    expect(a.ok).toBe(true);
    expect(checkRigid(d).limits).toBeNull();
  });
  it("doppio bilanciere: i fine corsa sono quelli geometrici", () => {
    // fine corsa quando biella e bilanciere sono allineati: |BD| = 60 + 80
    const c = computeCycle(fourBar(80, 60, 80, 120, 60))!;
    const lim = (Math.acos((80 ** 2 + 120 ** 2 - 140 ** 2) / (2 * 80 * 120)) * 180) / Math.PI;
    expect(60 + c.limits!.max).toBeLessThanOrEqual(lim + 1e-9);
    expect(60 + c.limits!.max).toBeGreaterThan(lim - 0.01);
  });
  it("due motori con velocità diverse: il ciclo dura il minimo comune", () => {
    const d = emptyDoc();
    const a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 30, 0), e = addPoint(d, 200, 0, "ground"), f = addPoint(d, 200, 40), g = addPoint(d, 110, 150);
    const l1 = addLink(d, [a.id, b.id]), l2 = addLink(d, [e.id, f.id]);
    addLink(d, [b.id, g.id]); addLink(d, [f.id, g.id]);
    d.motors.push({ id: "m1", pivot: a.id, link: l1.id, rpm: 20 }, { id: "m2", pivot: e.id, link: l2.id, rpm: -30 });
    expect(analyse(d)).toMatchObject({ dof: 2, ok: true });
    const c = computeCycle(d)!;
    expect(c.period).toBeCloseTo(6);
    expect(c.closed).toBe(true);
  });
  it("l'interpolazione passa per i campioni e si ripete", () => {
    const c = computeCycle(sliderCrank())!;
    expect(sampleAt(c, c.samples[7]!.t + c.period).q[4]).toBeCloseTo(c.samples[7]!.q[4]!, 6);
  });
});

describe("controllo del meccanismo", () => {
  it("segnala blocco, motore mancante e gradi di libertà in più", () => {
    const d = fourBar(40, 120, 80, 100);
    expect(analyse({ ...d, motors: [] }).issues[0]!.text).toMatch(/Manca il motore/);
    const locked = structuredClone(d);
    addGroundGuide(locked, "p3", 0);
    expect(analyse(locked)).toMatchObject({ dof: 0, ok: false });
    const loose = structuredClone(d);
    pointOf(loose, "p4")!.kind = "free";
    expect(analyse(loose)).toMatchObject({ dof: 3, ok: false });
    expect(analyse(emptyDoc()).ok).toBe(false);
  });
  it("riconosce le famiglie", () => {
    expect(family(sliderCrank())).toBe("Manovellismo di spinta centrato");
    expect(family(sliderCrank(40, 120, 10))).toMatch(/eccentrico/);
    expect(family(fourBar(40, 120, 80, 100))).toBe("Quadrilatero manovella-bilanciere");
    expect(family(fourBar(50, 120, 50, 120))).toBe("Parallelogramma articolato");
    expect(family(fourBar(80, 60, 80, 120, 60))).toMatch(/non di Grashof/);
  });
});

describe("modifiche", () => {
  it("cambiare la lunghezza della biella sposta il cursore e lascia ferma la manovella", () => {
    const q = withMeasure(sliderCrank(), { link: "l2", length: 150 })!, d = sliderCrank(40, 150);
    d.points.forEach((p, i) => { expect(q[2 * i]).toBeCloseTo(p.x, 6); expect(q[2 * i + 1]).toBeCloseTo(p.y, 6); });
    expect(withMeasure(sliderCrank(), { link: "l2", length: 20 })).toBeNull();
  });
  it("la biella con punto di traccia cambia misura senza muovere il resto", () => {
    const at = (rod: number, u: number) => fourBar(40, rod, 80, 100, 60, [u, 45]);
    const same = (q: Float64Array, d: MechDoc) => d.points.forEach((p, i) => { expect(q[2 * i]).toBeCloseTo(p.x, 6); expect(q[2 * i + 1]).toBeCloseTo(p.y, 6); });
    same(withMeasure(at(120, 60), { link: "l2", length: 110 })!, at(110, 60));
    same(withMeasure(at(120, 60), { link: "l2", local: { point: "p5", u: 30, v: 45 } })!, at(120, 30));
  });
  it("cambiare l'angolo della manovella trascina il resto", () => {
    const q = withRotation(sliderCrank(), "l1", "p1", 70)!, d = sliderCrank(40, 120, 0, 130);
    d.points.forEach((p, i) => { expect(q[2 * i]).toBeCloseTo(p.x, 6); expect(q[2 * i + 1]).toBeCloseTo(p.y, 6); });
  });
  it("eliminare un'asta toglie i punti rimasti soli; supporti, guide e motore restano", () => {
    const d = sliderCrank(); alignShafts(d);
    removeItems(d, new Set(["l1"]));
    expect(d.motors).toMatchObject([{ id: "m1", link: "" }]);
    expect(d.points.map((p) => p.name)).toEqual(["A", "B", "C"]);
    removeItems(d, new Set(["l2"]));
    expect(d.points.map((p) => p.name)).toEqual(["A", "C"]);
    expect(d.guides).toMatchObject([{ point: d.points[1]!.id }]);
    // un corsoio vuoto non toglie gradi di libertà e si elimina con il suo punto
    expect(analyse(d).dof).toBe(0);
    removeItems(d, new Set(d.points.map((p) => p.id)));
    expect([d.points, d.guides, d.shafts, d.motors]).toEqual([[], [], [], []]);
  });
  it("liberare un punto toglie cerniera, motore o guida e lascia le aste", () => {
    const d = sliderCrank(), [A, B, C] = d.points.map((p) => p.id) as [string, string, string], links = structuredClone(d.links);
    expect(heldPoints(d, new Set([A, B, C])).map((p) => p.id)).toEqual([A, C]);
    expect(heldPoints(d, new Set([B]))).toEqual([]);
    expect(heldPoints(d, new Set([A, "l1"]))).toEqual([]); // con un'asta scelta si elimina tutto
    expect(heldPoints(d, new Set([addPoint(d, 9, 9, "ground").id]))).toEqual([]); // cerniera senza aste
    freePoints(d, new Set([A]));
    expect(pointOf(d, A)!.kind).toBe("free");
    expect(d.motors).toEqual([]); expect(d.guides).toHaveLength(1);
    freePoints(d, new Set([C]));
    expect(d.guides).toEqual([]); expect(d.links).toEqual(links);
    expect(heldPoints(d, new Set([A, B, C]))).toEqual([]);
  });
  it("due meccanismi nello stesso foglio non si mescolano", () => {
    const d = sliderCrank();
    mergeDoc(d, EXAMPLES.find((e) => e.id === "glifo")!.build(), 300, 0);
    expect(new Set(d.points.map((p) => p.name)).size).toBe(d.points.length);
    expect(analyse(d)).toMatchObject({ dof: 2, ok: true });
  });
  it("rifiuta i file estranei e scarta i riferimenti rotti", () => {
    expect(() => parseDoc("{}")).toThrow(/Motiontrack/);
    expect(() => parseDoc("x")).toThrow(/JSON/);
    const d = sliderCrank();
    (d.guides as unknown[]).push({ id: "g9", point: "p99", on: { type: "ground", angle: 0 } });
    d.points[0]!.id = "\"><img>";
    const r = parseDoc(JSON.stringify(d));
    expect(r.points.length).toBe(2);
    expect(r.guides.length).toBe(1);
    expect(r.motors).toEqual([]);
  });
});
