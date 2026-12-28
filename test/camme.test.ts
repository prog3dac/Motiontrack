import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { freePoints, addCam, addCamBody, addGroundGuide, addLink, addPoint, defaultLaw, emptyDoc, isCamBody, type MCamStep, type MechDoc, mergeDoc, mergePoints, parseDoc, pointOf, removeItems, setLoad } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { camMotion, camProfile, camReport, camSeries, lawAt } from "../src/sim/cam";
import { computeCycle, withBase, withRotation } from "../src/sim/cycle";
import { computeForces, G } from "../src/sim/forces";
import { buildSystem, jacobian } from "../src/sim/system";

/** rullo su guida verticale, disassato di `offset`; con `stem` anche lo stelo guidato */
function tappet(law: MCamStep[] = defaultLaw(20), { offset = 0, rpm = 60, phase = 0, roller = 10, y = 50 } = {}): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), q = addPoint(d, offset, y), t = addPoint(d, offset, y + 70);
  addLink(d, [q.id, t.id]);
  addGroundGuide(d, q.id, 90); addGroundGuide(d, t.id, 90);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  addCam(d, body.id, o.id, q.id, roller, law).phase = phase;
  return d;
}
function rocker(rpm = 60): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), g = addPoint(d, 90, 45, "ground"), q = addPoint(d, 10, 50), e = addPoint(d, 150, 45);
  addLink(d, [g.id, q.id, e.id]);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  addCam(d, body.id, o.id, q.id, 10, defaultLaw(12));
  return d;
}
const rad = Math.PI / 180;
const step = (deg: number, to: number, profile: MCamStep["profile"] = "cycloidal"): MCamStep => ({ deg, to, profile });

describe("legge della camma", () => {
  it("passa per le alzate di fine tratto e ha derivate coerenti", () => {
    const law = [step(100, 20), step(50, 20), step(60, 5, "poly5"), step(80, 0, "harmonic"), step(70, 0)];
    expect([0, 100, 130, 210, 290, 359].map((a) => lawAt(law, a)[0])).toEqual([0, 20, 20, 5, 0, 0].map((v) => expect.closeTo(v, 9)));
    for (const a of [20, 77, 120, 170, 250, 300]) {
      const h = 1e-3, [p, q, r] = [lawAt(law, a - h), lawAt(law, a), lawAt(law, a + h)];
      expect((r[0] - p[0]) / (2 * h * rad)).toBeCloseTo(q[1], 4);
      expect((r[1] - p[1]) / (2 * h * rad)).toBeCloseTo(q[2], 4);
    }
  });
});

describe("moto del cedente", () => {
  for (const rpm of [60, -60]) for (const offset of [0, 12]) it(`punteria, ${rpm} g/min, disassamento ${offset}: l'alzata è quella della legge`, () => {
    const d = tappet(undefined, { rpm, offset }), a = analyse(d);
    expect(a).toMatchObject({ dof: 1, ok: true, issues: [] });
    const c = computeCycle(d)!, i = c.index.get("p3")! * 2, w = 2 * Math.PI;
    expect(c).toMatchObject({ closed: true, limits: null });
    for (const s of c.samples) {
      const [l, v, acc] = lawAt(d.cams[0]!.law, s.angle);
      expect(s.q[i]).toBeCloseTo(offset, 7);
      expect(s.q[i + 1]).toBeCloseTo(50 + l, 6);
      expect(s.v[i + 1]).toBeCloseTo(v * w, 4);
      expect(s.a[i + 1]).toBeCloseTo(acc * w * w, 2);
    }
  });
  it("bilanciere: ruota dei gradi della legge, allontanandosi dalla camma", () => {
    const d = rocker(), c = computeCycle(d)!, i = c.index.get("p4")! * 2, t0 = Math.atan2(5, -80), w = 2 * Math.PI;
    expect(analyse(d)).toMatchObject({ dof: 1, ok: true, issues: [] });
    for (const s of c.samples) {
      const [l, v] = lawAt(d.cams[0]!.law, s.angle), t = Math.atan2(s.q[i + 1]! - 45, s.q[i]! - 90);
      expect((t0 - t) / rad).toBeCloseTo(l, 6);
      expect(Math.hypot(s.v[i]!, s.v[i + 1]!)).toBeCloseTo(Math.abs(v) * rad * Math.hypot(80, 5) * w, 4);
      expect(Math.hypot(s.q[i]!, s.q[i + 1]!)).toBeGreaterThanOrEqual(Math.hypot(10, 50) - 1e-6);
    }
    // accelerazioni contro le differenze di velocità; tra due tratti lo strappo ha un gradino e la differenza sbaglia dell'1%
    const top = Math.max(...c.samples.map((k) => Math.abs(k.a[i + 1]!)));
    const h = c.period / (c.samples.length - 1);
    for (let k = 5; k < c.samples.length - 5; k += 7) expect(Math.abs((c.samples[k + 1]!.v[i + 1]! - c.samples[k - 1]!.v[i + 1]!) / (2 * h) - c.samples[k]!.a[i + 1]!)).toBeLessThan(0.02 * top);
  });
  it("derivate del vincolo esatte sulla soluzione", () => {
    for (const d of [tappet(undefined, { offset: 12, phase: 40 }), rocker(-60)]) {
      const s = buildSystem(d), c = computeCycle(d)!, row = s.rows.find((r) => r.cam)!;
      for (const k of [0, 50, 200]) {
        const { q, drive } = c.samples[k]!, J = jacobian(s, q, drive, [row])[0]!;
        s.col.forEach((col, i) => { if (col < 0) return; const p = Float64Array.from(q), m = Float64Array.from(q); p[i]! += 1e-5; m[i]! -= 1e-5; expect((row.phi(p, drive) - row.phi(m, drive)) / 2e-5).toBeCloseTo(J[col]!, 5); });
      }
    }
  });
  it("legge a velocità costante: gli spigoli non bloccano la camma", () => {
    const d = tappet([step(180, 20, "const"), step(180, 0, "const")]), c = computeCycle(d)!;
    expect(c).toMatchObject({ closed: true, limits: null });
    expect(c.samples[90]!.q[c.index.get("p3")! * 2 + 1]).toBeCloseTo(60, 6);
  });
  it("parte da un punto qualsiasi della legge", () => {
    const d = tappet(undefined, { phase: 60, y: 60 }), m = camMotion(d, d.cams[0]!)!, c = computeCycle(d)!, y = c.samples.map((s) => s.q[c.index.get("p3")! * 2 + 1]!);
    expect(m.base).toBeCloseTo(40);
    expect([Math.min(...y), Math.max(...y)]).toEqual([expect.closeTo(50, 6), expect.closeTo(70, 6)]);
  });
});

describe("profilo", () => {
  it("con alzata nulla è un cerchio di raggio base", () => {
    const d = tappet([step(360, 0)]), c = d.cams[0]!, m = camMotion(d, c)!;
    for (const p of camProfile(c, m)) expect(Math.hypot(p.x, p.y)).toBeCloseTo(40, 9);
    expect(camReport(c, m)).toMatchObject({ press: expect.closeTo(0, 5), radius: expect.closeTo(40, 6) });
  });
  for (const make of [() => tappet(undefined, { offset: 12 }), () => tappet(undefined, { offset: -8, rpm: -30 }), () => rocker(), () => rocker(-60)]) it("il rullo tocca il profilo senza entrarci, in tutte le posizioni", () => {
    const d = make(), c = d.cams[0]!, m = camMotion(d, c)!, prof = camProfile(c, m, 0.25), cy = computeCycle(d)!, i = cy.index.get(c.point)! * 2, k = cy.index.get(m.mark)! * 2;
    for (let n = 0; n < cy.samples.length; n += 9) {
      const { q } = cy.samples[n]!, t = Math.atan2(q[k + 1]!, q[k]!), x = Math.cos(t) * q[i]! + Math.sin(t) * q[i + 1]!, y = -Math.sin(t) * q[i]! + Math.cos(t) * q[i + 1]!;
      expect(Math.min(...prof.map((p) => Math.hypot(p.x - x, p.y - y)))).toBeCloseTo(10, 2);
    }
  });
  it("angolo di pressione della punteria: tan α = |s′ − e| / (distanza lungo la guida)", () => {
    const d = tappet(undefined, { offset: 12 }), m = camMotion(d, d.cams[0]!)!;
    for (const a of [30, 60, 100, 200, 260]) {
      const [s, v] = lawAt(d.cams[0]!.law, a);
      // rotazione antioraria e guida a destra del centro: in salita il disassamento si sottrae
      expect(m.at(a * rad).press).toBeCloseTo(Math.atan(Math.abs(v - 12) / (50 + s)), 9);
    }
  });
  it("segnala sottotaglio e angolo di pressione eccessivo", () => {
    const d = tappet([step(40, 20), step(20, 20), step(40, 0), step(260, 0)], { y: 25 }), text = analyse(d).issues.map((i) => i.text).join(" ");
    expect(text).toMatch(/sottotaglio/); expect(text).toMatch(/angolo di pressione/);
    expect(analyse(d).ok).toBe(true);
  });
  it("il raggio minimo coincide con la curvatura calcolata dai punti", () => {
    const d = tappet(), c = d.cams[0]!, m = camMotion(d, c)!, r = camReport(c, m), p = [-0.5, 0, 0.5].map((e) => { const a = (r.radiusAt + e) * rad, k = m.at(a), t = -(a), X = k.x - 10 * k.nx, Y = k.y - 10 * k.ny; return { x: Math.cos(t) * X - Math.sin(t) * Y, y: Math.sin(t) * X + Math.cos(t) * Y }; });
    const [A, B, C] = p as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }], l = (u: typeof A, v: typeof A) => Math.hypot(u.x - v.x, u.y - v.y);
    const area = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2;
    expect((l(A, B) * l(B, C) * l(A, C)) / (4 * area) / r.radius).toBeCloseTo(1, 2);
  });
});

describe("forze", () => {
  it("la spinta segue l'angolo di pressione e la coppia il lavoro virtuale", () => {
    const d = tappet(undefined, { offset: 12 });
    setLoad(d, "p4", { fy: -100, mass: 2 });
    const c = computeCycle(d)!, F = computeForces(d, c)!, s = camSeries(d, c, d.cams[0]!), i = c.index.get("p4")! * 2 + 1;
    c.samples.forEach((k, n) => {
      const load = 100 + 2 * G + (2 * k.a[i]!) / 1000;
      expect(F.cams[0]!.force[n]! * Math.cos(s.press[n]! * rad)).toBeCloseTo(load, 5);
      expect(F.drivers[0]!.power[n]).toBeCloseTo((load * k.v[i]!) / 1000, 5);
      // la cerniera della camma porta tutta la spinta
      expect(F.joints.find((j) => j.point === "p1")!.force[n]).toBeCloseTo(Math.abs(F.cams[0]!.force[n]!), 5);
    });
  });
  it("è negativa quando il cedente si staccherebbe", () => {
    const d = tappet(undefined, { rpm: 600 });
    setLoad(d, "p4", { mass: 2 });
    expect(Math.min(...computeForces(d, computeCycle(d)!)!.cams[0]!.force)).toBeLessThan(0);
  });
});

describe("modello", () => {
  it("cambia il raggio base lasciando uguali le aste", () => {
    for (const d of [tappet(undefined, { offset: 12 }), rocker()]) {
      const c = d.cams[0]!, q = withBase(d, c.id, 55)!, n = structuredClone(d);
      n.points.forEach((p, i) => { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; });
      expect(camMotion(n, n.cams[0]!)!.pitch).toBeCloseTo(65, 5);
    }
  });
  it("girata a mano, la camma solleva il rullo secondo la legge nei due versi", () => {
    for (const rpm of [60, -60]) for (const turn of [70, -70]) {
      const d = tappet(undefined, { rpm }), c = d.cams[0]!, q = withRotation(d, c.link, c.pivot, turn)!;
      expect(q[5]).toBeCloseTo(50 + lawAt(c.law, turn * Math.sign(rpm))[0], 6);
    }
  });
  it("si salva, si copia e si elimina con il suo corpo", () => {
    const d = EXAMPLES.find((e) => e.id === "camma")!.build();
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    mergeDoc(d, structuredClone(d), 200, 0);
    expect(d.cams.map((c) => c.name)).toEqual(["K1", "K2"]);
    expect(analyse(d)).toMatchObject({ dof: 2, ok: true });
    expect(isCamBody(d, d.links.find((l) => l.id === d.cams[1]!.link)!)).toBe(true);
    removeItems(d, new Set([d.cams[1]!.id]));
    // il motore resta sull'albero, che resta sul suo supporto
    expect([d.cams.length, d.motors.length, d.shafts.length, d.links.length]).toEqual([1, 2, 2, 3]);
    expect(analyse(d)).toMatchObject({ dof: 2, drivers: 1 }); // la slitta della camma tolta è libera
    removeItems(d, new Set([d.cams[0]!.point]));
    expect([d.cams.length, d.motors.map((m) => m.link)]).toEqual([0, ["", ""]]);
  });
  it("togliendo la cerniera del centro la camma sparisce con il suo corpo, togliendo la guida resta", () => {
    const d = tappet();
    freePoints(d, new Set(["p3"]));
    expect(d.cams.length).toBe(1);
    freePoints(d, new Set(["p1"]));
    expect([d.cams.length, d.motors.length, d.links.map((l) => l.points)]).toEqual([0, 0, [["p3", "p4"]]]);
  });
  it("legge i file di prima e scarta i dati rotti", () => {
    const old = JSON.parse(JSON.stringify(tappet())) as Partial<MechDoc>;
    delete old.cams;
    expect(parseDoc(JSON.stringify(old)).cams).toEqual([]);
    const bad = JSON.parse(JSON.stringify(tappet())) as MechDoc;
    bad.cams[0]!.law = [step(90, 10), step(90, 0), { deg: -5, to: NaN, profile: "x" as never }];
    expect(parseDoc(JSON.stringify(bad)).cams[0]!.law.map((s) => s.deg)).toEqual([180, 180]);
    bad.cams[0]!.point = "p99";
    expect(parseDoc(JSON.stringify(bad)).cams).toEqual([]);
  });
  it("unendo il rullo a un altro punto la camma lo segue", () => {
    const d = rocker(), p = addPoint(d, 10, 50), r = addPoint(d, 10, 90);
    addLink(d, [p.id, r.id]);
    expect(mergePoints(d, "p4", p.id)).toBeNull();
    expect(d.cams[0]!.point).toBe(p.id);
    expect(pointOf(d, "p4")).toBeUndefined();
  });
  it("spiega perché il rullo non si può muovere", () => {
    const d = tappet();
    d.guides = [];
    expect(analyse(d).issues[0]!.text).toMatch(/deve stare su una guida fissa/);
  });
});
