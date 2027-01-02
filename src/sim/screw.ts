/**
 * Attuatore a vite: dal moto e dalla spinta del carrello ai giri e alla coppia del motore, e i limiti della vite.
 * Formule dei cataloghi di viti (MISUMI, NTN-SNR, ZIMM); i valori tipici stanno in `model/screw.ts`.
 */
import type { MAxis, MechDoc } from "../model/doc";
import { driverName } from "../model/doc";
import { fullScrew, type MScrew, type ScrewEnds, screwSizes, setSize, sizeOf } from "../model/screw";
import type { Cycle } from "./cycle";
import type { Forces } from "./forces";
import { driveSeries } from "./inverse";

/** moto del carrello in mm e secondi, spinta in N positiva quando spinge in avanti */
export interface ScrewRun { t: number[]; pos: number[]; vel: number[]; acc: number[]; force: number[] }
const E = 206000, RHO = 7.85e-6; // N/mm², kg/mm³
/** supporti: fattore del carico di punta e autovalore della velocità critica */
export const ENDS: Record<ScrewEnds, [n: number, k: number]> = { free: [0.25, 1.875], plain: [1, Math.PI], one: [2, 3.927], both: [4, 4.73] };
/** quota della velocità critica e del carico di punta che si può usare */
const SAFE_SPEED = 0.8, SAFE_LOAD = 0.5;
/** diametro × giri delle chiocciole a sfere; pressione e pressione × velocità di quelle in bronzo; fattore di carico e durata minima */
export const LIMITS = { /** trazione o compressione nel nocciolo, N/mm² */ stress: 147, dn: 90000, press: 5, pv: 300, shock: 1.5, life: 10000 };

export type ScrewFault = "critical" | "buckle" | "dn" | "life" | "press" | "pv" | "rpm" | "tn" | "tp";
export interface ScrewReport {
  /** giri al minuto della vite e del motore, e istante del massimo */
  rpm: number; motor: number; iRpm: number;
  /** giri della vite per fare la corsa del ciclo */
  turns: number;
  /** coppia del motore lungo il ciclo, N·m: positiva quando spinge in avanti */
  torque: number[];
  peak: number; iPeak: number; rms: number;
  /** coppia per restare fermi nelle soste; null se non ce ne sono */
  hold: number | null;
  /** W */
  power: number;
  /** rendimento da motore a carrello */
  eff: number;
  /** il carico può far girare la vite: da ferma serve un freno */
  back: boolean;
  /** spinta massima e giri massimi ammessi dalla vite */
  force: number; buckle: number; thrust: number; critical: number;
  dn: number | null;
  /** ore; Infinity se non lavora sotto carico. null se manca il carico dinamico */
  life: number | null;
  /** N/mm² e N/mm²·m/min della chiocciola trapezia */
  press: number | null; pv: number | null;
  /** inerzia della vite, kg·cm² */
  js: number;
  faults: ScrewFault[];
}

export function screwReport(s: MScrew, run: ScrewRun, stroke = 0): ScrewReport {
  const go = Math.max(...run.pos) - Math.min(...run.pos), S = fullScrew(s, Math.max(stroke, go)), n = run.t.length;
  const turn = (2 * Math.PI) / S.lead, tan = S.lead / (Math.PI * S.mid);
  // rendimento quando il motore spinge, e quando è il carico a spingere: negativo vuol dire che la vite non torna indietro da sola
  const eta = S.ball ? S.eff : (1 - S.mu * tan) / (1 + S.mu / tan), back = S.ball ? 2 - 1 / S.eff : (1 - S.mu / tan) / (1 + S.mu * tan), gback = 2 - 1 / S.geff;
  const js = (Math.PI * RHO * S.d ** 4 * S.span) / 32 * 1e-6, jm = S.jm * 1e-4;
  const vTop = Math.max(...run.vel.map(Math.abs), 1e-12), aTop = Math.max(...run.acc.map(Math.abs), 1e-12);
  const way = run.vel.map((v, i) => (Math.abs(v) > 1e-6 * vTop ? Math.sign(v) : Math.abs(run.acc[i]!) > 1e-6 * aTop ? Math.sign(run.acc[i]!) : 0));
  const torque = run.force.map((F, i) => {
    const w = way[i]!, al = (run.acc[i]!) * turn, flat = (F * S.lead) / (2 * Math.PI * 1000);
    const load = F * w > 0 ? flat / eta : w ? flat * back : flat * Math.max(0, back);
    const T = load + js * al + S.drag * w;
    return (T * w > 0 ? T / S.geff : w ? T * gback : T * Math.max(0, gback)) / S.ratio + jm * al * S.ratio;
  });
  // medie nel tempo con i trapezi
  const mean = (f: (i: number) => number) => { let q = 0; for (let i = 1; i < n; i++) q += ((f(i) + f(i - 1)) / 2) * (run.t[i]! - run.t[i - 1]!); return q / (run.t[n - 1]! - run.t[0]! || 1); };
  const most = (v: number[]) => v.reduce((b, x, i) => (Math.abs(x) > Math.abs(v[b]!) ? i : b), 0);
  const iPeak = most(torque), iRpm = most(run.vel), rpm = (Math.abs(run.vel[iRpm]!) / S.lead) * 60, motor = rpm * S.ratio, still = torque.filter((_, i) => !way[i]).map(Math.abs);
  const rms = Math.sqrt(mean((i) => torque[i]! ** 2)), peak = Math.abs(torque[iPeak]!), force = Math.max(...run.force.map(Math.abs));
  const [kn, kw] = ENDS[S.ends], I = (Math.PI * S.root ** 4) / 64;
  const buckle = (SAFE_LOAD * kn * Math.PI ** 2 * E * I) / S.span ** 2, critical = (SAFE_SPEED * 60 * kw ** 2 * (S.root / 4) * Math.sqrt((E * 1000) / RHO)) / (2 * Math.PI * S.span ** 2);
  // una vite corta non si piega: la fermano il nocciolo o la chiocciola
  const thrust = Math.min(buckle, (LIMITS.stress * Math.PI * S.root ** 2) / 4, S.ball && S.load ? S.load * 1000 : Infinity);
  const dn = S.ball ? S.d * rpm : null;
  // durata: media cubica della spinta pesata sui giri fatti
  const road = mean((i) => Math.abs(run.vel[i]!)), cube = road > 1e-12 ? Math.cbrt(mean((i) => Math.abs(run.force[i]!) ** 3 * Math.abs(run.vel[i]!)) / road) : 0;
  const life = !S.ball || !S.load ? null : cube * road > 1e-9 ? ((S.load * 1000) / (cube * LIMITS.shock)) ** 3 * 1e6 / ((road / S.lead) * 3600) : Infinity;
  const area = (Math.PI * S.mid * S.nut) / 2, slide = (v: number) => (Math.abs(v) / S.lead) * 60 * Math.hypot(Math.PI * S.mid, S.lead) / 1000;
  const press = S.ball ? null : force / area, pv = S.ball ? null : Math.max(...run.force.map((F, i) => (Math.abs(F) / area) * slide(run.vel[i]!)));
  const over = (x: number | null, top: number | undefined) => x !== null && top !== undefined && x > top * (1 + 1e-6), faults: ScrewFault[] = [];
  for (const [k, bad] of [["critical", over(rpm, critical)], ["buckle", over(force, thrust)], ["dn", over(dn, LIMITS.dn)], ["life", life !== null && life < LIMITS.life], ["press", over(press, LIMITS.press)], ["pv", over(pv, LIMITS.pv)], ["rpm", over(motor, s.rpm)], ["tn", over(rms, s.tn)], ["tp", over(peak, s.tp)]] as const) if (bad) faults.push(k);
  return { rpm, motor, iRpm, turns: go / S.lead, torque, peak, iPeak, rms, hold: still.length ? Math.max(...still) : null, power: Math.max(...torque.map((T, i) => Math.abs(T * run.vel[i]! * turn * S.ratio))), eff: eta * S.geff, back: back > 0 && gback > 0, force, buckle, thrust, critical, dn, life, press, pv, js: js * 1e4, faults };
}

/** difetti che dipendono dalla vite e non dal motore */
const OWN: ScrewFault[] = ["critical", "buckle", "dn", "life", "press", "pv"];
/** se la vite non basta, la taglia di catalogo più piccola dello stesso tipo che va bene; null se va già bene o se nessuna basta */
export function enough(s: MScrew, run: ScrewRun, stroke = 0): number | null {
  const bad = (x: MScrew) => screwReport(x, run, stroke).faults.some((f) => OWN.includes(f));
  if (!bad(s)) return null;
  const i = screwSizes(s.kind).findIndex((_, i) => { const x = { ...s }; setSize(x, i); return !bad(x); });
  return i < 0 || i === sizeOf(s) ? null : i;
}

/** asse di un attuatore o di un cilindro elettrico */
export const axisOf = (doc: MechDoc, id: string): MAxis | undefined => doc.slides.find((x) => x.id === id)?.axis ?? doc.cylinders.find((x) => x.id === id)?.axis;
/** moto e spinta di un asse nel ciclo; null se il ciclo si ferma prima o passa da un punto morto */
export function screwRun(doc: MechDoc, c: Cycle, forces: Forces | null, id: string): ScrewRun | null {
  if (c.stop !== null || c.limits) return null;
  const d = driveSeries(doc, c, id), f = forces?.drivers.find((x) => x.id === id)?.effort;
  return { t: c.samples.map((x) => x.t), pos: d.pos, vel: d.vel, acc: d.acc, force: f ?? d.pos.map(() => 0) };
}

const num = (x: number, dec = 1) => x.toFixed(dec).replace(".", ",");
/** che cosa non va, in parole */
export function faultText(f: ScrewFault, r: ScrewReport, s: MScrew): string {
  switch (f) {
    case "critical": return `la vite arriva a ${num(r.rpm, 0)} g/min, ma oltre ${num(r.critical, 0)} può vibrare`;
    case "buckle": return `la spinta arriva a ${num(r.force, 0)} N, ma questa vite regge ${num(r.thrust, 0)} N${r.thrust === r.buckle ? " prima di piegarsi" : ""}`;
    case "dn": return `la chiocciola gira troppo in fretta per il suo diametro: ${num(r.rpm, 0)} g/min, con un massimo di ${num(LIMITS.dn / s.d, 0)}`;
    case "life": return `la chiocciola dura circa ${num(r.life!, 0)} ore di lavoro, meno di ${num(LIMITS.life, 0)}`;
    case "press": return `la pressione sulla chiocciola arriva a ${num(r.press!)} N/mm², oltre i ${LIMITS.press} ammessi`;
    case "pv": return `la chiocciola si scalda troppo: pressione per velocità ${num(r.pv!, 0)}, con un massimo di ${LIMITS.pv}`;
    case "rpm": return `il motore deve girare a ${num(r.motor, 0)} g/min, oltre i suoi ${num(s.rpm!, 0)}`;
    case "tn": return `la coppia efficace è ${num(r.rms, 2)} N·m, oltre i ${num(s.tn!, 2)} nominali del motore`;
    case "tp": return `la coppia arriva a ${num(r.peak, 2)} N·m, oltre i ${num(s.tp!, 2)} di picco del motore`;
  }
}
/** avvisi degli attuatori a vite, a ciclo calcolato */
export function checkScrews(doc: MechDoc, c: Cycle, forces: Forces | null): { text: string; ids: string[] }[] {
  return [...doc.slides.map((x) => ({ id: x.id, axis: x.axis, at: x.point })), ...doc.cylinders.flatMap((x) => (x.axis ? [{ id: x.id, axis: x.axis, at: x.id }] : []))].flatMap(({ id, axis, at }) => {
    const s = axis.screw, run = s && screwRun(doc, c, forces, id);
    if (!s || !run) return [];
    const r = screwReport(s, run, axis.stroke);
    return r.faults.map((f) => ({ text: `${driverName(doc, id)}: ${faultText(f, r, s)}.`, ids: [at] }));
  });
}
