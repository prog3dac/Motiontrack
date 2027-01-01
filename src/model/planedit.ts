/** Modifiche di un profilo di velocità o di un posizionamento, comuni al pannello e alla finestra Tratti. Chi non può farle dice perché. */
import type { MotionStep } from "./doc";
import { type HoldStep, MAX_MOVES, MAX_PLAN, moveParts, type Plan, type PlanStep, type SpeedPlan } from "./plan";

/** parte di un metodo: il tratto `n` di un profilo, oppure lo spostamento `n` di un posizionamento o la sua sosta */
export interface Part { n: number; rest: boolean }

/** parte da cui viene il tratto `i` della legge */
export function partAt(p: Plan, i: number): Part {
  if (p.type === "speed") return { n: i, rest: false };
  const parts = moveParts(p);
  for (let n = 0; n < parts.length; n++) { const many = parts[n]!.length; if (i < many) return { n, rest: p.moves[n]!.hold > 0 && i === many - 1 }; i -= many; }
  return { n: parts.length - 1, rest: false };
}
/** ultimo tratto della legge che viene da quella parte; se non c'è più, quello prima */
export function stepOfPart(p: Plan, { n, rest }: Part): number {
  if (p.type === "speed") return n;
  const upTo = moveParts(p).slice(0, n + 1).flat().length;
  return Math.max(0, upTo - 1 - (!rest && p.moves[n]!.hold > 0 ? 1 : 0));
}

const tidy = (v: number) => Math.round(v * 1e6) / 1e6;
/** dà a un tratto la durata `time`. Resta scritto com'era: con la durata, lo spazio o l'accelerazione */
export function setDuration(p: Plan, law: MotionStep[], n: number, time: number): string | void {
  if (p.type === "move") { p.moves[n]!.hold = tidy(Math.max(0, time)); return; }
  const s = p.steps[n]!, t = tidy(Math.max(0.001, time));
  if (n === p.close) return `Il tratto ${n + 1} chiude il ciclo: la sua durata si ricava dalla corsa totale`;
  if (s.kind === "hold" && s.dist !== undefined) s.dist = tidy(s.v * t);
  else if (s.kind === "ramp" && s.acc !== undefined) {
    // i raccordi accanto cambiano già una parte della velocità: il resto tocca alla rampa
    const lost = beside(p, law, n);
    s.acc = Number(((s.acc * (law[n]!.time + lost)) / (t + lost)).toPrecision(6));
  } else s.time = t;
}
/** metà della durata dei raccordi accanto a una rampa */
function beside(p: SpeedPlan, law: MotionStep[], n: number): number {
  const many = p.steps.length;
  return [n - 1, n + 1].reduce((a, j) => { j = (j + many) % many; return a + (p.steps[j]!.kind === "blend" ? law[j]!.time / 2 : 0); }, 0);
}
/** velocità di un tratto costante. Una sosta ha solo la durata, e chi cambia verso percorre lo spazio al contrario */
export function setSpeed(p: SpeedPlan, law: MotionStep[], n: number, v: number): string | void {
  const h = p.steps[n]!;
  if (h.kind !== "hold") return "Si cambia la velocità dei tratti costanti: rampe e raccordi la prendono da quelli accanto";
  if (!v && h.dist !== undefined) { delete h.dist; h.time = tidy(law[n]!.time); } else if (h.dist !== undefined && v * h.v < 0) h.dist = -h.dist;
  h.v = v;
}
/** toglie un tratto o uno spostamento. Con un tratto costante va via anche quello che lo univa a uno accanto */
export function dropPart(p: Plan, n: number): string | void {
  if (p.type === "move") { if (p.moves.length < 2) return "Serve almeno uno spostamento"; p.moves.splice(n, 1); return; }
  if (p.steps.length < 2) return "Serve almeno un tratto";
  if (n === p.close) return "Questo tratto chiude il ciclo: prima scegline un altro in «Chiude il ciclo»";
  const s = p.steps[n]!;
  let many = 1;
  if (s.kind === "hold") {
    // se il tratto costante prima va alla stessa velocità si toglie l'unione con quello, e resta l'altra
    let j = n - 1;
    while (j >= 0 && p.steps[j]!.kind !== "hold") j--;
    const same = j >= 0 && (p.steps[j] as HoldStep).v === s.v;
    if (same) { many = n - j; n = j + 1; } else while (n + many < p.steps.length && p.steps[n + many]!.kind !== "hold") many++;
  }
  p.steps.splice(n, many);
  if (p.close !== undefined && p.close > n) p.close -= many;
}
/**
 * Aggiunge un nodo nell'istante `u`. Un tratto costante si divide in due alla stessa velocità, uniti da un raccordo: il moto non cambia.
 * In un posizionamento diventa un arrivo in più nel punto `at`. Torna la parte da scegliere
 */
export function splitPart(p: Plan, law: MotionStep[], u: number, at: number): Part | string {
  let i = 0;
  while (i < law.length - 1 && u > law[i]!.time) u -= law[i++]!.time;
  const part = partAt(p, i);
  if (p.type === "move") {
    const from = part.n ? p.moves[part.n - 1]!.to : 0, to = p.moves[part.n]!.to;
    if (part.rest) return "Qui è fermo: il doppio clic aggiunge un arrivo dove c'è movimento";
    if (p.moves.length >= MAX_MOVES) return `Al massimo ${MAX_MOVES} spostamenti`;
    if (!((at - from) * (to - at) > 0)) return "Qui non c'è posto per un arrivo nuovo";
    p.moves.splice(part.n, 0, { to: at, hold: p.moves[part.n]!.hold });
    return { n: part.n, rest: false };
  }
  const s = p.steps[i]!, T = law[i]!.time;
  if (s.kind !== "hold") return "Il doppio clic divide un tratto costante: rampe e raccordi si aggiungono dal pannello";
  if (p.steps.length + 2 > MAX_PLAN) return `Al massimo ${MAX_PLAN} tratti`;
  const b = tidy(Math.min(0.1, T / 4)), first = tidy(Math.min(Math.max(u - b / 2, T / 8), T - b - T / 8)), rest = T - b - first, hold = (time: number): HoldStep => (s.dist !== undefined ? { kind: "hold", v: s.v, dist: tidy(s.v * time) } : { kind: "hold", v: s.v, time: tidy(time) });
  const add: PlanStep[] = [hold(first), { kind: "blend", time: b, profile: "cycloidal" }, hold(rest)];
  p.steps.splice(i, 1, ...add);
  // chi chiudeva il ciclo è ora il secondo pezzo
  if (p.close !== undefined && p.close >= i) p.close += 2;
  return { n: i + 2, rest: false };
}
