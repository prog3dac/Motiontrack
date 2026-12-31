/** Riporta nel meccanismo la forma definita nell'editor di un elemento. */
import { addWheel, alignBelts, beltBar, beltOf, mountWheel } from "../model/belts";
import { meshSpan, ringFault, tuneGears } from "../model/gears";
import { leadWheel } from "../model/chain";
import { alignShafts, leaveShafts, shaftOf } from "../model/shafts";
import { degrees, isEmptySketch, linkOf, type MCam, type MBelt, type MMotor, type MBeltWheel, type MechDoc, pointOf, slotEnds } from "../model/doc";
import { slotPath } from "../model/slots";
import { camDir, camMotion } from "./cam";
import { withBase, withGrounds, withMeasure } from "./cycle";
import { settle, shapeChange } from "./settle";
import { beltHolds, beltShape, holds, isDefined, meshShape, type Shape, type XY } from "./sketch";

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
  d.points = d.points.filter((p) => !lost.includes(p.id) || p.kind === "ground" || d.links.some((x) => x.points.includes(p.id)) || [...d.cylinders, ...d.springs].some((c) => c.a === p.id || c.b === p.id) || d.cams.some((c) => c.pivot === p.id || c.point === p.id));
  d.slots = [...d.slots.filter((x) => x.link !== link), ...structuredClone(s.slots)];
  const kept = new Set(d.slots.map((x) => x.id)), pts = new Set(d.points.map((p) => p.id)), ends = slotEnds(d);
  d.guides = d.guides.filter((g) => pts.has(g.point) && (g.on.type !== "slot" || kept.has(g.on.slot)) && (g.on.type !== "link" || g.on.link !== link || (l.points.includes(g.on.a) && l.points.includes(g.on.b))) && !ends.has(g.point));
  alignShafts(d);
  d.loads = d.loads.filter((x) => pts.has(x.point));
  const k = { ...structuredClone(s.sketch), turn: degrees(turn) };
  if (!isEmptySketch(k)) l.sketch = k; else delete l.sketch;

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

/** i perni stanno dentro le loro asole */
const fits = (x: MechDoc) => x.guides.every((g) => {
  if (g.on.type !== "slot") return true;
  const w = x.slots.find((y) => y.id === (g.on as { slot: string }).slot)!, p = (id: string) => pointOf(x, id)!, path = slotPath(p(w.a), p(w.b), w.c ? p(w.c) : undefined), t = path.along(p(g.point));
  return t > -1e-6 && t < path.length + 1e-6;
});

/** mette nel disegno la posizione `q`. Una camma girata o spostata parte da un altro punto della sua legge */
export function putPose(doc: MechDoc, q: Float64Array): void {
  const round = (a: number) => Math.round(a * 1e6) / 1e6, was = doc.cams.map((c) => { const m = camMotion(doc, c); return m && { m, dir: camDir(doc, c), O: { ...pointOf(doc, c.pivot)! }, M: { ...pointOf(doc, m.mark)! } }; });
  doc.points.forEach((p, i) => { if (p.kind !== "ground") { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; } });
  was.forEach((x, i) => {
    if (!x) return;
    const c = doc.cams[i]!, O = pointOf(doc, c.pivot)!, M = pointOf(doc, x.m.mark)!, { along } = x.m;
    if (x.m.linear) { c.phase = round(c.phase + (O.x - x.O.x) * along.x + (O.y - x.O.y) * along.y); return; }
    const turn = ((Math.atan2(M.y - O.y, M.x - O.x) - Math.atan2(x.M.y - x.O.y, x.M.x - x.O.x)) * 180 * x.dir) / Math.PI;
    if (Math.abs(turn) > 1e-7) { const r = round((((c.phase + turn) % 360) + 360) % 360); c.phase = r >= 360 ? 0 : r; }
  });
}

/**
 * Riporta al loro valore i raggi base bloccati, spostando i cedenti con le aste uguali. `before` è il disegno prima della modifica: i punti che ci tornano
 * ne riprendono le coordinate esatte. Una camma che per ora non è definita si salta. Restituisce la camma che non ci arriva: `doc` allora va scartato.
 */
export function holdBases(before: MechDoc, doc: MechDoc): MCam | null {
  // spostando un cedente può cambiare la legge ricavata di un'altra camma: si ripassa finché sono tutte a posto
  const off = (c: MCam) => { const m = c.base === undefined ? null : camMotion(doc, c); return !!m && Math.abs(m.base - c.base!) > 1e-6; };
  let some = false;
  for (let i = 0; i < 6; i++) {
    const list = doc.cams.filter(off);
    if (!list.length) break;
    some = true;
    for (const c of list) {
      const q = withBase(doc, c.id, c.base!);
      if (!q) return c;
      putPose(doc, q);
    }
  }
  if (!some) return null;
  for (const p of doc.points) { const o = pointOf(before, p.id); if (o && gap(o, p) < 1e-6) { p.x = o.x; p.y = o.y; } }
  return doc.cams.find((c) => { const m = c.base === undefined ? null : camMotion(doc, c); return !!m && Math.abs(m.base - c.base!) > 1e-5; }) ?? (fits(doc) ? null : doc.cams.find((c) => c.base !== undefined)!);
}

export interface Moved { doc: MechDoc; /** motori degli alberi che ora muove la trasmissione */ lost: MMotor[]; /** cerniere spostate, e di quanto */ moved: { name: string; by: number }[] }
// senza il rumore di calcolo delle quote
const tidy = (v: number) => Math.round(v * 1e8) / 1e8 || 0, spot = (p: XY): XY => ({ x: tidy(p.x), y: tidy(p.y) }), gap = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** posizioni delle ruote di un treno, con i centri in `pins` fermi dove indicato; null se non possono stare a contatto */
function seat(d: MechDoc, b: MBelt, pins: ReadonlyMap<string, XY>): Map<string, XY> | null {
  const s = beltShape(d, b), held = b.wheels.map((w) => w.point).filter((p) => pins.has(p)), o = held[0], A = o === undefined ? undefined : pins.get(o)!;
  if (A) for (const p of held.slice(1)) for (const axis of ["x", "y"] as const) { const v = pins.get(p)![axis] - A[axis]; s.sketch.cons.push({ id: `pin${axis}${p}`, type: "distance", a: o!, b: p, axis, value: Math.abs(v), sign: v < 0 ? -1 : 1 }); }
  const r = meshShape(s, held.length > 1);
  if (!r) return null;
  const from = A ? r.points.find((p) => p.id === o)! : { x: 0, y: 0 }, base = A ?? pointOf(d, b.wheels[0]!.point)!;
  if (b.sketch) b.sketch = { ...r.sketch, cons: r.sketch.cons.filter((c) => !c.id.startsWith("pin")) };
  return new Map(r.points.map((p) => [p.id, held.includes(p.id) ? pins.get(p.id)! : spot({ x: base.x + p.x - from.x, y: base.y + p.y - from.y })]));
}
/**
 * Porta le cerniere in `to`: gli elementi montati le seguono senza cambiare misura, e gli altri ingranaggi collegati si spostano con loro.
 * Modifica `d`; restituisce il motivo se non si può.
 */
function moveCenters(d: MechDoc, id: string, to: Map<string, XY>, moved: Moved["moved"]): string | null {
  const at = (p: string) => to.get(p) ?? pointOf(d, p)!, shifted = (p: string) => gap(at(p), pointOf(d, p)!) > 1e-9, done = new Set([id]);
  for (;;) {
    const x = d.belts.find((b) => b.module && !done.has(b.id) && b.wheels.some((w) => shifted(w.point)));
    if (!x) break;
    done.add(x.id);
    const pos = seat(d, x, new Map(x.wheels.flatMap((w) => (to.has(w.point) || pointOf(d, w.point)!.locked ? [[w.point, { x: at(w.point).x, y: at(w.point).y }]] : []))));
    if (!pos) return `Gli ingranaggi ${x.name}, collegati a questi, non possono restare a contatto`;
    for (const [p, q] of pos) to.set(p, q);
  }
  const go = new Map([...to].filter(([p]) => shifted(p))), names = [...go.keys()].map((p) => pointOf(d, p)!);
  const stuck = names.find((p) => p.locked);
  if (stuck) return `La cerniera ${stuck.name} ha il vincolo Fisso: toglilo dal suo pannello per spostarla`;
  if (go.size) {
    const x = withGrounds(d, go);
    if (!x) return `Con ${names.map((p) => p.name).join(" e ")} in questa posizione il meccanismo non si chiude`;
    for (const p of names) moved.push({ name: p.name, by: gap(p, go.get(p.id)!) });
    d.points.forEach((v, i) => { if (v.kind !== "ground") { v.x = x[2 * i]!; v.y = x[2 * i + 1]!; } });
    for (const p of names) Object.assign(p, go.get(p.id));
  }
  return null;
}
/** quote di elementi e trasmissioni che la modifica non rispetta */
function broken(d: MechDoc, id: string): string | null {
  for (const l of d.links) if (!holds(d, l.id)) return `Le quote dell'elemento ${l.points.map((p) => pointOf(d, p)!.name).join("–")} non permettono questa posizione`;
  for (const x of d.belts) if (x.id !== id && !beltHolds(d, x)) return `Le quote della trasmissione ${x.name} non permettono questa posizione`;
  return null;
}

/**
 * Riporta sul foglio i centri di una trasmissione definiti nell'editor: ogni cerniera va al suo posto e gli elementi montati la seguono
 * senza cambiare misura. Restituisce il motivo se non si può.
 */
export function applyBelt(doc: MechDoc, id: string, s: Shape): Moved | string {
  const d = structuredClone(doc), b = beltOf(d, id)!, o = { ...pointOf(d, b.wheels[0]!.point)! }, lost: MMotor[] = [], moved: Moved["moved"] = [];
  const wheel = (p: Shape["points"][number]): MBeltWheel => { const { out: _, z: _z, ring: _r, ...w } = b.wheels.find((x) => x.point === p.id) ?? { point: p.id, d: 0 }; return { ...w, d: p.d!, ...(p.out ? { out: true } : {}), ...(p.z ? { z: p.z } : {}), ...(p.ring ? { ring: true } : {}) }; };
  const fresh = s.points.filter((p) => !b.wheels.some((w) => w.point === p.id)), to = new Map<string, XY>();
  leaveShafts(d, b.wheels.filter((w) => !s.points.some((p) => p.id === w.point)));
  b.wheels = s.points.filter((p) => !fresh.includes(p)).map(wheel);
  if (s.module) b.module = s.module;
  for (const p of s.points) {
    const at = spot({ x: o.x + p.x, y: o.y + p.y }), q = pointOf(d, p.id);
    if (q) q.name = p.name; else d.points.push({ id: p.id, name: p.name, ...at, kind: "ground", trace: false });
    to.set(p.id, at);
  }
  const no = moveCenters(d, id, to, moved);
  if (no) return no;
  if (isEmptySketch(s.sketch)) delete b.sketch; else b.sketch = structuredClone(s.sketch);
  for (const p of fresh) {
    const bar = beltBar(d, [{ point: p.id }], b);
    if (bar) return bar;
    lost.push(...addWheel(d, id, wheel(p)));
  }
  lost.push(...alignBelts(d));
  return broken(d, id) ?? { doc: d, lost, moved };
}

const mm = (v: number) => `${String(+v.toFixed(2)).replace(".", ",")} mm`, up = (t: string) => t.replace(/^./, (c) => c.toUpperCase());
/** l'interasse lo danno i dati delle ruote: con due supporti fissi che ne hanno un altro non c'è niente da spostare */
function pinned(d: MechDoc, b: MBelt): string | null {
  for (const [i, w] of b.wheels.entries()) {
    const v = b.wheels[i - 1], p = v && pointOf(d, v.point)!, q = pointOf(d, w.point)!, L = v && meshSpan(v, w);
    if (p?.locked && q.locked && Math.abs(gap(p, q) - L!) > 1e-5 * Math.max(1, L!)) return `Con questi dati l'interasse tra ${p.name} e ${q.name} è ${mm(L!)}, ma i due supporti hanno il vincolo Fisso a ${mm(gap(p, q))}. Togli Fisso a uno dei due, o cambia i dati delle ruote`;
  }
  return null;
}
/**
 * Cambia modulo, denti o ruote di un treno di ingranaggi e sposta i supporti all'interasse che ne risulta. `change` può restituire il motivo per cui non si può.
 * Restano fermi, se si può, i centri della prima lista di `keep`, poi quelli delle altre; altrimenti si spostano prima i rinvii, poi le ruote dopo la motrice.
 * Quelli con il vincolo Fisso non si muovono mai. Restituisce il motivo se non si può.
 */
export function applyGears(doc: MechDoc, id: string, change: (b: MBelt, d: MechDoc) => string | void, keep: string[][] = []): Moved | string {
  const next = structuredClone(doc), b = beltOf(next, id)!, no = change(b, next);
  if (no) return no;
  tuneGears(b.module!, b.wheels);
  const bad = ringFault(b.wheels, (i) => pointOf(next, b.wheels[i]!.point)!.name), stop = bad ? up(bad) : pinned(next, b);
  if (stop) return stop;
  const all = b.wheels.map((w) => w.point), locked = all.filter((p) => pointOf(next, p)!.locked), live = b.wheels.filter((w) => w.link).map((w) => w.point);
  const lead = leadWheel(next, b)?.point ?? all[0]!;
  const tries = [...keep, ...(live.length > 1 && live.length < all.length ? [live] : []), [lead], [all[0]!], [all[all.length - 1]!], []];
  let why: string | null = null;
  for (const t of tries) {
    const d = structuredClone(next), x = beltOf(d, id)!, moved: Moved["moved"] = [];
    const to = seat(d, x, new Map([...new Set([...t, ...locked])].map((p) => { const q = pointOf(d, p)!; return [p, { x: q.x, y: q.y }]; })));
    if (!to) continue;
    const no = moveCenters(d, id, to, moved);
    if (!no) alignBelts(d);
    const bad = no ?? broken(d, id);
    if (!bad) return { doc: d, lost: [], moved };
    why ??= bad;
  }
  return why ?? "Con questi valori le ruote non possono restare a contatto: controlla le quote tra i centri e le cerniere con il vincolo Fisso";
}
/**
 * Monta la ruota di `point` su un altro albero, o su un supporto vuoto (`to`), che resta dov'è: per gli ingranaggi si spostano a contatto le ruote vicine,
 * e solo se non basta le altre. Restituisce il motivo se non si può.
 */
export function applyMount(doc: MechDoc, id: string, point: string, to: string): Moved | string {
  const b = beltOf(doc, id)!, i = b.wheels.findIndex((w) => w.point === point), at = shaftOf(doc, to)?.at ?? to;
  let lost: MMotor[] = [];
  const mount = (d: MechDoc) => { const r = mountWheel(d, id, point, to); if (typeof r === "string") return r; lost = r; };
  if (b.module && at !== point) {
    const r = applyGears(doc, id, (_, d) => mount(d), [[at, ...b.wheels.filter((_, j) => Math.abs(j - i) > 1).map((w) => w.point)], [at]]);
    return typeof r === "string" ? r : { ...r, lost };
  }
  const d = structuredClone(doc), no = mount(d);
  return no ?? { doc: d, lost, moved: [] };
}
