/** Catena del moto: chi muove ogni albero, e da dove gli arriva. Serve a mostrare i collegamenti, non al calcolo. */
import { linkOf, type MBelt, type MBeltWheel, type MCam, type MechDoc, type MLink, type MMotor, pointOf, targetId } from "./doc";
import { beltNet, beltRatio, wheelShaft } from "./belts";
import { linksOn, motorOn, shaftGroups, shaftOf } from "./shafts";

export interface ShaftInfo {
  id: string;
  name: string;
  at: string;
  links: MLink[];
  motor?: MMotor;
  cams: MCam[];
  /** trasmissioni che lo fanno girare o che muove */
  belts: MBelt[];
  /** trasmissioni di cui porta un rullo folle */
  rollers: MBelt[];
}
/** tutti gli alberi, con quello che portano */
export const shaftInfos = (d: MechDoc): ShaftInfo[] => d.shafts.map(({ id, name, at }) => {
  const links = linksOn(d, id), ids = new Set(links.map((l) => l.id)), motor = motorOn(d, id);
  return { id, name, at, links, ...(motor ? { motor } : {}), cams: d.cams.filter((c) => !c.linear && ids.has(c.link)), belts: d.belts.filter((b) => b.wheels.some((w) => wheelShaft(d, w) === id)), rollers: d.belts.filter((b) => b.wheels.some((w) => w.idle && w.shaft === id)) };
});

/** passo della catena: un motore o il meccanismo, un albero, o una trasmissione con i giri che dà per ogni giro ricevuto */
export type ChainStep = { type: "motor" | "mech" | "shaft"; name: string } | { type: "belt"; name: string; ratio: number };
/** albero da cui arriva il moto di quelli collegati a `shaft` da trasmissioni: quello con il motore, altrimenti uno mosso dal meccanismo */
export function netSource(d: MechDoc, shaft: string): { shaft: string; motor?: MMotor } | null {
  const net = beltNet(d, shaft), motor = d.motors.find((m) => !m.belt && net.has(m.shaft!));
  if (motor) return { shaft: motor.shaft!, motor };
  const s = [...net].find((x) => isMoved(d, x));
  return s === undefined ? null : { shaft: s };
}
/** da dove arriva il moto dell'albero `me`: motore o meccanismo, alberi e trasmissioni in ordine, fino a lui. Se non lo muove niente c'è solo l'albero */
export function chainTo(d: MechDoc, me: string): ChainStep[] {
  const shaftStep = (id: string): ChainStep => ({ type: "shaft", name: shaftOf(d, id)?.name ?? "" });
  const source = netSource(d, me);
  if (!source) return [shaftStep(me)];
  const from = source.shaft, seen = new Set([from]);
  const queue: { shaft: string; steps: ChainStep[] }[] = [{ shaft: from, steps: [source.motor ? { type: "motor", name: source.motor.name ?? "" } : { type: "mech", name: "Meccanismo" }, shaftStep(from)] }];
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

/** folle: non lo muovono né un motore, né una trasmissione. Può muoverlo il resto del meccanismo */
export const isLoose = (d: MechDoc, shaft: string): boolean => !d.motors.some((m) => !m.belt && m.shaft === shaft) && !d.belts.some((b) => b.wheels.some((w) => wheelShaft(d, w) === shaft));

/** ruota da cui il moto entra in una trasmissione: la più vicina a chi lo dà. Senza niente che la muova non c'è */
export function leadWheel(d: MechDoc, b: MBelt): MBeltWheel | undefined {
  const far = b.wheels.flatMap((w) => { const s = wheelShaft(d, w), steps = s ? chainTo(d, s).length : 0; return steps > 1 ? [{ w, steps }] : []; });
  return far.length ? far.reduce((a, x) => (x.steps < a.steps ? x : a)).w : undefined;
}
/** motore che muove l'albero attraverso le trasmissioni, con i giri che l'albero fa per ognuno dei suoi */
export function drivenBy(d: MechDoc, shaft: string): { motor: MMotor; ratio: number } | null {
  const motor = netSource(d, shaft)?.motor;
  return motor ? { motor, ratio: chainTo(d, shaft).reduce((k, s) => (s.type === "belt" ? k * s.ratio : k), 1) } : null;
}

/** parti collegate tra loro attraverso aste, cilindri, guide, camme e trasmissioni: due id dello stesso gruppo hanno la stessa radice. Le trasmissioni su un albero di `without` non contano */
export function connected(d: MechDoc, without: ReadonlySet<string> = new Set()): (id: string) => string {
  const up = new Map<string, string>(), root = (x: string): string => { const p = up.get(x); return p === undefined ? x : root(p); };
  const tie = (ids: string[]) => { for (const x of ids.slice(1)) { const a = root(ids[0]!), b = root(x); if (a !== b) up.set(b, a); } };
  // una cerniera a telaio non trasmette niente: due aste folli sullo stesso centro restano separate
  const free = (ids: string[]) => ids.filter((p) => pointOf(d, p)?.kind !== "ground");
  for (const l of d.links) tie([l.id, ...free(l.points)]);
  for (const g of shaftGroups(d)) tie([...(g[0]!.shaft ? [g[0]!.shaft] : []), ...g.map((l) => l.id)]);
  for (const c of d.cylinders) tie([c.id, ...free([c.a, c.b])]);
  for (const g of d.guides) if (g.on.type === "link") tie([g.point, g.on.link]); else if (g.on.type === "slot") { const s = d.slots.find((x) => g.on.type === "slot" && x.id === g.on.slot); if (s) tie([g.point, s.link]); }
  for (const c of d.cams) tie([c.link, c.point]);
  for (const b of d.belts) { const on = b.wheels.flatMap((w) => wheelShaft(d, w) ?? []); if (on.length && !on.some((s) => without.has(s))) tie(on); }
  return root;
}
/** l'elemento o l'albero `id` è già mosso dal resto del meccanismo, cioè da un azionamento collegato attraverso aste, cilindri, guide o camme e non dalle sue trasmissioni. Quelle di altri alberi contano */
export function isMoved(d: MechDoc, id: string): boolean {
  const root = connected(d, beltNet(d, linkOf(d, id)?.shaft ?? id));
  const me = root(id), driven = [...d.motors.filter((m) => !m.belt).flatMap((m) => [m.link, m.shaft ?? ""]).filter(Boolean), ...d.cylinders.map((c) => c.id), ...d.slides.map((s) => s.point)];
  return driven.some((x) => root(x) === me);
}
/** il meccanismo con le sole parti collegate a `ids`: il resto sparisce e i suoi punti restano fermi dove sono, così l'elenco dei punti non cambia */
export function onlyConnected(d: MechDoc, ids: string[]): MechDoc {
  const root = connected(d), roots = new Set(ids.map(root)), keep = (id: string | null | undefined) => !!id && roots.has(root(id));
  return {
    ...d, links: d.links.filter((l) => keep(l.id)), cylinders: d.cylinders.filter((c) => keep(c.id)), slides: d.slides.filter((s) => keep(s.point)), cams: d.cams.filter((c) => keep(c.link)),
    motors: d.motors.filter((m) => keep(m.link) || keep(m.shaft)), belts: d.belts.filter((b) => b.wheels.some((w) => keep(wheelShaft(d, w)))), motions: d.motions.filter((w) => keep(targetId(w.on))),
    slots: d.slots.filter((s) => keep(s.link)), guides: d.guides.filter((g) => keep(g.point)),
    points: d.points.map((p) => (p.kind === "ground" || keep(p.id) ? p : { ...p, kind: "ground" as const })),
  };
}
