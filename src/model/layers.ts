/**
 * Livelli: gruppi di elementi da mostrare o nascondere. Cambiano solo quello che si vede, mai il calcolo.
 * Un'asta, un cilindro, una molla, una trasmissione o un punto isolato può stare in più livelli e si vede se almeno uno è visibile.
 * I punti seguono gli elementi che uniscono; asole, camme, guide, motori e carichi seguono l'asta o il punto che li porta.
 */
import { camOf, cylinderOf, guideLink, linkOf, linksAt, cylindersAt, type MechDoc, type MLayer, newId, pointOf, slotOf, springOf, springsAt, targetId, usedPoints } from "./doc";
import { torsionOf, torsionsAt } from "./torsion";
import { linksOn } from "./shafts";

type Tagged = { id: string; layers?: string[] };

/** colori proposti. Mancano il blu della selezione e il rosso degli errori, che sul foglio hanno già un significato */
export const LAYER_COLORS: [string, string][] = [["#0f9d8a", "Verde acqua"], ["#e07b00", "Arancio"], ["#8b5cf6", "Viola"], ["#6f9a12", "Verde oliva"], ["#d6489a", "Rosa"], ["#9a5b34", "Marrone"], ["#c29a00", "Ocra"], ["#7a8699", "Grigio"]];
/** il colore proposto meno usato, nell'ordine dell'elenco */
export function nextColor(layers: MLayer[]): string {
  const n = (c: string) => layers.filter((y) => y.color === c).length;
  return LAYER_COLORS.reduce((a, [c]) => (n(c) < n(a) ? c : a), LAYER_COLORS[0]![0]);
}
/**
 * Colori con cui si disegna ogni asta, cilindro, camma, trasmissione e punto isolato: uno per livello, nell'ordine dell'elenco.
 * Contano solo i livelli visibili; quello che sta solo in livelli nascosti tiene i loro, per la vista in trasparenza. Con un livello solo non ce ne sono.
 */
export function layerTints(d: MechDoc): Map<string, string[]> {
  const out = new Map<string, string[]>(), all = layersOf(d);
  if (all.length < 2) return out;
  for (const e of carriers(d)) {
    const mine = layerIds(d, e).map((id) => all.find((y) => y.id === id)!), on = mine.filter((y) => !y.hidden);
    out.set(e.id, [...new Set((on.length ? on : mine).map((y) => y.color ?? LAYER_COLORS[0]![0]))]);
  }
  for (const c of d.cams) out.set(c.id, out.get(c.link)!);
  return out;
}

/** livelli del foglio: ce n'è sempre almeno uno, anche se il file non ne ha */
export const layersOf = (d: MechDoc): MLayer[] => (d.layers?.length ? d.layers : [{ id: "y1", name: "Livello 1", color: LAYER_COLORS[0]![0] }]);
/** punti che seguono i livelli di altri elementi. Qui contano anche i centri delle trasmissioni e gli attacchi delle molle, che per il calcolo sono supporti a sé */
const led = (d: MechDoc) => new Set([...usedPoints(d), ...d.belts.flatMap((b) => b.wheels.map((w) => w.point)), ...d.springs.flatMap((r) => [r.a, r.b])]);
/** elementi che portano i loro livelli: aste, cilindri, molle, trasmissioni e punti che non appartengono a nessuno */
export function carriers(d: MechDoc): Tagged[] {
  const used = led(d);
  return [...d.links, ...d.cylinders, ...d.springs, ...d.torsions, ...d.belts, ...d.points.filter((p) => !used.has(p.id))];
}
/** quello che porta i livelli di un elemento: l'asta per un'asola o una camma, gli elementi collegati per un punto */
export function ownersOf(d: MechDoc, id: string): Tagged[] {
  const slot = slotOf(d, id), one = linkOf(d, slot?.link ?? camOf(d, id)?.link ?? id) ?? cylinderOf(d, id) ?? springOf(d, id) ?? torsionOf(d, id) ?? d.belts.find((b) => b.id === id);
  if (one) return [one];
  const p = pointOf(d, id), at = [...linksAt(d, id), ...cylindersAt(d, id), ...springsAt(d, id), ...torsionsAt(d, id), ...d.cams.filter((c) => c.point === id || c.pivot === id).map((c) => linkOf(d, c.link)!), ...d.belts.filter((b) => b.wheels.some((w) => w.point === id))];
  return at.length ? [...new Set(at)] : p ? [p] : [];
}
/** livelli di un elemento */
export function layerIds(d: MechDoc, e: Tagged): string[] {
  const all = layersOf(d), mine = all.filter((y) => e.layers?.includes(y.id)).map((y) => y.id);
  return mine.length ? mine : [all[0]!.id];
}

/** id di tutto quello che si vede; null se si vede tutto */
export function visibleIds(d: MechDoc): Set<string> | null {
  const off = new Set(layersOf(d).filter((y) => y.hidden).map((y) => y.id));
  if (!off.size) return null;
  const on = (e: Tagged) => layerIds(d, e).some((y) => !off.has(y)), out = new Set<string>();
  for (const e of carriers(d)) if (on(e)) out.add(e.id);
  for (const l of d.links) if (out.has(l.id)) for (const p of l.points) out.add(p);
  for (const c of [...d.cylinders, ...d.springs]) if (out.has(c.id)) { out.add(c.a); out.add(c.b); }
  for (const t of d.torsions) if (out.has(t.id)) out.add(t.at);
  for (const b of d.belts) if (out.has(b.id)) for (const w of b.wheels) out.add(w.point);
  for (const s of d.slots) if (out.has(s.link)) out.add(s.id);
  for (const c of d.cams) if (out.has(c.link)) { out.add(c.id); out.add(c.point); }
  for (const g of d.guides) if (out.has(g.point)) out.add(g.id);
  // un albero si vede con uno dei suoi elementi o delle sue ruote; se è vuoto, con il suo supporto
  for (const h of d.shafts) { const l = [...linksOn(d, h.id), ...d.belts.filter((b) => b.wheels.some((w) => w.shaft === h.id))]; if (l.length ? l.some((x) => out.has(x.id)) : out.has(h.at)) { out.add(h.id); out.add(h.at); } }
  for (const m of d.motors) if (out.has(m.shaft ?? m.link)) out.add(m.id);
  for (const s of d.slides) if (out.has(s.point)) out.add(s.id);
  for (const m of d.motions) if (out.has(targetId(m.on))) out.add(m.id);
  return out;
}

/** un foglio con un solo livello non ne tiene traccia: al secondo ogni elemento riceve il suo, anche nelle varianti */
export function addLayer(d: MechDoc, name?: string): MLayer {
  if (!d.layers?.length) d.layers = layersOf(d);
  const first = d.layers[0]!.id;
  for (const x of [d, ...d.variants.map((v) => v.doc)]) for (const e of carriers(x)) if (!e.layers?.length) e.layers = [first];
  let n = d.layers.length + 1;
  while (d.layers.some((y) => y.name === `Livello ${n}`)) n++;
  const y: MLayer = { id: newId(d, "y"), name: name ?? `Livello ${n}`, color: nextColor(d.layers) };
  d.layers.push(y);
  return y;
}
/** toglie un livello senza eliminare niente: gli elementi che stavano solo lì passano a `into`. Restituisce quanti sono */
export function removeLayer(d: MechDoc, id: string, into: string): number {
  if (!d.layers || d.layers.length < 2 || id === into) return 0;
  let moved = 0;
  for (const x of [d, ...d.variants.map((v) => v.doc)]) for (const e of carriers(x)) if (e.layers?.includes(id)) {
    const rest = e.layers.filter((y) => y !== id);
    if (!rest.length) { rest.push(into); if (x === d) moved++; }
    e.layers = rest;
  }
  d.layers = d.layers.filter((y) => y.id !== id);
  if (d.layers.every((y) => y.hidden)) delete d.layers[0]!.hidden;
  return moved;
}
/** mette gli elementi in un livello o li toglie; dall'ultimo che gli resta un elemento non si toglie. Restituisce quanti sono rimasti per questo */
export function putInLayer(d: MechDoc, ids: Iterable<string>, layer: string, on: boolean): number {
  let kept = 0;
  for (const e of new Set(taggedOf(d, ids))) {
    const now = layerIds(d, e), next = now.filter((y) => y !== layer);
    if (on) next.push(layer);
    if (next.length) e.layers = next; else kept++;
  }
  return kept;
}
/** elementi a cui si assegnano i livelli per una selezione: i punti uniti ad altro non contano, perché seguono i loro elementi */
export function taggedOf(d: MechDoc, ids: Iterable<string>): Tagged[] {
  const used = led(d);
  return [...new Set([...ids].filter((id) => !used.has(id)).flatMap((id) => ownersOf(d, id)))];
}

/**
 * Dopo una modifica: gli elementi nuovi vanno nel livello `active`; un punto rimasto senza aste tiene i livelli di quelle che aveva;
 * i punti uniti a un'asta, un cilindro o una trasmissione non hanno livelli propri.
 */
export function settleLayers(before: MechDoc, d: MechDoc, active: string): void {
  if (!d.layers?.length) return;
  const known = new Set(d.layers.map((y) => y.id)), used = led(d);
  for (const p of d.points) if (used.has(p.id)) delete p.layers;
  for (const e of carriers(d)) {
    const ok = e.layers?.filter((y) => known.has(y)) ?? [];
    if (ok.length) { if (ok.length !== e.layers!.length) e.layers = ok; continue; }
    const had = pointOf(d, e.id) && pointOf(before, e.id) ? [...new Set(ownersOf(before, e.id).flatMap((o) => o.layers ?? []))].filter((y) => known.has(y)) : [];
    e.layers = had.length ? had : [active];
  }
}

/** nei file di prima una trasmissione si vedeva con ognuno dei suoi centri: senza livelli suoi riceve quelli di tutto ciò che c'è lì */
export function seatBelts(d: MechDoc): void {
  for (const b of d.belts) if (!b.layers) {
    const at = [...new Set(b.wheels.flatMap((w) => [...ownersOf(d, w.point), pointOf(d, w.point)!]).filter((e) => e !== b).flatMap((e) => e.layers ?? []))];
    if (at.length) b.layers = at;
  }
}

/** gruppi di elementi che si muovono insieme. Una cerniera a telaio in comune non lega due meccanismi */
export function mechanisms(d: MechDoc, among: Tagged[] = carriers(d)): string[][] {
  const up = new Map<string, string>(), root = (x: string): string => { const p = up.get(x); if (p === undefined || p === x) return x; const r = root(p); up.set(x, r); return r; };
  const tie = (a: string, b: string) => up.set(root(a), root(b)), moving = (p: string) => pointOf(d, p)!.kind !== "ground";
  for (const l of d.links) for (const p of l.points) if (moving(p)) tie(l.id, p);
  for (const c of [...d.cylinders, ...d.springs]) for (const p of [c.a, c.b]) if (moving(p)) tie(c.id, p);
  for (const t of d.torsions) { tie(t.id, t.b); if (t.a) tie(t.id, t.a); }
  for (const g of d.guides) { const l = guideLink(d, g); if (l) tie(g.point, l); }
  for (const c of d.cams) tie(c.point, c.link);
  // due trasmissioni sullo stesso albero si legano anche se è vuoto
  for (const b of d.belts) for (const w of b.wheels) if (!w.idle) for (const x of [w.link, w.shaft]) if (x) tie(b.id, x);
  const groups = new Map<string, string[]>();
  for (const e of among) { const r = root(e.id); groups.set(r, [...(groups.get(r) ?? []), e.id]); }
  return [...groups.values()];
}
/** divide un livello: il primo meccanismo ci resta, ogni altro va in un livello nuovo. I punti isolati non si spostano */
export function splitLayer(d: MechDoc, layer: string): MLayer[] {
  const mine = [...d.links, ...d.cylinders, ...d.springs, ...d.torsions, ...d.belts].filter((e) => layerIds(d, e).includes(layer));
  return mechanisms(d, mine).slice(1).map((ids) => {
    const y = addLayer(d);
    putInLayer(d, ids, y.id, true);
    putInLayer(d, ids, layer, false);
    return y;
  });
}
