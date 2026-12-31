/**
 * Gerarchia: chi porta chi, partendo dal telaio. Supporto, albero, elementi calettati, poi quello che è incernierato a loro.
 * Un meccanismo è un anello: ogni elemento sta in un posto solo, il più vicino al telaio, e dove il giro si chiude c'è un richiamo (`ref`).
 * Serve a mostrare i collegamenti e a scegliere che cosa si vede, non al calcolo.
 */
import { cylindersAt, guideOf, isCamBody, linkOf, linksAt, type MechDoc, pointOf, slotOf, usedPoints } from "./doc";
import { motorOn, pivotOf, shaftsAt } from "./shafts";

export type TreeKind = "support" | "slider" | "shaft" | "motor" | "wheel" | "link" | "cam" | "cylinder" | "spring" | "slide" | "point";
export interface TreeNode {
  /** unica tra le righe: per una ruota comprende il centro, per un richiamo da dove si vede */
  key: string;
  kind: TreeKind;
  /** elemento della riga: per una ruota è la trasmissione */
  id: string;
  /** punto in cui è collegato a chi lo porta; per una ruota il suo centro */
  at?: string;
  /** il collegamento non è una cerniera: rullo di una camma, o punto che scorre su un corpo */
  how?: "roller" | "slides";
  /** l'elemento ha già la sua riga altrove */
  ref?: true;
  kids: TreeNode[];
}

export const wheelKey = (belt: string, point: string) => `${belt}@${point}`;
/** righe della gerarchia, dalle radici: supporti, corsoi su guida fissa, poi quello che non poggia su niente */
export function buildTree(d: MechDoc): TreeNode[] {
  const placed = new Map<string, TreeNode>(), roots: TreeNode[] = [], queue: { node: TreeNode; from: string }[] = [];
  const put = (into: TreeNode[], kind: TreeKind, id: string, more: Partial<TreeNode> = {}): TreeNode => {
    const n: TreeNode = { key: id, kind, id, kids: [], ...more };
    into.push(n);
    if (!n.ref) placed.set(n.key, n);
    return n;
  };
  const real = (id: string) => { const l = linkOf(d, id); return !l || !isCamBody(d, l); };
  /** un corpo, o le camme al posto di quello che serve solo a loro */
  const bodies = (link: string): { id: string; kind: TreeKind }[] => (real(link) ? [{ id: link, kind: "link" }] : d.cams.filter((c) => c.link === link).map((c) => ({ id: c.id, kind: "cam" })));
  const bodiesAt = (p: string): { id: string; kind: TreeKind }[] => [...linksAt(d, p).flatMap((l) => bodies(l.id)),
    ...cylindersAt(d, p).map((c) => ({ id: c.id, kind: "cylinder" as const }))];
  const pointsOf = (n: TreeNode): string[] => {
    if (n.kind === "cylinder") { const c = d.cylinders.find((x) => x.id === n.id)!; return [c.a, c.b]; }
    return linkOf(d, n.kind === "cam" ? d.cams.find((c) => c.id === n.id)!.link : n.id)?.points ?? [];
  };
  const add = (into: TreeNode[], kind: TreeKind, id: string, more: Partial<TreeNode>, from: string) => { const n = put(into, kind, id, more); queue.push({ node: n, from }); return n; };

  // prima gli alberi con i loro elementi: quelli mossi da un motore danno le righe più vicine a chi muove
  const grounds = d.points.filter((p) => p.kind === "ground"), supports = new Map(grounds.map((p) => [p.id, put(roots, "support", p.id)]));
  const first: { node: TreeNode; from: string }[] = [], rest: typeof first = [];
  for (const p of grounds) for (const s of shaftsAt(d, p.id)) {
    const row = put(supports.get(p.id)!.kids, "shaft", s.id), m = motorOn(d, s.id), start = queue.length;
    if (m && !m.belt) put(row.kids, "motor", m.id);
    for (const b of d.belts) for (const w of b.wheels) if (w.shaft === s.id) put(row.kids, "wheel", b.id, { key: wheelKey(b.id, w.point), at: w.point });
    for (const l of d.links) if (l.shaft === s.id) for (const c of bodies(l.id)) add(row.kids, c.kind, c.id, {}, p.id);
    (m ? first : rest).push(...queue.splice(start));
  }
  queue.push(...first, ...rest);
  const guides = d.guides.filter((g) => g.on.type === "ground").map((g) => { const n = put([], "slider", g.point); for (const s of d.slides) if (s.point === g.point) put(n.kids, "slide", s.id); return n; });

  const refs = new Set<string>();
  /** riga di un elemento sotto `node`: vera la prima volta, poi un richiamo */
  const hang = (node: TreeNode, kind: TreeKind, id: string, at: string, how?: TreeNode["how"]) => {
    const more = { at, ...(how ? { how } : {}) }, key = `${node.key}>${id}@${at}`;
    if (!placed.has(id)) add(node.kids, kind, id, more, at);
    else if (!refs.has(key)) { refs.add(key); put(node.kids, kind, id, { ...more, key, ref: true }); }
  };
  const spread = () => {
    for (let x = queue.shift(); x; x = queue.shift()) {
      const { node, from } = x, points = pointsOf(node), link = node.kind === "link" ? node.id : undefined;
      for (const p of points) {
        if (p === from && node.how !== "roller") continue;
        if (pointOf(d, p)!.kind === "ground") { if (p !== from) hang(node, "support", p, p); continue; }
        if (guideOf(d, p)?.on.type === "ground") hang(node, "slider", p, p);
        for (const b of bodiesAt(p)) if (b.id !== node.id) hang(node, b.kind, b.id, p);
        const on = guideOf(d, p)?.on;
        // il punto scorre su un altro corpo
        if (on && on.type !== "ground") { const l = on.type === "link" ? on.link : slotOf(d, on.slot)!.link; if (l !== node.id) hang(node, "link", l, p, "slides"); }
      }
      if (link) {
        for (const g of d.guides) if ((g.on.type === "link" && g.on.link === link) || (g.on.type === "slot" && slotOf(d, g.on.slot)!.link === link)) for (const b of bodiesAt(g.point)) if (b.id !== link && g.point !== from) hang(node, b.kind, b.id, g.point, "slides");
        // una camma che fa corpo con l'asta
        for (const c of d.cams) if (c.link === link) hang(node, "cam", c.id, c.pivot);
      }
      if (node.kind === "cam") { const c = d.cams.find((y) => y.id === node.id)!; for (const b of bodiesAt(c.point)) hang(node, b.kind, b.id, c.point, "roller"); }
    }
  };
  // cilindri fissati al telaio e aste con due supporti: non hanno un albero, stanno sotto il primo supporto
  for (const p of grounds) for (const b of bodiesAt(p.id)) if (!placed.has(b.id) && (b.kind === "cylinder" || !pivotOf(d, linkOf(d, b.id) ?? linkOf(d, d.cams.find((c) => c.id === b.id)!.link)!))) add(supports.get(p.id)!.kids, b.kind, b.id, {}, p.id);
  spread();
  // quello che poggia solo su una guida
  for (const g of guides) {
    roots.push(g);
    for (const b of bodiesAt(g.id)) if (!placed.has(b.id)) { add(g.kids, b.kind, b.id, {}, g.id); spread(); }
  }
  // pezzi non ancora collegati al telaio
  for (const l of d.links) if (real(l.id) && !placed.has(l.id)) { add(roots, "link", l.id, {}, ""); spread(); }
  for (const c of d.cylinders) if (!placed.has(c.id)) { add(roots, "cylinder", c.id, {}, ""); spread(); }
  for (const c of d.cams) if (!placed.has(c.id)) { add(roots, "cam", c.id, {}, ""); spread(); }
  // una molla non porta niente: sta sotto il suo supporto, o sotto l'elemento a cui è attaccata
  for (const r of d.springs) {
    const foot = [r.a, r.b].find((p) => supports.has(p)), at = foot ?? [r.a, r.b].find((p) => bodiesAt(p).some((b) => placed.has(b.id))), on = foot ? supports.get(foot)! : at && placed.get(bodiesAt(at).find((b) => placed.has(b.id))!.id);
    put(on ? on.kids : roots, "spring", r.id, at ? { at } : {});
  }
  // quella di torsione sta sotto il supporto della sua cerniera, o sotto l'elemento che spinge
  for (const t of d.torsions) { const on = t.a === null ? supports.get(t.at) : placed.get(bodies(t.b)[0]?.id ?? ""); put(on ? on.kids : roots, "spring", t.id, { at: t.at }); }
  const used = usedPoints(d);
  for (const p of d.points) if (!placed.has(p.id) && !used.has(p.id)) put(roots, "point", p.id);
  return roots;
}

/** righe vere di un ramo, compresa la prima */
export const branch = (n: TreeNode): TreeNode[] => (n.ref ? [] : [n, ...n.kids.flatMap(branch)]);
/**
 * Elementi del ramo che portano un livello; per un motore sono quelli del suo albero, indicato da `parent`. Una trasmissione unisce più rami:
 * non segue nessuno di loro, il suo livello si cambia dalla riga di una ruota.
 */
export function carried(n: TreeNode, parent?: TreeNode): string[] {
  const of = (x: TreeNode) => branch(x).filter((y) => y.kind === "link" || y.kind === "cam" || y.kind === "cylinder" || y.kind === "spring" || y.kind === "point").map((y) => y.id);
  if (n.kind === "wheel") return [n.id];
  return n.kind === "motor" && parent ? of(parent) : of(n);
}
/** elementi da non disegnare quando sono spente le righe `off`. Una trasmissione sparisce solo con tutte le sue ruote; con la camma il corpo che serve solo a lei */
export function hiddenBy(d: MechDoc, off: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  if (!off.size) return out;
  for (const id of off) if (!id.includes("@")) out.add(id);
  for (const b of d.belts) if (b.wheels.every((w) => off.has(wheelKey(b.id, w.point)))) out.add(b.id);
  for (const l of d.links) if (isCamBody(d, l) && d.cams.every((c) => c.link !== l.id || out.has(c.id))) out.add(l.id);
  for (const g of d.guides) if (g.on.type === "ground" && out.has(g.point)) out.add(g.id);
  return out;
}
