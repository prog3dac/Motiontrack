/**
 * Leggi a tratti di camme e movimenti: posizione in ogni punto, raccordi della velocità costante e modifiche.
 * Un tratto normale parte e arriva fermo, se nel nodo non si sceglie di passare (`pass`). Accanto a uno a velocità costante con i raccordi adiacenti parte, o arriva, già a quella velocità.
 */
import type { MCamStep, MotionStep, Profile } from "../model/doc";
import { integrals, profile } from "../model/profiles";

export type LawStep = MCamStep | MotionStep;
/** `loop` camma che gira: comincia da dove finisce. `line` camma lineare: parte da zero e in fondo resta ferma. `time` movimento a posizioni: parte da zero e si ripete */
export type LawMode = "loop" | "line" | "time";
export type Axis = "to" | "y";

/** durata di un tratto nella sua unità: gradi, mm o secondi */
export const spanOf = (s: LawStep) => ("deg" in s ? s.deg : s.time);
export const setSpan = (s: LawStep, v: number) => { if ("deg" in s) s.deg = v; else s.time = v; };
export const lawSpan = (law: LawStep[]) => law.reduce((a, s) => a + spanOf(s), 0);
/** punto della legge in cui finisce il tratto */
export const endOf = (law: LawStep[], i: number) => law.slice(0, i + 1).reduce((a, s) => a + spanOf(s), 0);
const val = (s: LawStep, c: Axis) => (c === "to" ? s.to : ("y" in s && s.y) || 0);
/** posizione all'inizio del tratto */
export const startOf = (law: LawStep[], i: number, c: Axis, mode: LawMode) => (i ? val(law[i - 1]!, c) : mode === "loop" ? val(law[law.length - 1]!, c) : 0);
const rise = (law: LawStep[], i: number, c: Axis, mode: LawMode) => val(law[i]!, c) - startOf(law, i, c, mode);
/** velocità e accelerazioni agli estremi di un tratto ricavato da un metodo */
const runOf = (s: LawStep) => ("run" in s ? s.run : undefined);
/** velocità nel nodo a fine tratto, per unità di durata: [lungo X o l'unica coordinata, lungo Y]. Zero se lì ci si ferma */
function passing(law: LawStep[], i: number, mode: LawMode, want = law[i]!.pass): [number, number] {
  const j = beside(law, i, 1, mode), e = j === null ? null : heading(law, i, j, mode);
  if (!want || !e) return [0, 0];
  // la media armonica delle due velocità medie non supera mai il doppio della più bassa: così nessuno dei due tratti torna indietro
  const V = want === "auto" || "y" in law[i]! ? (2 * e.m[0] * e.m[1]) / (e.m[0] + e.m[1]) : want;
  return [V * e.dir[0], V * e.dir[1]];
}
/** direzione comune a due tratti che proseguono nello stesso verso, e loro velocità medie; null se uno è fermo, è a velocità costante o c'è uno spigolo */
function heading(law: LawStep[], i: number, j: number, mode: LawMode): { dir: [number, number]; m: [number, number] } | null {
  if (i === j || [i, j].some((k) => law[k]!.profile === "const" || runOf(law[k]!) || isStill(law, k, mode))) return null;
  const [a, b] = [i, j].map((k) => { const h = travel(law, k, mode); return { h, x: rise(law, k, "to", mode) / h, y: rise(law, k, "y", mode) / h }; }) as [{ h: number; x: number; y: number }, { h: number; x: number; y: number }];
  // le posizioni si arrotondano: fino a 2° è la stessa retta
  if (a.x * b.x + a.y * b.y < Math.cos((2 * Math.PI) / 180)) return null;
  const n = Math.hypot(a.x + b.x, a.y + b.y);
  return { dir: [(a.x + b.x) / n, (a.y + b.y) / n], m: [a.h / spanOf(law[i]!), b.h / spanOf(law[j]!)] };
}
/** in questo nodo si può passare senza fermarsi */
export const canPass = (law: LawStep[], i: number, mode: LawMode) => { const j = beside(law, i, 1, mode); return j !== null && !!heading(law, i, j, mode); };
/** velocità nel nodo a fine tratto, senza segno. Con `want` quella che avrebbe */
export const passSpeed = (law: LawStep[], i: number, mode: LawMode, want = law[i]!.pass) => Math.hypot(...passing(law, i, mode, want));
/** velocità all'inizio e alla fine del tratto, date dai nodi o dai tratti costanti accanto */
function ends(law: LawStep[], i: number, c: Axis, mode: LawMode): [number, number] {
  const k = c === "to" ? 0 : 1, j = beside(law, i, -1, mode);
  return [given(law, i, -1, c, mode) ?? (j === null ? 0 : passing(law, j, mode)[k]), given(law, i, 1, c, mode) ?? passing(law, i, mode)[k]];
}
/** il tratto parte o arriva in movimento, da un nodo in cui si passa */
const passes = (law: LawStep[], i: number, mode: LawMode) => { const j = beside(law, i, -1, mode); return (!!law[i]!.pass && !!passSpeed(law, i, mode)) || (j !== null && !!law[j]!.pass && !!passSpeed(law, j, mode)); };
/** il tratto può andare oltre le posizioni ai suoi estremi, o muoversi anche se sono uguali */
export const roams = (law: LawStep[], i: number, mode: LawMode) => !!runOf(law[i]!) || isBlend(law, i, mode) || passes(law, i, mode);
export const isStill = (law: LawStep[], i: number, mode: LawMode) => !rise(law, i, "to", mode) && !rise(law, i, "y", mode) && !runOf(law[i]!)?.some((v) => v);
/** lunghezza percorsa */
export const travel = (law: LawStep[], i: number, mode: LawMode) => Math.hypot(rise(law, i, "to", mode), rise(law, i, "y", mode));
/** tratto a velocità costante che si muove */
export const isConst = (law: LawStep[], i: number, mode: LawMode) => law[i]!.profile === "const" && !runOf(law[i]!) && !isStill(law, i, mode);
/** tratto accanto: -1 prima, 1 dopo; null se non c'è */
function beside(law: LawStep[], i: number, d: -1 | 1, mode: LawMode): number | null {
  const n = law.length, j = i + d;
  return n < 2 ? null : j >= 0 && j < n ? j : mode === "line" ? null : (j + n) % n;
}
/** il raccordo da questo lato sta dentro il tratto. Una sosta non può farlo, perché deve restare ferma */
function own(law: LawStep[], i: number, d: -1 | 1, mode: LawMode): boolean {
  const j = beside(law, i, d, mode);
  return !law[i]!.join || j === null || isStill(law, j, mode) || (law[j]!.profile === "const" && !law[j]!.join);
}
const inner = (law: LawStep[], i: number, d: -1 | 1, mode: LawMode) => (own(law, i, d, mode) ? law[i]!.ease ?? 0 : 0);
/** quanti raccordi stanno dentro il tratto */
export const innerSides = (law: LawStep[], i: number, mode: LawMode) => ([-1, 1] as const).filter((d) => own(law, i, d, mode));
/** velocità del tratto piano rispetto a quella media */
const peakOf = (law: LawStep[], i: number, mode: LawMode) => 2 / (2 - inner(law, i, -1, mode) - inner(law, i, 1, mode));
/** velocità che il tratto riceve nel nodo da quello a velocità costante accanto, per unità di durata; null se lì si ferma */
function given(law: LawStep[], i: number, d: -1 | 1, c: Axis, mode: LawMode): number | null {
  const j = beside(law, i, d, mode);
  return j === null || !law[j]!.join || !isConst(law, j, mode) ? null : (rise(law, j, c, mode) / spanOf(law[j]!)) * peakOf(law, j, mode);
}
/** il tratto fa da raccordo a uno a velocità costante: la sua legge non conta */
export const isBlend = (law: LawStep[], i: number, mode: LawMode) => law[i]!.profile !== "const" && !runOf(law[i]!) && !isStill(law, i, mode) && (given(law, i, -1, "to", mode) !== null || given(law, i, 1, "to", mode) !== null);

/** velocità costante con raccordi: la velocità sale come mezza cosinusoide in `a` e scende in `b`, parti del tratto */
function eased(x: number, a: number, b: number): [number, number, number] {
  const V = 2 / (2 - a - b), end = (z: number, q: number): [number, number, number] => [(V / 2) * (z - (q / Math.PI) * Math.sin((Math.PI * z) / q)), (V / 2) * (1 - Math.cos((Math.PI * z) / q)), ((V * Math.PI) / 2 / q) * Math.sin((Math.PI * z) / q)];
  if (x < a) return end(x, a);
  if (1 - x < b) { const [p, v, q] = end(1 - x, b); return [1 - p, v, -q]; }
  return [V * (x - a / 2), V, 0];
}

/**
 * Legge `p` tra due velocità diverse da zero, con corsa `h` in un tempo `w`. Alla velocità, che passa da v0 a v1 con la stessa legge,
 * si somma quanto manca per arrivare alla corsa voluta: con gli estremi fermi è la legge di sempre.
 */
function between(p: Profile, x: number, h: number, w: number, v0: number, v1: number): [number, number, number] {
  const [s, v, a] = profile(p, x), d = v1 - v0, k = h - ((v0 + v1) * w) / 2;
  return [v0 * w * x + d * w * integrals(p, x)[0] + k * s, v0 + d * s + (k * v) / w, (d * v) / w + (k * a) / (w * w)];
}
/** l'accelerazione passa da a0 a a1 con la legge `p`, partendo dalla velocità v0 */
function easing(p: Profile, x: number, w: number, v0: number, a0: number, a1: number): [number, number, number] {
  const [s] = profile(p, x), [P, Q] = integrals(p, x), d = a1 - a0;
  return [v0 * w * x + w * w * ((a0 * x * x) / 2 + d * Q), v0 + w * (a0 * x + d * P), a0 + d * s];
}

/** posizione, velocità e accelerazione del tratto `i` alla frazione `x`, rispetto alla sua unità di durata */
export function stretch(law: LawStep[], i: number, x: number, c: Axis, mode: LawMode): [number, number, number] {
  const s = law[i]!, w = spanOf(s), from = startOf(law, i, c, mode), h = val(s, c) - from;
  const r = c === "to" ? runOf(s) : undefined;
  if (r) { const [p, v, a] = r[2] || r[3] ? easing(s.profile, x, w, r[0], r[2], r[3]) : between(s.profile, x, h, w, r[0], r[1]); return [from + p, v, a]; }
  if (isBlend(law, i, mode)) {
    // polinomio di quinto grado con le velocità date ai due estremi e accelerazione nulla
    const [a0, a1] = ends(law, i, c, mode), v0 = a0 * w, v1 = a1 * w, A = 10 * h - 6 * v0 - 4 * v1, B = -15 * h + 8 * v0 + 7 * v1, C = 6 * h - 3 * (v0 + v1);
    return [from + x * (v0 + x * x * (A + x * (B + x * C))), (v0 + x * x * (3 * A + x * (4 * B + x * 5 * C))) / w, (x * (6 * A + x * (12 * B + x * 20 * C))) / (w * w)];
  }
  if (passes(law, i, mode)) { const [v0, v1] = ends(law, i, c, mode), [p, v, a] = between(s.profile, x, h, w, v0, v1); return [from + p, v, a]; }
  if (!h) return [from, 0, 0];
  const [p, v, a] = s.profile === "const" ? eased(x, inner(law, i, -1, mode), inner(law, i, 1, mode)) : profile(s.profile, x);
  return [from + h * p, (h * v) / w, (h * a) / (w * w)];
}
/** legge nel punto `u`, nell'unità di durata. Una camma che gira e un movimento si ripetono; una camma lineare agli estremi resta ferma */
export function lawValue(law: LawStep[], u: number, c: Axis, mode: LawMode): [number, number, number] {
  const n = law.length;
  if (mode === "line" && u <= 0) return [0, 0, 0];
  if (mode !== "line") { const T = lawSpan(law); u = ((u % T) + T) % T; }
  for (let i = 0; i < n; i++) {
    const w = spanOf(law[i]!);
    if (u < w || (mode !== "line" && i === n - 1)) return stretch(law, i, Math.min(1, u / w), c, mode);
    u -= w;
  }
  return [val(law[n - 1]!, c), 0, 0];
}

/** la velocità cambia di colpo da qualche parte */
export const hasKinks = (law: LawStep[], mode: LawMode) => law.some((s, i) => s.profile === "const" && !runOf(s) && (isStill(law, i, mode) || ([-1, 1] as const).some((d) => {
  if (own(law, i, d, mode)) return !s.ease;
  return law[beside(law, i, d, mode)!]!.profile === "const";
})));
/** durata che conta per il passo di calcolo: un raccordo interno è più breve del suo tratto */
export function fineSpan(law: LawStep[], i: number, mode: LawMode): number {
  const s = law[i]!, w = spanOf(s), r = isConst(law, i, mode) && s.ease && innerSides(law, i, mode).length ? 2 * s.ease : 1;
  return w * Math.min(1, r);
}
/** posizioni estreme: un tratto che fa da raccordo può andare oltre le sue */
export function lawRange(law: LawStep[], mode: LawMode, c: Axis = "to"): [number, number] {
  let lo = Math.min(...law.map((s) => val(s, c))), hi = Math.max(...law.map((s) => val(s, c)));
  if (mode !== "loop") { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  law.forEach((_, i) => { if (roams(law, i, mode)) for (let k = 1; k < 60; k++) { const [p] = stretch(law, i, k / 60, c, mode); lo = Math.min(lo, p); hi = Math.max(hi, p); } });
  return [lo, hi];
}

export type Trouble = { step: number } & ({ kind: "jump"; next: number; by: number } | { kind: "over"; by: number } | { kind: "fast"; by: number } | { kind: "bend"; by: number });
/** velocità che salta tra due tratti costanti (per unità di durata), alzata superata da un raccordo, percorso piegato in una traiettoria */
export function troubles(law: LawStep[], mode: LawMode, path = false): Trouble[] {
  const out: Trouble[] = [];
  law.forEach((s, i) => {
    const j = beside(law, i, 1, mode);
    if (j !== null && s.join && law[j]!.join && isConst(law, i, mode) && isConst(law, j, mode)) {
      const by = Math.hypot(...(["to", "y"] as const).map((c) => stretch(law, i, 1, c, mode)[1] - stretch(law, j, 0, c, mode)[1])), v = Math.hypot(...(["to", "y"] as const).map((c) => stretch(law, i, 1, c, mode)[1]));
      if (by > v * 0.002) out.push({ kind: "jump", step: i, next: j, by });
    }
    const blend = isBlend(law, i, mode);
    if (!blend && !passes(law, i, mode)) return;
    const x0 = startOf(law, i, "to", mode), y0 = startOf(law, i, "y", mode), h = travel(law, i, mode);
    let by = 0;
    for (let k = 1; k < 60; k++) {
      const x = stretch(law, i, k / 60, "to", mode)[0], y = stretch(law, i, k / 60, "y", mode)[0];
      by = Math.max(by, path ? Math.abs((x - x0) * (val(s, "y") - y0) - (y - y0) * (s.to - x0)) / h : Math.max(Math.min(x0, s.to) - x, x - Math.max(x0, s.to)));
    }
    if (by > 0.05) out.push({ kind: path ? "bend" : blend ? "over" : "fast", step: i, by });
  });
  return out;
}

// --- modifiche --------------------------------------------------------------------------------
/** quello che serve a una modifica; `shift` sposta il punto della legge nella posizione disegnata, per una camma che gira */
export interface Draft { law: LawStep[]; mode: LawMode; shift: (d: number) => void; /** la durata totale resta quella */ keep: boolean }
const round = (v: number) => Math.round(v * 1e6) / 1e6;
/** l'ultima posizione di un movimento è la partenza del ciclo dopo: non si trascina */
export const isLocked = (law: LawStep[], i: number, mode: LawMode) => mode === "time" && i === law.length - 1;
/** durata minima che un trascinamento lascia a un tratto */
const least = (law: LawStep[]) => lawSpan(law) / 180;

/** sposta la fine di un tratto: quello che guadagna lo perde il successivo */
export function shiftEnd({ law, mode, shift }: Draft, i: number, d: number) {
  const n = law.length, a = law[i]!, b = law[(i + 1) % n]!, m = least(law);
  if (n < 2 || (mode !== "loop" && i === n - 1)) return;
  const sum = spanOf(a) + spanOf(b), w = Math.max(Math.min(m, spanOf(a)), Math.min(sum - Math.min(m, spanOf(b)), spanOf(a) + d));
  d = round(w) - spanOf(a);
  setSpan(a, round(w)); setSpan(b, round(sum - round(w)));
  if (i === n - 1) shift(-d);
}
/** anticipa o ritarda un tratto tra i due vicini */
export function shiftStep({ law, mode, shift }: Draft, i: number, d: number) {
  const n = law.length, ends = i === 0 || i === n - 1;
  if (n < 2 || (mode !== "loop" && ends)) return;
  const a = law[(i + n - 1) % n]!, b = law[(i + 1) % n]!, m = least(law);
  if (a !== b) {
    const sum = spanOf(a) + spanOf(b), w = round(Math.max(Math.min(m, spanOf(a)), Math.min(sum - Math.min(m, spanOf(b)), spanOf(a) + d)));
    d = w - spanOf(a);
    setSpan(a, w); setSpan(b, round(sum - w));
  }
  if (ends) shift(-d);
}
/** nodi che si alzano insieme, perché le soste attaccate restino soste. Un nodo in mezzo a una sosta si alza da solo */
export function liftGroup(law: LawStep[], i: number, mode: LawMode): number[] {
  const n = law.length, out = [i], next = (j: number) => (j + 1 < n ? j + 1 : mode === "loop" ? 0 : -1), prev = (j: number) => (j ? j - 1 : mode === "loop" ? n - 1 : -1), flat = (j: number) => j >= 0 && isStill(law, j, mode);
  if (flat(i) && flat(next(i))) return out;
  for (let j = i; out.length < n && flat(j); ) { j = prev(j); if (j < 0) return [...out, -1]; out.push(j); }
  for (let j = next(i); out.length < n && flat(j) && !out.includes(j); j = next(j)) out.push(j);
  return out;
}
/** porta quei nodi a una posizione; falso se tra loro c'è la partenza, che non si sposta */
export function lift({ law, mode }: Draft, nodes: number[], c: Axis, v: number): boolean {
  if (nodes.some((i) => i < 0 || isLocked(law, i, mode))) return false;
  v = round(mode === "time" ? v : Math.max(0, v)) || 0;
  for (const i of nodes) { const s = law[i]!; if (c === "to") s.to = v; else if ("time" in s) s.y = v; }
  return true;
}
/** divide in due il tratto che passa per il punto `u`; restituisce il primo dei due, o -1 se non c'è posto */
export function split({ law, mode }: Draft, u: number, grain: number, path = false): number {
  if (law.length >= 36) return -1;
  if (mode !== "line") { const T = lawSpan(law); u = ((u % T) + T) % T; }
  let i = 0;
  while (i < law.length - 1 && u >= spanOf(law[i]!)) u -= spanOf(law[i++]!);
  const s = law[i]!, w = spanOf(s), cut = round(Math.round(u / grain) * grain), m = Math.min(least(law), w / 3);
  if (cut < m || w - cut < m) return -1;
  const at = (c: Axis) => Math.round(stretch(law, i, cut / w, c, mode)[0] * 10) / 10 || 0, first = { ...s, to: at("to"), ...(path ? { y: at("y") } : {}) } as LawStep;
  setSpan(first, cut); setSpan(s, round(w - cut));
  // il nodo nuovo non ferma il moto
  if (s.profile !== "const") first.pass = "auto";
  law.splice(i, 0, first);
  return i;
}
/** toglie il nodo a fine tratto: il tratto dopo ne prende la durata, come prima della divisione */
export function dropNode({ law, mode, shift }: Draft, i: number): boolean {
  const n = law.length;
  if (n < 2 || (mode !== "loop" && i === n - 1)) return false;
  const [x] = law.splice(i, 1) as [LawStep], s = law[i % (n - 1)]!;
  setSpan(s, round(spanOf(s) + spanOf(x)));
  if (i === n - 1) shift(spanOf(x));
  return true;
}

/** velocità del tratto costante, per unità di durata */
export const constSpeed = (law: LawStep[], i: number, mode: LawMode) => (travel(law, i, mode) / spanOf(law[i]!)) * peakOf(law, i, mode);
/** velocità massima di un tratto qualsiasi, per unità di durata */
export function topSpeed(law: LawStep[], i: number, mode: LawMode): number {
  let m = 0;
  for (let k = 0; k <= 60; k++) m = Math.max(m, Math.hypot(stretch(law, i, k / 60, "to", mode)[1], stretch(law, i, k / 60, "y", mode)[1]));
  return m;
}
/** velocità ottenibili cambiando solo i raccordi interni */
export function speedRange(law: LawStep[], i: number, mode: LawMode): [number, number] {
  const m = travel(law, i, mode) / spanOf(law[i]!);
  return [m, m / (1 - innerSides(law, i, mode).length / 4)];
}
export type SpeedBy = "span" | "ease" | "to";
/** porta un tratto costante alla velocità `V` cambiando durata, raccordi interni o arrivo; restituisce la velocità raggiunta */
export function setSpeed(d: Draft, i: number, V: number, by: SpeedBy): number {
  const { law, mode } = d, s = law[i]!, h = travel(law, i, mode), F = peakOf(law, i, mode);
  if (by === "span") {
    const w = (h * F) / V, last = mode !== "loop" && i === law.length - 1;
    if (!d.keep || law.length < 2) setSpan(s, round(w));
    // l'ultimo tratto di un ciclo di durata fissa la prende da quello prima
    else if (last) shiftEnd(d, i - 1, spanOf(s) - w); else shiftEnd(d, i, w - spanOf(s));
  } else if (by === "ease") {
    const [lo, hi] = speedRange(law, i, mode), k = innerSides(law, i, mode).length;
    if (k && V >= lo * (1 - 1e-6) && V <= hi * (1 + 1e-6)) s.ease = Math.max(0, Math.min(0.5, ((1 - lo / V) * 2) / k));
  } else {
    const k = ((V / F) * spanOf(s)) / h, nodes = liftGroup(law, i, mode), x0 = startOf(law, i, "to", mode), y0 = startOf(law, i, "y", mode), x = x0 + (s.to - x0) * k, y = y0 + (val(s, "y") - y0) * k;
    if (lift(d, nodes, "to", x) && "y" in s) lift(d, nodes, "y", y);
  }
  return isStill(law, i, mode) ? 0 : constSpeed(law, i, mode);
}
/** raccordi di partenza per un tratto appena reso costante. In una traiettoria restano interni: nel tratto accanto piegherebbero il percorso */
export function makeConst(s: LawStep, path = false) { s.profile = "const"; s.ease ??= 0.15; if (!path) s.join = true; }
export function setProfile(s: LawStep, p: Profile, path = false) { if (p === "const") makeConst(s, path); else { s.profile = p; delete s.ease; delete s.join; } }

/** durata che porta un tratto accanto a quella velocità senza superare la sua corsa: la velocità media è metà di quella finale */
function fits(law: LawStep[], i: number, mode: LawMode): { j: number; d: -1 | 1; more: number }[] {
  if (law.length < 4 || !isConst(law, i, mode) || !law[i]!.join) return [];
  return ([-1, 1] as const).flatMap((d) => {
    const j = beside(law, i, d, mode);
    if (j === null || !isBlend(law, j, mode) || given(law, j, d, "to", mode) !== null) return [];
    // il nodo dall'altra parte del raccordo deve potersi spostare
    if (mode !== "loop" && (d > 0 ? j < i || j === law.length - 1 : j > i || j === 0)) return [];
    const v = given(law, j, d > 0 ? -1 : 1, "to", mode)!, h = rise(law, j, "to", mode);
    const more = (2 * h) / v - spanOf(law[j]!);
    return h * v > 0 && Math.abs(more) > lawSpan(law) / 720 ? [{ j, d, more }] : [];
  });
}
export const canFit = (law: LawStep[], i: number, mode: LawMode) => fits(law, i, mode).length > 0;
export function fitBlends(d: Draft, i: number) {
  for (const f of fits(d.law, i, d.mode)) { const n = d.law.length; if (f.d > 0) shiftEnd(d, f.j, f.more); else shiftEnd(d, (f.j + n - 1) % n, -f.more); }
}
/** i raccordi interni diventano tratti a sé; restituisce il posto del tratto costante */
export function detach({ law, mode }: Draft, i: number): number {
  const s = law[i]!, sides = innerSides(law, i, mode), q = Math.min(0.4, s.ease || 0.15), a = sides.includes(-1) ? 1 : 0, b = sides.includes(1) ? 1 : 0;
  if (!sides.length || law.length + sides.length > 36) return i;
  const w = spanOf(s), V = 2 / (2 - q * (a + b)), x0 = startOf(law, i, "to", mode), y0 = startOf(law, i, "y", mode), out: LawStep[] = [];
  const part = (span: number, x: number, p: Profile): LawStep => { const c = { ...s, to: round(x0 + (s.to - x0) * x), ...("y" in s ? { y: round(y0 + (val(s, "y") - y0) * x) } : {}) } as LawStep; delete c.ease; delete c.join; delete c.pass; c.profile = p; setSpan(c, span); return c; };
  const side = round(w * q), mid = part(round(w - side * (a + b)), b ? 1 - (V * q) / 2 : 1, "const");
  mid.ease = q; mid.join = true;
  if (a) out.push(part(side, (V * q) / 2, "poly5"));
  out.push(mid);
  if (b) out.push(part(side, 1, "poly5"));
  law.splice(i, 1, ...out);
  return i + a;
}
