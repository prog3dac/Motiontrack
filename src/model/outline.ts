/** Contorno di un elemento: importato, disegnato nell'Editor o automatico da una larghezza. Da qui escono il disegno e la massa. */
import { edgesOf, hasOutline, isCamBody, type MechDoc, type MLink, type MRef, pointOf, slotsOf } from "./doc";
import { angle, addMoments, isInside, type Moments, momentsOf, outlineOf, polyMoments, tidy } from "./refs";
import { curves } from "./skeleton";
import { type SlotPath, slotPath } from "./slots";

interface XY { x: number; y: number }
/** densità dell'acciaio, kg/m³: vale se non se ne sceglie un'altra */
export const STEEL = 7850;

/** riferimento del contorno: origine nel primo punto dell'elemento, girato di `turn` radianti */
export function frameOf(doc: MechDoc, l: MLink): { o: XY; turn: number } {
  const o = pointOf(doc, l.points[0]!)!, b = pointOf(doc, l.points[1]!)!;
  return { o, turn: Math.atan2(b.y - o.y, b.x - o.x) - ((l.sketch?.turn ?? 0) * Math.PI) / 180 };
}
const made = new WeakMap<MLink, { key: string; refs: MRef[] }>();
/** linee e archi del contorno nel riferimento dell'elemento; null se non ne ha uno. Finché la forma non cambia l'elenco è lo stesso */
export function contourOf(doc: MechDoc, l: MLink): readonly MRef[] | null {
  const k = l.sketch, drawn = !!k && edgesOf(k).length > 0;
  if (!drawn && hasOutline(l)) return k!.refs!;
  if ((!drawn && !l.width) || l.points.length < 2 || isCamBody(doc, l)) return null;
  const { o, turn } = frameOf(doc, l), cs = Math.cos(turn), sn = Math.sin(turn);
  const local = (p: XY): XY => ({ x: tidy((p.x - o.x) * cs + (p.y - o.y) * sn), y: tidy((p.y - o.y) * cs - (p.x - o.x) * sn) });
  const pts = l.points.map((id) => ({ id, ...local(pointOf(doc, id)!) }));
  const bent = drawn ? [] : slotsOf(doc, l.id).filter((s) => s.c).map((s) => [s.a, s.b, s.c!].map((id) => pts.find((p) => p.id === id) ?? local(pointOf(doc, id)!)) as [XY, XY, XY]);
  const key = JSON.stringify(drawn ? [pts, k!.nodes, k!.lines, k!.circles, k!.arcs, k!.refs?.length ?? 0] : [pts, l.width, bent]), old = made.get(l);
  // le geometrie importate non cambiano mai sul posto: un elenco nuovo si riconosce dall'ultima
  if (old && old.key === key && (!drawn || !k!.refs || old.refs[k!.refs.length - 1] === k!.refs[k!.refs.length - 1])) return old.refs;
  let refs: MRef[];
  if (drawn) {
    const on = new Set(edgesOf(k!).map((x) => x.id)), c = curves({ ...k!, nodes: [...k!.nodes, ...pts] });
    refs = [...(k!.refs ?? []), ...c.lines.filter((x) => on.has(x.id)).map((x) => ({ id: x.id, l: [x.a.x, x.a.y, x.b.x, x.b.y] })), ...c.arcs.filter((x) => on.has(x.id)).map((x) => ({ id: x.id, a: [x.c.x, x.c.y, x.r, angle(x.from), x.sweep] }))];
  } else refs = rounded([...pts, ...bent.flatMap(([a, b, c]) => { const w = slotPath(a, b, c), n = Math.ceil(w.length / Math.max(1e-3, Math.hypot(a.x - c.x, a.y - c.y)) / (Math.PI / 36)); return Array.from({ length: n + 1 }, (_, i) => w.at((w.length * i) / n)); })], l.width! / 2);
  made.set(l, { key, refs });
  return refs;
}
/** tutto quello che sta entro `r` dal contorno convesso dei punti */
function rounded(pts: XY[], r: number): MRef[] {
  const h = hull(pts), out: MRef[] = [], dir = h.map((p, i) => { const q = h[(i + 1) % h.length]!; return Math.atan2(p.x - q.x, q.y - p.y); });
  h.forEach((p, i) => {
    const j = (i + 1) % h.length, q = h[j]!, t = dir[i]!, sweep = angle(dir[j]! - t), nx = r * Math.cos(t), ny = r * Math.sin(t);
    out.push({ id: `d${2 * i + 1}`, l: [p.x + nx, p.y + ny, q.x + nx, q.y + ny] });
    if (sweep > 1e-9 && sweep < 6.28) out.push({ id: `d${2 * i + 2}`, a: [q.x, q.y, r, angle(t), sweep] });
  });
  return out;
}
/** il pieno del contorno, tolte le asole che non sono già disegnate come vuoti; null se non c'è o non si chiude */
export function contourMoments(doc: MechDoc, l: MLink): Moments | null {
  const refs = contourOf(doc, l), full = refs && momentsOf(refs);
  if (!full) return null;
  const { o, turn } = frameOf(doc, l), cs = Math.cos(turn), sn = Math.sin(turn), at = (id: string): XY => { const p = pointOf(doc, id)!, x = p.x - o.x, y = p.y - o.y; return { x: x * cs + y * sn, y: y * cs - x * sn }; };
  const { polys } = outlineOf(refs), cuts = slotsOf(doc, l.id).map((s) => ({ w: slotPath(at(s.a), at(s.b), s.c ? at(s.c) : undefined), h: s.width / 2 })).filter(({ w }) => isInside(polys, w.at(w.length / 2)));
  return cuts.length ? addMoments([[full, 1], ...cuts.map(({ w, h }): [Moments, -1] => [polyMoments(slotEdge(w, h)), -1])]) : full;
}
/** bordo di un'asola, come poligono */
function slotEdge(w: SlotPath, h: number): XY[] {
  const L = w.length, n = w.arc ? 180 : 1, side = (k: number) => Array.from({ length: n + 1 }, (_, i) => w.at((L * i) / n, k * h));
  const cap = (s: number, k: number) => { const c = w.at(s), v = w.at(s, k * h), x = v.x - c.x, y = v.y - c.y; return Array.from({ length: 179 }, (_, i) => { const t = (-(i + 1) * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t); return { x: c.x + x * cs - y * sn, y: c.y + x * sn + y * cs }; }); };
  return [...side(1), ...cap(L, 1), ...side(-1).reverse(), ...cap(0, -1)];
}
/** massa calcolata da contorno, spessore e densità, in kg; null se manca qualcosa */
export function computedMass(doc: MechDoc, l: MLink): number | null {
  const c = l.thick ? contourMoments(doc, l) : null;
  return c && c.area * l.thick! * (l.density ?? STEEL) * 1e-9;
}
/** massa di un elemento, in kg: quella calcolata, o quella scritta */
export const bodyMass = (doc: MechDoc, l: MLink): number => computedMass(doc, l) ?? l.mass ?? 0;
/** contorno convesso, in senso antiorario */
export function hull(pts: { x: number; y: number }[]) {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: typeof s) => { const h: typeof s = []; for (const p of list) { while (h.length > 1) { const a = h[h.length - 2]!, b = h[h.length - 1]!; if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break; h.pop(); } h.push(p); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
}
