import { describe, expect, it } from "vitest";
import { fourBar } from "../src/examples";
import { addBelt, addWheel, alignBelts, beltBar, beltNet, beltRun, leadFrom } from "../src/model/belts";
import { addLink, addPoint, emptyDoc, linkOf, type MBeltWheel, type MechDoc, mergeDoc, parseDoc, pointOf, removeItems, setLoad } from "../src/model/doc";
import { nameMotors } from "../src/model/motors";
import { isLoose } from "../src/model/chain";
import { isRoller, joinShaft, motorAt, setWheel, splitShaft } from "../src/model/shafts";
import { applyBelt } from "../src/sim/apply";
import { analyse } from "../src/sim/analysis";
import { beltTurns, computeCycle, type Cycle } from "../src/sim/cycle";
import { computeForces, driverTotals } from "../src/sim/forces";
import { crankAngle, csv } from "../src/sim/results";
import { addConstraint, beltHolds, beltShape, newDimension, setValue, turnBelt } from "../src/sim/sketch";

/** manovelle da 20 mm su cerniere a telaio, una per posizione; la prima ha il motore a 60 giri/min */
function cranks(at: [number, number][], rpm = 60) {
  const d = emptyDoc(), ground: string[] = [], links: string[] = [], tips: string[] = [];
  for (const [x, y] of at) {
    const o = addPoint(d, x, y, "ground"), p = addPoint(d, x + 20, y);
    ground.push(o.id); tips.push(p.id); links.push(addLink(d, [o.id, p.id]).id);
  }
  if (rpm) { d.motors.push({ id: "m1", pivot: ground[0]!, link: links[0]!, rpm }); nameMotors(d); }
  const wheel = (i: number, dia: number, more: Partial<MBeltWheel> = {}): MBeltWheel => ({ point: ground[i]!, link: links[i]!, d: dia, ...more });
  return { d, ground, links, tips, wheel };
}
const on = (d: MechDoc, link: string) => linkOf(d, link)!.shaft!;
const rpm = (d: MechDoc, link: string) => motorAt(d, link)?.rpm;
/** velocità angolare di un albero nel campione, rad/s */
const speed = (d: MechDoc, c: Cycle, link: string, i: number) => { const [o, p] = linkOf(d, link)!.points.map((id) => 2 * d.points.findIndex((x) => x.id === id)) as [number, number], s = c.samples[i]!; return ((s.q[p]! - s.q[o]!) * s.v[p + 1]! - (s.q[p + 1]! - s.q[o + 1]!) * s.v[p]!) / 400; };

describe("trasmissioni: rapporti", () => {
  it("il condotto prende il motore del primo centro e gira secondo i diametri; dal lato fuori gira al contrario", () => {
    const { d, links, wheel } = cranks([[0, 0], [100, 0], [50, 80]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40), wheel(2, 10)]);
    expect(links.map((l) => rpm(d, l))).toEqual([60, 30, 120]);
    expect(d.motors.map((m) => m.name)).toEqual(["M1", "M1", "M1"]);
    d.belts[0]!.wheels[1]!.out = true; alignBelts(d);
    expect(rpm(d, links[1]!)).toBe(-30);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1 });
  });
  it("il ciclo dura finché tutti gli alberi tornano alla partenza", () => {
    for (const [a, b, turns] of [[20, 40, 2], [20, 60, 3], [30, 20, 2], [21, 40, 40], [17, 43, 43]] as const) {
      const { d, links, wheel } = cranks([[0, 0], [100, 0]]);
      addBelt(d, [wheel(0, a), wheel(1, b)]);
      expect(beltTurns(d)?.turns).toBe(turns);
      const c = computeCycle(d)!;
      expect(c.period).toBeCloseTo(turns, 6);
      expect(c.closed).toBe(true);
      for (const i of [0, 40, 77]) expect(speed(d, c, links[1]!, i)).toBeCloseTo((2 * Math.PI * a) / b, 6);
      expect(analyse(d).issues.some((i) => /ciclo completo/.test(i.text))).toBe(turns > 16);
    }
  });
  it("con due stadi i rapporti si moltiplicano; un anello chiuso si rifiuta", () => {
    const { d, links, ground, wheel } = cranks([[0, 0], [100, 0], [200, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]); addBelt(d, [wheel(1, 20), wheel(2, 40)]);
    expect(links.map((l) => rpm(d, l))).toEqual([60, 30, 15]);
    expect(beltNet(d, on(d, links[0]!)).size).toBe(3);
    expect(beltBar(d, [{ point: ground[0]! }, { point: ground[2]! }])).toMatch(/anello/);
    expect(beltBar(d, [{ point: ground[0]! }], d.belts[0])).toMatch(/già nella/);
    expect(computeCycle(d)!.period).toBeCloseTo(4, 6);
    d.belts.push({ id: "t9", name: "T9", wheels: [wheel(0, 20), wheel(2, 20)] });
    expect(analyse(d).issues.find((i) => /anello/.test(i.text))?.level).toBe("error");
  });
  it("il motore del condotto lascia il posto e viene restituito", () => {
    const { d, links, wheel, ground } = cranks([[0, 0], [100, 0]]);
    d.motors.push({ id: "m2", pivot: ground[1]!, link: links[1]!, rpm: 100 }); nameMotors(d);
    expect(addBelt(d, [wheel(0, 20), wheel(1, 40)]).lost.map((m) => m.id)).toEqual(["m2"]);
    expect(links.map((l) => rpm(d, l))).toEqual([60, 30]);
  });
  it("cambiare la motrice non cambia le velocità; togliere la trasmissione lascia a ognuno la sua", () => {
    const { d, links, wheel } = cranks([[0, 0], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    leadFrom(d, on(d, links[1]!));
    expect(links.map((l) => rpm(d, l))).toEqual([60, 30]);
    expect(motorAt(d, links[1]!)!.belt).toBeUndefined();
    expect(motorAt(d, links[0]!)!.belt).toBe("t1");
    removeItems(d, new Set(["t1"])); alignBelts(d);
    expect(links.map((l) => rpm(d, l))).toEqual([60, 30]);
    expect(d.motors.every((m) => !m.belt && m.ratio === undefined)).toBe(true);
    expect(new Set(d.motors.map((m) => m.name)).size).toBe(2);
  });
  it("oscillazione e moto a posizioni si moltiplicano; il moto si ripete finché tutti chiudono", () => {
    const { d, links, wheel } = cranks([[0, 0], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    Object.assign(motorAt(d, links[0]!)!, { law: [{ to: 180, time: 1, profile: "poly5" }, { to: 180, time: 1, profile: "linear" }, { to: 360, time: 1, profile: "poly5" }] });
    alignBelts(d);
    expect(motorAt(d, links[1]!)!.law!.map((s) => s.to)).toEqual([90, 90, 180]);
    expect(computeCycle(d)!.period).toBeCloseTo(6, 6);
    expect(analyse(d).issues.filter((i) => i.level === "error")).toEqual([]);
  });
  it("senza motore si segnala", () => {
    const { d, wheel } = cranks([[0, 0], [100, 0]], 0);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    expect(analyse(d).issues.some((i) => /non ha niente che la muova/.test(i.text))).toBe(true);
  });
});

describe("trasmissioni: forze", () => {
  it("la potenza del motore è la somma di quelle degli alberi", () => {
    const { d, tips, wheel, links } = cranks([[0, 0], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40, { out: true })]);
    tips.forEach((p, i) => setLoad(d, p, { fx: 10 * (i + 1), fy: -30, mass: i + 1 }));
    const c = computeCycle(d)!, F = computeForces(d, c)!, t = driverTotals(d, F);
    expect(t).toHaveLength(1);
    expect(F.drivers).toHaveLength(1);
    // la potenza che ogni albero chiede si ricava dai carichi, senza passare dai vincoli
    const need = (p: string, i: number) => { const l = d.loads.find((x) => x.point === p)!, k = 2 * c.index.get(p)!, { v, a } = c.samples[i]!, g = d.gravity ? 9.80665 : 0; return -((l.fx - (l.mass * a[k]!) / 1000) * v[k]! + (l.fy - (l.mass * a[k + 1]!) / 1000 - l.mass * g) * v[k + 1]!) / 1000; };
    for (let i = 0; i < c.samples.length; i += 17) {
      const P = need(tips[0]!, i) + need(tips[1]!, i);
      expect(t[0]!.power[i]!).toBeCloseTo(P, 6);
      expect(t[0]!.effort[i]! * speed(d, c, links[0]!, i)).toBeCloseTo(P, 6);
    }
  });
});

describe("trasmissioni: percorso", () => {
  const run = (at: [number, number][], w: [number, boolean?][]) => { const { d, wheel } = cranks(at); addBelt(d, w.map(([dia, out], i) => wheel(i, dia, out ? { out: true } : {}))); return beltRun(d, d.belts[0]!); };
  it("lunghezza e avvolgimento di due pulegge coincidono con le formule note", () => {
    const r = run([[0, 0], [100, 0]], [[20], [40]]);
    if (typeof r === "string") throw new Error(r);
    const a = Math.asin(10 / 100);
    expect(r.length).toBeCloseTo(2 * 100 * Math.cos(a) + Math.PI * 30 + 2 * a * 10, 9);
    expect(r.stops.map((s) => s.wrap).sort()).toEqual([Math.PI - 2 * a, Math.PI + 2 * a].map((x) => expect.closeTo(x, 9)));
  });
  it("incrociata, le due pulegge avvolgono lo stesso angolo", () => {
    const r = run([[0, 0], [100, 0]], [[20], [40, true]]);
    if (typeof r === "string") throw new Error(r);
    const a = Math.asin(30 / 100);
    expect(r.length).toBeCloseTo(2 * 100 * Math.cos(a) + 30 * (Math.PI + 2 * a), 9);
  });
  it("un tenditore esterno allunga la cinghia e gira al contrario", () => {
    const two = run([[0, 0], [100, 0]], [[40], [40]]), three = run([[0, 0], [100, 0], [50, 25]], [[40], [40], [16, true]]);
    if (typeof two === "string" || typeof three === "string") throw new Error(`${two} ${three}`);
    expect(three.length).toBeGreaterThan(two.length);
    expect(three.stops.map((s) => s.side)).toContain(-1);
  });
  it("spiega perché la cinghia non passa", () => {
    expect(run([[0, 0], [30, 0]], [[40], [40]])).toMatch(/si toccano/);
    expect(run([[0, 0], [100, 0], [50, 60]], [[40], [40], [16, true]])).toMatch(/non può premere/);
    expect(run([[0, 0], [200, 0], [100, 170], [100, 60]], [[40], [40], [40], [16]])).toMatch(/non arriva a toccare/);
    expect(run([[0, 0], [100, 0], [50, 60]], [[40], [40, true], [16, true]])).toMatch(/almeno due/);
  });
});

describe("trasmissioni: disegno", () => {
  it("salva e rilegge; i progetti senza trasmissioni restano uguali", () => {
    const { d, wheel } = cranks([[0, 0], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40, { out: true })]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    const { belts: _, ...old } = fourBar(40, 120, 80, 100);
    expect(parseDoc(JSON.stringify(old)).belts).toEqual([]);
  });
  it("una copia ha la sua trasmissione; copiato da solo, il condotto tiene la velocità", () => {
    const { d, wheel } = cranks([[0, 0], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    const src = structuredClone(d);
    mergeDoc(d, src, 0, 200);
    expect(d.belts.map((b) => b.name)).toEqual(["T1", "T2"]);
    expect(d.motors.map((m) => m.rpm).sort((a, b) => a - b)).toEqual([30, 30, 60, 60]);
    expect(analyse(d).issues.filter((i) => i.level === "error")).toEqual([]);
    const one = structuredClone(src);
    one.belts = []; one.points = one.points.slice(2); one.links = one.links.slice(1); one.motors = one.motors.slice(1);
    const to = emptyDoc();
    mergeDoc(to, one, 0, 0);
    expect(to.motors).toMatchObject([{ rpm: 30 }]);
    expect(to.motors[0]!.belt).toBeUndefined();
  });
  it("tolto un elemento calettato la puleggia resta sull'albero; tolti tutti la trasmissione arriva fino all'albero vuoto", () => {
    const { d, wheel, links, ground } = cranks([[0, 0], [100, 0]]);
    const p = addPoint(d, 100, 30), l = addLink(d, [ground[1]!, p.id]).id;
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    expect(joinShaft(d, l, links[1]!)).toBeNull();
    removeItems(d, new Set([links[1]!])); alignBelts(d);
    expect(d.belts[0]!.wheels[1]!.link).toBe(l);
    expect(rpm(d, l)).toBe(30);
    removeItems(d, new Set([l])); alignBelts(d);
    const w = d.belts[0]!.wheels[1]!;
    expect(w).toEqual({ point: ground[1], d: 40, shaft: d.shafts.find((s) => s.at === ground[1])!.id });
    expect(pointOf(d, ground[1]!)).toBeTruthy();
    expect(d.motors).toMatchObject([{ id: "m1" }, { belt: "t1", rpm: 30, link: "" }]);
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true });
    // reso folle resta sul suo albero, che la trasmissione non muove più
    const own = w.shaft;
    setWheel(d, w, null); alignBelts(d);
    expect(d.belts[0]!.wheels[1]).toEqual({ point: ground[1], d: 40, shaft: own, idle: true });
    expect([d.motors.length, d.shafts.length, isRoller(d, own!), isLoose(d, own!)]).toEqual([1, 2, true, true]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("il moto passa da un albero intermedio senza elementi", () => {
    const { d, wheel, links, ground } = cranks([[0, 0], [100, 0], [200, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]); addBelt(d, [wheel(1, 20), wheel(2, 40)]);
    removeItems(d, new Set([links[1]!])); alignBelts(d);
    expect(d.shafts.map((s) => s.at)).toEqual(ground);
    expect(rpm(d, links[2]!)).toBe(15);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("staccando dall'albero l'elemento con la puleggia, la puleggia resta sull'albero", () => {
    const { d, wheel, links, ground } = cranks([[0, 0], [100, 0]]);
    const l = addLink(d, [ground[1]!, addPoint(d, 100, 30).id]).id;
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    joinShaft(d, l, links[1]!); alignBelts(d);
    splitShaft(d, links[1]!); alignBelts(d);
    expect([rpm(d, l), rpm(d, links[1]!)]).toEqual([30, undefined]);
  });
  it("due trasmissioni sullo stesso centro vuoto stanno su un albero solo, e il moto passa", () => {
    const { d, wheel, links } = cranks([[0, 0], [200, 0]]), mid = addPoint(d, 100, 0, "ground").id;
    addBelt(d, [wheel(0, 20), { point: mid, d: 40 }]);
    expect(d.belts[0]!.wheels[1]!.idle).toBe(true);
    addBelt(d, [{ point: mid, d: 20 }, wheel(1, 40)]);
    expect(d.shafts.filter((s) => s.at === mid)).toHaveLength(1);
    expect(d.belts[0]!.wheels[1]!.idle).toBeUndefined();
    expect(rpm(d, links[1]!)).toBe(15);
  });
  it("un rinvio di un file di prima riceve il suo albero folle; eliminato l'albero ne ha uno nuovo", () => {
    const { d, wheel } = cranks([[0, 0], [100, 0], [50, 90]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    const o = addPoint(d, 50, -90, "ground");
    addWheel(d, "t1", { point: o.id, d: 10 });
    const old = structuredClone(d), w = old.belts[0]!.wheels[2]!, was = w.shaft;
    delete w.shaft; old.shafts = old.shafts.filter((s) => s.id !== was);
    const now = parseDoc(JSON.stringify(old)), x = now.belts[0]!.wheels[2]!;
    expect([x.idle, isRoller(now, x.shaft!)]).toEqual([true, true]);
    removeItems(now, new Set([x.shaft!])); alignBelts(now);
    expect(isRoller(now, now.belts[0]!.wheels[2]!.shaft!)).toBe(true);
  });
  it("un centro aggiunto entra nella stessa trasmissione, anche vuoto", () => {
    const { d, wheel, links } = cranks([[0, 0], [100, 0], [50, 90]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)]);
    addWheel(d, "t1", wheel(2, 20));
    const o = addPoint(d, 50, -90, "ground");
    addWheel(d, "t1", { point: o.id, d: 10 });
    expect(rpm(d, links[2]!)).toBe(60);
    expect(d.motors).toHaveLength(3);
    // il rullo ha un albero folle; un'asta messa lì prende il moto
    expect(d.belts[0]!.wheels[3]).toMatchObject({ idle: true, shaft: d.shafts.find((s) => s.at === o.id)!.id });
    const l = addLink(d, [o.id, addPoint(d, 70, -90).id]).id;
    alignBelts(d);
    expect(rpm(d, l)).toBe(120);
    expect(linkOf(d, l)).toBeTruthy();
  });
});

describe("trasmissioni: Editor", () => {
  /** quadrilatero e, sulla cerniera del bilanciere, niente trasmissione; una manovella a parte la riceve */
  const setup = () => { const c = cranks([[0, 0], [100, 0]]); addBelt(c.d, [c.wheel(0, 20), c.wheel(1, 40)]); return c; };
  it("la quota dell'interasse sposta la cerniera e quello che c'è montato", () => {
    const { d, ground, tips } = setup();
    let s = beltShape(d, d.belts[0]!);
    const r = addConstraint(s, newDimension(s, ground[0]!, ground[1]!)!);
    if (!r.ok) throw new Error(r.why);
    s = setValue(r.shape, r.id, 150)!;
    const out = applyBelt(d, "t1", s);
    if (typeof out === "string") throw new Error(out);
    expect(pointOf(out.doc, ground[1]!)).toMatchObject({ x: 150, y: 0 });
    expect(pointOf(out.doc, tips[1]!)!.x).toBeCloseTo(170, 6);
    expect(beltHolds(out.doc, out.doc.belts[0]!)).toBe(true);
    pointOf(out.doc, ground[1]!)!.x = 160;
    expect(beltHolds(out.doc, out.doc.belts[0]!)).toBe(false);
  });
  it("rifiuta una posizione in cui il meccanismo non si chiude, e una cerniera ferma", () => {
    const d = fourBar(40, 120, 80, 100), D = d.points.find((p) => p.kind === "ground" && p.x === 100)!, o = addPoint(d, 0, -100, "ground");
    addBelt(d, [{ point: o.id, d: 20 }, { point: D.id, d: 20 }]);
    const s = beltShape(d, d.belts[0]!);
    s.points[1]!.x = 400;
    expect(applyBelt(d, "t1", s)).toMatch(/non si chiude/);
    s.points[1]!.x = 105; D.locked = true;
    expect(applyBelt(d, "t1", s)).toMatch(/Fisso/);
  });
  it("un centro nuovo su un albero con un motore ne prende il posto, e lo dice", () => {
    const { d, links } = setup(), g = addPoint(d, 50, 80, "ground"), l = addLink(d, [g.id, addPoint(d, 60, 80).id]).id;
    d.motors.push({ id: "m9", name: "M9", pivot: g.id, link: l, rpm: 5 });
    const s = beltShape(d, d.belts[0]!);
    s.points.push({ id: g.id, name: g.name, x: 50, y: 80, d: 10 });
    const out = applyBelt(d, "t1", s);
    if (typeof out === "string") throw new Error(out);
    expect(out.lost.map((m) => m.name)).toEqual(["M9"]);
    expect([rpm(out.doc, links[0]!), rpm(out.doc, l)]).toEqual([60, 120]);
  });
  it("ruotando o specchiando tutto, quote e vincoli seguono", () => {
    for (const fn of [(p: { x: number; y: number }) => ({ x: p.y, y: -p.x }), (p: { x: number; y: number }) => ({ x: -p.x, y: p.y })]) {
      const { d, ground } = cranks([[0, 0], [100, 30]]), b = addBelt(d, [{ point: ground[0]!, d: 20 }, { point: ground[1]!, d: 20 }]).belt;
      let s = beltShape(d, b);
      for (const axis of ["x", "y"] as const) { const r = addConstraint(s, newDimension(s, ground[0]!, ground[1]!, axis)!); if (!r.ok) throw new Error(r.why); s = r.shape; }
      b.sketch = s.sketch;
      for (const p of d.points) Object.assign(p, fn(p));
      expect(turnBelt(d, b, fn)).toBe(0);
      expect(b.sketch.cons.map((c) => c.value).sort()).toEqual([100, 30]);
      expect(beltHolds(d, b)).toBe(true);
    }
  });
});

describe("motore su un albero che porta solo la puleggia", () => {
  it("muove la manovella dall'altra parte della cinghia, e il suo angolo parte da zero", () => {
    const P = (id: string, x: number, y: number, kind = "free") => ({ id, name: id, x, y, kind, trace: false });
    for (const rpm of [30, -30]) {
      const d = parseDoc(JSON.stringify({ format: "motiontrack", version: 2, name: "Albero vuoto", points: [P("p1", 0, 0, "ground"), P("p2", 0, 40), P("p3", 200, 0, "ground")], shafts: [{ id: "h1", name: "AL1", at: "p1" }, { id: "h2", name: "AL2", at: "p3" }],
        links: [{ id: "l1", name: "1", points: ["p1", "p2"], shaft: "h1" }], motors: [{ id: "m1", name: "M1", shaft: "h2", pivot: "p3", link: "", rpm }],
        belts: [{ id: "t1", name: "T1", wheels: [{ point: "p3", d: 50, shaft: "h2" }, { point: "p1", d: 50, shaft: "h1", link: "l1" }] }], guides: [], slots: [], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: false, variants: [] }));
      expect(d.motors.find((m) => m.id === "m1")!.link).toBe("");
      expect(analyse(d)).toMatchObject({ ok: true, dof: 1, drivers: 1 });
      const c = computeCycle(d)!;
      expect(crankAngle(d, 0)).toBe(0);
      expect(crankAngle(d, 90)).toBeCloseTo(rpm > 0 ? 90 : 270, 9);
      expect(csv(d, c).split("\n")[1]).toMatch(/^0,0000;0,0000;/);
    }
  });
});
