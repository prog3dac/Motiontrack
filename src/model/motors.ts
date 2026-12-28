/**
 * Motori con un nome. Le voci di `motors` con lo stesso nome sono un motore solo che muove più alberi: hanno lo stesso
 * comando, tranne il verso per quelle con `rev`. Ogni voce tiene il suo comando per intero, così il calcolo non cambia.
 */
import { type MechDoc, type MMotor, motionOf } from "./doc";

/** scrittura con cui si confrontano i nomi: «m1» e « M1» sono lo stesso motore */
const key = (name: string) => name.trim().toLowerCase();
/** nome già in uso che corrisponde a quello scritto */
export const motorNamed = (d: MechDoc, name: string): string | undefined => d.motors.find((m) => m.name && key(m.name) === key(name))?.name;
export function nextMotorName(d: MechDoc): string {
  let n = 1;
  while (motorNamed(d, `M${n}`)) n++;
  return `M${n}`;
}
/** un motore per ogni nome, con tutti gli alberi che muove */
export function motorGroups(d: MechDoc): MMotor[][] {
  const out = new Map<string, MMotor[]>();
  for (const m of d.motors) { const k = m.name ? key(m.name) : `\n${m.id}`; out.set(k, [...(out.get(k) ?? []), m]); }
  return [...out.values()];
}

type Command = Pick<MMotor, "rpm" | "swing" | "law">;
/** comando del motore, uguale per tutti i suoi alberi */
const commandOf = (m: MMotor): Command => scaled(m, 1 / turnOf(m));
/** giri di questo albero per ogni giro del motore, con il segno */
export const turnOf = (m: MMotor) => (m.rev ? -1 : 1) * (m.ratio ?? 1);
function scaled(m: Command, k: number): Command {
  return { rpm: k * m.rpm || 0, ...(m.swing ? { swing: { angle: k * m.swing.angle || 0, program: { ...m.swing.program } } } : {}), ...(m.law ? { law: m.law.map((s) => ({ ...s, to: k * s.to || 0 })) } : {}) };
}
function command(m: MMotor, c: Command): void {
  delete m.swing; delete m.law;
  Object.assign(m, scaled(c, turnOf(m)));
}
/** l'albero trascinato da una trasmissione prende il comando del suo motore, moltiplicato per il rapporto */
export const followMotor = (m: MMotor, root: MMotor): void => command(m, commandOf(root));
const same = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);
export const sameCommand = (a: MMotor, b: MMotor) => same(commandOf(a), commandOf(b));

/** inverte un albero solo: gli altri dello stesso motore restano come sono */
export function flipShaft(m: MMotor): void {
  const c = commandOf(m);
  if (m.rev) delete m.rev; else m.rev = true;
  command(m, c);
}

/** perché l'albero non può passare a un altro motore, o null */
export const linkBar = (d: MechDoc, m: MMotor): string | null => (motionOf(d, m.id) ? `Il motore ${m.name ?? ""} segue un movimento voluto e non può muovere altro: prima fissalo come legge propria` : null);
/** l'albero passa al motore `name`, che c'è già, e ne prende il comando. Restituisce perché non si può */
export function joinMotor(d: MechDoc, id: string, name: string): string | null {
  const m = d.motors.find((x) => x.id === id)!, to = d.motors.find((x) => x.id !== id && x.name && key(x.name) === key(name));
  if (!to || (m.name && key(m.name) === key(name))) return null;
  const no = linkBar(d, m) ?? linkBar(d, to);
  if (no) return no;
  const c = commandOf(to);
  delete m.rev;
  m.name = to.name!;
  command(m, c);
  return null;
}
/** l'albero riceve un motore suo, con lo stesso comando di prima */
export function splitMotor(d: MechDoc, id: string): void {
  const m = d.motors.find((x) => x.id === id)!;
  m.name = nextMotorName(d);
  delete m.rev;
}

/** dà un nome ai motori che non ce l'hanno e toglie i segni «al contrario» che non servono più */
export function nameMotors(d: MechDoc): void {
  for (const m of d.motors) m.name ??= nextMotorName(d);
  for (const g of motorGroups(d)) if (g.every((m) => m.rev || m.belt)) for (const m of g) delete m.rev;
}
/** nei file: stesso nome, stesso comando. Vale quello della prima voce */
export function alignMotors(d: MechDoc): void {
  for (const g of motorGroups(d)) for (const m of g.slice(1)) { m.name = g[0]!.name!; if (!sameCommand(g[0]!, m)) command(m, commandOf(g[0]!)); }
}
/** dopo una modifica: il comando cambiato in un albero vale per tutti quelli dello stesso motore */
export function syncMotors(before: MechDoc, d: MechDoc): void {
  for (const g of motorGroups(d)) {
    if (g.length < 2) continue;
    const lead = g.find((m) => { const o = before.motors.find((x) => x.id === m.id); return o && !m.belt && o.name === m.name && !sameCommand(o, m); }) ?? g[0]!, c = commandOf(lead);
    for (const m of g) if (m !== lead && !same(commandOf(m), c)) command(m, c);
  }
}
