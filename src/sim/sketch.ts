/**
 * Schizzo quotato: punti, asole e geometrie legati da quote e vincoli.
 * Per un elemento il riferimento ha l'origine nel suo primo punto; il secondo può stare in qualunque direzione, e `turn` la conserva;
 * lo scheletro del foglio (`world`) usa le coordinate del foglio e non ha punti propri.
 */
import { type MBelt, type ConstraintType, degrees, emptySketch, hasOutline, linkOf, type MConstraint, type MechDoc, type MSketch, type MSlot, pointOf, pruneSketch, slotsOf } from "../model/doc";
import { meshSpan, tuneGears } from "../model/gears";
import { type Block, blockJacobian, blockResidual, project, rowBasis } from "./project";

export interface XY { x: number; y: number }
export interface Shape { points: { id: string; name: string; x: number; y: number; /** centro di una trasmissione: diametro e lato della puleggia */ d?: number; out?: boolean; /** ingranaggi: denti e corona interna */ z?: number; ring?: boolean }[]; /** ingranaggi: modulo. Ogni centro resta a contatto con il successivo */ module?: number; slots: MSlot[]; sketch: MSketch; /** scheletro: coordinate del foglio, tutto libero di muoversi */ world?: boolean }

export { emptySketch };
export const skeletonShape = (doc: MechDoc): Shape => ({ points: [], slots: [], sketch: structuredClone(doc.skeleton ?? emptySketch()), world: true });
export const DIMENSIONS: ReadonlySet<ConstraintType> = new Set<ConstraintType>(["distance", "angle", "radius"]);
export const isDim = (c: MConstraint) => DIMENSIONS.has(c.type);

/** forma di un corpo nel suo riferimento */
export function shapeOf(doc: MechDoc, link: string): Shape {
  const l = linkOf(doc, link)!, [a, b] = [pointOf(doc, l.points[0]!)!, pointOf(doc, l.points[1]!)!], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = ((l.sketch?.turn ?? 0) * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t);
  // la direzione sul foglio, girata all'indietro dell'inclinazione, è l'asse X dell'elemento
  const ux = ((b.x - a.x) * cs + (b.y - a.y) * sn) / L, uy = ((b.y - a.y) * cs - (b.x - a.x) * sn) / L;
  return {
    points: l.points.map((id, i) => { const p = pointOf(doc, id)!, dx = p.x - a.x, dy = p.y - a.y; return { id, name: p.name, ...(i === 1 ? { x: L * cs, y: L * sn } : { x: dx * ux + dy * uy, y: dy * ux - dx * uy }) }; }),
    slots: structuredClone(slotsOf(doc, link)), sketch: structuredClone(l.sketch ?? emptySketch()),
  };
}

/** centri di una trasmissione: origine nel primo, assi del foglio */
export function beltShape(doc: MechDoc, b: MBelt): Shape {
  const o = pointOf(doc, b.wheels[0]!.point)!;
  return { points: b.wheels.map((w) => { const p = pointOf(doc, w.point)!; return { id: w.point, name: p.name, x: p.x - o.x, y: p.y - o.y, d: w.d, ...(w.out ? { out: true } : {}), ...(w.z ? { z: w.z } : {}), ...(w.ring ? { ring: true } : {}) }; }), ...(b.module ? { module: b.module } : {}), slots: [], sketch: structuredClone(b.sketch ?? emptySketch()) };
}

export type Entity = { kind: "point"; p: XY } | { kind: "line"; a: XY; b: XY } | { kind: "circle"; c: XY; r: number };
/** lettura delle posizioni: dal vettore delle incognite, o direttamente dallo schizzo */
interface Reader { point(id: string): XY | undefined; radius(id: string): number }

const reader = (s: Shape): Reader => {
  const m = new Map<string, XY>([...s.points, ...s.sketch.nodes].map((p) => [p.id, p]));
  return { point: (id) => m.get(id), radius: (id) => s.sketch.circles.find((c) => c.id === id)!.r };
};
export function entity(s: Shape, ref: string, r: Reader = reader(s)): Entity | null {
  if (ref === "X") return { kind: "line", a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
  if (ref === "Y") return { kind: "line", a: { x: 0, y: 0 }, b: { x: 0, y: 100 } };
  const p = r.point(ref);
  if (p) return { kind: "point", p };
  const l = s.sketch.lines.find((x) => x.id === ref) ?? s.slots.find((x) => x.id === ref && !x.c);
  if (l) { const a = r.point(l.a), b = r.point(l.b); return a && b ? { kind: "line", a, b } : null; }
  const c = s.sketch.circles.find((x) => x.id === ref), o = c && r.point(c.c);
  if (c) return o ? { kind: "circle", c: o, r: r.radius(c.id) } : null;
  // un arco vale come la sua circonferenza
  const k = s.sketch.arcs.find((x) => x.id === ref), kc = k && r.point(k.c), ka = k && r.point(k.a);
  return kc && ka ? { kind: "circle", c: kc, r: len(ka, kc) } : null;
}

const len = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y);
/** distanza con segno di p dalla retta a → b, positiva a sinistra */
const side = (a: XY, b: XY, p: XY) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / (len(a, b) || 1);
const center = (e: Entity): XY => (e.kind === "point" ? e.p : e.kind === "circle" ? e.c : { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 });
const wrap = (t: number) => Math.atan2(Math.sin(t), Math.cos(t));
type Line = Extract<Entity, { kind: "line" }>;
/** angolo in radianti dalla prima alla seconda linea, positivo in senso antiorario */
function turn(c: MConstraint, a: Line, b: Line): number {
  const t = (l: Line, f?: boolean) => Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x) + (f ? Math.PI : 0);
  return wrap(t(b, c.flipB) - t(a, c.flipA));
}

/** valore attuale di una quota, sempre positivo */
export function measured(s: Shape, c: MConstraint, r?: Reader): number {
  const a = entity(s, c.a, r)!, b = c.b === undefined ? null : entity(s, c.b, r)!;
  if (c.type === "radius") return a.kind === "circle" ? a.r : 0;
  if (c.type === "angle") return ((turn(c, a as Line, b as Line) * (c.sign ?? 1) * 180) / Math.PI + 360) % 360;
  if (!b) return a.kind === "line" ? len(a.a, a.b) : 0;
  if (c.axis) return Math.abs(center(b)[c.axis] - center(a)[c.axis]);
  if (a.kind === "line") return Math.abs(side(a.a, a.b, center(b)));
  if (b.kind === "line") return Math.abs(side(b.a, b.b, center(a)));
  return len(center(a), center(b));
}

/** errori di un vincolo, in mm (gli angoli sono riportati alla dimensione `S` dell'elemento) */
function residual(s: Shape, c: MConstraint, r: Reader, S: number): number[] {
  const a = entity(s, c.a, r), b = c.b === undefined ? null : entity(s, c.b, r), g = c.sign ?? 1;
  if (!a) return [];
  const v = c.value ?? 0;
  switch (c.type) {
    case "radius": return a.kind === "circle" ? [a.r - v] : [];
    case "distance": {
      if (!b) return a.kind === "line" ? [len(a.a, a.b) - v] : [];
      if (c.axis) return [g * (center(b)[c.axis] - center(a)[c.axis]) - v];
      if (a.kind === "line") return [g * side(a.a, a.b, center(b)) - v];
      if (b.kind === "line") return [g * side(b.a, b.b, center(a)) - v];
      return [len(center(a), center(b)) - v];
    }
    case "angle": return a.kind === "line" && b?.kind === "line" ? [wrap(g * turn(c, a, b) - (v * Math.PI) / 180) * S] : [];
    case "horizontal": case "vertical": {
      const k = c.type === "horizontal" ? "y" : "x", [p, q] = b ? [center(a), center(b)] : a.kind === "line" ? [a.a, a.b] : [a, a] as unknown as [XY, XY];
      return [q[k] - p[k]];
    }
    case "parallel": case "perpendicular": {
      if (a.kind !== "line" || b?.kind !== "line") return [];
      const t = turn(c, a, b);
      return [(c.type === "parallel" ? Math.sin(t) : Math.cos(t)) * S];
    }
    case "coincident": {
      if (!b || a.kind !== "point") return [];
      return b.kind === "point" ? [a.p.x - b.p.x, a.p.y - b.p.y] : b.kind === "line" ? [side(b.a, b.b, a.p)] : [len(a.p, b.c) - b.r];
    }
    case "tangent": {
      if (a.kind === "line" && b?.kind === "circle") return [g * side(a.a, a.b, b.c) - b.r];
      if (a.kind === "circle" && b?.kind === "circle") return [len(a.c, b.c) - (g > 0 ? a.r + b.r : Math.abs(a.r - b.r))];
      return [];
    }
    case "equal": {
      const m = (e: Entity | null) => (e?.kind === "line" ? len(e.a, e.b) : e?.kind === "circle" ? e.r : 0);
      return [m(a) - m(b)];
    }
    case "midpoint": {
      if (a.kind !== "point" || b?.kind !== "line") return [];
      const m = center(b);
      return [a.p.x - m.x, a.p.y - m.y];
    }
    case "symmetric": {
      const l = c.c === undefined ? null : entity(s, c.c, r);
      if (!b || l?.kind !== "line") return [];
      const p = center(a), q = center(b), L = len(l.a, l.b) || 1;
      return [side(l.a, l.b, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }), ((q.x - p.x) * (l.b.x - l.a.x) + (q.y - p.y) * (l.b.y - l.a.y)) / L];
    }
    case "fix": return a.kind === "point" && c.at ? [a.p.x - c.at[0], a.p.y - c.at[1]] : [];
  }
}

/** il vincolo è rispettato dalle posizioni attuali */
export function isMet(s: Shape, c: MConstraint): boolean { const k = setup(s); return Math.max(0, ...residual(s, c, k.read(k.x0), k.S).map(Math.abs)) < 1e-6 * k.S; }
/** interassi fissati dai denti: valgono come quote che non si possono togliere */
const meshes = (s: Shape) => (s.module ? s.points.slice(1).map((p, i) => ({ a: s.points[i]!.id, b: p.id, L: meshSpan(s.points[i] as { d: number }, p as { d: number }) })) : []);
function setup(s: Shape) {
  const ids = [...s.points, ...s.sketch.nodes], n = ids.length, pos = new Map(ids.map((p, i) => [p.id, i * 2])), rad = new Map(s.sketch.circles.map((c, i) => [c.id, 2 * n + i]));
  const x0 = Float64Array.from([...ids.flatMap((p) => [p.x, p.y]), ...s.sketch.circles.map((c) => c.r)]);
  const S = Math.max(1, ...ids.map((p) => Math.hypot(p.x, p.y)));
  const read = (x: Float64Array): Reader => ({ point: (id) => { const i = pos.get(id); return i === undefined ? undefined : { x: x[i]!, y: x[i + 1]! }; }, radius: (id) => x[rad.get(id)!]! });
  /** incognite da cui dipende un elemento */
  const deps = (ref: string | undefined): number[] => {
    if (ref === undefined || ref === "X" || ref === "Y") return [];
    const i = pos.get(ref);
    if (i !== undefined) return [i, i + 1];
    const l = s.sketch.lines.find((x) => x.id === ref) ?? s.slots.find((x) => x.id === ref);
    if (l) return [...deps(l.a), ...deps(l.b)];
    const c = s.sketch.circles.find((x) => x.id === ref);
    if (c) return [...deps(c.c), rad.get(ref)!];
    const a = s.sketch.arcs.find((x) => x.id === ref);
    return a ? [...deps(a.c), ...deps(a.a)] : [];
  };
  /** i due estremi di un arco alla stessa distanza dal centro */
  const even = (k: { a: string; b: string; c: string }): Block => ({ deps: [...deps(k.a), ...deps(k.b), ...deps(k.c)], f: (x) => { const r = read(x), c = r.point(k.c)!; return [len(r.point(k.a)!, c) - len(r.point(k.b)!, c)]; } });
  const blocks: Block[] = [...s.sketch.cons.map((c) => ({ deps: [...new Set([...deps(c.a), ...deps(c.b), ...deps(c.c)])], f: (x: Float64Array) => residual(s, c, read(x), S) })),
    ...meshes(s).map(({ a, b, L }) => ({ deps: [...deps(a), ...deps(b)], f: (x: Float64Array) => { const r = read(x); return [len(r.point(a)!, r.point(b)!) - L]; } })),
    ...s.slots.flatMap((k) => (k.c ? [even({ ...k, c: k.c })] : [])), ...s.sketch.arcs.map(even)];
  // l'origine di un elemento non si muove: è il suo primo punto
  const free = [...x0.keys()].filter((i) => s.world || i > 1);
  return { ids, pos, rad, x0, S, res: blockResidual(blocks), jac: (x: Float64Array) => blockJacobian(x, blocks, free), blocks, free, read };
}
const turnOf = (p: XY) => degrees(Math.atan2(p.y, p.x));
function write(s: Shape, x: Float64Array): Shape {
  const n = s.points.length, xy = (i: number) => ({ x: x[2 * i]!, y: x[2 * i + 1]! });
  return { ...s, points: s.points.map((p, i) => ({ ...p, ...xy(i) })),
    sketch: { ...s.sketch, ...(s.world ? {} : { turn: turnOf(xy(1)) }), nodes: s.sketch.nodes.map((p, i) => ({ ...p, ...xy(n + i) })), circles: s.sketch.circles.map((c, i) => ({ ...c, r: x[2 * (n + s.sketch.nodes.length) + i]! })) } };
}
/** forma accettabile: i primi due punti distinti, cerchi e linee non nulli */
const sane = (s: Shape) => { const r = reader(s), apart = (a: string, b: string) => len(r.point(a)!, r.point(b)!) > 1e-6; return (s.world || Math.hypot(s.points[1]!.x, s.points[1]!.y) > 1e-6) && s.sketch.circles.every((c) => c.r > 1e-6) && [...s.sketch.lines, ...s.slots].every((l) => apart(l.a, l.b)) && s.sketch.arcs.every((k) => apart(k.a, k.c) && apart(k.a, k.b)); };

/** rispetta tutte le quote e i vincoli spostando il meno possibile; `pins` sono i punti trascinati. L'elemento cambia inclinazione solo se serve */
export function solveShape(s: Shape, pins: ReadonlyMap<string, XY> = new Map()): Shape | null {
  // parte nuova: finché non ha due fori non c'è niente da risolvere
  if (!s.world && s.points.length < 2) return s;
  const k = setup(s), x = k.x0, held = new Set<number>();
  for (const [id, p] of pins) { const i = k.pos.get(id); if (i !== undefined) { if (s.world || i > 1) { x[i] = p.x; x[i + 1] = p.y; } held.add(i); held.add(i + 1); } else if (k.rad.has(id)) { x[k.rad.get(id)!] = Math.max(1e-3, p.x); held.add(k.rad.get(id)!); } }
  const tol = 1e-10 * Math.max(10, k.S), step = 0.3 * k.S;
  const rest = k.free.filter((i) => !held.has(i)), run = (blocks: Block[], free: number[]) => project(x, blockResidual(blocks), free, tol, step, (y) => blockJacobian(y, blocks, free));
  // il secondo punto resta sulla sua direzione, a meno che non sia lui a essere trascinato
  const aim = s.world || held.has(2) ? null : { x: x[2]!, y: x[3]! }, L = aim ? Math.hypot(aim.x, aim.y) || 1 : 1;
  const steady: Block[] | null = aim && [...k.blocks, { deps: [2, 3], f: (y) => [(aim.x * y[3]! - aim.y * y[2]!) / L] }];
  let out: Float64Array | null = null;
  for (const free of held.size ? [rest, k.free] : [k.free]) for (const blocks of steady ? [steady, k.blocks] : [k.blocks]) out ??= run(blocks, free);
  const r = out && write(s, out);
  return r && sane(r) ? r : null;
}

/** vincolo che dipende da come è girato l'elemento rispetto ai suoi assi */
const onAxes = (c: MConstraint) => c.type === "horizontal" || c.type === "vertical" || c.type === "fix" || !!c.axis || [c.a, c.b, c.c].some((r) => r === "X" || r === "Y");
/** ruota la forma attorno all'origine */
function turned(s: Shape, t: number): Shape {
  const cs = Math.cos(t), sn = Math.sin(t), r = <T extends XY>(p: T): T => ({ ...p, x: cs * p.x - sn * p.y, y: sn * p.x + cs * p.y });
  return { ...s, points: s.points.map(r), sketch: { ...s.sketch, nodes: s.sketch.nodes.map(r) } };
}
/** l'elemento può girare intero rispetto ai suoi assi senza violare quote e vincoli: la sua inclinazione non dice niente sulla forma */
export function canTurn(s: Shape): boolean {
  if (s.world || s.points.length < 2) return false;
  if (!s.sketch.cons.some(onAxes)) return true;
  // in una posizione qualsiasi: con i punti proprio sugli assi una rotazione piccola sembrerebbe sempre permessa
  const k = setup(turned(s, 0.7)), J = k.jac(k.x0), n = 2 * s.points.length;
  const cols = k.free.flatMap((i, j) => (i >= n ? [Float64Array.from(J, (r) => r[j]!)] : []));
  const spin = Float64Array.from(J, (r) => k.free.reduce((t, i, j) => (i >= n ? t : t + (r[j]! * (i % 2 ? k.x0[i - 1]! : -k.x0[i + 1]!)) / k.S), 0));
  // le geometrie di costruzione possono seguire i punti che girano?
  return rowBasis([...cols, spin]).length === rowBasis(cols).length;
}
/** `dof` non conta l'inclinazione di un elemento che può girare intero; `turns` dice se può */
export interface Freedom { dof: number; turns: boolean; /** elementi (punti, cerchi) con posizione e misura del tutto determinate */ fixed: Set<string> }
export function freedom(s: Shape): Freedom {
  const k = setup(s), J = k.jac(k.x0), turns = canTurn(s), p = k.x0;
  if (turns) { const L = Math.hypot(p[2]!, p[3]!) || 1; J.push(Float64Array.from(k.free, (i) => (i === 2 ? -p[3]! / L : i === 3 ? p[2]! / L : 0))); }
  const B = rowBasis(J), col = new Map(k.free.map((i, j) => [i, j]));
  const known = (i: number) => { const j = col.get(i); if (j === undefined) return true; let t = 0; for (const u of B) t += u[j]! ** 2; return t > 1 - 1e-6; };
  const fixed = new Set<string>();
  for (const p of k.ids) { const i = k.pos.get(p.id)!; if (known(i) && known(i + 1)) fixed.add(p.id); }
  for (const c of s.sketch.circles) if (known(k.rad.get(c.id)!) && fixed.has(c.c)) fixed.add(c.id);
  for (const a of s.sketch.arcs) if ([a.a, a.b, a.c].every((x) => fixed.has(x))) fixed.add(a.id);
  return { dof: k.free.length - B.length, turns, fixed };
}

const nextCon = (k: MSketch) => { let n = 1; while (k.cons.some((c) => c.id === `q${n}`)) n++; return `q${n}`; };
export type AddResult = { ok: true; shape: Shape; id: string } | { ok: false; why: "redundant" | "conflict" };

/** aggiunge una quota o un vincolo; rifiuta quelli già impliciti negli altri e quelli incompatibili */
export function addConstraint(s: Shape, c: Omit<MConstraint, "id">): AddResult {
  const id = nextCon(s.sketch), con: MConstraint = { ...c, id };
  const next: Shape = { ...s, sketch: { ...s.sketch, cons: [...s.sketch.cons, con] } };
  // anche fermare l'inclinazione conta come una misura in più
  const count = (x: Shape) => { const f = freedom(x); return f.dof + (f.turns ? 1 : 0); }, k = setup(next), met = Math.max(0, ...residual(next, con, k.read(k.x0), k.S).map(Math.abs)) < 1e-6 * k.S;
  if (met && count(next) === count(s)) return { ok: false, why: "redundant" };
  let out = solveShape(next);
  // da orizzontale a verticale non c'è una direzione in cui cominciare a girare: si parte da una posizione intermedia
  if (!out && !met && onAxes(con) && canTurn(s)) for (const t of [Math.PI / 4, -Math.PI / 4]) out ??= solveShape(turned(next, t));
  if (!out) return { ok: false, why: "conflict" };
  return { ok: true, shape: out, id };
}
/** quota nuova con il valore attuale; null se gli elementi scelti non si possono quotare così */
export function newDimension(s: Shape, a: string, b?: string, prefer: "auto" | "x" | "y" | "angle" = "auto"): Omit<MConstraint, "id"> | null {
  const A = entity(s, a), B = b === undefined ? null : entity(s, b);
  if (!A || (b !== undefined && !B)) return null;
  let c: Omit<MConstraint, "id">;
  if (!B) {
    if (A.kind === "point") return null;
    if (a === "X" || a === "Y") return null;
    c = { type: A.kind === "circle" ? "radius" : "distance", a };
  } else if (A.kind === "line" && B.kind === "line") {
    const probe: MConstraint = { id: "", type: "angle", a, b: b! }, t = turn(probe, A, B);
    if (prefer !== "angle" && Math.abs(Math.sin(t)) < 0.005) c = { type: "distance", a, b: b!, sign: side(A.a, A.b, center(B)) < 0 ? -1 : 1 };
    else {
      // con un estremo in comune l'angolo si misura dal vertice; altrimenti si prende quello minore di 90°
      const near = 1e-6 * Math.max(1, len(A.a, A.b)), pairs: [XY, XY, boolean, boolean][] = [[A.a, B.a, false, false], [A.b, B.a, true, false], [A.a, B.b, false, true], [A.b, B.b, true, true]];
      const v = pairs.find(([p, q]) => len(p, q) < near);
      const flips = v ? { ...(v[2] ? { flipA: true } : {}), ...(v[3] ? { flipB: true } : {}) } : Math.cos(t) < 0 ? { flipB: true } : {};
      c = { type: "angle", a, b: b!, ...flips };
      c.sign = turn({ ...c, id: "" }, A, B) < 0 ? -1 : 1;
    }
  } else if (A.kind === "line" || B.kind === "line") {
    const [l, p] = A.kind === "line" ? [A, B] : [B as Line, A];
    c = { type: "distance", a, b: b!, sign: side(l.a, l.b, center(p)) < 0 ? -1 : 1 };
  } else {
    c = { type: "distance", a, b: b! };
    if (prefer === "x" || prefer === "y") Object.assign(c, { axis: prefer, sign: center(B)[prefer] < center(A)[prefer] ? -1 : 1 });
  }
  c.value = measured(s, { ...c, id: "" });
  return c;
}
/** punti tra cui si disegna una quota lineare; per raggi e angoli il centro o il vertice */
export function dimAnchor(s: Shape, c: MConstraint): { a: XY; b: XY } | { vertex: XY; from: number; to: number } | { center: XY; r: number } | null {
  const A = entity(s, c.a), B = c.b === undefined ? null : entity(s, c.b);
  if (!A || (c.b !== undefined && !B)) return null;
  if (c.type === "radius") return A.kind === "circle" ? { center: A.c, r: A.r } : null;
  if (c.type === "angle") {
    if (A.kind !== "line" || B?.kind !== "line") return null;
    const ux = A.b.x - A.a.x, uy = A.b.y - A.a.y, wx = B.b.x - B.a.x, wy = B.b.y - B.a.y, d = ux * wy - uy * wx;
    const t = Math.abs(d) < 1e-9 * Math.hypot(ux, uy) * Math.hypot(wx, wy) ? 0 : ((B.a.x - A.a.x) * wy - (B.a.y - A.a.y) * wx) / d;
    const from = Math.atan2(uy, ux) + (c.flipA ? Math.PI : 0);
    return { vertex: { x: A.a.x + t * ux, y: A.a.y + t * uy }, from, to: from + ((c.sign ?? 1) * measured(s, c) * Math.PI) / 180 };
  }
  if (!B) return A.kind === "line" ? { a: A.a, b: A.b } : null;
  const foot = (l: Line, p: XY): XY => { const L = len(l.a, l.b) || 1, h = side(l.a, l.b, p); return { x: p.x + (h * (l.b.y - l.a.y)) / L, y: p.y - (h * (l.b.x - l.a.x)) / L }; };
  if (!c.axis && A.kind === "line") return { a: foot(A, center(B)), b: center(B) };
  if (!c.axis && B.kind === "line") return { a: center(A), b: foot(B, center(A)) };
  return { a: center(A), b: center(B) };
}
/** cambia il valore di una quota a piccoli passi, per restare nella stessa configurazione */
export function setValue(s: Shape, id: string, value: number): Shape | null {
  const c = s.sketch.cons.find((x) => x.id === id);
  if (!c) return null;
  const from = c.value ?? 0, N = 12;
  let out: Shape | null = s;
  for (let i = 1; i <= N && out; i++) {
    const v = i === N ? value : from + ((value - from) * i) / N;
    out = solveShape({ ...out, sketch: { ...out.sketch, cons: out.sketch.cons.map((x) => (x.id === id ? { ...x, value: v } : x)) } });
  }
  return out;
}
/** la forma cambiata sul foglio detta le quote; restituisce quante quote sono cambiate */
export function syncValues(s: Shape): number {
  let n = 0;
  for (const c of s.sketch.cons) if (isDim(c)) { const v = measured(s, c); if (Math.abs(v - (c.value ?? 0)) > 1e-6 * Math.max(1, v)) { c.value = v; n++; } }
  return n;
}
/** toglie elementi dallo schizzo con tutto quello che ne dipende */
export function removeFromShape(s: Shape, ids: ReadonlySet<string>): Shape {
  const n = structuredClone(s), gone = new Set(ids);
  for (const k of n.slots) if (gone.has(k.id) || gone.has(k.a) || gone.has(k.b)) for (const id of [k.id, k.a, k.b]) gone.add(id);
  for (const l of n.sketch.lines) if (gone.has(l.a) || gone.has(l.b)) gone.add(l.id);
  for (const c of n.sketch.circles) if (gone.has(c.c)) gone.add(c.id);
  for (const c of n.sketch.arcs) if (gone.has(c.a) || gone.has(c.b) || gone.has(c.c)) gone.add(c.id);
  n.slots = n.slots.filter((k) => !gone.has(k.id) && !(k.c && gone.has(k.c)));
  const ends = new Set(n.slots.flatMap((k) => [k.a, k.b])), lost = s.slots.filter((k) => !n.slots.some((x) => x.id === k.id)).flatMap((k) => [k.a, k.b]).filter((p) => !ends.has(p));
  n.points = n.points.filter((p) => !gone.has(p.id) && !lost.includes(p.id));
  const k = n.sketch;
  k.nodes = k.nodes.filter((x) => !gone.has(x.id)); k.lines = k.lines.filter((x) => !gone.has(x.id)); k.circles = k.circles.filter((x) => !gone.has(x.id)); k.arcs = k.arcs.filter((x) => !gone.has(x.id)); k.cons = k.cons.filter((x) => !gone.has(x.id));
  if (k.refs?.some((x) => gone.has(x.id))) { k.refs = k.refs.filter((x) => !gone.has(x.id)); if (!k.refs.length) delete k.refs; }
  pruneSketch(k, new Set([...n.points.map((p) => p.id), ...n.slots.filter((x) => !x.c).map((x) => x.id)]));
  return n;
}

// --- elementi vincolati sul foglio ---------------------------------------------------------
/** equazioni dello schizzo di un corpo, con la numerazione delle incognite: punti del corpo, nodi, raggi */
export function sketchSystem(s: Shape): { x0: Float64Array; res: (x: Float64Array) => number[] } { const k = setup(s); return { x0: k.x0, res: k.res }; }
/** il corpo è vincolato del tutto: quote e vincoli determinano la posizione di ogni suo punto */
export function isDefined(doc: MechDoc, link: string): boolean {
  const l = linkOf(doc, link);
  // con un contorno la forma è quella della parte
  if (l && hasOutline(l)) return true;
  if (!l?.sketch?.cons.length) return false;
  const s = shapeOf(doc, link), { fixed } = freedom(s);
  return s.points.every((p) => fixed.has(p.id));
}
/** misure che mancano per vincolare del tutto i punti del corpo; le geometrie di costruzione non contano */
export function missing(s: Shape): number {
  const { fixed, dof } = freedom(s);
  if (!dof || s.points.every((p) => fixed.has(p.id))) return 0;
  // i gradi di libertà dei soli punti: quelli che restano aggiungendo la posizione di ognuno
  const pinned: Shape = { ...s, sketch: { ...s.sketch, cons: [...s.sketch.cons, ...s.points.map((p, i): MConstraint => ({ id: `t${i}`, type: "fix", a: p.id, at: [p.x, p.y] }))] } };
  return dof - freedom(pinned).dof;
}
/** la forma disegnata rispetta quote e vincoli del corpo */
export function holds(doc: MechDoc, link: string): boolean {
  if (!linkOf(doc, link)?.sketch?.cons.length) return true;
  const k = setup(shapeOf(doc, link));
  return k.res(k.x0).every((r) => Math.abs(r) < 1e-6 * Math.max(10, k.S));
}
/** quote e vincoli tra i centri di una trasmissione, rispettati da dove sono adesso; la costruzione può seguire */
export function beltHolds(doc: MechDoc, b: MBelt): boolean {
  if (!b.sketch?.cons.length && !b.module) return true;
  const s = beltShape(doc, b), k = setup(s);
  if (k.res(k.x0).every((r) => Math.abs(r) < 1e-6 * Math.max(10, k.S))) return true;
  const f = follow(s);
  if (f) b.sketch = f.sketch;
  return !!f;
}
/**
 * Rimette a contatto le ruote dopo un cambio di denti o di modulo: ognuna si allontana dalla precedente nella direzione che aveva,
 * e poi si adatta a quote e vincoli. Con `still` prova prima dalle posizioni di adesso.
 */
export function meshShape(s: Shape, still = false): Shape | null {
  const n = structuredClone(s);
  tuneGears(n.module!, n.points as { d: number }[]);
  const away = structuredClone(n), bent = structuredClone(n);
  n.points.forEach((p, i) => {
    if (!i) return;
    const a = n.points[i - 1]!, L = len(a, p), k = meshSpan(a as { d: number }, p as { d: number }) / (L || 1), o = away.points[i - 1]!, w = away.points[i]!;
    w.x = o.x + (L ? p.x - a.x : 1) * k; w.y = o.y + (p.y - a.y) * k;
    // ruote allineate tra due centri fermi: da lì non c'è una direzione in cui spostarsi
    if (i % 2) { bent.points[i]!.x -= (p.y - a.y) * 0.3; bent.points[i]!.y += (p.x - a.x) * 0.3; }
  });
  for (const x of still ? [n, bent, away] : [away, n, bent]) { const r = solveShape(x); if (r) return r; }
  return null;
}
/** dopo una rotazione di 90° o uno specchio del foglio: `fn` è la trasformazione. Restituisce quanti vincoli non si possono portare con sé */
export function turnBelt(doc: MechDoc, b: MBelt, fn: (p: XY) => XY): number {
  if (!b.sketch) return 0;
  const k = b.sketch, swap = Math.abs(fn({ x: 1, y: 0 }).x) < 0.5, n = k.cons.length, axis = (r: string) => (r === "X" ? "Y" : r === "Y" ? "X" : r);
  k.nodes = k.nodes.map((p) => ({ ...p, ...fn(p) }));
  const all = k.cons.map((c): MConstraint => ({ ...c, ...(swap ? { a: axis(c.a), ...(c.b ? { b: axis(c.b) } : {}), ...(c.c ? { c: axis(c.c) } : {}), ...(c.axis ? { axis: c.axis === "x" ? "y" as const : "x" as const } : {}), ...(c.type === "horizontal" ? { type: "vertical" as const } : c.type === "vertical" ? { type: "horizontal" as const } : {}) } : {}), ...(c.off ? { off: Object.values(fn({ x: c.off[0], y: c.off[1] })) as [number, number] } : {}) }));
  const s = beltShape(doc, b), met = (c: MConstraint) => residual(s, c, reader(s), 1).every((r) => Math.abs(r) < 1e-6);
  k.cons = all.flatMap((c) => [c, { ...c, sign: -(c.sign ?? 1) as 1 | -1 }].find(met) ?? []);
  return n - k.cons.length;
}
/** porta nodi e raggi di costruzione a rispettare i vincoli senza muovere i punti del corpo; null se non basta */
export function follow(s: Shape): Shape | null {
  const k = setup(s), n = 2 * s.points.length, x = project(k.x0, k.res, k.free.filter((i) => i >= n), 1e-10 * Math.max(10, k.S), 0.3 * k.S), r = x && write(s, x);
  return r && sane(r) ? r : null;
}
/**
 * Misura tra due punti, da provare su una copia dello schizzo. Con `axis` è la posizione di `b` lungo (`x`) o di lato (`y`) alla retta
 * dai primi due punti dell'elemento, comunque sia inclinata: si prende da quella retta o dalla sua perpendicolare in `a`.
 */
function probe(s: Shape, a: string, b: string, axis?: "x" | "y"): { s: Shape; c: Omit<MConstraint, "id"> } {
  if (!axis) return { s, c: newDimension(s, a, b)! };
  const o = s.points[0]!, e = s.points[1]!, A = s.points.find((p) => p.id === a)!, k = structuredClone(s.sketch), L = len(o, e) || 1;
  k.lines.push({ id: "rBase", a: o.id, b: e.id });
  if (axis === "x") {
    k.nodes.push({ id: "nBase", x: A.x + (e.y - o.y), y: A.y - (e.x - o.x) });
    k.lines.push({ id: "rSide", a, b: "nBase" });
    k.cons.push({ id: "qSide", type: "perpendicular", a: "rBase", b: "rSide" }, { id: "qLong", type: "distance", a: "rSide", value: L });
  }
  const n = { ...s, sketch: k };
  return { s: n, c: newDimension(n, axis === "x" ? "rSide" : "rBase", b)! };
}
/** la distanza tra due punti (lungo la base dell'elemento o di lato, se indicato) è già determinata da quote e vincoli */
export const isSet = (s: Shape, a: string, b: string, axis?: "x" | "y") => { const p = probe(s, a, b, axis), r = addConstraint(p.s, p.c); return !r.ok && r.why === "redundant"; };
/** cambia una misura libera senza quotarla, rispettando quote e vincoli. Lungo la base o di lato il valore ha il segno */
export function resize(s: Shape, a: string, b: string, value: number, axis?: "x" | "y"): Shape | null {
  const p = probe(s, a, b, axis), r = addConstraint(p.s, p.c);
  if (!r.ok) return null;
  const e = s.points[1]!;
  // la base resta com'è, se le quote non chiedono altro
  const t = axis ? solveShape({ ...r.shape, sketch: { ...r.shape.sketch, cons: r.shape.sketch.cons.map((c) => (c.id === r.id ? { ...c, value: Math.abs(value), sign: value < 0 ? -1 : 1 } : c)) } }, new Map([[e.id, { x: e.x, y: e.y }]])) : setValue(r.shape, r.id, value);
  const own = <T extends { id: string }>(l: T[]) => l.filter((x) => x.id !== r.id && !/^(nBase|rBase|rSide|qSide|qLong)$/.test(x.id));
  return t && { ...t, sketch: { ...t.sketch, nodes: own(t.sketch.nodes), lines: own(t.sketch.lines), cons: own(t.sketch.cons) } };
}
/** aggiunge le quote che mancano perché la forma resti com'è: distanza tra i primi due punti, poi posizione di ogni altro */
export function defineAll(s: Shape): Shape {
  const o = s.points[0]!, e = s.points[1]!;
  const add = (c: Omit<MConstraint, "id">) => { const r = addConstraint(s, c); if (r.ok) s = r.shape; };
  const place = (p: { id: string } & XY) => { for (const axis of ["x", "y"] as const) {
    if (!freedom(s).turns && freedom(s).fixed.has(p.id)) break;
    add(Math.abs(p[axis]) < 1e-9 ? { type: axis === "y" ? "horizontal" : "vertical", a: o.id, b: p.id } : newDimension(s, o.id, p.id, axis)!);
  } };
  add(newDimension(s, o.id, e.id)!);
  if (s.points.every((p) => freedom(s).fixed.has(p.id))) return s;
  // gli altri punti si quotano rispetto agli assi: prima va fermata l'inclinazione
  if (Math.abs(e.y) < 1e-9 * Math.max(1, len(o, e))) add({ type: "horizontal", a: o.id, b: e.id }); else { s = { ...s, sketch: { ...s.sketch, cons: s.sketch.cons.filter((c) => !(c.type === "distance" && c.a === o.id && c.b === e.id && !c.axis)) } }; place(e); }
  for (const p of s.points.slice(2)) if (!freedom(s).fixed.has(p.id)) place(p);
  return s;
}
/**
 * Porta un file appena letto alle regole attuali, con le varianti. Fino alla 0.7 un elemento si bloccava, e le quote di uno
 * non bloccato potevano restare indietro: comanda la forma disegnata. Gli elementi bloccati ricevono le quote mancanti.
 * Fino alla 0.22 il secondo punto stava sempre sull'asse X: dove le quote ne dipendono diventa un vincolo, che si può togliere.
 */
export function upgradeSketches(doc: MechDoc): MechDoc {
  for (const v of doc.variants) upgradeSketches(v.doc);
  for (const l of doc.links) {
    const locked = l.locked;
    delete l.locked;
    if (l.sketch?.cons.length && !holds(doc, l.id)) {
      const s = shapeOf(doc, l.id);
      syncValues(s);
      let t = follow(s);
      if (!t) {
        // un vincolo che il disegno non rispetta più decade
        t = { ...s, sketch: { ...s.sketch, cons: [] } };
        for (const c of s.sketch.cons) t = follow({ ...t, sketch: { ...t.sketch, cons: [...t.sketch.cons, c] } }) ?? t;
      }
      l.sketch = t.sketch;
    }
    if (l.sketch && l.sketch.turn === undefined) {
      l.sketch.turn = 0;
      if (l.sketch.cons.length && !canTurn(shapeOf(doc, l.id))) l.sketch.cons.push({ id: nextCon(l.sketch), type: "horizontal", a: l.points[0]!, b: l.points[1]! });
    }
    if (locked && !isDefined(doc, l.id)) l.sketch = defineAll(shapeOf(doc, l.id)).sketch;
  }
  return doc;
}
