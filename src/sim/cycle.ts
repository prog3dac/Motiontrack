/**
 * Calcolo del ciclo completo: posizioni, velocità e accelerazioni a passo costante di manovella.
 * Se il meccanismo arriva a fine corsa il motore inverte, e il ciclo va avanti e indietro.
 */
import { activeMotions, cylinderFoot, cylinderOf, driverName, linkOf, type MCam, type MechDoc, type MotionStep, motionDrivers, motionOf, type MMotor, type MPoint, pointOf, working } from "../model/doc";
import { drivenBy } from "../model/chain";
import { motorGroups } from "../model/motors";
import { linksOn, motorAt, motorOn, shaftLinks } from "../model/shafts";
import { camDir, camPath } from "./cam";
import { camLaw, derivedCurve } from "./camlaw";
import { fineSpan, isStill, topSpeed } from "./law";
import { bendTime, isSteady, lawTime, mainMotor, moveTime, programTime } from "./drive";
import { basePair, buildSystem, localOf, type Override, solveMotion, solvePosition, type System, tangent, type Turns } from "./system";

export interface Sample {
  /** tempo dall'inizio del ciclo, s */
  t: number;
  /** tempo degli azionamenti: diverso da t quando il ciclo torna indietro da un fine corsa */
  drive: number;
  /** angolo percorso dal primo motore a rotazione continua rispetto alla posizione disegnata, gradi */
  angle: number;
  q: Float64Array;
  v: Float64Array;
  a: Float64Array;
  /** entro 3° da un punto di cambio, dove le aste sono allineate: in un modello rigido lì le forze non sono definite */
  weak?: true;
}
export interface Cycle {
  samples: Sample[];
  /** durata del ciclo, s */
  period: number;
  /** il ciclo finisce dove è iniziato */
  closed: boolean;
  /** corsa del motore tra i due fine corsa, gradi; null se fa giri completi */
  limits: { min: number; max: number } | null;
  /** con un moto a programma: istante (s) in cui il meccanismo si blocca; il ciclo torna indietro da lì */
  stop: number | null;
  /** il ciclo si legge meglio in gradi di manovella che in secondi */
  byAngle: boolean;
  /** perni arrivati in fondo a un'asola nel punto in cui il moto si ferma */
  slotEnd: string[];
  index: Map<string, number>;
  /** rotazione degli alberi con una trasmissione, tra le coordinate dei campioni */
  turns: Turns;
}

interface Pose { t: number; q: Float64Array; v: Float64Array; a: Float64Array; singular: boolean; pivot: number }

const maxDiff = (a: Float64Array, b: Float64Array) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!)); return m; };
const pose = (s: System, q: Float64Array, t: number): Pose => ({ t, q, ...solveMotion(s, q, t) });

/** passo da `from` a t: previsione, correzione con Newton e controllo che la configurazione non sia cambiata */
function step(s: System, from: Pose, t: number, history: Pose[], depth = 0): Pose | null {
  const accept = (guess: Float64Array, loose = false): Pose | null => {
    const q = solvePosition(s, guess, t);
    // un perno non può uscire dalla sua asola: per il meccanismo è un fine corsa
    if (q && s.stops.some((x) => x.margin(q) < -1e-6 * s.size)) return null;
    if (q && loose && maxDiff(q, from.q) < 1e-3 * s.size) return pose(s, q, t);
    return q && maxDiff(q, guess) <= 0.25 * maxDiff(guess, from.q) + 1e-6 * s.size ? pose(s, q, t) : null;
  };
  if (history.length >= 3) {
    // estrapolazione dalle ultime tre posizioni: attraversa bene i punti di cambio, dove le velocità non sono definite
    const [a, b, c] = history.slice(-3) as [Pose, Pose, Pose];
    const p = accept(c.q.map((x, i) => 3 * x - 3 * b.q[i]! + a.q[i]!));
    if (p) return p;
  }
  // la tangente segue anche le partenze e gli arresti degli azionamenti
  const p = accept(tangent(s, from.q, t));
  if (p) return p;
  // sullo spigolo di una camma la previsione sbaglia sempre: basta che il passo sia minuscolo
  if (depth >= 8) return s.kinks ? accept(from.q, true) : null;
  const mid = step(s, from, (from.t + t) / 2, [], depth + 1);
  return mid && step(s, mid, t, [], depth + 1);
}

/** percorre il moto da t = 0 con passo dt; si ferma dopo `count` passi o a fine corsa */
function run(s: System, dt: number, count: number): { poses: Pose[]; blocked: boolean; end: number; last?: Pose } {
  const poses = [pose(s, s.q0, 0)];
  for (let i = 1; i <= count; i++) {
    const p = step(s, poses[i - 1]!, i * dt, poses);
    if (!p) {
      // il fine corsa cade dentro il passo: si trova per bisezione
      let last = poses[i - 1]!, lo = 0, hi = 1;
      for (let j = 0; j < 20; j++) {
        const f = (lo + hi) / 2, q = step(s, last, (i - 1 + f) * dt, [], 6);
        if (q) { lo = f; last = q; } else hi = f;
      }
      return { poses, blocked: true, end: (i - 1 + lo) * dt, last };
    }
    poses.push(p);
  }
  return { poses, blocked: false, end: count * dt };
}

/** nei punti singolari le velocità si prendono dalle posizioni vicine */
function smooth(poses: Pose[]) {
  poses.forEach((p, i) => {
    if (!p.singular) return;
    const a = poses[i - 1] ?? poses[i + 1], b = poses[i + 1] ?? poses[i - 1];
    if (!a || !b || a.singular || b.singular) return;
    // con due campioni per lato l'interpolazione è cubica, altrimenti lineare
    const a2 = poses[i - 2], b2 = poses[i + 2], cubic = a2 && b2 && !a2.singular && !b2.singular;
    const mid = (f: "v" | "a") => a[f].map((x, k) =>
      cubic ? (4 * (x + b[f][k]!) - a2[f][k]! - b2[f][k]!) / 6 : (x + b[f][k]!) / 2);
    p.v = mid("v");
    p.a = mid("a");
  });
}

/**
 * Pose entro `near` passi da un punto di cambio. Il punto può cadere tra due campioni: lo si riconosce perché la distanza
 * dalla singolarità scende verso zero e risale in proporzione agli angoli, e il campione più vicino sta sotto la metà dei due accanto.
 */
function changePoints(poses: Pose[], near: number, closed: boolean): Set<number> {
  const n = poses.length - 1, out = new Set<number>(), at = (i: number) => poses[closed ? (i + n) % n : Math.min(n, Math.max(0, i))]!.pivot;
  if (n < 12) return out;
  const mid = poses.map((p) => p.pivot).sort((a, b) => a - b)[n >> 1]!;
  for (let i = 0; i <= n; i++) {
    const p = at(i), a = at(i - 1), b = at(i + 1);
    if (!(p < 0.1 * mid && p <= a && p <= b && p <= 0.3 * (a + b))) continue;
    for (let k = -near; k <= near; k++) { const j = i + k; if (closed) out.add(((j % n) + n) % n); else if (j >= 0 && j <= n) out.add(j); }
  }
  if (out.has(0) && closed) out.add(n);
  return out.size > n / 2 ? new Set() : out;
}

/** durata comune: quante volte ripetere il ciclo più lungo perché tutti finiscano insieme; null se non basta il limite */
export function repeats(periods: number[], limit: number): number | null {
  const T = Math.max(...periods);
  for (let k = 1; k <= limit; k++) if (periods.every((p) => Math.abs((T * k) / p - Math.round((T * k) / p)) < 1e-6)) return k;
  return null;
}
/** passo più grande accettato quando i rapporti allungano il ciclo, in gradi dell'albero più veloce */
export const COARSE = 6;
const MAX_STEPS = 6000;
/** passi in ogni tratto di una camma: il massimo dell'accelerazione si trova a meno dell'1% */
const CAM_STEPS = 24;
/** passo che serve ai tratti brevi delle camme, s */
function camStep(doc: MechDoc): number {
  return Math.min(Infinity, ...doc.cams.map((c) => {
    const law = camLaw(doc, c);
    if (typeof law === "string") return Infinity;
    // i tratti in cui l'alzata non cambia non hanno massimi
    const steps = law.own ? c.law.flatMap((_, i) => (isStill(c.law, i, c.linear ? "line" : "loop") ? [] : [fineSpan(c.law, i, c.linear ? "line" : "loop")])) : law.steps, least = Math.min(...steps) / CAM_STEPS;
    if (!c.linear) {
      const m = motorAt(doc, c.link), by = m || !doc.belts.length ? null : drivenBy(doc, linkOf(doc, c.link)?.shaft ?? "");
      if (m && isSteady(doc, m)) return least / (6 * Math.abs(m.rpm));
      if (by && isSteady(doc, by.motor)) return least / (6 * Math.abs(by.motor.rpm * by.ratio));
      if (m?.swing && !m.law) return (least * Math.min(m.swing.program.out, m.swing.program.back)) / Math.abs(m.swing.angle);
      return Infinity;
    }
    // la piastra percorre in una corsa al più l'intera legge
    const all = c.law.reduce((t, s) => t + s.deg, 0), moves = [...doc.cylinders.map((y) => (y.axis ? moveTime(y.axis.law) : Math.min(y.program.out, y.program.back))), ...doc.slides.map((y) => moveTime(y.axis.law))];
    return moves.length ? (Math.min(...moves) * least) / all : Infinity;
  }));
}
/** tempo dopo cui un albero trascinato torna dov'era: con un moto a posizioni può servire ripeterlo */
function lawPeriod(m: MMotor): number {
  const T = lawTime(m.law!), x = m.law![m.law!.length - 1]!.to / 360;
  if (!m.belt) return T;
  for (let k = 1; k <= 1000; k++) if (Math.abs(k * x - Math.round(k * x)) < 1e-6) return k * T;
  return T;
}
/** giri del motore, o ripetizioni della sua legge, perché tutti gli alberi collegati da trasmissioni tornino insieme alla partenza; null se non succede */
export function beltTurns(doc: MechDoc): { turns: number; law: boolean } | null {
  let out = { turns: 1, law: false };
  for (const g of motorGroups(doc)) {
    const root = g.find((m) => !m.belt);
    if (!root || root.swing || motionOf(doc, root.id) || !g.some((m) => m.belt)) continue;
    const own = root.law ? lawTime(root.law) : 60 / Math.abs(root.rpm), all = g.map((m) => (m.law ? lawPeriod(m) : 60 / Math.abs(m.rpm))), T = Math.max(...all), most = Math.max(20, Math.floor((MAX_STEPS * COARSE * Math.min(...all)) / (360 * T)));
    const k = repeats(all, root.law ? 1000 : most);
    if (!k) return null;
    if ((k * T) / own > out.turns) out = { turns: Math.round((k * T) / own), law: !!root.law };
  }
  return out;
}

/** null se il meccanismo non parte nemmeno dalla posizione disegnata */
export function computeCycle(whole: MechDoc, degStep = 1): Cycle | null {
  const doc = working(whole);
  if (!doc.motors.length && !doc.cylinders.length && !doc.slides.length) return null;
  const steady = doc.motors.filter((m) => isSteady(doc, m));
  if (steady.some((m) => !m.rpm)) return null;
  const s = buildSystem(doc);
  const rpms = steady.map((m) => Math.abs(m.rpm));
  // un azionamento ricavato segue i tempi del suo movimento, non quelli della sua legge
  const own = <T extends { id: string }>(list: T[]) => list.filter((x) => !motionOf(doc, x.id));
  const motors = own(doc.motors), cylinders = own(doc.cylinders), timed = motors.filter((m) => m.swing && !m.law).map((m) => m.swing!.program).concat(cylinders.filter((c) => !c.axis).map((c) => c.program));
  const laws: MotionStep[][] = [...cylinders.flatMap((c) => (c.axis ? [c.axis.law] : [])), ...own(doc.slides).map((s) => s.axis.law), ...activeMotions(doc).map((m) => m.law)];
  /** durata di ogni ciclo a programma e del suo movimento più rapido */
  const programs = [...timed.map((p) => ({ time: programTime(p), move: Math.min(p.out, p.back) })),
    ...motors.flatMap((m) => (m.law ? [{ time: lawPeriod(m), move: moveTime(m.law) }] : [])), ...laws.map((l) => ({ time: lawTime(l), move: moveTime(l) })), ...activeMotions(doc).map((m) => ({ time: lawTime(m.law), move: bendTime(m) }))];
  // un albero trascinato può fare più giri in una corsa: anche allora il passo non supera 3°
  const sweeps = motors.filter((m) => m.belt && (m.swing || m.law)).map((m) => (m.law ? Math.min(...m.law.flatMap((s, i, l) => { const h = s.run ? topSpeed(l, i, "time") * s.time : Math.abs(s.to - (l[i - 1]?.to ?? 0)); return h ? [(3 * s.time) / h] : []; })) : (3 * Math.min(m.swing!.program.out, m.swing!.program.back)) / Math.abs(m.swing!.angle)));
  const periods = [...rpms.map((r) => 60 / r), ...programs.map((p) => p.time)];
  if (periods.some((p) => !(p > 0))) return null;
  // un grado del motore più veloce, e almeno 60 passi per ogni corsa a programma
  const fine = Math.min(...rpms.map((r) => degStep / (6 * r)), ...programs.map((p) => p.move / 60), ...sweeps);
  // se i cicli non tornano mai insieme se ne mostrano fino a 20, meno se il passo diventerebbe troppo grande
  const longest = Math.max(...periods), room = Math.floor((MAX_STEPS * COARSE * fine) / longest), T = longest * (repeats(periods, Math.max(20, room)) ?? Math.min(20, Math.max(1, room)));
  let perT = Math.min(MAX_STEPS, Math.max(24, Math.round(T / (degStep > 1 ? fine : Math.min(fine, camStep(doc))))));
  let dt = T / perT;
  const main = mainMotor(doc), deg = main ? Math.abs(main.rpm) * 6 : 0;
  const xy = 2 * doc.points.length, same = (p: Pose) => maxDiff(p.q.subarray(0, xy), s.q0) < 1e-5 * s.size;

  let turns = 1;
  let fwd = run(s, dt, perT);
  // alberi che prendono il moto dal meccanismo: quanto girano si sa solo dopo averlo mosso
  const fed = [...s.turns].filter(([id]) => !motorOn(doc, id) || motionOf(doc, motorOn(doc, id)!.id)).map(([id, t]) => ({ ...t, bare: !linksOn(doc, id).length }));
  if (fed.length) {
    const rad = (x: { r: number }, d: number) => (Math.abs(d) * 180) / Math.PI / x.r;
    const most = Math.max(0, ...fed.flatMap((x) => fwd.poses.slice(1).map((p, i) => rad(x, p.q[x.i]! - fwd.poses[i]!.q[x.i]!))));
    // un rapporto alto li fa girare più in fretta di quello che li muove
    if (most > COARSE) { perT = Math.min(MAX_STEPS, perT * Math.ceil(most / 3)); dt = T / perT; fwd = run(s, dt, perT); }
    const end = fwd.poses[fwd.poses.length - 1]!;
    if (!fwd.blocked && !same(end)) {
      const adv = fed.filter((x) => !x.bare).map((x) => rad(x, end.q[x.i]!) / 360);
      for (let k = 2; k * perT <= MAX_STEPS; k++) if (adv.every((a) => Math.abs(k * a - Math.round(k * a)) < 1e-6)) { turns = k; fwd = run(s, dt, perT * k); break; }
    }
  }
  // dopo un giro la configurazione può essere un'altra: si prosegue finché il ciclo si chiude
  while (!fwd.blocked && !same(fwd.poses[fwd.poses.length - 1]!) && turns < 4 && perT * turns < 6000) {
    turns++;
    fwd = run(s, dt, perT * turns);
  }
  if (!fwd.blocked) {
    smooth(fwd.poses);
    const closed = same(fwd.poses[fwd.poses.length - 1]!), weak = changePoints(fwd.poses, Math.max(1, Math.ceil(deg ? 3 / (deg * dt) - 1e-6 : fwd.poses.length / 120)), closed);
    return {
      samples: fwd.poses.map((p, i) => ({ t: p.t, drive: p.t, angle: p.t * deg, q: p.q, v: p.v, a: p.a, ...(weak.has(i) ? { weak: true as const } : {}) })),
      period: T * turns, closed, limits: null, stop: null, slotEnd: [], byAngle: !!main, index: s.index, turns: s.turns,
    };
  }
  // un motore continuo ha due fine corsa; un programma parte dalla posizione disegnata e si ferma dove si blocca
  const back: ReturnType<typeof run> = programs.length ? { poses: [fwd.poses[0]!], blocked: true, end: 0 } : run(s, -dt, perT * turns);
  smooth(fwd.poses); smooth(back.poses);
  const f = fwd.poses, b = back.poses;
  if (f.length + b.length < 3) return null;
  // avanti fino al fine corsa, indietro fino all'altro, di nuovo alla posizione disegnata
  const path = [...f, ...f.slice(0, -1).reverse(), ...b.slice(1), ...b.slice(0, -1).reverse()];
  const turn1 = f.length - 1, turn2 = turn1 + (f.length - 1) + (b.length - 1);
  const samples = path.map((p, i) => ({
    t: i * dt, drive: p.t, angle: p.t * deg, q: p.q, a: p.a,
    v: i > turn1 && i <= turn2 ? p.v.map((x) => -x) : p.v,
  }));
  return {
    samples, period: (samples.length - 1) * dt, closed: true, byAngle: false,
    slotEnd: [...new Set([fwd.last, back.last].flatMap((p) => (p ? s.stops.filter((x) => x.margin(p.q) < 1e-3 * s.size).map((x) => x.point) : [])))],
    limits: programs.length ? null : { min: back.end * deg, max: fwd.end * deg }, stop: programs.length ? fwd.end : null, index: s.index, turns: s.turns,
  };
}

/** gradi che l'albero più veloce percorre tra due campioni */
export const coarseness = (doc: MechDoc, c: Cycle) => (c.period / (c.samples.length - 1)) * 6 * Math.max(0, ...working(doc).motors.filter((m) => isSteady(doc, m)).map((m) => Math.abs(m.rpm)));

/** perché il meccanismo non parte dalla posizione disegnata, e quali elementi guardare */
export function whyStuck(whole: MechDoc): { text: string; ids: string[] } {
  const doc = working(whole), steady = doc.motors.filter((m) => isSteady(doc, m)), rpms = steady.map((m) => Math.abs(m.rpm));
  const list = (ids: string[]) => ids.map((id) => driverName(doc, id).replace(/^Attuatore/, "l'attuatore").replace(/^(Motore|Cilindro)/, (x) => `il ${x.toLowerCase()}`)).join(" e "), many = (ids: string[], one: string, more: string) => (ids.length > 1 ? more : one);
  if (rpms.length > 1 && Math.max(...rpms) > 100 * Math.min(...rpms)) return { text: `Le velocità sono troppo diverse per calcolare un ciclo comune: le danno ${list(steady.map((m) => m.id))}. Avvicinale, oppure simula le due parti in fogli separati.`, ids: steady.map((m) => m.id) };
  const s = buildSystem(doc), first = s.rows.length - s.motorRows, all = s.drivers.map((d) => d.id), start = pose(s, s.q0, 0);
  const moves = [...rpms.map((r) => 60 / r), ...doc.cylinders.map((y) => programTime(y.program)), ...doc.slides.map((y) => lawTime(y.axis.law)), ...activeMotions(doc).map((m) => lawTime(m.law))], dt = Math.min(...moves) / 360;
  const end = s.stops.filter((x) => x.margin(s.q0) < 1e-3 * s.size).map((x) => pointOf(doc, x.point)!);
  if (end.length) return { text: `Il meccanismo non parte: il perno ${end.map((p) => p.name).join(", ")} è già in fondo alla sua asola. Spostalo, o allunga l'asola.`, ids: end.map((p) => p.id) };
  // un azionamento alla volta, togliendo gli altri
  const alone = (k: number, dir: number) => { const w: System = { ...s, rows: s.rows.filter((_, i) => i < first || i === first + k) }; return !!step(w, pose(w, s.q0, 0), dir * dt, []); };
  const bad = activeMotions(doc).length ? [] : all.filter((_, k) => !alone(k, 1));
  if (activeMotions(doc).length) { const ids = [...new Set(activeMotions(doc).flatMap((m) => motionDrivers(m)))]; return { text: `Il movimento voluto non può partire dalla posizione disegnata (lo ${many(ids, "comanda", "comandano")} ${list(ids)})${all.length > ids.length ? ", oppure è ostacolato da un altro azionamento" : ""}. Cambia la prima posizione del movimento o sposta il meccanismo.`, ids }; }
  if (!bad.length) return { text: all.length > 1 ? `Da soli ${list(all)} si muovono, ma insieme si ostacolano e il meccanismo si blocca subito. Controlla i loro tempi, o togline uno.` : `Il meccanismo si blocca appena ${list(all)} parte. Sposta un po' il disegno dalla posizione attuale.`, ids: all };
  if (start.singular) return { text: `Dalla posizione disegnata ${list(bad)} non ${many(bad, "riesce", "riescono")} a muovere il meccanismo: è un punto morto, con le aste allineate. Sposta un po' la manovella.`, ids: bad };
  if (bad.every((id) => alone(all.indexOf(id), -1))) return { text: `Il meccanismo è già a fine corsa nel verso in cui ${many(bad, "parte", "partono")} ${list(bad)}. Inverti il verso, o sposta un po' il disegno.`, ids: bad };
  return { text: `Dalla posizione disegnata ${list(bad)} non ${many(bad, "riesce", "riescono")} a muovere il meccanismo: è bloccato nei due versi. Sposta un po' il disegno o controlla le misure degli elementi collegati.`, ids: bad };
}

/** posizione interpolata al tempo t (il ciclo si ripete) */
export function sampleAt(c: Cycle, t: number): Sample {
  const T = c.period, u = T > 0 ? ((t % T) + T) % T : 0;
  const n = c.samples.length - 1, x = (u / T) * n;
  const i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const a = c.samples[i]!, b = c.samples[i + 1]!;
  const mix = (p: Float64Array, q: Float64Array) => p.map((v, k) => v + f * (q[k]! - v));
  return { t: u, drive: a.drive + f * (b.drive - a.drive), angle: a.angle + f * (b.angle - a.angle), q: mix(a.q, b.q), v: mix(a.v, b.v), a: mix(a.a, b.a) };
}

export type PointQuantity = "x" | "y" | "v" | "vx" | "vy" | "a";
export type LinkQuantity = "angle" | "omega" | "alpha";

export function pointValue(s: Sample, i: number, k: PointQuantity): number {
  const x = 2 * i, y = x + 1;
  switch (k) {
    case "x": return s.q[x]!;
    case "y": return s.q[y]!;
    case "vx": return s.v[x]! / 1000;
    case "vy": return s.v[y]! / 1000;
    case "v": return Math.hypot(s.v[x]!, s.v[y]!) / 1000;
    case "a": return Math.hypot(s.a[x]!, s.a[y]!) / 1000;
  }
}

/** angolo (gradi), velocità angolare (rad/s) e accelerazione angolare (rad/s²) di un corpo */
export function linkValue(doc: MechDoc, c: Cycle, s: Sample, link: string, k: LinkQuantity): number {
  const [a, b] = basePair(doc, link).map((id) => c.index.get(id)! * 2) as [number, number];
  const dx = s.q[b]! - s.q[a]!, dy = s.q[b + 1]! - s.q[a + 1]!;
  if (k === "angle") return (Math.atan2(dy, dx) * 180) / Math.PI;
  const w = k === "omega" ? s.v : s.a;
  return (dx * (w[b + 1]! - w[a + 1]!) - dy * (w[b]! - w[a]!)) / (dx * dx + dy * dy);
}

/** toglie i salti di 360° da una serie di angoli */
export function unwrap(deg: number[]): number[] {
  let off = 0;
  return deg.map((d, i) => {
    if (i) { const e = d - deg[i - 1]!; if (e > 180) off -= 360; else if (e < -180) off += 360; }
    return d + off;
  });
}

/** porta il meccanismo da `at(0)` a `at(1)` a piccoli passi, per restare nella stessa configurazione */
function morph(q0: Float64Array, at: (f: number) => { s: System; t: number }): Float64Array | null {
  let q: Float64Array | null = q0;
  for (let i = 1; i <= 40 && q; i++) {
    const { s, t } = at(i / 40);
    const next: Float64Array | null = solvePosition(s, q, t);
    // un balzo vuol dire che la soluzione trovata è di un'altra configurazione
    const xy = 2 * s.index.size;
    q = next && maxDiff(next.subarray(0, xy), q) < 0.35 * s.size ? next : null;
  }
  return q;
}

/** cambia una misura di un corpo lasciando uguali le altre; null se il meccanismo non si chiude più */
export function withMeasure(doc: MechDoc, change: Override): Float64Array | null {
  // le misure si cambiano con gli azionamenti fermi, anche quelli ricavati da un movimento
  if (doc.motions.length) doc = { ...doc, motions: [] };
  const cyl = cylinderOf(doc, change.link);
  const [a, b] = cyl ? [pointOf(doc, cyl.a)!, pointOf(doc, cyl.b)!] : basePair(doc, change.link).map((id) => doc.points.find((p) => p.id === id)!) as MPoint[] as [MPoint, MPoint];
  const L0 = Math.hypot(a.x - b.x, a.y - b.y);
  if (change.shape) {
    // la forma cambia a poco a poco, nel riferimento della base del corpo
    const ids = linkOf(doc, change.link)!.points, frame = basePair(doc, change.link);
    const to = new Map(ids.map((id) => [id, id === frame[0] ? [0, 0] : localOf(doc, change.link, id, change.shape)] as const)), was = new Map(ids.map((id) => [id, localOf(doc, change.link, id)] as const));
    return morph(buildSystem(doc).q0, (f) => ({ t: 0, s: buildSystem(doc, { link: change.link, shape: new Map(ids.map((id) => { const u = was.get(id)!, v = to.get(id)!; return [id, { x: u[0] + (v[0]! - u[0]) * f, y: u[1] + (v[1]! - u[1]) * f }]; })) }) }));
  }
  const from = change.local ? localOf(doc, change.link, change.local.point) : [0, 0] as [number, number];
  return morph(buildSystem(doc).q0, (f) => ({
    t: 0,
    s: buildSystem(doc, {
      link: change.link,
      length: change.length === undefined ? undefined : L0 + (change.length - L0) * f,
      local: change.local && { point: change.local.point, u: from[0] + (change.local.u - from[0]) * f, v: from[1] + (change.local.v - from[1]) * f },
    }),
  }));
}

const curveOf = (doc: MechDoc, c: MCam) => { const k = derivedCurve(doc, c.id); return typeof k === "string" ? undefined : k; };
/** cilindri con la lunghezza bloccata che non possono spostare un attacco: tengono la loro misura mentre il resto si muove */
const stiff = (doc: MechDoc) => doc.cylinders.filter((c) => c.length !== undefined && !cylinderFoot(doc, c)).map((c) => ({ ...c, axis: undefined, stroke: 0 }));
/** senza azionamenti né trasmissioni, perché in disegno ogni albero si orienta da solo, ma con le camme che conservano il verso dato dal loro motore */
const undriven = (doc: MechDoc): MechDoc => ({ ...doc, motors: [], belts: [], cylinders: stiff(doc), slides: [], motions: [], cams: doc.cams.map((c) => ({ ...c, cw: camDir(doc, c) < 0, ...(motionOf(doc, c.id) ? { curve: curveOf(doc, c) } : {}) })) });

/** porta la camma `cam` al raggio base `base` spostando il cedente, con motori e altre camme fermi */
export function withBase(doc: MechDoc, cam: string, base: number): Float64Array | null {
  const c = doc.cams.find((x) => x.id === cam)!, path = camPath(doc, c, base);
  if (!path) return null;
  // restano i cilindri che tengono ferma una camma lineare
  const plates = new Set(doc.cams.filter((x) => x.linear).flatMap((x) => doc.links.find((l) => l.id === x.link)!.points));
  const s = buildSystem({ ...doc, cylinders: [...doc.cylinders.filter((y) => plates.has(y.a) || plates.has(y.b)), ...stiff(doc).filter((y) => !plates.has(y.a) && !plates.has(y.b))], slides: doc.slides.filter((y) => plates.has(y.point)), motions: [], cams: doc.cams.filter((x) => x.id !== cam) }), p = s.index.get(c.point)! * 2;
  return morph(s.q0, (f) => {
    const [x, y, tx, ty] = path(f);
    return { t: 0, s: { ...s, rows: [...s.rows, { owner: null, phi: (q) => (q[p]! - x) * tx + (q[p + 1]! - y) * ty, jac: (_q, _t, add) => { add(p, tx); add(p + 1, ty); } }] } };
  });
}
function withDistance(s: System, from: string, to: string, value: number): Float64Array | null {
  const a = s.index.get(from)! * 2, b = s.index.get(to)! * 2, L0 = Math.hypot(s.q0[b]! - s.q0[a]!, s.q0[b + 1]! - s.q0[a + 1]!);
  return morph(s.q0, (f) => {
    const L = L0 + (value - L0) * f;
    return { t: 0, s: { ...s, rows: [...s.rows, { owner: null, phi: (q) => Math.hypot(q[b]! - q[a]!, q[b + 1]! - q[a + 1]!) - L,
      jac: (q, _t, add) => { const dx = q[b]! - q[a]!, dy = q[b + 1]! - q[a + 1]!, d = Math.hypot(dx, dy) || 1; add(b, dx / d); add(b + 1, dy / d); add(a, -dx / d); add(a + 1, -dy / d); } }] } };
  });
}

/** gira di `deg` gradi il corpo `link` attorno alla cerniera a telaio `pivot`, trascinando il resto */
export function withRotation(doc: MechDoc, link: string, pivot: string, deg: number): Float64Array | null {
  // un motore provvisorio che in un secondo fa la rotazione chiesta
  // il motore gira nel verso in cui le camme di quel corpo leggono la legge; per andare al contrario torna indietro il tempo
  const cam = doc.cams.find((c) => c.link === link), dir = cam ? camDir(doc, cam) : 1;
  const s = buildSystem({ ...undriven(doc), motors: [{ id: "tmp", pivot, link, rpm: (dir * Math.abs(deg)) / 6 }] });
  return morph(s.q0, (f) => ({ s, t: f * dir * Math.sign(deg) }));
}

/**
 * Porta una misura tra elementi diversi al valore dato, lasciando rigidi tutti i corpi: l'angolo dal primo al secondo
 * corpo (gradi), oppure la distanza tra due punti (mm). Null se il meccanismo non ci arriva.
 */
export function withPose(doc: MechDoc, m: { type: "angle"; a: string; b: string } | { type: "distance"; a: string; b: string }, value: number, still = true): Float64Array | null {
  // tra due elementi calettati si cambia l'angolo di calettamento: si sposta solo `b`, se il meccanismo lo permette
  const keyed = m.type === "angle" && shaftLinks(doc, m.a).some((l) => l.id === m.b), loose = keyed ? { ...doc, links: doc.links.map((l) => { const c = { ...l }; if (l.id === m.b) delete c.shaft; return c; }) } : doc;
  const s = buildSystem(undriven(loose)), at = (id: string) => s.index.get(id)! * 2;
  if (m.type === "distance") return withDistance(s, m.a, m.b, value);
  const [a, b] = basePair(doc, m.a).map(at) as [number, number], [c, d] = basePair(doc, m.b).map(at) as [number, number];
  const now = between(s.q0, a, b, c, d);
  let turn = (value - now) % 360;
  if (turn > 180) turn -= 360; else if (turn < -180) turn += 360;
  const ux0 = (s.q0[b]! - s.q0[a]!) / s.size, uy0 = (s.q0[b + 1]! - s.q0[a + 1]!) / s.size;
  const hold = keyed && still ? [{ owner: null, phi: (q: Float64Array) => (q[b]! - q[a]!) * uy0 - (q[b + 1]! - q[a + 1]!) * ux0, jac: (_q: Float64Array, _t: number, add: (i: number, v: number) => void) => { add(b, uy0); add(a, -uy0); add(b + 1, -ux0); add(a + 1, ux0); } }] : [];
  const out = morph(s.q0, (f) => {
    const th = ((now + turn * f) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), S = s.size;
    // (u × w)·cos θ − (u · w)·sin θ = 0, con u e w direzioni dei due corpi divise per la dimensione del meccanismo
    return { t: 0, s: { ...s, rows: [...s.rows, ...hold, { owner: null,
      phi: (q) => { const ux = q[b]! - q[a]!, uy = q[b + 1]! - q[a + 1]!, wx = q[d]! - q[c]!, wy = q[d + 1]! - q[c + 1]!; return ((ux * wy - uy * wx) * cs - (ux * wx + uy * wy) * sn) / S; },
      jac: (q, _t, add) => {
        const ux = (q[b]! - q[a]!) / S, uy = (q[b + 1]! - q[a + 1]!) / S, wx = (q[d]! - q[c]!) / S, wy = (q[d + 1]! - q[c + 1]!) / S;
        const gx = wy * cs - wx * sn, gy = -wx * cs - wy * sn, hx = -uy * cs - ux * sn, hy = ux * cs - uy * sn;
        add(b, gx); add(b + 1, gy); add(a, -gx); add(a + 1, -gy); add(d, hx); add(d + 1, hy); add(c, -hx); add(c + 1, -hy);
      } }] } };
  });
  return out ?? (hold.length ? withPose(doc, m, value, false) : null);
}
/** angolo dalla direzione a → b alla direzione c → d, gradi tra −180 e 180 */
function between(q: Float64Array, a: number, b: number, c: number, d: number): number {
  const ux = q[b]! - q[a]!, uy = q[b + 1]! - q[a + 1]!, wx = q[d]! - q[c]!, wy = q[d + 1]! - q[c + 1]!;
  return (Math.atan2(ux * wy - uy * wx, ux * wx + uy * wy) * 180) / Math.PI;
}
export function linkAngle(doc: MechDoc, a: string, b: string): number {
  const s = buildSystem(doc), at = (id: string) => s.index.get(id)! * 2;
  const [p, q] = basePair(doc, a).map(at) as [number, number], [r, t] = basePair(doc, b).map(at) as [number, number];
  return between(s.q0, p, q, r, t);
}

/** sposta la cerniera a telaio `point` in `to` lasciando rigidi tutti i corpi; null se il meccanismo non si chiude */
export const withGround = (doc: MechDoc, point: string, to: { x: number; y: number }) => withGrounds(doc, new Map([[point, to]]));
/** come `withGround`, con più cerniere che si spostano insieme */
export function withGrounds(doc: MechDoc, moves: ReadonlyMap<string, { x: number; y: number }>): Float64Array | null {
  const s = buildSystem({ ...doc, motions: [] }), all = [...moves].map(([id, to]) => { const i = s.index.get(id)! * 2; return { i, x0: s.q0[i]!, y0: s.q0[i + 1]!, to }; });
  let q: Float64Array | null = s.q0;
  for (let k = 1; k <= 40 && q; k++) {
    const g: Float64Array = Float64Array.from(q);
    for (const { i, x0, y0, to } of all) { g[i] = x0 + ((to.x - x0) * k) / 40; g[i + 1] = y0 + ((to.y - y0) * k) / 40; }
    const next: Float64Array | null = solvePosition(s, g, 0);
    q = next && maxDiff(next.subarray(0, 2 * s.index.size), g) < 0.35 * s.size ? next : null;
  }
  return q;
}
