import { describe, expect, it } from "vitest";
import { EXAMPLES, sliderCrank } from "../src/examples";
import { addLink, addPoint, defaultProgram, emptyDoc, type MechDoc, mergeDoc, parseDoc, removeItems, setLoad } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { computeCycle, whyStuck } from "../src/sim/cycle";
import { computeForces, G, massOf } from "../src/sim/forces";
import { checkCycle } from "../src/sim/inverse";
import { csv, peak } from "../src/sim/results";
import { upgradeSketches } from "../src/sim/sketch";

const build = (id: string) => EXAMPLES.find((e) => e.id === id)!.build();
const top = (v: number[]) => Math.max(...v.map(Math.abs));

describe("forze", () => {
  it("doppio rullino senza stelo: si calcolano anche quando lavora il rullo opposto", () => {
    const d = build("camma-lineare-doppia"), stem = d.links.find((l) => l.points.includes(d.cams[0]!.point) && l.id !== d.cams[0]!.link)!;
    removeItems(d, new Set([stem.id]));
    for (const l of d.links) l.mass = 1;
    setLoad(d, d.cams[0]!.point, { mass: 2, fy: 100 });
    const c = computeCycle(d)!, f = computeForces(d, c)!;
    for (const v of [f.drivers[0]!.effort, f.cams[0]!.force]) expect(v.every(Number.isFinite)).toBe(true);
    // la spinta cambia segno, quindi il secondo rullo lavora davvero
    expect(Math.min(...f.cams[0]!.force)).toBeLessThan(0);
  });
  it.each([0, 0.5, 13.3])("parallelogramma: reazioni e coppia restano finite alle aste allineate, manovella a +%s°", (deg) => {
    const d = build("parallelogramma"), m = d.motors[0]!, O = d.points.find((p) => p.id === m.pivot)!;
    for (const l of d.links) l.mass = 1;
    // stesso meccanismo disegnato con la manovella più avanti: i campioni cadono altrove
    const c0 = computeCycle(d)!, s0 = c0.samples[Math.floor(deg)]!, s1 = c0.samples[Math.floor(deg) + 1]!, k = deg % 1;
    d.points.forEach((p) => { const i = 2 * c0.index.get(p.id)!; p.x = s0.q[i]! * (1 - k) + s1.q[i]! * k; p.y = s0.q[i + 1]! * (1 - k) + s1.q[i + 1]! * k; });
    expect(O.kind).toBe("ground");
    const c = computeCycle(d)!, f = computeForces(d, c)!;
    expect(c.closed).toBe(true);
    const weak = c.samples.filter((s) => s.weak).length;
    expect(weak).toBeGreaterThanOrEqual(12); expect(weak).toBeLessThan(18);
    for (const j of f.joints) expect(top(j.force)).toBeLessThan(250);
    // la coppia equilibra i pesi, quindi segue il coseno: nessun avvallamento
    const t = f.drivers[0]!.effort;
    for (let i = 1; i < t.length; i++) expect(Math.abs(t[i]! - t[i - 1]!)).toBeLessThan(0.05 * top(t));
  });
  it("nessun altro esempio ha posizioni con le aste allineate, a parte il parallelogramma", () => {
    for (const e of EXAMPLES) if (e.id !== "parallelogramma") expect([e.id, computeCycle(e.build())!.samples.filter((s) => s.weak).length]).toEqual([e.id, 0]);
  });
});

describe("masse dei corpi", () => {
  it("un punto lungo l'asta non cambia coppia e reazioni", () => {
    const run = (at?: number) => {
      const d = sliderCrank(40, 120, 0, 60), rod = d.links[1]!; d.motors[0]!.rpm = 300; rod.mass = 2;
      if (at !== undefined) { const [a, b] = rod.points.map((i) => d.points.find((p) => p.id === i)!); rod.points.push(addPoint(d, a!.x + (b!.x - a!.x) * at, a!.y + (b!.y - a!.y) * at, "free", true).id); }
      const f = computeForces(d, computeCycle(d)!)!;
      return [f.drivers[0]!.effort, f.joints[0]!.force, f.guides[0]!.force];
    };
    const ref = run();
    for (const at of [0.1, 0.5, 0.9]) run(at).forEach((v, k) => v.forEach((x, i) => expect(x).toBeCloseTo(ref[k]![i]!, 5)));
  });
  it("piastra triangolare che gira: peso nel baricentro e centrifuga, ovunque sia la base", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 300, 0), e = addPoint(d, 0, 150);
    addLink(d, [a.id, b.id, e.id]).mass = 3;
    d.motors.push({ id: "m1", pivot: a.id, link: "l1", rpm: 120 });
    const c = computeCycle(d)!, f = computeForces(d, c)!, w = 4 * Math.PI;
    c.samples.forEach((s, i) => {
      const cs = Math.cos(w * s.t), sn = Math.sin(w * s.t), gx = (0.1 * cs - 0.05 * sn), gy = 0.1 * sn + 0.05 * cs;
      expect(f.drivers[0]!.effort[i]).toBeCloseTo(3 * G * gx, 7);
      expect(f.joints[0]!.force[i]).toBeCloseTo(Math.hypot(3 * w * w * gx, 3 * w * w * gy - 3 * G), 6);
    });
  });
  it("piastra accelerata: coppia J·α con l'inerzia del rettangolo", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), l = addLink(d, [a.id, addPoint(d, 200, 0).id, addPoint(d, 200, 100).id, addPoint(d, 0, 100).id, addPoint(d, 90, 40, "free", true).id]);
    l.mass = 3; d.gravity = false;
    d.motors.push({ id: "m1", pivot: a.id, link: "l1", rpm: 0, swing: { angle: 90, program: defaultProgram() } });
    const c = computeCycle(d)!, f = computeForces(d, c)!, J = (3 * (0.2 ** 2 + 0.1 ** 2)) / 3, m = massOf(d, l);
    expect(m.r2).toBeGreaterThan(0);
    c.samples.forEach((s, i) => { const x = 2 * c.index.get(l.points[1]!)!, al = (s.q[x]! * s.a[x + 1]! - s.q[x + 1]! * s.a[x]!) / 200 ** 2; expect(f.drivers[0]!.effort[i]).toBeCloseTo(J * al, 6); });
  });
});

describe("durata e passo del ciclo", () => {
  it.each([5, 10, 30])("camma con una salita di %s°: il massimo dell'accelerazione è quello teorico entro l'1%", (deg) => {
    const d = build("camma"), k = d.cams[0]!, h = 10, w = (Math.abs(d.motors[0]!.rpm) * Math.PI) / 30, b = (deg * Math.PI) / 180;
    k.law = [{ deg, to: h, profile: "cycloidal" }, { deg: 180 - deg, to: h, profile: "cycloidal" }, { deg: 90, to: 0, profile: "cycloidal" }, { deg: 90, to: 0, profile: "cycloidal" }];
    const c = computeCycle(d)!, want = (2 * Math.PI * h * w * w) / (b * b) / 1000;
    expect(Math.abs(peak(c, k.point, "a").value / want - 1)).toBeLessThan(0.01);
  });
  const two = (a: number, b: number) => { const d = sliderCrank(40, 120, 0, a), n = d.motors.length; mergeDoc(d, sliderCrank(40, 120, 0, b), 400, 0); expect(d.motors.length).toBe(n + 1); d.motors[0]!.rpm = a; d.motors[n]!.rpm = b; return d; };
  it("due motori a 30 e 31 giri/min: il ciclo comune è un minuto", () => {
    const d = two(30, 31), c = computeCycle(d)!;
    expect(c.period).toBeCloseTo(60, 6); expect(c.closed).toBe(true); expect(checkCycle(d, c)).toEqual([]);
  });
  it("due motori che non tornano mai insieme: lo dice", () => {
    const d = two(30, 30.1234), c = computeCycle(d)!;
    expect(c.closed).toBe(false); expect(checkCycle(d, c).map((i) => i.text).join()).toMatch(/non tornano insieme/);
  });
  it("velocità molto diverse: lo dice", () => {
    const d = two(1, 1000), c = computeCycle(d);
    expect(c ? checkCycle(d, c).map((i) => i.text).join() : whyStuck(d).text).toMatch(/molto diverse|troppo diverse/);
  });
  it("un esempio qualsiasi non riceve avvisi sul ciclo", () => {
    for (const e of EXAMPLES) { const d = e.build(); expect([e.id, checkCycle(d, computeCycle(d)!)]).toEqual([e.id, []]); }
  });
});

describe("perché non parte", () => {
  it("due azionamenti sullo stesso corpo si ostacolano", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, 100, 0), l = addLink(d, [a.id, b.id]);
    d.motors.push({ id: "m1", pivot: a.id, link: l.id, rpm: 30 });
    const g = addPoint(d, 60, -80, "ground");
    d.cylinders.push({ id: "c1", name: "C1", a: g.id, b: b.id, stroke: 30, from: "in", program: { ...defaultProgram(), delay: 0 } });
    expect(computeCycle(d)).toBeNull();
    const w = whyStuck(d);
    expect(w.text).toMatch(/insieme si ostacolano/); expect(w.ids).toEqual(["m1", "c1"]);
  });
});

describe("varianti casuali degli esempi", () => {
  // stesso seme, stesse varianti: un errore si ripete e si può studiare
  it.each([1, 2, 3, 4])("nessun errore di calcolo e sempre una spiegazione, serie %s", (seed) => {
    let s = seed;
    const R = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), pick = <A,>(l: A[]) => l[Math.floor(R() * l.length)]!;
    for (let n = 0; n < 12; n++) {
      const e = pick(EXAMPLES), ops = [e.id];
      let d: MechDoc = e.build();
      if (R() < 0.3) { const f = pick(EXAMPLES); mergeDoc(d, f.build(), 300, 0); ops.push(`+${f.id}`); }
      for (let i = Math.floor(R() * 4); i > 0; i--) {
        const o = R();
        if (o < 0.4) { const x = pick([...d.points, ...d.links, ...d.motors, ...d.cylinders, ...d.cams, ...d.belts, ...d.shafts, ...d.slots, ...d.guides]); if (x) { removeItems(d, new Set([x.id])); ops.push(`senza ${x.id}`); } }
        else { const p = pick(d.points); if (p) { p.x += (R() - 0.5) * 60; p.y += (R() - 0.5) * 60; ops.push(`sposta ${p.name}`); } }
      }
      try {
        d = upgradeSketches(parseDoc(JSON.stringify(d)));
        const a = analyse(d);
        if (!a.ok) { expect(a.issues.length + d.points.length === 0 || a.issues.length > 0 || a.dof !== 0).toBe(true); continue; }
        const c = computeCycle(d, 3);
        if (!c) { expect(whyStuck(d).text.length).toBeGreaterThan(20); continue; }
        checkCycle(d, c);
        for (const l of d.links) l.mass = 1;
        const f = computeForces(d, c)!;
        expect(c.samples.every((x) => x.q.every(Number.isFinite) && x.v.every(Number.isFinite) && x.a.every(Number.isFinite))).toBe(true);
        expect(f.joints.every((j) => j.force.every(Number.isFinite))).toBe(true);
        csv(d, c);
      } catch (err) { throw new Error(`${ops.join(", ")}: ${(err as Error).message}`); }
    }
  }, 30000);
});
