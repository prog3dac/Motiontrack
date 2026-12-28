/**
 * Ingranaggi: un treno di ruote sulle cerniere a telaio, ognuna a contatto con la successiva. È una trasmissione (`MBelt`) con un modulo:
 * diametro primitivo e verso di ogni ruota si ricavano da modulo, denti e corone interne, e il resto del calcolo è quello di `belts.ts`.
 */
import { type MBelt, type MBeltWheel, type MechDoc, pointOf } from "./doc";

interface XY { x: number; y: number }
type Gear = Pick<MBeltWheel, "d" | "z" | "ring" | "out">;
export const MIN_TEETH = 6, MAX_TEETH = 2000;
/** moduli unificati, serie principale ISO 54 */
export const MODULES = [0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50];

/** diametri primitivi e versi del treno: due ruote esterne girano al contrario, con una corona interna nello stesso verso */
export function tuneGears(module: number, wheels: Gear[]): void {
  let out = false;
  wheels.forEach((w, i) => {
    w.d = module * w.z!;
    if (i && !w.ring && !wheels[i - 1]!.ring) out = !out;
    if (out) w.out = true; else delete w.out;
  });
}
/** interasse di due ruote a contatto: somma dei raggi primitivi, o differenza se una è una corona interna */
export const meshSpan = (a: Gear, b: Gear) => (a.ring || b.ring ? Math.abs(a.d - b.d) : a.d + b.d) / 2;

/** perché il treno non può funzionare così, o null */
export function gearFault(d: MechDoc, b: MBelt): string | null {
  const w = b.wheels, at = (x: MBeltWheel) => pointOf(d, x.point)!, gap = (x: MBeltWheel, y: MBeltWheel) => Math.hypot(at(x).x - at(y).x, at(x).y - at(y).y);
  for (const [i, y] of w.entries()) for (const [j, x] of w.slice(0, i).entries()) {
    const names = `${at(x).name} e ${at(y).name}`, L = gap(x, y), ring = x.ring ? x : y.ring ? y : null, pin = ring === x ? y : x;
    if (j === i - 1) {
      if (x.ring && y.ring) return `in ${names} ci sono due corone interne: non possono ingranare tra loro`;
      if (ring && ring.z! <= pin.z!) return `la corona interna in ${at(ring).name} deve avere più denti della ruota in ${at(pin).name}`;
      if (Math.abs(L - meshSpan(x, y)) > 1e-5 * Math.max(1, L)) return `le ruote in ${names} non sono a contatto: con questi denti l'interasse è ${+meshSpan(x, y).toFixed(3)} mm. Riscrivi il numero di denti per rimetterle a posto`.replace(/(\d)\.(\d)/, "$1,$2");
    } else if (!(x.ring && y.ring) && (ring ? L + pin.d / 2 > ring.d / 2 - 1e-6 && L < (ring.d + pin.d) / 2 + 1e-6 : L < (x.d + y.d) / 2 + 1e-6)) return `le ruote in ${names} si toccano, ma non ingranano una con l'altra. Allontana i centri o riduci i denti`;
  }
  return null;
}
/** se sparisce una ruota in mezzo, il treno si interrompe: resta il tratto più lungo */
export function longestTrain(b: MBelt, ok: (w: MBeltWheel) => boolean): MBeltWheel[] {
  let best: MBeltWheel[] = [], run: MBeltWheel[] = [];
  for (const w of b.wheels) { run = ok(w) ? [...run, w] : []; if (run.length > best.length) best = run; }
  return best;
}
/** modulo unificato e denti di due ruote uguali per un interasse: quelli che lo cambiano meno, con denti vicini a 24 */
export function gearsFor(L: number): { module: number; z: number } {
  const all = MODULES.flatMap((module) => { const z = Math.round(L / module); return z >= 17 && z <= 40 ? [{ module, z, off: Math.abs(z * module - L) }] : []; });
  if (!all.length) return { module: L / 20, z: 20 };
  const { module, z } = all.reduce((a, b) => (b.off < a.off - 1e-9 || (Math.abs(b.off - a.off) <= 1e-9 && Math.abs(b.z - 24) < Math.abs(a.z - 24)) ? b : a));
  return { module, z };
}
/** denti di una ruota che ingrana con `mate` a questo interasse */
export function teethAt(module: number, mate: Gear, L: number, ring = false): number {
  const sum = Math.round((2 * L) / module), z = ring ? mate.z! + sum : mate.ring ? mate.z! - sum : sum - mate.z!;
  return ring ? Math.max(mate.z! + 1, z) : Math.max(MIN_TEETH, mate.ring ? Math.min(mate.z! - 1, z) : z);
}
/** centro trascinato: resta a contatto con l'unica ruota vicina ferma, girandole attorno. Null se non c'è niente da correggere */
export function orbit(was: MechDoc, moving: ReadonlySet<string>, to: (id: string) => XY): { dx: number; dy: number } | null {
  const hold = was.belts.flatMap((b) => (b.module ? b.wheels.flatMap((w, i) => (moving.has(w.point) ? [b.wheels[i - 1], b.wheels[i + 1]].flatMap((n) => (n && !moving.has(n.point) ? [{ p: to(w.point), o: pointOf(was, n.point)!, L: meshSpan(w, n) }] : [])) : [])) : []));
  if (hold.length !== 1) return null;
  const { p, o, L } = hold[0]!, r = Math.hypot(p.x - o.x, p.y - o.y);
  return r > 1e-9 ? { dx: ((p.x - o.x) * (L - r)) / r, dy: ((p.y - o.y) * (L - r)) / r } : null;
}
