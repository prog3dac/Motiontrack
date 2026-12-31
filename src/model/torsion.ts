/**
 * Molle di torsione: stanno su una cerniera e spingono un elemento a girare rispetto al telaio o a un altro elemento.
 * Come le altre molle non aggiungono vincoli: danno una coppia che dipende dall'angolo.
 */
import { corePoints, linkOf, linksAt, type MechDoc, type MTorsion, newId, pointOf, slotEnds, type TorsionKey } from "./doc";
import { pivotOf } from "./shafts";

export const TORSION_KEYS: TorsionKey[] = ["a0", "am", "k", "a1"];
export const torsionOf = (d: MechDoc, id: string) => d.torsions.find((t) => t.id === id);
export const torsionsAt = (d: MechDoc, point: string) => d.torsions.filter((t) => t.at === point);
type At = (id: string) => { x: number; y: number };
const DEG = 180 / Math.PI, HAIR = 1e-6, tidy = (v: number) => Math.round(v * 1e8) / 1e8 || 0;
/** angolo riportato tra −180° e 180° */
export const wrap = (deg: number) => deg - 360 * Math.round(deg / 360);

/** tra che cosa può lavorare una molla su questa cerniera: elementi che lì girano uno rispetto all'altro, o rispetto al telaio */
export function torsionPairs(d: MechDoc, at: string): { a: string | null; b: string }[] {
  if (!pointOf(d, at) || slotEnds(d).has(at)) return [];
  const all = linksAt(d, at), out: { a: string | null; b: string }[] = [];
  if (pointOf(d, at)!.kind === "ground") for (const l of all) if (pivotOf(d, l) === at) out.push({ a: null, b: l.id });
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (!a.shaft || a.shaft !== b.shaft) out.push({ a: a.id, b: b.id }); });
  return out;
}
/** la molla ha ancora la sua cerniera e i suoi elementi */
export const torsionStands = (d: MechDoc, t: MTorsion): boolean => {
  const on = (id: string) => !!linkOf(d, id)?.points.includes(t.at);
  return !!pointOf(d, t.at) && on(t.b) && t.a !== t.b && (t.a === null ? pointOf(d, t.at)!.kind === "ground" : on(t.a));
};
export function addTorsion(d: MechDoc, at: string, a: string | null, b: string): MTorsion {
  let n = 1;
  while (d.torsions.some((t) => t.name === `MT${n}`)) n++;
  const t: MTorsion = { id: newId(d, "r"), name: `MT${n}`, at, a, b, dir: 1, a0: 180, am: 120, k: 100, a1: 30, locks: [] };
  d.torsions.push(t);
  return t;
}

/** punto che dà la direzione di un elemento visto dalla cerniera: il primo dei suoi che non sta lì */
const aimPoint = (d: MechDoc, link: string, at: string): string | undefined => {
  const o = pointOf(d, at)!;
  return corePoints(d, linkOf(d, link)!).find((id) => { const p = pointOf(d, id)!; return Math.hypot(p.x - o.x, p.y - o.y) > 1e-6; });
};
function aim(d: MechDoc, link: string, at: string, pos: At): number {
  const id = aimPoint(d, link, at);
  if (!id) return 0;
  const A = pos(at), B = pos(id);
  return Math.atan2(B.y - A.y, B.x - A.x) * DEG;
}
/** freccia angolare con i punti in `pos`, entro mezzo giro da quella disegnata */
export function deflection(d: MechDoc, t: MTorsion, pos: At): number {
  const still: At = (id) => pointOf(d, id)!, turn = (l: string | null) => (l ? aim(d, l, t.at, pos) - aim(d, l, t.at, still) : 0);
  return t.a1 - t.dir * wrap(turn(t.b) - turn(t.a));
}
/** direzioni dei due bracci, gradi. Quello di `b` segue l'elemento, l'altro sta all'angolo che i dati chiedono */
export function arms(d: MechDoc, t: MTorsion, pos: At, bend = deflection(d, t, pos)): { a: number; b: number } {
  const b = aim(d, t.b, t.at, pos);
  return { a: b - t.dir * (t.a0 - bend), b };
}
/** coppia con questa freccia, N·mm. Una molla di torsione lavora solo caricandosi: oltre l'angolo libero i bracci si staccano */
export const torsionTorque = (t: MTorsion, bend: number): number => t.k * Math.max(0, bend);
export const torsionState = (t: MTorsion, bend: number): "ok" | "slack" | "over" => (bend < -HAIR ? "slack" : bend > t.am + HAIR ? "over" : "ok");

/** di quanto un elemento è girato sul foglio attorno alla cerniera, gradi. `at` è la cerniera di prima, che un'unione può aver cambiato */
function turned(was: MechDoc, now: MechDoc, link: string, at: string, atNow: string): number {
  if (!linkOf(was, link) || !linkOf(now, link) || !pointOf(was, at) || !pointOf(now, atNow)) return 0;
  const id = aimPoint(was, link, at);
  if (!id || !pointOf(now, id)) return 0;
  const A = pointOf(now, atNow)!, B = pointOf(now, id)!;
  return Math.atan2(B.y - A.y, B.x - A.x) * DEG - aim(was, link, at, (p) => pointOf(was, p)!);
}
/**
 * Accorda le molle di torsione al disegno: girando un elemento il braccio fisso resta dov'è e cambia α1. Con α1 bloccata è il braccio a seguire.
 * Durante un trascinamento (`dragging`) α1 riparte sempre da quella iniziale. Le molle in `keep` sono girate tutte intere.
 */
export function tuneTorsions(d: MechDoc, before: MechDoc, dragging = false, keep: ReadonlySet<string> = new Set()): void {
  for (const t of d.torsions) {
    const was = torsionOf(before, t.id);
    if (!was || was.a !== t.a || was.b !== t.b || keep.has(t.id) || t.locks.includes("a1")) continue;
    const by = wrap(turned(before, d, t.b, was.at, t.at) - (t.a ? turned(before, d, t.a, was.at, t.at) : 0));
    if (Math.abs(by) > 1e-7) t.a1 = tidy(was.a1 - t.dir * by); else if (dragging) t.a1 = was.a1;
  }
}
/** adatta alla corsa i dati liberi: con `preload` α1 tiene la molla sempre carica, αmax lascia un margine */
export function fitTorsion(t: MTorsion, min: number, max: number, preload = false): void {
  if (preload && !t.locks.includes("a1") && min < 10 && max - min < 350) { const up = Math.ceil(10 - min); t.a1 += up; max += up; }
  if (!t.locks.includes("am")) t.am = Math.max(10, Math.ceil((max + 10) / 10 - 1e-9) * 10);
}

/** spira e bracci visti di fronte, dal braccio fisso a quello mobile: angolo in gradi e raggio in unità del simbolo. Caricandosi la spira si avvolge di più */
export function coil(t: MTorsion, g: { a: number; b: number }, arm = 9, out = 4.8, inner = 3.8): { deg: number; r: number }[] {
  const open = (((t.dir * (g.b - g.a)) % 360) + 360) % 360, sweep = -t.dir * (720 - open), n = 48;
  return [{ deg: g.a, r: arm }, ...Array.from({ length: n + 1 }, (_, i) => ({ deg: g.a + (sweep * i) / n, r: out + ((inner - out) * i) / n })), { deg: g.b, r: arm }];
}
