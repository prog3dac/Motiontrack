/** Collegamenti tra gli elementi: quali sono e come si tolgono senza eliminare niente e senza cambiare misure. */
import { addPoint, corePoints, cylinderOf, freePoints, guideOf, isCamBody, linkOf, mapSketch, type MechDoc, pointOf, prune, slotEnds, slotOf, usedPoints } from "./doc";

export type Joint =
  /** l'elemento è legato nel punto `at` agli altri elementi `others`, oppure al telaio o a una guida */
  | { type: "hinge"; element: string; at: string; others: string[] }
  /** il punto stesso è a telaio o su una guida, per tutti gli elementi che contiene */
  | { type: "hold"; at: string }
  /** motore sulla cerniera `at` che muove l'asta `link` */
  | { type: "motor"; motor: string; link: string; at: string };

/** aste e cilindri che hanno quel punto. Il corpo che serve solo a una camma non conta: senza il suo centro non esiste */
export const elementsAt = (d: MechDoc, point: string): string[] =>
  [...d.links.filter((l) => l.points.includes(point) && !isCamBody(d, l)), ...d.cylinders.filter((c) => c.a === point || c.b === point)].map((e) => e.id);
const held = (d: MechDoc, point: string) => pointOf(d, point)?.kind === "ground" || !!guideOf(d, point);

/** collegamenti di un'asta, di un cilindro, di un'asola o di un punto */
export function jointsOf(d: MechDoc, id: string): Joint[] {
  const link = linkOf(d, id), cyl = cylinderOf(d, id), slot = slotOf(d, id);
  /** punti che scorrono sull'asta o nell'asola */
  const riders = d.guides.filter((g) => (g.on.type === "slot" ? g.on.slot === id || (link && slotOf(d, g.on.slot)?.link === id) : g.on.type === "link" && g.on.link === id)).map((g): Joint => ({ type: "hold", at: g.point }));
  if (slot) return riders;
  if (link || cyl) {
    const ends = slotEnds(d);
    return [...(link ? link.points.filter((p) => !ends.has(p)) : [cyl!.a, cyl!.b]).flatMap((at): Joint[] => {
      const others = elementsAt(d, at).filter((e) => e !== id);
      return others.length || held(d, at) ? [{ type: "hinge", element: id, at, others }] : [];
    }), ...riders];
  }
  if (!pointOf(d, id)) return [];
  const all = elementsAt(d, id);
  return [...(held(d, id) ? [{ type: "hold", at: id } as const] : []), ...d.motors.filter((m) => m.pivot === id && !m.belt).map((m) => ({ type: "motor", motor: m.id, link: m.link, at: id }) as const),
    ...(all.length > 1 ? all.map((element) => ({ type: "hinge", element, at: id, others: all.filter((e) => e !== element) }) as const) : [])];
}

/**
 * Dà all'elemento un punto suo, nella stessa posizione. Telaio, guida, carichi e traiettoria restano al punto di prima,
 * con gli altri elementi. Restituisce il punto nuovo.
 */
export function splitPoint(d: MechDoc, at: string, element: string): string {
  const p = pointOf(d, at)!, q = addPoint(d, p.x, p.y).id, r = (id: string) => (id === at ? q : id);
  const l = linkOf(d, element), c = cylinderOf(d, element);
  if (l) {
    // la camma continua a muovere la sua leva
    const arm = (x: typeof l) => corePoints(d, x).some((k) => k !== at && pointOf(d, k)!.kind === "ground");
    for (const k of d.cams) if (k.point === at && !guideOf(d, at) && d.links.find((x) => x.id !== k.link && x.points.includes(at) && arm(x)) === l) k.point = q;
    l.points = l.points.map(r);
    if (l.sketch) l.sketch = mapSketch(l.sketch, r);
    for (const s of d.slots) if (s.link === element && s.c) s.c = r(s.c);
    for (const g of d.guides) if (g.on.type === "link" && g.on.link === element) { g.on.a = r(g.on.a); g.on.b = r(g.on.b); }
  }
  if (c) { c.a = r(c.a); c.b = r(c.b); }
  prune(d);
  return q;
}

/** toglie un collegamento. Restituisce il punto rimasto libero, o null se era un motore */
export function disconnect(d: MechDoc, j: Joint): string | null {
  if (j.type === "motor") { d.motors = d.motors.filter((m) => m.id !== j.motor); return null; }
  if (j.type === "hinge" && j.others.length) return splitPoint(d, j.at, j.element);
  freePoints(d, new Set([j.at]));
  return j.at;
}

/** punti da scollegare prima di eliminarli: se si scelgono solo punti di aste o cilindri, quelli che uniscono più elementi */
export function sharedPoints(d: MechDoc, ids: ReadonlySet<string>): string[] {
  const used = usedPoints(d);
  return [...ids].every((id) => used.has(id)) ? [...ids].filter((id) => elementsAt(d, id).length > 1) : [];
}
/** separa tutti gli elementi uniti in un punto; il primo tiene il punto */
export function splitAll(d: MechDoc, at: string): void {
  for (const e of elementsAt(d, at).slice(1)) splitPoint(d, at, e);
}
