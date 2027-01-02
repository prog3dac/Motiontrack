/**
 * Camme: dalla legge di alzata al moto del cedente, al punto di contatto e al profilo.
 * Il moto si descrive nel riferimento del foglio, con origine nel punto `pivot` della camma nella posizione disegnata, in funzione
 * della coordinata di legge φ: radianti per una camma che gira, mm per una lineare. Togliendo il moto della camma si ha il profilo.
 */
import { type CamType, corePoints, dist, guideOf, linkOf, type MCam, type MechDoc, type MLink, type MMotor, pointOf } from "../model/doc";
import { drivenBy } from "../model/chain";
import { motorAt } from "../model/shafts";
import { camLaw, type CamLaw } from "./camlaw";
export { lawAt } from "./camlaw";
import type { Cycle } from "./cycle";

interface XY { x: number; y: number }
const TAU = 2 * Math.PI, rad = Math.PI / 180;
const turned = (x: number, y: number, t: number): XY => ({ x: Math.cos(t) * x - Math.sin(t) * y, y: Math.sin(t) * x + Math.cos(t) * y });

/** come si muove il cedente: su una guida fissa, oppure girando attorno a una cerniera a telaio */
export type Follower = { type: "slide"; angle: number } | { type: "rocker"; link: MLink; pivot: string };
export function followerOf(doc: MechDoc, c: MCam): Follower | null {
  const g = guideOf(doc, c.point);
  if (g) return g.on.type === "ground" ? { type: "slide", angle: g.on.angle } : null;
  for (const l of doc.links) if (l.id !== c.link && l.points.includes(c.point)) {
    const pivot = corePoints(doc, l).find((p) => pointOf(doc, p)!.kind === "ground");
    if (pivot) return { type: "rocker", link: l, pivot };
  }
  return null;
}
/** altro punto di `link` guidato nella stessa direzione di `point`: insieme impediscono al corpo di girare */
function partner(doc: MechDoc, link: MLink | undefined, point: string): string | null {
  const angle = (p: string) => { const o = guideOf(doc, p)?.on; return o?.type === "ground" ? o.angle : null; }, a = angle(point);
  if (!link || a === null) return null;
  return corePoints(doc, link).find((p) => { const b = angle(p); return p !== point && b !== null && Math.abs(Math.sin((a - b) * rad)) < 1e-6 && dist(pointOf(doc, p)!, pointOf(doc, point)!) > 1e-6; }) ?? null;
}
/** il corpo di una camma lineare trasla senza poter girare */
export const isPlate = (doc: MechDoc, c: MCam) => !!partner(doc, linkOf(doc, c.link), c.pivot);
/** corpo del cedente e un suo secondo punto, a cui riportare le forze che non passano dal punto della camma */
function followerBody(doc: MechDoc, c: MCam, f: Follower): { link: string; point: string } | null {
  if (f.type === "rocker") return { link: f.link.id, point: f.pivot };
  for (const l of doc.links) if (l.id !== c.link && l.points.includes(c.point)) { const point = partner(doc, l, c.point); if (point) return { link: l.id, point }; }
  return null;
}
/** verso in cui si legge la legge: quello del motore, +1 antiorario; per una lineare +1 è la direzione della sua guida */
export function camDir(doc: MechDoc, c: MCam): 1 | -1 {
  const way = (m: MMotor) => (m.law ? m.law.find((s) => s.to)?.to ?? 1 : m.swing ? m.swing.angle : m.rpm), m = c.linear ? undefined : motorAt(doc, c.link);
  // un albero trascinato da un motore che segue un movimento voluto non ha una sua voce: il verso è quello del motore, per il rapporto
  const by = m || c.linear || !doc.belts.length ? null : drivenBy(doc, linkOf(doc, c.link)?.shaft ?? "");
  return (m ? way(m) < 0 : by ? way(by.motor) * by.ratio < 0 : c.cw) ? -1 : 1;
}

/** tipi adatti a come si muovono la camma e il suo cedente */
export function camTypes(c: MCam): CamType[] {
  return c.linear ? ["roller", "groove", "rib"] : ["roller", "groove", "rib", "twin"];
}
/** la camma trattiene il cedente anche quando questo tenderebbe a staccarsi */
export const isPositive = (c: MCam) => c.type === "groove" || c.type === "rib" || c.type === "twin";
/** contatto in un punto della legge, visto dal foglio */
export interface CamPoint {
  /** punto del cedente su cui agisce la spinta: il centro del rullo */
  x: number; y: number;
  /** velocità e accelerazione di quel punto del cedente, rispetto a φ */
  dx: number; dy: number; ddx: number; ddy: number;
  /** normale al profilo, dalla camma verso il cedente, e tangente nel verso in cui il contatto percorre il profilo */
  nx: number; ny: number; tx: number; ty: number;
  /** raggio di curvatura del profilo dov'è convesso, mm: negativo con sottotaglio, infinito dov'è piano o concavo */
  rho: number;
  /** lo stesso per l'altro fianco di una gola */
  rho2: number;
  /** angolo tra la normale e la direzione in cui si muove il punto, rad */
  press: number;
  /** posizione del punto rispetto a quello della camma, nel riferimento dato dal secondo punto del corpo del cedente */
  al: number; be: number;
}
export interface CamContact { at(phi: number): CamPoint; /** raggio base, o altezza base di una lineare, mm */ base: number }
export interface CamMotion extends CamContact {
  law: CamLaw;
  type: Follower["type"];
  linear: boolean;
  dir: 1 | -1;
  /** φ per ogni grado, o mm, della legge */
  per: number;
  /** φ nella posizione disegnata */
  phase: number;
  /** secondo punto del corpo della camma: ne misura la rotazione */
  mark: string;
  /** distanza del centro del rullo dal centro della camma ad alzata zero, mm */
  pitch: number;
  /** distanza della guida dal centro della camma, mm (0 per le leve) */
  offset: number;
  /** mm percorsi dal cedente per ogni unità di alzata: 1 su guida, l'arco di un grado su leva */
  unit: number;
  /** direzione in cui avanza una camma lineare, e quella che va dalla camma al cedente */
  along: XY; up: XY;
  /** secondo contatto, dalla parte opposta: il rullo della camma coniugata, o quello interno di una nervatura */
  mate?: CamContact & { /** distanza tra i due contatti (mm), o angolo tra i bracci (gradi) */ gap: number; /** il secondo punto rispetto al centro, nella posizione disegnata */ x: number; y: number };
  /** corpo del cedente, se non può girare per conto suo */
  body: { link: string; point: string } | null;
}

/** geometria della camma e del cedente, senza la legge; null se la camma non è definita */
function setup(doc: MechDoc, c: MCam) {
  const f = followerOf(doc, c), l = linkOf(doc, c.link), O = pointOf(doc, c.pivot), Q = pointOf(doc, c.point);
  if (!f || !l || !O || !Q || !c.law.length || !camTypes(c).includes(c.type)) return null;
  const mark = c.linear ? partner(doc, l, c.pivot) : corePoints(doc, l).reduce((a, b) => (dist(pointOf(doc, b)!, O) > dist(pointOf(doc, a)!, O) + 1e-9 ? b : a), c.pivot);
  const X = Q.x - O.x, Y = Q.y - O.y, far = Math.hypot(X, Y), dir = camDir(doc, c);
  if (!mark || mark === c.pivot || far < 1e-6) return null;
  const rail = guideOf(doc, c.pivot)?.on, th = rail?.type === "ground" ? rail.angle * rad : 0;
  const along = { x: dir * Math.cos(th), y: dir * Math.sin(th) }, side = Y * along.x - X * along.y > 0 ? 1 : -1, up = { x: -side * along.y, y: side * along.x };
  if (c.linear && Math.abs(X * up.x + Y * up.y) < 1e-6 * far) return null;
  const base = { f, O, Q, X, Y, mark, dir, along, up };
  if (f.type === "slide") {
    let x = Math.cos(f.angle * rad), y = Math.sin(f.angle * rad);
    const out = c.linear ? x * up.x + y * up.y : X * x + Y * y;
    if (Math.abs(out) < 1e-6 * (c.linear ? 1 : far)) return null;
    if (out < 0) { x = -x; y = -y; }
    return { ...base, u: { x, y }, E: { x: 0, y: 0 }, R: 0, away: 1 };
  }
  const D = pointOf(doc, f.pivot)!, E = { x: D.x - O.x, y: D.y - O.y }, rx = X - E.x, ry = Y - E.y, R = Math.hypot(rx, ry), out = c.linear ? -ry * up.x + rx * up.y : -X * ry + Y * rx;
  if (R < 1e-6 || Math.abs(out) < 1e-6 * (c.linear ? R : far * R)) return null;
  return { ...base, u: { x: 0, y: 0 }, E, R, away: out > 0 ? 1 : -1 };
}

/** mm percorsi dal rullo per ogni unità di alzata */
const unitOf = (S: { f: Follower; R: number }) => (S.f.type === "slide" ? 1 : S.R * rad);
/** legge con l'alzata in mm per una punteria e in gradi per una leva, comunque sia scritta */
function ruleOf(doc: MechDoc, c: MCam, S: { f: Follower; R: number }): CamLaw | string {
  const law = camLaw(doc, c), k = unitOf(S);
  if (typeof law === "string" || !law.own || !c.mm) return law;
  return { ...law, top: law.top / k, at: (u) => { const [s, v, a] = law.at(u); return [s / k, v / k, a / k]; } };
}

/** verso in cui il cedente si allontana dalla camma: una direzione del foglio, o il senso di rotazione della sua leva */
export function followerDir(doc: MechDoc, c: MCam): { x: number; y: number; link?: string; sign: number } | null {
  const S = setup(doc, c);
  return S && { ...S.u, sign: S.away, ...(S.f.type === "rocker" ? { link: S.f.link.id } : {}) };
}

/** null se la camma non è definita: cedente senza guida o senza asta a telaio, tipo non adatto, alzata senza verso */
export function camMotion(doc: MechDoc, c: MCam): CamMotion | null {
  const S = setup(doc, c), rule = S && ruleOf(doc, c, S);
  if (!S || !rule || typeof rule === "string") return null;
  const { f, X, Y, dir, along, up, u, E, R, away } = S, s0 = rule.at(rule.phase)[0], linear = !!c.linear, r = c.roller, per = linear ? 1 : rad, slide = f.type === "slide";
  const body = followerBody(doc, c, f), M0 = body && pointOf(doc, body.point)!, arm = M0 && { x: M0.x - S.Q.x, y: M0.y - S.Q.y };
  const law = (phi: number) => rule.at(phi / per);
  /** punto del cedente che nella posizione disegnata è in (x, y), quando l'alzata vale s */
  const pose = (x: number, y: number, s: number): XY => {
    if (slide) return { x: x + (s - s0) * u.x, y: y + (s - s0) * u.y };
    const v = turned(x - E.x, y - E.y, away * (s - s0) * rad);
    return { x: E.x + v.x, y: E.y + v.y };
  };
  /** velocità e accelerazione di un punto (x, y) del cedente */
  const rates = (x: number, y: number, v: number, a: number): [number, number, number, number] => {
    if (slide) return [v * u.x, v * u.y, a * u.x, a * u.y];
    const w = away * v * rad, al = away * a * rad, rx = x - E.x, ry = y - E.y;
    return [-w * ry, w * rx, -al * ry - w * w * rx, al * rx - w * w * ry];
  };
  /** dove sta il punto della spinta sul corpo del cedente */
  const share = (x: number, y: number, s: number): [number, number] => {
    if (!arm) return [0, 0];
    const q = pose(X, Y, s), m = slide ? arm : { x: E.x - q.x, y: E.y - q.y }, L2 = m.x * m.x + m.y * m.y, wx = x - q.x, wy = y - q.y;
    return [(wx * m.x + wy * m.y) / L2, (wy * m.x - wx * m.y) / L2];
  };
  // da che parte sta il materiale rispetto alla tangente
  const hand = linear ? (along.y * up.x - along.x * up.y > 0 ? 1 : -1) : dir;

  /** rullo con il centro in (x0, y0); `out` −1 se tocca il profilo dall'interno */
  const roller = (x0: number, y0: number, out = 1) => (phi: number): CamPoint => {
    const [s, v, a] = law(phi), { x, y } = pose(x0, y0, s), [dx, dy, ddx, ddy] = rates(x, y, v, a);
    // tangente e curvatura della curva primitiva, tolto il moto della camma
    const tx = linear ? dx - along.x : dx + dir * y, ty = linear ? dy - along.y : dy - dir * x, T = Math.hypot(tx, ty) || 1;
    const cx = linear ? ddx : ddx + 2 * dir * dy - x, cy = linear ? ddy : ddy - 2 * dir * dx - y;
    const nx = (-out * hand * ty) / T, ny = (out * hand * tx) / T, curv = -(cx * nx + cy * ny) / (T * T);
    const [mx, my] = slide ? [u.x, u.y] : [-(y - E.y) / Math.hypot(x - E.x, y - E.y), (x - E.x) / Math.hypot(x - E.x, y - E.y)], [al, be] = share(x, y, s);
    return { x, y, dx, dy, ddx, ddy, nx, ny, tx: tx / T, ty: ty / T, al, be, press: Math.acos(Math.min(1, Math.abs(nx * mx + ny * my))),
      rho: curv > 1e-9 ? 1 / curv - r : Infinity, rho2: c.type === "groove" && curv < -1e-9 ? -1 / curv - r : Infinity };
  };
  const low = pose(X, Y, 0), top = rule.top, pitch = linear ? low.x * up.x + low.y * up.y : Math.hypot(low.x, low.y);
  const base = pitch - r;
  let mate: CamMotion["mate"];
  if (c.type === "rib") {
    // il rullo interno sta di fronte a quello esterno, nella direzione in cui si muove il cedente
    if (!(c.rib! > 0)) return null;
    const gap = c.rib! + 2 * r, x = X - gap * (slide ? u.x : (-away * (Y - E.y)) / R), y = Y - gap * (slide ? u.y : (away * (X - E.x)) / R);
    mate = { at: roller(x, y, -1), base: base - c.rib!, gap, x, y };
  } else if (c.type === "twin") {
    // il secondo rullo tocca il raggio base della sua camma quando il primo è in cima
    const p2 = (c.base2 ?? base) + r, q = pose(X, Y, top);
    let m: XY, gap: number;
    if (slide) {
      const e = q.x * u.y - q.y * u.x;
      if (!(p2 > Math.abs(e))) return null;
      gap = q.x * u.x + q.y * u.y + Math.sqrt(p2 * p2 - e * e);
      m = { x: X - gap * u.x, y: Y - gap * u.y };
    } else {
      const F = Math.hypot(E.x, E.y), k = (F * F + R * R - p2 * p2) / (2 * F * R), cos = -((q.x - E.x) * E.x + (q.y - E.y) * E.y) / (F * R);
      if (!(Math.abs(k) < 1)) return null;
      gap = (Math.acos(Math.max(-1, Math.min(1, cos))) + Math.acos(k)) / rad;
      const v = turned(X - E.x, Y - E.y, -away * gap * rad);
      m = { x: E.x + v.x, y: E.y + v.y };
    }
    mate = { at: roller(m.x, m.y), base: p2 - r, gap, ...m };
  }
  return { type: f.type, law: rule, linear, dir, per, phase: rule.phase * per, mark: S.mark, pitch, base, offset: slide && !linear ? Math.abs(X * u.y - Y * u.x) : 0, unit: unitOf(S), along, up, body,
    at: roller(X, Y), ...(mate ? { mate } : {}) };
}

/**
 * Spostamento del cedente che porta la camma al raggio base `base`, con la camma ferma nella posizione disegnata.
 * Dà punto e direzione del moto alla frazione f; null se il cedente non ci arriva.
 */
export function camPath(doc: MechDoc, c: MCam, base: number): ((f: number) => [number, number, number, number]) | null {
  const S = setup(doc, c), rule = S && ruleOf(doc, c, S);
  if (!S || !rule || typeof rule === "string") return null;
  const { f, O, X, Y, up, u, E, R, away } = S, s0 = rule.at(rule.phase)[0], pitch = base + c.roller, height = X * up.x + Y * up.y;
  if (f.type === "slide") {
    const now = X * u.x + Y * u.y, e = X * u.y - Y * u.x;
    if (!c.linear && !(pitch > Math.abs(e))) return null;
    const zero = c.linear ? now + (pitch - height) / (u.x * up.x + u.y * up.y) : Math.sqrt(pitch * pitch - e * e), move = zero + s0 - now;
    if (!c.linear && !(zero + s0 > 0)) return null;
    return (k) => [O.x + X + k * move * u.x, O.y + Y + k * move * u.y, u.x, u.y];
  }
  const rx = X - E.x, ry = Y - E.y, F = Math.hypot(E.x, E.y);
  let now: number, zero: number;
  if (c.linear) {
    const v = (pitch - (E.x * up.x + E.y * up.y)) / R;
    now = Math.asin(Math.max(-1, Math.min(1, (rx * up.x + ry * up.y) / R))); zero = Math.abs(v) < 1 ? Math.asin(v) : NaN;
  } else {
    // angolo nella cerniera tra il centro della camma e il braccio: cresce allontanandosi
    now = Math.acos(Math.max(-1, Math.min(1, -(rx * E.x + ry * E.y) / (F * R))));
    const k = (F * F + R * R - pitch * pitch) / (2 * F * R);
    zero = Math.abs(k) < 1 ? Math.acos(k) : NaN;
  }
  const end = zero + s0 * rad;
  if (!(c.linear ? Math.abs(end) < Math.PI / 2 : end > 0 && end < Math.PI)) return null;
  return (k) => { const v = turned(rx, ry, away * k * (end - now)); return [O.x + E.x + v.x, O.y + E.y + v.y, -v.y / R, v.x / R]; };
}

/** porta un punto dal riferimento del foglio, con la camma a φ, a quello della camma ferma nella posizione disegnata */
function onCam(m: CamMotion, phi: number, x: number, y: number): XY {
  return m.linear ? { x: x - (phi - m.phase) * m.along.x, y: y - (phi - m.phase) * m.along.y } : turned(x, y, -m.dir * (phi - m.phase));
}
/** valori di φ da campionare: passo di circa mezzo grado, con gli estremi di ogni tratto */
function angles(m: CamMotion, step = 0.5): number[] {
  const out: number[] = [], total = m.law.steps.reduce((a, s) => a + s, 0), size = m.linear ? (total * step) / 360 : step, tiny = m.linear ? 1e-7 * total : 1e-7;
  let from = 0;
  for (const deg of m.law.steps) {
    const n = Math.max(1, Math.ceil(deg / size));
    // si resta appena dentro il tratto: agli estremi le derivate possono avere un salto
    for (let i = 0; i <= n; i++) out.push((from + Math.min(deg - tiny, Math.max(tiny, (deg * i) / n))) * m.per);
    from += deg;
  }
  return out;
}
/** profilo da lavorare, in mm dal centro, con la camma nella posizione disegnata; `inset` 0 dà la curva del centro del rullo */
export function camProfile(c: MCam, m: CamMotion, step = 0.5, inset = c.roller, k: CamContact = m): XY[] {
  const list = angles(m, step), lead = m.linear ? Math.max(2 * c.roller, 0.05 * (list[list.length - 1]! - list[0]!)) : 0;
  // una lineare prosegue piana oltre i suoi estremi, così il rullo ha dove appoggiarsi
  return (lead ? [-lead, ...list, list[list.length - 1]! + lead] : list).map((a) => { const p = k.at(a); return onCam(m, a, p.x - inset * p.nx, p.y - inset * p.ny); });
}

/** percorso dell'asse di ogni rullo visto dalla camma, nella posizione disegnata. Con una punta (raggio 0) coincide con il profilo e non c'è */
export function camPitch(c: MCam, m: CamMotion, step = 0.5): { points: XY[]; closed: boolean }[] {
  return c.roller > 0 ? (m.mate ? [m, m.mate] : [m]).map((k) => ({ points: camProfile(c, m, step, 0, k), closed: !m.linear })) : [];
}

const circle = (r: number): XY[] => Array.from({ length: 180 }, (_, i) => turned(r, 0, (i * TAU) / 180));
const reachOf = (p: XY[]) => p.reduce((a, q) => Math.max(a, Math.hypot(q.x, q.y)), 0);
/**
 * Pezzi che compongono la camma nella posizione disegnata: ognuno è una lista di contorni chiusi, il primo esterno e gli altri scavati
 * o riempiti alternativamente. `cuts` sono le curve da lavorare, senza i contorni che servono solo al disegno.
 */
export function camShape(c: MCam, m: CamMotion, step = 0.5): { solids: XY[][][]; cuts: { points: XY[]; closed: boolean }[] } {
  const p = camProfile(c, m, step), closed = !m.linear;
  if (c.type === "rib" && m.mate) {
    const q = camProfile(c, m, step, c.roller, m.mate), r = reachOf(p);
    if (m.linear) {
      // la nervatura sta sulla faccia di una piastra che la sporge dai due lati
      const h = (a: XY) => a.x * m.up.x + a.y * m.up.y, at = (a: XY, v: number): XY => ({ x: a.x + (v - h(a)) * m.up.x, y: a.y + (v - h(a)) * m.up.y }), a = p[0]!, b = p[p.length - 1]!;
      const roof = Math.max(...p.map(h)) + c.roller, floor = Math.min(0, Math.min(...q.map(h)) - 2.5 * c.roller);
      return { solids: [[[at(a, roof), at(b, roof), at(b, floor), at(a, floor)]], [[...p, ...[...q].reverse()]]], cuts: [{ points: p, closed }, { points: q, closed }] };
    }
    return { solids: [[circle(r + Math.max(2.5 * c.roller, 0.12 * r))], [p, q]], cuts: [{ points: p, closed }, { points: q, closed }] };
  }
  const other = c.type === "groove" ? camProfile(c, m, step, -c.roller) : null, cuts = [{ points: p, closed }, ...(other ? [{ points: other, closed }] : [])];
  if (m.linear) {
    // il pezzo va dal profilo alla retta della guida; con la gola prosegue oltre
    const h = (q: XY) => q.x * m.up.x + q.y * m.up.y, at = (q: XY, v: number): XY => ({ x: q.x + (v - h(q)) * m.up.x, y: q.y + (v - h(q)) * m.up.y }), a = p[0]!, b = p[p.length - 1]!;
    if (!other) return { solids: [[[...p, at(b, 0), at(a, 0)]]], cuts };
    const roof = Math.max(...other.map(h)) + c.roller;
    return { solids: [[[at(a, roof), at(b, roof), at(b, 0), at(a, 0)], [...p, ...[...other].reverse()]]], cuts };
  }
  if (other) { const r = reachOf(other); return { solids: [[circle(r + Math.max(c.roller, 0.08 * r)), other, p]], cuts }; }
  if (c.type === "twin" && m.mate) { const q = camProfile(c, m, step, c.roller, m.mate); return { solids: [[q], [p]], cuts: [...cuts, { points: q, closed }] }; }
  return { solids: [[p]], cuts };
}
/** porta sul foglio un punto della camma, data la posizione dei punti del meccanismo */
export function camPlace(doc: MechDoc, c: MCam, m: CamMotion, pos: (id: string) => XY): (p: XY) => XY {
  const O = pos(c.pivot), t = m.linear ? 0 : turnOf(doc, c, m, pos);
  return (p) => { const v = turned(p.x, p.y, t); return { x: O.x + v.x, y: O.y + v.y }; };
}
/** rotazione della camma rispetto alla posizione disegnata, rad */
export function turnOf(doc: MechDoc, c: MCam, m: CamMotion, pos: (id: string) => XY): number {
  const O = pos(c.pivot), M = pos(m.mark), O0 = pointOf(doc, c.pivot)!, M0 = pointOf(doc, m.mark)!, ux = M0.x - O0.x, uy = M0.y - O0.y, dx = M.x - O.x, dy = M.y - O.y;
  return Math.atan2(ux * dy - uy * dx, ux * dx + uy * dy);
}
/** coordinata di legge con i punti del meccanismo in `pos` */
export function camAngle(doc: MechDoc, c: MCam, m: CamMotion, pos: (id: string) => XY): number {
  if (!m.linear) return m.phase + m.dir * turnOf(doc, c, m, pos);
  const O = pos(c.pivot), O0 = pointOf(doc, c.pivot)!;
  return m.phase + (O.x - O0.x) * m.along.x + (O.y - O0.y) * m.along.y;
}

export interface CamReport {
  /** angolo di pressione massimo (gradi) e punto della legge in cui cade */
  press: number; pressAt: number;
  /** raggio di curvatura minimo del profilo dov'è convesso, mm; negativo se c'è sottotaglio */
  radius: number; radiusAt: number;
  /** alzata massima, nell'unità della legge */
  lift: number;
  /** distanza massima dei profili dal centro, mm */
  outer: number;
}
export function camReport(c: MCam, m: CamMotion): CamReport {
  const r: CamReport = { press: 0, pressAt: 0, radius: Infinity, radiusAt: 0, lift: m.law.top, outer: 0 };
  scan(c, m, (at, press, rho, far) => {
    if (press > r.press) { r.press = press; r.pressAt = at; }
    if (rho < r.radius) { r.radius = rho; r.radiusAt = at; }
    r.outer = Math.max(r.outer, far);
  });
  r.press /= rad;
  return r;
}
/** angolo di pressione massimo e raggio minimo del profilo in ogni tratto; `ends` sono i gradi in cui finiscono */
export function camParts(c: MCam, m: CamMotion, ends: number[]): { press: number; radius: number }[] {
  const out = ends.map(() => ({ press: 0, radius: Infinity }));
  scan(c, m, (at, press, rho) => out.forEach((x, i) => {
    if (at < (i ? ends[i - 1]! : 0) - 1e-6 || at > ends[i]! + 1e-6) return;
    x.press = Math.max(x.press, press / rad); x.radius = Math.min(x.radius, rho);
  }));
  return out;
}
/** percorre il profilo: punto della legge, angolo di pressione in radianti, raggio, distanza dal centro */
function scan(c: MCam, m: CamMotion, see: (at: number, press: number, rho: number, far: number) => void) {
  const list = angles(m), n = list.length;
  for (const k of m.mate ? [m, m.mate] : [m]) list.forEach((a, i) => {
    const p = k.at(a), last = i === n - 1;
    let rho = Math.min(p.rho, p.rho2);
    // tra due tratti la direzione può cambiare di colpo: lo spigolo convesso non si può seguire
    const next = list[(i + 1) % n]!, gap = next - a, small = Math.abs(gap) < 1e-6 * (m.linear ? list[n - 1]! : 1) || (!m.linear && last);
    if (small && !(m.linear && last)) {
      const q = k.at(next);
      const bend = (q.nx - p.nx) * p.tx + (q.ny - p.ny) * p.ty;
      if (bend > 0.002 || (c.type === "groove" && bend < -0.002)) rho = Math.min(rho, -c.roller);
    }
    see(a / m.per, p.press, rho, Math.hypot(p.x, p.y) + (c.type === "groove" ? c.roller : -c.roller));
  });
}
/** spessore minimo e massimo di una nervatura, mm: dove la spinta è inclinata i due fianchi si avvicinano */
export function ribRange(c: MCam, m: CamMotion): [number, number] {
  const p = camProfile(c, m, 3), q = camProfile(c, m, 1, c.roller, m.mate!), w = p.map((a) => q.reduce((d, b, i) => {
    const e = q[(i + 1) % q.length]!, ux = e.x - b.x, uy = e.y - b.y, t = Math.max(0, Math.min(1, ((a.x - b.x) * ux + (a.y - b.y) * uy) / (ux * ux + uy * uy || 1)));
    if (m.linear && i === q.length - 1) return d;
    return Math.min(d, Math.hypot(b.x + t * ux - a.x, b.y + t * uy - a.y));
  }, Infinity));
  return [Math.min(...w), Math.max(...w)];
}
/** angolo di pressione oltre il quale il cedente rischia di impuntarsi, gradi */
export const pressLimit = (m: CamMotion) => (m.type === "slide" ? 30 : 45);

/** alzata (mm percorsi dal cedente) e angolo di pressione (gradi) in ogni posizione del ciclo */
export function camSeries(doc: MechDoc, cy: Cycle, c: MCam): { lift: number[]; press: number[] } {
  const m = camMotion(doc, c), lift: number[] = [], press: number[] = [];
  if (m) for (const s of cy.samples) {
    const phi = camAngle(doc, c, m, (id) => { const i = cy.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; });
    lift.push(m.law.at(phi / m.per)[0] * m.unit); press.push(m.at(phi).press / rad);
  }
  return { lift, press };
}
