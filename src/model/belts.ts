/**
 * Trasmissioni flessibili (cinghie, catene) e, con un modulo, a ingranaggi (`gears.ts`): ogni centro è una cerniera a telaio con una puleggia. La puleggia sta sull'albero
 * `shaft`; con `idle` è un rullo folle, su un albero che la trasmissione non muove. Nel calcolo è un vincolo tra gli angoli degli alberi (`system.ts`), quindi il moto può arrivare da un motore o dal
 * resto del meccanismo. Se c'è un motore con una legge sua, gli altri alberi hanno una voce in `motors` con `belt` e `ratio`: dice con che moto
 * girano, si ricava sempre da quel motore e non è un azionamento. Un albero trasmette anche se non porta elementi.
 */
import { linkOf, mapSketch, type MBelt, type MBeltWheel, type MechDoc, type MMotor, motionOf, newId, pointOf } from "./doc";
import { gearFault, tuneGears } from "./gears";
import { isMoved, netSource } from "./chain";
import { followMotor, nameMotors } from "./motors";
import { alignShafts, isRoller, leaveShafts, motorOn, seatRollers, shaftOf, shaftsAt } from "./shafts";

interface XY { x: number; y: number }
export const beltOf = (d: MechDoc, id: string) => d.belts.find((b) => b.id === id);
export const beltsAt = (d: MechDoc, point: string) => d.belts.filter((b) => b.wheels.some((w) => w.point === point));

/** albero che una puleggia fa girare, o null per un rullo folle: anche lui ha un albero (`w.shaft`), ma non trasmette */
export const wheelShaft = (d: MechDoc, w: MBeltWheel): string | null => (w.idle ? null : w.shaft ?? (w.link && linkOf(d, w.link)?.shaft) ?? null) || null;
/** giri di `b` per un giro di `a`, con il segno: opposto se la cinghia passa dall'altro lato */
export const beltRatio = (a: MBeltWheel, b: MBeltWheel) => ((a.z && b.z ? a.z / b.z : a.d / b.d) * (!!a.out === !!b.out ? 1 : -1));

/** alberi collegati a quello di partenza, con i giri che fanno per ognuno dei suoi e la trasmissione che li muove */
function spread(d: MechDoc, from: string): { shaft: string; ratio: number; belt: string }[] {
  const out: { shaft: string; ratio: number; belt: string }[] = [], seen = new Set([from]), queue = [{ shaft: from, ratio: 1, belt: "" }];
  for (let at = queue.shift(); at; at = queue.shift()) for (const b of d.belts) {
    if (b.id === at.belt) continue;
    const a = b.wheels.find((w) => wheelShaft(d, w) === at!.shaft);
    if (a) for (const w of b.wheels) {
      const shaft = wheelShaft(d, w);
      if (!shaft || seen.has(shaft)) continue;
      seen.add(shaft);
      const next = { shaft, ratio: at.ratio * beltRatio(a, w), belt: b.id };
      out.push(next); queue.push(next);
    }
  }
  return out;
}
/** alberi collegati da trasmissioni a quello dato, che è compreso */
export const beltNet = (d: MechDoc, shaft: string): Set<string> => new Set([shaft, ...spread(d, shaft).map((x) => x.shaft)]);
/** la trasmissione chiude un anello: due dei suoi alberi sono già collegati da altre */
export function beltLoops(d: MechDoc): MBelt[] {
  const up = new Map<string, string>(), root = (x: string): string => { const p = up.get(x); return p === undefined || p === x ? x : root(p); };
  return d.belts.filter((b) => {
    const s = b.wheels.flatMap((w) => wheelShaft(d, w) ?? []);
    if (new Set(s.map(root)).size < s.length) return true;
    for (const x of s.slice(1)) up.set(root(x), root(s[0]!));
    return false;
  });
}

/** motore da cui parte il moto di un albero trascinato */
export const rootMotor = (d: MechDoc, m: MMotor): MMotor => (m.belt ? d.motors.find((x) => !x.belt && x.id === m.follow) ?? m : m);

/**
 * Rimette in ordine le trasmissioni e ricava il moto degli alberi trascinati. Un albero staccato, o la cui trasmissione non c'è più,
 * tiene un motore suo con la velocità che aveva. Restituisce i motori tolti perché il loro albero è già mosso da un altro.
 */
export function alignBelts(d: MechDoc): MMotor[] {
  if (!d.belts.length && !d.motors.some((m) => m.belt)) return [];
  alignShafts(d);
  for (const b of d.belts) if (b.module) tuneGears(b.module, b.wheels);
  for (const b of d.belts) seatWheels(d, b.wheels);
  // un albero vuoto rimasto senza trasmissione non ha niente da continuare a muovere
  const idle = new Set<MMotor>();
  for (const m of d.motors) if (m.belt) {
    if (beltOf(d, m.belt)?.wheels.some((w) => wheelShaft(d, w) === m.shaft)) continue;
    delete m.belt; delete m.ratio; delete m.follow; delete m.name;
    if (!m.link) idle.add(m);
  }
  if (idle.size) d.motors = d.motors.filter((m) => !idle.has(m));
  nameMotors(d);
  const old = d.motors.filter((m) => m.belt), own: MMotor[] = [], lost: MMotor[] = [], moved = new Set<string>(), made: MMotor[] = [], ids = new Set(old.map((m) => m.id));
  for (const m of d.motors) {
    if (m.belt) continue;
    if (moved.has(m.shaft!)) { lost.push(m); continue; }
    own.push(m);
    if (motionOf(d, m.id)) continue;
    for (const x of spread(d, m.shaft!)) {
      if (moved.has(x.shaft)) continue;
      moved.add(x.shaft);
      const o = old.find((y) => ids.has(y.id) && y.shaft === x.shaft);
      if (o) ids.delete(o.id);
      const n: MMotor = { id: o?.id ?? "", name: m.name!, follow: m.id, belt: x.belt, ratio: x.ratio, shaft: x.shaft, pivot: shaftOf(d, x.shaft)!.at, link: o?.link ?? "", rpm: 0 };
      followMotor(n, m);
      made.push(n);
    }
  }
  d.motors = [...own, ...made.filter((m) => m.id)];
  for (const m of made) if (!m.id) { m.id = newId(d, "m"); d.motors.push(m); }
  seatRollers(d);
  alignShafts(d);
  nameMotors(d);
  return lost;
}

/** un albero messo su un centro ancora vuoto ne prende la puleggia */
function seatWheels(d: MechDoc, wheels: MBeltWheel[]): void {
  for (const w of wheels) if (!wheelShaft(d, w) && !w.idle) { const here = shaftsAt(d, w.point), s = here.find((x) => motorOn(d, x.id)) ?? here.find((x) => !isRoller(d, x.id)) ?? here[0]; if (s) w.shaft = s.id; }
}

/** perché questi centri non si possono collegare con una trasmissione, o null. `into` è quella a cui si aggiungono */
export function beltBar(d: MechDoc, wheels: { point: string; link?: string; shaft?: string }[], into?: MBelt): string | null {
  const all = [...(into?.wheels ?? []), ...wheels], names = (id: string) => pointOf(d, id)!.name;
  if (new Set(all.map((w) => w.point)).size < all.length) return into ? "Questo centro è già nella trasmissione" : "Servono due centri diversi";
  const shafts = all.flatMap((w) => { const s = "idle" in w && w.idle ? undefined : w.shaft ?? (w.link && linkOf(d, w.link)?.shaft) ?? shaftsAt(d, w.point)[0]?.id; return s ? [{ point: w.point, shaft: s }] : []; });
  for (const [i, a] of shafts.entries()) for (const b of shafts.slice(i + 1)) {
    if (into && i < into.wheels.length && into.wheels.some((w) => w.point === b.point)) continue;
    if (beltNet(d, a.shaft).has(b.shaft)) return `${names(a.point)} e ${names(b.point)} sono già collegati da un'altra trasmissione: insieme farebbero un anello chiuso`;
  }
  return null;
}
/** se l'albero lo muove già il meccanismo, toglie i motori degli alberi collegati, tranne quello da cui il suo moto dipende. Restituisce quelli tolti */
function yieldToMoved(d: MechDoc, shaft: string): MMotor[] {
  const net = beltNet(d, shaft), gone: MMotor[] = [];
  if (!isMoved(d, shaft)) return gone;
  for (const m of d.motors.filter((x) => !x.belt && net.has(x.shaft!))) {
    const all = d.motors;
    d.motors = all.filter((x) => x !== m);
    if (isMoved(d, shaft)) gone.push(m); else d.motors = all;
  }
  return gone;
}
/** se l'albero ha un motore, toglie quelli degli altri alberi collegati: li muoverà la trasmissione. Restituisce quelli tolti */
function yieldTo(d: MechDoc, shaft: string): MMotor[] {
  const net = beltNet(d, shaft);
  if (!d.motors.some((m) => !m.belt && m.shaft === shaft)) return [];
  const gone = d.motors.filter((m) => !m.belt && m.shaft !== shaft && net.has(m.shaft!));
  d.motors = d.motors.filter((m) => !gone.includes(m));
  return gone;
}
/** nuova trasmissione, a ingranaggi con un modulo: comanda il primo centro, se ha un motore */
export function addBelt(d: MechDoc, wheels: MBeltWheel[], module?: number): { belt: MBelt; lost: MMotor[] } {
  alignShafts(d);
  let n = 1;
  while (d.belts.some((b) => b.name === `T${n}`)) n++;
  const b: MBelt = { id: newId(d, "t"), name: `T${n}`, ...(module ? { module } : {}), wheels };
  if (module) tuneGears(module, wheels);
  seatWheels(d, wheels);
  d.belts.push(b);
  alignShafts(d);
  // se il primo centro è già trascinato da un'altra trasmissione comanda il motore di quella
  const first = wheelShaft(d, wheels[0]!), src = first && motorOn(d, first), root = src ? rootMotor(d, src).shaft : first;
  const lost = root ? (motorOn(d, root) ? yieldTo(d, root) : yieldToMoved(d, root)) : [];
  return { belt: b, lost: [...lost, ...alignBelts(d)] };
}
/** aggiunge una ruota in fondo, o nel posto `at` della fila */
export function addWheel(d: MechDoc, id: string, w: MBeltWheel, at?: number): MMotor[] {
  alignShafts(d);
  const b = beltOf(d, id)!, first = b.wheels.flatMap((x) => wheelShaft(d, x) ?? [])[0], source = first ? netSource(d, first) : null;
  seatWheels(d, [w]);
  b.wheels.splice(at ?? b.wheels.length, 0, w);
  alignShafts(d);
  return [...(source ? (source.motor ? yieldTo(d, source.shaft) : yieldToMoved(d, source.shaft)) : []), ...alignBelts(d)];
}
/**
 * Monta la ruota di `point` su un altro albero, anche di un altro supporto; `to` è l'albero, o un supporto ancora vuoto. Supporti e alberi non
 * si spostano: per gli ingranaggi il contatto lo rimette `applyMount`. Restituisce i motori tolti, o perché non si può
 */
export function mountWheel(d: MechDoc, id: string, point: string, to: string): MMotor[] | string {
  alignShafts(d);
  const b = beltOf(d, id)!, i = b.wheels.findIndex((w) => w.point === point), w = b.wheels[i]!, s = shaftOf(d, to), at = s?.at ?? to;
  if (s && w.shaft === s.id) return [];
  b.wheels.splice(i, 1);
  const no = beltBar(d, [{ point: at, ...(s ? { shaft: s.id } : {}) }], b);
  if (no) { b.wheels.splice(i, 0, w); return no; }
  if (at !== point) {
    leaveShafts(d, [w]);
    if (b.sketch) b.sketch = mapSketch(b.sketch, (x) => (x === point ? at : x));
  }
  const { link: _l, idle: _i, shaft: _s, ...rest } = w;
  return addWheel(d, id, { ...rest, point: at, ...(s ? { shaft: s.id } : {}) }, i);
}
/** il motore passa all'albero dato, che tiene la velocità che ha: così non cambia quella di nessuno */
export function leadFrom(d: MechDoc, shaft: string): void {
  const m = motorOn(d, shaft);
  if (!m?.belt) return;
  const r = rootMotor(d, m), crew = d.motors.filter((x) => !x.belt && x.follow === r.id);
  // chi seguiva il motore, e chi lui seguiva, tengono il loro comando: con un'altra velocità non sarebbe più lo stesso
  for (const x of crew) { delete x.follow; delete x.rev; }
  delete m.belt; delete m.ratio; delete m.follow;
  m.name = r.name!;
  d.motors = [m, ...d.motors.filter((x) => x !== m && x !== r)];
  alignBelts(d);
}

// --- percorso -------------------------------------------------------------------------------
export interface BeltRun {
  /** pulegge nell'ordine in cui le tocca la cinghia: punti di ingresso e di uscita, angolo avvolto in radianti, lato (+1 dentro, −1 fuori) */
  stops: { point: string; c: XY; r: number; side: 1 | -1; from: XY; to: XY; wrap: number }[];
  length: number;
}
type Disc = { point: string; c: XY; r: number; side: 1 | -1 };
/** cinghia tesa attorno alle pulegge nell'ordine dato; null se tra due non c'è una tangente */
function around(w: Disc[]): BeltRun | null {
  const n = w.length, dirs: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = w[i]!, b = w[(i + 1) % n]!, dx = b.c.x - a.c.x, dy = b.c.y - a.c.y, L = Math.hypot(dx, dy), k = (b.side * b.r - a.side * a.r) / L;
    if (!(Math.abs(k) < 1 - 1e-9)) return null;
    dirs.push(Math.atan2(dy, dx) - Math.asin(k));
  }
  const touch = (d: Disc, t: number): XY => ({ x: d.c.x + d.side * d.r * Math.sin(t), y: d.c.y - d.side * d.r * Math.cos(t) });
  const stops = w.map((d, i) => {
    const t0 = dirs[(i + n - 1) % n]!, t1 = dirs[i]!, turn = (((d.side * (t1 - t0)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return { ...d, from: touch(d, t0), to: touch(d, t1), wrap: 2 * Math.PI - turn < 1e-9 ? 0 : turn };
  });
  const length = stops.reduce((s, x, i) => { const y = stops[(i + 1) % n]!; return s + x.r * x.wrap + Math.hypot(y.from.x - x.to.x, y.from.y - x.to.y); }, 0);
  return { stops, length };
}
/** percorso della cinghia, o il motivo per cui non può passare. L'ordine dei centri si ricava: prima quelli dentro, poi ognuno di quelli fuori dove allunga meno. Gli ingranaggi non hanno percorso, ma possono avere un motivo */
export function beltRun(d: MechDoc, b: MBelt): BeltRun | string {
  if (b.module) return gearFault(d, b) ?? { stops: [], length: 0 };
  const all: Disc[] = b.wheels.map((w) => { const p = pointOf(d, w.point)!; return { point: w.point, c: { x: p.x, y: p.y }, r: w.d / 2, side: w.out ? -1 : 1 }; }), name = (id: string) => pointOf(d, id)!.name;
  for (const [i, x] of all.entries()) for (const y of all.slice(i + 1)) if (Math.hypot(x.c.x - y.c.x, x.c.y - y.c.y) <= x.r + y.r + 1e-9) return `le pulegge in ${name(x.point)} e ${name(y.point)} si toccano. Allontana i centri o riduci i diametri`;
  if (all.length === 2) return around(all) ?? "la cinghia non può passare tra le due pulegge";
  const inner = all.filter((x) => x.side > 0), outer = all.filter((x) => x.side < 0);
  if (inner.length < 2) return "servono almeno due pulegge con la cinghia che passa all'esterno, cioè con il lato «Dentro»";
  const turns = (r: BeltRun) => r.stops.reduce((s, x) => s + x.side * x.wrap, 0) / (2 * Math.PI);
  let order: Disc[] = inner;
  if (inner.length > 2) {
    const o = { x: inner.reduce((s, x) => s + x.c.x, 0) / inner.length, y: inner.reduce((s, x) => s + x.c.y, 0) / inner.length }, at = (x: Disc) => Math.atan2(x.c.y - o.y, x.c.x - o.x);
    order = [...inner].sort((x, y) => at(x) - at(y));
    // una puleggia dentro il giro delle altre non tocca la cinghia
    for (const x of order) { const rest = order.filter((y) => y !== x), with_ = around(order), without = around(rest); if (with_ && without && Math.abs(turns(with_) - 1) > 1e-6 && Math.abs(turns(without) - 1) < 1e-6) return `la cinghia non arriva a toccare la puleggia in ${name(x.point)}. Mettila sul lato «Fuori» o spostala`; }
  }
  for (const x of outer) {
    const tries = order.map((_, i) => [...order.slice(0, i + 1), x, ...order.slice(i + 1)]).flatMap((o) => { const r = around(o); return r && Math.abs(turns(r) - 1) < 1e-6 && !knotted(r) ? [{ o, L: r.length }] : []; });
    if (!tries.length) return `la cinghia non può premere sulla puleggia in ${name(x.point)} dal lato «Fuori». Avvicinala alla cinghia o cambia lato`;
    order = tries.reduce((a, c) => (c.L < a.L ? c : a)).o;
  }
  const run = around(order);
  if (!run || Math.abs(turns(run) - 1) > 1e-6 || knotted(run)) return "la cinghia non può passare su queste pulegge: cambia lati o posizioni";
  // un ramo non può attraversare un'altra puleggia
  for (const [i, x] of run.stops.entries()) { const y = run.stops[(i + 1) % run.stops.length]!; for (const z of run.stops) if (z !== x && z !== y && apart(x.to, y.from, z.c) < z.r - 1e-6) return `la cinghia attraversa la puleggia in ${name(z.point)}: cambiane il lato o spostala`; }
  return run;
}
/** due rami della cinghia si incrociano */
function knotted(r: BeltRun): boolean {
  const e = r.stops.map((x, i) => [x.to, r.stops[(i + 1) % r.stops.length]!.from] as const), side = (a: XY, b: XY, p: XY) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  return e.some(([a, b], i) => e.slice(i + 1).some(([c, d]) => side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9));
}
const apart = (a: XY, b: XY, p: XY) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y); };
