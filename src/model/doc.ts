/**
 * Modello del meccanismo piano. Lunghezze in millimetri, asse Y verso l'alto, angoli in gradi antiorari.
 * La posizione disegnata è anche la posizione iniziale della simulazione: le lunghezze delle aste
 * sono quelle che si ricavano dalle coordinate dei punti.
 */

export type PointKind = "free" | "ground";

export interface MPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  /** `ground`: cerniera a telaio, non si muove */
  kind: PointKind;
  /** disegna la traiettoria del punto */
  trace: boolean;
}

/** corpo rigido: un'asta (due punti) o un corpo con più punti */
export interface MLink {
  id: string;
  name: string;
  points: string[];
}

/** il punto scorre su una retta: del telaio (`angle`) o di un corpo (passa per i suoi punti `a` e `b`) */
export interface MGuide {
  id: string;
  point: string;
  on: { type: "ground"; angle: number } | { type: "link"; link: string; a: string; b: string };
}

/** motore a velocità costante sulla cerniera a telaio `pivot`, che trascina il corpo `link` */
export interface MMotor {
  id: string;
  pivot: string;
  link: string;
  /** giri al minuto, positivi in senso antiorario */
  rpm: number;
}

export interface MechDoc {
  format: "motiontrack";
  version: 1;
  name: string;
  points: MPoint[];
  links: MLink[];
  guides: MGuide[];
  motors: MMotor[];
}

export const emptyDoc = (name = "Meccanismo senza nome"): MechDoc =>
  ({ format: "motiontrack", version: 1, name, points: [], links: [], guides: [], motors: [] });

export const pointOf = (d: MechDoc, id: string) => d.points.find((p) => p.id === id);
export const linkOf = (d: MechDoc, id: string) => d.links.find((l) => l.id === id);
export const guideOf = (d: MechDoc, pointId: string) => d.guides.find((g) => g.point === pointId);
export const linksAt = (d: MechDoc, pointId: string) => d.links.filter((l) => l.points.includes(pointId));
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** primo id libero con il prefisso dato: p1, p2… */
export function newId(d: MechDoc, prefix: string): string {
  const used = new Set([...d.points, ...d.links, ...d.guides, ...d.motors].map((e) => e.id));
  let n = 1;
  while (used.has(prefix + n)) n++;
  return prefix + n;
}

/** nome del punto numero `n`: A … Z, poi A1 … Z1 */
export const letter = (n: number) => String.fromCharCode(65 + (n % 26)) + (n >= 26 ? Math.floor(n / 26) : "");

export function nextPointName(d: MechDoc): string {
  const used = new Set(d.points.map((p) => p.name));
  let n = 0;
  while (used.has(letter(n))) n++;
  return letter(n);
}
export function nextLinkName(d: MechDoc): string {
  const used = new Set(d.links.map((l) => l.name));
  let n = 1;
  while (used.has(String(n))) n++;
  return String(n);
}

export function addPoint(d: MechDoc, x: number, y: number, kind: PointKind = "free", trace = false): MPoint {
  const p: MPoint = { id: newId(d, "p"), name: nextPointName(d), x, y, kind, trace };
  d.points.push(p);
  return p;
}

/** unisce i punti in un corpo; se un corpo li contiene già tutti restituisce quello */
export function addLink(d: MechDoc, points: string[]): MLink {
  const same = d.links.find((l) => points.every((p) => l.points.includes(p)));
  if (same) return same;
  const l: MLink = { id: newId(d, "l"), name: nextLinkName(d), points: [...points] };
  d.links.push(l);
  return l;
}

export function addGroundGuide(d: MechDoc, point: string, angle = 0): MGuide {
  d.guides = d.guides.filter((g) => g.point !== point);
  const g: MGuide = { id: newId(d, "g"), point, on: { type: "ground", angle } };
  d.guides.push(g);
  pointOf(d, point)!.kind = "free";
  return g;
}

/** toglie gli elementi e quello che senza di loro non ha più senso */
export function removeItems(d: MechDoc, ids: ReadonlySet<string>): void {
  const linked = new Set(d.links.flatMap((l) => l.points));
  const wasLink = new Set(d.links.filter((l) => ids.has(l.id)).flatMap((l) => l.points));
  d.points = d.points.filter((p) => !ids.has(p.id));
  const has = new Set(d.points.map((p) => p.id));
  d.links = d.links
    .filter((l) => !ids.has(l.id))
    .map((l) => ({ ...l, points: l.points.filter((p) => has.has(p)) }))
    .filter((l) => l.points.length >= 2);
  // i punti mobili rimasti senza aste spariscono con l'asta (non quelli che erano già soli)
  const still = new Set(d.links.flatMap((l) => l.points));
  d.points = d.points.filter((p) => still.has(p.id) || p.kind === "ground" || !linked.has(p.id) || !wasLink.has(p.id));
  prune(d);
}

/** elimina guide e motori che puntano a elementi inesistenti */
export function prune(d: MechDoc): void {
  const has = new Set(d.points.map((p) => p.id));
  d.guides = d.guides.filter((g) => {
    if (!has.has(g.point)) return false;
    if (g.on.type === "ground") return true;
    const l = linkOf(d, g.on.link);
    return !!l && l.points.includes(g.on.a) && l.points.includes(g.on.b) && !l.points.includes(g.point);
  });
  d.motors = d.motors.filter((m) => pointOf(d, m.pivot)?.kind === "ground" && !!linkOf(d, m.link)?.points.includes(m.pivot));
}

/** aggiunge `src` a `d` con id e nomi nuovi; restituisce gli id dei punti aggiunti */
export function mergeDoc(d: MechDoc, src: MechDoc, dx: number, dy: number): string[] {
  const map = new Map<string, string>();
  for (const p of src.points) {
    const n = addPoint(d, p.x + dx, p.y + dy, p.kind, p.trace);
    map.set(p.id, n.id);
  }
  const lm = new Map<string, string>();
  const m = (id: string) => map.get(id)!;
  for (const l of src.links) {
    const n: MLink = { id: newId(d, "l"), name: nextLinkName(d), points: l.points.map(m) };
    d.links.push(n);
    lm.set(l.id, n.id);
  }
  for (const g of src.guides) {
    d.guides.push({ id: newId(d, "g"), point: m(g.point),
      on: g.on.type === "ground" ? { ...g.on } : { type: "link", link: lm.get(g.on.link)!, a: m(g.on.a), b: m(g.on.b) } });
  }
  for (const o of src.motors) d.motors.push({ id: newId(d, "m"), pivot: m(o.pivot), link: lm.get(o.link)!, rpm: o.rpm });
  return [...map.values()];
}

/** legge un file: controlla la forma dei dati e scarta i riferimenti rotti */
export function parseDoc(text: string): MechDoc {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("il file non è un JSON valido"); }
  const r = raw as Partial<MechDoc> | null;
  if (!r || r.format !== "motiontrack") throw new Error("non è un file di Motiontrack");
  if (r.version !== 1) throw new Error(`versione del formato non riconosciuta: ${String(r.version)}`);
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as T[] : []);
  const idOk = (v: unknown): v is string => typeof v === "string" && /^[a-z]+\d+$/.test(v);
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const seen = new Set<string>();
  const fresh = (id: unknown) => idOk(id) && !seen.has(id) && !!seen.add(id);
  const d = emptyDoc(typeof r.name === "string" && r.name ? r.name.slice(0, 200) : undefined);
  d.points = arr<MPoint>(r.points).filter((p) => num(p.x) && num(p.y) && fresh(p.id))
    .map((p) => ({ id: p.id, name: String(p.name ?? p.id), x: p.x, y: p.y, kind: p.kind === "ground" ? "ground" : "free", trace: !!p.trace }));
  const has = new Set(d.points.map((p) => p.id));
  d.links = arr<MLink>(r.links).filter((l) => Array.isArray(l.points) && fresh(l.id))
    .map((l) => ({ id: l.id, name: String(l.name ?? l.id), points: [...new Set(l.points)].filter((p) => has.has(p)) }))
    .filter((l) => l.points.length >= 2);
  d.guides = arr<MGuide>(r.guides).filter((g) => g.on && fresh(g.id) &&
      ((g.on.type === "ground" && num(g.on.angle)) || g.on.type === "link"))
    .map((g) => ({ id: g.id, point: g.point, on: g.on.type === "ground"
      ? { type: "ground", angle: g.on.angle } : { type: "link", link: g.on.link, a: g.on.a, b: g.on.b } }));
  d.motors = arr<MMotor>(r.motors).filter((m) => num(m.rpm) && fresh(m.id))
    .map((m) => ({ id: m.id, pivot: m.pivot, link: m.link, rpm: m.rpm }));
  prune(d);
  return d;
}
