/**
 * Dal movimento voluto ai comandi. Il ciclo si calcola con il movimento al posto dell'azionamento (system.ts): qui si legge
 * che cosa deve fare l'azionamento, si controlla che da solo basti a muovere il meccanismo e si ricava una sua legge semplice.
 */
import { activeMotions, driverIds, driverName, type MechDoc, type MMotion, type MotionStep, motionDrivers, motionOf, pointOf, type Program, rampsOf, targetId, targetName } from "../model/doc";
import { netSource } from "../model/chain";
import type { Issue } from "./analysis";
import { type CamMotion, camMotion, camReport, pressLimit } from "./cam";
import { camSteps } from "./camlaw";
import { passSpeed } from "./law";
import { COARSE, coarseness, computeCycle, type Cycle, linkValue, sampleAt, type Sample, unwrap, withBase } from "./cycle";
import { isSteady, lawTime, targetLaw } from "./drive";
import type { Forces } from "./forces";
import { buildSystem, type DriverType, Factor, jacobian, solveMotion, solvePosition, type System } from "./system";

/** posizione di un azionamento dalla partenza, velocità e accelerazione lungo il ciclo: gradi per i motori, mm per gli altri */
export interface DriveSeries { id: string; type: DriverType; pos: number[]; vel: number[]; acc: number[] }

const DEG = 180 / Math.PI;

export function driveSeries(doc: MechDoc, c: Cycle, id: string): DriveSeries {
  const m = doc.motors.find((x) => x.id === id), y = doc.cylinders.find((x) => x.id === id), all = c.samples;
  // un albero con una trasmissione ha già il suo angolo tra le coordinate, anche se è vuoto
  const net = m?.shaft && c.turns.get(m.shaft);
  if (net) { const k = DEG / net.r, of = (f: "q" | "v" | "a") => all.map((s) => s[f][net.i]! * k), q = of("q"); return { id, type: "motor", pos: q.map((x) => x - q[0]!), vel: of("v"), acc: of("a") }; }
  if (m) {
    const a = unwrap(all.map((s) => linkValue(doc, c, s, m.link, "angle")));
    return { id, type: "motor", pos: a.map((x) => x - a[0]!), vel: all.map((s) => linkValue(doc, c, s, m.link, "omega") * DEG), acc: all.map((s) => linkValue(doc, c, s, m.link, "alpha") * DEG) };
  }
  if (y) {
    const a = c.index.get(y.a)! * 2, b = c.index.get(y.b)! * 2, L0 = lengthAt(all[0]!, a, b);
    const vel = all.map((s) => dot(s.q, s.v, a, b) / lengthAt(s, a, b));
    return { id, type: "cylinder", pos: all.map((s) => lengthAt(s, a, b) - L0), vel, acc: all.map((s, i) => (dot(s.v, s.v, a, b) + dot(s.q, s.a, a, b) - vel[i]! ** 2) / lengthAt(s, a, b)) };
  }
  const s = doc.slides.find((x) => x.id === id)!, p = pointOf(doc, s.point)!, k = c.index.get(s.point)! * 2, [ux, uy] = railOf(doc, s.point);
  return { id, type: "slide", pos: all.map((x) => (x.q[k]! - p.x) * ux + (x.q[k + 1]! - p.y) * uy), vel: all.map((x) => x.v[k]! * ux + x.v[k + 1]! * uy), acc: all.map((x) => x.a[k]! * ux + x.a[k + 1]! * uy) };
}
const lengthAt = (s: Sample, a: number, b: number) => Math.hypot(s.q[b]! - s.q[a]!, s.q[b + 1]! - s.q[a + 1]!);
const dot = (u: Float64Array, v: Float64Array, a: number, b: number) => (u[b]! - u[a]!) * (v[b]! - v[a]!) + (u[b + 1]! - u[a + 1]!) * (v[b + 1]! - v[a + 1]!);
function railOf(doc: MechDoc, point: string): [number, number] {
  const on = doc.guides.find((g) => g.point === point)!.on, th = on.type === "ground" ? on.angle / DEG : 0;
  return [Math.cos(th), Math.sin(th)];
}
/** posizione dell'elemento di un movimento voluto lungo il ciclo: mm o gradi dalla partenza, o X e Y per una traiettoria */
function targetSeries(doc: MechDoc, c: Cycle, on: MMotion["on"]): number[][] {
  if (on.type === "path") { const p = pointOf(doc, on.point)!, k = c.index.get(on.point)! * 2; return c.samples.map((s) => [s.q[k]! - p.x, s.q[k + 1]! - p.y]); }
  if (on.type === "slide") { const p = pointOf(doc, on.point)!, k = c.index.get(on.point)! * 2, [ux, uy] = railOf(doc, on.point); return c.samples.map((s) => [(s.q[k]! - p.x) * ux + (s.q[k + 1]! - p.y) * uy]); }
  const a = unwrap(c.samples.map((s) => linkValue(doc, c, s, on.link, "angle")));
  return a.map((x) => [x - a[0]!]);
}

/**
 * Quanto si muovono gli azionamenti ricavati per ogni unità dei movimenti voluti (determinante, se sono più di uno).
 * Dove è zero l'azionamento sta fermo mentre l'uscita si muove: è un punto morto, e il comando da solo non decide il verso.
 */
function leverage(s: System, c: Cycle): number[] {
  const first = s.rows.length - s.motorRows, own = s.drivers.flatMap((d, i) => (d.motion ? [i] : []));
  return c.samples.map(({ q, drive }) => {
    const f = new Factor(jacobian(s, q, drive), s.n);
    const M = own.map((i) => {
      const x = f.solve(s.rows.map((_, r) => (r === first + i ? 1 : 0)));
      return own.map((j) => { const d = s.drivers[j]!; let v = 0; d.jac(q, drive, (co, k) => { const n = s.col[co]!; if (n >= 0) v += k * x[n]!; }); return v / d.arm(q); });
    });
    return det(M);
  });
}
function det(m: number[][]): number {
  const a = m.map((r) => [...r]);
  let d = 1;
  for (let i = 0; i < a.length; i++) {
    let p = i;
    for (let r = i + 1; r < a.length; r++) if (Math.abs(a[r]![i]!) > Math.abs(a[p]![i]!)) p = r;
    if (!a[p]![i]) return 0;
    if (p !== i) { [a[p], a[i]] = [a[i]!, a[p]!]; d = -d; }
    d *= a[i]![i]!;
    for (let r = i + 1; r < a.length; r++) { const k = a[r]![i]! / a[i]![i]!; for (let j = i; j < a.length; j++) a[r]![j]! -= k * a[i]![j]!; }
  }
  return d;
}

const num = (x: number, dec = 1) => x.toFixed(dec).replace(".", ",");

/** avvisi sulla durata del ciclo: azionamenti che non tornano insieme alla partenza, o troppo diversi tra loro */
export function checkCycle(doc: MechDoc, c: Cycle): Issue[] {
  if (c.stop !== null || c.limits) return [];
  const out: Issue[] = [], ids = driverIds(doc), names = ids.map((id) => driverName(doc, id)).join(", "), deg = coarseness(doc, c), turning = doc.motors.filter((m) => isSteady(doc, m)).length;
  if (deg > COARSE * 1.05) out.push({ level: "warning", ids, text: `${turning > 1 ? "Le velocità degli azionamenti" : "Le durate degli azionamenti"} sono molto diverse: tra un istante calcolato e il successivo il motore più veloce gira di ${num(deg, 0)}°. Massimi e traiettorie sono approssimati: avvicina le velocità o simula le parti in fogli separati.` });
  // con le trasmissioni l'avviso c'è già e parla dei rapporti
  if (!c.closed && !doc.belts.length) out.push({ level: "warning", ids, text: ids.length > 1
    ? `${names} non tornano insieme alla partenza in un tempo ragionevole: si vedono i primi ${num(c.period, 1)} s e alla ripetizione c'è un salto. Scegli velocità o durate in un rapporto semplice, per esempio 30 e 60 g/min.`
    : "Dopo più giri il meccanismo non torna alla posizione di partenza: alla ripetizione c'è un salto. Di solito passa da un punto morto: cambia un po' le misure." });
  return out;
}

/** avvisi che si possono dare solo a ciclo calcolato: movimenti irraggiungibili, punti morti del comando, limiti degli assi */
export function checkDrives(doc: MechDoc, c: Cycle, forces: Forces | null = null): Issue[] {
  const out: Issue[] = [], warn = (text: string, ids: string[]) => out.push({ level: "warning", text, ids });
  const used = activeMotions(doc), idOf = (w: MMotion) => targetId(w.on);
  if (used.length) {
    if (c.stop !== null) for (const w of used) {
      const at = targetLaw(w).map((f) => num(f(c.stop!).s)), u = unitOf(w);
      warn(`Il movimento voluto di ${targetName(doc, w.on)} non è raggiungibile: dopo ${num(c.stop, 2)} s si ferma a ${at.length > 1 ? `X ${at[0]}, Y ${at[1]}` : at[0]}${u}. Riduci la corsa o cambia le misure${doc.cams.length ? "; attraverso una camma in sosta il movimento non si può ricavare" : ""}.`, [idOf(w)]);
    } else {
      const k = leverage(buildSystem(doc), c), top = Math.max(...k.map(Math.abs)), names = used.flatMap((w) => motionDrivers(w).map((x) => driverName(doc, x))).join(" e ");
      const mid = k.map(Math.abs).sort((a, b) => a - b)[k.length >> 1]!, flips = (j: number) => j > 0 && k[j]! * k[j - 1]! < 0, low = (j: number) => Math.min(Math.abs(k[j]!), Math.abs(k[j - 1] ?? Infinity)) < mid;
      const weak = k.findIndex((x, j) => Math.abs(x) <= 1e-6 * mid || (flips(j) && low(j))), steep = k.findIndex((x, j) => (Math.abs(x) === top && top > 100 * mid) || (flips(j) && !low(j)));
      if (weak >= 0) warn(`${names}: ${num(c.samples[weak]!.t, 2)} s dopo la partenza c'è un punto morto. Lì la spinta non muove il meccanismo e il comando da solo non decide da che parte prosegue. Riduci la corsa o ricava un altro azionamento.`, used.map(idOf));
      if (steep >= 0) warn(`${names}: ${num(c.samples[steep]!.t, 2)} s dopo la partenza il movimento voluto arriva a un punto morto, dove velocità e accelerazione richieste crescono senza limite. Riduci un po' la corsa.`, used.map(idOf));
    }
  }
  // il profilo ricavato si rimette in moto: l'uscita deve fare quello che si è chiesto
  for (const k of doc.cams) {
    const w = motionOf(doc, k.id);
    // le due camme di una traiettoria si controllano insieme
    if (!w || w.second === k.id || !camMotion(doc, k)) continue;
    const g = gapOf(doc, c, w, camSteps(doc, k, w.law)), u = unitOf(w), span = Math.max(...(w.route ? w.route.points.map((p) => Math.hypot(p.x, p.y)) : w.law.map((s) => Math.hypot(s.to, s.y ?? 0))));
    if (c.stop !== null || c.limits || g.value > 1e-3 * span) warn(`${motionDrivers(w).map((x) => driverName(doc, x)).join(" e ")}: con il profilo ricavato ${targetName(doc, w.on)} ${c.stop !== null || c.limits ? "si blocca" : `si scosta fino a ${num(g.value, 2)}${u}`}. Il movimento passa da un punto morto, dove il cedente non decide da che parte prosegue: riduci la corsa.`, [...motionDrivers(w), idOf(w)]);
  }
  // con una trasmissione mossa dal meccanismo la durata si conosce solo dopo il calcolo
  if (!c.closed && c.stop === null && [...c.turns.keys()].some((s) => { const x = netSource(doc, s); return !x?.motor || !!motionOf(doc, x.motor.id); }))
    warn("Con questi rapporti gli alberi mossi dal meccanismo non tornano insieme alla partenza in un numero ragionevole di giri: alla ripetizione c'è un salto. Prova diametri, o denti, con un rapporto più semplice.", doc.belts.map((b) => b.id));
  for (const id of driverIds(doc)) {
    const y = doc.cylinders.find((x) => x.id === id), s = doc.slides.find((x) => x.id === id), axis = y?.axis ?? s?.axis;
    if (!axis) continue;
    const d = driveSeries(doc, c, id), ids = [y ? y.id : s!.point], name = driverName(doc, id);
    const worst = (v: number[]) => v.reduce((b, x, i) => (Math.abs(x) > Math.abs(v[b]!) ? i : b), 0);
    const over = (v: number[], limit: number | undefined, what: string, unit: string, k = 1) => {
      if (limit === undefined || c.stop !== null) return;
      const i = worst(v), x = Math.abs(v[i]!) * k;
      if (x > limit * (1 + 1e-6)) warn(`${name}: ${what} arriva a ${num(x)} ${unit}, oltre il limite di ${num(limit)} ${unit}, dopo ${num(c.samples[i]!.t, 2)} s.`, ids);
    };
    const run = Math.max(...d.pos) - Math.min(...d.pos);
    if (axis.stroke !== undefined && run > axis.stroke * (1 + 1e-6)) warn(`${name}: servono ${num(run)} mm di corsa, più dei ${num(axis.stroke)} mm disponibili.`, ids);
    over(d.vel, axis.speed, "la velocità", "mm/s");
    over(d.acc, axis.accel, "l'accelerazione", "m/s²", 1e-3);
    const f = forces?.drivers.find((x) => x.id === id);
    if (f) over(f.effort, axis.force, "la spinta", "N");
  }
  return out;
}

export interface Fixed {
  /** meccanismo in cui l'azionamento ha una legge sua e il movimento voluto non c'è più */
  doc: MechDoc;
  /** scarto massimo dal movimento voluto (mm o gradi) e istante in cui cade; null se con quella legge il meccanismo non si muove */
  gap: { value: number; t: number } | null;
}
/**
 * Legge propria che più somiglia a quella ricavata: stesse posizioni alla fine di ogni tratto, stessi tempi. Per un cilindro
 * pneumatico sono corsa e tempi. Tra una posizione e l'altra il movimento a valle si scosta un po': lo dice `gap`.
 * Restituisce il motivo se non si può.
 */
export function fixDrive(doc: MechDoc, c: Cycle, motion: string): Fixed | string {
  const w = doc.motions.find((x) => x.id === motion)!, ids = motionDrivers(w);
  if (w.route) return "Una traiettoria a tabella non si riduce a poche posizioni: il comando completo è nel CSV.";
  if (w.smooth) return "Una curva continua non si riduce a poche posizioni: il comando completo è nel CSV.";
  if (doc.cams.some((x) => ids.includes(x.id))) return fixCams(doc, w);
  if (c.stop !== null) return "Il movimento voluto non è raggiungibile.";
  const s = buildSystem(doc), T = lawTime(w.law), out = structuredClone(doc);
  if (Math.abs(c.period / T - Math.round(c.period / T)) > 1e-6) return "I tempi non sono compatibili con quelli degli altri azionamenti.";
  out.motions = out.motions.filter((x) => x.id !== motion);
  for (const id of ids) {
    const why = settle(id);
    if (why) return why;
  }
  const g = computeCycle(out);
  if (!g || g.stop !== null) return { doc: out, gap: null };
  return { doc: out, gap: gapOf(out, g, w, w.law) };

  function settle(id: string): string | null {
    const series = driveSeries(doc, c, id);
    let t = 0;
    const speeds: number[] = [];
    const ends = w.law.map((x) => {
      t += x.time;
      const k = sampleAt(c, Math.min(t, c.period * (1 - 1e-12))), q = solvePosition(s, k.q, t) ?? k.q, f = k.t / c.period;
      const m = solveMotion(s, q, t);
      speeds.push(m.singular ? 0 : driveSeries(doc, { ...c, samples: [c.samples[0]!, { ...k, q, v: m.v, a: m.a }] }, id).vel[1]!);
      // il giro intero si legge dalla serie, la posizione precisa dalle coordinate
      const near = series.pos[Math.round(f * (series.pos.length - 1))]!, one = driveSeries(doc, { ...c, samples: [c.samples[0]!, { ...k, q }] }, id).pos[1]!;
      const exact = series.type === "motor" ? one + 360 * Math.round((near - one) / 360) : one;
      return Math.round(exact * 1e4) / 1e4 || 0;
    });
    const law = w.law.map((x, i): MotionStep => ({ time: x.time, to: ends[i]!, ...shapeOf(x), ...passAt(w.law, i, Math.abs(speeds[i]!)) }));
    const m = out.motors.find((x) => x.id === id), y = out.cylinders.find((x) => x.id === id), z = out.slides.find((x) => x.id === id);
    if (m) { m.law = law; delete m.plan; } else if (z) { z.axis.law = law; delete z.axis.plan; } else if (y?.axis) { y.axis.law = law; delete y.axis.plan; }
    else {
      const p = asProgram(law);
      if (!p) return `${driverName(doc, id)} è pneumatico e ha solo due posizioni: questo movimento ne chiede di più. Usa un attuatore lineare.`;
      if (y!.hold && Math.abs(p.stroke - y!.stroke) > 0.01) return `${driverName(doc, id)} ha la corsa bloccata a ${num(y!.stroke)} mm e questo movimento ne chiede ${num(p.stroke)}: sblocca la corsa dal suo pannello.`;
      Object.assign(y!, p, y!.hold && { stroke: y!.stroke });
    }
    return null;
  }
}
/** legge e raccordi di un tratto da rifare a posizioni; un tratto ricavato da un metodo diventa una corsa normale */
const shapeOf = (s: MotionStep) => ({ profile: s.run && s.profile === "const" ? "cycloidal" as const : s.profile, ...(s.run ? {} : rampsOf(s)) });
/** dove il movimento voluto passa senza fermarsi passa anche l'azionamento, alla sua velocità */
const passAt = (law: MotionStep[], i: number, speed: number) => ((law[i]!.run ? law[i]!.run![1] : passSpeed(law, i, "time")) && speed > 1e-6 ? { pass: speed } : {});
const unitOf = (w: MMotion) => (w.on.type === "turn" ? "°" : " mm");
/** scarto massimo tra il moto di un meccanismo e un movimento voluto */
function gapOf(doc: MechDoc, c: Cycle, w: MMotion, law: MotionStep[]): { value: number; t: number } {
  const want = targetLaw(w, law);
  let gap = { value: 0, t: 0 };
  targetSeries(doc, c, w.on).forEach((x, i) => { const at = c.samples[i]!.t, e = Math.hypot(...x.map((v, k) => v - want[k]!(at).s)); if (e > gap.value) gap = { value: e, t: at }; });
  return gap;
}
/** la camma ricavata diventa una legge a tratti, con le stesse alzate a fine tratto */
function fixCams(doc: MechDoc, w: MMotion): Fixed | string {
  const out = structuredClone(doc), cams = motionDrivers(w).map((id) => doc.cams.find((x) => x.id === id));
  for (const c of cams) {
    const m = c && camMotion(doc, c);
    if (!m) return "La camma non si può ricavare: il motivo è negli avvisi in alto.";
    const k = out.cams.find((x) => x.id === c.id)!, steps = m.law.steps;
    let at = 0;
    const nodes = steps.map((s) => { at += s; return m.law.at(at - 1e-6); }), speeds = nodes.map((x) => (x[1] * Math.PI) / 180), ends = nodes.map((x) => x[0]), low = Math.min(...ends), last = ends[ends.length - 1]!;
    k.phase = 0; delete k.plan;
    const unit = c.mm ? m.unit : 1;
    k.law = steps.map((deg, i) => ({ deg, to: Math.max(0, Math.round((Math.abs(ends[i]! - last) < 1e-5 ? last - low : ends[i]! - low) * unit * 1e4) / 1e4), ...shapeOf(w.law[i]!), ...passAt(w.law, i, Math.abs(speeds[i]!) * unit) }));
  }
  out.motions = out.motions.filter((x) => x.id !== w.id);
  const g = computeCycle(out);
  return { doc: out, gap: !g || g.stop !== null || g.limits ? null : gapOf(out, g, w, camSteps(doc, cams[0]!, w.law)) };
}

/**
 * Raggio base più piccolo, a passi del 5%, con cui una camma che gira resta nei limiti di pressione e non ha sottotaglio.
 * Il cedente si sposta con le aste uguali, quindi ogni prova ricava di nuovo la legge. Null se non c'è.
 */
export function proposeBase(doc: MechDoc, id: string): number | null {
  const start = camMotion(doc, doc.cams.find((x) => x.id === id)!);
  if (!start || start.linear) return null;
  const fits = (base: number): boolean => {
    const d = moved(doc, id, base), c = d?.cams.find((x) => x.id === id), m = c && camMotion(d!, c);
    return !!m && clean(c, m);
  };
  const from = Math.max(5, start.law.top * start.unit * 0.5);
  for (let b = from; b < 12 * from + start.base; b *= 1.05) { const r = Math.ceil(b * 2) / 2; if (fits(r)) return r; }
  return null;
}
function clean(c: MechDoc["cams"][number], m: CamMotion): boolean {
  if (!(m.base > 0) || (c.type === "rib" && !(m.base - c.rib! - 2 * c.roller > 0))) return false;
  const r = camReport(c, m);
  return r.press <= pressLimit(m) && r.radius >= 0;
}
/** il meccanismo con la camma portata a quel raggio base; la legge ricavata cambia con la posizione, quindi si ripete */
function moved(doc: MechDoc, id: string, base: number): MechDoc | null {
  let d = doc;
  for (let i = 0; i < 6; i++) {
    const m = camMotion(d, d.cams.find((x) => x.id === id)!);
    if (!m) return null;
    if (Math.abs(m.base - base) < 1e-6) break;
    const q = withBase(d, id, base);
    if (!q) return null;
    d = { ...d, points: d.points.map((p, j) => (p.kind === "ground" ? p : { ...p, x: q[2 * j]!, y: q[2 * j + 1]! })) };
  }
  return d;
}
/** corsa e tempi di un cilindro che va da una posizione all'altra e torna; null se le posizioni sono più di due */
function asProgram(law: MotionStep[]): { stroke: number; from: "in" | "out"; program: Program } | null {
  const p: Program = { delay: 0, out: 0, hold: 0, back: 0, rest: 0, profile: "cycloidal" }, eps = 1e-3;
  let from = 0, far = 0;
  for (const s of law) {
    const still = Math.abs(s.to - from) < eps;
    if (still) { if (!p.out) p.delay += s.time; else if (!p.back) p.hold += s.time; else p.rest += s.time; }
    else if (!p.out) { p.out = s.time; p.profile = s.profile; far = s.to; }
    else if (!p.back && Math.abs(s.to) < eps) p.back = s.time;
    else return null;
    from = s.to;
  }
  return p.out && p.back ? { stroke: Math.abs(far), from: far > 0 ? "in" : "out", program: p } : null;
}
export const isDerived = (doc: MechDoc, driver: string) => !!motionOf(doc, driver);
