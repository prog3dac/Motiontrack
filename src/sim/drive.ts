/** Leggi di moto degli azionamenti: spostamento, velocità e accelerazione in funzione del tempo. */
import { type MCylinder, type MechDoc, type MMotor, type MotionStep, motionOf, type Profile, type Program } from "../model/doc";

export interface Motion { s: number; v: number; a: number }

/** corsa unitaria nel tempo unitario: [posizione, velocità, accelerazione] per x tra 0 e 1 */
export function profile(kind: Profile, x: number): [number, number, number] {
  switch (kind) {
    case "const": return [x, 1, 0];
    case "harmonic": return [(1 - Math.cos(Math.PI * x)) / 2, (Math.PI / 2) * Math.sin(Math.PI * x), (Math.PI ** 2 / 2) * Math.cos(Math.PI * x)];
    case "cycloidal": return [x - Math.sin(2 * Math.PI * x) / (2 * Math.PI), 1 - Math.cos(2 * Math.PI * x), 2 * Math.PI * Math.sin(2 * Math.PI * x)];
    case "poly5": return [x ** 3 * (10 - 15 * x + 6 * x * x), 30 * x * x * (1 - x) ** 2, 60 * x * (1 - x) * (1 - 2 * x)];
    case "trapezoid": {
      // un terzo del tempo per accelerare, un terzo a velocità costante (1,5), un terzo per frenare
      if (x < 1 / 3) return [2.25 * x * x, 4.5 * x, 4.5];
      if (x <= 2 / 3) return [1.5 * x - 0.25, 1.5, 0];
      return [1 - 2.25 * (1 - x) ** 2, 4.5 * (1 - x), -4.5];
    }
  }
}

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
/** movimento a posizioni al tempo t. Si ripete; se non finisce dov'era partito, come un giro intero, ogni ciclo riparte da lì */
export function runLaw(law: MotionStep[], t: number): Motion {
  const T = lawTime(law), turns = Math.floor(t / T + 1e-12), base = turns * law[law.length - 1]!.to;
  let u = Math.max(0, t - turns * T), from = 0;
  for (const s of law) {
    if (u < s.time) {
      const h = s.to - from;
      if (!h) break;
      const [p, v, a] = profile(s.profile, u / s.time);
      return { s: base + from + h * p, v: (h * v) / s.time, a: (h * a) / s.time ** 2 };
    }
    u -= s.time; from = s.to;
  }
  return { s: base + from, v: 0, a: 0 };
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
export const mainMotor = (doc: MechDoc) => doc.motors.find((m) => isSteady(doc, m));
