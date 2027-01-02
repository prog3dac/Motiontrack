/**
 * Metodi per scrivere una legge di moto partendo dalle velocità invece che dalle posizioni.
 * Il metodo sta in `plan`, accanto alla legge; `compile` ne ricava i tratti, e tutto il resto dell'app legge solo quelli.
 */
import { type MotionStep, type Profile, PROFILE_IDS } from "./doc";
import { integrals } from "./profiles";
import { readTable, scaleTable, tableLaw, type TablePlan } from "./table";

/** velocità costante: si scrive quanto dura oppure quanto percorre. Con velocità zero è una sosta */
export interface HoldStep { kind: "hold"; v: number; time?: number; dist?: number }
/** accelerazione costante fino alla velocità del prossimo tratto costante: si scrive l'accelerazione, senza segno, oppure la durata */
export interface RampStep { kind: "ramp"; acc?: number; time?: number }
/** raccordo: tra due velocità costanti regola la velocità, accanto a una rampa regola l'accelerazione */
export interface BlendStep { kind: "blend"; time: number; profile: Profile }
export type PlanStep = HoldStep | RampStep | BlendStep;
/** profilo di velocità. Unità al secondo: gradi o mm */
export interface SpeedPlan {
  type: "speed";
  steps: PlanStep[];
  /** corsa di tutto il ciclo, che si ottiene adattando la durata del tratto costante `close` */
  total: number;
  close?: number;
}
/** posizionamento: spostamenti da fermo a fermo nel tempo più breve consentito dai limiti */
export interface MovePlan {
  type: "move";
  /** posizione di arrivo, misurata da quella disegnata, e sosta che segue */
  moves: { to: number; hold: number }[];
  /** limiti di velocità e accelerazione, al secondo */
  speed: number;
  acc: number;
  /** durata di ogni raccordo dell'accelerazione, s; 0 senza */
  blend: number;
  profile: Profile;
}
export type Plan = SpeedPlan | MovePlan | TablePlan;

export const MAX_PLAN = 36;
export const MAX_MOVES = 12;
const text = (v: number, n = 3) => String(Math.round(v * 10 ** n) / 10 ** n).replace(".", ",").replace("-", "−");

/** tratti della legge, o perché non si può ricavare. `unit` e `speed` servono solo per scrivere il motivo */
export function compile(p: Plan, unit = "", speed = (v: number) => `${text(v)} ${unit}/s`): MotionStep[] | string {
  if (p.type === "speed") return speedLaw(p, unit, speed);
  if (p.type === "table") { const law = tableLaw(p, { v: speed }); return typeof law === "string" ? law : law.map(({ span, to, profile, run }) => ({ time: span, to, profile, run })); }
  const law = moveParts(p).flat();
  return law.some((s) => s.run!.some((v) => v)) ? placed(law, p.moves[p.moves.length - 1]!.to) : "Serve almeno uno spostamento: scrivi una posizione diversa da quella di partenza";
}

/** tratti di ogni spostamento, con la sua sosta. Le posizioni si scrivono dopo */
export function moveParts(p: MovePlan): MotionStep[][] {
  let from = 0;
  return p.moves.map(({ to, hold }) => {
    const h = Math.abs(to - from), sign = Math.sign(to - from), b = p.blend, out: MotionStep[] = [];
    from = to;
    const add = (time: number, profile: Profile, ...r: [number, number, number, number]) => { if (time > 1e-9) out.push({ time, to: 0, profile, run: r.map((v) => sign * v || 0) as [number, number, number, number] }); };
    if (h > 1e-9) {
      // avviandosi fino a V si percorre V·(V/A + b)/2, e altrettanto frenando; se V è bassa i raccordi non arrivano ad A
      const reach = (V: number) => (V >= p.acc * b ? V / p.acc + b : 2 * b);
      let V = p.speed;
      if (V * reach(V) > h) { V = (p.acc * (Math.sqrt(b * b + (4 * h) / p.acc) - b)) / 2; if (V < p.acc * b) V = h / (2 * b); }
      const A = b ? Math.min(p.acc, V / b) : p.acc, ramp = V / A - b, v = (A * b) / 2;
      add(b, p.profile, 0, v, 0, A); add(ramp, "const", v, V - v, 0, 0); add(b, p.profile, V - v, V, A, 0);
      add((h - V * reach(V)) / V, "const", V, V, 0, 0);
      add(b, p.profile, V, V - v, 0, -A); add(ramp, "const", V - v, v, 0, 0); add(b, p.profile, v, 0, -A, 0);
    }
    if (hold > 0) out.push({ time: hold, to: 0, profile: "const", run: [0, 0, 0, 0] });
    return out;
  });
}

function speedLaw(p: SpeedPlan, unit: string, speed: (v: number) => string): MotionStep[] | string {
  const { steps } = p, n = steps.length, holds = steps.flatMap((s, i) => (s.kind === "hold" ? [i] : [])), out: MotionStep[] = [];
  if (!holds.length) return "Serve almeno un tratto a velocità costante, anche una sosta";
  const gap: string[] = [];
  holds.forEach((a, k) => {
    // dal tratto costante al prossimo; dopo l'ultimo si ricomincia dal primo
    const b = holds[(k + 1) % holds.length]!, count = (b - a + n - 1) % n, mid = Array.from({ length: count }, (_, j) => (a + 1 + j) % n), v0 = (steps[a] as HoldStep).v, v1 = (steps[b] as HoldStep).v, d = v1 - v0;
    const say = (t: string) => { gap.push(t); }, run = (i: number, time: number, r: [number, number, number, number], profile: Profile) => { out[i] = { time, to: 0, profile, run: r }; };
    if (!mid.length) { if (Math.abs(d) > 1e-9 * Math.max(1, Math.abs(v0), Math.abs(v1))) say(`Tra i tratti ${a + 1} e ${b + 1} la velocità salta da ${speed(v0)} a ${speed(v1)}: metti in mezzo un raccordo o una rampa`); return; }
    const ramps = mid.filter((i) => steps[i]!.kind === "ramp"), i = ramps[0];
    if (i === undefined) {
      if (mid.length > 1) { say(`I raccordi ${mid.map((x) => x + 1).join(" e ")} sono uno dopo l'altro: metti in mezzo una rampa o un tratto costante`); return; }
      const s = steps[mid[0]!] as BlendStep;
      run(mid[0]!, s.time, [v0, v1, 0, 0], s.profile);
      return;
    }
    const at = mid.indexOf(i), before = mid.slice(0, at), after = mid.slice(at + 1);
    if (ramps.length > 1 || before.length > 1 || after.length > 1) { say(`Tra i tratti ${a + 1} e ${b + 1} c'è posto per una rampa sola, con al massimo un raccordo prima e uno dopo`); return; }
    if (Math.abs(d) < 1e-9 * Math.max(1, Math.abs(v0))) { say(`La rampa ${i + 1} sta tra due tratti alla stessa velocità: cambia una delle due velocità o togli la rampa`); return; }
    // i raccordi coprono metà della loro durata all'accelerazione piena
    const r = steps[i] as RampStep, t = [before[0], after[0]].map((x) => (x === undefined ? 0 : (steps[x] as BlendStep).time)) as [number, number], lost = (t[0] + t[1]) / 2;
    const A = r.acc !== undefined ? Math.sign(d) * r.acc : d / (r.time! + lost), time = r.time ?? Math.abs(d) / r.acc! - lost;
    if (!(time > 1e-6)) { say(`La rampa ${i + 1} non ha spazio: con ${speed(Math.abs(d))} da cambiare a ${text(r.acc!)} ${unit}/s² i raccordi accanto possono durare in tutto meno di ${text((2 * Math.abs(d)) / r.acc!)} s`); return; }
    const va = v0 + (A * t[0]) / 2, vb = v1 - (A * t[1]) / 2;
    if (before.length) run(before[0]!, t[0], [v0, va, 0, A], (steps[before[0]!] as BlendStep).profile);
    run(i, time, [va, vb, 0, 0], "const");
    if (after.length) run(after[0]!, t[1], [vb, v1, A, 0], (steps[after[0]!] as BlendStep).profile);
  });
  if (gap.length) return gap[0]!;
  for (const i of holds) {
    const s = steps[i] as HoldStep;
    if (i === p.close) continue;
    const time = s.dist === undefined ? s.time! : s.dist / s.v;
    if (!(time > 0) || !Number.isFinite(time)) return s.v ? `Nel tratto ${i + 1} velocità e corsa hanno versi opposti` : `Il tratto ${i + 1} è una sosta: scrivine la durata`;
    out[i] = { time, to: 0, profile: "const", run: [s.v, s.v, 0, 0] };
  }
  if (p.close !== undefined) {
    const c = p.close, v = (steps[c] as HoldStep).v, rest = out.reduce((a, s) => a + travelled(s), 0), time = (p.total - rest) / v;
    if (!v) return `Il tratto ${c + 1} è fermo e non può chiudere il ciclo: scegli un tratto che si muove`;
    if (!(time > 1e-6)) return `Il tratto ${c + 1} non può chiudere il ciclo: gli altri percorrono già ${text(rest)} ${unit} e la corsa totale è ${text(p.total)} ${unit}. Cambia la corsa totale, le velocità o i tempi`;
    out[c] = { time, to: 0, profile: "const", run: [v, v, 0, 0] };
  }
  return placed(out, p.close === undefined ? undefined : p.total);
}
/** scrive le posizioni a fine tratto; `end` è quella esatta dell'ultimo */
function placed(law: MotionStep[], end?: number): MotionStep[] {
  let at = 0;
  for (const s of law) { at += travelled(s); s.to = Math.abs(at) < 1e-9 ? 0 : Math.round(at * 1e9) / 1e9; }
  if (end !== undefined) law[law.length - 1]!.to = end;
  return law;
}
/** spazio percorso da un tratto con le velocità ai suoi estremi. Le leggi sono simmetriche, quindi senza accelerazioni conta la media */
function travelled(s: MotionStep): number {
  const [v0, v1, a0, a1] = s.run!, T = s.time;
  return a0 || a1 ? v0 * T + T * T * (a0 / 2 + (a1 - a0) * integrals(s.profile, 1)[1]) : ((v0 + v1) / 2) * T;
}

/** la stessa legge con le posizioni moltiplicate per `k`, anche negativo */
export const scaleStep = <S extends { to: number; pass?: "auto" | number; run?: [number, number, number, number] }>(s: S, k: number): S => ({ ...s, to: k * s.to || 0, ...(typeof s.pass === "number" ? { pass: Math.abs(k) * s.pass } : {}), ...(s.run ? { run: s.run.map((v) => k * v || 0) as [number, number, number, number] } : {}) });
export function scalePlan(p: Plan, k: number): Plan {
  if (p.type === "table") return scaleTable(p, k);
  if (p.type === "move") return { ...p, moves: p.moves.map((m) => ({ ...m, to: k * m.to || 0 })), speed: Math.abs(k) * p.speed, acc: Math.abs(k) * p.acc };
  return { ...p, total: k * p.total || 0, steps: p.steps.map((s): PlanStep => s.kind === "hold" ? { ...s, v: k * s.v || 0, ...(s.dist === undefined ? {} : { dist: k * s.dist }) } : s.kind === "ramp" && s.acc !== undefined ? { ...s, acc: Math.abs(k) * s.acc } : { ...s }) };
}
/** la stessa legge percorsa in un tempo `k` volte più lungo */
export const stretchTime = (s: MotionStep, k: number): MotionStep => ({ ...s, time: s.time * k, ...(typeof s.pass === "number" ? { pass: s.pass / k } : {}), ...(s.run ? { run: [s.run[0] / k, s.run[1] / k, s.run[2] / k ** 2, s.run[3] / k ** 2] as [number, number, number, number] } : {}) });

/** cambia segno a una legge e al suo metodo */
export function flipLaw(x: { law?: MotionStep[]; plan?: Plan }): void {
  if (x.law) x.law = x.law.map((s) => scaleStep(s, -1));
  if (x.plan) x.plan = scalePlan(x.plan, -1);
}

const round = (v: number, n = 3) => Number(v.toPrecision(n));
/** profilo di partenza. Un motore: sosta, rampa, giro alla velocità `v`. Gli altri: andata e ritorno di `h` */
export function defaultSpeed(h: number, v?: number): SpeedPlan {
  const hold = (v: number, x: { time?: number; dist?: number }): HoldStep => ({ kind: "hold", v, ...x }), blend = (time: number): BlendStep => ({ kind: "blend", time, profile: "cycloidal" });
  if (v !== undefined) {
    const acc = round(Math.abs(v) / 0.2), up = (): PlanStep[] => [blend(0.05), { kind: "ramp", acc }, blend(0.05)];
    // giri interi, e almeno un po' di strada alla velocità piena
    const turns = Math.ceil((Math.abs(v) * 0.3) / 360) || 1;
    return { type: "speed", steps: [hold(0, { time: 0.5 }), ...up(), hold(v, { time: 1 }), ...up()], close: 4, total: Math.sign(v) * 360 * turns };
  }
  const V = round(h / 0.8);
  return { type: "speed", steps: [hold(0, { time: 0.3 }), blend(0.2), hold(V, { time: 0.6 }), blend(0.2), hold(0, { time: 0.3 }), blend(0.2), hold(-V, { time: 0.6 }), blend(0.2)], close: 6, total: 0 };
}

/** posizionamento di partenza, con i limiti dati. `turn` è la velocità di un motore: un giro; altrimenti andata e ritorno di `h` */
export function defaultMove(h: number, turn?: number, speed?: number, acc?: number): MovePlan {
  const V = speed ?? (turn !== undefined ? Math.abs(turn) : round(Math.abs(h) / 0.8));
  return { type: "move", moves: turn !== undefined ? [{ to: 360 * (Math.sign(turn) || 1), hold: 0.5 }] : [{ to: h, hold: 0.3 }, { to: 0, hold: 0.3 }], speed: V, acc: acc ?? round(V / 0.15), blend: 0.05, profile: "cycloidal" };
}

/** metodo letto da un file: se non è valido si lascia stare e valgono i tratti */
export function readPlan(raw: unknown): Plan | undefined {
  const r = raw as Partial<SpeedPlan> | null, q = raw as Partial<MovePlan> | null, num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v), pos = (v: unknown): v is number => num(v) && v > 0;
  if (q && (q as { type?: unknown }).type === "table") return readTable(raw);
  const law = (v: unknown): Profile => PROFILE_IDS.find((k) => k === v && k !== "const") ?? "cycloidal";
  if (q && q.type === "move") {
    if (!Array.isArray(q.moves) || !q.moves.length || q.moves.length > MAX_MOVES || !pos(q.speed) || !pos(q.acc) || !q.moves.every((m) => m && num(m.to) && num(m.hold) && m.hold >= 0)) return undefined;
    const p: MovePlan = { type: "move", moves: q.moves.map((m) => ({ to: m.to, hold: m.hold })), speed: q.speed, acc: q.acc, blend: pos(q.blend) ? q.blend : 0, profile: law(q.profile) };
    return typeof compile(p) === "string" ? undefined : p;
  }
  if (!r || typeof r !== "object" || r.type !== "speed" || !Array.isArray(r.steps) || !r.steps.length || r.steps.length > MAX_PLAN) return undefined;
  const steps = r.steps.map((x): PlanStep | null => {
    const s = (x ?? {}) as { kind?: unknown; v?: unknown; time?: unknown; dist?: unknown; acc?: unknown; profile?: unknown };
    if (s.kind === "hold" && num(s.v)) return pos(s.time) ? { kind: "hold", v: s.v, time: s.time } : num(s.dist) && s.dist ? { kind: "hold", v: s.v, dist: s.dist } : null;
    if (s.kind === "ramp") return pos(s.acc) ? { kind: "ramp", acc: s.acc } : pos(s.time) ? { kind: "ramp", time: s.time } : null;
    if (s.kind === "blend" && pos(s.time)) return { kind: "blend", time: s.time, profile: law(s.profile) };
    return null;
  });
  if (steps.some((s) => !s)) return undefined;
  const close = Number.isInteger(r.close) && steps[r.close!]?.kind === "hold" ? r.close! : undefined, p: SpeedPlan = { type: "speed", steps: steps as PlanStep[], total: num(r.total) ? r.total : 0, ...(close === undefined ? {} : { close }) };
  return typeof compile(p) === "string" ? undefined : p;
}

/** chi ha una legge e, se c'è, il metodo da cui si ricava: un motore, un asse o un movimento voluto */
export interface Planned { law?: MotionStep[]; plan?: Plan }
/** riscrive la legge dal metodo; false se non è valido, e allora la legge resta com'era */
export function relaw(x: Planned): boolean {
  const law = x.plan && compile(x.plan);
  if (!law || typeof law === "string") return false;
  x.law = law;
  return true;
}
/** lo stesso metodo con il ciclo chiuso su `total`: con uno spostamento in più, o con il tratto costante più lungo che ci riesce. null se nessuno può */
export function closed<P extends Plan>(p: P, total: number): P | null {
  if (p.type === "table") return { ...p, total };
  if (p.type === "move") return p.moves.length < MAX_MOVES ? { ...p, moves: [...p.moves, { to: total, hold: p.moves[p.moves.length - 1]!.hold }] } : null;
  const law = compile(p);
  if (typeof law === "string") return null;
  const can = p.steps.flatMap((s, i) => (s.kind === "hold" && s.v && typeof compile({ ...p, close: i, total }) !== "string" ? [i] : []));
  return can.length ? { ...p, total, close: can.reduce((a, b) => (law[b]!.time > law[a]!.time ? b : a)) } : null;
}
/** toglie il metodo e tiene tempi, posizioni e velocità a fine tratto, da modificare a mano. Una rampa diventa un raccordo */
export function toPositions(law: MotionStep[], p?: Plan): MotionStep[] {
  if (p?.type === "move") {
    // ogni spostamento è un tratto solo, e la sua sosta un altro
    let at = 0;
    return moveParts(p).flatMap((part, i) => {
      const { to, hold } = p.moves[i]!, time = part.reduce((a, s) => a + s.time, 0) - hold, out: MotionStep[] = [];
      if (to !== at) out.push({ time: round(time, 6), to, profile: p.profile });
      if (hold) out.push({ time: hold, to, profile: p.profile });
      at = to;
      return out;
    });
  }
  return law.slice(0, MAX_PLAN).map((s) => ({ time: round(s.time, 6), to: Math.round(s.to * 1e4) / 1e4 || 0, profile: s.profile === "const" ? "cycloidal" : s.profile, ...(s.run?.[1] ? { pass: round(Math.abs(s.run[1]), 9) } : {}) }));
}
