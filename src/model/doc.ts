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
  /** massa in kg, per il calcolo delle forze */
  mass?: number;
}

/** il punto scorre su una retta: del telaio (`angle`) o di un corpo (passa per i suoi punti `a` e `b`) */
export interface MGuide {
  id: string;
  point: string;
  on: { type: "ground"; angle: number } | { type: "link"; link: string; a: string; b: string };
}

/** legge di moto di una corsa: come cambia la velocità tra partenza e arrivo */
export type Profile = "const" | "harmonic" | "cycloidal" | "trapezoid";

/** corsa di andata e ritorno che si ripete: attesa, andata, sosta, ritorno, sosta. Tempi in secondi */
export interface Program {
  delay: number;
  out: number;
  hold: number;
  back: number;
  rest: number;
  profile: Profile;
}

/** motore sulla cerniera a telaio `pivot`, che trascina il corpo `link` */
export interface MMotor {
  id: string;
  pivot: string;
  link: string;
  /** giri al minuto, positivi in senso antiorario (senza `swing`) */
  rpm: number;
  /** moto alternato di `angle` gradi invece della rotazione continua */
  swing?: { angle: number; program: Program };
}

/** cilindro tra due punti: la distanza segue il programma. La posizione disegnata è quella di partenza */
export interface MCylinder {
  id: string;
  name: string;
  /** attacco della camicia */
  a: string;
  /** attacco dello stelo */
  b: string;
  stroke: number;
  /** disegnato con lo stelo tutto dentro o tutto fuori */
  from: "in" | "out";
  program: Program;
}

/** carico su un punto: forza costante (N), resistenza opposta al moto (N), massa concentrata (kg) */
export interface MLoad {
  point: string;
  fx: number;
  fy: number;
  resist: number;
  mass: number;
}

/** immagine sotto il disegno: angolo in alto a sinistra e larghezza in mm */
export interface MBackground {
  /** chiave dell'immagine, oppure l'immagine stessa (data:) nei file */
  image: string;
  x: number;
  y: number;
  width: number;
  /** altezza / larghezza */
  ratio: number;
  opacity: number;
}

export interface MVariant { id: string; name: string; doc: MechDoc }

export interface MechDoc {
  format: "motiontrack";
  version: 1;
  name: string;
  points: MPoint[];
  links: MLink[];
  guides: MGuide[];
  motors: MMotor[];
  cylinders: MCylinder[];
  loads: MLoad[];
  /** il peso agisce verso il basso del foglio */
  gravity: boolean;
  variants: MVariant[];
  background?: MBackground;
}

export const defaultProgram = (): Program => ({ delay: 0, out: 1, hold: 0.5, back: 1, rest: 0.5, profile: "cycloidal" });

export const emptyDoc = (name = "Meccanismo senza nome"): MechDoc =>
  ({ format: "motiontrack", version: 1, name, points: [], links: [], guides: [], motors: [], cylinders: [], loads: [], gravity: true, variants: [] });

export const pointOf = (d: MechDoc, id: string) => d.points.find((p) => p.id === id);
export const linkOf = (d: MechDoc, id: string) => d.links.find((l) => l.id === id);
export const guideOf = (d: MechDoc, pointId: string) => d.guides.find((g) => g.point === pointId);
export const linksAt = (d: MechDoc, pointId: string) => d.links.filter((l) => l.points.includes(pointId));
export const cylinderOf = (d: MechDoc, id: string) => d.cylinders.find((c) => c.id === id);
export const loadOf = (d: MechDoc, pointId: string) => d.loads.find((l) => l.point === pointId);
export const cylindersAt = (d: MechDoc, pointId: string) => d.cylinders.filter((c) => c.a === pointId || c.b === pointId);
/** punti collegati a un'asta o a un cilindro */
export const usedPoints = (d: MechDoc) => new Set([...d.links.flatMap((l) => l.points), ...d.cylinders.flatMap((c) => [c.a, c.b])]);
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** primo id libero con il prefisso dato: p1, p2… */
export function newId(d: MechDoc, prefix: string): string {
  const used = new Set([...d.points, ...d.links, ...d.guides, ...d.motors, ...d.cylinders, ...d.variants].map((e) => e.id));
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

export function addCylinder(d: MechDoc, a: string, b: string): MCylinder {
  const L = dist(pointOf(d, a)!, pointOf(d, b)!);
  let n = 1;
  while (d.cylinders.some((c) => c.name === `C${n}`)) n++;
  const c: MCylinder = { id: newId(d, "c"), name: `C${n}`, a, b, stroke: Math.max(1, Math.round(L * 0.4)), from: "in", program: defaultProgram() };
  d.cylinders.push(c);
  return c;
}

/** aggiorna il carico di un punto; un carico tutto a zero sparisce */
export function setLoad(d: MechDoc, point: string, patch: Partial<MLoad>): void {
  const l = { ...(loadOf(d, point) ?? { point, fx: 0, fy: 0, resist: 0, mass: 0 }), ...patch };
  d.loads = d.loads.filter((x) => x.point !== point);
  if (l.fx || l.fy || l.resist || l.mass) d.loads.push(l);
}

/** toglie gli elementi e quello che senza di loro non ha più senso */
export function removeItems(d: MechDoc, ids: ReadonlySet<string>): void {
  const linked = usedPoints(d);
  const wasLink = new Set([...d.links.filter((l) => ids.has(l.id)).flatMap((l) => l.points),
    ...d.cylinders.filter((c) => ids.has(c.id)).flatMap((c) => [c.a, c.b])]);
  d.points = d.points.filter((p) => !ids.has(p.id));
  const has = new Set(d.points.map((p) => p.id));
  d.links = d.links
    .filter((l) => !ids.has(l.id))
    .map((l) => ({ ...l, points: l.points.filter((p) => has.has(p)) }))
    .filter((l) => l.points.length >= 2);
  d.cylinders = d.cylinders.filter((c) => !ids.has(c.id) && has.has(c.a) && has.has(c.b));
  // i punti mobili rimasti senza aste spariscono con l'asta (non quelli che erano già soli)
  const still = usedPoints(d);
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
  d.cylinders = d.cylinders.filter((c) => c.a !== c.b && has.has(c.a) && has.has(c.b));
  d.loads = d.loads.filter((l) => has.has(l.point));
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
    const n: MLink = { id: newId(d, "l"), name: nextLinkName(d), points: l.points.map(m), ...(l.mass ? { mass: l.mass } : {}) };
    d.links.push(n);
    lm.set(l.id, n.id);
  }
  for (const g of src.guides) {
    d.guides.push({ id: newId(d, "g"), point: m(g.point),
      on: g.on.type === "ground" ? { ...g.on } : { type: "link", link: lm.get(g.on.link)!, a: m(g.on.a), b: m(g.on.b) } });
  }
  for (const o of src.motors) d.motors.push({ id: newId(d, "m"), pivot: m(o.pivot), link: lm.get(o.link)!, rpm: o.rpm, ...(o.swing ? { swing: structuredClone(o.swing) } : {}) });
  for (const c of src.cylinders) Object.assign(addCylinder(d, m(c.a), m(c.b)), { stroke: c.stroke, from: c.from, program: { ...c.program } });
  for (const l of src.loads) setLoad(d, m(l.point), { ...l, point: m(l.point) });
  return [...map.values()];
}

/** legge un file: controlla la forma dei dati e scarta i riferimenti rotti */
export function parseDoc(text: string): MechDoc {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("il file non è un JSON valido"); }
  return readDoc(raw, true);
}
function readDoc(raw: unknown, top: boolean): MechDoc {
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
    .map((l) => ({ id: l.id, name: String(l.name ?? l.id), points: [...new Set(l.points)].filter((p) => has.has(p)), ...(num(l.mass) && l.mass > 0 ? { mass: l.mass } : {}) }))
    .filter((l) => l.points.length >= 2);
  const program = (v: unknown): Program => {
    const q = (v ?? {}) as Partial<Program>, t = (x: unknown, def: number) => (num(x) && x >= 0 ? x : def), z = defaultProgram();
    return { delay: t(q.delay, 0), out: t(q.out, z.out), hold: t(q.hold, 0), back: t(q.back, z.back), rest: t(q.rest, 0),
      profile: (["const", "harmonic", "cycloidal", "trapezoid"] as const).find((x) => x === q.profile) ?? z.profile };
  };
  d.guides = arr<MGuide>(r.guides).filter((g) => g.on && fresh(g.id) &&
      ((g.on.type === "ground" && num(g.on.angle)) || g.on.type === "link"))
    .map((g) => ({ id: g.id, point: g.point, on: g.on.type === "ground"
      ? { type: "ground", angle: g.on.angle } : { type: "link", link: g.on.link, a: g.on.a, b: g.on.b } }));
  d.motors = arr<MMotor>(r.motors).filter((m) => num(m.rpm) && fresh(m.id))
    .map((m) => ({ id: m.id, pivot: m.pivot, link: m.link, rpm: m.rpm,
      ...(m.swing && num(m.swing.angle) ? { swing: { angle: m.swing.angle, program: program(m.swing.program) } } : {}) }));
  d.cylinders = arr<MCylinder>(r.cylinders).filter((c) => num(c.stroke) && fresh(c.id))
    .map((c) => ({ id: c.id, name: String(c.name ?? c.id), a: c.a, b: c.b, stroke: c.stroke, from: c.from === "out" ? "out" : "in", program: program(c.program) }));
  const n0 = (v: unknown) => (num(v) ? v : 0);
  for (const l of arr<MLoad>(r.loads)) if (has.has(l.point)) setLoad(d, l.point, { fx: n0(l.fx), fy: n0(l.fy), resist: Math.max(0, n0(l.resist)), mass: Math.max(0, n0(l.mass)) });
  d.gravity = r.gravity !== false;
  const b = r.background;
  if (b && typeof b.image === "string" && /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|img\d+)$/.test(b.image) && [b.x, b.y, b.width, b.ratio].every(num) && b.width > 0 && b.ratio > 0) {
    d.background = { image: b.image, x: b.x, y: b.y, width: b.width, ratio: b.ratio, opacity: num(b.opacity) ? Math.min(1, Math.max(0.05, b.opacity)) : 0.5 };
  }
  if (top) d.variants = arr<MVariant>(r.variants).filter((v) => fresh(v.id)).flatMap((v) => {
    try { return [{ id: v.id, name: String(v.name ?? v.id), doc: readDoc(v.doc, false) }]; } catch { return []; }
  });
  prune(d);
  return d;
}
