/** Esportazione DXF (R12, millimetri, scala 1:1): assi delle aste, cerniere, guide, traiettorie, quote. */
import { arms, coil } from "./torsion";
import { contourOf } from "./outline";
import { camMarks, corePoints, isCamBody, type MechDoc, type MRef, dist, gasBody, guideOf, pointOf, slotEnds } from "./doc";
import { beltRun } from "./belts";
import { features, onArc } from "./skeleton";
import { slotPath } from "./slots";
import { isFull, keyPoints, movedRef } from "./refs";

interface XY { x: number; y: number }
const n = (v: number) => (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6);
/** R12 non conosce l'Unicode: i caratteri accentati si scrivono come \U+XXXX, i caratteri di controllo si tolgono */
const text = (s: string) => s.replace(/[\u0000-\u001f]/g, " ").replace(/[^\u0020-\u007e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);

const LAYERS: [string, number][] = [["ASTE", 7], ["ASOLE", 6], ["CILINDRI", 4], ["CERNIERE", 1], ["CAMME", 4], ["CAMME_ASSE_RULLO", 5], ["TRASMISSIONI", 30], ["GUIDE", 8], ["TRAIETTORIE", 5], ["QUOTE", 3], ["NOMI", 2], ["SCHELETRO", 9]];

export function toDxf(doc: MechDoc, pos: (id: string) => XY, traces: XY[][], travel: ReadonlyMap<string, readonly [number, number]>, cams: { cuts: { points: XY[]; closed: boolean }[]; pitch?: { points: XY[]; closed: boolean }[]; rollers: (XY & { r: number })[] }[] = [], gears: XY[][] = []): string {
  const e: string[] = [];
  const pts = [...doc.points.map((p) => pos(p.id)), ...traces.flat(), ...cams.flatMap((c) => [...c.cuts, ...(c.pitch ?? [])].flatMap((x) => x.points))];
  const span = pts.length ? Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y)) : 100;
  const u = Math.max(1, span / 100); // misura dei simboli e dei testi, proporzionata al disegno
  const line = (l: string, a: XY, b: XY) => e.push(`0\nLINE\n8\n${l}\n10\n${n(a.x)}\n20\n${n(a.y)}\n30\n0.0\n11\n${n(b.x)}\n21\n${n(b.y)}\n31\n0.0`);
  const circle = (l: string, c: XY, r: number) => e.push(`0\nCIRCLE\n8\n${l}\n10\n${n(c.x)}\n20\n${n(c.y)}\n30\n0.0\n40\n${n(r)}`);
  /** arco antiorario dalla direzione di p a quella di q */
  const arc = (l: string, c: XY, r: number, p: XY, q: XY) => { const g = (v: XY) => ((Math.atan2(v.y - c.y, v.x - c.x) * 180) / Math.PI + 360) % 360; e.push(`0\nARC\n8\n${l}\n10\n${n(c.x)}\n20\n${n(c.y)}\n30\n0.0\n40\n${n(r)}\n50\n${n(g(p))}\n51\n${n(g(q))}`); };
  const label = (l: string, p: XY, t: string) => e.push(`0\nTEXT\n8\n${l}\n10\n${n(p.x)}\n20\n${n(p.y)}\n30\n0.0\n40\n${n(2 * u)}\n1\n${text(t)}`);
  const poly = (l: string, p: XY[]) => e.push(`0\nPOLYLINE\n8\n${l}\n66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n0\n${p.map((q) => `0\nVERTEX\n8\n${l}\n10\n${n(q.x)}\n20\n${n(q.y)}\n30\n0.0`).join("\n")}\n0\nSEQEND\n8\n${l}`);

  /** geometria importata, com'era */
  function imported(on: string, r: MRef) {
    const [p, q, z] = keyPoints(r) as [XY, XY, XY];
    if ("l" in r) line(on, p, q);
    else if ("a" in r) { if (isFull(r.a)) circle(on, p, r.a[2]!); else arc(on, p, r.a[2]!, q, z); }
    else if ("p" in r) poly(on, Array.from({ length: r.p.length / 2 }, (_, i) => ({ x: r.p[2 * i]!, y: r.p[2 * i + 1]! })));
    else e.push(`0\nPOINT\n8\n${on}\n10\n${n(p.x)}\n20\n${n(p.y)}\n30\n0.0`);
  }
  const parts = doc.links.flatMap((l) => { const refs = contourOf(doc, l); return refs ? [{ l, refs }] : []; });
  for (const { l, refs } of parts) {
    const o = pos(l.points[0]!), b = pos(l.points[1]!), t = Math.atan2(b.y - o.y, b.x - o.x) - ((l.sketch?.turn ?? 0) * Math.PI) / 180;
    for (const r of refs) imported("CONTORNI", movedRef(r, o.x, o.y, t));
  }
  for (const l of doc.links) {
    if (isCamBody(doc, l)) continue;
    const p = corePoints(doc, l).map(pos);
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      line("ASTE", p[i]!, p[j]!);
      if (p.length === 2) label("QUOTE", { x: (p[i]!.x + p[j]!.x) / 2 + u, y: (p[i]!.y + p[j]!.y) / 2 + u }, dist(p[i]!, p[j]!).toFixed(1).replace(".", ","));
    }
  }
  for (const s of doc.slots) {
    const w = slotPath(pos(s.a), pos(s.b), s.c ? pos(s.c) : undefined), h = s.width / 2, L = w.length;
    const [al, bl, ar, br] = [w.at(0, h), w.at(L, h), w.at(0, -h), w.at(L, -h)] as [XY, XY, XY, XY];
    if (w.arc) for (const [p, q] of [[al, bl], [ar, br]] as [XY, XY][]) { const r = Math.hypot(p.x - w.arc.c.x, p.y - w.arc.c.y); if (w.arc.dir > 0) arc("ASOLE", w.arc.c, r, p, q); else arc("ASOLE", w.arc.c, r, q, p); }
    else { line("ASOLE", al, bl); line("ASOLE", ar, br); }
    arc("ASOLE", w.at(0), h, al, ar); arc("ASOLE", w.at(L), h, br, bl);
  }
  for (const c of cams) {
    for (const x of c.cuts) poly("CAMME", x.closed ? [...x.points, x.points[0]!] : x.points);
    for (const x of c.pitch ?? []) poly("CAMME_ASSE_RULLO", x.closed ? [...x.points, x.points[0]!] : x.points);
    for (const r of c.rollers) if (r.r > 0) circle("CAMME", r, r.r);
  }
  for (const b of doc.belts) {
    for (const w of b.wheels) circle("TRASMISSIONI", pos(w.point), w.d / 2);
    const run = beltRun(doc, b);
    if (typeof run !== "string") run.stops.forEach((x, i, all) => line("TRASMISSIONI", x.to, all[(i + 1) % all.length]!.from));
  }
  for (const g of gears) poly("INGRANAGGI", [...g, g[0]!]);
  const ends = new Set([...slotEnds(doc), ...camMarks(doc)]);
  for (const c of doc.cylinders) {
    line("CILINDRI", pos(c.a), pos(c.b));
    label("NOMI", { x: (pos(c.a).x + pos(c.b).x) / 2 + u, y: (pos(c.a).y + pos(c.b).y) / 2 - 3 * u }, c.name);
  }
  for (const r of doc.springs) {
    const a = pos(r.a), b = pos(r.b), L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ear = Math.min(3 * u, L * 0.18), h = 1.8 * u;
    /** punto a distanza `t` lungo la molla e `v` di lato */
    const at = (t: number, v: number): XY => ({ x: a.x + (t * (b.x - a.x) - v * (b.y - a.y)) / L, y: a.y + (t * (b.y - a.y) + v * (b.x - a.x)) / L });
    if (r.type === "damp") {
      const end = gasBody(r, L, ear), head = (ear + end) / 2;
      poly("MOLLE", [at(end, -h), at(ear, -h), at(ear, h), at(end, h)]); line("MOLLE", a, at(ear, 0)); line("MOLLE", at(head, 0), b); line("MOLLE", at(head, -h * 0.8), at(head, h * 0.8));
    } else if (r.type === "gas") {
      const end = gasBody(r, L, ear);
      poly("MOLLE", [at(ear, -h), at(end, -h), at(end, h), at(ear, h), at(ear, -h)]); line("MOLLE", a, at(ear, 0)); line("MOLLE", at(end, 0), b);
    } else poly("MOLLE", [a, at(ear, 0), ...Array.from({ length: 16 }, (_, i) => at(ear + ((i + 0.5) / 16) * (L - 2 * ear), i % 2 ? h : -h)), at(L - ear, 0), b]);
    label("NOMI", at(L / 2, 3 * u), r.name);
  }
  for (const t of doc.torsions) {
    const o = pos(t.at), g = arms(doc, t, pos), on = (deg: number, r: number): XY => ({ x: o.x + r * Math.cos((deg * Math.PI) / 180), y: o.y + r * Math.sin((deg * Math.PI) / 180) });
    poly("MOLLE", coil(t, g).map((p) => on(p.deg, p.r * u)));
    label("NOMI", on((g.a + g.b) / 2 + 180, 12 * u), t.name);
  }
  for (const p of doc.points) {
    if (ends.has(p.id)) continue;
    const q = pos(p.id), g = guideOf(doc, p.id);
    circle("CERNIERE", q, 1.2 * u);
    if (p.kind === "ground") {
      const a = { x: q.x - 2 * u, y: q.y - 3.5 * u }, b = { x: q.x + 2 * u, y: q.y - 3.5 * u };
      line("CERNIERE", q, a); line("CERNIERE", a, b); line("CERNIERE", b, q);
    }
    if (g?.on.type === "ground") {
      const th = (g.on.angle * Math.PI) / 180, o = pointOf(doc, p.id)!, [lo, hi] = travel.get(p.id) ?? [0, 0];
      const m = (s: number): XY => ({ x: o.x + s * Math.cos(th), y: o.y + s * Math.sin(th) });
      line("GUIDE", m(lo - 5 * u), m(hi + 5 * u));
    }
    label("NOMI", { x: q.x + 2 * u, y: q.y + 2 * u }, p.name);
  }
  if (doc.skeleton) {
    const k = features(doc.skeleton);
    for (const l of k.lines) line("SCHELETRO", l.a, l.b);
    for (const a of k.arcs) if (a.sweep > 6.283) circle("SCHELETRO", a.c, a.r); else arc("SCHELETRO", a.c, a.r, onArc(a, a.from), onArc(a, a.from + a.sweep));
    for (const r of doc.skeleton.refs ?? []) imported("SCHELETRO", r);
    for (const q of doc.skeleton.nodes) if (q.mark) e.push(`0\nPOINT\n8\nSCHELETRO\n10\n${n(q.x)}\n20\n${n(q.y)}\n30\n0.0`);
  }
  for (const t of traces) if (t.length > 1) poly("TRAIETTORIE", t);
  const names = [...LAYERS, ...(parts.length ? [["CONTORNI", 7] as const] : []), ...(gears.length ? [["INGRANAGGI", 7] as const] : []), ...(doc.springs.length || doc.torsions.length ? [["MOLLE", 92] as const] : [])], layers = names.map(([name, color]) => `0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS`).join("\n");
  return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n${names.length}\n${layers}\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${e.join("\n")}\n0\nENDSEC\n0\nEOF\n`;
}
