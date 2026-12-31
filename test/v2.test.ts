import { describe, expect, it } from "vitest";
import { EXAMPLES, fourBar, sliderCrank } from "../src/examples";
import { addCylinder, addLink, addPoint, defaultProgram, emptyDoc, linkOf, type MechDoc, mergeDoc, parseDoc, pointOf, type Profile, removeItems, setLoad } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { alignShafts } from "../src/model/shafts";
import { analyse, family, transmission } from "../src/sim/analysis";
import { computeCycle, pointValue, withMeasure } from "../src/sim/cycle";
import { profile, programTime, runProgram } from "../src/sim/drive";
import { computeForces, G } from "../src/sim/forces";
import { csv, cylinderLength } from "../src/sim/results";
import { deviation, solutionCurve, synthesize, type XY } from "../src/sim/synthesis";

/** leva A–B di 100 mm in A, cilindro da D (60, −80) a B */
function lever(profileName: Profile = "cycloidal"): MechDoc {
  const d = emptyDoc();
  const a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 100, 0, "free", true), g = addPoint(d, 60, -80, "ground");
  addLink(d, [a.id, b.id]);
  const c = addCylinder(d, g.id, b.id);
  c.stroke = 50; c.program = { ...defaultProgram(), profile: profileName };
  alignShafts(d);
  return d;
}

describe("leggi di moto", () => {
  for (const k of ["const", "harmonic", "cycloidal", "trapezoid", "poly5", "modtrap", "modsine"] as const) it(k, () => {
    expect(profile(k, 0)[0]).toBeCloseTo(0); expect(profile(k, 1)[0]).toBeCloseTo(1); expect(profile(k, 0.5)[0]).toBeCloseTo(0.5);
    for (const x of [0.1, 0.25, 0.45, 0.6, 0.9]) {
      const h = 1e-5;
      expect((profile(k, x + h)[0] - profile(k, x - h)[0]) / (2 * h)).toBeCloseTo(profile(k, x)[1], 5);
      expect((profile(k, x + h)[1] - profile(k, x - h)[1]) / (2 * h)).toBeCloseTo(profile(k, x)[2], 5);
    }
  });
  // velocità e accelerazione massime, e picco di v·a, che dà la coppia d'inerzia: valori dei manuali di camme
  for (const [k, v, a, va] of [["modtrap", 2, 4.888, 8.09], ["modsine", 1.76, 5.528, 5.46], ["cycloidal", 2, 6.283, 8.16]] as const) it(`${k}: massimi come nei manuali, e accelerazione continua`, () => {
    const all = Array.from({ length: 8001 }, (_, i) => profile(k, i / 8000));
    expect(Math.max(...all.map((p) => p[1]))).toBeCloseTo(v, 2);
    expect(Math.max(...all.map((p) => Math.abs(p[2])))).toBeCloseTo(a, 3);
    expect(Math.max(...all.map((p) => p[1] * p[2]))).toBeCloseTo(va, 1);
    expect([all[0]![1], all[0]![2], all[8000]![1], all[8000]![2]].map((x) => Math.abs(x) < 1e-9)).toEqual([true, true, true, true]);
    expect(Math.max(...all.slice(1).map((p, i) => Math.abs(p[2] - all[i]![2])))).toBeLessThan(0.02);
  });
  it("programma: attesa, andata, sosta, ritorno, sosta", () => {
    const p = { delay: 1, out: 2, hold: 1, back: 0.5, rest: 0.5, profile: "const" as const };
    expect(programTime(p)).toBe(5);
    expect([0.5, 2, 3.5, 4.25, 4.8, 7].map((t) => runProgram(p, t).s)).toEqual([0, 0.5, 1, 0.5, 0, 0.5]);
  });
});

describe("cilindro", () => {
  for (const k of ["const", "cycloidal", "harmonic", "trapezoid", "modtrap", "modsine"] as const) it(`muove la leva come da geometria (${k})`, () => {
    const d = lever(k), a = analyse(d);
    expect(a).toMatchObject({ dof: 1, drivers: 1, ok: true, issues: [] });
    const c = computeCycle(d)!, y = d.cylinders[0]!, L0 = Math.hypot(40, 80), D = 100;
    expect(c).toMatchObject({ closed: true, stop: null, byAngle: false });
    expect(c.period).toBeCloseTo(3);
    for (const s of c.samples) {
      const L = L0 + 50 * runProgram(y.program, s.t).s;
      expect(cylinderLength(c, s, y)).toBeCloseTo(L, 6);
      // teorema del coseno sull'angolo tra telaio e leva
      const ang = Math.acos((D * D + 100 * 100 - L * L) / (2 * D * 100)) - Math.atan2(80, 60);
      expect(s.q[2]).toBeCloseTo(100 * Math.cos(ang), 5);
    }
    // armonica e trapezia partono con un gradino di accelerazione: lì la differenza centrata sbaglia di più
    const dt = c.period / (c.samples.length - 1), tol = k === "cycloidal" ? 0.6 : 1.5;
    if (k !== "const") for (let i = 2; i < c.samples.length - 2; i++) {
      const [p, q, r] = [c.samples[i - 1]!, c.samples[i]!, c.samples[i + 1]!];
      expect(Math.abs((r.q[3]! - p.q[3]!) / (2 * dt) - q.v[3]!)).toBeLessThan(tol);
    }
  });
  it("si ferma dove il meccanismo non può proseguire", () => {
    const d = lever();
    d.cylinders[0]!.stroke = 150; // la leva si allinea al telaio quando il cilindro è lungo 200
    const c = computeCycle(d)!;
    expect(c.stop).not.toBeNull();
    expect(Math.max(...c.samples.map((s) => cylinderLength(c, s, d.cylinders[0]!)))).toBeGreaterThan(190);
    expect(c.closed).toBe(true);
  });
  it("stelo disegnato fuori: parte rientrando", () => {
    const d = lever();
    d.cylinders[0]!.from = "out"; d.cylinders[0]!.stroke = 30;
    const c = computeCycle(d)!, L = c.samples.map((s) => cylinderLength(c, s, d.cylinders[0]!));
    expect(Math.min(...L)).toBeCloseTo(Math.hypot(40, 80) - 30, 5);
    expect(Math.max(...L)).toBeCloseTo(Math.hypot(40, 80), 5);
  });
  it("due cilindri in sequenza: A+ B+ A− B−", () => {
    const d = lever();
    const r = mergeDoc(d, lever(), 300, 0);
    expect(r.length).toBe(3);
    const [a, b] = d.cylinders as [MechDoc["cylinders"][0], MechDoc["cylinders"][0]];
    a.program = { delay: 0, out: 1, hold: 1, back: 1, rest: 1, profile: "cycloidal" };
    b.program = { delay: 1, out: 1, hold: 1, back: 1, rest: 0, profile: "cycloidal" };
    const c = computeCycle(d)!;
    expect(c.period).toBeCloseTo(4);
    const at = (t: number) => { const s = c.samples[Math.round((t / 4) * (c.samples.length - 1))]!; return [a, b].map((y) => Math.round(cylinderLength(c, s, y) - Math.hypot(40, 80))); };
    expect([0, 1, 2, 3, 4].map(at)).toEqual([[0, 0], [50, 0], [50, 50], [0, 50], [0, 0]]);
  });
  it("motore alternato", () => {
    const d = fourBar(40, 120, 80, 100);
    d.motors[0]!.swing = { angle: 90, program: defaultProgram() };
    const c = computeCycle(d)!;
    const ang = c.samples.map((s) => (Math.atan2(s.q[3]!, s.q[2]!) * 180) / Math.PI);
    expect(Math.min(...ang)).toBeCloseTo(60, 4); expect(Math.max(...ang)).toBeCloseTo(150, 4);
    expect(c.byAngle).toBe(false);
  });
  it("lunghezza, copia, eliminazione e file", () => {
    const d = lever(), q = withMeasure(d, { link: "c1", length: 100 })!;
    expect(Math.hypot(q[2]! - 60, q[3]! + 80)).toBeCloseTo(100, 6);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    removeItems(d, new Set(["c1"]));
    expect(d.cylinders).toEqual([]);
    expect(d.points.map((p) => p.name)).toEqual(["A", "B", "C"]);
    const e = lever();
    removeItems(e, new Set(["p3"]));
    expect(e.cylinders).toEqual([]);
  });
});

describe("forze", () => {
  it("coppia del biella-manovella: lavoro virtuale", () => {
    const d = sliderCrank();
    setLoad(d, "p3", { fx: -100 });
    const c = computeCycle(d)!, f = computeForces(d, c)!, w = Math.PI;
    c.samples.forEach((s, i) => {
      // C = −F·dx/dθ, con dx/dθ = vx / ω
      expect(f.drivers[0]!.effort[i]).toBeCloseTo((100 * s.v[4]!) / w / 1000, 8);
      expect(f.drivers[0]!.power[i]).toBeCloseTo((100 * s.v[4]!) / 1000, 8);
      // senza masse la forza in A, B e C è quella della biella: F / cos β
      const cos = (s.q[4]! - s.q[2]!) / 120;
      for (const j of f.joints) expect(j.force[i]).toBeCloseTo(100 / cos, 6);
      expect(f.guides[0]!.force[i]).toBeCloseTo((100 * Math.abs(s.q[3]!)) / 120 / cos, 6);
    });
  });
  it("manovella pesante: peso e forza centrifuga", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 200, 0);
    addLink(d, [a.id, b.id]).mass = 3;
    d.motors.push({ id: "m1", pivot: a.id, link: "l1", rpm: 120 });
    const c = computeCycle(d)!, f = computeForces(d, c)!, w = 4 * Math.PI;
    c.samples.forEach((s, i) => {
      const th = w * s.t;
      expect(f.drivers[0]!.effort[i]).toBeCloseTo(3 * G * 0.1 * Math.cos(th), 7);
      // sul telaio: peso in giù e centrifuga m·ω²·r verso l'esterno
      const X = 3 * w * w * 0.1 * Math.cos(th), Y = 3 * w * w * 0.1 * Math.sin(th) - 3 * G;
      expect(f.joints[0]!.force[i]).toBeCloseTo(Math.hypot(X, Y), 6);
    });
  });
  it("asta uniforme accelerata: coppia J·α", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 200, 0);
    addLink(d, [a.id, b.id]).mass = 3;
    d.gravity = false;
    d.motors.push({ id: "m1", pivot: a.id, link: "l1", rpm: 0, swing: { angle: 90, program: defaultProgram() } });
    const c = computeCycle(d)!, f = computeForces(d, c)!, J = (3 * 0.2 ** 2) / 3;
    c.samples.forEach((s, i) => expect(f.drivers[0]!.effort[i]).toBeCloseTo(J * runProgram(defaultProgram(), s.t).a * (Math.PI / 2), 6));
  });
  it("su un ciclo chiuso il lavoro del motore è quello perso nelle resistenze", () => {
    const d = EXAMPLES.find((e) => e.id === "jansen")!.build();
    for (const l of d.links) l.mass = 0.4;
    setLoad(d, "p8", { mass: 1 });
    const c = computeCycle(d)!, power = (doc: MechDoc) => { const p = computeForces(doc, c)!.drivers[0]!.power; return p.slice(1).reduce((s, x) => s + x, 0) / (p.length - 1); };
    expect(power(d)).toBeCloseTo(0, 5);
    setLoad(d, "p8", { resist: 10 });
    const v = c.samples.slice(1).reduce((s, k) => s + pointValue(k, 7, "v"), 0) / (c.samples.length - 1);
    expect(power(d) / (10 * v)).toBeCloseTo(1, 1);
  });
  it("spinta del cilindro sulla leva", () => {
    const d = lever();
    setLoad(d, "p2", { fy: -100 });
    const c = computeCycle(d)!, f = computeForces(d, c)!, s = c.samples[0]!;
    // equilibrio dei momenti attorno ad A: F·braccio = 100 N · 100 mm
    const L = Math.hypot(40, 80), arm = Math.abs(s.q[2]! * (80 / L) - s.q[3]! * (40 / L));
    expect(f.drivers[0]!.effort[0]).toBeCloseTo((100 * 100) / arm, 5);
    expect(csv(d, c, f).split("\r\n")[0]).toMatch(/cilindro C1 lunghezza \[mm\];Cilindro C1 forza \[N\];A reazione \[N\]/);
  });
  it("senza carichi non calcola nulla", () => { const d = sliderCrank(); expect(computeForces(d, computeCycle(d)!)).toBeNull(); });
});

describe("angolo di trasmissione", () => {
  it("quadrilatero 40-120-80-100: estremi con manovella allineata al telaio", () => {
    const d = fourBar(40, 120, 80, 100), c = computeCycle(d)!, f = family(d)!, mu = c.samples.map((s) => transmission(d, c, s, f));
    const at = (bd: number) => { const g = (Math.acos((120 ** 2 + 80 ** 2 - bd * bd) / (2 * 120 * 80)) * 180) / Math.PI; return Math.min(g, 180 - g); };
    expect(Math.min(...mu)).toBeCloseTo(Math.min(at(60), at(140)), 1);
  });
  it("biella-manovella: arccos(r / L) a 90°", () => {
    const d = sliderCrank(), c = computeCycle(d)!;
    expect(Math.min(...c.samples.map((s) => transmission(d, c, s, family(d)!)))).toBeCloseTo((Math.acos(1 / 3) * 180) / Math.PI, 3);
  });
});

describe("ricerca da traiettoria", () => {
  const go = (pts: XY[], closed: boolean) => synthesize(pts, closed, async () => true);
  const check = (sols: Awaited<ReturnType<typeof go>>) => { for (const s of sols) {
    expect(analyse(s.doc)).toMatchObject({ ok: true, dof: 1 });
    const c = computeCycle(s.doc)!, i = c.index.get(s.doc.points.find((p) => p.trace)!.id)! * 2;
    expect(c.limits).toBeNull();
    // l'anteprima è la stessa curva della simulazione
    expect(deviation(c.samples.map((k) => ({ x: k.q[i]!, y: k.q[i + 1]! })), solutionCurve(s.doc, 720)).max).toBeLessThan(0.05);
  } };
  it("ritrova la curva di un quadrilatero noto, spostata e ruotata", async () => {
    const d = fourBar(40, 120, 80, 100, 60, [60, 45]), c = computeCycle(d)!, i = c.index.get("p5")! * 2;
    const pts = c.samples.slice(0, 360).filter((_, k) => k % 6 === 0).map((s) => ({ x: 500 + 0.8 * s.q[i]! - 0.6 * s.q[i + 1]!, y: 200 + 0.6 * s.q[i]! + 0.8 * s.q[i + 1]! }));
    const r = await go(pts, true);
    check(r);
    const size = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    console.log("chiusa", r.map((s) => [s.kind, s.mean.toFixed(3), s.max.toFixed(3)]), size);
    expect(r[0]!.max).toBeLessThan(0.02 * size);
  }, 30000);
  it("tratto rettilineo e arco aperto", async () => {
    const line = Array.from({ length: 30 }, (_, i) => ({ x: i * 5, y: i * 2 })), arc = Array.from({ length: 30 }, (_, i) => ({ x: 80 * Math.cos(i / 15), y: 60 * Math.sin(i / 15) }));
    for (const p of [line, arc]) {
      const r = await go(p, false);
      check(r);
      console.log("aperta", r.map((s) => [s.kind, s.mean.toFixed(3), s.max.toFixed(3)]));
      expect(r[0]!.max).toBeLessThan(1);
    }
  }, 30000);
  it("ellisse", async () => {
    const r = await go(Array.from({ length: 60 }, (_, i) => ({ x: 80 * Math.cos((i * Math.PI) / 30), y: 40 * Math.sin((i * Math.PI) / 30) })), true);
    check(r);
    console.log("ellisse", r.map((s) => [s.kind, s.mean.toFixed(3), s.max.toFixed(3)]));
    expect(r[0]!.max).toBeLessThan(2);
  }, 30000);
});

describe("file e DXF", () => {
  it("carichi, masse, varianti e sfondo restano nel file; i dati estranei no", () => {
    const d = lever();
    linkOf(d, "l1")!.mass = 2; setLoad(d, "p2", { fx: 5, resist: 3 }); d.gravity = false;
    d.variants.push({ id: "v1", name: "Corta", doc: lever() });
    d.background = { image: "data:image/png;base64,AAAA", x: 0, y: 10, width: 200, ratio: 0.5, opacity: 0.4 };
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    d.background.image = 'data:image/svg+xml,<svg onload="x">';
    expect(parseDoc(JSON.stringify(d)).background).toBeUndefined();
    // i file della 0.1 non hanno i campi nuovi
    const { cylinders: _c, loads: _l, variants: _v, gravity: _g, shafts: _s, ...old } = sliderCrank(), now = sliderCrank();
    alignShafts(now);
    expect(parseDoc(JSON.stringify({ ...old, version: 1 }))).toEqual(now);
  });
  it("DXF con coppie codice-valore ordinate e coordinate in mm", () => {
    const d = sliderCrank(); pointOf(d, "p1")!.name = "Perno è\n0";
    const t = toDxf(d, (id) => pointOf(d, id)!, [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], new Map([["p3", [-10, 20]]]));
    const l = t.trimEnd().split("\n");
    expect(l.length % 2).toBe(0);
    for (let i = 0; i < l.length; i += 2) expect(l[i]).toMatch(/^\d+$/);
    expect(l.slice(-2)).toEqual(["0", "EOF"]);
    expect(t).toContain("Perno \\U+00E8 0");
    expect(t).toContain("LINE\n8\nASTE\n10\n0.000000\n20\n0.000000\n30\n0.0\n11\n20.000000\n21\n34.641016");
  });
});
