/**
 * Lettura di un DXF di testo: geometrie piane viste dall'alto, con i blocchi già aperti. Niente viene interpretato:
 * le geometrie restano com'erano, quello che non si può leggere viene contato.
 */
import { angle, boxOf, extentOf, isFull, type Box, type RefShape, TAU, tidy } from "./refs";
import type { MRef } from "./doc";

interface XY { x: number; y: number }
type Affine = [number, number, number, number, number, number];
type Tag = [number, string];
interface Entity { type: string; tags: Tag[]; /** vertici di una POLYLINE */ kids?: Entity[] }

export interface DxfLayer { name: string; count: number; /** visibile nel file */ on: boolean }
export interface DxfFile {
  /** millimetri per unità del file; null se il file non la dichiara */
  unit: number | null;
  layers: DxfLayer[];
  items: { layer: string; ref: RefShape }[];
  /** quello che non è entrato, per tipo */
  skipped: [string, number][];
}
/** oltre, il foglio diventa lento */
export const MAX_REFS = 20000;
/** contorno di un elemento: si ridisegna a ogni fotogramma */
export const MAX_PART = 3000;
const MAX_ITEMS = 200000;
export const UNITS: [string, number][] = [["Millimetri", 1], ["Centimetri", 10], ["Metri", 1000], ["Pollici", 25.4], ["Piedi", 304.8]];
const INSUNITS: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };
const KIND: Record<string, string> = { TEXT: "testi", MTEXT: "testi", ATTRIB: "testi", ATTDEF: "testi", DIMENSION: "quote", ARC_DIMENSION: "quote", LEADER: "richiami", MULTILEADER: "richiami", MLEADER: "richiami", TOLERANCE: "richiami", HATCH: "tratteggi", "3DSOLID": "solidi 3D", BODY: "solidi 3D", REGION: "regioni", "3DFACE": "facce 3D", MESH: "facce 3D", IMAGE: "immagini" };
const SILENT = new Set(["VIEWPORT", "SEQEND", "VERTEX"]);

/** testo del file: UTF-8 dalle versioni recenti, Windows-1252 da quelle vecchie */
export function dxfText(data: Uint8Array): string {
  const head = String.fromCharCode(...data.subarray(0, 22));
  if (head.startsWith("AutoCAD Binary DXF")) throw new Error("è un DXF binario: salvalo dal CAD come DXF di testo (ASCII)");
  if (/^AC\d{4}/.test(head)) throw new Error("è un DWG: salvalo dal CAD come DXF");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(data); } catch { return new TextDecoder("windows-1252").decode(data); }
}

const mul = (m: Affine, n: Affine): Affine => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const put = (m: Affine, p: XY): XY => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
const SAME: Affine = [1, 0, 0, 1, 0, 0], FLIP: Affine = [-1, 0, 0, 1, 0, 0];

/** curva `f` tra due parametri, spezzata finché lo scarto dalla corda non è trascurabile */
function flatten(f: (t: number) => XY, stops: number[], tol: number): XY[] {
  const out = [f(stops[0]!)];
  const run = (t0: number, a: XY, t1: number, b: XY, depth: number) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y), off = (p: XY) => (L < 1e-12 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L);
    const tm = (t0 + t1) / 2, m = f(tm);
    if (depth > 12 || (depth > 1 && Math.max(off(m), off(f(t0 + (t1 - t0) * 0.27)), off(f(t0 + (t1 - t0) * 0.73))) < tol)) { out.push(b); return; }
    run(t0, a, tm, m, depth + 1); run(tm, m, t1, b, depth + 1);
  };
  for (let i = 1; i < stops.length; i++) run(stops[i - 1]!, f(stops[i - 1]!), stops[i]!, f(stops[i]!), 0);
  return out;
}
const spanOf = (p: XY[]) => Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) + Math.max(...p.map((q) => q.y)) - Math.min(...p.map((q) => q.y));
const FINE = 1 / 8000;

/** punto di una B-spline razionale (de Boor) */
function nurbs(deg: number, knots: number[], pts: XY[], w: number[]): (t: number) => XY {
  return (t) => {
    let k = deg;
    while (k < pts.length - 1 && t >= knots[k + 1]!) k++;
    const d = Array.from({ length: deg + 1 }, (_, j) => { const i = j + k - deg, g = w[i] ?? 1; return [pts[i]!.x * g, pts[i]!.y * g, g] as [number, number, number]; });
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = j + k - deg, den = knots[i + deg - r + 1]! - knots[i]!, a = den ? (t - knots[i]!) / den : 0;
      d[j] = [0, 1, 2].map((q) => (1 - a) * d[j - 1]![q]! + a * d[j]![q]!) as [number, number, number];
    }
    const [x, y, g] = d[deg]!;
    return { x: x / g, y: y / g };
  };
}

export function readDxf(text: string): DxfFile {
  const rows = text.split(/\r\n|\r|\n/), tags: Tag[] = [];
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const c = Number(rows[i]!.trim());
    if (!Number.isInteger(c) || !rows[i]!.trim()) { if (!tags.length || i > rows.length - 4) break; throw new Error(`il DXF è danneggiato alla riga ${i + 1}`); }
    tags.push([c, rows[i + 1]!]);
  }
  if (!tags.some(([c, v]) => c === 0 && v.trim() === "SECTION")) throw new Error("non è un DXF di testo");

  // --- struttura: un oggetto per ogni codice 0 ---
  let unit: number | null = null, section = "", block: { base: XY; list: Entity[] } | null = null, parent: Entity | null = null;
  const main: Entity[] = [], blocks = new Map<string, { base: XY; list: Entity[] }>(), off = new Set<string>(), known: string[] = [];
  const val = (e: Entity, code: number) => e.tags.find(([c]) => c === code)?.[1].trim();
  const num = (e: Entity, code: number, or = 0) => { const v = val(e, code), n = v === undefined || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : or; };
  const layerName = (s: string | undefined) => (s || "0").replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  const layerOf = (e: Entity) => layerName(val(e, 8));
  for (let i = 0; i < tags.length;) {
    let j = i + 1;
    if (tags[i]![0] !== 0) { i++; continue; }
    while (j < tags.length && tags[j]![0] !== 0) j++;
    const e: Entity = { type: tags[i]![1].trim().toUpperCase(), tags: tags.slice(i + 1, j) };
    i = j;
    if (e.type === "SECTION") {
      section = val(e, 2) ?? "";
      if (section === "HEADER") { const at = e.tags.findIndex(([c, v]) => c === 9 && v.trim() === "$INSUNITS"); if (at >= 0) unit = INSUNITS[Number(e.tags[at + 1]?.[1])] ?? null; }
    } else if (e.type === "ENDSEC") { section = ""; parent = null; }
    else if (section === "TABLES") {
      if (e.type !== "LAYER") continue;
      const name = layerName(val(e, 2));
      known.push(name);
      if (num(e, 62, 7) < 0 || num(e, 70) & 1 || name.toLowerCase() === "defpoints") off.add(name);
    } else if (section === "BLOCKS" && e.type === "BLOCK") blocks.set((val(e, 2) ?? "").toUpperCase(), block = { base: { x: num(e, 10), y: num(e, 20) }, list: [] });
    else if (section === "BLOCKS" && e.type === "ENDBLK") { block = null; parent = null; }
    else if (section === "ENTITIES" || (section === "BLOCKS" && block)) {
      if (e.type === "VERTEX" && parent) { parent.kids!.push(e); continue; }
      parent = null;
      if (e.type === "POLYLINE") { e.kids = []; parent = e; }
      (section === "ENTITIES" ? main : block!.list).push(e);
    }
  }

  // --- geometrie ---
  const items: DxfFile["items"] = [], lost = new Map<string, number>(), miss = (k: string) => void lost.set(k, (lost.get(k) ?? 0) + 1);
  const add = (layer: string, ref: RefShape) => { if (items.push({ layer, ref }) > MAX_ITEMS) throw new Error("ha troppe geometrie: riduci il disegno nel CAD"); };
  const line = (layer: string, a: XY, b: XY) => { if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-9) add(layer, { l: [a.x, a.y, b.x, b.y] }); };
  const curve = (layer: string, p: XY[]) => { const q = p.filter((v, i) => !i || Math.hypot(v.x - p[i - 1]!.x, v.y - p[i - 1]!.y) > 1e-9); if (q.length > 1) add(layer, { p: q.flatMap((v) => [v.x, v.y]) }); };
  function arc(layer: string, m: Affine, c: XY, r: number, from: number, sweep: number) {
    if (!(r > 1e-9) || !(sweep > 1e-9)) return;
    const u = Math.hypot(m[0], m[1]), v = Math.hypot(m[2], m[3]), on = (t: number) => put(m, { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) });
    // una scala diversa sui due assi fa di un cerchio un'ellisse
    if (Math.abs(u - v) > 1e-6 * Math.max(u, v) || Math.abs(m[0] * m[2] + m[1] * m[3]) > 1e-6 * u * v) { curve(layer, flatten(on, [0, 1, 2, 3, 4].map((i) => from + (sweep * i) / 4), r * Math.max(u, v) * 2 * FINE)); return; }
    const o = put(m, c), p = on(m[0] * m[3] - m[1] * m[2] < 0 ? from + sweep : from);
    add(layer, { a: [o.x, o.y, r * u, sweep >= TAU - 1e-9 ? 0 : Math.atan2(p.y - o.y, p.x - o.x), Math.min(TAU, sweep)] });
  }
  function bulged(layer: string, m: Affine, v: (XY & { b: number })[], closed: boolean) {
    for (let i = 0; i < v.length - (closed ? 0 : 1); i++) {
      const p = v[i]!, q = v[(i + 1) % v.length]!, L = Math.hypot(q.x - p.x, q.y - p.y);
      if (L < 1e-9) continue;
      if (Math.abs(p.b) < 1e-9) { line(layer, put(m, p), put(m, q)); continue; }
      const t = 4 * Math.atan(Math.abs(p.b)), [a, b] = p.b > 0 ? [p, q] : [q, p], h = 0.5 / Math.tan(t / 2), c = { x: (a.x + b.x) / 2 - (b.y - a.y) * h, y: (a.y + b.y) / 2 + (b.x - a.x) * h };
      arc(layer, m, c, L / (2 * Math.sin(t / 2)), Math.atan2(a.y - c.y, a.x - c.x), t);
    }
  }
  /** coppie x, y di un codice ripetuto, con il valore di `extra` che le segue */
  function pairs(e: Entity, code: number, extra = -1): (XY & { b: number })[] {
    const out: (XY & { b: number })[] = [];
    for (const [c, v] of e.tags) if (c === code) out.push({ x: Number(v), y: 0, b: 0 }); else if (c === code + 10 && out.length) out[out.length - 1]!.y = Number(v); else if (c === extra && out.length) out[out.length - 1]!.b = Number(v);
    return out;
  }
  function draw(e: Entity, m0: Affine, inherit: string | null, depth: number) {
    if (num(e, 67) === 1 || num(e, 60) === 1) return;
    const own = layerOf(e), layer = own === "0" && inherit !== null ? inherit : own, nz = num(e, 230, 1), known3 = ["LINE", "POINT", "SPLINE"].includes(e.type);
    if (SILENT.has(e.type)) return;
    // visto da sotto, il sistema dell'oggetto ha la X rovesciata; se è inclinato non è una geometria del piano
    if (!known3 && Math.abs(nz) < 0.9999 && ["CIRCLE", "ARC", "LWPOLYLINE", "POLYLINE", "INSERT", "ELLIPSE"].includes(e.type)) { miss("geometrie fuori dal piano"); return; }
    const m = nz < 0 && !known3 && e.type !== "ELLIPSE" ? mul(m0, FLIP) : m0, deg = Math.PI / 180;
    switch (e.type) {
      case "LINE": line(layer, put(m, { x: num(e, 10), y: num(e, 20) }), put(m, { x: num(e, 11), y: num(e, 21) })); return;
      case "POINT": { const p = put(m, { x: num(e, 10), y: num(e, 20) }); add(layer, { x: [p.x, p.y] }); return; }
      case "CIRCLE": arc(layer, m, { x: num(e, 10), y: num(e, 20) }, num(e, 40), 0, TAU); return;
      case "ARC": { const from = num(e, 50) * deg, s = angle(num(e, 51) * deg - from); arc(layer, m, { x: num(e, 10), y: num(e, 20) }, num(e, 40), from, s < 1e-9 ? TAU : s); return; }
      case "LWPOLYLINE": bulged(layer, m, pairs(e, 10, 42), !!(num(e, 70) & 1)); return;
      case "POLYLINE": {
        if (num(e, 70) & 80) { miss("facce 3D"); return; }
        bulged(layer, m, e.kids!.filter((k) => !(num(k, 70) & 16)).map((k) => ({ x: num(k, 10), y: num(k, 20), b: num(k, 42) })), !!(num(e, 70) & 1)); return;
      }
      case "ELLIPSE": {
        const c = { x: num(e, 10), y: num(e, 20) }, a = { x: num(e, 11), y: num(e, 21) }, k = num(e, 40, 1) * (nz < 0 ? -1 : 1), from = num(e, 41), to = num(e, 42, TAU), s = Math.abs(to - from) >= TAU - 1e-6 ? TAU : angle(to - from), R = Math.hypot(a.x, a.y);
        if (!(R > 1e-9) || !s) return;
        if (Math.abs(Math.abs(k) - 1) < 1e-9) { arc(layer, mul(m, [a.x / R, a.y / R, (-a.y * k) / R, (a.x * k) / R, c.x, c.y]), { x: 0, y: 0 }, R, from, s); return; }
        const f = (t: number) => put(m, { x: c.x + a.x * Math.cos(t) - a.y * k * Math.sin(t), y: c.y + a.y * Math.cos(t) + a.x * k * Math.sin(t) }), stops = [0, 1, 2, 3, 4].map((i) => from + (s * i) / 4);
        curve(layer, flatten(f, stops, spanOf(stops.map(f)) * FINE)); return;
      }
      case "SPLINE": {
        const ctl = pairs(e, 10), fit = pairs(e, 11), deg = num(e, 71, 3), knots = e.tags.filter(([c]) => c === 40).map(([, v]) => Number(v)), w = e.tags.filter(([c]) => c === 41).map(([, v]) => Number(v));
        if (ctl.length > deg && deg > 0 && knots.length >= ctl.length + deg + 1) {
          const f = nurbs(deg, knots, ctl, w), stops = [...new Set(knots.slice(deg, ctl.length + 1))];
          if (stops.length > 1) { curve(layer, flatten((t) => put(m, f(t)), stops, spanOf(ctl.map((p) => put(m, p))) * FINE)); return; }
        }
        if (fit.length > 1) {
          // senza poli: una curva morbida per i punti dati
          const p = fit.map((q) => put(m, q)), closed = !!(num(e, 70) & 1), at = (i: number) => p[closed ? ((i % p.length) + p.length) % p.length : Math.max(0, Math.min(p.length - 1, i))]!;
          const f = (t: number): XY => { const i = Math.min(Math.floor(t), p.length - (closed ? 1 : 2)), u = t - i, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], h = (k: "x" | "y") => b[k] + (u * (c[k] - a[k] + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])))) / 2; return { x: h("x"), y: h("y") }; };
          curve(layer, flatten(f, Array.from({ length: p.length + (closed ? 1 : 0) }, (_, i) => i), spanOf(p) * FINE)); return;
        }
        miss("curve non leggibili"); return;
      }
      case "INSERT": {
        const b = blocks.get((val(e, 2) ?? "").toUpperCase());
        if (!b) { miss("riferimenti esterni"); return; }
        if (depth > 15) { miss("blocchi annidati"); return; }
        const t = num(e, 50) * deg, cs = Math.cos(t), sn = Math.sin(t), nx = Math.max(1, num(e, 70, 1)), ny = Math.max(1, num(e, 71, 1)), sx = num(e, 41, 1) || 1, sy = num(e, 42, 1) || 1;
        if (nx * ny > MAX_REFS) throw new Error("ha troppe geometrie: riduci il disegno nel CAD");
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
          const at = mul([cs, sn, -sn, cs, num(e, 10), num(e, 20)], [sx, 0, 0, sy, i * num(e, 44), j * num(e, 45)]), n = mul(m, mul(at, [1, 0, 0, 1, -b.base.x, -b.base.y]));
          for (const k of b.list) draw(k, n, layer, depth + 1);
        }
        return;
      }
      default: miss(KIND[e.type] ?? "altri oggetti");
    }
  }
  for (const e of main) draw(e, SAME, null, 0);
  const good = items.filter((x) => Object.values(x.ref)[0]!.every(Number.isFinite)), count = new Map<string, number>();
  for (const x of good) count.set(x.layer, (count.get(x.layer) ?? 0) + 1);
  return { unit, items: good, layers: [...new Set([...known, ...count.keys()])].filter((n) => count.has(n)).map((name) => ({ name, count: count.get(name)!, on: !off.has(name) })), skipped: [...lost] };
}

const chosen = (f: DxfFile, layers: ReadonlySet<string>) => f.items.filter((x) => layers.has(x.layer)).map((x) => x.ref);
/** ingombro dei layer scelti, nelle unità del file */
export const dxfExtent = (f: DxfFile, layers: ReadonlySet<string>): Box | null => extentOf(chosen(f, layers).map(boxOf));
/** geometrie dei layer scelti in millimetri, senza i doppioni esatti; con `center` il centro del disegno va nell'origine */
export function dxfRefs(f: DxfFile, o: { layers: ReadonlySet<string>; unit: number; center?: boolean }): RefShape[] {
  const b = o.center ? dxfExtent(f, o.layers) : null, cx = b ? (b.x0 + b.x1) / 2 : 0, cy = b ? (b.y0 + b.y1) / 2 : 0, seen = new Set<string>(), out: RefShape[] = [];
  const all = (v: number[]) => v.map((n, i) => tidy((n - (i % 2 ? cy : cx)) * o.unit)), fine = (t: number) => Math.round(t * 1e10) / 1e10;
  for (const r of chosen(f, o.layers)) {
    const n: RefShape = "l" in r ? { l: all(r.l) } : "p" in r ? { p: all(r.p) } : "x" in r ? { x: all(r.x) } : { a: [...all(r.a.slice(0, 2)), tidy(r.a[2]! * o.unit), isFull(r.a) ? 0 : fine(angle(r.a[3]!)), isFull(r.a) ? TAU : fine(r.a[4]!)] };
    if (("l" in n && n.l[0] === n.l[2] && n.l[1] === n.l[3]) || ("a" in n && !n.a[2])) continue;
    const key = "l" in n && (n.l[0]! > n.l[2]! || (n.l[0] === n.l[2] && n.l[1]! > n.l[3]!)) ? JSON.stringify({ l: [n.l[2], n.l[3], n.l[0], n.l[1]] }) : JSON.stringify(n);
    if (!seen.has(key)) { seen.add(key); out.push(n); }
  }
  return out;
}
/** con gli id, dopo quelle che ci sono già */
export function withIds(list: RefShape[], old: readonly MRef[] = []): MRef[] {
  let n = Math.max(0, ...old.map((r) => Number(r.id.slice(1))));
  return list.map((r) => ({ id: `d${++n}`, ...r }) as MRef);
}
