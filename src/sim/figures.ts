/** Figure degli schizzi: punti, linee, circonferenze, archi, rettangoli e poligoni con i vincoli che le tengono in forma. */
import type { ConstraintType, MConstraint, MSketch } from "../model/doc";
import { isFull, keyPoints } from "../model/refs";
import { addConstraint, type Shape, solveShape, type XY } from "./sketch";

/** posizione scelta con un clic: un punto che c'è già, o un punto nuovo che sta su altre geometrie */
export interface Anchor { ref?: string; p: XY; on: string[] }
export interface Made { shape: Shape; id: string; /** nodo finale, per continuare una polilinea */ end?: string }

export const freeId = (prefix: string, used: { id: string }[]) => { let n = 1; while (used.some((x) => x.id === prefix + n)) n++; return prefix + n; };
/** aggiunge un vincolo se è compatibile e non già implicito; altrimenti lascia lo schizzo com'è */
export function rule(s: Shape, type: ConstraintType, a: string, b?: string): Shape { const r = addConstraint(s, { type, a, ...(b ? { b } : {}) }); return r.ok ? r.shape : s; }
const at = (s: Shape, id: string): XY => [...s.points, ...s.sketch.nodes].find((p) => p.id === id)!;
const patch = (s: Shape, k: Partial<MSketch>): Shape => ({ ...s, sketch: { ...s.sketch, ...k } });

export function node(s: Shape, a: Anchor): { s: Shape; id: string } {
  if (a.ref) return { s, id: a.ref };
  const id = freeId("n", s.sketch.nodes);
  let n = patch(s, { nodes: [...s.sketch.nodes, { id, x: a.p.x, y: a.p.y }] });
  for (const b of a.on) n = rule(n, "coincident", id, b);
  return { s: n, id };
}
/** punto disegnato per sé */
export function mark(s: Shape, a: Anchor): Made {
  const N = node(s, a);
  return { shape: patch(N.s, { nodes: N.s.sketch.nodes.map((n) => (n.id === N.id ? { ...n, mark: true } : n)) }), id: N.id };
}
/** null se la linea c'è già o gli estremi coincidono. `level`: tiene orizzontale o verticale una linea disegnata così */
export function line(s: Shape, from: Anchor, to: Anchor, aux = false, level = true): Made | null {
  const A = node(s, from), B = node(A.s, to);
  if (A.id === B.id || s.sketch.lines.some((l) => (l.a === A.id && l.b === B.id) || (l.a === B.id && l.b === A.id))) return null;
  const id = freeId("r", B.s.sketch.lines), dx = Math.abs(to.p.x - from.p.x), dy = Math.abs(to.p.y - from.p.y);
  let n = patch(B.s, { lines: [...B.s.sketch.lines, { id, a: A.id, b: B.id, ...(aux ? { aux } : {}) }] });
  if (level && !to.ref) { if (dy < 1e-6 * dx) n = rule(n, "horizontal", id); else if (dx < 1e-6 * dy) n = rule(n, "vertical", id); }
  return { shape: n, id, end: B.id };
}
export function circle(s: Shape, center: Anchor, rim: Anchor, aux = false): Made | null {
  const C = node(s, center), id = freeId("k", C.s.sketch.circles), r = Math.hypot(center.p.x - rim.p.x, center.p.y - rim.p.y);
  if (r < 1e-6) return null;
  const n = patch(C.s, { circles: [...C.s.sketch.circles, { id, c: C.id, r, ...(aux ? { aux } : {}) }] });
  return { shape: rim.ref ? rule(n, "coincident", rim.ref, id) : n, id };
}
/** centro della circonferenza per tre punti, null se sono allineati */
export function circumcenter(a: XY, b: XY, c: XY): XY | null {
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, d = 2 * (bx * cy - by * cx), p = bx * bx + by * by, q = cx * cx + cy * cy;
  return Math.abs(d) < 1e-4 * Math.max(p, q) ? null : { x: a.x + (cy * p - by * q) / d, y: a.y + (bx * q - cx * p) / d };
}
/** arco tra due estremi, passando per un terzo punto */
export function arc(s: Shape, from: Anchor, to: Anchor, via: Anchor, aux = false): Made | null {
  if (!circumcenter(from.p, to.p, via.p)) return null;
  const A = node(s, from), B = node(A.s, to), a = at(B.s, A.id), b = at(B.s, B.id), c = circumcenter(a, b, via.p);
  if (!c || A.id === B.id) return null;
  const C = freeId("n", B.s.sketch.nodes), id = freeId("a", B.s.sketch.arcs);
  // il verso antiorario deve passare dal terzo punto, che sta a destra della corda
  const right = (b.x - a.x) * (via.p.y - a.y) - (b.y - a.y) * (via.p.x - a.x) < 0;
  const n = patch(B.s, { nodes: [...B.s.sketch.nodes, { id: C, ...c }], arcs: [...B.s.sketch.arcs, { id, c: C, a: right ? A.id : B.id, b: right ? B.id : A.id, ...(aux ? { aux } : {}) }] });
  return { shape: via.ref ? rule(n, "coincident", via.ref, id) : n, id };
}
type NewCon = Omit<MConstraint, "id">;
/** vincoli indipendenti per costruzione: si aggiungono insieme, senza provarli uno a uno */
function bind(s: Shape, cons: NewCon[]): Shape | null {
  const all = [...s.sketch.cons];
  for (const c of cons) all.push({ ...c, id: freeId("q", all) });
  return solveShape(patch(s, { cons: all }));
}
/** rettangolo da due angoli opposti, con i lati orizzontali e verticali */
export function rectangle(s: Shape, from: Anchor, to: Anchor): Made | null {
  if (Math.abs(from.p.x - to.p.x) < 1e-6 || Math.abs(from.p.y - to.p.y) < 1e-6) return null;
  const A = node(s, from), C = node(A.s, to), a = at(C.s, A.id), c = at(C.s, C.id), nodes = [...C.s.sketch.nodes], lines = [...C.s.sketch.lines];
  const add = (x: number, y: number) => { const id = freeId("n", nodes); nodes.push({ id, x, y }); return id; }, B = add(c.x, a.y), D = add(a.x, c.y), v = [A.id, B, C.id, D];
  const cons = v.map((p, i): NewCon => { const id = freeId("r", lines); lines.push({ id, a: p, b: v[(i + 1) % 4]! }); return { type: i % 2 ? "vertical" : "horizontal", a: id }; });
  const n = bind(patch(C.s, { nodes, lines }), cons);
  return n && { shape: n, id: cons[0]!.a };
}
/** poligono regolare: vertici su una circonferenza di costruzione e lati uguali */
export function polygon(s: Shape, center: Anchor, vertex: Anchor, sides: number): Made | null {
  if (Math.hypot(center.p.x - vertex.p.x, center.p.y - vertex.p.y) < 1e-6) return null;
  const C = node(s, center), V = node(C.s, vertex), c = at(V.s, C.id), p = at(V.s, V.id), r = Math.hypot(p.x - c.x, p.y - c.y), t = Math.atan2(p.y - c.y, p.x - c.x);
  if (C.id === V.id || r < 1e-6) return null;
  const nodes = [...V.s.sketch.nodes], lines = [...V.s.sketch.lines], k = freeId("k", V.s.sketch.circles), v = [V.id];
  for (let i = 1; i < sides; i++) { const id = freeId("n", nodes), u = t + (2 * Math.PI * i) / sides; nodes.push({ id, x: c.x + r * Math.cos(u), y: c.y + r * Math.sin(u) }); v.push(id); }
  const edges = v.map((q, i) => { const id = freeId("r", lines); lines.push({ id, a: q, b: v[(i + 1) % sides]! }); return id; });
  const n = bind(patch(V.s, { nodes, lines, circles: [...V.s.sketch.circles, { id: k, c: C.id, r, aux: true }] }),
    [...v.map((q): NewCon => ({ type: "coincident", a: q, b: k })), ...edges.slice(1).map((e, i): NewCon => ({ type: "equal", a: edges[i]!, b: e }))]);
  return n && { shape: n, id: edges[0]! };
}

/** quante geometrie può avere uno schizzo quotabile prima che il calcolo delle quote rallenti il disegno */
export const MAX_SOLVED = 300;
/** geometrie importate rese quotabili: gli estremi che si toccano diventano un punto solo, senza altri vincoli. Le curve per punti restano riferimenti */
export function convertRefs(s: Shape, ids: ReadonlySet<string>): { shape: Shape; made: string[]; curves: number } {
  const n = structuredClone(s), k = n.sketch, made: string[] = [], done = new Set<string>();
  let curves = 0;
  const point = (p: XY) => {
    const old = k.nodes.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 3e-5);
    if (old) return old.id;
    const id = freeId("n", k.nodes);
    k.nodes.push({ id, x: p.x, y: p.y });
    return id;
  };
  for (const r of k.refs ?? []) {
    if (!ids.has(r.id)) continue;
    if ("p" in r) { curves++; continue; }
    done.add(r.id);
    const [p, q, e] = keyPoints(r) as [XY, XY, XY];
    if ("x" in r) { const id = point(p); k.nodes.find((x) => x.id === id)!.mark = true; made.push(id); }
    else if ("l" in r) {
      const a = point(p), b = point(q);
      if (a === b || k.lines.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) continue;
      const id = freeId("r", k.lines); k.lines.push({ id, a, b }); made.push(id);
    } else if (isFull(r.a)) { const id = freeId("k", k.circles); k.circles.push({ id, c: point(p), r: r.a[2]! }); made.push(id); }
    else {
      const c = point(p), a = point(q), b = point(e);
      if (new Set([a, b, c]).size < 3) { done.delete(r.id); curves++; continue; }
      const id = freeId("a", k.arcs); k.arcs.push({ id, c, a, b }); made.push(id);
    }
  }
  k.refs = k.refs?.filter((r) => !done.has(r.id));
  if (!k.refs?.length) delete k.refs;
  return { shape: n, made, curves };
}
