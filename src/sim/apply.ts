/** Riporta nel meccanismo la forma definita nell'editor di un elemento. */
import { keepMotors } from "../model/shafts";
import { degrees, isEmptySketch, linkOf, type MechDoc, pointOf, slotEnds } from "../model/doc";
import { slotPath } from "../model/slots";
import { withMeasure } from "./cycle";
import { settle, shapeChange } from "./settle";
import { holds, isDefined, type Shape, type XY } from "./sketch";

export interface Applied { doc: MechDoc; /** altre aste che hanno cambiato misura perché il meccanismo si chiudesse */ adapted: string[] }
/** rimette nel meccanismo la forma definita nello schizzo, senza girare l'elemento sul foglio se cambia solo la sua inclinazione; null se gli altri elementi non lo permettono */
export function applyShape(doc: MechDoc, link: string, s: Shape): Applied | null {
  const d = structuredClone(doc), l = linkOf(d, link)!, old = [...l.points];
  const o = pointOf(d, old[0]!)!, e = pointOf(d, old[1]!)!, turn = Math.atan2(s.points[1]!.y, s.points[1]!.x), th = Math.atan2(e.y - o.y, e.x - o.x) - turn, cs = Math.cos(th), sn = Math.sin(th);
  const world = (p: XY, a: XY = o) => ({ x: a.x + cs * p.x - sn * p.y, y: a.y + sn * p.x + cs * p.y });
  for (const p of s.points) {
    const q = pointOf(d, p.id);
    if (!q) d.points.push({ id: p.id, name: p.name, ...world(p), kind: "free", trace: false }); else q.name = p.name;
  }
  l.points = s.points.map((p) => p.id);
  const lost = old.filter((id) => !l.points.includes(id));
  d.points = d.points.filter((p) => !lost.includes(p.id) || p.kind === "ground" || d.links.some((x) => x.points.includes(p.id)) || d.cylinders.some((c) => c.a === p.id || c.b === p.id) || d.cams.some((c) => c.pivot === p.id || c.point === p.id));
  d.slots = [...d.slots.filter((x) => x.link !== link), ...structuredClone(s.slots)];
  const kept = new Set(d.slots.map((x) => x.id)), pts = new Set(d.points.map((p) => p.id)), ends = slotEnds(d);
  d.guides = d.guides.filter((g) => pts.has(g.point) && (g.on.type !== "slot" || kept.has(g.on.slot)) && (g.on.type !== "link" || g.on.link !== link || (l.points.includes(g.on.a) && l.points.includes(g.on.b))) && !ends.has(g.point));
  keepMotors(d);
  d.motors = d.motors.filter((m) => m.link !== link || l.points.includes(m.pivot));
  d.loads = d.loads.filter((x) => pts.has(x.point));
  const k = { ...structuredClone(s.sketch), turn: degrees(turn) };
  if (!isEmptySketch(k)) l.sketch = k; else delete l.sketch;

  const fits = (x: MechDoc) => x.guides.every((g) => {
    if (g.on.type !== "slot") return true;
    const w = x.slots.find((y) => y.id === (g.on as { slot: string }).slot)!, p = (id: string) => pointOf(x, id)!, path = slotPath(p(w.a), p(w.b), w.c ? p(w.c) : undefined), t = path.along(p(g.point));
    return t > -1e-6 && t < path.length + 1e-6;
  });
  const q = withMeasure(d, { link, shape: new Map(s.points.map((p) => [p.id, p])) });
  if (q) {
    const out = structuredClone(d);
    out.points.forEach((p, i) => { if (p.kind !== "ground") { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; } });
    if (fits(out)) return { doc: out, adapted: [] };
  }
  // non si chiude: l'elemento prende la forma voluta dov'è, e le altre aste si adattano per quanto le loro quote lo permettono
  const anchor = s.points.find((p) => pointOf(d, p.id)!.kind === "ground") ?? s.points[0]!, A = pointOf(d, anchor.id)!, ref = { x: A.x, y: A.y }, off = world(anchor, { x: 0, y: 0 });
  const out = structuredClone(d);
  for (const p of s.points) { const w = world(p, { x: ref.x - off.x, y: ref.y - off.y }), t = pointOf(out, p.id)!; if (t.locked && Math.hypot(t.x - w.x, t.y - w.y) > 1e-6) return null; t.x = w.x; t.y = w.y; }
  // le forme da conservare sono quelle di prima, tranne quella appena definita
  const shapes = structuredClone(d);
  for (const p of s.points) Object.assign(pointOf(shapes, p.id)!, { x: pointOf(out, p.id)!.x, y: pointOf(out, p.id)!.y });
  if (!settle({ ...d, links: d.links.filter((x) => x.id !== link) }, out, new Set(l.points))) return null;
  if (shapeChange(shapes, out, link) > 1e-5 || out.links.some((x) => x.id !== link && (!holds(out, x.id) || (isDefined(d, x.id) && shapeChange(d, out, x.id) > 1e-5)))) return null;
  return { doc: out, adapted: out.links.filter((x) => x.id !== link && shapeChange(doc, out, x.id) > 1e-4).map((x) => x.id) };
}
