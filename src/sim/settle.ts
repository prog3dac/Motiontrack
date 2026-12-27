/**
 * Sistema il disegno dopo che si sono spostati dei punti: gli elementi bloccati e quelli con asole restano rigidi,
 * i perni restano nelle asole e i corsoi sulla loro guida. Le altre aste si adattano.
 */
import { corePoints, type MechDoc, guideLink, linkOf, pointOf, slotOf, slotsOf } from "../model/doc";
import { slotPath } from "../model/slots";
import { project } from "./project";
import { basePair, localOf } from "./system";

/** `before` dà le forme da conservare, `moved` i punti spostati apposta. Falso se non si può: `doc` allora non cambia */
export function settle(before: MechDoc, doc: MechDoc, moved: ReadonlySet<string>): boolean {
  const known = (id: string) => pointOf(before, id) !== undefined;
  const index = new Map(doc.points.map((p, i) => [p.id, i * 2])), at = (id: string) => index.get(id)!;
  const x0 = new Float64Array(doc.points.length * 2);
  doc.points.forEach((p, i) => { x0[2 * i] = p.x; x0[2 * i + 1] = p.y; });
  const held = new Set(moved);

  // nelle aste semplici non bloccate l'asola segue l'asse dell'asta, alla stessa distanza dalla cerniera rimasta ferma
  for (const l of doc.links) {
    const slots = slotsOf(doc, l.id), core = corePoints(doc, l), was = linkOf(before, l.id);
    if (l.locked || !slots.length || core.length !== 2 || !was || !core.every(known)) continue;
    const still = core.find((p) => !moved.has(p)) ?? core[0]!, far = core.find((p) => p !== still)!;
    if (!core.some((p) => moved.has(p))) {
      // spostando un estremo dell'asola si resta sull'asse, se ci stava
      for (const s of slots) if (!s.c) for (const id of [s.a, s.b]) if (moved.has(id) && known(id)) {
        const [A, B, P, O] = [still, far, id, id].map((p, i) => pointOf(i === 3 ? before : doc, p)!) as unknown as [Pt, Pt, Pt, Pt], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        const ux = (B.x - A.x) / L, uy = (B.y - A.y) / L;
        if (Math.abs((O.x - A.x) * uy - (O.y - A.y) * ux) > 1e-6 * L) continue;
        const u = (P.x - A.x) * ux + (P.y - A.y) * uy;
        x0[at(id)] = A.x + u * ux; x0[at(id) + 1] = A.y + u * uy;
      }
      continue;
    }
    const a0 = pointOf(before, still)!, b0 = pointOf(before, far)!, a1 = pointOf(doc, still)!, b1 = pointOf(doc, far)!;
    const t = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x), c = Math.cos(t), s = Math.sin(t);
    for (const id of slots.flatMap((k) => [k.a, k.b])) if (!moved.has(id) && known(id)) {
      const p = pointOf(before, id)!, dx = p.x - a0.x, dy = p.y - a0.y;
      x0[at(id)] = a1.x + c * dx - s * dy; x0[at(id) + 1] = a1.y + s * dx + c * dy;
      held.add(id);
    }
  }

  // asole ad arco: spostando un estremo o il centro, l'altro estremo si porta sullo stesso raggio
  for (const s of doc.slots) if (s.c && !linkOf(doc, s.link)!.locked && [s.a, s.b, s.c].some((p) => moved.has(p)) && ![s.a, s.b, s.c].every((p) => moved.has(p))) {
    const lead = moved.has(s.b) && !moved.has(s.a) ? s.b : s.a, other = lead === s.a ? s.b : s.a, c = at(s.c), i = at(lead), j = at(other);
    const R = Math.hypot(x0[i]! - x0[c]!, x0[i + 1]! - x0[c + 1]!), r = Math.hypot(x0[j]! - x0[c]!, x0[j + 1]! - x0[c + 1]!);
    if (r > 1e-9) { x0[j] = x0[c]! + ((x0[j]! - x0[c]!) * R) / r; x0[j + 1] = x0[c + 1]! + ((x0[j + 1]! - x0[c + 1]!) * R) / r; }
    held.add(other);
  }

  type Residual = (x: Float64Array) => number[];
  const rows: Residual[] = [];
  /** corpi spostati per intero: sono già rigidi, servono solo se la posizione voluta non è possibile */
  const whole: Residual[] = [];
  for (const l of doc.links) {
    const same = linkOf(before, l.id)?.points.every((p) => l.points.includes(p)) && l.points.every(known);
    const mine = l.points.filter((p) => held.has(p)).length;
    if (!same || !(l.locked || (slotsOf(doc, l.id).length && !mine))) continue;
    const into = mine === l.points.length ? whole : rows;
    const src = { ...before, links: before.links.map((k) => (k.id === l.id ? { ...k, points: l.points } : k)) };
    const [ia, ib] = basePair(src, l.id), a = at(ia), b = at(ib), A = pointOf(before, ia)!, B = pointOf(before, ib)!, L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < 1e-9) continue;
    into.push((x) => [Math.hypot(x[b]! - x[a]!, x[b + 1]! - x[a + 1]!) - L]);
    for (const id of l.points) if (id !== ia && id !== ib) {
      const p = at(id), [u, v] = localOf(src, l.id, id), al = u / L, be = v / L;
      into.push((x) => { const dx = x[b]! - x[a]!, dy = x[b + 1]! - x[a + 1]!; return [x[p]! - x[a]! - al * dx + be * dy, x[p + 1]! - x[a + 1]! - al * dy - be * dx]; });
    }
  }
  for (const g of doc.guides) {
    const p = at(g.point);
    if (g.on.type === "slot") {
      const s = slotOf(doc, g.on.slot)!, a = at(s.a), b = at(s.b), c = s.c ? at(s.c) : -1;
      rows.push((x) => {
        if (c >= 0) return [Math.hypot(x[p]! - x[c]!, x[p + 1]! - x[c + 1]!) - Math.hypot(x[a]! - x[c]!, x[a + 1]! - x[c + 1]!)];
        const dx = x[b]! - x[a]!, dy = x[b + 1]! - x[a + 1]!;
        return [(dx * (x[p + 1]! - x[a + 1]!) - dy * (x[p]! - x[a]!)) / (Math.hypot(dx, dy) || 1)];
      });
    } else if (g.on.type === "link") {
      // il corsoio resta sulla retta del corpo, alla distanza che aveva
      if (![g.point, g.on.a, g.on.b].every(known)) continue;
      const a = at(g.on.a), b = at(g.on.b), off = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / (Math.hypot(bx - ax, by - ay) || 1);
      const [P, A, B] = [g.point, g.on.a, g.on.b].map((id) => pointOf(before, id)!) as unknown as [Pt, Pt, Pt], h = off(P.x, P.y, A.x, A.y, B.x, B.y);
      rows.push((x) => [off(x[p]!, x[p + 1]!, x[a]!, x[a + 1]!, x[b]!, x[b + 1]!) - h]);
    } else if (g.on.type === "ground" && !moved.has(g.point) && known(g.point) && rows.length + whole.length) {
      const o = pointOf(before, g.point)!, th = (g.on.angle * Math.PI) / 180, nx = -Math.sin(th), ny = Math.cos(th);
      rows.push((x) => [nx * (x[p]! - o.x) + ny * (x[p + 1]! - o.y)]);
    }
  }
  const put = (x: Float64Array) => doc.points.forEach((p, i) => { p.x = x[2 * i]!; p.y = x[2 * i + 1]!; });
  if (!rows.length && !whole.length) { put(x0); return true; }

  // si muove solo quello che è collegato, passando per vincoli e aste, ai punti spostati
  const res = (x: Float64Array) => rows.flatMap((r) => r(x)), all = (x: Float64Array) => [...rows, ...whole].flatMap((r) => r(x));
  const size = Math.max(1, ...doc.links.map((l) => { const [a, b] = basePair(doc, l.id); return Math.hypot(pointOf(doc, a)!.x - pointOf(doc, b)!.x, pointOf(doc, a)!.y - pointOf(doc, b)!.y); }));
  const inRow = new Set(doc.links.flatMap((l) => (l.locked || slotsOf(doc, l.id).length ? l.points : [])).concat(doc.guides.filter((g) => guideLink(doc, g)).map((g) => g.point)));
  const movable = (hold: ReadonlySet<string>) => doc.points.flatMap((p) => (inRow.has(p.id) && (p.kind !== "ground" || moved.has(p.id)) && !p.locked && !hold.has(p.id) ? [at(p.id), at(p.id) + 1] : []));
  const inside = (x: Float64Array) => doc.guides.every((g) => {
    if (g.on.type !== "slot") return true;
    const s = slotOf(doc, g.on.slot)!, xy = (id: string) => ({ x: x[at(id)]!, y: x[at(id) + 1]! }), w = slotPath(xy(s.a), xy(s.b), s.c ? xy(s.c) : undefined), t = w.along(xy(g.point));
    return t > -1e-6 * size && t < w.length + 1e-6 * size;
  });
  // prima si prova a mettere i punti dove li vuole chi disegna, poi il più vicino possibile
  const exact = project(x0, res, movable(held), 1e-9 * size, 0.3 * size);
  const x = exact && inside(exact) ? exact : project(x0, all, movable(new Set()), 1e-9 * size, 0.3 * size);
  if (!x) return false;
  put(x);
  return true;
}
interface Pt { x: number; y: number }

/** scostamento massimo, in mm, della forma di un corpo rispetto a prima */
export function shapeChange(before: MechDoc, doc: MechDoc, link: string): number {
  const l = linkOf(doc, link), o = linkOf(before, link);
  if (!l || !o) return Infinity;
  if (l.points.length !== o.points.length || o.points.some((p) => !l.points.includes(p))) return Infinity;
  let m = 0;
  for (let i = 0; i < l.points.length; i++) for (let j = i + 1; j < l.points.length; j++) {
    const d = (k: MechDoc) => { const a = pointOf(k, l.points[i]!)!, b = pointOf(k, l.points[j]!)!; return Math.hypot(a.x - b.x, a.y - b.y); };
    m = Math.max(m, Math.abs(d(doc) - d(before)));
  }
  return m;
}
