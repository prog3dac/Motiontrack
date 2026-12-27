import { describe, expect, it } from "vitest";
import { addCam, addCamBody, addCylinder, addGroundGuide, addLink, addPoint, type CamType, defaultLaw, emptyDoc, type MCam, type MCamStep, type MechDoc, mergeDoc, parseDoc, setLoad } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { camAngle, camMotion, camPlace, camReport, camShape, lawAt } from "../src/sim/cam";
import { computeCycle, type Cycle, type Sample, withBase } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { buildSystem, jacobian } from "../src/sim/system";

interface XY { x: number; y: number }
const rad = Math.PI / 180;
const step = (deg: number, to: number, profile: MCamStep["profile"] = "cycloidal"): MCamStep => ({ deg, to, profile });

function tappet(type: CamType, { rpm = 60, offset = 0, y = 60, lift = 15, phase = 0, law = defaultLaw(lift) } = {}): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), q = addPoint(d, offset, y), t = addPoint(d, offset, y + 70);
  addLink(d, [q.id, t.id]);
  addGroundGuide(d, q.id, 90); addGroundGuide(d, t.id, 90);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  Object.assign(addCam(d, body.id, o.id, q.id, 8, law), { type, phase, ...(type === "twin" ? { base2: 40 } : {}), ...(type === "barrel" ? { drum: 45 } : {}) });
  setLoad(d, t.id, { fx: 3, fy: -50, mass: 2 });
  return d;
}
function rocker(type: CamType, { rpm = 60, phase = 0 } = {}): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), g = addPoint(d, 90, 45, "ground"), q = addPoint(d, 10, 50), e = addPoint(d, 150, 45);
  addLink(d, [g.id, q.id, e.id]);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  Object.assign(addCam(d, body.id, o.id, q.id, 8, defaultLaw(10)), { type, phase, ...(type === "twin" ? { base2: 40 } : {}), ...(type === "barrel" ? { drum: 45 } : {}) });
  setLoad(d, e.id, { fy: 40, mass: 1 });
  return d;
}
/** piastra su guida inclinata di `tilt`, mossa da un cilindro */
function linear(type: CamType = "roller", { tilt = 0, cw = false, follow = "slide" as "slide" | "rocker", lean = 90 } = {}): MechDoc {
  const d = emptyDoc(), at = (x: number, y: number): [number, number] => [x * Math.cos(tilt * rad) - y * Math.sin(tilt * rad), x * Math.sin(tilt * rad) + y * Math.cos(tilt * rad)];
  const g = addPoint(d, ...at(-200, 0), "ground"), p = addPoint(d, ...at(0, 0)), p2 = addPoint(d, ...at(60, 0)), plate = addLink(d, [p.id, p2.id]);
  addGroundGuide(d, p.id, tilt); addGroundGuide(d, p2.id, tilt);
  Object.assign(addCylinder(d, g.id, p.id), { stroke: 90 });
  const q = addPoint(d, ...at(10, 40));
  if (follow === "slide") {
    const t = addPoint(d, ...at(10 + 60 * Math.cos(lean * rad), 40 + 60 * Math.sin(lean * rad)));
    addLink(d, [q.id, t.id]); addGroundGuide(d, q.id, tilt + lean); addGroundGuide(d, t.id, tilt + lean);
    setLoad(d, t.id, { fy: -30, mass: 1 });
  } else { const h = addPoint(d, ...at(80, 60), "ground"); addLink(d, [h.id, q.id]); setLoad(d, q.id, { fy: -30, mass: 1 }); }
  const L = follow === "slide" ? 12 : 9;
  Object.assign(addCam(d, plate.id, p.id, q.id, 6, [step(35, L), step(15, L), step(40, 3, "poly5")]), { type, linear: true, ...(cw ? { cw } : {}) });
  return d;
}
const posOf = (c: Cycle, s: Sample) => (id: string): XY => { const i = c.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; };
const toCurve = (p: XY[], q: XY) => {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) { const a = p[i - 1]!, b = p[i]!, ux = b.x - a.x, uy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * ux + (q.y - a.y) * uy) / (ux * ux + uy * uy || 1))); best = Math.min(best, Math.hypot(a.x + t * ux - q.x, a.y + t * uy - q.y)); }
  return best;
};
const all: [string, () => MechDoc][] = [
  ...(["groove", "ring", "twin", "barrel"] as CamType[]).flatMap((t) => [60, -60].flatMap((rpm): [string, () => MechDoc][] => [[`${t} su guida, ${rpm}`, () => tappet(t, { rpm, offset: t === "barrel" ? 0 : 6, phase: 50 })], [`${t} con leva, ${rpm}`, () => rocker(t, { rpm, phase: 50 })]])),
  ...(["roller", "groove"] as CamType[]).flatMap((t) => [false, true].flatMap((cw): [string, () => MechDoc][] => [[`lineare ${t} inclinata, ${cw}`, () => linear(t, { tilt: 25, cw, lean: 75 })], [`lineare ${t} con bilanciere, ${cw}`, () => linear(t, { cw, follow: "rocker" })]])),
];

describe("tutti i tipi di camma", () => {
  for (const [name, make] of all) it(name, () => {
    const d = make(), k = d.cams[0]!;
    if (k.linear) k.phase = k.cw ? 95 : -5;
    const m = camMotion(d, k)!, cy = computeCycle(d)!, a = analyse(d);
    expect(a.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(a.dof).toBe(1);
    // il cedente segue la legge
    const s0 = lawAt(k.law, k.phase, m.linear)[0], Q0 = d.points.find((p) => p.id === k.point)!;
    const Fz = computeForces(d, cy)!, shape = camShape(k, m, 0.2);
    let seen = 0;
    cy.samples.forEach((s, n) => {
      const pos = posOf(cy, s), phi = camAngle(d, k, m, pos), [l] = lawAt(k.law, phi / m.per, m.linear), Q = pos(k.point);
      const arc = Math.hypot(Q.x - Q0.x, Q.y - Q0.y), want = m.type === "slide" ? Math.abs(l - s0) : 2 * m.unit / rad * Math.sin((Math.abs(l - s0) * rad) / 2);
      expect(arc).toBeCloseTo(want, 5);
      seen = Math.max(seen, l);
      // velocità dal lavoro virtuale: potenza del motore = −potenza dei carichi e dell'inerzia
      const load = d.loads[0]!, i = cy.index.get(load.point)! * 2;
      const need = -(load.fx * s.v[i]! + load.fy * s.v[i + 1]! - load.mass * 9.80665 * s.v[i + 1]! - (load.mass * (s.a[i]! * s.v[i]! + s.a[i + 1]! * s.v[i + 1]!)) / 1000) / 1000;
      expect(Fz.drivers[0]!.power[n]).toBeCloseTo(need, 5);
      // il profilo tocca il rullo, o la faccia piana
      if (n % 7) return;
      const inv = camPlace(d, k, m, pos), O = inv({ x: 0, y: 0 }), back = (w: XY): XY => { const e = inv({ x: 1, y: 0 }), c = e.x - O.x, z = e.y - O.y; return { x: c * (w.x - O.x) + z * (w.y - O.y), y: -z * (w.x - O.x) + c * (w.y - O.y) }; };
      if (k.type === "barrel") return;
      for (const cut of shape.cuts.slice(0, k.type === "groove" ? 2 : 1)) expect(toCurve(cut.points, back(Q))).toBeCloseTo(k.roller, 2);
      if (k.type === "twin") { const e = m.mate!, p = e.at(phi), O1 = { x: O.x + p.x, y: O.y + p.y }; expect(toCurve(shape.cuts[1]!.points, back(O1))).toBeCloseTo(k.roller, 2); }
    });
    expect(seen).toBeGreaterThan(0.95 * camReport(k, m).lift);
  });
  for (const [name, make] of all) it(`${name}: velocità, accelerazioni e jacobiano`, () => {
    const d = make(), k = d.cams[0]!;
    if (k.linear) k.phase = k.cw ? 95 : -5;
    const cy = computeCycle(d)!, S = cy.samples, s = buildSystem(d), m = camMotion(d, k)!;
    for (let i = 5; i < S.length - 5; i += 17) {
      // lungo il moto Φ resta zero, quindi J·v = 0 e la riga dello jacobiano è normale alla velocità
      const row = s.rows.findIndex((r) => r.cam), J = jacobian(s, S[i]!.q, S[i]!.drive)[row]!;
      let jv = 0;
      s.col.forEach((c, n) => { if (c >= 0) jv += J[c]! * S[i]!.v[n]!; });
      expect(jv).toBeCloseTo(0, 6);
      // derivate analitiche del contatto contro differenze finite, sul corpo del cedente
      const phi = camAngle(d, k, m, posOf(cy, S[i]!)), h = m.linear ? 1e-4 : 1e-5;
      for (const c of m.mate ? [m, m.mate] : [m]) {
        const p = c.at(phi);
        { const a = c.at(phi - h), b = c.at(phi + h); expect((b.x - a.x) / (2 * h)).toBeCloseTo(p.dx, 2); expect((b.dy - a.dy) / (2 * h)).toBeCloseTo(p.ddy, 1); }
      }
    }
    const p = cy.index.get(k.point)! * 2;
    if (m.linear) {
      // moto composto: la legge con velocità e accelerazione della piastra
      const o = cy.index.get(k.pivot)! * 2, on = (v: Float64Array) => v[o]! * m.along.x + v[o + 1]! * m.along.y;
      for (const x of S) { const c = m.at(camAngle(d, k, m, posOf(cy, x))); expect(x.v[p]).toBeCloseTo(c.dx * on(x.v), 4); expect(x.a[p + 1]).toBeCloseTo(c.ddy * on(x.v) ** 2 + c.dy * on(x.a), 2); }
      return;
    }
    for (let i = 3; i < S.length - 3; i += 11) {
      const dt = S[i + 1]!.t - S[i - 1]!.t;
      if (Math.abs(S[i + 1]!.t - 2 * S[i]!.t + S[i - 1]!.t) > 1e-9) continue;
      expect(Math.abs((S[i + 1]!.v[p + 1]! - S[i - 1]!.v[p + 1]!) / dt - S[i]!.a[p + 1]!)).toBeLessThan(0.05 * (1 + Math.max(...S.map((x) => Math.abs(x.a[p + 1]!)))));
    }
  });
});

describe("camma a verme", () => {
  it("angolo di pressione, spinta e coppia sono quelli del tamburo sviluppato", () => {
    const d = tappet("barrel", { rpm: 300 }), k = d.cams[0]!, m = camMotion(d, k)!, cy = computeCycle(d)!, F = computeForces(d, cy)!;
    setLoad(d, d.loads[0]!.point, { fx: 0 });
    const G = computeForces(d, cy)!;
    expect(F.cams[0]!.force.length).toBe(cy.samples.length);
    cy.samples.forEach((s, n) => {
      const phi = camAngle(d, k, m, posOf(cy, s)), v = lawAt(k.law, phi / m.per)[1], tan = v / 45, i = cy.index.get(d.loads[0]!.point)! * 2, axial = 50 + 2 * 9.80665 + (2 * s.a[i + 1]!) / 1000;
      expect(m.at(phi).press).toBeCloseTo(Math.atan(Math.abs(tan)), 9);
      expect(G.cams[0]!.force[n]).toBeCloseTo(axial * Math.hypot(1, tan), 4);
      expect(G.drivers[0]!.effort[n]).toBeCloseTo((axial * v) / 1000, 6);
      // la spinta laterale va sulle guide
      expect(G.guides.reduce((a, g) => a + g.force[n]!, 0)).toBeGreaterThan(Math.abs(axial * tan) - 1e-6);
    });
  });
  it("lo sviluppo della gola è lungo una circonferenza e largo quanto il rullo", () => {
    const d = tappet("barrel"), k = d.cams[0]!, [a, b] = camShape(k, camMotion(d, k)!, 0.2).cuts.map((c) => c.points) as [XY[], XY[]];
    expect(Math.abs(a[a.length - 1]!.x - a[0]!.x)).toBeCloseTo(2 * Math.PI * 45, 3);
    for (let i = 0; i < a.length; i += 40) expect(Math.hypot(a[i]!.x - b[i]!.x, a[i]!.y - b[i]!.y)).toBeCloseTo(16, 6);
  });
  it("il tamburo non porta altri pezzi, e il rullo deve stare sul suo asse", () => {
    const d = tappet("barrel"), k = d.cams[0]!, body = d.links.find((l) => l.id === k.link)!;
    addLink(d, [body.points[1]!, addPoint(d, 50, 50).id]);
    expect(analyse(d).issues[0]!.text).toMatch(/fuori dal piano/);
    expect(analyse(tappet("barrel", { offset: 30 })).issues.map((i) => i.text).join()).toMatch(/si scosta di 30,0 mm/);
  });
});

describe("contatti che trattengono", () => {
  it("coniugate: il secondo rullo dà una spinta nel suo asse, e la guida resta in equilibrio", () => {
    const d = tappet("twin", { rpm: 600 }), cy = computeCycle(d)!, F = computeForces(d, cy)!, f = F.cams[0]!.force, m = camMotion(d, d.cams[0]!)!;
    expect(Math.min(...f)).toBeLessThan(0);
    cy.samples.forEach((s, n) => {
      const c = f[n]! < 0 ? m.mate! : m, p = c.at(camAngle(d, d.cams[0]!, m, posOf(cy, s))), i = cy.index.get(d.loads[0]!.point)! * 2;
      // lungo la guida: spinta · normale = peso, carico e inerzia
      expect(F.joints.find((j) => j.point === d.cams[0]!.point)!.force[n]!).toBeGreaterThan(f[n]! - 1e-6);
      expect(Math.abs(f[n]!) * p.ny).toBeCloseTo(50 + 2 * 9.80665 + (2 * s.a[i + 1]!) / 1000, 4);
    });
  });
});

describe("modello", () => {
  it("il raggio base si cambia in ogni tipo, anche fuori dall'alzata zero", () => {
    for (const [name, make] of all) {
      const d = make(), k = d.cams[0]!;
      if (k.linear) k.phase = 50;
      const b = camMotion(d, k)!.base + 7, q = withBase(d, k.id, b);
      expect(q, name).not.toBeNull();
      d.points.forEach((p, i) => { p.x = q![2 * i]!; p.y = q![2 * i + 1]!; });
      expect(camMotion(d, k)!.base, name).toBeCloseTo(b, 6);
    }
  });
  it("si salva e si copia con tipo, verso e seconda camma", () => {
    for (const [name, make] of all) {
      const d = make();
      expect(parseDoc(JSON.stringify(d)), name).toEqual(d);
      mergeDoc(d, structuredClone(d), 400, 0);
      const same = ({ type, linear, cw, base2, drum, phase }: MCam) => ({ type, linear, cw, base2, drum, phase });
      expect(same(d.cams[0]!)).toEqual(same(d.cams[1]!));
      expect(analyse(d).dof, name).toBe(2);
    }
  });
});
