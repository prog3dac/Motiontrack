/** Catena del moto: chi muove ogni albero, e da dove gli arriva. Serve a mostrare i collegamenti, non al calcolo. */
import { type MBelt, type MCam, type MechDoc, type MLink, type MMotor, linkOf, pointOf } from "./doc";
import { beltRatio, rootMotor, wheelShaft } from "./belts";
import { motorAt, pivotOf, shaftGroups, shaftLinks } from "./shafts";

export interface ShaftInfo {
  /** primo elemento dell'albero: è l'id con cui lo si indica */
  id: string;
  name: string;
  at: string;
  links: MLink[];
  motor?: MMotor;
  cams: MCam[];
  belts: MBelt[];
}
/** tutti gli alberi, con quello che portano */
export const shaftInfos = (d: MechDoc): ShaftInfo[] => shaftGroups(d).map((links) => {
  const id = links[0]!.id, ids = new Set(links.map((l) => l.id)), motor = motorAt(d, id);
  return { id, name: links[0]!.shaft ?? "", at: pivotOf(d, links[0]!)!, links, ...(motor ? { motor } : {}), cams: d.cams.filter((c) => !c.linear && ids.has(c.link)), belts: d.belts.filter((b) => b.wheels.some((w) => wheelShaft(d, w) === id)) };
});

/** passo della catena: un motore, un albero, o una trasmissione con i giri che dà per ogni giro ricevuto */
export type ChainStep = { type: "motor" | "shaft"; name: string } | { type: "belt"; name: string; ratio: number };
/** da dove arriva il moto dell'albero di `link`: motore, alberi e trasmissioni in ordine, fino a lui. Senza un motore c'è solo l'albero */
export function chainTo(d: MechDoc, link: string): ChainStep[] {
  const shaftStep = (id: string): ChainStep => ({ type: "shaft", name: linkOf(d, id)!.shaft ?? "" });
  const me = shaftLinks(d, link)[0]?.id, m = motorAt(d, link);
  if (!me) return [];
  if (!m) return [shaftStep(me)];
  const root = rootMotor(d, m), from = shaftLinks(d, root.link)[0]!.id, seen = new Set([from]);
  const queue: { shaft: string; steps: ChainStep[] }[] = [{ shaft: from, steps: [{ type: "motor", name: root.name ?? "" }, shaftStep(from)] }];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (at.shaft === me) return at.steps;
    for (const b of d.belts) {
      const a = b.wheels.find((w) => wheelShaft(d, w) === at!.shaft);
      if (a) for (const w of b.wheels) {
        const s = wheelShaft(d, w);
        if (!s || seen.has(s)) continue;
        seen.add(s);
        queue.push({ shaft: s, steps: [...at.steps, { type: "belt", name: b.name, ratio: beltRatio(a, w) }, shaftStep(s)] });
      }
    }
  }
  return [shaftStep(me)];
}

/** l'albero di `link` è già mosso dal resto del meccanismo, cioè da un azionamento collegato attraverso aste, cilindri, guide o camme e non da una trasmissione */
export function isMoved(d: MechDoc, link: string): boolean {
  const up = new Map<string, string>(), root = (x: string): string => { const p = up.get(x); return p === undefined ? x : root(p); };
  const tie = (ids: string[]) => { for (const x of ids.slice(1)) { const a = root(ids[0]!), b = root(x); if (a !== b) up.set(b, a); } };
  // una cerniera a telaio non trasmette niente: due aste folli sullo stesso centro restano separate
  const free = (ids: string[]) => ids.filter((p) => pointOf(d, p)?.kind !== "ground");
  for (const l of d.links) tie([l.id, ...free(l.points)]);
  for (const g of shaftGroups(d)) tie(g.map((l) => l.id));
  for (const c of d.cylinders) tie([c.id, ...free([c.a, c.b])]);
  for (const g of d.guides) if (g.on.type === "link") tie([g.point, g.on.link]); else if (g.on.type === "slot") { const s = d.slots.find((x) => g.on.type === "slot" && x.id === g.on.slot); if (s) tie([g.point, s.link]); }
  for (const c of d.cams) tie([c.link, c.point]);
  const me = root(link), driven = [...d.motors.filter((m) => !m.belt).map((m) => m.link), ...d.cylinders.map((c) => c.id), ...d.slides.map((s) => s.point)];
  return driven.some((x) => root(x) === me);
}
