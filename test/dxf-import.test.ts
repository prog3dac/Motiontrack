import { describe, expect, it } from "vitest";
import { type DxfFile, dxfExtent, dxfRefs, dxfText, readDxf, withIds } from "../src/model/dxfread";
import { emptyDoc, isEmptySketch, type MechDoc, type MRef, parseDoc } from "../src/model/doc";
import { toDxf } from "../src/model/dxf";
import { boxOf, distanceTo, keyPoints, movedRef, type RefShape, refPath, TAU } from "../src/model/refs";
import { lineAngleAt, skeletonExtent, snapTo } from "../src/model/skeleton";
import { convertRefs } from "../src/sim/figures";
import { addConstraint, freedom, newDimension, removeFromShape, type Shape, skeletonShape } from "../src/sim/sketch";

const e = (type: string, ...tags: (string | number)[]) => [0, type, ...tags].join("\n");
const dxf = (entities: string[], more: { units?: number; layers?: string[]; blocks?: string[] } = {}) => [
  ...(more.units === undefined ? [] : [e("SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1027", 9, "$INSUNITS", 70, more.units), e("ENDSEC")]),
  ...(more.layers ? [e("SECTION", 2, "TABLES"), e("TABLE", 2, "LAYER"), ...more.layers, e("ENDTAB"), e("ENDSEC")] : []),
  ...(more.blocks ? [e("SECTION", 2, "BLOCKS"), ...more.blocks, e("ENDSEC")] : []),
  e("SECTION", 2, "ENTITIES"), ...entities, e("ENDSEC"), e("EOF"), ""].join("\n");
const all = (f: DxfFile) => new Set(f.layers.map((l) => l.name));
const refs = (f: DxfFile, unit = 1, center = false) => dxfRefs(f, { layers: all(f), unit, center });
const near = (a: number[], b: number[], eps = 1e-6) => { expect(a.length).toBe(b.length); a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${a} / ${b}`).toBeLessThan(eps)); };
const arcOf = (r: RefShape | undefined) => (r as { a: number[] }).a;

describe("lettura del DXF", () => {
  it("linee, cerchi, archi e punti", () => {
    const f = readDxf(dxf([e("LINE", 8, "A", 10, 0, 20, 0, 11, 30, 21, 40), e("CIRCLE", 8, "A", 10, 5, 20, 6, 40, 7), e("ARC", 8, "B", 10, 0, 20, 0, 40, 10, 50, 270, 51, 90), e("POINT", 8, "B", 10, 1, 20, 2)], { units: 4 }));
    expect(f.unit).toBe(1);
    expect(f.layers).toEqual([{ name: "A", count: 2, on: true }, { name: "B", count: 2, on: true }]);
    const [l, c, a, p] = refs(f);
    expect(l).toEqual({ l: [0, 0, 30, 40] });
    expect(c).toEqual({ a: [5, 6, 7, 0, TAU] });
    near(arcOf(a), [0, 0, 10, 1.5 * Math.PI, Math.PI]);
    expect(p).toEqual({ x: [1, 2] });
  });
  it("polilinea con rigonfiamenti: un'asola fatta di due linee e due semicerchi", () => {
    const f = readDxf(dxf([e("LWPOLYLINE", 8, "0", 90, 4, 70, 1, 10, 0, 20, -5, 10, 40, 20, -5, 42, 1, 10, 40, 20, 5, 10, 0, 20, 5, 42, 1)])), r = refs(f);
    expect(r).toHaveLength(4);
    near(arcOf(r[1]), [40, 0, 5, 1.5 * Math.PI, Math.PI]);
    near(arcOf(r[3]), [0, 0, 5, Math.PI / 2, Math.PI]);
  });
  it("rigonfiamento negativo e più di mezzo giro", () => {
    const [a, b] = refs(readDxf(dxf([e("LWPOLYLINE", 8, "0", 70, 0, 10, 0, 20, 0, 42, -Math.tan(Math.PI / 8), 10, 10, 20, 10), e("LWPOLYLINE", 8, "0", 70, 0, 10, 10, 20, 0, 42, Math.tan((1.5 * Math.PI) / 4), 10, 0, 20, -10)])));
    near(arcOf(a), [10, 0, 10, Math.PI / 2, Math.PI / 2]);
    near(arcOf(b), [0, 0, 10, 0, 1.5 * Math.PI]);
  });
  it("vecchia POLYLINE con i suoi vertici", () => {
    const v = (x: number, y: number, ...m: number[]) => e("VERTEX", 8, "0", 10, x, 20, y, ...m);
    const r = refs(readDxf(dxf([e("POLYLINE", 8, "0", 66, 1, 70, 1), v(0, 0), v(10, 0), v(99, 99, 70, 16), v(10, 10), e("SEQEND"), e("LINE", 8, "0", 10, 50, 20, 0, 11, 60, 21, 0)])));
    expect(r).toHaveLength(4);
    expect(r[2]).toEqual({ l: [10, 10, 0, 0] });
  });
  it("ellissi e spline diventano curve fedeli", () => {
    const [q, s] = refs(readDxf(dxf([e("ELLIPSE", 8, "0", 10, 0, 20, 0, 11, 100, 21, 0, 40, 0.5, 41, 0, 42, TAU),
      // un quarto di cerchio esatto, come spline razionale
      e("SPLINE", 8, "0", 71, 2, ...[0, 0, 0, 1, 1, 1].flatMap((k) => [40, k]), 41, 1, 41, Math.SQRT1_2, 41, 1, 10, 50, 20, 0, 10, 50, 20, 50, 10, 0, 20, 50)]))) as { p: number[] }[];
    for (let i = 0; i < q!.p.length; i += 2) expect((q!.p[i]! / 100) ** 2 + (q!.p[i + 1]! / 50) ** 2).toBeCloseTo(1, 5);
    for (let i = 0; i < s!.p.length; i += 2) expect(Math.hypot(s!.p[i]!, s!.p[i + 1]!)).toBeCloseTo(50, 4);
    // e lo scarto in mezzo ai tratti resta sotto il centesimo
    for (let i = 2; i < s!.p.length; i += 2) expect(50 - Math.hypot((s!.p[i]! + s!.p[i - 2]!) / 2, (s!.p[i + 1]! + s!.p[i - 1]!) / 2)).toBeLessThan(0.02);
    expect(q!.p.length).toBeLessThan(600);
  });
  it("spline con i soli punti di passaggio", () => {
    const [s] = refs(readDxf(dxf([e("SPLINE", 8, "0", 71, 3, 11, 0, 21, 0, 11, 10, 21, 5, 11, 20, 21, 0)]))) as { p: number[] }[];
    expect(s!.p.slice(0, 2)).toEqual([0, 0]); expect(s!.p.slice(-2)).toEqual([20, 0]);
    expect(distanceTo(s!, { x: 10, y: 5 })).toBeLessThan(1e-6);
  });
  it("blocchi: posizione, rotazione, scala, specchio, layer ereditato e annidati", () => {
    const blocks = [e("BLOCK", 8, "0", 2, "Foro", 10, 1, 20, 0), e("CIRCLE", 8, "0", 10, 1, 20, 0, 40, 2), e("ARC", 8, "Fissi", 10, 1, 20, 0, 40, 4, 50, 0, 51, 90), e("ENDBLK"),
      e("BLOCK", 8, "0", 2, "DUE", 10, 0, 20, 0), e("INSERT", 8, "0", 2, "FORO", 10, 10, 20, 0), e("ENDBLK")];
    const f = readDxf(dxf([e("INSERT", 8, "Fori", 2, "DUE", 10, 100, 20, 0, 50, 90, 41, 2, 42, 2), e("INSERT", 8, "Fori", 2, "foro", 10, 0, 20, 0, 41, -1, 42, 1)], { blocks }));
    expect(f.items.map((x) => x.layer)).toEqual(["Fori", "Fissi", "Fori", "Fissi"]);
    const r = refs(f);
    near(arcOf(r[0]), [100, 20, 4, 0, TAU]);
    near(arcOf(r[1]), [100, 20, 8, Math.PI / 2, Math.PI / 2]);
    near(arcOf(r[3]), [0, 0, 4, Math.PI / 2, Math.PI / 2]);
  });
  it("schiera di blocchi e scala diversa sui due assi", () => {
    const blocks = [e("BLOCK", 8, "0", 2, "C", 10, 0, 20, 0), e("CIRCLE", 8, "0", 10, 0, 20, 0, 40, 1), e("ENDBLK")];
    const r = refs(readDxf(dxf([e("INSERT", 8, "0", 2, "C", 10, 0, 20, 0, 70, 3, 71, 2, 44, 10, 45, 20), e("INSERT", 8, "0", 2, "C", 10, 500, 20, 0, 41, 3, 42, 1)], { blocks })));
    expect(r).toHaveLength(7);
    expect(r.slice(0, 6).map((x) => arcOf(x).slice(0, 2).join())).toEqual(["0,0", "0,20", "10,0", "10,20", "20,0", "20,20"]);
    const b = boxOf(r[6]!); near([b.x0, b.y0, b.x1, b.y1], [497, -1, 503, 1], 1e-3);
  });
  it("oggetti visti da sotto (normale −Z)", () => {
    const [c, a] = refs(readDxf(dxf([e("CIRCLE", 8, "0", 10, 5, 20, 6, 40, 7, 230, -1), e("ARC", 8, "0", 10, 0, 20, 0, 40, 10, 50, 0, 51, 90, 230, -1)])));
    near(arcOf(c), [-5, 6, 7, 0, TAU]);
    near(arcOf(a), [0, 0, 10, Math.PI / 2, Math.PI / 2]);
  });
  it("layer spenti e congelati, spazio carta, oggetti invisibili e quello che non si importa", () => {
    const L = (n: string, color: number, flag: number) => e("LAYER", 2, n, 70, flag, 62, color), line = (n: string, ...m: number[]) => e("LINE", 8, n, 10, 0, 20, 0, 11, 5, 21, 0, ...m);
    const f = readDxf(dxf([line("Pezzo"), line("Spento"), line("Gelo"), line("Pezzo", 67, 1), line("Pezzo", 60, 1), e("TEXT", 8, "Pezzo", 1, "ciao"), e("MTEXT", 8, "Pezzo", 1, "ciao"), e("DIMENSION", 8, "Quote", 2, "*D1"), e("INSERT", 8, "0", 2, "manca"), e("BOH", 8, "0")],
      { layers: [L("Pezzo", 7, 0), L("Spento", -7, 0), L("Gelo", 7, 1), L("Vuoto", 7, 0)] }));
    expect(f.unit).toBeNull();
    expect(f.layers).toEqual([{ name: "Pezzo", count: 1, on: true }, { name: "Spento", count: 1, on: false }, { name: "Gelo", count: 1, on: false }]);
    expect(f.skipped).toEqual([["testi", 2], ["quote", 1], ["riferimenti esterni", 1], ["altri oggetti", 1]]);
  });
  it("unità, posizione al centro e doppioni", () => {
    const line = (...p: number[]) => e("LINE", 8, "0", 10, p[0]!, 20, p[1]!, 11, p[2]!, 21, p[3]!);
    const f = readDxf(dxf([line(100, 100, 102, 100), line(102, 100, 100, 100), line(100, 104, 102, 104), line(100, 104, 100, 104)], { units: 1 }));
    expect(f.unit).toBe(25.4);
    expect(dxfExtent(f, all(f))).toEqual({ x0: 100, y0: 100, x1: 102, y1: 104 });
    expect(refs(f, 25.4, true)).toEqual([{ l: [-25.4, -50.8, 25.4, -50.8] }, { l: [-25.4, 50.8, 25.4, 50.8] }]);
  });
  it("fine riga di Windows, testi vecchi e file che non sono DXF di testo", () => {
    expect(readDxf(dxf([e("LINE", 8, "0", 10, 0, 20, 0, 11, 1, 21, 0)]).replace(/\n/g, "\r\n")).items).toHaveLength(1);
    expect(dxfText(Uint8Array.from([0x50, 0x69, 0xf9]))).toBe("Più");
    expect(dxfText(new TextEncoder().encode("Più"))).toBe("Più");
    expect(() => dxfText(new TextEncoder().encode("AC1027 e poi altro"))).toThrow(/DWG/);
    expect(() => dxfText(new TextEncoder().encode("AutoCAD Binary DXF\r\n\u001a\0"))).toThrow(/binario/);
    for (const t of ["", "ciao", "{\"a\":1}\n2\n3"]) expect(() => readDxf(t)).toThrow();
  });
  it("un blocco che contiene sé stesso non blocca la lettura", () => {
    const f = readDxf(dxf([e("INSERT", 8, "0", 2, "A", 10, 0, 20, 0)], { blocks: [e("BLOCK", 8, "0", 2, "A", 10, 0, 20, 0), e("INSERT", 8, "0", 2, "A", 10, 1, 20, 0), e("ENDBLK")] }));
    expect(f.items).toHaveLength(0);
    expect(f.skipped[0]![0]).toBe("blocchi annidati");
  });
});

const sample: MRef[] = withIds([{ l: [0, 0, 100, 0] }, { l: [100, 0, 100, 50] }, { a: [50, 0, 10, 0, TAU] }, { a: [100, 60, 10, 1.5 * Math.PI, Math.PI] }, { p: [0, 0, 5, 9, 12, 14] }, { x: [7, 70] }]);
const docWith = (refs: MRef[]): MechDoc => ({ ...emptyDoc(), skeleton: { nodes: [], lines: [], circles: [], arcs: [], cons: [], refs } });

describe("geometrie importate nello scheletro", () => {
  it("si salvano e si rileggono; quelle rotte si scartano", () => {
    const d = docWith(sample);
    expect(isEmptySketch(d.skeleton!)).toBe(false);
    expect(parseDoc(JSON.stringify(d)).skeleton).toEqual(d.skeleton);
    const bad = docWith([...sample.slice(0, 1), { id: "d1", l: [1, 1, 2, 2] }, { id: "x", l: [0, 0, 1, 1] }, { id: "d9", l: [0, 0, 1] }, { id: "d8", a: [0, 0, -1, 0, 1] }] as MRef[]);
    expect(parseDoc(JSON.stringify(bad)).skeleton!.refs).toEqual([sample[0]]);
  });
  it("il foglio si aggancia a estremi, centri, punti medi, incroci e curve", () => {
    const k = docWith(sample).skeleton!, at = (x: number, y: number) => snapTo(k, { x, y }, 3, 2);
    expect(at(101, 1)!.p).toEqual({ x: 100, y: 0 });
    expect(at(99, 24)!.p).toEqual({ x: 100, y: 25 });
    expect(at(8, 69)!.p).toEqual({ x: 7, y: 70 });
    near([at(59, 1)!.p.x, at(59, 1)!.p.y], [60, 0]);
    expect(at(25, 1)).toEqual({ p: { x: 25, y: 0 }, kind: "curve" });
    expect(at(25, 30)).toBeNull();
    expect(lineAngleAt(k, { x: 100, y: 30 })).toBe(90);
    const ext = skeletonExtent(k); expect(Math.max(...ext.map((p) => p.x))).toBe(110);
  });
  it("incrocio tra una linea disegnata e una importata", () => {
    const k = { nodes: [{ id: "n1", x: 30, y: -20 }, { id: "n2", x: 30, y: 60 }], lines: [{ id: "r1", a: "n1", b: "n2" }], circles: [], arcs: [], cons: [], refs: sample };
    expect(snapTo(k, { x: 31, y: 1 }, 3, 2)).toEqual({ p: { x: 30, y: 0 }, kind: "point" });
  });
  it("non contano tra le quote mancanti e si eliminano da sole", () => {
    const s = skeletonShape(docWith(sample));
    expect(freedom(s).dof).toBe(0);
    const n = removeFromShape(s, new Set(["d2", "d5"]));
    expect(n.sketch.refs!.map((r) => r.id)).toEqual(["d1", "d3", "d4", "d6"]);
    expect("refs" in removeFromShape(s, new Set(sample.map((r) => r.id))).sketch).toBe(false);
    expect(s.sketch.refs).toHaveLength(6);
  });
  it("rese quotabili condividono gli estremi e si quotano", () => {
    const s = skeletonShape(docWith(sample)), r = convertRefs(s, new Set(sample.map((x) => x.id)));
    expect(r.curves).toBe(1);
    expect(r.shape.sketch.refs!.map((x) => x.id)).toEqual(["d5"]);
    const k = r.shape.sketch;
    expect([k.lines.length, k.circles.length, k.arcs.length, k.cons.length]).toEqual([2, 1, 1, 0]);
    // l'arco comincia dove finisce la seconda linea
    expect(k.arcs[0]!.a).toBe(k.lines[1]!.b); expect(k.lines[0]!.b).toBe(k.lines[1]!.a);
    const d = addConstraint(r.shape, newDimension(r.shape, k.lines[0]!.id)!);
    expect(d.ok).toBe(true);
  });
  it("si spostano e girano di 90° senza code di arrotondamento", () => {
    expect(movedRef(sample[1]!, 1, 2, Math.PI / 2)).toEqual({ id: "d2", l: [1, 102, -49, 102] });
    const a = movedRef(sample[3]!, 0, 0, Math.PI / 2) as { a: number[] };
    near(a.a, [-60, 100, 10, 0, Math.PI]);
    let r = sample[4]!; for (let i = 0; i < 4; i++) r = movedRef(r, 0, 0, Math.PI / 2);
    expect(r).toEqual(sample[4]);
  });
  it("escono nel DXF e rientrano uguali", () => {
    const out = readDxf(toDxf(docWith(sample), () => ({ x: 0, y: 0 }), [], new Map(), [])), back = dxfRefs(out, { layers: new Set(["SCHELETRO"]), unit: 1 });
    expect(back.filter((r) => "l" in r)).toHaveLength(4);
    for (const r of sample) for (const p of keyPoints(r)) expect(Math.min(...back.map((b) => distanceTo(b, p)), ...back.flatMap(keyPoints).map((q) => Math.hypot(p.x - q.x, p.y - q.y)))).toBeLessThan(1e-4);
  });
  it("tracciati e ids", () => {
    expect(refPath({ x: [1, 2] })).toBe("M1 -2h0");
    expect(refPath({ l: [0, 0, 3, 4] })).toBe("M0 0L3 -4");
    expect(withIds([{ x: [0, 0] }], sample)[0]!.id).toBe("d7");
  });
  it("con migliaia di geometrie l'aggancio resta immediato", () => {
    const many = withIds(Array.from({ length: 10000 }, (_, i) => ({ l: [i % 100, Math.floor(i / 100), (i % 100) + 0.9, Math.floor(i / 100) + 0.5] }))), k: Shape["sketch"] = docWith(many).skeleton!;
    snapTo(k, { x: 1, y: 1 }, 0.5, 0.5);
    const t = performance.now();
    for (let i = 0; i < 50; i++) snapTo(k, { x: i, y: 50 }, 0.5, 0.5);
    expect((performance.now() - t) / 50).toBeLessThan(20);
  });
});
