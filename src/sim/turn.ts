/** Cicli legati ai 360° della camma: durano un suo giro, e se il motore cambia velocità cambia solo il tempo. */
import type { MechDoc } from "../model/doc";
import { type Planned, relaw } from "../model/plan";
import { stretchRows } from "../model/table";
import { camPeriod } from "./lanes";

/** durata di un giro della prima camma che gira a velocità costante, s */
export function camTurn(doc: MechDoc): number | null {
  for (const c of doc.cams) { const T = camPeriod(doc, c); if (T) return T; }
  return null;
}
/** riporta al giro della camma le tabelle che lavorano a 360° */
export function syncTurns(doc: MechDoc): void {
  const T = camTurn(doc), list: Planned[] = [...doc.motions, ...doc.motors, ...doc.slides.map((s) => s.axis), ...doc.cylinders.flatMap((c) => (c.axis ? [c.axis] : []))];
  if (T) for (const x of list) if (x.plan?.type === "table" && x.plan.turn && Math.abs(x.plan.turn / T - 1) > 1e-9) { stretchRows(x.plan.rows, T / x.plan.turn); x.plan.turn = T; relaw(x); }
}
