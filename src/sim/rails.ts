/**
 * Tratto di guida da disegnare per ogni corsoio. Con il ciclo copre la corsa; quando il meccanismo non è calcolabile,
 * per esempio mentre se ne spostano gli elementi, resta quello dell'ultimo ciclo riuscito invece di sparire.
 */
import { guideOf, type MechDoc, pointOf } from "../model/doc";
import type { Cycle } from "./cycle";
import { travelOf } from "./results";

/** guida a telaio: da `lo` a `hi` lungo la guida, dalla posizione disegnata (x, y). Guida di un corpo: da `lo` a `hi` lungo a → b, da a */
export interface GuideRail { lo: number; hi: number; x: number; y: number; on: string }
export type Ranges = ReadonlyMap<string, readonly [number, number]>;

const key = (doc: MechDoc, point: string) => JSON.stringify(guideOf(doc, point)?.on);

export function rails(doc: MechDoc, cycle: Cycle | null, last: ReadonlyMap<string, GuideRail>): Map<string, GuideRail> {
  const out = new Map<string, GuideRail>();
  for (const g of doc.guides) {
    const p = pointOf(doc, g.point)!, on = key(doc, g.point), at = { x: p.x, y: p.y, on };
    if (g.on.type === "slot") continue;
    if (!cycle) {
      const was = last.get(g.point);
      if (was?.on !== on) continue;
      // la guida a telaio resta ferma sul foglio mentre il corsoio vi scorre; di lato segue il corsoio
      const th = g.on.type === "ground" ? (g.on.angle * Math.PI) / 180 : null;
      const d = th === null ? 0 : (p.x - was.x) * Math.cos(th) + (p.y - was.y) * Math.sin(th);
      out.set(g.point, { ...at, lo: was.lo - d, hi: was.hi - d });
    } else if (g.on.type === "ground") {
      const t = travelOf(doc, cycle, g.point);
      if (t) out.set(g.point, { ...at, lo: t.min, hi: t.max });
    } else {
      const [a, b, i] = [g.on.a, g.on.b, g.point].map((id) => cycle.index.get(id)! * 2) as [number, number, number];
      let lo = Infinity, hi = -Infinity;
      for (const { q } of cycle.samples) {
        const dx = q[b]! - q[a]!, dy = q[b + 1]! - q[a + 1]!, u = ((q[i]! - q[a]!) * dx + (q[i + 1]! - q[a + 1]!) * dy) / (Math.hypot(dx, dy) || 1);
        lo = Math.min(lo, u); hi = Math.max(hi, u);
      }
      out.set(g.point, { ...at, lo, hi });
    }
  }
  return out;
}
export const ranges = (r: ReadonlyMap<string, GuideRail>): Ranges => new Map([...r].map(([id, x]) => [id, [x.lo, x.hi]]));
