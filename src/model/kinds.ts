/**
 * Filtro per tipo di elemento: come i livelli cambia solo quello che si vede, mai il calcolo, e si somma a loro.
 * I punti seguono gli elementi che uniscono, le asole il loro corpo, i carichi il loro punto.
 */
import { type MechDoc, isCamBody, linkOf, targetId, usedPoints } from "./doc";
import { shaftInfos } from "./chain";

export const KINDS = [["link", "Aste e corpi"], ["shaft", "Alberi"], ["motor", "Motori"], ["cylinder", "Cilindri"], ["actuator", "Attuatori"], ["cam", "Camme"], ["belt", "Trasmissioni"], ["gear", "Ingranaggi"], ["guide", "Guide"], ["motion", "Movimenti voluti"]] as const;
export type Kind = (typeof KINDS)[number][0];
/** un elemento di un tipo e quello che si seleziona sul foglio per averlo nel pannello */
export interface KindItem { id: string; pick: string[] }

/** elementi del foglio divisi per tipo. Un albero ha l'id del suo primo elemento, e conta se porta qualcosa */
export function byKind(d: MechDoc): Record<Kind, KindItem[]> {
  const same = (l: { id: string }[]) => l.map((e) => ({ id: e.id, pick: [e.id] }));
  return {
    link: same(d.links.filter((l) => !isCamBody(d, l))),
    // il corpo nascosto di una camma si sceglie con la camma
    shaft: shaftInfos(d).filter((s) => s.links.length > 1 || s.motor || s.cams.length || s.belts.length).map((s) => ({ id: s.id, pick: [...s.links.filter((l) => !isCamBody(d, l)).map((l) => l.id), ...s.cams.map((c) => c.id)] })),
    motor: d.motors.filter((m) => !m.belt).map((m) => ({ id: m.id, pick: [m.pivot] })),
    cylinder: same(d.cylinders.filter((c) => !c.axis)),
    actuator: [...same(d.cylinders.filter((c) => c.axis)), ...d.slides.map((s) => ({ id: s.id, pick: [s.point] }))],
    cam: same(d.cams),
    belt: same(d.belts.filter((b) => !b.module)),
    gear: same(d.belts.filter((b) => b.module)),
    guide: d.guides.map((g) => ({ id: g.id, pick: [g.point] })),
    motion: d.motions.map((m) => ({ id: m.id, pick: [targetId(m.on)] })),
  };
}

/** quello che resta da vedere togliendo i tipi `off` da quello che mostrano i livelli (`base`, null se tutto) */
export function filterKinds(d: MechDoc, base: ReadonlySet<string> | null, off: ReadonlySet<Kind>): { ids: Set<string>; /** alberi, per primo elemento */ shafts: Set<string> } | null {
  if (!off.size) return null;
  const on = (id: string) => !base || base.has(id), all = byKind(d), gone = new Set([...off].filter((k) => k !== "shaft").flatMap((k) => all[k].map((e) => e.id)));
  const ids = new Set<string>(), pts = new Set<string>(), keep = (e: { id: string }, ...points: string[]) => { if (!on(e.id) || gone.has(e.id)) return false; ids.add(e.id); points.forEach((p) => pts.add(p)); return true; };
  // il corpo di una camma non ha un disegno suo: segue la camma
  for (const l of d.links) { if (isCamBody(d, l) ? !off.has("cam") : true) keep(l, ...l.points); }
  for (const s of d.slots) if (ids.has(s.link)) keep(s);
  for (const c of d.cylinders) keep(c, c.a, c.b);
  for (const c of d.cams) keep(c, c.pivot, c.point);
  for (const b of d.belts) keep(b, ...b.wheels.map((w) => w.point));
  for (const m of d.motors) if (!off.has("motor")) keep(m, m.pivot);
  // una guida su un corpo si disegna con lui
  for (const g of d.guides) if (g.on.type === "ground" || ids.has(g.on.type === "link" ? g.on.link : g.on.slot)) keep(g, g.point);
  for (const s of d.slides) keep(s, s.point);
  for (const m of d.motions) keep(m, ...(m.on.type === "turn" ? [m.on.pivot] : [m.on.point]));
  const shafts = new Set<string>();
  if (!off.has("shaft")) for (const s of shaftInfos(d)) if (s.links.some((l) => on(l.id)) && all.shaft.some((x) => x.id === s.id)) { shafts.add(s.id); pts.add(s.at); }
  const used = usedPoints(d);
  for (const p of d.points) if (on(p.id) && (pts.has(p.id) || (!used.has(p.id) && !d.belts.some((b) => b.wheels.some((w) => w.point === p.id))))) ids.add(p.id);
  return { ids, shafts };
}

/** tipi degli elementi che ci sono in `d` e non in `was`: un elemento appena disegnato deve vedersi */
export function newKinds(was: MechDoc, d: MechDoc): Kind[] {
  const a = byKind(was), b = byKind(d);
  return KINDS.map(([k]) => k).filter((k) => b[k].some((e) => !a[k].some((x) => x.id === e.id) && !(k === "shaft" && linkOf(was, e.id))));
}
