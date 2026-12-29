/**
 * Legge di una camma: quella scritta a tratti, oppure quella ricavata da un movimento voluto a valle.
 * Per ricavarla si toglie la camma, si impone il movimento mentre l'albero gira e si guarda dove va il cedente.
 */
import { activeMotions, type CamCurve, driverIds, driverName, isDriving, motionDrivers, motionOf, type MCam, type MCamStep, type MechDoc, type MMotion, type MotionStep, targetId, targetName } from "../model/doc";
import { onlyConnected } from "../model/chain";
import { motorAt } from "../model/shafts";
import { followerDir } from "./cam";
import { computeCycle, linkValue, sampleAt } from "./cycle";
import { isSteady, lawTime, profile, programTime } from "./drive";
import { buildSystem, solveMotion, solvePosition } from "./system";

const DEG = 180 / Math.PI;

/**
 * Alzata nel punto `at` della legge (gradi, o mm per una camma lineare) e sue derivate rispetto a φ.
 * La legge di una camma che gira si ripete; quella di una lineare parte da zero e agli estremi resta ferma.
 */
export function lawAt(law: MCamStep[], at: number, linear = false): [number, number, number] {
  if (linear && at <= 0) return [0, 0, 0];
  let u = linear ? at : ((at % 360) + 360) % 360, from = linear ? 0 : law[law.length - 1]!.to;
  for (const [i, s] of law.entries()) {
    if (u < s.deg || (!linear && i === law.length - 1)) {
      const h = s.to - from, w = s.deg * (linear ? 1 : 1 / DEG);
      if (!h) return [s.to, 0, 0];
      const [p, v, a] = profile(s.profile, Math.min(1, u / s.deg));
      return [from + h * p, (h * v) / w, (h * a) / (w * w)];
    }
    u -= s.deg; from = s.to;
  }
  return [from, 0, 0];
}

export interface CamLaw {
  /** alzata e derivate rispetto a φ nel punto della legge, gradi o mm */
  at(u: number): [number, number, number];
  /** ampiezza di ogni tratto, gradi o mm */
  steps: number[];
  /** alzata massima */
  top: number;
  /** punto della legge nella posizione disegnata */
  phase: number;
  /** ha tratti a velocità costante */
  kinks: boolean;
  /** scritta a tratti: l'alzata è nell'unità scelta per la camma. Quelle ricavate sono in gradi, o in mm per una punteria */
  own?: boolean;
}

/** legge della camma; una stringa dice perché non si può ricavare */
export function camLaw(doc: MechDoc, c: MCam): CamLaw | string {
  const curve = c.curve ?? derived(doc).get(c.id);
  if (typeof curve === "string") return curve;
  if (curve) return { at: (u) => curveAt(curve, u), steps: curve.steps, top: Math.max(...curve.s), phase: 0, kinks: curve.kinks };
  return { own: true, at: (u) => lawAt(c.law, u, c.linear), steps: c.law.map((s) => s.deg), top: Math.max(...c.law.map((s) => s.to)), phase: c.phase, kinks: c.law.some((s) => s.profile === "const") };
}

/** interpolazione di quinto grado: tra due punti rispetta posizione, velocità e accelerazione */
function curveAt(k: CamCurve, at: number): [number, number, number] {
  const u = ((at % 360) + 360) % 360, n = k.u.length;
  let lo = 0, hi = n - 1;
  if (u <= k.u[0]!) hi = 0; else if (u >= k.u[hi]!) lo = hi;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k.u[m]! <= u) lo = m; else hi = m; }
  // due punti attaccati stanno ai lati di un cambio di tratto
  if (hi <= lo || k.u[hi]! - k.u[lo]! < 1e-4) { const i = Math.min(lo, hi); return [k.s[i]!, k.v[i]!, k.a[i]!]; }
  const h = (k.u[hi]! - k.u[lo]!) / DEG, x = (u - k.u[lo]!) / DEG / h;
  const s0 = k.s[lo]!, v0 = k.v[lo]! * h, a0 = k.a[lo]! * h * h, d = k.s[hi]! - s0, v1 = k.v[hi]! * h, a1 = k.a[hi]! * h * h;
  const c3 = 10 * d - 6 * v0 - 4 * v1 - 1.5 * a0 + 0.5 * a1, c4 = -15 * d + 8 * v0 + 7 * v1 + 1.5 * a0 - a1, c5 = 6 * d - 3 * (v0 + v1) + 0.5 * (a1 - a0);
  return [s0 + x * (v0 + x * (a0 / 2 + x * (c3 + x * (c4 + x * c5)))),
    (v0 + x * (a0 + x * (3 * c3 + x * (4 * c4 + x * 5 * c5)))) / h, (a0 + x * (6 * c3 + x * (12 * c4 + x * 20 * c5))) / (h * h)];
}

/** motore che fa girare la camma; le leggi si ricavano solo se gira sempre alla stessa velocità */
const shaftOf = (doc: MechDoc, c: MCam) => { const m = c.linear ? undefined : motorAt(doc, c.link); return m && isSteady(doc, m) && m.rpm ? m : undefined; };
/** tratti del movimento di una camma con i tempi che hanno davvero: un ciclo dura un giro dell'albero */
export function camSteps(doc: MechDoc, c: MCam, law: MotionStep[]): MotionStep[] {
  const m = shaftOf(doc, c), k = m ? 60 / Math.abs(m.rpm) / lawTime(law) : 1;
  return law.map((s) => ({ ...s, time: s.time * k }));
}

/** le ultime leggi ricavate: disegno, calcolo e pannelli chiedono più volte la stessa */
const memo = new Map<string, Map<string, CamCurve | string>>();
function derived(doc: MechDoc): Map<string, CamCurve | string> {
  if (!doc.motions.some((w) => isDriving(w) && doc.cams.some((c) => motionDrivers(w).includes(c.id)))) return new Map();
  const { variants: _v, background: _b, skeleton: _s, layers: _l, loads: _f, ...rest } = doc, key = JSON.stringify(rest);
  let r = memo.get(key);
  if (!r) {
    r = derive(doc);
    if (memo.size >= 8) memo.delete(memo.keys().next().value!);
    memo.set(key, r);
  }
  return r;
}

/** legge ricavata per punti di una camma; una stringa dice perché non c'è */
export const derivedCurve = (doc: MechDoc, cam: string) => derived(doc).get(cam);

const secs = (t: number) => String(Math.round(t * 1000) / 1000).replace(".", ",");
/** azionamenti che non tornano alla partenza dopo un tempo T, con la loro durata */
function offBeat(d: MechDoc, T: number): string[] {
  const times: [string, number][] = [...d.motors.filter((m) => !m.belt).map((m): [string, number] => [m.id, m.law ? lawTime(m.law) : m.swing ? programTime(m.swing.program) : 60 / Math.abs(m.rpm)]),
    ...d.cylinders.map((c): [string, number] => [c.id, c.axis ? lawTime(c.axis.law) : programTime(c.program)]), ...d.slides.map((s): [string, number] => [s.id, lawTime(s.axis.law)])];
  return times.filter(([id, t]) => !motionOf(d, id) && t > 0 && Math.abs(T / t - Math.round(T / t)) > 1e-6).map(([id, t]) => `${driverName(d, id)} (${secs(t)} s)`);
}

function derive(doc: MechDoc): Map<string, CamCurve | string> {
  const out = new Map<string, CamCurve | string>(), list = doc.cams.flatMap((c) => { const w = motionOf(doc, c.id); return w ? [{ c, w }] : []; });
  const fail = (why: string) => { for (const { c } of list) if (!out.has(c.id)) out.set(c.id, why); return out; };
  for (const { c, w } of list) {
    if (motionDrivers(w).some((x) => !doc.cams.some((k) => k.id === x))) out.set(c.id, `La traiettoria di ${targetName(doc, w.on)} non si può ricavare con una camma e un altro azionamento insieme: scegli due camme oppure due azionamenti.`);
    else if (c.linear) out.set(c.id, `La camma ${c.name} è lineare: il suo profilo non si può ricavare da un movimento voluto.`);
    else if (!shaftOf(doc, c)) out.set(c.id, `Per ricavare la camma ${c.name} serve un motore a rotazione continua sul suo albero.`);
    else if (!followerDir(doc, c)) out.set(c.id, `La camma ${c.name} non può spingere il suo rullo nella posizione disegnata.`);
  }
  const names = [...new Set(list.map(({ w }) => targetName(doc, w.on)))].join(" e "), them = `il movimento voluto di ${names}`;
  if (out.size) return fail(`Un'altra camma non si può ricavare, quindi nemmeno ${them}.`);
  if (new Set(list.map(({ c }) => Math.abs(shaftOf(doc, c)!.rpm))).size > 1 && list.some(({ w }) => motionDrivers(w).length > 1)) return fail("Le due camme di una traiettoria devono fare un giro nello stesso tempo: dai ai loro motori la stessa velocità.");
  // il meccanismo senza quelle camme, mosso dai movimenti voluti
  // quello che non è collegato a loro non le cambia, quindi può avere i suoi tempi
  const near = onlyConnected(doc, list.flatMap(({ c, w }) => [c.link, targetId(w.on)]));
  const base: MechDoc = { ...near, cams: near.cams.filter((c) => !list.some((x) => x.c === c)), motions: near.motions.map((w) => { const x = list.find((y) => y.w === w); return x ? { ...w, law: camSteps(doc, x.c, w.law) } : w; }) };
  const cy = computeCycle(base);
  if (!cy) return fail(`Non si può ricavare la camma: ${them} non parte dalla posizione disegnata.`);
  if (cy.stop !== null || cy.limits) return fail(`Non si può ricavare la camma: ${them} non è raggiungibile${cy.stop === null ? "" : `, si blocca dopo ${cy.stop.toFixed(2).replace(".", ",")} s`}. Riduci la corsa o cambia le misure.`);
  const sys = buildSystem(base);
  for (const { c, w } of list) {
    const m = shaftOf(doc, c)!, T = 60 / Math.abs(m.rpm), dir = followerDir(doc, c)!, i = cy.index.get(c.point)! * 2, p0 = [sys.q0[i]!, sys.q0[i + 1]!] as const;
    if (!cy.closed || cy.period > T * (1 + 1e-6)) {
      const late = offBeat(base, T);
      out.set(c.id, `La camma ${c.name} si ricava da un movimento voluto, quindi quello che le è collegato deve ripetersi a ogni suo giro${late.length ? `, che dura ${secs(T)} s. Non è così per: ${late.join(", ")}. Cambia i tempi` : ": controlla i tempi degli altri azionamenti e l'ultima posizione"}.`);
      continue;
    }
    const steps = camSteps(doc, c, w.law).map((s) => (s.time / T) * 360), at: number[] = [];
    let from = 0;
    // un punto per grado e, ai due lati di ogni cambio di tratto, le derivate del proprio lato
    for (const s of steps) { const n = Math.max(2, Math.ceil(s)); for (let j = 0; j <= n; j++) at.push(from + Math.min(s - 1e-6, Math.max(1e-6, (s * j) / n))); from += s; }
    const curve: CamCurve = { u: [], s: [], v: [], a: [], steps, kinks: !w.smooth && w.law.some((s) => s.profile === "const") }, om = 360 / T / DEG;
    const zero = dir.link ? linkValue(doc, cy, cy.samples[0]!, dir.link, "angle") : 0;
    for (const u of at) {
      const t = (u / 360) * T, near = sampleAt(cy, t), q = solvePosition(sys, near.q, t) ?? near.q, k = solveMotion(sys, q, t), s = k.singular ? near : { ...near, q, v: k.v, a: k.a };
      let pos: number, vel: number, acc: number;
      if (dir.link) {
        pos = dir.sign * (((linkValue(doc, cy, s, dir.link, "angle") - zero + 540) % 360 + 360) % 360 - 180);
        vel = dir.sign * linkValue(doc, cy, s, dir.link, "omega") * DEG; acc = dir.sign * linkValue(doc, cy, s, dir.link, "alpha") * DEG;
      } else {
        pos = (s.q[i]! - p0[0]) * dir.x + (s.q[i + 1]! - p0[1]) * dir.y;
        vel = s.v[i]! * dir.x + s.v[i + 1]! * dir.y; acc = s.a[i]! * dir.x + s.a[i + 1]! * dir.y;
      }
      curve.u.push(u); curve.s.push(pos); curve.v.push(vel / om); curve.a.push(acc / (om * om));
    }
    const low = Math.min(...curve.s);
    curve.s = curve.s.map((x) => x - low);
    if (Math.max(...curve.s) < 1e-6) { out.set(c.id, `Il movimento voluto di ${targetName(doc, w.on)} non passa dal rullo della camma ${c.name}: scegli un altro azionamento.`); continue; }
    out.set(c.id, curve);
  }
  return out;
}
/** movimenti che muovono da soli il meccanismo, perché la loro camma è stata tolta, e a quale loro parte manca l'azionamento */
export const looseMotions = (doc: MechDoc) => activeMotions(doc).flatMap((w) => motionDrivers(w).flatMap((id, i): [MMotion, number][] => (driverIds(doc).includes(id) ? [] : [[w, i]])));
