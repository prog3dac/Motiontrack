/**
 * Motori con un nome, uno per albero. Un motore può seguirne un altro (`follow`): ha lo stesso comando, al contrario con `rev`, ma resta
 * un motore a parte, con la sua coppia. Ogni voce tiene il suo comando per intero, così il calcolo non cambia.
 * Le voci con `belt` non sono motori: sono gli alberi trascinati da una trasmissione, e in `follow` hanno il motore da cui arriva il moto.
 */
import { type MechDoc, type MMotor, motionOf } from "./doc";
import { scalePlan, scaleStep } from "./plan";

/** scrittura con cui si confrontano i nomi: «m1» e « M1» sono lo stesso */
const key = (name: string) => name.trim().toLowerCase();
export const motorNamed = (d: MechDoc, name: string): MMotor | undefined => d.motors.find((m) => !m.belt && m.name && key(m.name) === key(name));
export function nextMotorName(d: MechDoc): string {
  let n = 1;
  while (motorNamed(d, `M${n}`)) n++;
  return `M${n}`;
}
/** un gruppo per ogni motore: lui, poi gli alberi che trascina con le trasmissioni */
export function motorGroups(d: MechDoc): MMotor[][] {
  const out = new Map<string, MMotor[]>();
  for (const m of [...d.motors.filter((x) => !x.belt), ...d.motors.filter((x) => x.belt)]) { const k = (m.belt && m.follow) || m.id; out.set(k, [...(out.get(k) ?? []), m]); }
  return [...out.values()];
}
/** motori che seguono questo */
export const followers = (d: MechDoc, id: string): MMotor[] => d.motors.filter((m) => !m.belt && m.follow === id);
/** motore seguito, se c'è */
export const leadOf = (d: MechDoc, m: MMotor): MMotor | undefined => (m.follow && !m.belt ? d.motors.find((x) => x.id === m.follow) : undefined);

type Command = Pick<MMotor, "rpm" | "swing" | "law" | "plan">;
/** giri per ogni giro del motore seguito, o di quello che trascina l'albero, con il segno */
export const turnOf = (m: MMotor) => (m.belt ? m.ratio ?? 1 : m.rev ? -1 : 1);
function scaled(m: Command, k: number): Command {
  return { rpm: k * m.rpm || 0, ...(m.swing ? { swing: { angle: k * m.swing.angle || 0, program: { ...m.swing.program } } } : {}), ...(m.law ? { law: m.law.map((s) => scaleStep(s, k)) } : {}), ...(m.plan ? { plan: scalePlan(m.plan, k) } : {}) };
}
/** prende il comando di `root`, con il suo verso e il suo rapporto */
export function followMotor(m: MMotor, root: MMotor): void {
  const c = scaled(root, turnOf(m));
  delete m.swing; delete m.law; delete m.plan;
  Object.assign(m, c);
}
/** comando comune a chi segue e a chi è seguito */
const commandOf = (m: MMotor): Command => scaled(m, 1 / turnOf(m));
export const sameCommand = (a: MMotor, b: MMotor) => JSON.stringify(commandOf(a)) === JSON.stringify(commandOf(b));

/** inverte un motore che ne segue un altro */
export function flipShaft(d: MechDoc, m: MMotor): void {
  const lead = leadOf(d, m);
  if (!lead) return;
  if (m.rev) delete m.rev; else m.rev = true;
  followMotor(m, lead);
}

/** perché il motore non può seguirne un altro o farsi seguire, o null */
export const linkBar = (d: MechDoc, m: MMotor): string | null => (motionOf(d, m.id) ? `Il motore ${m.name ?? ""} segue un movimento voluto e non può muoversi insieme a un altro: prima fissalo come legge propria` : null);
/** il motore segue `to`, e con lui quelli che lo seguivano. Se `to` ne segue già uno, si segue quello. Restituisce perché non si può */
export function joinMotor(d: MechDoc, id: string, to: string): string | null {
  const m = d.motors.find((x) => x.id === id)!, x = d.motors.find((y) => y.id === to), lead = x && (leadOf(d, x) ?? x);
  if (!lead || lead === m || lead.belt || m.belt || m.follow === lead.id) return null;
  const no = linkBar(d, m) ?? linkBar(d, lead);
  if (no) return no;
  delete m.rev;
  for (const y of [m, ...followers(d, id)]) { y.follow = lead.id; followMotor(y, lead); }
  return null;
}
/** il motore torna indipendente, con il comando che ha */
export function splitMotor(d: MechDoc, id: string): void {
  const m = d.motors.find((x) => x.id === id)!;
  delete m.follow; delete m.rev;
}

/** un nome diverso a ogni motore. Se quello seguito non c'è più, il primo che lo seguiva ne prende il posto */
export function nameMotors(d: MechDoc): void {
  const seen = new Set<string>();
  for (const m of d.motors) {
    if (m.belt) continue;
    if (!m.name || seen.has(key(m.name))) { delete m.name; m.name = nextMotorName(d); }
    seen.add(key(m.name));
  }
  const heirs = new Map<string, MMotor>();
  for (const m of d.motors) {
    if (m.belt) continue;
    if (!m.follow) { delete m.rev; continue; }
    const lead = leadOf(d, m);
    if (lead && lead !== m && !lead.belt && !lead.follow) continue;
    const heir = heirs.get(m.follow);
    if (!heir) { heirs.set(m.follow, { ...m }); delete m.follow; delete m.rev; continue; }
    const rev = !!m.rev !== !!heir.rev;
    m.follow = heir.id;
    if (rev) m.rev = true; else delete m.rev;
  }
}
/** file fino alla 0.28: i motori con lo stesso nome erano uno solo. Il primo tiene il nome, gli altri ne ricevono uno e lo seguono */
export function motorsFromNames(d: MechDoc): void {
  const first = new Map<string, { m: MMotor; rev: boolean }>();
  for (const m of d.motors) {
    if (m.belt || !m.name) continue;
    const o = first.get(key(m.name));
    if (!o) { first.set(key(m.name), { m, rev: !!m.rev }); delete m.rev; continue; }
    const rev = !!m.rev !== o.rev;
    delete m.name;
    m.follow = o.m.id;
    if (rev) m.rev = true; else delete m.rev;
    followMotor(m, o.m);
  }
}
/** dopo una modifica: il comando cambiato in un motore vale per quello che segue e per quelli che lo seguono */
export function syncMotors(before: MechDoc, d: MechDoc): void {
  for (const lead of d.motors) {
    const crew = lead.belt ? [] : followers(d, lead.id);
    if (!crew.length) continue;
    const by = [lead, ...crew].find((m) => { const o = before.motors.find((x) => x.id === m.id); return o && o.follow === m.follow && !sameCommand(o, m); });
    if (by && by !== lead) { const c = commandOf(by); delete lead.swing; delete lead.law; delete lead.plan; Object.assign(lead, c); }
    for (const m of crew) if (!sameCommand(m, lead)) followMotor(m, lead);
  }
}
