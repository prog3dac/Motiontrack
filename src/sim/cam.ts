/**
 * Camme: dalla legge di alzata al moto del cedente, al punto di contatto e al profilo.
 * Il moto si descrive nel riferimento del foglio, con origine nel punto `pivot` della camma nella posizione disegnata, in funzione
 * della coordinata di legge φ: radianti per una camma che gira, mm per una lineare. Togliendo il moto della camma si ha il profilo.
 */
import { type CamType, corePoints, dist, guideOf, linkOf, type MCam, type MCamStep, type MechDoc, type MLink, pointOf } from "../model/doc";
import type { Cycle } from "./cycle";
import { profile } from "./drive";

interface XY { x: number; y: number }
const TAU = 2 * Math.PI, rad = Math.PI / 180;
const wrap = (d: number) => ((d % 360) + 360) % 360;
const turned = (x: number, y: number, t: number): XY => ({ x: Math.cos(t) * x - Math.sin(t) * y, y: Math.sin(t) * x + Math.cos(t) * y });

/**
 * Alzata nel punto `at` della legge (gradi, o mm per una camma lineare) e sue derivate rispetto a φ.
 * La legge di una camma che gira si ripete; quella di una lineare parte da zero e agli estremi resta ferma.
 */
export function lawAt(law: MCamStep[], at: number, linear = false): [number, number, number] {
  if (linear && at <= 0) return [0, 0, 0];
  let u = linear ? at : wrap(at), from = linear ? 0 : law[law.length - 1]!.to;
  for (const [i, s] of law.entries()) {
    if (u < s.deg || (!linear && i === law.length - 1)) {
      const h = s.to - from, w = s.deg * (linear ? 1 : rad);
      if (!h) return [s.to, 0, 0];
      const [p, v, a] = profile(s.profile, Math.min(1, u / s.deg));
      return [from + h * p, (h * v) / w, (h * a) / (w * w)];
    }
    u -= s.deg; from = s.to;
  }
  return [from, 0, 0];
}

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
  const m = c.linear ? undefined : doc.motors.find((x) => x.link === c.link);
  return (m ? (m.swing ? m.swing.angle : m.rpm) < 0 : c.cw) ? -1 : 1;
}

/** tipi adatti a come si muovono la camma e il suo cedente */
export function camTypes(doc: MechDoc, c: MCam): CamType[] {
  return c.linear ? ["roller", "groove"] : followerOf(doc, c)?.type === "rocker" ? ["roller", "flat", "groove", "ring", "twin"] : ["roller", "flat", "groove", "ring", "twin", "yoke"];
}
/** la camma trattiene il cedente anche quando questo tenderebbe a staccarsi */
export const isPositive = (c: MCam) => c.type === "groove" || c.type === "twin" || c.type === "yoke";
/** il cedente tocca con una faccia piana invece che con un rullo */
export const isFlat = (c: MCam) => c.type === "flat" || c.type === "yoke";

/** seconda metà della legge di una camma a quadro: quanto sale una faccia, tanto scende l'altra */
export function mirrorLaw(half: MCamStep[]): MCamStep[] {
  const top = half[half.length - 1]!.to;
  return [...half.map((s) => ({ ...s })), ...half.map((s) => ({ ...s, to: top - s.to }))];
}
/** s(φ + 180°) = alzata − s(φ): solo così la larghezza tra le due facce resta costante */
export function isMirrorLaw(law: MCamStep[]): boolean {
  const n = law.length / 2, half = law.slice(0, n), same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return Number.isInteger(n) && n > 0 && same(half.reduce((a, s) => a + s.deg, 0), 180) &&
    mirrorLaw(half).every((s, i) => { const o = law[i]!; return same(s.deg, o.deg) && same(s.to, o.to) && s.profile === o.profile; });
}

/** contatto in un punto della legge, visto dal foglio */
export interface CamPoint {
  /** punto del cedente su cui agisce la spinta: il centro del rullo, o il punto toccato della faccia piana */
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
  /** posizione del contatto lungo la faccia piana, mm: dalla guida, o dalla cerniera del bilanciere */
  reach: number;
}
export interface CamContact { at(phi: number): CamPoint; /** raggio base, o altezza base di una lineare, mm */ base: number }
export interface CamMotion extends CamContact {
  type: Follower["type"];
  linear: boolean;
  dir: 1 | -1;
  /** φ per ogni grado, o mm, della legge */
  per: number;
  /** φ nella posizione disegnata */
  phase: number;
  /** secondo punto del corpo della camma: ne misura la rotazione */
  mark: string;
  /** distanza del centro del rullo (o della faccia piana) dal centro della camma ad alzata zero, mm */
  pitch: number;
  /** distanza della guida dal centro della camma, mm (0 per i bilancieri) */
  offset: number;
  /** mm percorsi dal cedente per ogni unità di alzata: 1 su guida, l'arco di un grado su bilanciere */
  unit: number;
  /** direzione in cui avanza una camma lineare, e quella che va dalla camma al cedente */
  along: XY; up: XY;
  /** secondo contatto, dalla parte opposta: il rullo della camma coniugata o l'altra faccia di una camma a quadro */
  mate?: CamContact & { /** distanza tra i due contatti (mm), o angolo tra i bracci (gradi) */ gap: number; /** il secondo punto rispetto al centro, nella posizione disegnata */ x: number; y: number };
  /** corpo del cedente, se non può girare per conto suo */
  body: { link: string; point: string } | null;
}

/** quello che serve sia al moto sia a spostare il cedente; null se la camma non è definita */
function setup(doc: MechDoc, c: MCam) {
  const f = followerOf(doc, c), l = linkOf(doc, c.link), O = pointOf(doc, c.pivot), Q = pointOf(doc, c.point);
  if (!f || !l || !O || !Q || !c.law.length || !camTypes(doc, c).includes(c.type)) return null;
  const mark = c.linear ? partner(doc, l, c.pivot) : corePoints(doc, l).reduce((a, b) => (dist(pointOf(doc, b)!, O) > dist(pointOf(doc, a)!, O) + 1e-9 ? b : a), c.pivot);
  const X = Q.x - O.x, Y = Q.y - O.y, far = Math.hypot(X, Y), dir = camDir(doc, c);
  if (!mark || mark === c.pivot || far < 1e-6) return null;
  const rail = guideOf(doc, c.pivot)?.on, th = rail?.type === "ground" ? rail.angle * rad : 0;
  const along = { x: dir * Math.cos(th), y: dir * Math.sin(th) }, side = Y * along.x - X * along.y > 0 ? 1 : -1, up = { x: -side * along.y, y: side * along.x };
  if (c.linear && Math.abs(X * up.x + Y * up.y) < 1e-6 * far) return null;
  // l'alzata allontana il cedente dalla camma; in una camma interna lo spinge verso il centro
  const inward = c.type === "ring" ? -1 : 1, s0 = lawAt(c.law, c.phase, c.linear)[0], base = { f, O, Q, X, Y, mark, dir, along, up, inward, s0 };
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

/** null se la camma non è definita: cedente senza guida o senza asta a telaio, tipo non adatto, alzata senza verso */
export function camMotion(doc: MechDoc, c: MCam): CamMotion | null {
  const S = setup(doc, c);
  if (!S) return null;
  const { f, X, Y, dir, along, up, inward, s0, u, E, R, away } = S, linear = !!c.linear, r = isFlat(c) ? 0 : c.roller, per = linear ? 1 : rad, slide = f.type === "slide";
  const body = followerBody(doc, c, f), M0 = body && pointOf(doc, body.point)!, arm = M0 && { x: M0.x - S.Q.x, y: M0.y - S.Q.y };
  const law = (phi: number) => lawAt(c.law, phi / per, linear);
  /** punto del cedente che nella posizione disegnata è in (x, y), quando l'alzata vale s */
  const pose = (x: number, y: number, s: number): XY => {
    if (slide) return { x: x + (s - s0) * inward * u.x, y: y + (s - s0) * inward * u.y };
    const v = turned(x - E.x, y - E.y, inward * away * (s - s0) * rad);
    return { x: E.x + v.x, y: E.y + v.y };
  };
  /** velocità e accelerazione di un punto (x, y) del cedente */
  const rates = (x: number, y: number, v: number, a: number): [number, number, number, number] => {
    if (slide) return [v * inward * u.x, v * inward * u.y, a * inward * u.x, a * inward * u.y];
    const w = inward * away * v * rad, al = inward * away * a * rad, rx = x - E.x, ry = y - E.y;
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

  const roller = (x0: number, y0: number) => (phi: number): CamPoint => {
    const [s, v, a] = law(phi), { x, y } = pose(x0, y0, s), [dx, dy, ddx, ddy] = rates(x, y, v, a);
    // tangente e curvatura della curva primitiva, tolto il moto della camma
    const tx = linear ? dx - along.x : dx + dir * y, ty = linear ? dy - along.y : dy - dir * x, T = Math.hypot(tx, ty) || 1;
    const cx = linear ? ddx : ddx + 2 * dir * dy - x, cy = linear ? ddy : ddy - 2 * dir * dx - y;
    const nx = (-inward * hand * ty) / T, ny = (inward * hand * tx) / T, curv = -(cx * nx + cy * ny) / (T * T);
    const [mx, my] = slide ? [u.x, u.y] : [-(y - E.y) / R, (x - E.x) / R], [al, be] = share(x, y, s);
    return { x, y, dx, dy, ddx, ddy, nx, ny, tx: tx / T, ty: ty / T, al, be, reach: 0, press: Math.acos(Math.min(1, Math.abs(nx * mx + ny * my))),
      rho: curv > 1e-9 ? 1 / curv - r : Infinity, rho2: c.type === "groove" && curv < -1e-9 ? -1 / curv - r : Infinity };
  };
  // la faccia piana contiene il braccio del bilanciere; su guida è perpendicolare alla corsa
  const face = slide ? { ...u } : (() => { const n = { x: -(Y - E.y) / R, y: (X - E.x) / R }; return n.x * E.x + n.y * E.y < 0 ? { x: -n.x, y: -n.y } : n; })();
  /** faccia piana per (x0, y0): il profilo è l'inviluppo delle sue posizioni; `side` −1 per la faccia opposta */
  const flat = (x0: number, y0: number, side: 1 | -1) => (phi: number): CamPoint => {
    const [s, v, a] = law(phi), w = slide ? 0 : inward * away * v * rad, al1 = slide ? 0 : inward * away * a * rad;
    const { x: nx, y: ny } = slide ? { x: side * face.x, y: side * face.y } : turned(face.x, face.y, inward * away * (s - s0) * rad), P = pose(x0, y0, s);
    // distanza della faccia dal centro e sue derivate; `spin` è la rotazione della normale vista dalla camma
    let h = nx * P.x + ny * P.y, h1 = side * v, h2 = side * a;
    if (!slide) { const e = nx * E.y - ny * E.x; h1 = w * e; h2 = al1 * e - w * w * h; }
    const spin = w - dir, ok = spin * dir < -1e-6, p = ok ? h1 / spin : 0, x = h * nx - p * ny, y = h * ny + p * nx;
    const [dx, dy, ddx, ddy] = rates(x, y, v, a), [al, be] = share(x, y, s);
    return { x, y, dx, dy, ddx, ddy, nx, ny, tx: dir * ny, ty: -dir * nx, al, be, press: 0, rho2: Infinity,
      rho: ok ? h + (h2 / spin - (h1 * al1) / (spin * spin)) / spin : -1, reach: slide ? (x - P.x) * -face.y + (y - P.y) * face.x : Math.hypot(x - E.x, y - E.y) * Math.sign((x - E.x) * (pose(X, Y, s).x - E.x) + (y - E.y) * (pose(X, Y, s).y - E.y)) };
  };

  const low = pose(X, Y, 0), top = Math.max(...c.law.map((s) => s.to)), pitch = linear ? low.x * up.x + low.y * up.y : !isFlat(c) ? Math.hypot(low.x, low.y)
    : slide ? low.x * u.x + low.y * u.y : Math.abs((low.x - E.x) * E.y - (low.y - E.y) * E.x) / R;
  const base = pitch - inward * r;
  let mate: CamMotion["mate"];
  if (c.type === "yoke") {
    if (!isMirrorLaw(c.law)) return null;
    const gap = 2 * base + top, x = X - gap * u.x, y = Y - gap * u.y;
    mate = { at: flat(x, y, -1), base, gap, x, y };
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
  return { type: f.type, linear, dir, per, phase: c.phase * per, mark: S.mark, pitch, base, offset: slide && !linear ? Math.abs(X * u.y - Y * u.x) : 0, unit: slide ? 1 : R * rad, along, up, body,
    at: isFlat(c) ? flat(X, Y, 1) : roller(X, Y), ...(mate ? { mate } : {}) };
}

/**
 * Spostamento del cedente che porta la camma al raggio base `base`, con la camma ferma nella posizione disegnata.
 * Dà punto e direzione del moto alla frazione f; null se il cedente non ci arriva.
 */
export function camPath(doc: MechDoc, c: MCam, base: number): ((f: number) => [number, number, number, number]) | null {
  const S = setup(doc, c);
  if (!S) return null;
  const { f, O, X, Y, up, inward, s0, u, E, R, away } = S, pitch = base + (isFlat(c) ? 0 : inward * c.roller), height = X * up.x + Y * up.y;
  if (f.type === "slide") {
    const now = X * u.x + Y * u.y, e = X * u.y - Y * u.x;
    if (!c.linear && !isFlat(c) && !(pitch > Math.abs(e))) return null;
    const zero = c.linear ? now + (pitch - height) / (u.x * up.x + u.y * up.y) : isFlat(c) ? pitch : Math.sqrt(pitch * pitch - e * e), move = zero + inward * s0 - now;
    if (!c.linear && !(zero + inward * s0 > 0)) return null;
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
    if (isFlat(c)) { const v = pitch < F ? Math.asin(pitch / F) : NaN; zero = now > Math.PI / 2 ? Math.PI - v : v; }
    else { const k = (F * F + R * R - pitch * pitch) / (2 * F * R); zero = Math.abs(k) < 1 ? Math.acos(k) : NaN; }
  }
  const end = zero + inward * s0 * rad;
  if (!(c.linear ? Math.abs(end) < Math.PI / 2 : end > 0 && end < Math.PI)) return null;
  return (k) => { const v = turned(rx, ry, away * k * (end - now)); return [O.x + E.x + v.x, O.y + E.y + v.y, -v.y / R, v.x / R]; };
}

/** porta un punto dal riferimento del foglio, con la camma a φ, a quello della camma ferma nella posizione disegnata */
function onCam(m: CamMotion, phi: number, x: number, y: number): XY {
  return m.linear ? { x: x - (phi - m.phase) * m.along.x, y: y - (phi - m.phase) * m.along.y } : turned(x, y, -m.dir * (phi - m.phase));
}
/** valori di φ da campionare: passo di circa mezzo grado, con gli estremi di ogni tratto */
function angles(c: MCam, m: CamMotion, step = 0.5): number[] {
  const out: number[] = [], total = c.law.reduce((a, s) => a + s.deg, 0), size = m.linear ? (total * step) / 360 : step, tiny = m.linear ? 1e-7 * total : 1e-7;
  let from = 0;
  for (const s of c.law) {
    const n = Math.max(1, Math.ceil(s.deg / size));
    // si resta appena dentro il tratto: agli estremi le derivate possono avere un salto
    for (let i = 0; i <= n; i++) out.push((from + Math.min(s.deg - tiny, Math.max(tiny, (s.deg * i) / n))) * m.per);
    from += s.deg;
  }
  return out;
}
/** profilo da lavorare, in mm dal centro, con la camma nella posizione disegnata; `inset` 0 dà la curva del centro del rullo */
export function camProfile(c: MCam, m: CamMotion, step = 0.5, inset = c.roller, k: CamContact = m): XY[] {
  const d = isFlat(c) ? 0 : inset, list = angles(c, m, step), lead = m.linear ? Math.max(2 * c.roller, 0.05 * (list[list.length - 1]! - list[0]!)) : 0;
  // una lineare prosegue piana oltre i suoi estremi, così il rullo ha dove appoggiarsi
  return (lead ? [-lead, ...list, list[list.length - 1]! + lead] : list).map((a) => { const p = k.at(a); return onCam(m, a, p.x - d * p.nx, p.y - d * p.ny); });
}

const circle = (r: number): XY[] => Array.from({ length: 180 }, (_, i) => turned(r, 0, (i * TAU) / 180));
const reachOf = (p: XY[]) => p.reduce((a, q) => Math.max(a, Math.hypot(q.x, q.y)), 0);
/**
 * Pezzi che compongono la camma nella posizione disegnata: ognuno è una lista di contorni chiusi, il primo esterno e gli altri scavati
 * o riempiti alternativamente. `cuts` sono le curve da lavorare, senza i contorni che servono solo al disegno.
 */
export function camShape(c: MCam, m: CamMotion, step = 0.5): { solids: XY[][][]; cuts: { points: XY[]; closed: boolean }[] } {
  const p = camProfile(c, m, step), closed = !m.linear;
  if (c.type === "ring") { const r = reachOf(p); return { solids: [[circle(r + Math.max(1.5 * c.roller, 0.12 * r)), p]], cuts: [{ points: p, closed }] }; }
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
  /** tratto toccato della faccia piana, mm: dall'asse della guida, o dalla cerniera del bilanciere */
  reach: [number, number];
}
export function camReport(c: MCam, m: CamMotion): CamReport {
  const r: CamReport = { press: 0, pressAt: 0, radius: Infinity, radiusAt: 0, lift: Math.max(...c.law.map((s) => s.to)), outer: 0, reach: [Infinity, -Infinity] }, list = angles(c, m), n = list.length;
  for (const k of m.mate ? [m, m.mate] : [m]) list.forEach((a, i) => {
    const p = k.at(a), last = i === n - 1;
    if (p.press > r.press) { r.press = p.press; r.pressAt = a / m.per; }
    let rho = Math.min(p.rho, p.rho2);
    // tra due tratti la direzione può cambiare di colpo: lo spigolo convesso non si può seguire
    const next = list[(i + 1) % n]!, gap = next - a, small = Math.abs(gap) < 1e-6 * (m.linear ? list[n - 1]! : 1) || (!m.linear && last);
    if (small && !(m.linear && last)) {
      const q = k.at(next);
      if (isFlat(c)) { if ((q.x - p.x) * p.tx + (q.y - p.y) * p.ty < -0.002 * m.base) rho = Math.min(rho, -1); }
      else { const bend = (q.nx - p.nx) * p.tx + (q.ny - p.ny) * p.ty; if (bend > 0.002 || (c.type === "groove" && bend < -0.002)) rho = Math.min(rho, -c.roller); }
    }
    if (rho < r.radius) { r.radius = rho; r.radiusAt = a / m.per; }
    r.outer = Math.max(r.outer, Math.hypot(p.x, p.y) + (isFlat(c) ? 0 : c.type === "ring" || c.type === "groove" ? c.roller : -c.roller));
    r.reach = [Math.min(r.reach[0], p.reach), Math.max(r.reach[1], p.reach)];
  });
  r.press /= rad;
  return r;
}
/** angolo di pressione oltre il quale il cedente rischia di impuntarsi, gradi */
export const pressLimit = (m: CamMotion) => (m.type === "slide" ? 30 : 45);

/** alzata (mm percorsi dal cedente) e angolo di pressione (gradi) in ogni posizione del ciclo */
export function camSeries(doc: MechDoc, cy: Cycle, c: MCam): { lift: number[]; press: number[] } {
  const m = camMotion(doc, c), lift: number[] = [], press: number[] = [];
  if (m) for (const s of cy.samples) {
    const phi = camAngle(doc, c, m, (id) => { const i = cy.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; });
    lift.push(lawAt(c.law, phi / m.per, m.linear)[0] * m.unit); press.push(m.at(phi).press / rad);
  }
  return { lift, press };
}
