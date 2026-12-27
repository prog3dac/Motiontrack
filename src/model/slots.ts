/** Geometria di un'asola: diritta tra i centri `a` e `b`, oppure ad arco attorno a `c`. */
interface XY { x: number; y: number }

export interface SlotPath {
  /** corsa del perno, mm: distanza tra i centri degli estremi misurata lungo l'asse */
  length: number;
  /** raggio dell'asse, 0 se è diritta */
  radius: number;
  /** centro dell'arco e verso in cui lo si percorre da a verso b: +1 antiorario */
  arc?: { c: XY; dir: 1 | -1 };
  /** posizione lungo l'asse del punto più vicino a `p`; fuori da 0…length se è oltre un estremo */
  along(p: XY): number;
  /** punto dell'asse, spostato di `side` mm a sinistra del verso a → b */
  at(s: number, side?: number): XY;
}

export function slotPath(a: XY, b: XY, c?: XY): SlotPath {
  const R = c ? Math.hypot(a.x - c.x, a.y - c.y) : 0;
  if (c && R > 1e-9) {
    const t0 = Math.atan2(a.y - c.y, a.x - c.x);
    const turn = (p: XY) => { const d = Math.atan2(p.y - c.y, p.x - c.x) - t0; return Math.atan2(Math.sin(d), Math.cos(d)); };
    const sweep = turn(b), w = sweep < 0 ? -1 : 1, length = Math.abs(sweep) * R;
    return {
      length, radius: R, arc: { c, dir: w },
      along: (p) => {
        // gli angoli si contano a partire dal centro dell'arco: così il salto di 360° sta dalla parte opposta
        const d = turn(p) - sweep / 2, k = Math.atan2(Math.sin(d), Math.cos(d));
        return w * k * R + length / 2;
      },
      at: (s, side = 0) => { const t = t0 + (w * s) / R, r = R - w * side; return { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) }; },
    };
  }
  const L = Math.hypot(b.x - a.x, b.y - a.y), ux = L ? (b.x - a.x) / L : 1, uy = L ? (b.y - a.y) / L : 0;
  return { length: L, radius: 0, along: (p) => (p.x - a.x) * ux + (p.y - a.y) * uy, at: (s, side = 0) => ({ x: a.x + ux * s - uy * side, y: a.y + uy * s + ux * side }) };
}

/** punto dell'asse più vicino a `p`, dentro l'asola */
export function nearestInSlot(w: SlotPath, p: XY): XY { return w.at(Math.min(w.length, Math.max(0, w.along(p)))); }
