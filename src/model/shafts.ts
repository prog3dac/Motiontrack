/**
 * Alberi: ogni elemento che gira attorno a una cerniera a telaio sta su un albero con un nome. Gli elementi con lo stesso
 * nome sono calettati, cioè girano insieme con l'angolo disegnato. Un albero ha un solo centro e al massimo un motore.
 */
import { linkOf, type MechDoc, mergePoints, type MLink, type MMotor, motionOf, pointOf } from "./doc";

const key = (name: string) => name.trim().toLowerCase();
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
/** un gruppo per ogni albero, in ordine di elemento */
export function shaftGroups(d: MechDoc): MLink[][] {
  const seen = new Set<string>();
  return d.links.flatMap((l) => {
    if (seen.has(l.id) || !pivotOf(d, l)) return [];
    const g = shaftLinks(d, l.id);
    for (const x of g) seen.add(x.id);
    return [g];
  });
}
/** motore che fa girare l'elemento, anche se è montato su un altro dello stesso albero */
export function motorAt(d: MechDoc, link: string): MMotor | undefined {
  const own = d.motors.find((m) => m.link === link);
  if (own || !d.motors.length) return own;
  const ids = new Set(shaftLinks(d, link).map((l) => l.id));
  return d.motors.find((m) => ids.has(m.link));
}
/** nome già in uso che corrisponde a quello scritto */
export const shaftNamed = (d: MechDoc, name: string): string | undefined => d.links.find((l) => l.shaft && key(l.shaft) === key(name))?.shaft;
export function nextShaftName(d: MechDoc): string {
  let n = 1;
  while (shaftNamed(d, `AL${n}`)) n++;
  return `AL${n}`;
}

/** dà un nome agli alberi che non ce l'hanno: finché non lo condividono, gli elementi restano folli */
export function nameShafts(d: MechDoc): void { for (const l of d.links) if (!l.shaft && pivotOf(d, l)) l.shaft = nextShaftName(d); }

/** mette in ordine gli alberi: un centro solo per nome, un motore solo per albero, nessun nome a chi non gira */
export function alignShafts(d: MechDoc): void {
  const names = new Map<string, MLink[]>();
  for (const l of d.links) {
    if (!pivotOf(d, l)) { delete l.shaft; continue; }
    if (l.shaft) names.set(key(l.shaft), [...(names.get(key(l.shaft)) ?? []), l]);
  }
  for (const g of names.values()) {
    // il nome resta alla cerniera che ha più elementi; a parità, alla prima
    const at = g.map((l) => pivotOf(d, l)!), count = (p: string) => at.filter((x) => x === p).length, main = at.reduce((a, b) => (count(b) > count(a) ? b : a)), name = g[at.indexOf(main)]!.shaft!;
    const moved = new Map<string, string>();
    g.forEach((l, i) => { if (at[i] === main) l.shaft = name; else delete l.shaft; });
    // quelli finiti su un'altra cerniera restano calettati tra loro, su un albero nuovo
    g.forEach((l, i) => { if (at[i] === main) return; if (!moved.has(at[i]!)) moved.set(at[i]!, nextShaftName(d)); l.shaft = moved.get(at[i]!)!; });
  }
  for (const g of shaftGroups(d)) if (g.length > 1) { const ids = new Set(g.map((l) => l.id)), [, ...more] = d.motors.filter((m) => ids.has(m.link)); if (more.length) d.motors = d.motors.filter((m) => !more.includes(m)); }
}

/** il motore resta sull'albero anche se l'elemento che lo portava non è più lì. Va chiamata prima di togliere i motori rimasti senza elemento */
export function keepMotors(d: MechDoc): void {
  for (const m of d.motors) {
    const l = linkOf(d, m.link);
    if (!l?.shaft || l.points.includes(m.pivot)) continue;
    const heir = d.links.find((x) => x !== l && x.shaft === l.shaft && x.points.includes(m.pivot));
    if (heir) m.link = heir.id;
  }
}

/** elementi che girano attorno allo stesso centro, anche se le cerniere sono solo sovrapposte: si possono calettare */
export function coaxialLinks(d: MechDoc, link: string): MLink[] {
  const l = linkOf(d, link), at = l && pivotOf(d, l);
  if (!at) return [];
  const o = pointOf(d, at)!;
  return d.links.filter((x) => { const p = pivotOf(d, x), q = p && pointOf(d, p); return q && Math.hypot(q.x - o.x, q.y - o.y) < 1e-6; });
}
/** caletta l'elemento sull'albero di `to`. Se tutti e due hanno un motore resta quello di `to`. Restituisce perché non si può */
export function joinShaft(d: MechDoc, link: string, to: string): string | null {
  const l = linkOf(d, link)!, host = linkOf(d, to)!, from = pivotOf(d, l), into = pivotOf(d, host);
  if (!from || !into) return "Un albero gira attorno a una sola cerniera a telaio";
  if (shaftLinks(d, to).includes(l)) return null;
  if (!coaxialLinks(d, to).includes(l)) return "Un albero ha un centro solo: questi elementi girano attorno a cerniere in posizioni diverse. Per dare loro lo stesso comando usa lo stesso motore";
  const mates = shaftLinks(d, link).filter((x) => x !== l), mine = d.motors.find((m) => m.link === link), theirs = motorAt(d, to);
  // il motore di un albero in comune resta agli altri elementi
  const lost = mine && !mates.length && theirs ? mine : undefined;
  if (lost && motionOf(d, lost.id)) return `Il motore ${lost.name ?? ""} segue un movimento voluto: prima fissalo come legge propria`;
  if (from !== into) { const no = mergePoints(d, from, into); if (no) return no; }
  if (mine && mates.length) mine.link = mates[0]!.id;
  if (lost) d.motors = d.motors.filter((m) => m.id !== lost.id);
  host.shaft ??= nextShaftName(d);
  // la puleggia segue l'elemento solo se il suo albero resta senza altri
  if (mates.length) for (const b of d.belts) for (const w of b.wheels) if (w.link === link) w.link = mates[0]!.id;
  l.shaft = host.shaft;
  return null;
}
/** l'elemento diventa folle: sta su un albero suo, senza motore. Quello che c'era resta agli altri */
export function splitShaft(d: MechDoc, link: string): void {
  const l = linkOf(d, link)!, mates = shaftLinks(d, link).filter((x) => x !== l), mine = d.motors.find((m) => m.link === link);
  if (!mates.length) return;
  if (mine) mine.link = mates[0]!.id;
  for (const b of d.belts) for (const w of b.wheels) if (w.link === link) w.link = mates[0]!.id;
  l.shaft = nextShaftName(d);
}
/** cambia nome a tutto l'albero; falso se il nome è di un altro, perché scriverlo non deve calettare niente */
export function renameShaft(d: MechDoc, link: string, name: string): boolean {
  const g = shaftLinks(d, link), used = shaftNamed(d, name);
  if (used && key(used) !== key(g[0]!.shaft ?? "")) return false;
  for (const l of g) l.shaft = name;
  return true;
}
