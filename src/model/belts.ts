/**
 * Trasmissioni flessibili (cinghie, catene) e, con un modulo, a ingranaggi (`gears.ts`): ogni centro è una cerniera a telaio con una puleggia. La puleggia sta sull'albero
 * dell'elemento `link`; senza, è un rinvio. Il moto parte dall'albero che ha un motore: gli altri ricevono una voce in `motors`
 * con `belt` e `ratio`, che si ricava sempre da quella e non si modifica.
 */
import { linkOf, type MBelt, type MBeltWheel, type MechDoc, type MMotor, motionOf, newId, pointOf } from "./doc";
import { gearFault, tuneGears } from "./gears";
import { followMotor, nextMotorName, turnOf } from "./motors";
import { motorAt, pivotOf, shaftGroups, shaftLinks } from "./shafts";

interface XY { x: number; y: number }
export const beltOf = (d: MechDoc, id: string) => d.belts.find((b) => b.id === id);
export const beltsAt = (d: MechDoc, point: string) => d.belts.filter((b) => b.wheels.some((w) => w.point === point));

/** albero su cui sta una puleggia: l'id del primo elemento calettato, o null per un rinvio */
export const wheelShaft = (d: MechDoc, w: MBeltWheel): string | null => (w.link && linkOf(d, w.link) ? shaftLinks(d, w.link)[0]!.id : null);
/** giri di `b` per un giro di `a`, con il segno: opposto se la cinghia passa dall'altro lato */
export const beltRatio = (a: MBeltWheel, b: MBeltWheel) => ((a.z && b.z ? a.z / b.z : a.d / b.d) * (!!a.out === !!b.out ? 1 : -1));

/** alberi collegati a quello di partenza, con i giri che fanno per ognuno dei suoi e la trasmissione che li muove */
function spread(d: MechDoc, from: string): { shaft: string; link: string; ratio: number; belt: string }[] {
  const out: { shaft: string; link: string; ratio: number; belt: string }[] = [], seen = new Set([from]), queue = [{ shaft: from, ratio: 1, belt: "" }];
  for (let at = queue.shift(); at; at = queue.shift()) for (const b of d.belts) {
    if (b.id === at.belt) continue;
    const a = b.wheels.find((w) => wheelShaft(d, w) === at!.shaft);
    if (a) for (const w of b.wheels) {
      const shaft = wheelShaft(d, w);
      if (!shaft || seen.has(shaft)) continue;
      seen.add(shaft);
      const next = { shaft, link: w.link!, ratio: at.ratio * beltRatio(a, w), belt: b.id };
      out.push(next); queue.push(next);
    }
  }
  return out;
}
/** alberi collegati da trasmissioni, compreso quello dell'elemento */
export function beltNet(d: MechDoc, link: string): Set<string> { const s = shaftLinks(d, link)[0]!.id; return new Set([s, ...spread(d, s).map((x) => x.shaft)]); }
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
export const rootMotor = (d: MechDoc, m: MMotor): MMotor => (m.belt ? d.motors.find((x) => !x.belt && x.name === m.name && beltNet(d, x.link).has(shaftLinks(d, m.link)[0]!.id)) ?? m : m);

/**
 * Rimette in ordine le trasmissioni e ricava il moto degli alberi trascinati. Un albero staccato, o la cui trasmissione non c'è più,
 * tiene un motore suo con la velocità che aveva. Restituisce i motori tolti perché il loro albero è già mosso da un altro.
 */
export function alignBelts(d: MechDoc): MMotor[] {
  if (!d.belts.length && !d.motors.some((m) => m.belt)) return [];
  const groups = shaftGroups(d);
  for (const b of d.belts) if (b.module) tuneGears(b.module, b.wheels);
  for (const b of d.belts) for (const w of b.wheels) {
    const l = w.link && linkOf(d, w.link);
    if (l && pivotOf(d, l) !== w.point) delete w.link;
    if (w.idle) { delete w.link; continue; }
    // un elemento messo su un centro ancora vuoto ne prende la puleggia
    if (!w.link) { const here = groups.filter((g) => pivotOf(d, g[0]!) === w.point), g = here.find((x) => motorAt(d, x[0]!.id)) ?? here[0]; if (g) w.link = g[0]!.id; }
  }
  const shaftOf = (m: MMotor) => shaftLinks(d, m.link)[0]!.id;
  for (const m of d.motors) if (m.belt) {
    const b = beltOf(d, m.belt), s = shaftOf(m);
    if (b?.wheels.some((w) => wheelShaft(d, w) === s)) continue;
    delete m.belt; delete m.ratio; m.name = nextMotorName(d);
  }
  const old = d.motors.filter((m) => m.belt), own: MMotor[] = [], lost: MMotor[] = [], moved = new Set<string>(), made: MMotor[] = [], ids = new Set(old.map((m) => m.id));
  for (const m of d.motors) {
    if (m.belt) continue;
    if (moved.has(shaftOf(m))) { lost.push(m); continue; }
    own.push(m);
    if (motionOf(d, m.id)) continue;
    for (const x of spread(d, shaftOf(m))) {
      if (moved.has(x.shaft)) continue;
      moved.add(x.shaft);
      const o = old.find((y) => ids.has(y.id) && shaftOf(y) === x.shaft);
      if (o) ids.delete(o.id);
      const n: MMotor = { id: o?.id ?? "", name: m.name!, belt: x.belt, ratio: turnOf(m) * x.ratio, pivot: pivotOf(d, linkOf(d, x.link)!)!, link: o?.link ?? x.link, rpm: 0 };
      followMotor(n, m);
      made.push(n);
    }
  }
  d.motors = [...own, ...made.filter((m) => m.id)];
  for (const m of made) if (!m.id) { m.id = newId(d, "m"); d.motors.push(m); }
  return lost;
}
/** la puleggia resta sull'albero anche se l'elemento che la portava non è più lì. Va chiamata prima di `alignBelts` */
export function keepWheels(d: MechDoc): void {
  for (const b of d.belts) for (const w of b.wheels) {
    const l = w.link && linkOf(d, w.link);
    if (!l || l.points.includes(w.point)) continue;
    const heir = d.links.find((x) => x !== l && l.shaft && x.shaft === l.shaft && x.points.includes(w.point));
    if (heir) w.link = heir.id; else delete w.link;
  }
}

/** perché questi centri non si possono collegare con una trasmissione, o null. `into` è quella a cui si aggiungono */
export function beltBar(d: MechDoc, wheels: { point: string; link?: string }[], into?: MBelt): string | null {
  const all = [...(into?.wheels ?? []), ...wheels], names = (id: string) => pointOf(d, id)!.name;
  if (new Set(all.map((w) => w.point)).size < all.length) return into ? "Questo centro è già nella trasmissione" : "Servono due centri diversi";
  const shafts = all.flatMap((w) => { const l = w.link ?? shaftGroups(d).find((g) => pivotOf(d, g[0]!) === w.point)?.[0]!.id; return l ? [{ point: w.point, link: l }] : []; });
  for (const [i, a] of shafts.entries()) for (const b of shafts.slice(i + 1)) {
    if (into && i < into.wheels.length && into.wheels.some((w) => w.point === b.point)) continue;
    if (beltNet(d, a.link).has(shaftLinks(d, b.link)[0]!.id)) return `${names(a.point)} e ${names(b.point)} sono già collegati da un'altra trasmissione: insieme farebbero un anello chiuso`;
  }
  const led = shafts.flatMap((s) => { const m = motorAt(d, s.link); return m && motionOf(d, rootMotor(d, m).id) ? [m] : []; })[0];
  return led ? `Il motore ${led.name ?? ""} segue un movimento voluto e non può muovere altro: prima fissalo come legge propria` : null;
}
/** se l'albero di `link` ha un motore, toglie quelli degli altri alberi collegati: li muoverà la trasmissione. Restituisce quelli tolti */
function yieldTo(d: MechDoc, link: string): MMotor[] {
  const at = (m: MMotor) => shaftLinks(d, m.link)[0]!.id, here = shaftLinks(d, link)[0]!.id, net = beltNet(d, link);
  if (!d.motors.some((m) => !m.belt && at(m) === here)) return [];
  const gone = d.motors.filter((m) => !m.belt && at(m) !== here && net.has(at(m)));
  d.motors = d.motors.filter((m) => !gone.includes(m));
  return gone;
}
/** nuova trasmissione, a ingranaggi con un modulo: comanda il primo centro, se ha un motore */
export function addBelt(d: MechDoc, wheels: MBeltWheel[], module?: number): { belt: MBelt; lost: MMotor[] } {
  let n = 1;
  while (d.belts.some((b) => b.name === `T${n}`)) n++;
  const b: MBelt = { id: newId(d, "t"), name: `T${n}`, ...(module ? { module } : {}), wheels };
  if (module) tuneGears(module, wheels);
  // se il primo centro è già trascinato da un'altra trasmissione comanda il motore di quella
  const src = wheels[0]!.link && motorAt(d, wheels[0]!.link), root = src ? rootMotor(d, src).link : wheels[0]!.link;
  d.belts.push(b);
  const lost = root ? yieldTo(d, root) : [];
  return { belt: b, lost: [...lost, ...alignBelts(d)] };
}
export function addWheel(d: MechDoc, id: string, w: MBeltWheel): MMotor[] {
  const b = beltOf(d, id)!, lead = b.wheels.flatMap((x) => (x.link ? motorAt(d, x.link) ?? [] : []))[0], root = lead && rootMotor(d, lead).link;
  b.wheels.push(w);
  return [...(root ? yieldTo(d, root) : []), ...alignBelts(d)];
}
/** il motore passa all'albero di `link`, che tiene la velocità che ha: così non cambia quella di nessuno */
export function leadFrom(d: MechDoc, link: string): void {
  const m = motorAt(d, link);
  if (!m?.belt) return;
  const r = rootMotor(d, m);
  delete m.belt; delete m.ratio;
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
