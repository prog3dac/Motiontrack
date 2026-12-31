/**
 * Contorno vero di una ruota dentata: evolvente a 20°, testa m, piede 1,25 m, senza correzione né gioco. Il piede di una ruota esterna è quello
 * che lascia una dentiera con lo spigolo arrotondato (ISO 53, profilo A), quindi sotto 17 denti c'è anche il sottotaglio.
 */
import type { MBeltWheel } from "./doc";

interface XY { x: number; y: number }
export const PRESSURE = (20 * Math.PI) / 180;
const ROOT = 1.25, FILLET = 0.38, RING_FILLET = 0.25;
const inv = (a: number) => Math.tan(a) - a;

/** mezzo angolo del dente esterno al raggio `R`, per una ruota da `z` denti con raggio primitivo `r`: per una corona è mezzo vano */
export function halfTooth(z: number, r: number, R: number): number {
  return Math.PI / (2 * z) + inv(PRESSURE) - inv(Math.acos(Math.min(1, (r * Math.cos(PRESSURE)) / R)));
}
/** punti di mezzo profilo, dal centro del vano (esterna) o del dente (corona) verso l'altro: raggio e angolo dal centro del dente esterno equivalente */
type Polar = [R: number, half: number];

/** piede lasciato dalla dentiera: angolo dal centro del vano. `b` va da 0, sul fondo, a 90° − α, dove comincia il fianco */
function trochoid(m: number, r: number, b: number): Polar {
  const rho = FILLET * m, depth = (ROOT - FILLET) * m, u = (Math.PI * m) / 4 - depth * Math.tan(PRESSURE) - rho / Math.cos(PRESSURE);
  const X = depth * Math.tan(b), x = X + rho * Math.sin(b), y = -depth - rho * Math.cos(b);
  return [Math.hypot(x, r + y), Math.atan2(x, r + y) - (X - u) / r];
}
const flank = (z: number, r: number, from: number, to: number, n: number): Polar[] => {
  // a passo costante lungo la retta d'azione i punti si infittiscono dove la curva è più stretta
  const rb = r * Math.cos(PRESSURE), t = (R: number) => Math.sqrt(Math.max(0, R * R - rb * rb)), a = t(from), b = t(to);
  return Array.from({ length: n + 1 }, (_, i) => { const R = Math.hypot(rb, a + ((b - a) * i) / n); return [R, halfTooth(z, r, R)]; });
};

/** dove finisce il piede: parametro della dentiera e raggio a cui comincia l'evolvente */
function footEnd(m: number, z: number): [b: number, R: number] {
  const r = (m * z) / 2, rb = r * Math.cos(PRESSURE), top = Math.PI / 2 - PRESSURE, half = Math.PI / z;
  const root = (b: number): Polar => { const [R, s] = trochoid(m, r, b); return [R, half - s]; };
  // senza sottotaglio il raccordo arriva tangente al fianco, dove finisce il tratto dritto della dentiera
  if (r * Math.sin(PRESSURE) ** 2 >= (ROOT - FILLET * (1 - Math.sin(PRESSURE))) * m) return [top, root(top)[0]];
  // con il sottotaglio il piede attraversa il fianco prima di finire: da lì in su resta l'evolvente
  const beyond = (b: number) => { const [R, h] = root(b); return R > rb && h >= halfTooth(z, r, R); };
  let end = top;
  for (let i = 1; i <= 400; i++) if (beyond((top * i) / 400)) { let lo = (top * (i - 1)) / 400, hi = (top * i) / 400; for (let j = 0; j < 50; j++) { const c = (lo + hi) / 2; if (beyond(c)) hi = c; else lo = c; } end = hi; break; }
  return [end, root(end)[0]];
}
/** mezzo dente esterno, dal fondo alla testa: raggio e angolo dal centro del dente */
function outerHalf(m: number, z: number, n: number): Polar[] {
  const r = (m * z) / 2, [end, from] = footEnd(m, z);
  const foot = Array.from({ length: n + 1 }, (_, i): Polar => { const [R, s] = trochoid(m, r, (end * i) / n); return [R, Math.PI / z - s]; });
  // con pochissimi denti la testa finirebbe a punta: ci si ferma dove i fianchi si incontrano
  let tip = r + m;
  if (halfTooth(z, r, tip) < 0) { let lo = r, hi = tip; for (let j = 0; j < 60; j++) { const c = (lo + hi) / 2; if (halfTooth(z, r, c) < 0) hi = c; else lo = c; } tip = lo; }
  return [...foot, ...flank(z, r, from, tip, n).slice(1)];
}
/** testa di una corona: si accorcia se il fianco comincia più in fuori, o se toccherebbe il raccordo al piede del pignone, con un piccolo margine perché lo spigolo ci passa accanto anche fuori dalla retta d'azione */
export function ringTip(m: number, z: number, pinions: number[]): number {
  const r = (m * z) / 2, rb = r * Math.cos(PRESSURE);
  return Math.max(r - m, rb, ...pinions.map((p) => Math.hypot(rb, ((m * (z - p)) / 2) * Math.sin(PRESSURE) + Math.sqrt(Math.max(0, footEnd(m, p)[1] ** 2 - ((m * p * Math.cos(PRESSURE)) / 2) ** 2)) + 0.06 * m)));
}
/** mezzo vano di una corona, dalla testa dei denti al fondo: raggio e angolo dal centro del vano */
function ringHalf(m: number, z: number, pinions: number[], n: number): Polar[] {
  const r = (m * z) / 2, rb = r * Math.cos(PRESSURE), bottom = r + ROOT * m;
  // il centro del raccordo sta sull'evolvente spostata in dentro del raggio
  let rho = RING_FILLET * m;
  const mid = (q: number) => halfTooth(z, r, bottom - q) - q / rb;
  if (mid(rho) < 0) { let lo = 0, hi = rho; for (let j = 0; j < 50; j++) { const c = (lo + hi) / 2; if (mid(c) < 0) hi = c; else lo = c; } rho = lo; }
  const Rc = bottom - rho, side = mid(rho), t = Math.sqrt(Rc * Rc - rb * rb), start = Math.hypot(rb, t + rho);
  const c: XY = { x: Rc * Math.cos(side), y: Rc * Math.sin(side) }, h = halfTooth(z, r, start), p: XY = { x: start * Math.cos(h), y: start * Math.sin(h) };
  const a0 = Math.atan2(p.y - c.y, p.x - c.x), k = Math.max(3, Math.ceil(n / 2));
  const bend = Array.from({ length: k }, (_, i): Polar => { const a = a0 + ((side - a0) * (i + 1)) / k, x = c.x + rho * Math.cos(a), y = c.y + rho * Math.sin(a); return [Math.hypot(x, y), Math.atan2(y, x)]; });
  return [...flank(z, r, ringTip(m, z, pinions), start, n), ...bend];
}

/** contorno chiuso dei denti attorno all'origine, con un dente centrato su `phase` (rad). `pinions`: denti delle ruote che girano dentro la corona */
export function gearOutline(m: number, w: Pick<MBeltWheel, "z" | "ring">, phase = 0, pinions: number[] = []): XY[] {
  const z = w.z!, n = Math.max(8, Math.min(40, Math.ceil(6 * Math.sqrt(m)))), out: XY[] = [], step = (2 * Math.PI) / z;
  const add = (R: number, t: number) => { const x = R * Math.cos(t), y = R * Math.sin(t), l = out[out.length - 1]; if (!l || Math.hypot(l.x - x, l.y - y) > 1e-7) out.push({ x, y }); };
  /** arco di raccordo tra due punti allo stesso raggio, senza gli estremi */
  const land = (R: number, a: number, b: number) => { const k = Math.ceil(Math.abs(b - a) / Math.max(2e-4, 2 * Math.acos(1 - Math.min(1, 0.002 / R)))); for (let i = 1; i < k; i++) add(R, a + ((b - a) * i) / k); };
  // si percorre l'elemento pieno di un dente esterno: per la corona è il suo vano, spostato di mezzo passo
  const half = w.ring ? ringHalf(m, z, pinions, n) : outerHalf(m, z, n), [low, wide] = half[0]!, [high, tight] = half[half.length - 1]!;
  for (let i = 0; i < z; i++) {
    const c = phase + (i + (w.ring ? 0.5 : 0)) * step;
    for (const [R, h] of half) add(R, c - h);
    land(high, c - tight, c + tight);
    for (const [R, h] of [...half].reverse()) add(R, c + h);
    land(low, c + wide, c + step - wide);
  }
  const a = out[0]!, l = out[out.length - 1]!;
  if (Math.hypot(a.x - l.x, a.y - l.y) < 1e-7) out.pop();
  return out;
}
