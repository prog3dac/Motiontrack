/** Grandezze ricavate dal ciclo: corse, punti morti, massimi, tabella dei dati. */
import { springNoun, camMarks, corePoints, driverName, motionOf, isCamBody, type MechDoc, guideOf, linkOf, pointOf, slotEnds, slotOf, working } from "../model/doc";
import { slotPath } from "../model/slots";
import { camSeries } from "./cam";
import { type Cycle, linkValue, pointValue, type Sample, unwrap } from "./cycle";
import { mainMotor } from "./drive";
import { driveSeries } from "./inverse";
import { driverTotals, type Forces } from "./forces";
import { buildSystem } from "./system";

/** angolo assoluto (rispetto a +X, antiorario) della manovella nella posizione disegnata; 0 se il motore sta su un albero vuoto, che non ha una direzione */
export function crankAngle0(doc: MechDoc): number {
  const m = mainMotor(doc)!, p = pointOf(doc, m.pivot)!, l = linkOf(doc, m.link);
  if (!l) return 0;
  const far = corePoints(doc, l).map((id) => pointOf(doc, id)!)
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
  // con un moto a programma o una camma le soste sono scelte, non punti morti
  if (!doc.cams.length) if (c.byAngle || c.limits) if (vmax > 1e-9) for (let k = 1; k < s.length; k++) {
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
  const ends = slotEnds(doc), marks = camMarks(doc), pts = movingPoints(doc).filter((p) => !ends.has(p.id) && !marks.has(p.id)), links = movingLinks(doc).filter((l) => !isCamBody(doc, l)), cams = doc.cams.map((k) => camSeries(doc, c, k));
  // legge di ogni asse e di ogni azionamento ricavato: è quella da dare al suo controllo
  const laws = [...working(doc).motors.filter((m) => m.law || motionOf(doc, m.id)), ...doc.cylinders.filter((y) => y.axis || motionOf(doc, y.id)), ...working(doc).slides].map((x) => driveSeries(doc, c, x.id));
  const efforts = forces ? driverTotals(doc, forces) : [], geared = efforts.filter((d) => d.shafts.length > 1);
  const head = ["t [s]", ...(main ? ["manovella [°]"] : []),
    ...pts.flatMap((p) => ["x [mm]", "y [mm]", "vx [m/s]", "vy [m/s]", "v [m/s]", "a [m/s²]"].map((h) => `${p.name} ${h}`)),
    ...links.flatMap((l) => ["angolo [°]", "ω [rad/s]", "α [rad/s²]"].map((h) => `asta ${l.name} ${h}`)),
    ...doc.cylinders.map((y) => `cilindro ${y.name} lunghezza [mm]`),
    ...doc.cams.flatMap((k) => [`camma ${k.name} alzata [mm]`, `camma ${k.name} angolo di pressione [°]`]),
    ...laws.flatMap((d) => { const u = d.type === "motor" ? "°" : "mm"; return [`posizione [${u}]`, `velocità [${u}/s]`, `accelerazione [${u}/s²]`].map((h) => `${driverName(doc, d.id)} ${h}`); }),
    ...efforts.map((d) => `${d.name} ${d.type === "motor" ? "coppia [N·m]" : "forza [N]"}`), ...geared.map((d) => `${d.name} potenza [W]`),
    ...(forces?.joints.map((j) => `${pointOf(doc, j.point)!.name} reazione [N]`) ?? []), ...(forces ? doc.cams.map((k) => `camma ${k.name} spinta sul cedente [N]`) : []), ...(forces ? doc.springs.flatMap((r) => [`${springNoun(r)} ${r.name} lunghezza [mm]`, `${springNoun(r)} ${r.name} forza [N]`]) : []), ...(forces ? doc.torsions.flatMap((t) => [`molla ${t.name} freccia [°]`, `molla ${t.name} coppia [N·mm]`]) : []), ...(forces?.lost ? ["potenza persa in attrito [W]", "potenza persa negli smorzatori [W]"] : [])];
  const angles = links.map((l) => unwrap(c.samples.map((s) => linkValue(doc, c, s, l.id, "angle"))));
  const rows = c.samples.map((s, i) => [s.t, ...(main ? [crankAngle(doc, s.angle)] : []),
    ...pts.flatMap((p) => (["x", "y", "vx", "vy", "v", "a"] as const).map((k) => pointValue(s, c.index.get(p.id)!, k))),
    ...links.flatMap((l, j) => [angles[j]![i]!, linkValue(doc, c, s, l.id, "omega"), linkValue(doc, c, s, l.id, "alpha")]),
    ...doc.cylinders.map((y) => cylinderLength(c, s, y)), ...cams.flatMap((k) => [k.lift[i] ?? NaN, k.press[i] ?? NaN]), ...laws.flatMap((d) => [d.pos[i]!, d.vel[i]!, d.acc[i]!]),
    ...efforts.map((d) => d.effort[i]!), ...geared.map((d) => d.power[i]!), ...(forces?.joints.map((j) => j.force[i]!) ?? []), ...(forces?.cams.map((k) => k.force[i]!) ?? []), ...(forces?.springs.flatMap((r) => [r.length[i]!, r.force[i]!]) ?? []), ...(forces?.torsions.flatMap((t) => [t.bend[i]!, t.torque[i]!]) ?? []), ...(forces?.lost ? [forces.lost.rub[i]!, forces.lost.damp[i]!] : [])].map(n).join(";"));
  return "\ufeff" + [head.map(q).join(";"), ...rows].join("\r\n") + "\r\n";
}

/** tratto di asola percorso dal perno nel ciclo, mm dall'estremo `a` */
export function slotUse(doc: MechDoc, c: Cycle, point: string): { min: number; max: number; length: number; name: string } | null {
  const g = guideOf(doc, point);
  if (g?.on.type !== "slot") return null;
  const s = slotOf(doc, g.on.slot)!, xy = (q: Float64Array, id: string) => { const i = c.index.get(id)! * 2; return { x: q[i]!, y: q[i + 1]! }; };
  let min = Infinity, max = -Infinity, length = 0;
  for (const { q } of c.samples) { const w = slotPath(xy(q, s.a), xy(q, s.b), s.c ? xy(q, s.c) : undefined), t = w.along(xy(q, point)); min = Math.min(min, t); max = Math.max(max, t); length = w.length; }
  return { min, max, length, name: s.name };
}
