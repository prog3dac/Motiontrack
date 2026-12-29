/** Taglio di una linea, di un arco o di una circonferenza tra i due incroci più vicini al punto indicato. */
import { type MConstraint, pruneSketch } from "../model/doc";
import { parts } from "../model/refs";
import { curves, onArc, type SkelArc, type SkelLine } from "../model/skeleton";
import { freeId, rule } from "./figures";
import { isMet, type Shape, solveShape, type XY } from "./sketch";

export interface Cut {
  /** schizzo senza il tratto, ancora da legare con `ties` */
  shape: Shape;
  /** tratto che sparisce */
  piece: { a: XY; b: XY } | SkelArc;
  /** quote e vincoli che non hanno più senso e vanno via con il tratto */
  lost: MConstraint[];
  /** punti nuovi e geometrie su cui restano */
  ties: [node: string, on: string][];
  /** vincoli di uguaglianza da ricucire tra le geometrie rimaste */
  equal: [string, string][];
}
const TAU = 2 * Math.PI, turn = (t: number) => ((t % TAU) + TAU) % TAU;
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** punti in comune tra due geometrie; una tangente ne dà uno. `e` è lo scarto ammesso, in mm */
function meet(a: SkelLine | SkelArc, b: SkelLine | SkelArc, e: number): XY[] {
  const line = (x: SkelLine | SkelArc): x is SkelLine => "a" in x;
  // un estremo che arriva sull'altra geometria con uno scarto di calcolo la tocca
  const holds = (c: SkelLine | SkelArc, p: XY) => {
    if (!line(c)) return c.sweep >= TAU - 1e-9 || turn(Math.atan2(p.y - c.c.y, p.x - c.c.x) - c.from) <= c.sweep || dist(p, onArc(c, c.from)) < e || dist(p, onArc(c, c.from + c.sweep)) < e;
    const L = dist(c.a, c.b), t = ((p.x - c.a.x) * (c.b.x - c.a.x) + (p.y - c.a.y) * (c.b.y - c.a.y)) / (L || 1);
    return t > -e && t < L + e;
  };
  let out: XY[] = [];
  if (line(a) && line(b)) {
    const ux = a.b.x - a.a.x, uy = a.b.y - a.a.y, wx = b.b.x - b.a.x, wy = b.b.y - b.a.y, d = ux * wy - uy * wx;
    if (Math.abs(d) < 1e-9 * Math.hypot(ux, uy) * Math.hypot(wx, wy)) return [];
    const t = ((b.a.x - a.a.x) * wy - (b.a.y - a.a.y) * wx) / d;
    out = [{ x: a.a.x + t * ux, y: a.a.y + t * uy }];
  } else if (line(a) || line(b)) {
    const l = (line(a) ? a : b) as SkelLine, c = (line(a) ? b : a) as SkelArc, L = dist(l.a, l.b);
    if (!L) return [];
    const ux = (l.b.x - l.a.x) / L, uy = (l.b.y - l.a.y) / L, h = (c.c.x - l.a.x) * ux + (c.c.y - l.a.y) * uy, far = Math.abs((c.c.x - l.a.x) * uy - (c.c.y - l.a.y) * ux);
    if (far > c.r + e) return [];
    const w = far > c.r - e ? 0 : Math.sqrt(c.r * c.r - far * far);
    out = (w ? [h - w, h + w] : [h]).map((t) => ({ x: l.a.x + t * ux, y: l.a.y + t * uy }));
  } else {
    const dx = b.c.x - a.c.x, dy = b.c.y - a.c.y, d = Math.hypot(dx, dy);
    if (d < e || d > a.r + b.r + e || d < Math.abs(a.r - b.r) - e) return [];
    const touch = d > a.r + b.r - e || d < Math.abs(a.r - b.r) + e, h = (d * d + a.r * a.r - b.r * b.r) / (2 * d), w = touch ? 0 : Math.sqrt(Math.max(0, a.r * a.r - h * h));
    out = (w ? [w, -w] : [0]).map((g) => ({ x: a.c.x + (dx * h - g * dy) / d, y: a.c.y + (dy * h + g * dx) / d }));
  }
  return out.filter((p) => holds(a, p) && holds(b, p));
}

/** Cosa succede tagliando `id` vicino a `w`. Una stringa dice perché non si può. Non risolve niente: va bene anche a ogni movimento del puntatore */
export function cutAt(s: Shape, id: string, w: XY): Cut | string {
  const k = s.sketch, all = [...k.nodes, ...s.points], c = curves({ ...k, nodes: all }), me = [...c.lines, ...c.arcs].find((x) => x.id === id);
  if (!me) return "Qui non c'è niente da tagliare";
  const e = 1e-6 * Math.max(1, ...all.map((p) => Math.hypot(p.x, p.y)), ...c.arcs.map((a) => a.r));
  const isLine = "a" in me, whole = !isLine && me.sweep >= TAU - 1e-9;
  // posizione lungo la geometria, in mm dall'inizio
  const long = isLine ? dist(me.a, me.b) : me.r * me.sweep;
  const along = (p: XY) => isLine ? ((p.x - me.a.x) * (me.b.x - me.a.x) + (p.y - me.a.y) * (me.b.y - me.a.y)) / (long || 1) : me.r * turn(Math.atan2(p.y - me.c.y, p.x - me.c.x) - me.from);
  const others: (SkelLine | SkelArc)[] = [...c.lines, ...c.arcs].filter((x) => x.id !== id);
  for (const r of k.refs ?? []) { const p = parts(r); others.push(...p.lines.map((l) => ({ id: "", ...l, aux: false })), ...p.arcs.map((a) => ({ id: "", ...a, aux: false }))); }
  const stops: { p: XY; t: number; on: Set<string> }[] = [];
  for (const o of others) for (const p of meet(me, o, e)) {
    const t = along(p);
    if (!whole && (t < 2 * e || t > long - 2 * e)) continue;
    const old = stops.find((x) => dist(x.p, p) < 2 * e);
    if (old) { if (o.id) old.on.add(o.id); } else stops.push({ p, t, on: new Set(o.id ? [o.id] : []) });
  }
  stops.sort((a, b) => a.t - b.t);
  if (!stops.length) return "Non incrocia nessun'altra geometria: per toglierla tutta usa Elimina";
  if (whole && stops.length < 2) return "Per tagliare un cerchio servono almeno due incroci";
  let at = along(w);
  // oltre gli estremi di un arco conta quello più vicino
  if (!isLine && !whole && at > long) at = at - long < (me.r * TAU - long) / 2 ? long : 0;
  let lo = [...stops].reverse().find((x) => x.t <= at), hi = stops.find((x) => x.t > at);
  if (whole) { lo ??= stops[stops.length - 1]!; hi ??= stops[0]!; }

  const n = structuredClone(s), q = n.sketch, ties: [string, string][] = [];
  const node = (x: { p: XY; on: Set<string> }) => {
    // un punto che c'è già chiude il contorno senza doppioni
    const ends = new Set([...x.on].flatMap((o) => { const g = [...q.lines, ...q.arcs].find((y) => y.id === o); return g ? [g.a, g.b] : []; })), near = [...n.points, ...q.nodes].filter((y) => dist(y, x.p) < 4 * e), old = near.find((y) => ends.has(y.id)) ?? near[0];
    const name = old?.id ?? freeId("n", q.nodes);
    if (!old) q.nodes.push({ id: name, ...x.p });
    for (const o of x.on) { const g = [...q.lines, ...q.arcs].find((y) => y.id === o); if (!g || (g.a !== name && g.b !== name)) ties.push([name, o]); }
    return name;
  };
  const L = lo && node(lo), H = hi && node(hi);
  let kept = id;
  if (whole) {
    const old = q.circles.find((x) => x.id === id)!;
    kept = freeId("a", q.arcs);
    const { r: _, id: __, ...same } = old;
    q.arcs.push({ ...same, id: kept, a: H!, b: L! });
    q.circles = q.circles.filter((x) => x !== old);
    for (const x of q.cons) for (const f of ["a", "b", "c"] as const) if (x[f] === id) x[f] = kept;
  } else {
    const list: { id: string; a: string; b: string }[] = isLine ? q.lines : q.arcs, g = list.find((x) => x.id === id)!, end = g.b;
    if (L && H) {
      const more = freeId(isLine ? "r" : "a", list);
      list.push({ ...g, id: more, a: H, b: end });
      g.b = L;
      // i due pezzi restano sulla stessa retta, o sulla stessa circonferenza
      ties.push([H, id], [end, id]);
    } else if (L) g.b = L; else g.a = H!;
  }
  const g = [...q.lines, ...q.arcs].find((x) => x.id === kept)!, partners: string[] = [];
  q.cons = q.cons.filter((x) => {
    const on = x.a === kept || x.b === kept;
    // un estremo sta già sulla sua geometria
    if (x.type === "coincident" && on && [g.a, g.b].some((p) => p === x.a || p === x.b)) return false;
    // la lunghezza di una linea è cambiata, e con lei il punto medio
    if (!isLine || !on) return true;
    if (x.type === "equal") { partners.push(x.a === kept ? x.b! : x.a); return false; }
    return x.type !== "midpoint" && !(x.type === "distance" && x.b === undefined);
  });
  pruneSketch(q, new Set([...n.points.map((p) => p.id), ...n.slots.filter((x) => !x.c).map((x) => x.id)]));
  // altre misure prese dal centro della linea, che si è spostato
  if (isLine) q.cons = q.cons.filter((x) => ![x.a, x.b, x.c].includes(kept) || isMet(n, x));
  const left = new Set(q.cons.map((x) => x.id)), moot = (x: MConstraint) => x.type === "coincident" && [x.a, x.b].includes(id);
  const lost = k.cons.filter((x) => !left.has(x.id) && !moot(x));
  const from = lo ? lo.t : 0, to = hi ? hi.t : long;
  const piece = isLine ? { a: lo?.p ?? me.a, b: hi?.p ?? me.b } : { ...me, from: me.from + from / me.r, sweep: turn((to - from) / me.r) };
  return { shape: n, piece, lost, ties, equal: partners.slice(1).map((p, i) => [partners[i]!, p]) };
}
/** lega i punti nuovi alle geometrie su cui stanno; null se le quote non si possono rispettare */
export function applyCut(c: Cut): Shape | null {
  let s = solveShape(c.shape);
  if (!s) return null;
  for (const [a, b] of c.equal) s = rule(s, "equal", a, b);
  for (const [a, b] of c.ties) s = rule(s, "coincident", a, b);
  return s;
}
