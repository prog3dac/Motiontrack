/** Attrito del meccanismo: valori comuni a tutti i perni e le guide, e quelli dei punti che ne hanno di propri. Senza `friction` non c'è attrito. */
import type { MechDoc } from "./doc";

export interface Rubbing { /** coefficiente d'attrito nei perni */ mu: number; /** diametro dei perni, mm */ d: number; /** coefficiente d'attrito nelle guide e nelle asole */ guide: number }
export interface MFriction extends Rubbing { own: (Rubbing & { point: string })[] }
/** bronzo su acciaio con poco grasso */
export const NEW_FRICTION: Rubbing = { mu: 0.1, d: 10, guide: 0.1 };
export const MAX_MU = 2;

export const frictionAt = (d: MechDoc, point: string): Rubbing | undefined => d.friction && (d.friction.own.find((x) => x.point === point) ?? d.friction);
export function readFriction(x: unknown, has: (point: string) => boolean): MFriction | undefined {
  if (!x || typeof x !== "object") return undefined;
  const mu = (v: unknown, or: number) => (typeof v === "number" && v >= 0 && v <= MAX_MU ? v : or), r = x as Partial<MFriction>;
  const read = (v: Partial<Rubbing>, or: Rubbing): Rubbing => ({ mu: mu(v.mu, or.mu), d: typeof v.d === "number" && Number.isFinite(v.d) && v.d >= 0 ? v.d : or.d, guide: mu(v.guide, or.guide) });
  const base = read(r, NEW_FRICTION), seen = new Set<string>();
  return { ...base, own: (Array.isArray(r.own) ? r.own : []).filter((o) => o && typeof o.point === "string" && has(o.point) && !seen.has(o.point) && seen.add(o.point)).map((o) => ({ point: o.point, ...read(o, base) })) };
}
