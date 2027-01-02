/**
 * Tabella dei tratti: una riga per tratto, sosta, velocità costante o legge di moto. Il ciclo si chiude da solo.
 * `solve` ricava le curve dalle righe, i comandi cambiano le righe; `tableLaw` scrive i tratti che legge il resto dell'app.
 */
import type { MCamStep, Profile } from "./doc";
import { integrals, profile } from "./profiles";

/** legge di moto di una riga. La rampa ha accelerazione costante; `q` è la parte iniziale e finale in cui cresce e cala dolce */
export type RowLaw = Exclude<Profile, "const"> | "ramp";
type Written = "v" | "d" | "h";
export interface Row {
  /** s sosta, c velocità costante, r legge di moto: un raccordo tra due velocità, o un movimento se parte e arriva fermo */
  k: "s" | "c" | "r";
  /** durata: secondi, gradi in una camma, mm di corsa della piastra in una camma lineare */
  d: number;
  /** velocità di un tratto costante */
  v?: number;
  /** i due valori scritti per ultimi in un tratto costante: velocità, durata, arrivo. Il terzo si ricava */
  w?: Written[];
  law?: RowLaw;
  q?: number;
  /** arrivo scritto, oppure spazio scritto */
  s?: number;
  h?: number;
  /** velocità di passaggio tra due leggi: senza, ci si ferma */
  ve?: number | "auto";
}
export interface TablePlan {
  type: "table";
  rows: Row[];
  /** posizione a fine ciclo. In una camma che gira è anche quella di partenza */
  total: number;
  /** legge proposta per i tratti nuovi */
  law: RowLaw;
  /** camma: le durate sono gradi, e il giro è di 360 */
  deg?: true;
  /** camma lineare: le durate sono mm di corsa della piastra. Parte da zero, non si richiude e la lunghezza è libera */
  line?: true;
  /** riferimento ai 360° della camma: il ciclo dura questo tempo, s, un giro del motore */
  turn?: number;
  /** si scrivono gli spazi invece degli arrivi */
  space?: true;
  /** si scrive l'istante di fine invece della durata */
  ends?: true;
  /** i raccordi durano quanto serve per stare a questa accelerazione */
  amax?: number;
}
export const MAX_ROWS = 24;
export interface Seg { k: Row["k"]; law: RowLaw; q: number; t0: number; T: number; s0: number; h: number; v0: number; v1: number; close: boolean; rest: boolean; pass: boolean; link: boolean; autoT: boolean; byA: boolean; autoV: boolean; acc: number; top: number; move: boolean; off?: number }
export interface Solved { seg: Seg[]; T: number; end: number }
/** quello che i comandi devono sapere dell'elemento */
export interface Env {
  total: number; start: number; period?: number; amax?: number;
  /** quanto vale un secondo nell'unità delle durate: serve per le durate proposte */
  unit: number;
  /** la corsa del ciclo può cambiare, a giri interi: un motore */
  turns?: boolean;
  /** non è un ciclo: prima e dopo i tratti è tutto fermo, e l'ultimo arrivo è libero */
  open?: boolean;
  /** il ciclo è un giro di un percorso chiuso */
  lap?: boolean;
  /** scrivono una velocità, una durata e una posizione nei messaggi */
  v: (v: number) => string; t: (t: number) => string; p: (p: number) => string;
  /** riga scelta: un comando che ne aggiunge prima la sposta */
  sel: number;
  said?: string;
}
/** durata minima di un tratto, s */
const MIN = 0.005;
const near = (v: number) => Math.abs(v) < 1e-7;
const copy = <T>(x: T): T => structuredClone(x);
export const rest = (d: number): Row => ({ k: "s", d });
export const hold = (v: number, d: number, w: Written[] = ["v", "d"]): Row => ({ k: "c", v, d, w });
export const blend = (d: number, law: RowLaw = "cycloidal", o: Partial<Row> = {}): Row => ({ k: "r", law, d, ...(law === "ramp" ? { q: 0.25 } : {}), ...o });
const lead = (x: Row) => x.w!.find((z) => z !== "h")!;
const writes = (x: Row, z: Written) => { x.w = [z, ...x.w!.filter((y) => y !== z)].slice(0, 2); if (!x.w.includes("h")) { delete x.s; delete x.h; } };
/** ultimo tratto che si muove: il suo arrivo è la fine del ciclo */
function lastMove(R: Row[]) { let i = R.length - 1; while (i >= 0 && R[i]!.k === "s") i--; return i; }

// --- curve ---------------------------------------------------------------------------------------
type Three = [number, number, number];
/** velocità da 0 a 1: integrale, valore, pendenza */
function change(law: RowLaw, q: number, y: number): Three {
  if (law !== "ramp") { const [s, v] = profile(law, y); return [integrals(law, y)[0], s, v]; }
  if (!q) return [(y * y) / 2, y, 1];
  const A = 1 / (1 - q);
  if (y > 0.5) { const [s, v, a] = change(law, q, 1 - y); return [y - 0.5 + s, 1 - v, a]; }
  if (y < q) { const [P, Q] = integrals("cycloidal", y / q); return [A * q * q * Q, A * q * P, A * profile("cycloidal", y / q)[0]]; }
  const [P, Q] = integrals("cycloidal", 1), u = y - q;
  return [A * (q * q * Q + q * P * u + (u * u) / 2), A * (q * P + u), A];
}
/** corsa da fermo a fermo. Una rampa accelera per metà e frena per metà */
function stroke(law: RowLaw, q: number, x: number): Three {
  if (law !== "ramp") return profile(law, x);
  if (x > 0.5) { const [s, v, a] = stroke(law, q, 1 - x); return [1 - s, v, -a]; }
  const [s, v, a] = change(law, q, 2 * x);
  return [s, 2 * v, 4 * a];
}
type Curve = Pick<Seg, "k" | "law" | "q" | "T" | "s0" | "h" | "v0" | "v1">;
const clean = (g: Curve) => Math.abs(g.h - ((g.v0 + g.v1) / 2) * g.T) <= 1e-9 * (1 + Math.abs(g.h));
/** una rampa con velocità di passaggio non ha più accelerazione costante: lì vale la cicloidale */
const lawOf = (g: Curve): RowLaw => (g.law === "ramp" && !clean(g) && !(near(g.v0) && near(g.v1)) ? "cycloidal" : g.law);
/** posizione, velocità e accelerazione dopo un tempo `u` dall'inizio del tratto */
export function inSeg(g: Curve, u: number): Three {
  if (g.k !== "r") return [g.s0 + g.v0 * u, g.v0, 0];
  const x = Math.max(0, Math.min(1, u / g.T)), d = g.v1 - g.v0, law = lawOf(g), [I, f, f1] = change(law, g.q, x), e = g.h - ((g.v0 + g.v1) / 2) * g.T;
  let s = g.s0 + g.v0 * u + d * g.T * I, v = g.v0 + d * f, a = (d * f1) / g.T;
  if (Math.abs(e) > 1e-9) { const [p, w, b] = stroke(law, g.q, x); s += e * p; v += (e * w) / g.T; a += (e * b) / g.T ** 2; }
  return [s, v, a];
}
const peak = (g: Curve): [number, number] => { let v = 0, a = 0; for (let i = 0; i <= 80; i++) { const p = inSeg(g, (g.T * i) / 80); v = Math.max(v, Math.abs(p[1])); a = Math.max(a, Math.abs(p[2])); } return [v, a]; };
export function at(m: Solved, t: number): Three {
  t = Math.max(0, Math.min(m.T - 1e-12, t));
  let i = 0;
  while (i < m.seg.length - 1 && t >= m.seg[i + 1]!.t0) i++;
  return inSeg(m.seg[i]!, t - m.seg[i]!.t0);
}
const COEF = new Map<string, [number, number]>();
/** accelerazione massima di un cambio di velocità unitario, e di una corsa unitaria */
function coef(law: RowLaw, q = 0): [number, number] {
  const key = law + q, base = { k: "r" as const, law, q, T: 1, s0: 0, v0: 0 };
  if (!COEF.has(key)) COEF.set(key, [peak({ ...base, v1: 1, h: 0.5 })[1], peak({ ...base, v1: 0, h: 1 })[1]]);
  return COEF.get(key)!;
}

// --- soluzione --------------------------------------------------------------------------------------
/**
 * Dalle righe alle curve. Un arrivo scritto, o la fine del ciclo, è un punto fermo, e il tratto costante che lo precede si adatta:
 * la durata se è scritta la velocità, la velocità se è scritta la durata. Chi non può dice perché, lanciando il testo.
 */
export function solve(R: Row[], e: Env): Solved {
  const n = R.length, C = lastMove(R), { total, start, period, amax, open } = e, min = MIN * e.unit;
  if (period) { const sum = R.reduce((a, x) => a + x.d, 0); R[n - 1]!.d += period - sum; if (!(R[n - 1]!.d >= min)) throw "I tratti superano i 360°: accorciane uno"; }
  const V = R.map((x) => (x.k === "c" ? x.v! : x.k === "r" && x.ve !== "auto" ? x.ve || 0 : 0)), TD: (number | undefined)[] = Array(n), by: ("v" | "a" | "h" | undefined)[] = Array(n);
  const v0 = (i: number) => (R[i]!.k === "c" ? V[i]! : open && !i ? 0 : V[(i + n - 1) % n]!), v1 = (i: number): number => { if (open && i === n - 1) return R[i]!.k === "c" ? V[i]! : 0; const z = R[(i + 1) % n]!; return R[i]!.k === "c" || z.k === "r" ? V[i]! : z.k === "c" ? V[(i + 1) % n]! : 0; };
  const anchor = (i: number) => (i === C ? total : R[i]!.s), absorbs = (i: number) => i >= 0 && R[i]!.k === "c" && (i === C || (!R[i]!.w!.includes("h") && i + 1 < n && R[i + 1]!.k === "r" && anchor(i + 1) !== undefined));
  /** chi cede il tempo, quando il ciclo ha una durata fissa */
  const payer = (i: number) => { for (let j = i + 1; j < n; j++) if (R[j]!.k === "s") return j; return n - 1; };
  const link = (i: number) => i >= 0 && i < n - 1 && R[i]!.k === "r" && R[i + 1]!.k === "r" && !!R[i]!.ve, pass = (i: number) => link(i) || link(i - 1);
  let T: number[] = [], P: number[] = [], H: number[] = [], ok = false;
  for (let k = 0; k < 500 && !ok; k++) {
    T = R.map((x) => x.d);
    for (let i = 0; i < n; i++) if (TD[i] !== undefined) { if (period && i < n - 1) T[payer(i)]! -= TD[i]! - R[i]!.d; T[i] = TD[i]!; }
    let s = start, gap = 0;
    P = []; H = [];
    const set = (i: number, v: number) => { gap = Math.max(gap, Math.abs(v - V[i]!) / (1 + Math.abs(v))); V[i] = v; }, dur = (i: number, t: number, w: "v" | "a" | "h") => { gap = Math.max(gap, Math.abs(t - T[i]!) / e.unit); TD[i] = t; by[i] = w; };
    for (let i = 0; i < n; i++) {
      const x = R[i]!;
      P[i] = s;
      let h = 0;
      if (x.k === "c") {
        const end = i === C, own = !end && x.w!.includes("h"), led = period && i === n - 1 ? "d" : lead(x);
        if (absorbs(i) || own) {
          const S = own ? x.s ?? s + x.h! : anchor(end ? i : i + 1)!, T2 = own || end ? 0 : T[i + 1]!, v2 = own || end ? 0 : v1(i + 1);
          if (led === "v") dur(i, (S - s - ((V[i]! + v2) / 2) * T2) / V[i]!, "v");
          else {
            // anche i raccordi accanto cambiano spazio con questa velocità
            let co = 0, base = s;
            const p = i - 1;
            if (p >= 0 && R[p]!.k === "r" && anchor(p) === undefined && R[p]!.h === undefined && !link(p - 1) && !(own && x.s === undefined)) { co = T[p]! / 2; base = P[p]! + (v0(p) / 2) * T[p]!; }
            if (!open && i === n - 1 && n > 1 && R[0]!.k === "r" && !R.slice(0, i).some((_, q) => anchor(q) !== undefined)) { co += T[0]! / 2; base -= (V[i]! * T[0]!) / 2; }
            set(i, (S - base - (v2 / 2) * T2) / (co + T[i]! + T2 / 2));
          }
        }
        h = V[i]! * T[i]!;
      } else if (x.k === "r") {
        const a = v0(i), p = pass(i), S = anchor(i) ?? (x.h !== undefined ? s + x.h : undefined);
        if (link(i) && x.ve === "auto") {
          const S2 = anchor(i + 1) ?? (R[i + 1]!.h !== undefined && S !== undefined ? S + R[i + 1]!.h! : undefined), b2 = v1(i + 1);
          let v: number;
          if (S !== undefined && S2 !== undefined) { const h1 = S - s, h2 = S2 - S; v = h1 * h2 <= 0 ? 0 : ((2 * h1) / T[i]! - a + (2 * h2) / T[i + 1]! - b2) / 2; if (v * h1 < 0) v = 0; }
          else if (S2 !== undefined) v = (2 * (S2 - s) - a * T[i]! - b2 * T[i + 1]!) / (T[i]! + T[i + 1]!);
          // il tratto costante prima si adatta già a questo arrivo: la velocità di passaggio non si può ricavare anche da lì
          else if (S === undefined || absorbs(i - 1)) v = (a + b2) / 2;
          else { v = (2 * (S - s)) / T[i]! - a; if (link(i - 1) && R[i - 1]!.ve === "auto") v = (v + b2) / 2; }
          set(i, V[i]! + (v - V[i]!) * 0.6);
        }
        const b = v1(i), mean = (a + b) / 2, [cv, cs] = coef(x.law!, x.q);
        if (amax && !period && !p) { const t = Math.abs(b - a) > 1e-7 ? (cv * Math.abs(b - a)) / amax : S !== undefined && !near(S - s) ? Math.sqrt((cs * Math.abs(S - s)) / amax) : undefined; if (t !== undefined) dur(i, Math.max(t, min), "a"); }
        else if (!near(mean) && !p && S !== undefined && !absorbs(i - 1) && !period) { const t = (S - s) / mean; if (t > min) dur(i, t, "h"); }
        h = S !== undefined ? S - s : mean * T[i]!;
      }
      H[i] = h; s += h;
    }
    ok = gap < 1e-11;
  }
  if (!ok || V.some((v) => !Number.isFinite(v))) throw "Con questi valori il moto non si chiude";
  for (let i = 0; i < n; i++) if (!(T[i]! >= min)) {
    const x = R[i]!;
    if (x.k === "c" && by[i] === "v") {
      if (x.w!.includes("h") && i !== C) throw `Il tratto ${i + 1} parte già oltre il suo arrivo`;
      const S = anchor(i === C ? i : i + 1)!, T2 = i === C ? 0 : T[i + 1]!, p = i - 1, au = p >= 0 && R[p]!.k === "r" && anchor(p) === undefined, co = (au ? T[p]! / 2 : 0) + T2 / 2, top = co ? (S - (au ? P[p]! + (v0(p) / 2) * T[p]! : P[i]!) - ((i === C ? 0 : v1(i + 1)) / 2) * T2) / co : 0;
      throw top * V[i]! > 0 ? `Nel tratto ${i + 1} non c'è spazio per questa velocità: con questi raccordi si arriva al massimo a ${e.v(top)}` : `Il tratto ${i + 1} va dalla parte opposta rispetto al suo arrivo: cambia il segno della velocità o l'arrivo`;
    }
    throw period ? `Il tratto ${i + 1} non ha più gradi: accorcia quello prima` : `Il tratto ${i + 1} deve durare più di zero`;
  }
  let t = 0;
  const seg = R.map((x, i): Seg => {
    x.d = T[i]!;
    if (x.k === "c") x.v = V[i]!;
    const a = x.k === "s" ? 0 : v0(i), b = x.k === "s" ? 0 : v1(i), c: Curve = { k: x.k, law: x.law ?? "cycloidal", q: x.q ?? 0, T: T[i]!, s0: P[i]!, h: H[i]!, v0: a, v1: b }, [top, acc] = peak(c);
    const g: Seg = { ...c, t0: t, close: i === C, rest: !!period && i === n - 1, pass: pass(i), link: i < n - 1 && x.k === "r" && R[i + 1]!.k === "r", autoT: TD[i] !== undefined, byA: by[i] === "a", autoV: x.k === "c" && TD[i] === undefined && (absorbs(i) || (x.w!.includes("h") && lead(x) === "d")), acc, top, move: x.k === "r" && near(a) && near(b) };
    t += T[i]!;
    // la velocità va oltre quelle ai due estremi: arrivo, durata e velocità non tornano
    if (x.k === "r" && !g.move && !g.pass) {
      const lo = Math.min(a, b), hi = Math.max(a, b), q = Math.max(Math.abs(lo), Math.abs(hi)) * 0.02;
      let m = [a, a] as [number, number];
      for (let j = 0; j <= 60; j++) { const v = inSeg(g, (T[i]! * j) / 60)[1]; m = [Math.min(m[0], v), Math.max(m[1], v)]; }
      if (m[1] > hi + q) g.off = m[1]; else if (m[0] < lo - q) g.off = m[0];
    }
    return g;
  });
  return { seg, T: t, end: P[n - 1]! + H[n - 1]! };
}

/** dove la velocità salterebbe nasce un raccordo */
function mend(d: TablePlan, e: Env) {
  const R = d.rows, sp = (x: Row) => (x.k === "c" ? x.v! : 0);
  // una legge che non si richiude parte e finisce da ferma
  if (e.open) {
    const end = R[R.length - 1]!, t = (x: Row) => Math.min(0.15 * e.unit, x.d / 4);
    if (end.k === "c") R.push(blend(t(end), d.law));
    if (R[0]!.k === "c") { R.unshift(blend(t(R[0]!), d.law)); e.sel++; }
  }
  for (let i = 0; i < R.length - (e.open ? 1 : 0) && R.length > 1; i++) {
    const a = R[i]!, b = R[(i + 1) % R.length]!;
    if (a.k === "r" || b.k === "r" || Math.abs(sp(a) - sp(b)) < 1e-7) continue;
    const z = a.k === "s" ? b : b.k === "s" ? a : a.d > b.d ? a : b, t = Math.min(0.15 * e.unit, z.d / 4);
    if (e.period) z.d -= t;
    R.splice(i + 1, 0, blend(t, d.law));
    if (i < e.sel) e.sel++;
  }
}
/** risolve, e se due tratti costanti vicini hanno preso velocità diverse li raccorda */
export function settleTable(d: TablePlan, e: Env): Solved {
  for (let k = 0; ; k++) { const m = solve(d.rows, e), n = d.rows.length; mend(d, e); if (d.rows.length === n || k > 5) return m; }
}

// --- comandi: lavorano sulle righe e spostano e.sel sulla riga da tenere scelta. Chi non può lancia il motivo ---
export function setRowSpeed(d: TablePlan, m: Solved, e: Env, i: number, v?: number) {
  const x = d.rows[i]!;
  if (x.k === "r") { if (v === undefined) x.ve = "auto"; else if (v) x.ve = v; else delete x.ve; return; }
  if (x.k !== "c") throw "Questo tratto sta fermo: scegli prima Costante";
  if (!v) { setRowLaw(d, m, e, i, "stop"); return; }
  if (x.h !== undefined && x.h * v < 0) x.h = -x.h;
  x.v = v; writes(x, "v"); mend(d, e);
}
function wrote(d: TablePlan, m: Solved, i: number) {
  const x = d.rows[i]!, g = m.seg[i]!;
  if (g.byA) throw "La durata la decide l'accelerazione dei raccordi: toglila nelle impostazioni per scriverla tu";
  if (x.k === "c") writes(x, "d"); else if (x.k === "r" && !g.move && !g.pass && g.autoT) { delete x.s; delete x.h; }
}
export function setRowTime(d: TablePlan, m: Solved, i: number, t: number) { wrote(d, m, i); d.rows[i]!.d = t; }
/** sposta l'istante in cui un tratto finisce: gli altri restano dove sono, paga il tratto dopo */
export function setRowEnd(d: TablePlan, m: Solved, e: Env, i: number, t: number) {
  const R = d.rows, g = m.seg[i]!, dt = t - g.t0 - g.T, z = R[i + 1], min = MIN * e.unit;
  if (e.period && i === R.length - 1) throw "L'ultimo tratto finisce sempre a 360°";
  if (!(g.T + dt >= min)) throw `Il tratto ${i + 1} comincia a ${e.t(g.t0)}: deve finire dopo`;
  if (z && !(z.d - dt >= min)) throw `Il tratto ${i + 2} finisce a ${e.t(m.seg[i + 1]!.t0 + m.seg[i + 1]!.T)}: sposta prima quello`;
  wrote(d, m, i); R[i]!.d += dt;
  if (z) z.d -= dt;
}
/** aggiunge in fondo il tratto che riporta alla fine del ciclo, senza superare la velocità che c'è già */
function giveBack(d: TablePlan, m: Solved, e: Env, way: number) {
  const R = d.rows, z = R[R.length - 1]!, top = Math.max(...m.seg.map((g) => g.top)) * e.unit;
  let t = top > 1 ? Math.max(0.2, Math.ceil((40 * way) / top) / 20) * e.unit : R.find((x) => x.k === "r")?.d ?? 0.5 * e.unit;
  if (e.period) { t = z.d / 2; z.d = t; }
  R.push(blend(t, d.law));
  e.said = e.lap ? "Ho aggiunto il tratto che completa il giro" : e.turns ? "Ho aggiunto il tratto che completa la corsa del ciclo" : "Ho aggiunto il ritorno: il ciclo si ripete e finisce dove comincia";
}
export function setRowArrival(d: TablePlan, m: Solved, e: Env, i: number, to: number, rel = false): void {
  const R = d.rows, x = R[i]!, g = m.seg[i]!, C = lastMove(R), S = rel ? g.s0 + to : to;
  if (x.k === "s") {
    if (rel) throw "Una sosta non fa strada";
    for (let j = i - 1; j >= 0; j--) if (R[j]!.k !== "s") return setRowArrival(d, m, e, j, to);
    throw "Questa sosta è alla partenza del ciclo";
  }
  if (rel && !g.move && !g.pass && !(to * (g.v0 + g.v1) > 0)) throw "Lo spazio ha lo stesso verso della velocità";
  const put = () => { delete x.s; delete x.h; if (rel) x.h = to; else x.s = to; };
  if (i === C) {
    if (Math.abs(S - e.total) < 1e-6) return;
    if (e.open) { d.total = S; e.total = S; return; }
    if (!near(g.v1) && x.k === "r") throw "Questo raccordo chiude il ciclo: il suo arrivo si ricava";
    put();
    if (x.k === "c") { writes(x, "h"); const t = Math.min(0.2 * e.unit, x.d / 4); if (e.period) x.d -= t; R.splice(i + 1, 0, blend(t, d.law)); }
    return giveBack(d, m, e, Math.abs(e.total - S));
  }
  if (e.period && x.k === "r" && !g.move && !g.pass && !(R[i - 1]?.k === "c" && !R[i - 1]!.w!.includes("h"))) throw "Con il ciclo a 360° questo arrivo si ricava dai gradi e dalle velocità accanto";
  put();
  if (x.k === "c") writes(x, "h");
}
export function freeArrival(d: TablePlan, i: number) { const x = d.rows[i]!; delete x.s; delete x.h; if (x.k === "c") { const l = lead(x); x.w = [l, l === "v" ? "d" : "v"]; } }
/** unisce un tratto costante ai raccordi che ha accanto */
function merge(d: TablePlan, m: Solved, i: number, law: RowLaw): number {
  const R = d.rows, C = lastMove(R);
  let a = R[i - 1]?.k === "r" ? i - 1 : i, b = R[i + 1]?.k === "r" ? i + 1 : i;
  // leggi unite da una velocità di passaggio vanno insieme
  while (b > i && b < C && R[b]!.ve && R[b + 1]!.k === "r") b++;
  while (a < i && a > 0 && R[a - 1]!.k === "r" && R[a - 1]!.ve) a--;
  const g = m.seg[b]!, t = R.slice(a, b + 1).reduce((q, x) => q + x.d, 0);
  R.splice(a, b - a + 1, blend(t, law, b !== C && near(m.seg[a]!.v0) && near(g.v1) ? { s: g.s0 + g.h } : {}));
  return a;
}
/** un movimento da fermo a fermo diventa raccordo, tratto costante, raccordo: stessi tempi e stesso arrivo */
function trapeze(d: TablePlan, m: Solved, i: number): number {
  const R = d.rows, x = R[i]!, g = m.seg[i]!, T = x.d;
  R.splice(i, 1, blend(T / 5, x.law), hold(g.h / (0.8 * T), 0.6 * T, ["d", "v"]), blend(T / 5, x.law, i === lastMove(R) ? {} : { s: g.s0 + g.h }));
  return i + 1;
}
export function setRowLaw(d: TablePlan, m: Solved, e: Env, i: number, w: RowLaw | "stop" | "const"): void {
  const R = d.rows, x = R[i]!, g = m.seg[i]!, C = lastMove(R);
  if (w === "stop") {
    if (x.k === "s") return;
    const old = [...R];
    R[i] = rest(x.d);
    const dead = (j: number) => { const z = R[j]; if (z?.k !== "r" || j === lastMove(R) || z.s !== undefined || z.h !== undefined) return false; const a = R[j - 1], b = R[j + 1]; return (!a || a.k === "s") && (!b || b.k === "s"); };
    if (x.k === "c") {
      if (dead(i + 1)) { if (e.period) R[i]!.d += R[i + 1]!.d; R.splice(i + 1, 1); }
      if (dead(i - 1)) { if (e.period) R[i]!.d += R[i - 1]!.d; R.splice(i - 1, 1); i--; }
    }
    e.sel = i; reclose(d, e, m, old); mend(d, e); return;
  }
  // una sosta finale che si muove diventa l'ultimo movimento: quello di prima tiene il suo arrivo
  if (x.k === "s" && i > C && R[C]?.k === "r") R[C]!.s = e.total;
  if (w === "const") {
    if (x.k === "c") return;
    if (x.k === "r" && !g.move) { const v = (g.v0 + g.v1) / 2; if (near(v)) throw "Qui la velocità media è zero: aggiungi prima un tratto"; R[i] = hold(v, x.d); e.sel = i; mend(d, e); return; }
    if (x.k === "s") R[i] = blend(x.d, d.law);
    let q = solve(R, e);
    if (near(q.seg[i]!.h)) { const s = q.seg[i]!.s0, room = e.total - s; setRowArrival(d, q, e, i, Math.abs(room) > 1 ? s + room / 2 : s + 20); q = solve(R, e); }
    e.sel = trapeze(d, q, i); return;
  }
  d.law = w;
  if (x.k === "r") { x.law = w; if (w === "ramp") x.q ??= 0.25; else delete x.q; } else if (x.k === "s") R[i] = blend(x.d, w); else e.sel = merge(d, m, i, w);
}
/** tratto nuovo dopo quello scelto: dopo una sosta un movimento, dopo un movimento una sosta, in un tratto costante un altro costante */
export function addRow(d: TablePlan, m: Solved, e: Env, i: number): void {
  const R = d.rows, x = R[i]!, g = m.seg[i]!, C = lastMove(R);
  if (R.length > MAX_ROWS - 2) throw "Sono già molti tratti";
  if (x.k === "c") return splitRow(d, m, e, i, g.T / 2);
  if (x.k === "r" && !near(g.v1)) { if (R[i + 1]?.k === "c") { splitRow(d, m, e, i + 1, m.seg[i + 1]!.T / 2); e.sel = i + 1; return; } return splitRow(d, m, e, i, g.T / 2); }
  const N = x.k === "s" ? blend(0.5 * e.unit, d.law) : rest(0.3 * e.unit);
  if (N.k === "r" && i > C && C >= 0) { const z = R[C]!; if (z.k === "r") z.s = e.total; else throw "Il tratto costante chiude il ciclo: aggiungi prima di lui"; }
  if (e.period) { const z = R[i + 1] ?? x; N.d = z.d / 2; z.d /= 2; }
  R.splice(i + 1, 0, N); e.sel = i + 1;
}
/** divide un tratto in un istante preciso */
export function splitRow(d: TablePlan, m: Solved, e: Env, i: number, t: number): void {
  const x = d.rows[i]!, g = m.seg[i]!, a = copy(x);
  if (t < 0.01 * e.unit || g.T - t < 0.01 * e.unit) throw "Qui non c'è spazio per un altro tratto";
  if (d.rows.length >= MAX_ROWS) throw "Sono già molti tratti";
  a.d = t; x.d = g.T - t;
  if (x.k === "c") {
    if (x.h !== undefined) { a.h = (x.h * t) / g.T; x.h -= a.h; } else { delete a.s; a.w = ["v", "d"]; }
    if (!x.w!.includes("h")) x.w = ["v", "d"];
  } else if (x.k === "r") {
    const s = inSeg(g, t)[0] - g.s0;
    delete a.s; delete a.h; a.ve = "auto";
    if (g.move || g.pass) { if (x.h !== undefined) { a.h = s; x.h -= s; } else a.s = g.s0 + s; }
  }
  d.rows.splice(i, 0, a); e.sel = i + 1;
}
export function removeRow(d: TablePlan, m: Solved, e: Env, i: number): void {
  const R = d.rows, n = R.length, x = R[i]!, p = R[(i + n - 1) % n]!, z = R[(i + 1) % n]!, old = [...R], sp = (q: Row) => (q.k === "c" ? q.v! : 0);
  if (n < 2) throw "Serve almeno un tratto";
  if (x.k === "c" && (R[i - 1]?.k === "r" || R[i + 1]?.k === "r")) { merge(d, m, i, (R[i - 1]?.k === "r" ? R[i - 1]! : R[i + 1]!).law!); e.sel = Math.max(0, i - 1); return; }
  if (x.k === "r" && p.k !== "r" && z.k !== "r" && Math.abs(sp(p) - sp(z)) > 1e-7) throw "Questo raccordo unisce due velocità diverse: togli il tratto costante accanto, e i suoi raccordi si uniscono";
  if (e.period) (i < n - 1 ? z : p).d += x.d;
  R.splice(i, 1); e.sel = Math.max(0, i - 1); reclose(d, e, m, old); mend(d, e);
}
/** tolto il ritorno di un motore che va avanti e indietro, il ciclo finisce di nuovo dove finiva l'andata. Una legge che non si richiude finisce dove arrivava l'ultimo movimento rimasto */
function reclose(d: TablePlan, e: Env, m: Solved, old: Row[]) {
  const last = d.rows[lastMove(d.rows)], v = last?.s, was = last ? old.indexOf(last) : -1;
  if (e.open) { if (!last) d.total = e.total = 0; else if (was >= 0 && was < lastMove(old)) d.total = e.total = m.seg[was]!.s0 + m.seg[was]!.h; return; }
  if (v && e.turns && Math.abs(v - e.total) > 1e-6 && Math.abs(v / 360 - Math.round(v / 360)) < 1e-9) { d.total = v; e.total = v; }
}
/** la stessa tabella percorsa in un tempo `f` volte più lungo */
export function stretchRows(R: Row[], f: number) { for (const x of R) { x.d *= f; if (x.v) x.v /= f; if (typeof x.ve === "number") x.ve /= f; } }
/** passa dai secondi ai 360° della camma e viceversa. A 360° i tempi sono fissi, quindi nei tratti che si adattano si ricava la velocità */
export function setTurn(d: TablePlan, m: Solved, turn?: number) {
  if (turn) { stretchRows(d.rows, turn / m.T); d.turn = turn; } else delete d.turn;
  for (const x of d.rows) if (x.k === "c") x.w = x.w!.includes("h") ? [turn ? "d" : "v", "h"] : turn ? ["d", "v"] : ["v", "d"];
}
/** tra arrivi e spazi: cambia come si scrive, non il moto */
export function setSpace(d: TablePlan, m: Solved, on: boolean) {
  d.rows.forEach((x, i) => {
    const g = m.seg[i]!;
    if (x.k === "s" || g.close) return;
    if (on) { if (x.s !== undefined && (x.k === "c" || g.move)) { x.h = g.h; delete x.s; } } else if (x.h !== undefined) { if (x.k === "c" || g.move) x.s = g.s0 + g.h; delete x.h; }
  });
  if (on) d.space = true; else delete d.space;
}

// --- copia: sempre movimenti interi, da fermo a fermo, così non nascono salti ---
export interface Copied { a: number; b: number; at: number; n: number; cut?: [number, number]; total?: number; pay?: [number, number]; tight?: [number, number]; rest?: number; half?: true }
/** allarga la scelta finché comincia e finisce da fermo. Al contrario le soste agli estremi non servono */
export function wholeMove(d: TablePlan, m: Solved, a: number, b: number, back: boolean): [number, number] {
  const R = d.rows, g = m.seg;
  if (back) { while (a < b && R[a]!.k === "s") a++; while (b > a && R[b]!.k === "s") b--; }
  while (a > 0 && !near(g[a]!.v0)) a--;
  while (b < R.length - 1 && !near(g[b]!.v1)) b++;
  return [a, b];
}
/** tratti da proporre. Al contrario tutta l'andata, se va sempre nello stesso verso; uguale il movimento scelto con la sosta che lo precede, o il ciclo intero */
export function proposeCopy(d: TablePlan, m: Solved, e: Env, back: boolean, whole: boolean, sel: number): [number, number] {
  const R = d.rows, g = m.seg;
  if (back) {
    let q = lastMove(R);
    while (q > 0 && !near(g[q]!.v0)) q--;
    let z = q - 1;
    while (z >= 0 && R[z]!.k === "s") z--;
    const a = R.findIndex((x) => x.k !== "s"), w = a < 0 ? [] : g.slice(a, z + 1).map((x) => x.h).filter((h) => !near(h));
    if (z >= a && a >= 0 && (w.every((h) => h > 0) || w.every((h) => h < 0)) && Math.abs(g[a]!.s0 - m.end) < 1e-6) return [a, z];
  } else if (whole && !e.turns) return [0, R.length - 1];
  let [a, b] = wholeMove(d, m, sel, sel, back);
  if (!back) { if (R[a]!.k === "s") { if (a === b && b < R.length - 1) b = wholeMove(d, m, a + 1, a + 1, false)[1]; } else if (a > 0 && R[a - 1]!.k === "s") a--; }
  return [a, b];
}
/** ripete i tratti da a a b dopo b, o al contrario dopo la sosta che segue. Torna che cosa cambia, per dirlo prima */
export function copyRows(d: TablePlan, m: Solved, e: Env, a: number, b: number, back: boolean): Copied {
  const R = d.rows, g = m.seg, n = R.length, C = lastMove(R);
  [a, b] = wholeMove(d, m, a, b, back);
  if (!near(g[a]!.v0) || !near(g[b]!.v1)) throw "Il ciclo riparte in movimento: qui non c'è un tratto da fermo a fermo da copiare";
  if (back && !R.slice(a, b + 1).some((x, i) => x.k !== "s" && !near(g[a + i]!.h))) throw "Questo tratto sta fermo: scegline uno che si muove";
  if (n + b - a + 1 > MAX_ROWS) throw `Al massimo ${MAX_ROWS} tratti`;
  const A = g[a]!.s0, B = g[b]!.s0 + g[b]!.h, D = back ? A - B : B - A, shut = C >= a && C <= b, still = near(D), end = B + D, out: Copied = { a, b, at: b + 1, n: b - a + 1 };
  let total = e.total;
  if (shut && !still) {
    if (!e.turns && !e.open) throw "Questo movimento chiude il ciclo: copia l'andata, oppure tutto il ciclo dal primo all'ultimo tratto";
    if (e.turns && Math.abs(end / 360 - Math.round(end / 360)) > 1e-6) throw `Così il motore si fermerebbe a ${e.p(end)}, che non è un giro intero: copia tutti i tratti del ciclo`;
    out.total = total = e.turns ? Math.round(end / 360) * 360 : Math.abs(end) < 1e-9 ? 0 : end;
  }
  const half = !!e.period && !back && a === 0 && b === n - 1;
  // dove va, e il movimento di chiusura che diventa inutile
  let next = b + 1, cut = 0;
  if (R[next]?.k === "s") next++;
  if (back) out.at = next;
  if (!shut && C >= next && Math.abs(end - total) < 1e-6) { let q = C; while (q > next && !near(g[q]!.v0)) q--; if (q === next) { cut = C - next + 1; out.cut = [next, C]; } }
  const list: Row[] = [];
  if (!back) for (let i = a; i <= b; i++) { const x = copy(R[i]!); if (x.s !== undefined) x.s = g[i]!.s0 + g[i]!.h + D; if (i === C && !still) x.s = end; list.push(x); }
  else for (let i = b; i >= a; i--) {
    const x = R[i]!, q = g[i]!;
    if (x.k === "s") { list.push(rest(x.d)); continue; }
    if (x.k === "c") { const l = lead(x); list.push(hold(-x.v!, x.d, [l, l === "v" ? "d" : "v"])); continue; }
    const z = blend(x.d, x.law, x.q !== undefined ? { q: x.q } : {});
    if (i > a && R[i - 1]!.k === "r" && R[i - 1]!.ve && !near(q.v0)) z.ve = -q.v0;
    if (q.pass || (!q.move && Math.abs(q.h - ((q.v0 + q.v1) / 2) * x.d) > 1e-6)) z.h = -q.h;
    else if (near(q.v0)) { if (d.space) z.h = -q.h; else z.s = q.s0; }
    list.push(z);
  }
  if (shut) { const x = R[C]!; delete x.h; x.s = g[C]!.s0 + g[C]!.h; }
  // tutto il ciclo due volte in un giro: ogni tratto dura la metà
  if (half) { stretchRows(R, 0.5); stretchRows(list, 0.5); out.half = true; }
  // a 360° il posto lo danno il movimento tolto e la sosta finale; se non basta la copia si accorcia
  else if (e.period) {
    const last = R[n - 1]!, pays = n - 1 > b && last.k === "s", need = list.reduce((t, x) => t + x.d, 0), free = cut ? R.slice(next, C + 1).reduce((t, x) => t + x.d, 0) : 0, room = free + (pays ? Math.max(0, last.d - e.period / 72) : 0), f = Math.min(1, room / need);
    if (f < (back ? 0.2 : 1)) throw `La copia non ci sta: servono ${e.t(need)} e ne restano ${e.t(room)}. Accorcia prima un tratto`;
    if (f < 1) { stretchRows(list, f); out.tight = [room, need]; }
    const due = need * f - free;
    if (due > 1e-9) { last.d -= due; out.pay = [n - 1, due]; } else if (pays) last.d -= due; else if (-due >= MIN * e.unit) out.rest = -due;
  }
  d.rows = [...R.slice(0, out.at), ...list, ...R.slice(out.at).filter((_, i) => !(cut && i + out.at >= next && i + out.at <= C)), ...(out.rest ? [rest(out.rest)] : [])];
  const z = d.rows[lastMove(d.rows)]!;
  if (list.includes(z)) { delete z.s; delete z.h; }
  if (out.total !== undefined) { d.total = total; e.total = total; }
  e.sel = out.at;
  return out;
}

// --- dal metodo ai tratti dell'app ---------------------------------------------------------------
export interface Piece { span: number; to: number; profile: Profile; run: [number, number, number, number]; /** riga da cui viene */ row: number }
const plain: Omit<Env, "total" | "start" | "unit"> = { sel: 0, v: (v) => String(Math.round(v * 10) / 10).replace(".", ","), t: (t) => String(Math.round(t * 1000) / 1000).replace(".", ","), p: (p) => String(Math.round(p * 10) / 10).replace(".", ",") };
/** ambiente di una tabella; `o` dà quello che il foglio sa in più */
export const envOf = (d: TablePlan, o: Partial<Env> = {}): Env => ({ ...plain, total: d.total, start: d.deg ? d.total : 0, unit: d.deg ? 120 : d.line ? 40 : 1, ...(d.line ? { open: true } : {}), ...(d.deg ? { period: 360 } : d.turn ? { period: d.turn } : {}), ...(d.amax && !d.deg && !d.line && !d.turn ? { amax: d.amax } : {}), ...o });
/** tratti della legge. Una rampa dolce ne prende tre, e il doppio se parte e arriva ferma */
export function pieces(m: Solved): Piece[] {
  const out: Piece[] = [];
  m.seg.forEach((g, row) => {
    let to = g.s0;
    const add = (span: number, p: Profile, run: Piece["run"], h: number) => { to += h; out.push({ span, to, profile: p, run, row }); };
    const ramp = (T: number, a: number, b: number) => {
      const d = b - a;
      if (!g.q) { add(T, "const", [a, b, 0, 0], ((a + b) / 2) * T); return; }
      const A = d / (T * (1 - g.q)), t = T * g.q, va = a + (A * t) / 2, vb = b - (A * t) / 2, Q = integrals("cycloidal", 1)[1];
      add(t, "cycloidal", [a, va, 0, A], a * t + A * t * t * Q); add(T - 2 * t, "const", [va, vb, 0, 0], ((va + vb) / 2) * (T - 2 * t)); add(t, "cycloidal", [vb, b, A, 0], vb * t + t * t * (A / 2 - A * Q));
    };
    const law = lawOf(g);
    if (g.k !== "r") add(g.T, "const", [g.v0, g.v0, 0, 0], g.h);
    else if (law !== "ramp") add(g.T, law, [g.v0, g.v1, 0, 0], g.h);
    else if (g.move) { const top = (2 * g.h) / g.T; ramp(g.T / 2, 0, top); ramp(g.T / 2, top, 0); }
    else ramp(g.T, g.v0, g.v1);
    out[out.length - 1]!.to = g.s0 + g.h;
  });
  for (const p of out) p.to = Math.abs(p.to) < 1e-9 ? 0 : Math.round(p.to * 1e9) / 1e9;
  return out;
}
/** tratti della tabella, o perché non si può ricavare. Le righe si completano con i valori ricavati */
export function tableLaw(d: TablePlan, o: Partial<Env> = {}): Piece[] | string {
  try { return pieces(settleTable(d, envOf(d, o))); } catch (x) { if (typeof x === "string") return x; throw x; }
}
/** tratti di camma di una tabella in gradi, o in mm di corsa per una lineare */
export function tableCam(d: TablePlan, o: Partial<Env> = {}): MCamStep[] | string {
  const law = tableLaw(d, o), low = typeof law === "string" ? undefined : law.find((s) => s.to < -1e-6);
  return typeof law === "string" ? law : low ? `Nel tratto ${low.row + 1} l'alzata scende sotto zero` : law.map(({ span, to, profile, run }) => ({ deg: span, to: Math.max(0, to), profile, run }));
}
export const LAWS: readonly RowLaw[] = ["cycloidal", "poly5", "harmonic", "modtrap", "modsine", "trapezoid", "ramp"];
/** tabella letta da un file; undefined se non è valida */
export function readTable(raw: unknown): TablePlan | undefined {
  const r = raw as Partial<TablePlan> | null, num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v), pos = (v: unknown): v is number => num(v) && v > 0, law = (v: unknown): RowLaw => LAWS.find((x) => x === v) ?? "cycloidal";
  if (!r || r.type !== "table" || !Array.isArray(r.rows) || !r.rows.length || r.rows.length > MAX_ROWS || !num(r.total)) return undefined;
  const rows = r.rows.map((x): Row | null => {
    const s = (x ?? {}) as Partial<Row>, arrive = { ...(num(s.s) ? { s: s.s } : num(s.h) ? { h: s.h } : {}) };
    if (!pos(s.d)) return null;
    if (s.k === "s") return rest(s.d);
    if (s.k === "r") return { k: "r", law: law(s.law), d: s.d, ...(s.law === "ramp" ? { q: num(s.q) && s.q >= 0 && s.q <= 0.5 ? s.q : 0.25 } : {}), ...arrive, ...(s.ve === "auto" || (num(s.ve) && s.ve) ? { ve: s.ve as number | "auto" } : {}) };
    if (s.k !== "c" || !num(s.v) || !s.v) return null;
    const w = Array.isArray(s.w) ? [...new Set(s.w.filter((y) => y === "v" || y === "d" || (y === "h" && ("s" in arrive || "h" in arrive))))].slice(0, 2) : [];
    return w.length === 2 ? { k: "c", v: s.v, d: s.d, w, ...(w.includes("h") ? arrive : {}) } : hold(s.v, s.d);
  });
  if (rows.some((x) => !x)) return undefined;
  const d: TablePlan = { type: "table", rows: rows as Row[], total: r.total, law: law(r.law), ...(r.deg === true ? { deg: true } : r.line === true ? { line: true } : pos(r.turn) ? { turn: r.turn } : {}), ...(r.space === true ? { space: true } : {}), ...(r.ends === true ? { ends: true } : {}), ...(pos(r.amax) ? { amax: r.amax } : {}) };
  return typeof tableLaw(d) === "string" ? undefined : d;
}
/** la stessa tabella con le posizioni moltiplicate per `k`, anche negativo */
export const scaleTable = (d: TablePlan, k: number): TablePlan => ({ ...d, total: k * d.total || 0, ...(d.amax ? { amax: Math.abs(k) * d.amax } : {}), rows: d.rows.map((x) => ({ ...x, ...(x.v ? { v: k * x.v } : {}), ...(x.s === undefined ? {} : { s: k * x.s || 0 }), ...(x.h === undefined ? {} : { h: k * x.h || 0 }), ...(typeof x.ve === "number" ? { ve: k * x.ve } : {}) })) });
