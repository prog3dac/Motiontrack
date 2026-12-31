/**
 * Sistema il disegno dopo che si sono spostati dei punti: gli elementi vincolati del tutto e quelli con asole restano rigidi,
 * quelli vincolati in parte rispettano le loro quote, i perni restano nelle asole e i corsoi sulla loro guida. Le altre aste si adattano.
 */
import { cylinderFoot, hasOutline, mergedInto, camOf, corePoints, degrees, guideOf, isCamBody, linksAt, type MechDoc, type MLink, type MShaft, guideLink, linkOf, pointOf, slotOf, slotsOf } from "../model/doc";
import { linksOn } from "../model/shafts";
import { slotPath } from "../model/slots";
import { camMotion, followerOf } from "./cam";
import { project } from "./project";
import { canTurn, isDefined, shapeOf, sketchSystem } from "./sketch";
import { basePair, localOf } from "./system";

/** `before` dà le forme da conservare, `moved` i punti spostati apposta. Falso se non si può: `doc` allora non cambia */
export function settle(before: MechDoc, doc: MechDoc, moved: ReadonlySet<string>): boolean {
  const known = (id: string) => pointOf(before, id) !== undefined;
  const index = new Map(doc.points.map((p, i) => [p.id, i * 2])), at = (id: string) => index.get(id)!;
  /** corpi vincolati del tutto e, con le loro incognite di costruzione in coda, quelli vincolati in parte */
  const rigid = new Set<string>(), partial = new Map<string, Part>();
  let total = doc.points.length * 2;
  for (const l of doc.links) if (l.sketch && (l.sketch.cons.length || hasOutline(l))) {
    const was = linkOf(before, l.id), same = was && was.points.length === l.points.length && was.points.every((p) => l.points.includes(p)) && l.points.every(known);
    if (same && isDefined(before, l.id)) { rigid.add(l.id); continue; }
    const shape = shapeOf(doc, l.id), sys = sketchSystem(shape), count = sys.x0.length - l.points.length * 2, turn = ((l.sketch.turn ?? 0) * Math.PI) / 180;
    // se le quote dipendono dagli assi anche l'inclinazione può cambiare: è un'incognita in più, in coda, riportata in mm
    const unit = canTurn(shape) ? 0 : Math.hypot(shape.points[1]!.x, shape.points[1]!.y) || 1;
    partial.set(l.id, { at: total, count, sys, turn, unit });
    total += count + (unit ? 1 : 0);
  }
  const x0 = new Float64Array(total);
  for (const [id, k] of partial) { x0.set(k.sys.x0.subarray(linkOf(doc, id)!.points.length * 2), k.at); if (k.unit) x0[k.at + k.count] = k.turn * k.unit; }
  doc.points.forEach((p, i) => { x0[2 * i] = p.x; x0[2 * i + 1] = p.y; });
  const held = new Set(moved);

  // nelle aste semplici da ridimensionare l'asola segue l'asse dell'asta, alla stessa distanza dalla cerniera rimasta ferma
  for (const l of doc.links) {
    const slots = slotsOf(doc, l.id), core = corePoints(doc, l), was = linkOf(before, l.id);
    if (rigid.has(l.id) || !slots.length || core.length !== 2 || !was || !core.every(known)) continue;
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
      if (!partial.has(l.id)) held.add(id);
    }
  }

  // asole ad arco: spostando un estremo o il centro, l'altro estremo si porta sullo stesso raggio
  for (const s of doc.slots) if (s.c && !rigid.has(s.link) && [s.a, s.b, s.c].some((p) => moved.has(p)) && ![s.a, s.b, s.c].every((p) => moved.has(p))) {
    const lead = moved.has(s.b) && !moved.has(s.a) ? s.b : s.a, other = lead === s.a ? s.b : s.a, c = at(s.c), i = at(lead), j = at(other);
    const R = Math.hypot(x0[i]! - x0[c]!, x0[i + 1]! - x0[c + 1]!), r = Math.hypot(x0[j]! - x0[c]!, x0[j + 1]! - x0[c + 1]!);
    if (r > 1e-9) { x0[j] = x0[c]! + ((x0[j]! - x0[c]!) * R) / r; x0[j + 1] = x0[c + 1]! + ((x0[j + 1]! - x0[c + 1]!) * R) / r; }
    if (!partial.has(s.link)) held.add(other);
  }

  type Residual = (x: Float64Array) => number[];
  const rows: Residual[] = [];
  /** corpi spostati per intero: sono già rigidi, servono solo se la posizione voluta non è possibile */
  const whole: Residual[] = [];
  for (const l of doc.links) {
    const same = linkOf(before, l.id)?.points.every((p) => l.points.includes(p)) && l.points.every(known);
    const mine = l.points.filter((p) => held.has(p)).length;
    const into = mine === l.points.length ? whole : rows, part = partial.get(l.id);
    if (part) into.push((x) => part.sys.res(localVector(x, l.points.map(at), part)));
    if (!same || !(rigid.has(l.id) || (slotsOf(doc, l.id).length && !mine))) continue;
    const src = { ...before, links: before.links.map((k) => (k.id === l.id ? { ...k, points: l.points } : k)) };
    const [ia, ib] = basePair(src, l.id), a = at(ia), b = at(ib), A = pointOf(before, ia)!, B = pointOf(before, ib)!, L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < 1e-9) continue;
    into.push((x) => [Math.hypot(x[b]! - x[a]!, x[b + 1]! - x[a + 1]!) - L]);
    for (const id of l.points) if (id !== ia && id !== ib) {
      const p = at(id), [u, v] = localOf(src, l.id, id), al = u / L, be = v / L;
      into.push((x) => { const dx = x[b]! - x[a]!, dy = x[b + 1]! - x[a + 1]!; return [x[p]! - x[a]! - al * dx + be * dy, x[p + 1]! - x[a + 1]! - al * dy - be * dx]; });
    }
  }
  // un cilindro con la lunghezza bloccata è come un'asta quotata. Se ha un attacco tutto suo, dopo lo sposta `holdCylinders`
  const stiff = doc.cylinders.filter((c) => c.length !== undefined && known(c.a) && known(c.b) && !cylinderFoot(doc, c, before));
  for (const c of stiff) { const a = at(c.a), b = at(c.b); (held.has(c.a) && held.has(c.b) ? whole : rows).push((x) => [Math.hypot(x[b]! - x[a]!, x[b + 1]! - x[a + 1]!) - c.length!]); }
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
  const put = (x: Float64Array) => {
    doc.points.forEach((p, i) => { p.x = x[2 * i]!; p.y = x[2 * i + 1]!; });
    for (const [id, k] of partial) {
      const s = linkOf(doc, id)!.sketch!, r = k.at + 2 * s.nodes.length;
      s.nodes.forEach((n, i) => { n.x = x[k.at + 2 * i]!; n.y = x[k.at + 2 * i + 1]!; });
      s.circles.forEach((c, i) => { c.r = x[r + i]!; });
      if (k.unit) s.turn = degrees(x[k.at + k.count]! / k.unit);
    }
  };
  if (!rows.length && !whole.length) { put(x0); return true; }

  // si muove solo quello che è collegato, passando per vincoli e aste, ai punti spostati
  const res = (x: Float64Array) => rows.flatMap((r) => r(x)), all = (x: Float64Array) => [...rows, ...whole].flatMap((r) => r(x));
  const size = Math.max(1, ...doc.links.map((l) => { const [a, b] = basePair(doc, l.id); return Math.hypot(pointOf(doc, a)!.x - pointOf(doc, b)!.x, pointOf(doc, a)!.y - pointOf(doc, b)!.y); }));
  const inRow = new Set(doc.links.flatMap((l) => (rigid.has(l.id) || partial.has(l.id) || slotsOf(doc, l.id).length ? l.points : [])).concat(doc.guides.filter((g) => guideLink(doc, g)).map((g) => g.point), stiff.flatMap((c) => [c.a, c.b])));
  const extra = Array.from({ length: total - doc.points.length * 2 }, (_, i) => doc.points.length * 2 + i);
  const movable = (hold: ReadonlySet<string>) => doc.points.flatMap((p) => (inRow.has(p.id) && (p.kind !== "ground" || moved.has(p.id)) && !p.locked && !hold.has(p.id) ? [at(p.id), at(p.id) + 1] : [])).concat(extra);
  const inside = (x: Float64Array) => doc.guides.every((g) => {
    if (g.on.type !== "slot") return true;
    const s = slotOf(doc, g.on.slot)!, xy = (id: string) => ({ x: x[at(id)]!, y: x[at(id) + 1]! }), w = slotPath(xy(s.a), xy(s.b), s.c ? xy(s.c) : undefined), t = w.along(xy(g.point));
    return t > -1e-6 * size && t < w.length + 1e-6 * size;
  });
  // prima si prova a mettere i punti dove li vuole chi disegna, poi il più vicino possibile
  let exact = project(x0, res, movable(held), 1e-9 * size, 0.3 * size);
  // con i punti proprio sugli assi non c'è una direzione in cui cominciare a inclinarsi: si riprova partendo già inclinati
  const tilting = [...partial].filter(([id, k]) => k.unit && linkOf(doc, id)!.points.some((p) => moved.has(p))).map(([, k]) => k);
  if (!exact && tilting.length) for (const t of [0.3, -0.3]) exact ??= project(x0.map((v, i) => { const k = tilting.find((q) => q.at + q.count === i); return k ? v + t * k.unit : v; }), res, movable(held), 1e-9 * size, 0.3 * size);
  const x = exact && inside(exact) ? exact : project(x0, all, movable(new Set()), 1e-9 * size, 0.3 * size);
  if (!x || [...partial].some(([id, k]) => linkOf(doc, id)!.sketch!.circles.some((_, i, all) => x[k.at + k.count - all.length + i]! < 1e-6))) return false;
  put(x);
  return true;
}
interface Pt { x: number; y: number }
interface Part { at: number; count: number; sys: ReturnType<typeof sketchSystem>; /** inclinazione, in radianti */ turn: number; /** mm per radiante; 0 se l'inclinazione resta com'è */ unit: number }

/**
 * Elementi calettati: l'angolo tra loro è bloccato. Se `moved` ne gira o ne sposta uno, gli altri dello stesso albero lo seguono interi, con le loro misure.
 * Una camma gira anche lei: riparte dal punto della legge che le tocca, e il cedente si porta alla nuova alzata con lo stesso raggio base. Se si sposta il
 * supporto il cedente resta dov'è e cambia il raggio base; se è bloccato lo rimette a posto `holdBases`. Una camma ricavata da un movimento voluto non ha una legge sua e resta legata alla posizione disegnata.
 * Restituisce i punti spostati in più; le fasi cambiano in `doc`.
 */
export function turnKeyed(before: MechDoc, doc: MechDoc, moved: ReadonlySet<string>): Set<string> {
  const more = new Set<string>(), done = new Set<string>(), gone = (p: string) => moved.has(p) || more.has(p);
  /** mette in `doc` il punto dov'era in `before`, girato di `t` attorno a `o0` e portato con lui in `o` */
  const turn = (id: string, o0: Pt, o: Pt, t: number) => {
    const w = pointOf(before, id)!, p = pointOf(doc, id)!, dx = w.x - o0.x, dy = w.y - o0.y, c = Math.cos(t), n = Math.sin(t);
    p.x = o.x + c * dx - n * dy; p.y = o.y + n * dx + c * dy;
    more.add(id);
  };
  const turnShaft = (s: MShaft): boolean => {
    const all = linksOn(doc, s.id), on = all.filter((l) => !isCamBody(doc, l)), cams = doc.cams.filter((c) => !c.linear && all.some((l) => l.id === c.link));
    const touched = (l: MLink) => l.points.some((p) => p !== s.at && gone(p)), lead = on.find(touched) ?? (moved.has(s.at) ? on[0] : undefined);
    if (!lead || (on.length < 2 && !cams.length)) return false;
    const far = lead.points.find((p) => p !== s.at && gone(p)) ?? lead.points.find((p) => p !== s.at)!;
    const [O0, P0, O, P] = [pointOf(before, s.at)!, pointOf(before, far)!, pointOf(doc, s.at)!, pointOf(doc, far)!];
    const t = Math.atan2(P.y - O.y, P.x - O.x) - Math.atan2(P0.y - O0.y, P0.x - O0.x);
    for (const l of all) if (isCamBody(doc, l) || (l !== lead && !touched(l))) for (const id of l.points) if (id !== s.at && !more.has(id) && !lead.points.includes(id)) turn(id, O0, O, t);
    for (const c of cams) {
      const c0 = camOf(before, c.id), m = c0 && camMotion(before, c0);
      if (!m?.law.own || Math.abs(Math.sin(t / 2)) < 1e-12) continue;
      c.phase = (((c0!.phase + (t * 180 * m.dir) / Math.PI) % 360) + 360) % 360;
      if (gone(s.at) || gone(c.point)) continue;
      const q = m.at(m.phase + t * m.dir), Q0 = pointOf(before, c.point)!, f = followerOf(before, c0!)!, to = { x: O.x + q.x, y: O.y + q.y };
      if (f.type === "rocker") {
        const D = pointOf(before, f.pivot)!, a = Math.atan2(to.y - D.y, to.x - D.x) - Math.atan2(Q0.y - D.y, Q0.x - D.x);
        for (const id of f.link.points) if (id !== f.pivot && !gone(id)) turn(id, D, D, a);
      } else {
        // lo stelo trasla intero, se le sue guide sono parallele
        const stem = linksAt(before, c.point).filter((l) => l.points.every((p) => { const g = guideOf(before, p)?.on; return g?.type === "ground" && Math.abs(Math.sin(((g.angle - f.angle) * Math.PI) / 180)) < 1e-6; }));
        for (const id of new Set([c.point, ...stem.flatMap((l) => l.points)])) if (!gone(id)) turn(id, Q0, to, 0);
      }
    }
    return true;
  };
  // un cedente a leva può stare a sua volta su un albero con altri elementi
  for (let again = true; again;) { again = false; for (const s of doc.shafts) if (!done.has(s.id) && turnShaft(s)) { done.add(s.id); again = true; } }
  return more;
}
/** gli elementi calettati hanno ancora tra loro l'angolo di prima; quelli in `moved` lo possono aver cambiato apposta */
export function keyedHold(before: MechDoc, doc: MechDoc, turned: ReadonlySet<string>): boolean {
  const dir = (d: MechDoc, at: string, p: string) => { const a = pointOf(d, at)!, b = pointOf(d, p)!; return Math.atan2(b.y - a.y, b.x - a.x); };
  return doc.shafts.every((s) => {
    const on = linksOn(doc, s.id).filter((l) => !isCamBody(doc, l));
    if (!on.some((l) => l.points.some((p) => turned.has(p)))) return true;
    const t = on.map((l) => { const p = l.points.find((x) => x !== s.at)!; return dir(doc, s.at, p) - dir(before, s.at, p); });
    return t.every((x) => Math.abs(Math.sin((x - t[0]!) / 2)) < 1e-6);
  });
}

/** sposta i punti di (dx, dy) come farebbe il trascinamento: le cerniere «Fisso» restano ferme e il resto si riassesta. Falso se non si muove niente: `doc` allora non cambia */
export function nudge(doc: MechDoc, ids: Iterable<string>, dx: number, dy: number): boolean {
  const before = structuredClone(doc), moved = new Set([...ids].filter((id) => !pointOf(doc, id)?.locked));
  // tanti passi da un decimo non devono lasciare code di cifre nelle coordinate
  const add = (v: number, d: number) => (d ? Math.round((v + d) * 1e9) / 1e9 : v);
  for (const p of doc.points) if (moved.has(p.id)) { p.x = add(p.x, dx); p.y = add(p.y, dy); }
  const turned = turnKeyed(before, doc, moved);
  if (moved.size && settle(before, doc, new Set([...moved, ...turned])) && keyedHold(before, doc, turned) && doc.points.some((p, i) => Math.hypot(p.x - before.points[i]!.x, p.y - before.points[i]!.y) > 1e-6)) return true;
  Object.assign(doc, before);
  return false;
}

/** incognite dello schizzo di un corpo: i suoi punti nel riferimento del corpo, poi nodi e raggi di costruzione */
function localVector(x: Float64Array, points: number[], part: Part): Float64Array {
  const n = points.length * 2, out = new Float64Array(n + part.count), [a, b] = points as [number, number];
  const t = part.unit ? x[part.at + part.count]! / part.unit : part.turn, cs = Math.cos(t), sn = Math.sin(t);
  const dx = x[b]! - x[a]!, dy = x[b + 1]! - x[a + 1]!, L = Math.hypot(dx, dy) || 1, ux = (dx * cs + dy * sn) / L, uy = (dy * cs - dx * sn) / L;
  points.forEach((p, i) => { const px = x[p]! - x[a]!, py = x[p + 1]! - x[a + 1]!; out[2 * i] = i === 1 ? L * cs : px * ux + py * uy; out[2 * i + 1] = i === 1 ? L * sn : py * ux - px * uy; });
  out.set(x.subarray(part.at, part.at + part.count), n);
  return out;
}

/** scostamento massimo, in mm, della forma di un corpo rispetto a prima */
export function shapeChange(before: MechDoc, doc: MechDoc, link: string): number {
  const l = linkOf(doc, link), o = linkOf(before, link);
  if (!l || !o) return Infinity;
  // una cerniera unita a un'altra nello stesso posto ha cambiato solo nome
  const now = o.points.map((p) => pointOf(doc, p)?.id ?? mergedInto(before, doc, p)?.id);
  if (l.points.length !== o.points.length || now.some((p) => !p || !l.points.includes(p))) return Infinity;
  let m = 0;
  for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) {
    const d = (k: MechDoc) => { const ids = k === doc ? now : o.points, a = pointOf(k, ids[i]!)!, b = pointOf(k, ids[j]!)!; return Math.hypot(a.x - b.x, a.y - b.y); };
    m = Math.max(m, Math.abs(d(doc) - d(before)));
  }
  return m;
}
