/** Leggi di moto degli azionamenti: spostamento, velocità e accelerazione in funzione del tempo. */
import { type MCylinder, type MechDoc, type MMotion, type MMotor, type MotionStep, motionOf, type Program, working } from "../model/doc";
import { profile } from "../model/profiles";
import { geoOf } from "../model/route";
import { type Axis, fineSpan, isStill, lawValue, topSpeed } from "./law";

export { profile };
export interface Motion { s: number; v: number; a: number }

export const programTime = (p: Program) => p.delay + p.out + p.hold + p.back + p.rest;

/** frazione della corsa (0 = partenza, 1 = arrivo) al tempo t; il programma si ripete */
export function runProgram(p: Program, t: number): Motion {
  const T = programTime(p);
  let u = ((t % T) + T) % T - p.delay;
  if (u < 0) return { s: 0, v: 0, a: 0 };
  if (u < p.out) { const [s, v, a] = profile(p.profile, u / p.out); return { s, v: v / p.out, a: a / p.out ** 2 }; }
  u -= p.out;
  if (u < p.hold) return { s: 1, v: 0, a: 0 };
  u -= p.hold;
  if (u < p.back) { const [s, v, a] = profile(p.profile, u / p.back); return { s: 1 - s, v: -v / p.back, a: -a / p.back ** 2 }; }
  return { s: 0, v: 0, a: 0 };
}

export const lawTime = (law: MotionStep[]) => law.reduce((a, s) => a + s.time, 0);
/** movimento a posizioni al tempo t, in una coordinata. Si ripete; se non finisce dov'era partito, come un giro intero, ogni ciclo riparte da lì */
export function runLaw(law: MotionStep[], t: number, c: Axis = "to"): Motion {
  const T = lawTime(law), turns = Math.floor(t / T + 1e-12), end = law[law.length - 1]!, [s, v, a] = lawValue(law, Math.max(0, Math.min(T * (1 - 1e-15), t - turns * T)), c, "time");
  return { s: turns * (c === "to" ? end.to : end.y ?? 0) + s, v, a };
}

/** durata del tratto o del raccordo più breve in cui ci si muove. Un raccordo tra velocità è più semplice di una corsa: gli bastano meno passi */
export const moveTime = (law: MotionStep[]) => Math.min(...law.flatMap((_, i) => (isStill(law, i, "time") ? [] : [fineSpan(law, i, "time") * (law[i]!.run ? 2.5 : 1)])));

/** quanto devono essere fitti i passi per vedere gli angoli arrotondati di una traiettoria: una dozzina per ognuno */
export function bendTime(w: MMotion): number {
  const bends = w.route ? geoOf(w.route).bends : [], v = Math.max(...w.law.map((_, i) => topSpeed(w.law, i, "time")));
  return bends.length && v ? (5 * Math.min(...bends.map(([a, b]) => b - a))) / v : Infinity;
}

/** spostamento voluto al tempo t: una coordinata lungo la guida o attorno alla cerniera, due (X e Y) per una traiettoria */
export function targetLaw(w: MMotion, law = w.law): ((t: number) => Motion)[] {
  if (w.on.type !== "path") return [(t) => runLaw(law, t)];
  if (w.route) {
    const g = geoOf(w.route);
    let last = NaN, now: [Motion, Motion];
    // lungo il percorso la legge dà la velocità; nelle curve si aggiunge l'accelerazione verso l'interno
    const both = (t: number) => { if (t !== last) { const m = runLaw(law, t), p = g.at(m.s); last = t; now = [{ s: p.x, v: p.tx * m.v, a: p.tx * m.a + p.kx * m.v ** 2 }, { s: p.y, v: p.ty * m.v, a: p.ty * m.a + p.ky * m.v ** 2 }]; } return now; };
    return [(t) => both(t)[0], (t) => both(t)[1]];
  }
  const ys = law.map((s) => ({ ...s, to: s.y ?? 0 }));
  // con la stessa legge nei due versi ogni tratto è dritto, tranne quelli che fanno da raccordo
  return w.smooth ? [spline(law), spline(ys)] : [(t) => runLaw(law, t), (t) => runLaw(law, t, "y")];
}
/** curva chiusa per le posizioni, con velocità e accelerazione continue: polinomi di terzo grado nel tempo */
function spline(law: MotionStep[]): (t: number) => Motion {
  const n = law.length, h = law.map((s) => s.time), T = lawTime(law), to = (i: number) => law[(i + n) % n]!.to, y = (i: number) => to(i - 1);
  // accelerazioni nei nodi: la velocità è la stessa ai due lati di ognuno
  const M = law.map((_, i) => {
    const r = new Array<number>(n + 1).fill(0), a = h[(i + n - 1) % n]!, b = h[i]!;
    r[(i + n - 1) % n]! += a; r[i]! += 2 * (a + b); r[(i + 1) % n]! += b;
    r[n] = 6 * ((y(i + 1) - y(i)) / b - (y(i) - y(i - 1)) / a);
    return r;
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const k = M[j]![i]! / M[i]![i]!; if (k) for (let c = i; c <= n; c++) M[j]![c]! -= k * M[i]![c]!; }
  const acc = M.map((r, i) => r[n]! / r[i]!);
  return (t) => {
    let u = ((t % T) + T) % T, i = 0;
    while (i < n - 1 && u >= h[i]!) u -= h[i++]!;
    const d = h[i]!, p = y(i), q = y(i + 1), a = acc[i]!, b = acc[(i + 1) % n]!, v = (q - p) / d - (d * (2 * a + b)) / 6;
    return { s: p + u * (v + u * (a / 2 + (u * (b - a)) / (6 * d))), v: v + u * (a + (u * (b - a)) / (2 * d)), a: a + (u * (b - a)) / d };
  };
}

const scale = (m: Motion, k: number): Motion => ({ s: m.s * k, v: m.v * k, a: m.a * k });

/** rotazione del motore dalla posizione disegnata, rad */
export function motorDrive(m: MMotor): (t: number) => Motion {
  const { law } = m;
  if (law) return (t) => scale(runLaw(law, t), Math.PI / 180);
  const w = (m.rpm * 2 * Math.PI) / 60, sw = m.swing;
  return sw ? (t) => scale(runProgram(sw.program, t), (sw.angle * Math.PI) / 180) : (t) => ({ s: w * t, v: w, a: 0 });
}
/** allungamento del cilindro rispetto alla posizione disegnata, mm */
export const cylinderDrive = (c: MCylinder) => (t: number): Motion => c.axis ? runLaw(c.axis.law, t) : scale(runProgram(c.program, t), c.from === "in" ? c.stroke : -c.stroke);

/** gira in continuo a velocità costante: non ha posizioni da raggiungere e non è ricavato da un movimento */
export const isSteady = (doc: MechDoc, m: MMotor) => !m.swing && !m.law && !motionOf(doc, m.id);
/** motore che dà il riferimento in gradi: il primo a rotazione continua */
export const mainMotor = (doc: MechDoc) => working(doc).motors.find((m) => isSteady(doc, m));
