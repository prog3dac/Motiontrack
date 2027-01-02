/** Vite di un attuatore: i dati che si scrivono, le taglie di catalogo e i valori tipici di quelli lasciati vuoti. */

export type ScrewEnds = "free" | "plain" | "one" | "both";
export interface MScrew {
  /** a ricircolo di sfere o trapezia */
  kind: "ball" | "trap";
  /** diametro nominale, mm */
  d: number;
  /** passo, mm. Con più principi a ogni giro si avanza di passo × principi */
  p: number;
  starts?: number;
  /** elica sinistra */
  left?: true;
  /** diametro di nocciolo, mm */
  root?: number;
  ends?: ScrewEnds;
  /** distanza tra i supporti, mm */
  span?: number;
  /** rendimento della vite a sfere, da 0 a 1 */
  eff?: number;
  /** attrito tra vite trapezia e chiocciola */
  mu?: number;
  /** coppia a vuoto sulla vite, N·m: precarico, tenute, cuscinetti */
  drag?: number;
  /** carico dinamico della chiocciola a sfere, kN */
  load?: number;
  /** lunghezza filettata della chiocciola trapezia, mm */
  nut?: number;
  /** riduttore tra motore e vite: senza, l'attacco è diretto */
  gear?: "worm" | "belt";
  ratio?: number;
  /** rendimento del riduttore, da 0 a 1 */
  geff?: number;
  /** inerzia del motore, kg·cm² */
  jm?: number;
  /** giri massimi del motore, al minuto */
  rpm?: number;
  /** coppia nominale e di picco del motore, N·m */
  tn?: number;
  tp?: number;
}
/** numeri facoltativi: vuoti valgono il valore tipico, o non si controllano */
export const SCREW_KEYS = ["root", "span", "eff", "mu", "drag", "load", "nut", "ratio", "geff", "jm", "rpm", "tn", "tp"] as const;
export type ScrewKey = (typeof SCREW_KEYS)[number];
/** rendimenti e attrito stanno tra 0 e 1 */
export const screwFits = (k: ScrewKey, x: number) => Number.isFinite(x) && x > 0 && (k === "eff" || k === "geff" ? x <= 1 : k === "mu" ? x < 1 : true);

/** taglie a sfere: diametro, passo, nocciolo in mm e carico dinamico in kN. Viti rullate e chiocciole SC del catalogo NTN-SNR */
export const BALL_SIZES: [d: number, p: number, root: number, load: number][] = [[12, 5, 9.8, 6.49], [16, 5, 12.89, 10.9], [16, 10, 12.89, 8.23], [20, 5, 17.9, 15.55], [20, 10, 17.9, 14.87], [20, 20, 17.6, 10.96], [25, 5, 22.9, 16.18], [25, 10, 22.9, 16.06], [32, 5, 29.9, 18.03], [32, 10, 28.38, 24.13], [40, 5, 37.9, 19.8], [40, 10, 33.17, 49.37], [50, 10, 43.81, 55.29]];
/** taglie trapezie ISO a un principio: diametro e passo in mm */
export const TRAP_SIZES: [d: number, p: number][] = [[10, 2], [12, 3], [14, 3], [16, 4], [20, 4], [24, 5], [30, 6], [36, 6], [40, 7], [50, 8]];
export const screwSizes = (kind: MScrew["kind"]): (readonly number[])[] => (kind === "ball" ? BALL_SIZES : TRAP_SIZES);
/** taglia di catalogo di una vite, −1 se le misure sono altre */
export const sizeOf = (s: MScrew) => ((s.starts ?? 1) > 1 ? -1 : screwSizes(s.kind).findIndex(([d, p]) => d === s.d && p === s.p));
/** cambia taglia: le misure che dipendono dalla vite di prima tornano a quelle tipiche */
export function setSize(s: MScrew, i: number): void {
  const [d, p] = screwSizes(s.kind)[i]!;
  s.d = d!; s.p = p!;
  for (const k of ["starts", "root", "load", "nut"] as const) delete s[k];
}
/** vite di un altro tipo con il diametro più vicino; supporti, riduttore e motore restano */
export function setKind(s: MScrew | undefined, kind: MScrew["kind"]): MScrew {
  const d = s?.d ?? 16, out: MScrew = { ...(s ?? {}), kind, d, p: 5 }, list = screwSizes(kind);
  for (const k of ["eff", "mu", "drag"] as const) delete out[k];
  setSize(out, list.reduce((b, x, i) => (Math.abs(x[0]! - d) < Math.abs(list[b]![0]! - d) ? i : b), 0));
  return out;
}

export function readScrew(v: unknown): MScrew | undefined {
  const r = (v ?? {}) as Record<string, unknown>, ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;
  if ((r.kind !== "ball" && r.kind !== "trap") || !ok(r.d) || !ok(r.p) || r.p * 1.2 >= r.d * (r.kind === "ball" ? 4 : 1)) return undefined;
  const out: MScrew = { kind: r.kind, d: r.d, p: r.p };
  if (r.kind === "trap" && Number.isInteger(r.starts) && (r.starts as number) > 1 && (r.starts as number) <= 12) out.starts = r.starts as number;
  if (r.left === true) out.left = true;
  if (r.ends === "free" || r.ends === "plain" || r.ends === "both") out.ends = r.ends;
  if (r.gear === "worm" || r.gear === "belt") out.gear = r.gear;
  for (const k of SCREW_KEYS) { const x = r[k]; if (ok(x) && screwFits(k, x)) out[k] = x; }
  if (out.root !== undefined && out.root >= out.d) delete out.root;
  return out;
}

/** nocciolo della vite trapezia: passo più il gioco in cresta, ISO 2904 */
const trapRoot = (d: number, p: number) => d - p - (p < 2 ? 0.3 : p <= 5 ? 0.5 : p <= 12 ? 1 : 2);
/** la vite con tutti i suoi valori: quelli scritti, e quelli tipici per gli altri. `stroke` è la corsa da coprire, mm */
export function fullScrew(s: MScrew, stroke: number) {
  const ball = s.kind === "ball", size = ball ? BALL_SIZES[sizeOf(s)] : undefined, ends = s.ends ?? "one";
  return {
    ball, ends, d: s.d, p: s.p,
    /** avanzamento a ogni giro della vite, mm */
    lead: s.p * (ball ? 1 : s.starts ?? 1),
    /** diametro medio, dove lavorano i fianchi */
    mid: ball ? s.d : s.d - s.p / 2,
    root: s.root ?? size?.[2] ?? (ball ? Math.round(s.d * 8.5) / 10 : trapRoot(s.d, s.p)),
    // la corsa, la chiocciola e un margine ai due capi
    span: s.span ?? Math.ceil((stroke + 4 * s.d) / 10) * 10,
    eff: s.eff ?? 0.9, mu: s.mu ?? 0.11, drag: s.drag ?? 0,
    load: s.load ?? size?.[3],
    nut: s.nut ?? Math.round(s.d * 1.5),
    gear: s.gear, ratio: s.gear ? s.ratio ?? (s.gear === "worm" ? 10 : 2) : 1, geff: s.gear ? s.geff ?? (s.gear === "worm" ? 0.7 : 0.95) : 1,
    jm: s.jm ?? 0,
  };
}
export type FullScrew = ReturnType<typeof fullScrew>;
