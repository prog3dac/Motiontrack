/**
 * Camme a disco con rullo: dalla legge di alzata al moto del rullo, alla curva primitiva e al profilo.
 * Il moto si descrive nel riferimento del foglio, con origine nel centro della camma e l'angolo di legge φ in radianti;
 * girando all'indietro di φ si ottiene la curva sulla camma ferma nella posizione disegnata.
 */
import { corePoints, dist, guideOf, linkOf, type MCam, type MCamStep, type MechDoc, type MLink, pointOf } from "../model/doc";
import type { Cycle, Sample } from "./cycle";
import { profile } from "./drive";

interface XY { x: number; y: number }
const TAU = 2 * Math.PI, rad = Math.PI / 180;
const wrap = (d: number) => ((d % 360) + 360) % 360;

/** alzata al grado `deg` della legge e sue derivate rispetto all'angolo in radianti */
export function lawAt(law: MCamStep[], deg: number): [number, number, number] {
  let u = wrap(deg), from = law[law.length - 1]!.to;
  for (const [i, s] of law.entries()) {
    if (u < s.deg || i === law.length - 1) {
      const h = s.to - from, w = s.deg * rad;
      if (!h) return [s.to, 0, 0];
      const [p, v, a] = profile(s.profile, Math.min(1, u / s.deg));
      return [from + h * p, (h * v) / w, (h * a) / (w * w)];
    }
    u -= s.deg; from = s.to;
  }
  return [0, 0, 0];
}

/** come si muove il rullo: su una guida fissa, oppure con un'asta che gira attorno a una cerniera a telaio */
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
/** verso in cui si legge la legge: quello del motore, +1 antiorario */
export function camDir(doc: MechDoc, c: MCam): 1 | -1 {
  const m = doc.motors.find((x) => x.link === c.link);
  return (m ? (m.swing ? m.swing.angle : m.rpm) < 0 : c.cw) ? -1 : 1;
}

export interface CamPoint {
  /** centro del rullo rispetto al centro della camma, derivata prima e seconda rispetto a φ */
  x: number; y: number; dx: number; dy: number; ddx: number; ddy: number;
  /** normale alla curva primitiva, verso l'esterno */
  nx: number; ny: number;
  /** curvatura della curva primitiva, 1/mm: positiva dov'è convessa */
  curv: number;
  /** angolo di pressione tra la normale e la direzione in cui si muove il rullo, rad */
  press: number;
}
export interface CamMotion {
  type: Follower["type"];
  dir: 1 | -1;
  /** angolo di legge nella posizione disegnata, rad */
  phase: number;
  /** punto del corpo più lontano dal centro: ne misura la rotazione */
  mark: string;
  /** distanza del rullo dal centro ad alzata zero, mm: raggio base più raggio del rullo */
  pitch: number;
  base: number;
  /** distanza della guida dal centro della camma, mm (0 per i bilancieri) */
  offset: number;
  /** mm percorsi dal rullo per ogni unità di alzata: 1 su guida, l'arco di un grado su bilanciere */
  unit: number;
  at(phi: number): CamPoint;
}

/** null se la camma non è definita: rullo senza guida o asta a telaio, centro e rullo sovrapposti, alzata senza verso */
export function camMotion(doc: MechDoc, c: MCam): CamMotion | null {
  const f = followerOf(doc, c), l = linkOf(doc, c.link), O = pointOf(doc, c.pivot), Q = pointOf(doc, c.point);
  if (!f || !l || !O || !Q || !c.law.length) return null;
  const mark = corePoints(doc, l).reduce((a, b) => (dist(pointOf(doc, b)!, O) > dist(pointOf(doc, a)!, O) + 1e-9 ? b : a), c.pivot);
  const X = Q.x - O.x, Y = Q.y - O.y, far = Math.hypot(X, Y);
  if (mark === c.pivot || far < 1e-6) return null;
  const dir = camDir(doc, c), s0 = lawAt(c.law, c.phase)[0];
  let world: (deg: number) => [number, number, number, number, number, number], along: (x: number, y: number) => [number, number], unit = 1, offset = 0;
  if (f.type === "slide") {
    // l'alzata va dalla parte che allontana il rullo dal centro
    let ux = Math.cos(f.angle * rad), uy = Math.sin(f.angle * rad);
    const out = X * ux + Y * uy;
    if (Math.abs(out) < 1e-6 * far) return null;
    if (out < 0) { ux = -ux; uy = -uy; }
    offset = Math.abs(X * uy - Y * ux);
    world = (deg) => { const [s, v, a] = lawAt(c.law, deg); return [X + (s - s0) * ux, Y + (s - s0) * uy, v * ux, v * uy, a * ux, a * uy]; };
    along = () => [ux, uy];
  } else {
    const D = pointOf(doc, f.pivot)!, ex = D.x - O.x, ey = D.y - O.y, rx = X - ex, ry = Y - ey, R = Math.hypot(rx, ry), side = -X * ry + Y * rx;
    if (R < 1e-6 || Math.abs(side) < 1e-6 * far * R) return null;
    const sg = side > 0 ? 1 : -1;
    unit = R * rad;
    world = (deg) => {
      const [s, v, a] = lawAt(c.law, deg), t = sg * (s - s0) * rad, w = sg * v * rad, al = sg * a * rad, cs = Math.cos(t), sn = Math.sin(t);
      const px = cs * rx - sn * ry, py = sn * rx + cs * ry;
      return [ex + px, ey + py, -w * py, w * px, -al * py - w * w * px, al * px - w * w * py];
    };
    along = (x, y) => [-(y - ey) / R, (x - ex) / R];
  }
  const at = (phi: number): CamPoint => {
    const [x, y, dx, dy, ddx, ddy] = world(phi / rad);
    // tangente della curva sulla camma, vista dal foglio: W′ − dir·J·W
    const tx = dx + dir * y, ty = dy - dir * x, T = Math.hypot(tx, ty) || 1, nx = (-dir * ty) / T, ny = (dir * tx) / T;
    const cx = ddx + 2 * dir * dy - x, cy = ddy - 2 * dir * dx - y, [ax, ay] = along(x, y);
    return { x, y, dx, dy, ddx, ddy, nx, ny, curv: -(cx * nx + cy * ny) / (T * T), press: Math.acos(Math.min(1, Math.abs(nx * ax + ny * ay))) };
  };
  // posizione ad alzata zero, anche se la legge non ci passa mai
  const low = f.type === "slide" ? (() => { const [ux, uy] = along(X, Y); return Math.hypot(X - s0 * ux, Y - s0 * uy); })() : lowRocker(doc, f, O, Q, s0);
  return { type: f.type, dir, phase: c.phase * rad, mark, pitch: low, base: low - c.roller, offset, unit, at };
}
function lowRocker(doc: MechDoc, f: Follower & { type: "rocker" }, O: XY, Q: XY, s0: number): number {
  const p = rollerAt(doc, f, O, Q, -s0);
  return Math.hypot(p.x - O.x, p.y - O.y);
}
/** posizione del rullo dopo un'alzata `s` in più rispetto a Q, con il bilanciere */
function rollerAt(doc: MechDoc, f: Follower & { type: "rocker" }, O: XY, Q: XY, s: number): XY {
  const D = pointOf(doc, f.pivot)!, rx = Q.x - D.x, ry = Q.y - D.y, sg = -(Q.x - O.x) * ry + (Q.y - O.y) * rx > 0 ? 1 : -1, t = sg * s * rad;
  return { x: D.x + Math.cos(t) * rx - Math.sin(t) * ry, y: D.y + Math.sin(t) * rx + Math.cos(t) * ry };
}

/** distanza dal centro che il rullo deve avere nella posizione disegnata perché ad alzata zero sia `pitch`; null se non ci arriva */
export function rollerDistance(doc: MechDoc, c: MCam, pitch: number): number | null {
  const f = followerOf(doc, c), m = camMotion(doc, c), O = pointOf(doc, c.pivot)!, Q = pointOf(doc, c.point)!, s0 = lawAt(c.law, c.phase)[0];
  if (!f || !m) return null;
  if (f.type === "slide") return pitch > m.offset ? Math.hypot(m.offset, Math.sqrt(pitch ** 2 - m.offset ** 2) + s0) : null;
  const D = pointOf(doc, f.pivot)!, R = dist(D, Q), F = dist(D, O), k = (F * F + R * R - pitch * pitch) / (2 * F * R);
  if (!(Math.abs(k) < 1)) return null;
  // angolo in D tra telaio e bilanciere: cresce con l'alzata
  const g = Math.acos(k) + s0 * rad;
  return g < Math.PI ? Math.sqrt(F * F + R * R - 2 * F * R * Math.cos(g)) : null;
}

/** punto della camma ferma nella posizione disegnata, a `inset` mm dalla curva primitiva verso l'interno */
function onCam(m: CamMotion, phi: number, inset: number): XY {
  const p = m.at(phi), t = -m.dir * (phi - m.phase), c = Math.cos(t), s = Math.sin(t), x = p.x - inset * p.nx, y = p.y - inset * p.ny;
  return { x: c * x - s * y, y: s * x + c * y };
}
/** angoli di legge da campionare, rad: passo di circa mezzo grado, con gli estremi di ogni tratto */
function angles(law: MCamStep[], step = 0.5): number[] {
  const out: number[] = [];
  let from = 0;
  for (const s of law) {
    const n = Math.max(1, Math.ceil(s.deg / step));
    // si resta appena dentro il tratto: agli estremi le derivate possono avere un salto
    for (let i = 0; i <= n; i++) out.push((from + Math.min(s.deg - 1e-7, Math.max(1e-7, (s.deg * i) / n))) * rad);
    from += s.deg;
  }
  return out;
}
/** profilo da lavorare, in mm dal centro, con la camma nella posizione disegnata; `inset` 0 dà la curva del centro del rullo */
export const camProfile = (c: MCam, m: CamMotion, step = 0.5, inset = c.roller): XY[] => angles(c.law, step).map((a) => onCam(m, a, inset));

export interface CamReport {
  /** angolo di pressione massimo e angolo di legge in cui cade, gradi */
  press: number; pressAt: number;
  /** raggio di curvatura minimo del profilo dov'è convesso, mm; negativo se c'è sottotaglio */
  radius: number; radiusAt: number;
  /** alzata massima, nell'unità della legge */
  lift: number;
  /** distanza massima del profilo dal centro, mm */
  outer: number;
}
export function camReport(c: MCam, m: CamMotion): CamReport {
  const r: CamReport = { press: 0, pressAt: 0, radius: Infinity, radiusAt: 0, lift: Math.max(...c.law.map((s) => s.to)), outer: 0 }, list = angles(c.law);
  list.forEach((a, i) => {
    const p = m.at(a), q = m.at(list[(i + 1) % list.length]!);
    if (p.press > r.press) { r.press = p.press; r.pressAt = a / rad; }
    let rho = p.curv > 1e-9 ? 1 / p.curv - c.roller : Infinity;
    // spigolo convesso tra due tratti: la normale salta nel verso in cui gira la curva
    const next = list[(i + 1) % list.length]!, gap = next - a, small = Math.abs(gap) < 1e-6 || gap < -TAU + 1e-6;
    if (small && -m.dir * (p.nx * q.ny - p.ny * q.nx) > 0.002) rho = -c.roller;
    if (rho < r.radius) { r.radius = rho; r.radiusAt = a / rad; }
    r.outer = Math.max(r.outer, Math.hypot(p.x, p.y) - c.roller);
  });
  r.press /= rad;
  return r;
}
/** angolo di pressione oltre il quale il cedente rischia di impuntarsi, gradi */
export const pressLimit = (m: CamMotion) => (m.type === "slide" ? 30 : 45);

/** alzata (mm percorsi dal rullo) e angolo di pressione (gradi) in ogni posizione del ciclo */
export function camSeries(doc: MechDoc, cy: Cycle, c: MCam): { lift: number[]; press: number[] } {
  const m = camMotion(doc, c), lift: number[] = [], press: number[] = [];
  if (m) for (const s of cy.samples) {
    const phi = camAngle(doc, cy, s, c, m);
    lift.push(lawAt(c.law, phi / rad)[0] * m.unit); press.push(m.at(phi).press / rad);
  }
  return { lift, press };
}
/** angolo di legge nella posizione `s`, rad */
function camAngle(doc: MechDoc, cy: Cycle, s: Sample, c: MCam, m: CamMotion): number {
  const i = cy.index.get(m.mark)! * 2, o = cy.index.get(c.pivot)! * 2, M = pointOf(doc, m.mark)!, O = pointOf(doc, c.pivot)!;
  const ux = M.x - O.x, uy = M.y - O.y, dx = s.q[i]! - s.q[o]!, dy = s.q[i + 1]! - s.q[o + 1]!;
  return m.phase + m.dir * Math.atan2(ux * dy - uy * dx, ux * dx + uy * dy);
}
