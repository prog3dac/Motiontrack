import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addBelt } from "../src/model/belts";
import { addLink, addPoint, emptyDoc, pointOf } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { readDxf } from "../src/model/dxfread";
import { wheelAngles } from "../src/ui/render";
import { gearOutline, halfTooth, PRESSURE, ringTip } from "../src/model/teeth";

interface XY { x: number; y: number }
const R = (p: XY) => Math.hypot(p.x, p.y);
const place = (l: XY[], x: number, turn: number) => l.map((p) => ({ x: x + p.x * Math.cos(turn) - p.y * Math.sin(turn), y: p.x * Math.sin(turn) + p.y * Math.cos(turn) }));
function inside(l: XY[], q: XY): boolean { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i]!, b = l[j]!; if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; }
const edge = (l: XY[], q: XY) => { let m = Infinity; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[j]!, b = l[i]!, u = b.x - a.x, v = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * u + (q.y - a.y) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(q.x - a.x - t * u, q.y - a.y - t * v)); } return m; };
/** massima compenetrazione e minima distanza tra due ruote, su un passo intero */
function mesh(m: number, z1: number, z2: number, ring: boolean) {
  const a = (m * (ring ? z2 - z1 : z1 + z2)) / 2, p0 = gearOutline(m, { z: z1 }), w0 = gearOutline(m, { z: z2, ...(ring ? { ring: true } : {}) }, 0, ring ? [z1] : []);
  let deep = 0, far = 0;
  for (let k = 0; k < 12; k++) {
    // pignone nell'origine con un dente verso +x; la corona ha il centro a −a, la ruota esterna a +a con un vano verso il pignone
    const t = ((2 * Math.PI) / z1) * (k / 12), pin = place(p0, 0, t), s = ring ? Math.PI / z2 + (t * z1) / z2 : Math.PI + Math.PI / z2 - (t * z1) / z2, big = place(w0, ring ? -a : a, s);
    const near = (l: XY[]) => l.filter((q) => Math.abs(q.x - (m * z1) / 2) < 3 * m && Math.abs(q.y) < 6 * m);
    const A = near(pin), B = near(big); let gap = Infinity;
    for (const q of A) { const d = edge(big, q); gap = Math.min(gap, d); if (inside(big, q) !== ring) deep = Math.max(deep, d); }
    for (const q of B) { const d = edge(pin, q); gap = Math.min(gap, d); if (inside(pin, q)) deep = Math.max(deep, d); }
    far = Math.max(far, gap);
  }
  return { deep, far };
}

describe("contorno vero dei denti", () => {
  it("diametri di testa e di piede, numero di denti, contorno senza nodi", () => {
    for (const [m, z] of [[2, 25], [1, 17], [3, 12], [2, 8], [5, 80]] as const) {
      const l = gearOutline(m, { z }), r = l.map(R), top = Math.max(...r), low = Math.min(...r);
      if (z > 8) expect(top).toBeCloseTo((m * z) / 2 + m, 6);
      expect(low).toBeCloseTo((m * z) / 2 - 1.25 * m, 6);
      let up = 0; for (let i = 0; i < l.length; i++) if (r[i]! < (m * z) / 2 && r[(i + 1) % l.length]! >= (m * z) / 2) up++;
      expect(up).toBe(z);
    }
    const c = gearOutline(2, { z: 60, ring: true }, 0, []).map(R);
    expect(Math.min(...c)).toBeCloseTo(58, 6); expect(Math.max(...c)).toBeCloseTo(62.5, 6);
  });
  it("spessore sul primitivo metà del passo, e scartamento secondo la formula", () => {
    const m = 2, z = 25, l = gearOutline(m, { z }), r = (m * z) / 2;
    expect(2 * r * halfTooth(z, r, r)).toBeCloseTo((Math.PI * m) / 2, 9);
    // scartamento su k denti: W = m·cos α·(π(k − 0,5) + z·inv α), misurato tra due rette parallele che toccano i fianchi
    const k = 3, W = m * Math.cos(PRESSURE) * (Math.PI * (k - 0.5) + z * (Math.tan(PRESSURE) - PRESSURE)), mid = (k - 1) * Math.PI / z;
    const three = l.filter((p) => { const a = Math.atan2(p.y, p.x) - mid; return Math.abs(a) < (k * Math.PI) / z && R(p) > r - 0.6 * m; }), y = three.map((p) => -p.x * Math.sin(mid) + p.y * Math.cos(mid));
    expect(Math.max(...y) - Math.min(...y)).toBeCloseTo(W, 2);
  });
  it("piede e fianco si raccordano senza gradini; sotto 17 denti c'è il sottotaglio", () => {
    for (const z of [6, 8, 12, 16, 17, 18, 25]) {
      const l = gearOutline(1, { z }), n = l.length;
      for (let i = 0; i < n; i++) expect(Math.hypot(l[i]!.x - l[(i + 1) % n]!.x, l[i]!.y - l[(i + 1) % n]!.y), `z ${z}`).toBeLessThan(0.45);
      // larghezza minima del dente sotto il primitivo, rispetto a quella sul primitivo
      const tooth = l.filter((p) => Math.abs(Math.atan2(p.y, p.x)) < Math.PI / z - 1e-9 && p.y > 0 && R(p) < z / 2 && R(p) > z / 2 - 0.9), slim = Math.min(...tooth.map((p) => p.y)), pitch = (z / 2) * Math.sin(Math.PI / (2 * z));
      if (z <= 12) expect(slim).toBeLessThan(pitch); if (z >= 25) expect(slim).toBeGreaterThan(pitch * 0.99);
    }
  });
  it("il raccordo arriva tangente al fianco", () => {
    for (const z of [18, 25, 60]) {
      const l = gearOutline(1, { z }), n = l.length; let worst = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [l[i]!, l[(i + 1) % n]!, l[(i + 2) % n]!], r = R(b);
        // lontano dalla testa, che è l'unico spigolo vero
        if (r < z / 2 + 0.9) { const t = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x); worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(t), Math.cos(t)))); }
      }
      expect(worst, `z ${z}`).toBeLessThan(0.3);
    }
  });
  it("le ruote ingranano: si toccano sempre e non si compenetrano", () => {
    for (const [z1, z2] of [[25, 40], [12, 40], [8, 60], [17, 17]] as const) { const { deep, far } = mesh(2, z1, z2, false); expect(deep, `${z1}/${z2}`).toBeLessThan(0.006); expect(far, `${z1}/${z2}`).toBeLessThan(0.006); }
  });
  it("corona interna: ingrana, e accorcia i denti che toccherebbero il piede del pignone", () => {
    for (const [z1, z2] of [[20, 60], [12, 60], [25, 50], [17, 34]] as const) { const { deep, far } = mesh(2, z1, z2, true); expect(deep, `${z1}/${z2}`).toBeLessThan(0.008); expect(far, `${z1}/${z2}`).toBeLessThan(0.006); }
    expect(ringTip(2, 60, [40])).toBeLessThan(58.3); expect(ringTip(2, 60, [12])).toBeGreaterThan(58.1);
  });
  it("nel DXF i denti di due ruote vicine si alternano, sul loro layer; senza ruote il file è quello di prima", () => {
    const d = EXAMPLES.find((e) => e.id === "ingranaggi")!.build(), pos = (id: string) => pointOf(d, id)!;
    const all = d.belts.map((b) => { const { phases } = wheelAngles(d, b, pos); return b.wheels.map((w, i) => gearOutline(b.module!, w, phases[i]!).map((p) => ({ x: pos(w.point).x + p.x, y: pos(w.point).y + p.y }))); });
    for (const [a, b] of all as [XY[], XY[]][]) for (const [x, y] of [[a, b], [b, a]] as const) expect(Math.max(0, ...x.filter((q) => inside(y, q)).map((q) => edge(y, q)))).toBeLessThan(0.006);
    const base = toDxf(d, pos, [], new Map()), full = toDxf(d, pos, [], new Map(), [], all.flat());
    expect(base).not.toMatch(/INGRANAGGI/); expect(readDxf(full).layers.find((l) => l.name === "INGRANAGGI")!.count).toBeGreaterThan(1000);
  });
  it("corona e rinvio: le fasi del foglio fanno ingranare anche i denti veri, in ogni direzione", () => {
    for (const deg of [0, 37, 200]) {
      const d = emptyDoc(), t = (deg * Math.PI) / 180, on = (x: number) => addPoint(d, x * Math.cos(t), x * Math.sin(t), "ground").id;
      // ruota da 20, rinvio da 25, corona da 70, con modulo 2
      const [a, b, c] = [on(0), on(45), on(0)];
      addLink(d, [a, addPoint(d, 5, 30).id]); addLink(d, [c, addPoint(d, -5, 30).id]);
      addBelt(d, [{ point: a, d: 0, z: 20 }, { point: b, d: 0, z: 25 }, { point: c, d: 0, z: 70, ring: true }], 2);
      const pos = (id: string) => pointOf(d, id)!, bt = d.belts[0]!, { phases } = wheelAngles(d, bt, pos);
      const [A, B, C] = bt.wheels.map((w, i) => gearOutline(2, w, phases[i]!, [25]).map((p) => ({ x: pos(w.point).x + p.x, y: pos(w.point).y + p.y }))) as [XY[], XY[], XY[]];
      const deep = (l: XY[], into: XY[], out: boolean) => Math.max(0, ...l.filter((q) => inside(into, q) === out).map((q) => edge(into, q)));
      expect(deep(A, B, true)).toBeLessThan(0.006); expect(deep(B, A, true)).toBeLessThan(0.006);
      expect(deep(B, C, false)).toBeLessThan(0.008); expect(deep(C, B, true)).toBeLessThan(0.008);
    }
  });
});
