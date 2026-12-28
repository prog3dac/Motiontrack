/**
 * Alberi: ogni albero ha un nome e gira su un supporto, cioè una cerniera a telaio. Gli elementi con lo stesso `shaft` sono calettati:
 * girano insieme con l'angolo disegnato. Un albero esiste anche senza elementi, e porta al massimo un motore.
 * `MMotor.shaft` e `MBeltWheel.shaft` dicono dove stanno motori e ruote; `pivot` e `link` si ricavano da lì con `alignShafts`.
 */
import { linkOf, type MBeltWheel, type MechDoc, mergePoints, type MLink, type MMotor, type MShaft, motionOf, newId, pointOf } from "./doc";

const key = (name: string) => name.trim().toLowerCase();
export const shaftOf = (d: MechDoc, id: string | undefined): MShaft | undefined => (id === undefined ? undefined : d.shafts.find((s) => s.id === id));
/** elementi calettati sull'albero */
export const linksOn = (d: MechDoc, shaft: string): MLink[] => d.links.filter((l) => l.shaft === shaft);
export const shaftsAt = (d: MechDoc, point: string): MShaft[] => d.shafts.filter((s) => s.at === point);

/** cerniera a telaio attorno a cui gira un elemento; null se non ne ha, o se ne ha due e quindi è fermo */
export function pivotOf(d: MechDoc, l: MLink): string | null {
  const at = l.points.filter((p) => pointOf(d, p)?.kind === "ground");
  return at.length === 1 ? at[0]! : null;
}
/** elementi calettati sull'albero di `link`, lui compreso */
export function shaftLinks(d: MechDoc, link: string): MLink[] {
  const l = linkOf(d, link), at = l && pivotOf(d, l);
  if (!l) return [];
  return l.shaft && at ? d.links.filter((x) => x === l || (x.shaft === l.shaft && pivotOf(d, x) === at)) : [l];
}
/** gli elementi di ogni albero che ne ha, in ordine di elemento */
export function shaftGroups(d: MechDoc): MLink[][] {
  const seen = new Set<string>();
  return d.links.flatMap((l) => {
    if (seen.has(l.id) || !pivotOf(d, l)) return [];
    const g = shaftLinks(d, l.id);
    for (const x of g) seen.add(x.id);
    return [g];
  });
}
/** motore, o voce di una trasmissione, che fa girare l'elemento */
export function motorAt(d: MechDoc, link: string): MMotor | undefined {
  const own = d.motors.find((m) => m.link === link);
  if (own || !d.motors.length) return own;
  const ids = new Set(shaftLinks(d, link).map((l) => l.id));
  return d.motors.find((m) => ids.has(m.link));
}
/** motore, o voce di una trasmissione, che fa girare l'albero */
export const motorOn = (d: MechDoc, shaft: string): MMotor | undefined => d.motors.find((m) => m.shaft === shaft);

export const shaftNamed = (d: MechDoc, name: string): MShaft | undefined => d.shafts.find((s) => key(s.name) === key(name));
export function nextShaftName(d: MechDoc): string {
  let n = 1;
  while (shaftNamed(d, `AL${n}`)) n++;
  return `AL${n}`;
}
/** albero nuovo sul supporto `at`. Con `keep` resta anche se non porta niente */
export function addShaft(d: MechDoc, at: string, keep = false, name?: string): MShaft {
  const s: MShaft = { id: newId(d, "h"), name: name && !shaftNamed(d, name) ? name : nextShaftName(d), at, ...(keep ? { keep: true } : {}) };
  d.shafts.push(s);
  return s;
}

/**
 * Rimette in ordine gli alberi dopo una modifica: uno per ogni elemento che gira, con motori e ruote che seguono il loro.
 * Un elemento nuovo prende l'albero vuoto che trova sul suo supporto. Un albero senza elementi resta se porta un motore o una ruota, o se è `keep`.
 */
export function alignShafts(d: MechDoc): void {
  d.shafts = d.shafts.filter((s) => pointOf(d, s.at)?.kind === "ground");
  const bare: { l: MLink; was: string | undefined; at: string }[] = [];
  for (const l of d.links) {
    const at = pivotOf(d, l), s = shaftOf(d, l.shaft);
    if (at && s?.at === at) continue;
    if (at) bare.push({ l, was: l.shaft, at });
    delete l.shaft;
  }
  // elementi calettati passati insieme su un altro supporto restano calettati tra loro
  const moved = new Map<string, string>();
  for (const { l, was, at } of bare) {
    const k = `${was} ${at}`, empty = was ? [] : shaftsAt(d, at).filter((s) => !linksOn(d, s.id).length);
    l.shaft = (was && moved.get(k)) || (empty.find((s) => motorOn(d, s.id)) ?? empty[0] ?? addShaft(d, at)).id;
    if (was) moved.set(k, l.shaft);
  }
  const carrier = (shaft: string, link: string | undefined) => { const on = linksOn(d, shaft); return (on.find((l) => l.id === link) ?? on[0])?.id; };
  const busy = new Set<string>();
  d.motors = d.motors.filter((m) => {
    const s = shaftOf(d, m.shaft ?? linkOf(d, m.link)?.shaft);
    if (!s || (!m.shaft && s.at !== m.pivot)) return false;
    m.shaft = s.id; m.pivot = s.at; m.link = carrier(s.id, m.link) ?? "";
    return !!m.belt || (!busy.has(s.id) && !!busy.add(s.id));
  });
  for (const b of d.belts) for (const w of b.wheels) {
    // un rullo folle ha un albero suo; appena l'albero porta un elemento, un motore o un'altra ruota il rullo gira con lui
    if (w.idle && w.shaft && (linksOn(d, w.shaft).length || d.motors.some((m) => !m.belt && m.shaft === w.shaft) || d.belts.some((x) => x.wheels.some((y) => y !== w && y.shaft === w.shaft)))) delete w.idle;
    const s = shaftOf(d, w.shaft ?? (w.link && linkOf(d, w.link)?.shaft)), link = s?.at === w.point ? carrier(s.id, w.link) : undefined;
    if (s?.at === w.point) w.shaft = s.id; else delete w.shaft;
    if (link) w.link = link; else delete w.link;
  }
  d.shafts = d.shafts.filter((s) => s.keep || linksOn(d, s.id).length || motorOn(d, s.id) || d.belts.some((b) => b.wheels.some((w) => w.shaft === s.id)));
}

/** l'albero serve solo a un rullo folle: non trasmette niente */
export const isRoller = (d: MechDoc, shaft: string): boolean =>
  !linksOn(d, shaft).length && !motorOn(d, shaft) && d.belts.some((b) => b.wheels.some((w) => w.idle && w.shaft === shaft));
/** sposta una ruota su un albero, o la rende un rullo folle: se il suo albero non porta altro resta lì, altrimenti ne riceve uno */
export function setWheel(d: MechDoc, w: MBeltWheel, shaft: string | null): void {
  const own = w.shaft, wheels = d.belts.flatMap((b) => b.wheels);
  delete w.link; delete w.idle; delete w.shaft;
  if (shaft) w.shaft = shaft;
  else {
    w.idle = true;
    if (own && !linksOn(d, own).length && !d.motors.some((m) => !m.belt && m.shaft === own) && !wheels.some((x) => x.shaft === own)) w.shaft = own;
    seatRollers(d);
  }
  alignShafts(d);
}
/** le ruote se ne vanno, i loro alberi no: quelli che non portano elementi restano sul foglio, vuoti */
export function leaveShafts(d: MechDoc, wheels: MBeltWheel[]): void {
  for (const w of wheels) { const s = shaftOf(d, w.shaft); if (s && !linksOn(d, s.id).length) s.keep = true; }
}
/** ogni ruota sta su un albero: quella che non ne ha uno diventa un rullo folle, con un albero suo */
export function seatRollers(d: MechDoc): void {
  for (const b of d.belts) for (const w of b.wheels) if (!shaftOf(d, w.shaft) && pointOf(d, w.point)?.kind === "ground") { w.idle = true; w.shaft = addShaft(d, w.point).id; }
}

/** elementi che girano attorno allo stesso centro, anche se le cerniere sono solo sovrapposte: si possono calettare */
export function coaxialLinks(d: MechDoc, link: string): MLink[] {
  const l = linkOf(d, link), at = l && pivotOf(d, l);
  return at ? d.links.filter((x) => { const p = pivotOf(d, x); return !!p && over(d, p, at); }) : [];
}
const over = (d: MechDoc, a: string, b: string) => { const p = pointOf(d, a)!, q = pointOf(d, b)!; return Math.hypot(p.x - q.x, p.y - q.y) < 1e-6; };
/** alberi con lo stesso centro di `at`, anche su supporti solo sovrapposti */
export const coaxialShafts = (d: MechDoc, at: string): MShaft[] => d.shafts.filter((s) => over(d, s.at, at));

/** caletta l'elemento sull'albero `to`, indicato con il suo id o con quello di un suo elemento. Se tutti e due hanno un motore resta quello di `to`. Restituisce perché non si può */
export function joinShaft(d: MechDoc, link: string, to: string): string | null {
  alignShafts(d);
  const l = linkOf(d, link)!, host = shaftOf(d, to) ?? shaftOf(d, linkOf(d, to)?.shaft), own = shaftOf(d, l.shaft);
  if (!own || !host) return "Un albero gira attorno a una sola cerniera a telaio";
  if (own === host) return null;
  if (!over(d, own.at, host.at)) return "Un albero ha un centro solo: questi elementi girano attorno a cerniere in posizioni diverse. Per dare loro lo stesso comando usa «Segue» nel pannello del motore";
  // il motore e le ruote di un albero in comune restano agli altri elementi
  const alone = linksOn(d, own.id).length === 1, mine = alone ? motorOn(d, own.id) : undefined, lost = mine && motorOn(d, host.id) ? mine : undefined;
  if (lost && motionOf(d, lost.id)) return `Il motore ${lost.name ?? ""} segue un movimento voluto: prima fissalo come legge propria`;
  if (own.at !== host.at) { const no = mergePoints(d, own.at, host.at); if (no) return no; }
  if (lost) d.motors = d.motors.filter((m) => m.id !== lost.id); else if (mine) mine.shaft = host.id;
  if (alone) for (const b of d.belts) for (const w of b.wheels) if (w.shaft === own.id) w.shaft = host.id;
  l.shaft = host.id;
  alignShafts(d);
  return null;
}
/** l'elemento diventa folle: sta su un albero suo, senza motore. Quello che c'era resta sull'albero di prima, anche se si svuota */
export function splitShaft(d: MechDoc, link: string): void {
  alignShafts(d);
  const l = linkOf(d, link)!, s = shaftOf(d, l.shaft);
  if (!s) return;
  l.shaft = addShaft(d, s.at).id;
  alignShafts(d);
}
/** cambia nome all'albero; falso se il nome è di un altro, perché scriverlo non deve calettare niente */
export function renameShaft(d: MechDoc, shaft: string, name: string): boolean {
  const s = shaftOf(d, shaft)!, used = shaftNamed(d, name);
  if (used && used !== s) return false;
  s.name = name.trim();
  return true;
}
/** toglie un albero senza elementi, con il suo motore; le sue ruote diventano rulli folli */
export function removeShaft(d: MechDoc, shaft: string): void {
  if (linksOn(d, shaft).length) return;
  d.motors = d.motors.filter((m) => m.shaft !== shaft);
  for (const b of d.belts) for (const w of b.wheels) if (w.shaft === shaft) { delete w.shaft; w.idle = true; }
  d.shafts = d.shafts.filter((s) => s.id !== shaft);
  seatRollers(d);
}

/** file fino alla 0.28: `link.shaft` era il nome dell'albero, e il centro si ricavava dagli elementi. Il nome resta al supporto che ne ha di più */
export function shaftsFromNames(d: MechDoc): void {
  const names = new Map<string, MLink[]>();
  for (const l of d.links) {
    if (l.shaft && pivotOf(d, l)) names.set(key(l.shaft), [...(names.get(key(l.shaft)) ?? []), l]); else delete l.shaft;
  }
  const rest: MLink[][] = [];
  for (const g of names.values()) {
    const at = g.map((l) => pivotOf(d, l)!), count = (p: string) => at.filter((x) => x === p).length, main = at.reduce((a, b) => (count(b) > count(a) ? b : a));
    const s = addShaft(d, main, false, g[at.indexOf(main)]!.shaft!);
    for (const p of new Set(at)) if (p !== main) rest.push(g.filter((_, i) => at[i] === p));
    g.forEach((l, i) => { if (at[i] === main) l.shaft = s.id; });
  }
  for (const g of rest) { const s = addShaft(d, pivotOf(d, g[0]!)!); for (const l of g) l.shaft = s.id; }
}
