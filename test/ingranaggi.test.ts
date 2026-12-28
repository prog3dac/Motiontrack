import { describe, expect, it } from "vitest";
import { addBelt, addWheel, alignBelts, beltRun } from "../src/model/belts";
import { addLink, addPoint, emptyDoc, linkOf, type MBeltWheel, type MechDoc, mergeDoc, parseDoc, pointOf, removeItems, setLoad } from "../src/model/doc";
import { orbit } from "../src/model/gears";
import { nameMotors } from "../src/model/motors";
import { motorAt } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { applyBelt, applyGears, applyMount, type Moved } from "../src/sim/apply";
import { computeCycle } from "../src/sim/cycle";
import { computeForces, driverTotals } from "../src/sim/forces";
import { addConstraint, beltHolds, beltShape, freedom, meshShape, newDimension, solveShape, turnBelt } from "../src/sim/sketch";

/** manovelle da 20 mm su cerniere a telaio; la prima ha il motore a 60 giri/min. `null` è un centro vuoto */
function shafts(at: [number, number, null?][]) {
  const d = emptyDoc(), ground: string[] = [], links: (string | undefined)[] = [];
  for (const [x, y, bare] of at) {
    const o = addPoint(d, x, y, "ground");
    ground.push(o.id); links.push(bare === null ? undefined : addLink(d, [o.id, addPoint(d, x + 20, y).id]).id);
  }
  d.motors.push({ id: "m1", pivot: ground[0]!, link: links[0]!, rpm: 60 }); nameMotors(d);
  const wheel = (i: number, z: number, more: Partial<MBeltWheel> = {}): MBeltWheel => ({ point: ground[i]!, ...(links[i] ? { link: links[i]! } : {}), d: 0, z, ...more });
  return { d, ground, links: links as string[], wheel };
}
const rpm = (d: MechDoc, link: string) => motorAt(d, link)?.rpm, errors = (d: MechDoc) => analyse(d).issues.filter((i) => i.level === "error").map((i) => i.text);
const ok = (r: Moved | string): Moved => { if (typeof r === "string") throw new Error(r); return r; };
const teeth = (i: number, z: number) => (b: { wheels: MBeltWheel[] }) => { b.wheels[i]!.z = z; };

describe("ingranaggi: rapporti", () => {
  it("due ruote esterne girano al contrario; un rinvio in mezzo rimette il verso e non cambia il rapporto", () => {
    const a = shafts([[0, 0], [60, 0]]);
    addBelt(a.d, [a.wheel(0, 20), a.wheel(1, 40)], 2);
    expect(a.links.map((l) => rpm(a.d, l))).toEqual([60, -30]);
    expect(errors(a.d)).toEqual([]);
    expect(computeCycle(a.d)!.period).toBeCloseTo(2, 9);
    const b = shafts([[0, 0], [40, 0, null], [100, 0]]);
    addBelt(b.d, [b.wheel(0, 20), b.wheel(1, 20), b.wheel(2, 40)], 2);
    expect(rpm(b.d, b.links[2]!)).toBe(30);
    expect(errors(b.d)).toEqual([]);
  });
  it("con una corona interna il verso resta quello del pignone", () => {
    const { d, links, wheel } = shafts([[0, 0], [40, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 60, { ring: true })], 2);
    expect(rpm(d, links[1]!)).toBeCloseTo(20, 12);
    expect(errors(d)).toEqual([]);
  });
  it("cinghia e ingranaggi in cascata moltiplicano i rapporti", () => {
    const { d, links, wheel } = shafts([[0, 0], [60, 0], [200, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    addBelt(d, [{ point: d.belts[0]!.wheels[1]!.point, link: links[1]!, d: 20 }, { point: d.motors[0]!.pivot && wheel(2, 1).point, link: links[2]!, d: 60 }]);
    expect(rpm(d, links[2]!)).toBeCloseTo(-10, 12);
    expect(errors(d)).toEqual([]);
  });
  it("la coppia del motore è la sua più quella del condotto, per il rapporto", () => {
    const { d, links, wheel } = shafts([[0, 0], [60, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    d.points.filter((p) => p.kind === "free").forEach((p) => setLoad(d, p.id, { fy: -50 }));
    const c = computeCycle(d)!, F = computeForces(d, c)!, t = driverTotals(d, F)[0]!;
    // coppia che serve a reggere il carico di un albero: 50 N per lo scostamento orizzontale della punta
    const of = (l: string, i: number) => { const [o, p] = linkOf(d, l)!.points.map((id) => 2 * c.index.get(id)!) as [number, number], q = c.samples[i]!.q; return (50 * (q[p]! - q[o]!)) / 1000; };
    for (let i = 0; i < c.samples.length; i += 31) expect(t.effort[i]!).toBeCloseTo(of(links[0]!, i) - of(links[1]!, i) / 2, 6);
  });
});

describe("ingranaggi: interassi", () => {
  it("cambiando i denti si sposta la ruota condotta con quello che c'è montato", () => {
    const { d, ground, links, wheel } = shafts([[0, 0], [36, 48]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    const r = ok(applyGears(d, "t1", teeth(1, 70)));
    expect(pointOf(r.doc, ground[1]!)).toMatchObject({ x: 54, y: 72 });
    expect(pointOf(r.doc, r.doc.links[1]!.points[1]!)!.x).toBeCloseTo(74, 6);
    expect(r.moved).toEqual([{ name: "C", by: expect.closeTo(30, 6) }]);
    expect(rpm(r.doc, links[1]!)).toBeCloseTo(-120 / 7, 9);
    expect(errors(r.doc)).toEqual([]);
  });
  it("si sposta prima il rinvio, anche se è allineato; se non basta la ruota dopo", () => {
    const { d, ground, wheel } = shafts([[0, 0], [40, 0, null], [100, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 20), wheel(2, 40)], 2);
    const r = ok(applyGears(d, "t1", teeth(1, 30)));
    expect(r.moved).toHaveLength(1);
    expect(pointOf(r.doc, ground[2]!)).toMatchObject({ x: 100, y: 0 });
    expect(errors(r.doc)).toEqual([]);
    const s = ok(applyGears(d, "t1", teeth(1, 10)));
    expect(pointOf(s.doc, ground[0]!)).toMatchObject({ x: 0, y: 0 });
    expect(pointOf(s.doc, ground[2]!)!.x).toBeCloseTo(80, 6);
    expect(errors(s.doc)).toEqual([]);
  });
  it("gli stadi successivi seguono", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0], [60, 60]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2); addBelt(d, [wheel(1, 20), wheel(2, 40)], 2);
    const r = ok(applyGears(d, "t1", teeth(1, 50)));
    expect(pointOf(r.doc, ground[2]!)).toMatchObject({ x: 70, y: 60 });
    expect(errors(r.doc)).toEqual([]);
  });
  it("Fisso comanda: si sposta l'altra ruota, e con due ferme il messaggio dice quale interasse serve", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    pointOf(d, ground[1]!)!.locked = true;
    expect(pointOf(ok(applyGears(d, "t1", teeth(1, 50))).doc, ground[0]!)!.x).toBeCloseTo(-10, 6);
    pointOf(d, ground[0]!)!.locked = true;
    expect(applyGears(d, "t1", teeth(1, 50))).toMatch(/interasse tra A e C è 70 mm.*Fisso a 60 mm/);
    expect(ok(applyGears(d, "t1", (b) => { b.wheels[0]!.z = 30; b.wheels[1]!.z = 30; })).moved).toEqual([]);
  });
  it("la corona cambia l'interasse e non i denti; se ne ha meno della vicina non si può", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    const r = ok(applyGears(d, "t1", (b) => { b.wheels[1]!.ring = true; }));
    expect(r.doc.belts[0]!.wheels.map((w) => w.z)).toEqual([20, 40]);
    expect(pointOf(r.doc, ground[1]!)!.x).toBeCloseTo(20, 6);
    expect(applyGears(d, "t1", (b) => { b.wheels[0]!.ring = true; })).toMatch(/^La corona interna in A deve avere più denti della ruota in C, che ne ha 40/);
  });
  it("segnala corone impossibili, ruote staccate e ruote che si toccano senza ingranare", () => {
    const run = (at: [number, number][], w: [number, boolean?][]) => { const s = shafts(at); addBelt(s.d, w.map(([z, ring], i) => s.wheel(i, z, ring ? { ring: true } : {})), 2); return beltRun(s.d, s.d.belts[0]!); };
    expect(run([[0, 0], [70, 0]], [[20], [40]])).toMatch(/non sono a contatto.*60 mm/);
    expect(run([[0, 0], [10, 0]], [[20], [10, true]])).toMatch(/più denti/);
    expect(run([[0, 0], [10, 0]], [[20, true], [30, true]])).toMatch(/due corone/);
    expect(run([[0, 0], [40, 0], [20, Math.sqrt(1200)]], [[20], [20], [20]])).toMatch(/A e E si toccano/);
  });
  it("trascinando una ruota gira attorno a quella vicina", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    expect(orbit(d, new Set([ground[1]!]), () => ({ x: 0, y: 90 }))!.dy).toBeCloseTo(-30, 9);
    expect(orbit(d, new Set(ground), () => ({ x: 0, y: 90 }))).toBeNull();
  });
});

describe("ingranaggi: disegno ed Editor", () => {
  const train = () => { const s = shafts([[0, 0], [40, 0], [100, 0]]); addBelt(s.d, [s.wheel(0, 20), s.wheel(1, 20), s.wheel(2, 40)], 2); return s; };
  it("salva, rilegge e copia; un modulo o un numero di denti rovinato si corregge", () => {
    const { d } = train();
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
    mergeDoc(d, structuredClone(d), 0, 300);
    expect(d.belts.map((b) => [b.name, b.module])).toEqual([["T1", 2], ["T2", 2]]);
    expect(errors(d)).toEqual([]);
    const raw = JSON.parse(JSON.stringify(train().d)); delete raw.belts[0].wheels[1].z;
    expect(parseDoc(JSON.stringify(raw)).belts[0]!.wheels[1]).toMatchObject({ z: 20, d: 40, out: true });
  });
  it("tolta la ruota in mezzo il treno si interrompe; tolta l'ultima resta il resto", () => {
    const a = train(), b = train();
    removeItems(a.d, new Set([a.ground[1]!, a.links[1]!])); alignBelts(a.d);
    expect(a.d.belts).toEqual([]);
    expect(rpm(a.d, a.links[2]!)).toBe(30);
    removeItems(b.d, new Set([b.ground[2]!, b.links[2]!])); alignBelts(b.d);
    expect(b.d.belts[0]!.wheels).toHaveLength(2);
  });
  it("una ruota aggiunta ingrana con l'ultima", () => {
    const { d, links, wheel } = shafts([[0, 0], [60, 0], [150, 0]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    addWheel(d, "t1", wheel(2, 50));
    expect(rpm(d, links[2]!)).toBeCloseTo(24, 12);
    expect(errors(d)).toEqual([]);
  });
  it("nell'Editor l'interasse è già determinato: resta la direzione", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0]]), b = addBelt(d, [wheel(0, 20), wheel(1, 40)], 2).belt, s = beltShape(d, b);
    expect(freedom(s)).toMatchObject({ dof: 0, turns: true });
    expect(addConstraint(s, newDimension(s, ground[0]!, ground[1]!)!)).toEqual({ ok: false, why: "redundant" });
    const p = solveShape(s, new Map([[ground[1]!, { x: 0, y: 100 }]]))!.points[1]!;
    expect([p.x, p.y]).toEqual([expect.closeTo(0, 6), expect.closeTo(60, 6)]);
    s.points[1]!.z = 60;
    const r = ok(applyBelt(d, "t1", meshShape(s)!));
    expect(pointOf(r.doc, ground[1]!)!.x).toBeCloseTo(80, 6);
    expect(r.doc.belts[0]!.wheels[1]).toMatchObject({ z: 60, d: 120 });
    expect(errors(r.doc)).toEqual([]);
  });
  it("una quota tra i centri resta rispettata quando cambiano i denti", () => {
    const { d, ground, wheel } = shafts([[0, 0], [48, 36]]), b = addBelt(d, [wheel(0, 20), wheel(1, 40)], 2).belt, s = beltShape(d, b), r = addConstraint(s, newDimension(s, ground[0]!, ground[1]!, "y")!);
    if (!r.ok) throw new Error(r.why);
    b.sketch = r.shape.sketch;
    const n = ok(applyGears(d, "t1", teeth(1, 50))).doc, p = pointOf(n, ground[1]!)!;
    expect(p.y).toBeCloseTo(36, 6);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(70, 6);
    expect(beltHolds(n, n.belts[0]!)).toBe(true);
    const turn = (q: { x: number; y: number }) => ({ x: q.y, y: -q.x });
    for (const q of n.points) Object.assign(q, turn(q));
    expect(turnBelt(n, n.belts[0]!, turn)).toBe(0);
    expect(beltHolds(n, n.belts[0]!)).toBe(true);
  });
});

describe("ruote montate su un altro albero", () => {
  /** treno A–C e un terzo supporto E con la sua manovella */
  const three = (locked = false) => { const s = shafts([[0, 0], [60, 0], [200, 100]]); addBelt(s.d, [s.wheel(0, 20), s.wheel(1, 40)], 2); if (locked) pointOf(s.d, s.ground[2]!)!.locked = true; return s; };
  it("l'albero scelto resta dov'è, la ruota vicina va a contatto e il supporto di prima resta con il suo albero", () => {
    const { d, ground, links } = three(true), to = linkOf(d, links[2]!)!.shaft!, r = ok(applyMount(d, "t1", ground[1]!, to)), at = (i: number) => pointOf(r.doc, ground[i]!)!;
    expect(r.doc.belts[0]!.wheels[1]).toMatchObject({ point: ground[2], shaft: to, z: 40 });
    expect(at(2)).toMatchObject({ x: 200, y: 100 });
    expect(Math.hypot(at(0).x - 200, at(0).y - 100)).toBeCloseTo(60, 6);
    expect(at(1)).toMatchObject({ x: 60, y: 0, kind: "ground" });
    expect(rpm(r.doc, links[2]!)).toBeCloseTo(-30, 9);
    expect(d.belts[0]!.wheels[1]!.point).toBe(ground[1]);
  });
  it("con la vicina ferma si sposta l'albero scelto; ferme tutte e due si rifiuta con l'interasse", () => {
    const a = three(); pointOf(a.d, a.ground[0]!)!.locked = true;
    const to = linkOf(a.d, a.links[2]!)!.shaft!, p = pointOf(ok(applyMount(a.d, "t1", a.ground[1]!, to)).doc, a.ground[2]!)!;
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(60, 6);
    pointOf(a.d, a.ground[2]!)!.locked = true;
    expect(applyMount(a.d, "t1", a.ground[1]!, to)).toMatch(/interasse tra A e E è 60 mm/);
  });
  it("non si può su un centro della stessa trasmissione, né chiudendo un anello", () => {
    const { d, ground, links, wheel } = three();
    expect(applyMount(d, "t1", ground[1]!, linkOf(d, links[0]!)!.shaft!)).toMatch(/già nella trasmissione/);
    addBelt(d, [{ ...wheel(0, 1), d: 20 }, { ...wheel(2, 1), d: 20 }]);
    expect(applyMount(d, "t1", ground[1]!, linkOf(d, links[2]!)!.shaft!)).toMatch(/anello chiuso/);
  });
  it("una puleggia cambia supporto senza spostare niente; su un supporto vuoto nasce il suo albero", () => {
    const { d, ground, links } = shafts([[0, 0], [100, 0], [0, 100], [100, 100, null]]);
    addBelt(d, [{ point: ground[0]!, link: links[0]!, d: 20 }, { point: ground[1]!, link: links[1]!, d: 40 }]);
    const r = ok(applyMount(d, "t1", ground[1]!, linkOf(d, links[2]!)!.shaft!)), at = (x: MechDoc) => x.points.map((p) => [p.x, p.y]);
    expect(r.moved).toEqual([]); expect(at(r.doc)).toEqual(at(d));
    expect(rpm(r.doc, links[2]!)).toBe(30);
    const s = ok(applyMount(d, "t1", ground[1]!, ground[3]!)).doc, w = s.belts[0]!.wheels[1]!;
    expect(s.shafts.find((h) => h.id === w.shaft)!.at).toBe(ground[3]);
  });
  it("eliminata la trasmissione restano supporti e alberi, anche vuoti", () => {
    const { d, ground, wheel } = shafts([[0, 0], [60, 0, null]]);
    addBelt(d, [wheel(0, 20), wheel(1, 40)], 2);
    const n = d.shafts.length;
    removeItems(d, new Set(["t1"])); alignBelts(d);
    expect(d.shafts).toHaveLength(n);
    expect(d.shafts.some((s) => s.at === ground[1])).toBe(true);
  });
});
