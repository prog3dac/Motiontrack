/** Grandezze ricavate dal ciclo: corse, punti morti, massimi, tabella dei dati. */
import { type MechDoc, guideOf, linkOf, pointOf } from "../model/doc";
import { type Cycle, linkValue, pointValue, type Sample, unwrap } from "./cycle";
import { mainMotor } from "./drive";
import type { Forces } from "./forces";
import { buildSystem } from "./system";

/** angolo assoluto (rispetto a +X, antiorario) della manovella nella posizione disegnata */
export function crankAngle0(doc: MechDoc): number {
  const m = mainMotor(doc)!, p = pointOf(doc, m.pivot)!;
  const far = linkOf(doc, m.link)!.points.map((id) => pointOf(doc, id)!)
    .reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) > Math.hypot(a.x - p.x, a.y - p.y) + 1e-9 ? b : a), p);
  return (Math.atan2(far.y - p.y, far.x - p.x) * 180) / Math.PI;
}
/** angolo assoluto della manovella, tra 0 e 360; serve un motore a rotazione continua */
export function crankAngle(doc: MechDoc, travelled: number): number {
  const a = (((crankAngle0(doc) + Math.sign(mainMotor(doc)!.rpm) * travelled) % 360) + 360) % 360;
  return a > 359.9995 ? 0 : a;
}

export interface Travel {
  /** spostamenti estremi rispetto alla posizione disegnata, lungo la guida, mm */
  min: number; max: number;
  /** angoli di manovella dei punti morti (velocità nulla sulla guida), senza doppioni */
  dead: { angle: number; at: number }[];
}

/** corsa e punti morti di un punto su una guida a telaio */
export function travelOf(doc: MechDoc, c: Cycle, point: string): Travel | null {
  const g = guideOf(doc, point);
  if (!g || g.on.type !== "ground") return null;
  const i = c.index.get(point)! * 2, p = pointOf(doc, point)!, th = (g.on.angle * Math.PI) / 180;
  const ux = Math.cos(th), uy = Math.sin(th);
  const s = c.samples.map((k) => (k.q[i]! - p.x) * ux + (k.q[i + 1]! - p.y) * uy);
  const v = c.samples.map((k) => k.v[i]! * ux + k.v[i + 1]! * uy);
  let min = Math.min(...s), max = Math.max(...s);
  const dead: Travel["dead"] = [];
  const vmax = Math.max(...v.map(Math.abs));
  // con un moto a programma le soste sono scelte, non punti morti
  if (c.byAngle || c.limits) if (vmax > 1e-9) for (let k = 1; k < s.length; k++) {
    const a = v[k - 1]!, b = v[k]!;
    if (a * b > 0 || a === b) continue;
    const f = a / (a - b), A = c.samples[k - 1]!, B = c.samples[k]!;
    // ai fine corsa del motore la velocità cambia segno perché il motore inverte: non è un punto morto
    if (c.limits && Math.abs(A.v[i]! + B.v[i]!) + Math.abs(A.v[i + 1]! + B.v[i + 1]!) < 1e-9 * vmax) continue;
    const at = s[k - 1]! + (a * f * (B.t - A.t)) / 2;
    min = Math.min(min, at); max = Math.max(max, at);
    const angle = crankAngle(doc, A.angle + f * (B.angle - A.angle));
    if (!dead.some((d) => { const e = Math.abs(d.angle - angle); return Math.min(e, 360 - e) < 0.05; })) dead.push({ angle, at });
  }
  return { min, max, dead: dead.sort((a, b) => a.angle - b.angle) };
}

/** ampiezza dell'oscillazione di un corpo, gradi; null se fa giri completi o non ruota */
export function swingOf(doc: MechDoc, c: Cycle, link: string): number | null {
  const a = unwrap(c.samples.map((s) => linkValue(doc, c, s, link, "angle")));
  const w = Math.max(...a) - Math.min(...a);
  return w >= 359 || w < 1e-6 ? null : w;
}

export function peak(c: Cycle, point: string, k: "v" | "a"): { value: number; travelled: number } {
  const i = c.index.get(point)!;
  let best = { value: -1, travelled: 0 };
  for (const s of c.samples) { const x = pointValue(s, i, k); if (x > best.value) best = { value: x, travelled: s.angle }; }
  return best;
}

/** minimo e massimo di una serie, con l'indice del campione */
export function extremes(v: number[]): { min: number; max: number; iMin: number; iMax: number } {
  let iMin = 0, iMax = 0;
  v.forEach((x, i) => { if (x < v[iMin]!) iMin = i; if (x > v[iMax]!) iMax = i; });
  return { min: v[iMin]!, max: v[iMax]!, iMin, iMax };
}

export const movingPoints = (doc: MechDoc) => {
  const s = buildSystem(doc);
  return doc.points.filter((p) => s.col[2 * s.index.get(p.id)!]! >= 0);
};
export const movingLinks = (doc: MechDoc) => doc.links.filter((l) => l.points.some((id) => pointOf(doc, id)!.kind !== "ground"));

export function cylinderLength(c: Cycle, s: Sample, y: { a: string; b: string }): number {
  const i = c.index.get(y.a)! * 2, j = c.index.get(y.b)! * 2;
  return Math.hypot(s.q[i]! - s.q[j]!, s.q[i + 1]! - s.q[j + 1]!);
}

/** tabella di tutto il ciclo, con punto e virgola e virgola decimale (Excel in italiano) */
export function csv(doc: MechDoc, c: Cycle, forces: Forces | null = null): string {
  const main = mainMotor(doc);
  const n = (x: number) => { const s = x.toFixed(4); return (Number(s) === 0 ? "0,0000" : s.replace(".", ",")); };
  const q = (s: string) => (/[;"\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s);
  const pts = movingPoints(doc), links = movingLinks(doc);
  const head = ["t [s]", ...(main ? ["manovella [°]"] : []),
    ...pts.flatMap((p) => ["x [mm]", "y [mm]", "vx [m/s]", "vy [m/s]", "v [m/s]", "a [m/s²]"].map((h) => `${p.name} ${h}`)),
    ...links.flatMap((l) => ["angolo [°]", "ω [rad/s]", "α [rad/s²]"].map((h) => `asta ${l.name} ${h}`)),
    ...doc.cylinders.map((y) => `cilindro ${y.name} lunghezza [mm]`),
    ...(forces?.drivers.map((d) => `${d.name} ${d.type === "motor" ? "coppia [N·m]" : "forza [N]"}`) ?? []),
    ...(forces?.joints.map((j) => `${pointOf(doc, j.point)!.name} reazione [N]`) ?? [])];
  const angles = links.map((l) => unwrap(c.samples.map((s) => linkValue(doc, c, s, l.id, "angle"))));
  const rows = c.samples.map((s, i) => [s.t, ...(main ? [crankAngle(doc, s.angle)] : []),
    ...pts.flatMap((p) => (["x", "y", "vx", "vy", "v", "a"] as const).map((k) => pointValue(s, c.index.get(p.id)!, k))),
    ...links.flatMap((l, j) => [angles[j]![i]!, linkValue(doc, c, s, l.id, "omega"), linkValue(doc, c, s, l.id, "alpha")]),
    ...doc.cylinders.map((y) => cylinderLength(c, s, y)),
    ...(forces?.drivers.map((d) => d.effort[i]!) ?? []), ...(forces?.joints.map((j) => j.force[i]!) ?? [])].map(n).join(";"));
  return "\ufeff" + [head.map(q).join(";"), ...rows].join("\r\n") + "\r\n";
}
