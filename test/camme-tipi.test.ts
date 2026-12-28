import { describe, expect, it } from "vitest";
import { addCam, addCamBody, addCylinder, addGroundGuide, addLink, addPoint, type CamType, defaultLaw, emptyDoc, isCamBody, linkOf, type MCam, type MCamStep, type MechDoc, mergeDoc, parseDoc, prune, setLoad } from "../src/model/doc";
import { EXAMPLES } from "../src/examples";
import { nameMotors } from "../src/model/motors";
import { alignShafts } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { applyShape } from "../src/sim/apply";
import { camAngle, camMotion, camPitch, camPlace, camReport, camShape, followerOf, lawAt, ribRange } from "../src/sim/cam";
import { computeCycle, type Cycle, type Sample, withBase } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { fixDrive } from "../src/sim/inverse";
import { settle, shapeChange } from "../src/sim/settle";
import { defineAll, holds, isDefined, resize, shapeOf } from "../src/sim/sketch";
import { buildSystem, jacobian } from "../src/sim/system";
import { followerShape } from "../src/ui/render";

interface XY { x: number; y: number }
const rad = Math.PI / 180;
const step = (deg: number, to: number, profile: MCamStep["profile"] = "cycloidal"): MCamStep => ({ deg, to, profile });

function tappet(type: CamType, { rpm = 60, offset = 0, y = 60, lift = 15, phase = 0, law = defaultLaw(lift) } = {}): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), q = addPoint(d, offset, y), t = addPoint(d, offset, y + 70);
  addLink(d, [q.id, t.id]);
  addGroundGuide(d, q.id, 90); addGroundGuide(d, t.id, 90);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  Object.assign(addCam(d, body.id, o.id, q.id, 8, law), { type, phase, ...(type === "twin" ? { base2: 40 } : {}), ...(type === "rib" ? { rib: 6 } : {}) });
  setLoad(d, t.id, { fx: 3, fy: -50, mass: 2 });
  return d;
}
function rocker(type: CamType, { rpm = 60, phase = 0 } = {}): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), g = addPoint(d, 90, 45, "ground"), q = addPoint(d, 10, 50), e = addPoint(d, 150, 45);
  addLink(d, [g.id, q.id, e.id]);
  d.motors.push({ id: "m1", pivot: o.id, link: body.id, rpm });
  Object.assign(addCam(d, body.id, o.id, q.id, 8, defaultLaw(10)), { type, phase, ...(type === "twin" ? { base2: 40 } : {}), ...(type === "rib" ? { rib: 6 } : {}) });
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
  Object.assign(addCam(d, plate.id, p.id, q.id, 6, [step(35, L), step(15, L), step(40, 3, "poly5")]), { type, linear: true, ...(type === "rib" ? { rib: 6 } : {}), ...(cw ? { cw } : {}) });
  return d;
}
const posOf = (c: Cycle, s: Sample) => (id: string): XY => { const i = c.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; };
const toCurve = (p: XY[], q: XY) => {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) { const a = p[i - 1]!, b = p[i]!, ux = b.x - a.x, uy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * ux + (q.y - a.y) * uy) / (ux * ux + uy * uy || 1))); best = Math.min(best, Math.hypot(a.x + t * ux - q.x, a.y + t * uy - q.y)); }
  return best;
};
const all: [string, () => MechDoc][] = [
  ...(["groove", "rib", "twin"] as CamType[]).flatMap((t) => [60, -60].flatMap((rpm): [string, () => MechDoc][] => [[`${t} su guida, ${rpm}`, () => tappet(t, { rpm, offset: 6, phase: 50 })], [`${t} con leva, ${rpm}`, () => rocker(t, { rpm, phase: 50 })]])),
  ...(["roller", "groove", "rib"] as CamType[]).flatMap((t) => [false, true].flatMap((cw): [string, () => MechDoc][] => [[`lineare ${t} inclinata, ${cw}`, () => linear(t, { tilt: 25, cw, lean: 75 })], [`lineare ${t} con bilanciere, ${cw}`, () => linear(t, { cw, follow: "rocker" })]])),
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
    const Fz = computeForces(d, cy)!, shape = camShape(k, m, 0.2), pitch = camPitch(k, m, 0.2);
    expect(pitch.length).toBe(m.mate ? 2 : 1);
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
      for (const cut of shape.cuts.slice(0, k.type === "groove" ? 2 : 1)) expect(toCurve(cut.points, back(Q))).toBeCloseTo(k.roller, 2);
      // l'asse di ogni rullo sta sempre sul percorso disegnato
      followerShape(d, k, m, pos).rollers.forEach((r, i) => expect(toCurve(pitch[i]!.points, back(r))).toBeCloseTo(0, 2));
      if (m.mate) { const B = followerShape(d, k, m, pos).rollers[1]!, O1 = { x: B.x, y: B.y }; expect(toCurve(shape.cuts[1]!.points, back(O1))).toBeCloseTo(k.roller, 2); }
    });
    expect(seen).toBeGreaterThan(0.95 * camReport(k, m).lift);
  });
  it("una punta non ha un percorso dell'asse distinto dal profilo", () => {
    const d = tappet("roller", {}), k = d.cams[0]!;
    k.roller = 0;
    expect(camPitch(k, camMotion(d, k)!)).toEqual([]);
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

describe("camma a nervatura", () => {
  it("i rulli stanno di fronte nella direzione del moto e la nervatura non supera lo spessore scritto", () => {
    for (const d of [tappet("rib"), rocker("rib"), linear("rib")]) {
      const k = d.cams[0]!, m = camMotion(d, k)!, [lo, hi] = ribRange(k, m);
      expect(m.mate!.gap).toBe(6 + 2 * k.roller);
      for (let i = 0; i < 20; i++) {
        const a = i * (k.linear ? 4.5 : 0.3);
        const p = m.at(a), q = m.mate!.at(a), L = Math.hypot(p.x - q.x, p.y - q.y);
        expect(L).toBeCloseTo(m.mate!.gap, 9);
        expect(Math.abs((p.x - q.x) * p.dy - (p.y - q.y) * p.dx)).toBeLessThan(1e-6);
        expect(p.nx * q.nx + p.ny * q.ny).toBeLessThan(-0.9);
      }
      expect(hi).toBeCloseTo(6, 2); expect(lo).toBeLessThan(6); expect(lo).toBeGreaterThan(3);
    }
  });
  it("su una piastra il rullino di sotto trattiene il cedente", () => {
    const d = linear("rib"); d.loads[0]!.fy = 60;
    const cy = computeCycle(d)!, f = computeForces(d, cy)!.cams[0]!.force;
    expect(Math.max(...f)).toBeLessThan(0);
  });
  it("un tipo che non c'è più si riapre come rullo", () => {
    const d = tappet("roller"), s = JSON.parse(JSON.stringify(d)); s.cams[0].type = "ring";
    expect(parseDoc(JSON.stringify(s)).cams[0]!.type).toBe("roller");
  });
  it("avvisa se il rullo interno non ci sta", () => {
    expect(analyse(tappet("rib", { y: 28 })).issues[0]!.text).toMatch(/rullo interno/);
  });
});

describe("contatti che trattengono", () => {
  for (const type of ["twin", "rib"] as CamType[]) it(`${type}: il secondo rullo dà una spinta nel suo asse, e la guida resta in equilibrio`, () => {
    const d = tappet(type, { rpm: 600 }), cy = computeCycle(d)!, F = computeForces(d, cy)!, f = F.cams[0]!.force, m = camMotion(d, d.cams[0]!)!;
    expect(Math.min(...f)).toBeLessThan(0);
    cy.samples.forEach((s, n) => {
      const c = f[n]! < 0 ? m.mate! : m, p = c.at(camAngle(d, d.cams[0]!, m, posOf(cy, s))), i = cy.index.get(d.loads[0]!.point)! * 2;
      // lungo la guida: spinta · normale = peso, carico e inerzia
      expect(F.joints.find((j) => j.point === d.cams[0]!.point)!.force[n]!).toBeGreaterThan(f[n]! - 1e-6);
      expect(f[n]! * Math.abs(p.ny)).toBeCloseTo(50 + 2 * 9.80665 + (2 * s.a[i + 1]!) / 1000, 4);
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
      const d = make(); alignShafts(d); nameMotors(d);
      expect(parseDoc(JSON.stringify(d)), name).toEqual(d);
      mergeDoc(d, structuredClone(d), 400, 0);
      const same = ({ type, linear, cw, base2, rib, phase }: MCam) => ({ type, linear, cw, base2, rib, phase });
      expect(same(d.cams[0]!)).toEqual(same(d.cams[1]!));
      expect(analyse(d).dof, name).toBe(2);
    }
  });
});

describe("camme ed elementi quotati nell'Editor", () => {
  const quoted = (d: MechDoc, link: string) => { linkOf(d, link)!.sketch = defineAll(shapeOf(d, link)).sketch; };
  for (const [name, make] of [["punteria", () => tappet("rib")], ["leva", () => rocker("roller")], ["lineare", () => linear("groove")]] as const) it(`${name}: cambiando il raggio base il cedente quotato tiene le sue quote`, () => {
    const d = make(), k = d.cams[0]!, l = d.links.find((x) => x.id !== k.link && x.points.includes(k.point))!;
    quoted(d, l.id);
    const before = structuredClone(d), b = camMotion(d, k)!.base + 5, q = withBase(d, k.id, b)!;
    d.points.forEach((p, i) => { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; });
    expect(settle(before, d, new Set(d.points.map((p) => p.id)))).toBe(true);
    expect(isDefined(d, l.id)).toBe(true); expect(holds(d, l.id)).toBe(true);
    expect(shapeChange(before, d, l.id)).toBeLessThan(1e-6);
    expect(camMotion(d, k)!.base).toBeCloseTo(b, 6);
    expect(analyse(d).ok).toBe(true);
  });
  it("trascinando il rullo di uno stelo quotato lo stelo lo segue lungo la guida", () => {
    const d = tappet("roller"), k = d.cams[0]!, l = d.links.find((x) => x.points.includes(k.point))!;
    quoted(d, l.id);
    const before = structuredClone(d);
    d.points.find((p) => p.id === k.point)!.y += 8;
    expect(settle(before, d, new Set([k.point]))).toBe(true);
    expect(shapeChange(before, d, l.id)).toBeLessThan(1e-6);
    expect(camMotion(d, k)!.base).toBeCloseTo(camMotion(before, before.cams[0]!)!.base + 8, 6);
  });
  it("cambiando la forma di una leva quotata la camma resta costruibile", () => {
    const d = rocker("roller"), k = d.cams[0]!, l = d.links.find((x) => x.points.includes(k.point))!, s = shapeOf(d, l.id);
    const r = applyShape(d, l.id, resize(s, l.points[0]!, l.points[1]!, 85)!)!;
    expect(camMotion(r.doc, r.doc.cams[0]!)!.unit).toBeCloseTo(85 * rad, 6);
    expect(analyse(r.doc).dof).toBe(1);
  });
  it("togliendo il rullo dalla leva nell'Editor la camma non sparisce: un avviso dice che cosa manca", () => {
    const d = rocker("roller"), k = d.cams[0]!, l = d.links.find((x) => x.points.includes(k.point))!, s = shapeOf(d, l.id);
    const r = applyShape(d, l.id, { ...s, points: s.points.filter((p) => p.id !== k.point) })!;
    prune(r.doc);
    expect(r.doc.cams).toHaveLength(1);
    expect(analyse(r.doc).issues[0]!.text).toMatch(/deve stare su una guida fissa o su un'asta/);
  });
  it("il corpo di una camma, se è quotato, resta un'asta visibile", () => {
    const d = tappet("roller"), l = linkOf(d, d.cams[0]!.link)!;
    expect(isCamBody(d, l)).toBe(true);
    quoted(d, l.id);
    expect(isCamBody(d, l)).toBe(false);
  });
});

describe("alzata di una leva in mm al rullo", () => {
  const inMm = (d: MechDoc) => { const k = d.cams[0]!, u = camMotion(d, k)!.unit; for (const s of k.law) s.to *= u; k.mm = true; return d; };
  for (const [name, make] of [["a disco", () => rocker("roller", { phase: 100 })], ["lineare", () => linear("roller", { follow: "rocker" })]] as const) it(`${name}: stesso moto e stesso profilo dei gradi`, () => {
    const a = make(), b = inMm(make()), m = camMotion(a, a.cams[0]!)!, n = camMotion(b, b.cams[0]!)!;
    expect(n.law.top).toBeCloseTo(m.law.top, 9); expect(n.base).toBeCloseTo(m.base, 9);
    for (let i = 0; i < 40; i++) { const u = m.linear ? i * 2.2 : i * 0.157, p = m.at(u), q = n.at(u); for (const k of ["x", "y", "dx", "ddy", "press"] as const) expect(q[k]).toBeCloseTo(p[k], 8); }
  });
  it("l'arco percorso dal rullo è l'alzata scritta, anche con una leva più lunga", () => {
    const d = rocker("roller"), k = d.cams[0]!;
    k.mm = true; k.law = defaultLaw(12);
    const span = (x: MechDoc) => { const c = computeCycle(x)!, i = c.index.get(k.point)! * 2, g = x.points.find((p) => p.kind === "ground" && p.id !== k.pivot)!, a = c.samples.map((s) => Math.atan2(s.q[i + 1]! - g.y, s.q[i]! - g.x)).map((t) => (t < 0 ? t + 2 * Math.PI : t)); return (Math.max(...a) - Math.min(...a)) * Math.hypot(c.samples[0]!.q[i]! - g.x, c.samples[0]!.q[i + 1]! - g.y); };
    expect(span(d)).toBeCloseTo(12, 2);
    const l = d.links.find((x) => x.points.includes(k.point))!, r = applyShape(d, l.id, resize(shapeOf(d, l.id), l.points[0]!, l.points[1]!, 95)!)!;
    expect(span(r.doc)).toBeCloseTo(12, 2);
  });
  it("una punteria resta in mm, e l'unità si salva e si copia", () => {
    const t = tappet("roller"), top = camMotion(t, t.cams[0]!)!.law.top;
    t.cams[0]!.mm = true;
    expect(camMotion(t, t.cams[0]!)!.law.top).toBe(top);
    const d = inMm(rocker("roller")); alignShafts(d); nameMotors(d);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    mergeDoc(d, structuredClone(d), 400, 0);
    expect(d.cams[1]!.mm).toBe(true);
  });
  it("«Fissa» scrive la camma ricavata nell'unità scelta", () => {
    const make = () => EXAMPLES.map((x) => x.build()).find((x) => x.motions.some((w) => x.cams.some((c) => c.id === w.driver && followerOf(x, c)!.type === "rocker")))!;
    const a = make(), b = make(), w = a.motions.find((x) => a.cams.some((c) => c.id === x.driver))!, k = (x: MechDoc) => x.cams.find((c) => c.id === w.driver)!;
    k(b).mm = true;
    const f = fixDrive(a, computeCycle(a)!, w.id), g = fixDrive(b, computeCycle(b)!, w.id);
    if (typeof f === "string" || typeof g === "string") throw new Error("non fissata");
    const top = (x: MechDoc) => camMotion(x, k(x))!.law.top;
    expect(top(g.doc)).toBeCloseTo(top(f.doc), 3);
    expect(Math.max(...k(g.doc).law.map((s) => s.to))).toBeCloseTo(top(f.doc) * camMotion(f.doc, k(f.doc))!.unit, 2);
  });
});
