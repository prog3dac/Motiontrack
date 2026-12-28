/** Meccanismi pronti: gli stessi della sezione «Meccanismi» e del menu Esempi. */
import { addCam, addCamBody, addCylinder, addMotion, addSlide, defaultLaw, defaultSteps, retagCylinder, addSlot, addGroundGuide, addLink, addPoint, emptyDoc, type MCam, type MCylinder, newId, putInSlot, setLoad, type MechDoc, type MPoint } from "./model/doc";
import { addBelt } from "./model/belts";
import { nextMotorName } from "./model/motors";
import { alignShafts } from "./model/shafts";

type XY = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const polar = (o: XY, r: number, deg: number): XY => [o[0] + r * Math.cos(rad(deg)), o[1] + r * Math.sin(rad(deg))];

/** intersezione di due circonferenze; `side` = +1 a sinistra della retta a → b, −1 a destra */
export function meet(a: XY, ra: number, b: XY, rb: number, side: 1 | -1): XY {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
  const u = (d * d + ra * ra - rb * rb) / (2 * d), h2 = ra * ra - u * u;
  if (h2 < 0) throw new Error("le circonferenze non si incontrano");
  const h = side * Math.sqrt(h2);
  return [a[0] + (u * dx - h * dy) / d, a[1] + (u * dy + h * dx) / d];
}

/** costruttore: punti, aste, guide e motori con meno parole */
class Mech {
  doc: MechDoc;
  constructor(name: string) { this.doc = emptyDoc(name); }
  ground(p: XY) { return addPoint(this.doc, p[0], p[1], "ground"); }
  point(p: XY, trace = false) { return addPoint(this.doc, p[0], p[1], "free", trace); }
  link(...pts: MPoint[]) { return addLink(this.doc, pts.map((p) => p.id)); }
  slide(p: MPoint, angle = 0) { addGroundGuide(this.doc, p.id, angle); }
  slot(p: MPoint, link: { id: string }, a: MPoint, b: MPoint) {
    this.doc.guides.push({ id: newId(this.doc, "g"), point: p.id, on: { type: "link", link: link.id, a: a.id, b: b.id } });
  }
  motor(p: MPoint, link: { id: string }, rpm = 30) { this.doc.motors.push({ id: newId(this.doc, "m"), name: nextMotorName(this.doc), pivot: p.id, link: link.id, rpm }); }
}

export function sliderCrank(crank = 40, rod = 120, offset = 0, deg = 60, name = "Biella-manovella"): MechDoc {
  const m = new Mech(name);
  const O: XY = [0, 0], B = polar(O, crank, deg);
  const C: XY = [B[0] + Math.sqrt(rod ** 2 - (B[1] - offset) ** 2), offset];
  const a = m.ground(O), b = m.point(B), c = m.point(C, true);
  m.motor(a, m.link(a, b));
  m.link(b, c);
  m.slide(c);
  return m.doc;
}

export function fourBar(crank: number, rod: number, rocker: number, frame: number, deg = 60, coupler?: XY, name = "Quadrilatero articolato"): MechDoc {
  const m = new Mech(name);
  const A: XY = [0, 0], D: XY = [frame, 0], B = polar(A, crank, deg), C = meet(B, rod, D, rocker, 1);
  const a = m.ground(A), b = m.point(B), c = m.point(C, !coupler), d = m.ground(D);
  m.motor(a, m.link(a, b));
  if (coupler) {
    const ux = (C[0] - B[0]) / rod, uy = (C[1] - B[1]) / rod;
    const p = m.point([B[0] + coupler[0] * ux - coupler[1] * uy, B[1] + coupler[0] * uy + coupler[1] * ux], true);
    m.link(b, c, p);
  } else m.link(b, c);
  m.link(c, d);
  return m.doc;
}

/** glifo oscillante: ritorno rapido, come nella limatrice */
function shaper(): MechDoc {
  const m = new Mech("Glifo oscillante a ritorno rapido");
  const O: XY = [0, 0], B = polar(O, 35, 30), Q: XY = [0, -90];
  const d = Math.hypot(B[0] - Q[0], B[1] - Q[1]);
  const E: XY = [Q[0] + ((B[0] - Q[0]) / d) * 170, Q[1] + ((B[1] - Q[1]) / d) * 170];
  const F: XY = [E[0] + Math.sqrt(90 ** 2 - (E[1] - 75) ** 2), 75];
  const o = m.ground(O), b = m.point(B), q = m.ground(Q), e = m.point(E), f = m.point(F, true);
  m.motor(o, m.link(o, b));
  const arm = m.link(q, e);
  m.slot(b, arm, q, e);
  m.link(e, f);
  m.slide(f);
  return m.doc;
}

/** quadro scozzese: la guida è verticale su un carrello che trasla, il moto è sinusoidale puro */
function scotchYoke(): MechDoc {
  const m = new Mech("Glifo a croce (quadro scozzese)");
  const O: XY = [0, 0], B = polar(O, 40, 50);
  const o = m.ground(O), b = m.point(B);
  const lo = m.point([B[0], -55]), hi = m.point([B[0], 55]), s1 = m.point([B[0] + 90, 0]), s2 = m.point([B[0] + 150, 0], true);
  m.motor(o, m.link(o, b));
  const yoke = m.link(lo, hi, s1, s2);
  m.slot(b, yoke, lo, hi);
  m.slide(s1); m.slide(s2);
  return m.doc;
}

/** gamba di Theo Jansen, con le misure originali (×1,5) */
function jansen(): MechDoc {
  const m = new Mech("Gamba di Jansen");
  const k = 1.5, O: XY = [0, 0], P: XY = [-38 * k, -7.8 * k], C = polar(O, 15 * k, 20);
  const D = meet(P, 41.5 * k, C, 50 * k, 1), E = meet(P, 39.3 * k, C, 61.9 * k, -1);
  const F = meet(P, 40.1 * k, D, 55.8 * k, 1);
  const G = meet(F, 39.4 * k, E, 36.7 * k, -1), H = meet(G, 65.7 * k, E, 49 * k, -1);
  const o = m.ground(O), p = m.ground(P), c = m.point(C), d = m.point(D), e = m.point(E), f = m.point(F), g = m.point(G), h = m.point(H, true);
  m.motor(o, m.link(o, c));
  m.link(c, d); m.link(c, e);
  m.link(p, d, f); m.link(p, e);
  m.link(f, g); m.link(g, e, h);
  return m.doc;
}

/** quadrilatero di Hoecken: un tratto della traiettoria di P è quasi rettilineo e a velocità quasi costante */
function hoecken(): MechDoc {
  const d = fourBar(30, 75, 75, 60, 200, [150, 0], "Moto quasi rettilineo di Hoecken");
  return d;
}

/** ginocchiera: vicino all'allineamento la spinta sulla slitta cresce molto */
function togglePress(): MechDoc {
  const m = new Mech("Pressa a ginocchiera");
  const a = m.ground([0, 200]), k = m.point([-50, 110]), s = m.point([0, 20], true), d = m.ground([-220, 110]);
  m.link(a, k); m.link(k, s);
  m.slide(s, 90);
  const c = addCylinder(m.doc, d.id, k.id);
  c.stroke = 45;
  setLoad(m.doc, s.id, { fy: 2000 });
  return m.doc;
}
function lift(): MechDoc {
  const m = new Mech("Sollevatore a cilindro");
  const a = m.ground([0, 0]), b = m.point([100, 0]), e = m.point([240, 0], true), g = m.ground([60, -110]);
  m.link(a, e, b);
  const c = addCylinder(m.doc, g.id, b.id);
  c.stroke = 60;
  setLoad(m.doc, e.id, { mass: 20 });
  return m.doc;
}
/** il movimento voluto è quello della leva; la corsa dell'elettrocilindro si ricava */
function wantedLift(): MechDoc {
  const d = lift(), arm = d.links[0]!;
  d.name = "Sollevatore dal movimento voluto";
  d.cylinders[0]!.axis = { law: defaultSteps(60) };
  retagCylinder(d, d.cylinders[0]!);
  addMotion(d, { type: "turn", link: arm.id, pivot: d.points[0]!.id }).law = [
    { time: 1, to: 20, profile: "poly5" }, { time: 0.5, to: 20, profile: "poly5" },
    { time: 1, to: 40, profile: "poly5" }, { time: 0.5, to: 40, profile: "poly5" }, { time: 2, to: 0, profile: "poly5" }];
  return d;
}
/** il corsoio va dove si vuole e il motore si ricava */
function wantedSlider(): MechDoc {
  const d = sliderCrank(60, 160, 0, 130, "Corsoio a posizioni con motore ricavato"), c = d.points[2]!;
  addMotion(d, { type: "slide", point: c.id }).law = defaultSteps(80);
  return d;
}
/** un carrello su guida muove una leva attraverso una biella */
function actuatorLever(): MechDoc {
  const m = new Mech("Leva mossa da un attuatore lineare");
  const c = m.point([0, 0]), b = m.point([100, 90]), o = m.ground([160, 10]), e = m.point([70, 130], true);
  m.link(c, b);
  m.link(o, e, b);
  m.slide(c);
  addSlide(m.doc, c.id).axis.law = defaultSteps(60);
  return m.doc;
}
/** ciclo A+ B+ B− A−: il secondo cilindro è montato sulla leva mossa dal primo */
function sequence(): MechDoc {
  const m = new Mech("Due cilindri in sequenza");
  const a = m.ground([0, 0]), b = m.point([110, 0]), e = m.point([200, 0]), g = m.ground([70, -120]), f = m.point([300, 40], true);
  const arm = m.link(a, e, b);
  m.link(e, f);
  addCylinder(m.doc, g.id, b.id);
  const h = m.point([150, 60]);
  arm.points.push(h.id);
  addCylinder(m.doc, h.id, f.id);
  const [A, B] = m.doc.cylinders as [MCylinder, MCylinder];
  A.stroke = 50; B.stroke = 25;
  A.program = { delay: 0, out: 1, hold: 2.2, back: 1, rest: 0.4, profile: "cycloidal" };
  B.program = { delay: 1.1, out: 0.9, hold: 0.2, back: 0.9, rest: 1.5, profile: "cycloidal" };
  return m.doc;
}

/** leva a squadra con asola: la manovella la fa oscillare, il braccio corto muove il corsoio. La leva è vincolata del tutto */
function slottedLever(): MechDoc {
  const m = new Mech("Leva a squadra con asola");
  const O: XY = [0, 0], B = polar(O, 30, 30), Q: XY = [0, -80], up = (Math.atan2(B[1] - Q[1], B[0] - Q[0]) * 180) / Math.PI;
  const o = m.ground(O), b = m.point(B), q = m.ground(Q), t = m.point(polar(Q, 135, up)), E = polar(Q, 90, up - 90), e = m.point(E);
  m.motor(o, m.link(o, b));
  const lever = m.link(q, t, e), at = (r: number) => { const p = polar(Q, r, up); return { x: p[0], y: p[1] }; };
  const s = addSlot(m.doc, lever.id, at(42), at(118), 10);
  putInSlot(m.doc, b.id, s.id);
  const f = m.point([90, E[1] + Math.sqrt(120 ** 2 - (E[0] - 90) ** 2)], true);
  m.link(e, f);
  m.slide(f, 90);
  lever.sketch = {
    nodes: [], lines: [{ id: "r1", a: q.id, b: t.id }, { id: "r2", a: q.id, b: e.id }], circles: [], arcs: [],
    cons: [
      { id: "q1", type: "distance", a: "r1", value: 135 }, { id: "q2", type: "distance", a: "r2", value: 90 }, { id: "q3", type: "angle", a: "r1", b: "r2", value: 90, sign: -1 },
      { id: "q4", type: "coincident", a: s.a, b: "r1" }, { id: "q5", type: "coincident", a: s.b, b: "r1" },
      { id: "q6", type: "distance", a: q.id, b: s.a, value: 42 }, { id: "q7", type: "distance", a: s.id, value: 76 },
    ],
  };
  return m.doc;
}

/** camma con punteria a rullo: stelo in due guide, premuto da una molla rappresentata da una forza costante */
function camTappet(): MechDoc {
  const m = new Mech("Camma con punteria");
  const o = m.ground([0, 0]), body = addCamBody(m.doc, o.id, 25), q = m.point([0, 50]), t = m.point([0, 120], true);
  const stem = m.link(q, t);
  m.slide(q, 90); m.slide(t, 90);
  m.motor(o, body, 60);
  addCam(m.doc, body.id, o.id, q.id, 10, defaultLaw(20));
  stem.mass = 0.3;
  setLoad(m.doc, t.id, { fy: -60 });
  return m.doc;
}
/** camma con leva oscillante: il braccio lungo muove una slitta attraverso una bielletta */
function camRocker(): MechDoc {
  const m = new Mech("Camma con leva oscillante");
  const o = m.ground([0, 0]), body = addCamBody(m.doc, o.id, 25), d = m.ground([90, 45]), q = m.point([10, 50]), e = m.point([180, 45]), s = m.point([180, 115], true);
  m.link(d, q, e); m.link(e, s);
  m.slide(s, 90);
  m.motor(o, body, 60);
  const c = addCam(m.doc, body.id, o.id, q.id, 10, [[90, 14], [90, 14], [110, 0], [70, 0]].map(([deg, to]) => ({ deg: deg!, to: to!, profile: "poly5" })));
  c.phase = 0;
  setLoad(m.doc, s.id, { fy: 40 });
  return m.doc;
}

/** il movimento voluto è quello della slitta, il profilo della camma si ricava */
function wantedCam(): MechDoc {
  const d = camRocker(), slide = d.guides[0]!.point;
  d.name = "Camma ricavata dal movimento della slitta";
  addMotion(d, { type: "slide", point: slide }).law = [[0.25, 12], [0.15, 12], [0.2, 20], [0.1, 20], [0.3, 0]].map(([time, to]) => ({ time: time!, to: to!, profile: "poly5" }));
  return d;
}
/** cinque aste: la punta va dove si vuole nel piano, con due motori */
function fiveBar(): MechDoc {
  const m = new Mech("Punta su traiettoria con due motori");
  const a = m.ground([0, 0]), e = m.ground([90, 0]), b = m.point([-60, 70]), d = m.point([145, 75]), P = m.point([15, 150], true);
  m.motor(a, m.link(a, b)); m.link(b, P); m.link(P, d); m.motor(e, m.link(e, d));
  addMotion(m.doc, { type: "path", point: P.id }).law = [[0.4, 0, 25], [0.6, 60, 25], [0.4, 60, 0], [0.3, 60, 0], [0.4, 60, 25], [0.6, 0, 25], [0.4, 0, 0], [0.3, 0, 0]]
    .map(([time, to, y]) => ({ time: time!, to: to!, y: y!, profile: "poly5" }));
  return m.doc;
}
/** prendi e posa meccanico: due camme sullo stesso albero, una leva muove la punta in X e l'altra in Y */
function twoCams(): MechDoc {
  const m = new Mech("Traiettoria con due camme");
  const o = m.ground([0, 0]), body = addCamBody(m.doc, o.id, 25), d1 = m.ground([-100, 45]), q1 = m.point([0, 60]), e1 = m.point([-100, 165]);
  const d2 = m.ground([100, -45]), q2 = m.point([0, -60]), e2 = m.point([200, -45]), P = m.point([200, 165], true);
  m.link(d1, q1, e1); m.link(d2, q2, e2); m.link(e1, P); m.link(e2, P);
  m.motor(o, body, 60);
  for (const q of [q1, q2]) addCam(m.doc, body.id, o.id, q.id, 10, defaultLaw(8));
  addMotion(m.doc, { type: "path", point: P.id }).law = [[0.12, 0, 15], [0.2, 25, 15], [0.12, 25, 0], [0.06, 25, 0], [0.12, 25, 15], [0.2, 0, 15], [0.12, 0, 0], [0.06, 0, 0]]
    .map(([time, to, y]) => ({ time: time!, to: to!, y: y!, profile: "poly5" }));
  return m.doc;
}
/** leva mossa nei due versi: la massa in fondo al braccio cambia il lato che lavora */
function camOnRocker(name: string, cam: Partial<MCam>, roller: number): MechDoc {
  const m = new Mech(name);
  const o = m.ground([0, 0]), body = addCamBody(m.doc, o.id, 25), d = m.ground([95, 40]), q = m.point([5, 55]), e = m.point([180, 25], true);
  m.link(d, q, e);
  m.motor(o, body, 240);
  Object.assign(addCam(m.doc, body.id, o.id, q.id, roller, [[100, 14], [60, 14], [120, 0], [80, 0]].map(([deg, to]) => ({ deg: deg!, to: to!, profile: "poly5" }))), cam);
  setLoad(m.doc, e.id, { mass: 1 });
  return m.doc;
}
/** camma lineare: una piastra tirata da un cilindro solleva la punteria e la riabbassa a metà */
function camPlate(name: string, cam: Partial<MCam>, fy: number): MechDoc {
  const m = new Mech(name);
  const p = m.point([0, 0]), b = m.point([-160, 0]), g = m.ground([290, 0]), q = m.point([0, 40]), t = m.point([0, 120], true), plate = m.link(p, b);
  m.slide(p); m.slide(b);
  Object.assign(addCylinder(m.doc, g.id, p.id), { stroke: 160, from: "out" } satisfies Partial<MCylinder>);
  m.link(q, t);
  m.slide(q, 90); m.slide(t, 90);
  Object.assign(addCam(m.doc, plate.id, p.id, q.id, 8, [[80, 20], [20, 20], [45, 9], [15, 9]].map(([deg, to]) => ({ deg: deg!, to: to!, profile: "cycloidal" }))), { linear: true, ...cam });
  setLoad(m.doc, t.id, { fy });
  return m.doc;
}

/** un motore solo: la biella-manovella fa due corse per ogni giro della camma, che gira a metà velocità */
function beltDrive(): MechDoc {
  const m = new Mech("Trasmissione flessibile");
  const a = m.ground([0, 0]), b = m.point(polar([0, 0], 30, 60)), c = m.point([b.x + Math.sqrt(110 ** 2 - b.y ** 2), 0], true), crank = m.link(a, b);
  m.link(b, c); m.slide(c);
  m.motor(a, crank, 60);
  const o = m.ground([-160, 0]), body = addCamBody(m.doc, o.id, 25), q = m.point([-160, 60]), t = m.point([-160, 130], true);
  m.link(q, t); m.slide(q, 90); m.slide(t, 90);
  addCam(m.doc, body.id, o.id, q.id, 10, defaultLaw(20));
  const g = m.ground([-70, -36]);
  addBelt(m.doc, [{ point: a.id, link: crank.id, d: 40 }, { point: o.id, link: body.id, d: 80 }, { point: g.id, d: 24, out: true }]);
  return m.doc;
}

/** riduttore a due stadi 1:4 che muove una pressa: il pignone è sul motore, la manovella sull'albero lento */
function gearDrive(): MechDoc {
  const m = new Mech("Riduttore a ingranaggi");
  const a = m.ground([-126, 0]), i = m.point([-126, 14]), o = m.ground([-60, 0]), j = m.point([-60, 16]), c = m.ground([0, 0]), b = m.point(polar([0, 0], 30, 60)), s = m.point([b.x + Math.sqrt(110 ** 2 - b.y ** 2), 0], true);
  const fast = m.link(a, i), mid = m.link(o, j), slow = m.link(c, b);
  m.link(b, s); m.slide(s);
  m.motor(a, fast, 120);
  addBelt(m.doc, [{ point: a.id, link: fast.id, d: 0, z: 22 }, { point: o.id, link: mid.id, d: 0, z: 44 }], 2);
  addBelt(m.doc, [{ point: o.id, link: mid.id, d: 0, z: 20 }, { point: c.id, link: slow.id, d: 0, z: 40 }], 2);
  setLoad(m.doc, s.id, { resist: 200 });
  return m.doc;
}

export interface Example { id: string; name: string; note: string; build: () => MechDoc }
const LIST: Example[] = [
  { id: "biella", name: "Biella-manovella", note: "Rotazione in moto alternativo", build: () => sliderCrank() },
  { id: "eccentrico", name: "Biella-manovella eccentrica", note: "Guida disassata: ritorno più rapido", build: () => sliderCrank(40, 120, -30, 60, "Biella-manovella eccentrica") },
  { id: "quadrilatero", name: "Quadrilatero articolato", note: "Manovella-bilanciere con punto di biella", build: () => fourBar(40, 120, 80, 100, 60, [60, 45]) },
  { id: "parallelogramma", name: "Parallelogramma", note: "La biella trasla senza ruotare", build: () => fourBar(50, 120, 50, 120, 60, [60, 40], "Parallelogramma articolato") },
  { id: "bilanciere", name: "Doppio bilanciere", note: "Non fa giri completi: il motore inverte", build: () => fourBar(80, 60, 80, 120, 60, [30, -50], "Doppio bilanciere") },
  { id: "glifo", name: "Glifo oscillante", note: "Ritorno rapido della limatrice", build: shaper },
  { id: "asola", name: "Leva con asola", note: "Leva a squadra con le sue quote", build: slottedLever },
  { id: "scozzese", name: "Quadro scozzese", note: "Moto sinusoidale puro", build: scotchYoke },
  { id: "hoecken", name: "Hoecken", note: "Tratto quasi rettilineo", build: hoecken },
  { id: "jansen", name: "Gamba di Jansen", note: "Meccanismo che cammina, 7 corpi mobili", build: jansen },
  { id: "camma", name: "Camma con punteria", note: "Salita, sosta, discesa, sosta", build: camTappet },
  { id: "bilanciere-camma", name: "Camma con leva oscillante", note: "Rullo su una leva che muove una slitta", build: camRocker },
  { id: "camma-gola", name: "Camma a gola", note: "Il rullo è guidato nei due versi", build: () => camOnRocker("Camma a gola", { type: "groove" }, 8) },
  { id: "camma-nervatura", name: "Camma a nervatura", note: "Detta a verme: due rulli stringono la nervatura", build: () => camOnRocker("Camma a nervatura", { type: "rib", rib: 10 }, 7) },
  { id: "camme-coniugate", name: "Camme coniugate", note: "Due camme e due rulli, senza molla", build: () => camOnRocker("Camme coniugate", { type: "twin", base2: 45 }, 8) },
  { id: "camma-lineare", name: "Camma lineare", note: "Piastra tirata da un cilindro, rullino singolo", build: () => camPlate("Camma lineare", {}, -80) },
  { id: "camma-lineare-cava", name: "Camma lineare con cava", note: "Il rullino corre in una cava della piastra", build: () => camPlate("Camma lineare con cava", { type: "groove" }, 40) },
  { id: "camma-lineare-doppia", name: "Camma lineare a doppio rullino", note: "Due rullini stringono una nervatura", build: () => camPlate("Camma lineare a doppio rullino", { type: "rib", rib: 8 }, 40) },
  { id: "trasmissione", name: "Trasmissione flessibile", note: "Un motore solo per biella e camma, 2 giri a 1, con tenditore", build: beltDrive },
  { id: "ingranaggi", name: "Riduttore a ingranaggi", note: "Due stadi 1:2 con modulo 2: la manovella fa un giro ogni 4 del motore", build: gearDrive },
  { id: "sollevatore", name: "Sollevatore", note: "Leva mossa da un cilindro, con carico", build: lift },
  { id: "ginocchiera", name: "Pressa a ginocchiera", note: "La spinta cresce a fine corsa", build: togglePress },
  { id: "sequenza", name: "Cilindri in sequenza", note: "Ciclo A+ B+ B− A−", build: sequence },
  { id: "attuatore", name: "Leva con attuatore lineare", note: "Un carrello su guida muove la leva", build: actuatorLever },
  { id: "voluto-leva", name: "Sollevatore a posizioni", note: "Si impone la leva, si ricava l'attuatore", build: wantedLift },
  { id: "voluto-corsoio", name: "Corsoio a posizioni", note: "Si impone il corsoio, si ricava il motore", build: wantedSlider },
  { id: "voluto-camma", name: "Camma dal movimento voluto", note: "Si impone la slitta, si ricava il profilo", build: wantedCam },
  { id: "traiettoria", name: "Punta su traiettoria", note: "Due motori ricavati da un percorso nel piano", build: fiveBar },
  { id: "traiettoria-camme", name: "Traiettoria con due camme", note: "Prendi e posa: i due profili si ricavano", build: twoCams },
];
/** gli alberi si ricavano dagli elementi che girano, come per un disegno fatto a mano */
export const EXAMPLES: Example[] = LIST.map((x) => ({ ...x, build: () => { const d = x.build(); alignShafts(d); return d; } }));
