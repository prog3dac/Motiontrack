/** Leggi del meccanismo sullo stesso asse: a ogni camma e a ogni movimento una corsia, con la sua fase nel ciclo comune. */
import type { Route } from "../model/route";
import { drivenBy } from "../model/chain";
import { driverName, linkOf, type MCam, type MechDoc, motionOf, type MotionStep, type Program, targetId, targetName, working } from "../model/doc";
import type { Plan } from "../model/plan";
import { leadOf } from "../model/motors";
import { motorAt } from "../model/shafts";
import { followerOf } from "./cam";
import { camLaw } from "./camlaw";
import { repeats } from "./cycle";
import { isSteady, lawTime, targetLaw } from "./drive";
import { type Axis, endOf, type LawMode, lawSpan, type LawStep, lawValue } from "./law";

export interface Lane {
  /** camma, movimento voluto, motore, attuatore o cilindro */
  id: string;
  kind: "cam" | "motion" | "motor" | "slide" | "cylinder";
  name: string;
  unit: "mm" | "°";
  /** elemento da scegliere sul foglio per vederne il pannello */
  target: string;
  law: LawStep[];
  mode: LawMode;
  /** coordinate: due per una traiettoria */
  axes: Axis[];
  path: boolean;
  /** traiettoria continua: passa dai nodi senza fermarsi */
  smooth: boolean;
  /** durata di una ripetizione, s; null se non si sa quando la legge viene percorsa */
  period: number | null;
  /** punto della legge nella posizione disegnata */
  phase: number;
  /** metodo da cui si ricava la legge: si modifica quello */
  plan?: Plan;
  /** traiettoria a tabella: la forma. La legge è in millimetri percorsi */
  route?: Route;
  /** perché qui si vede soltanto */
  fixed?: string;
  /** posizione, velocità e accelerazione nel punto `u` della legge, per unità di durata */
  value: (u: number, c: Axis) => [number, number, number];
}
export interface LaneGroup { lanes: Lane[]; /** lunghezza dell'asse */ span: number; unit: "s" | "°" | "mm" }

/** ripetizioni oltre le quali un ciclo comune non si legge più */
const MOST = 12;
/** durata di un giro della camma, s; null se il suo albero non gira a velocità costante */
export function camPeriod(doc: MechDoc, c: MCam): number | null {
  if (c.linear) return null;
  const m = motorAt(doc, c.link), by = m || !doc.belts.length ? null : drivenBy(doc, linkOf(doc, c.link)?.shaft ?? ""), rpm = m ? isSteady(doc, m) && m.rpm : by ? isSteady(doc, by.motor) && by.motor.rpm * by.ratio : 0;
  return rpm ? 60 / Math.abs(rpm) : null;
}
export const camUnit = (doc: MechDoc, c: MCam): "mm" | "°" => (followerOf(doc, c)?.type === "rocker" && !c.mm ? "°" : "mm");
/** programma di un cilindro, o di un motore che va avanti e indietro, scritto a tratti */
function programSteps(p: Program, to: number): MotionStep[] {
  return ([[p.delay, 0], [p.out, to], [p.hold, to], [p.back, 0], [p.rest, 0]] as const).filter(([t]) => t > 0).map(([time, x]) => ({ time, to: x, profile: p.profile }));
}

/** corsie degli elementi di `doc`; `shown` lascia fuori quelli nascosti */
export function lanesOf(whole: MechDoc, shown: (id: string) => boolean = () => true): Lane[] {
  const doc = working(whole), out: Lane[] = [];
  const timed = (x: Pick<Lane, "id" | "kind" | "name" | "unit" | "target"> & { law: MotionStep[]; plan?: Plan; fixed?: string }) => {
    if (x.law.length) out.push({ mode: "time", axes: ["to"], path: false, smooth: false, period: lawTime(x.law), phase: 0, value: (u, c) => lawValue(x.law, u, c, "time"), ...x });
  };
  for (const c of doc.cams) {
    const w = motionOf(doc, c.id), rule = camLaw(doc, c), mode = c.linear ? "line" : "loop", unit = camUnit(doc, c), base = { id: c.id, kind: "cam" as const, name: c.name, target: c.id, axes: ["to" as const], path: false, smooth: false, period: camPeriod(doc, c) };
    if (!shown(c.id)) continue;
    if (!w) { out.push({ ...base, unit, law: c.law, ...(c.plan ? { plan: c.plan } : {}), mode, phase: c.linear ? 0 : c.phase, value: (u, k) => lawValue(c.law, u, k, mode) }); continue; }
    if (typeof rule === "string") continue;
    const R = Math.PI / 180;
    let at = 0;
    const law = rule.steps.map((deg): LawStep => { at += deg; return { deg, to: Math.round(rule.at(at - 1e-6)[0] * 1e4) / 1e4, profile: "poly5" }; });
    out.push({ ...base, unit: followerOf(doc, c)?.type === "rocker" ? "°" : "mm", law, mode: "loop", phase: 0, fixed: `Si ricava dal movimento voluto di ${targetName(doc, w.on)}: modifica quello`, value: (u) => { const [s, v, a] = rule.at(u); return [s, v * R, a * R * R]; } });
  }
  for (const w of doc.motions) {
    if (!shown(targetId(w.on)) || !w.law.length) continue;
    const path = w.on.type === "path" && !w.route, cam = doc.cams.find((c) => c.id === w.driver), T = lawTime(w.law), rules = path && w.smooth ? targetLaw(w) : null;
    out.push({ id: w.id, kind: "motion", name: targetName(doc, w.on), unit: w.on.type === "turn" ? "°" : "mm", target: targetId(w.on), law: w.law, ...(w.plan ? { plan: w.plan } : {}), ...(w.route ? { route: w.route } : {}), mode: "time", axes: path ? ["to", "y"] : ["to"], path, smooth: !!rules, period: cam ? camPeriod(doc, cam) ?? T : T, phase: 0,
      value: (u, c) => { if (!rules) return lawValue(w.law, u, c, "time"); const m = rules[c === "y" ? 1 : 0]!(u); return [m.s, m.v, m.a]; } });
  }
  for (const m of doc.motors) {
    if (m.belt || leadOf(doc, m) || motionOf(doc, m.id) || !shown(m.id)) continue;
    const base = { id: m.id, kind: "motor" as const, name: driverName(doc, m.id), unit: "°" as const, target: m.link || m.pivot };
    if (m.law) timed({ ...base, law: m.law, ...(m.plan ? { plan: m.plan } : {}) }); else if (m.swing) timed({ ...base, law: programSteps(m.swing.program, m.swing.angle), fixed: "Va avanti e indietro: tempi e corsa si cambiano dal pannello, oppure scegli il moto «A posizioni»" });
  }
  for (const s of doc.slides) if (!motionOf(doc, s.id) && shown(s.point)) timed({ id: s.id, kind: "slide", name: s.name, unit: "mm", target: s.point, law: s.axis.law, ...(s.axis.plan ? { plan: s.axis.plan } : {}) });
  for (const c of doc.cylinders) {
    if (motionOf(doc, c.id) || !shown(c.id)) continue;
    const base = { id: c.id, kind: "cylinder" as const, name: c.name, unit: "mm" as const, target: c.id };
    timed(c.axis ? { ...base, law: c.axis.law, ...(c.axis.plan ? { plan: c.axis.plan } : {}) } : { ...base, law: programSteps(c.program, c.from === "in" ? c.stroke : -c.stroke), fixed: "Cilindro pneumatico: ha solo corsa e tempi, che si cambiano dal pannello" });
  }
  // prima quelle che si modificano
  return out.sort((a, b) => Number(!!a.fixed) - Number(!!b.fixed));
}

/** corsie che si possono mettere in fase: hanno un ciclo comune breve. Le altre restano da sole, ognuna sul suo asse */
export function groupLanes(lanes: Lane[]): LaneGroup[] {
  const out: LaneGroup[] = [];
  for (const l of lanes) {
    if (l.period === null) { out.push({ lanes: [l], span: lawSpan(l.law), unit: l.mode === "line" ? "mm" : "°" }); continue; }
    const near = out.find((g) => {
      if (g.unit !== "s") return false;
      const all = [...g.lanes.map((x) => x.period!), l.period!], k = repeats(all, MOST), T = k && Math.max(...all) * k;
      if (!T || T / Math.min(...all) > MOST + 1e-6) return false;
      g.span = T;
      return true;
    });
    if (near) near.lanes.push(l); else out.push({ lanes: [l], span: l.period, unit: "s" });
  }
  return out;
}
/** unità di durata della legge per ogni unità dell'asse */
export const pace = (g: LaneGroup, l: Lane) => (g.unit === "s" ? lawSpan(l.law) / l.period! : 1);
/** punto della legge percorso nel punto `t` dell'asse. Una legge che non si sa quando viene percorsa parte dal suo inizio */
export const lawPoint = (g: LaneGroup, l: Lane, t: number) => (g.unit === "s" ? l.phase : 0) + t * pace(g, l);
/** punti dell'asse in cui cade il punto `u` della legge: uno per ripetizione */
export function spots(g: LaneGroup, l: Lane, u: number): number[] {
  // la legge di una camma lineare non si ripete
  if (l.mode === "line") return [Math.max(0, Math.min(g.span, u))];
  const T = lawSpan(l.law), k = pace(g, l), out: number[] = [], e = g.span * 1e-9, first = u - (g.unit === "s" ? l.phase : 0);
  for (let n = Math.floor((-e * k - first) / T); ; n++) { const t = (first + n * T) / k; if (t > g.span + e) break; if (t >= -e) out.push(Math.max(0, Math.min(g.span, t))); }
  return out;
}
/** intervalli dell'asse occupati da un tratto; `end` è dove finisce, anche fuori dall'asse */
export function pieces(g: LaneGroup, l: Lane, i: number): { a: number; b: number; end: number }[] {
  const T = lawSpan(l.law), k = pace(g, l), to = endOf(l.law, i) - (g.unit === "s" ? l.phase : 0), from = to - ("deg" in l.law[i]! ? (l.law[i] as { deg: number }).deg : (l.law[i] as MotionStep).time), out: { a: number; b: number; end: number }[] = [];
  for (let n = Math.floor(-to / T) - 1; (from + n * T) / k < g.span; n++) { const a = Math.max(0, (from + n * T) / k), end = (to + n * T) / k, b = Math.min(g.span, end); if (b - a > g.span * 1e-6) out.push({ a, b, end }); }
  return out;
}
