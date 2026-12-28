import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCylinder, addLink, addPoint, emptyDoc, type MechDoc, mergeDoc, parseDoc, pointOf, removeItems } from "../src/model/doc";
import { addLayer, LAYER_COLORS, layerIds, layersOf, layerTints, mechanisms, putInLayer, removeLayer, settleLayers, splitLayer, taggedOf, visibleIds } from "../src/model/layers";
import { addBelt } from "../src/model/belts";
import { alignShafts } from "../src/model/shafts";
import { buildTree, branch, carried } from "../src/model/tree";
import { computeCycle } from "../src/sim/cycle";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const again = (d: MechDoc) => parseDoc(JSON.stringify(d));
/** due manovelle su due supporti, collegate da una trasmissione o, con `module`, da ingranaggi */
function drive(module?: number) {
  const d = emptyDoc(), [a, b, c, e] = [addPoint(d, 0, 0, "ground"), addPoint(d, 20, 0), addPoint(d, 100, 0, "ground"), addPoint(d, 120, 0)];
  const l = addLink(d, [a.id, b.id]), r = addLink(d, [c.id, e.id]);
  alignShafts(d);
  const z = module ? { z: 100 / module } : {}, { belt } = addBelt(d, [{ point: a.id, link: l.id, d: 100, ...z }, { point: c.id, link: r.id, d: 100, ...z }], module);
  return { d, a, c, l, r, belt };
}
/** sposta gli elementi in un livello solo */
const only = (d: MechDoc, ids: string[], y: string) => { putInLayer(d, ids, y, true); for (const o of d.layers!) if (o.id !== y) putInLayer(d, ids, o.id, false); };
/** due aste A–B e B–C unite in B */
function pair() {
  const d = emptyDoc(), [a, b, c] = [addPoint(d, 0, 0, "ground"), addPoint(d, 50, 0), addPoint(d, 100, 0)];
  const ab = addLink(d, [a.id, b.id]), bc = addLink(d, [b.id, c.id]);
  alignShafts(d);
  return { d, a, b, c, ab, bc };
}

describe("livelli", () => {
  it("un foglio senza livelli resta com'era", () => {
    const d = example("biella");
    expect(layersOf(d)).toHaveLength(1);
    expect(visibleIds(d)).toBeNull();
    expect(JSON.stringify(again(d))).not.toContain("layers");
  });

  it("un elemento in più livelli si vede se almeno uno è visibile, e i punti in comune seguono", () => {
    const { d, a, b, c, ab, bc } = pair(), y = addLayer(d), first = d.layers![0]!;
    putInLayer(d, [bc.id], y.id, true); putInLayer(d, [bc.id], first.id, false);
    y.hidden = true;
    expect([...visibleIds(d)!].sort()).toEqual([a.id, b.id, ab.id, ab.shaft!].sort());
    putInLayer(d, [ab.id], y.id, true);
    expect(layerIds(d, ab)).toEqual([first.id, y.id]);
    first.hidden = true; delete y.hidden;
    const v = visibleIds(d)!;
    for (const id of [a.id, b.id, c.id, ab.id, bc.id]) expect(v.has(id)).toBe(true);
  });

  it("dall'ultimo livello un elemento non si toglie", () => {
    const { d, ab } = pair(), y = addLayer(d);
    expect(putInLayer(d, [ab.id], d.layers![0]!.id, false)).toBe(1);
    expect(layerIds(d, ab)).toEqual([d.layers![0]!.id]);
    expect(putInLayer(d, [ab.id], y.id, true)).toBe(0);
  });

  it("nascondere non cambia il calcolo", () => {
    const d = example("biella"), q = computeCycle(d)!.samples.map((s) => [...s.q]);
    const y = addLayer(d);
    putInLayer(d, [d.links[1]!.id], y.id, true); putInLayer(d, [d.links[1]!.id], d.layers![0]!.id, false);
    y.hidden = true;
    expect(computeCycle(d)!.samples.map((s) => [...s.q])).toEqual(q);
  });

  it("divide i meccanismi separati, anche con una cerniera a telaio in comune", () => {
    const d = example("biella");
    mergeDoc(d, example("quadrilatero"), 400, 0);
    expect(mechanisms(d)).toHaveLength(2);
    const made = splitLayer(d, layersOf(d)[0]!.id);
    expect(made).toHaveLength(1);
    expect(d.links.map((l) => l.layers!.length)).toEqual(d.links.map(() => 1));
    expect(new Set(d.links.map((l) => l.layers![0])).size).toBe(2);
    expect(splitLayer(d, d.layers![0]!.id)).toHaveLength(0);
    const { d: e, a, bc } = pair();
    addLink(e, [a.id, addPoint(e, 0, 60).id]);
    expect(mechanisms(e)).toHaveLength(2);
    expect(mechanisms(e).find((g) => g.includes(bc.id))).toHaveLength(2);
  });

  it("ogni meccanismo pronto resta in un gruppo solo", () => {
    for (const x of EXAMPLES) {
      const d = x.build(), driven = d.motors.length + d.cylinders.length;
      expect(mechanisms(d, [...d.links, ...d.cylinders]).length, x.id).toBeLessThanOrEqual(Math.max(1, driven));
    }
  });

  it("camme e cedenti seguono il corpo della camma", () => {
    const d = EXAMPLES.map((x) => x.build()).find((x) => x.cams.length)!, k = d.cams[0]!, y = addLayer(d);
    expect(taggedOf(d, [k.id]).map((e) => e.id)).toEqual([k.link]);
    putInLayer(d, [k.id], y.id, true); putInLayer(d, [k.id], d.layers![0]!.id, false);
    d.layers![0]!.hidden = true;
    const v = visibleIds(d)!;
    for (const id of [k.id, k.link, k.point, k.pivot]) expect(v.has(id)).toBe(true);
  });

  it("eliminare un livello non elimina elementi e vale anche per le varianti", () => {
    const { d, ab, bc } = pair();
    d.variants.push({ id: "v1", name: "V", doc: structuredClone({ ...d, variants: [] }) });
    const y = addLayer(d), first = d.layers![0]!.id;
    expect(d.variants[0]!.doc.links[0]!.layers).toEqual([first]);
    putInLayer(d, [ab.id, bc.id], y.id, true); putInLayer(d, [bc.id], first, false);
    d.variants[0]!.doc.links[0]!.layers = [y.id];
    expect(removeLayer(d, y.id, first)).toBe(1);
    expect(d.links.map((l) => l.layers)).toEqual([[first], [first]]);
    expect(d.variants[0]!.doc.links[0]!.layers).toEqual([first]);
    expect(removeLayer(d, first, y.id)).toBe(0);
  });

  it("trasmissioni e ingranaggi hanno un livello loro: nascosti, manovelle e supporti restano", () => {
    for (const module of [undefined, 5]) {
      const { d, a, c, l, r, belt } = drive(module), y = addLayer(d), first = d.layers![0]!;
      expect(taggedOf(d, [belt.id])).toEqual([belt]);
      only(d, [belt.id], y.id);
      expect([l.layers, r.layers, belt.layers]).toEqual([[first.id], [first.id], [y.id]]);
      expect(layerTints(d).get(belt.id)).toEqual([y.color]);
      y.hidden = true;
      let v = visibleIds(d)!;
      expect([belt.id, a.id, c.id, l.id, r.id, l.shaft!].map((id) => v.has(id))).toEqual([false, true, true, true, true, true]);
      // al contrario si vede la trasmissione con i suoi centri, senza le manovelle
      delete y.hidden; first.hidden = true;
      v = visibleIds(d)!;
      expect([belt.id, a.id, c.id, l.id, r.id, l.shaft!].map((id) => v.has(id))).toEqual([true, true, true, false, false, true]);
      expect(again(d).belts[0]!.layers).toEqual([y.id]);
      const copy = emptyDoc(); mergeDoc(copy, d, 0, 0);
      expect(copy.belts[0]!.layers).toEqual([y.id]);
      expect(removeLayer(d, y.id, first.id)).toBe(1);
      expect(belt.layers).toEqual([first.id]);
    }
  });

  it("i centri senza elementi seguono la trasmissione, e tolta quella ne tengono il livello", () => {
    const d = emptyDoc(), [a, c] = [addPoint(d, 0, 0, "ground"), addPoint(d, 100, 0, "ground")], y = addLayer(d), was = structuredClone(d);
    const { belt } = addBelt(d, [{ point: a.id, d: 30 }, { point: c.id, d: 30 }]);
    settleLayers(was, d, y.id);
    expect(belt.layers).toEqual([y.id]);
    expect(a.layers).toBeUndefined();
    y.hidden = true;
    expect(visibleIds(d)!.size).toBe(0);
    const had = structuredClone(d);
    removeItems(d, new Set([belt.id]));
    settleLayers(had, d, d.layers![0]!.id);
    expect(d.points.map((p) => p.layers)).toEqual([[y.id], [y.id]]);
  });

  it("nei file di prima la trasmissione riceve i livelli di quello che c'è sui suoi centri", () => {
    const { d, r, belt } = drive(), y = addLayer(d), first = d.layers![0]!.id;
    only(d, [r.id], y.id); delete belt.layers;
    expect(again(d).belts[0]!.layers!.sort()).toEqual([first, y.id].sort());
    d.layers![0]!.hidden = true;
    expect(visibleIds(again(d))!.has(belt.id)).toBe(true);
    // anche nelle varianti
    d.variants.push({ id: "v1", name: "V", doc: structuredClone({ ...d, variants: [] }) });
    expect(again(d).variants[0]!.doc.belts[0]!.layers).toHaveLength(2);
  });

  it("un livello per meccanismo porta la trasmissione con gli elementi che muove", () => {
    const { d, l, r, belt } = drive();
    addLink(d, [addPoint(d, 300, 0).id, addPoint(d, 350, 0).id]); alignShafts(d);
    const made = splitLayer(d, layersOf(d)[0]!.id);
    expect(made).toHaveLength(1);
    expect(belt.layers).toEqual(l.layers); expect(r.layers).toEqual(l.layers);
    expect(d.links[2]!.layers).toEqual([made[0]!.id]);
  });

  it("nella gerarchia il livello della trasmissione si cambia dalle sue ruote, non dai rami che unisce", () => {
    const { d, l, belt } = drive(), rows = buildTree(d).flatMap(branch), shaft = rows.find((n) => n.id === l.shaft)!;
    expect(carried(rows.find((n) => n.kind === "wheel")!, shaft)).toEqual([belt.id]);
    expect(carried(shaft)).toEqual([l.id]);
  });

  it("i nuovi elementi vanno nel livello scelto; una cerniera rimasta sola tiene il livello dell'asta", () => {
    const { d, a, ab, c } = pair(), y = addLayer(d), first = d.layers![0]!.id;
    let was = structuredClone(d);
    const n = addCylinder(d, a.id, c.id);
    settleLayers(was, d, y.id);
    expect(n.layers).toEqual([y.id]);
    putInLayer(d, [ab.id, n.id], y.id, true); putInLayer(d, [ab.id], first, false);
    was = structuredClone(d);
    removeItems(d, new Set([ab.id, n.id]));
    settleLayers(was, d, first);
    expect(pointOf(d, a.id)!.layers).toEqual([y.id]);
  });

  it("ogni livello nuovo ha un colore diverso, e i file senza colori li ricevono", () => {
    const { d } = pair();
    while ((d.layers?.length ?? 1) < LAYER_COLORS.length) addLayer(d);
    expect(d.layers!.map((y) => y.color)).toEqual(LAYER_COLORS.map(([c]) => c));
    d.layers![2]!.color = "#123abc";
    expect(again(d).layers![2]!.color).toBe("#123abc");
    for (const y of d.layers!) delete y.color;
    (d.layers![1] as { color: string }).color = "red;}";
    expect(new Set(again(d).layers!.map((y) => y.color))).toEqual(new Set(LAYER_COLORS.map(([c]) => c)));
  });

  it("i colori sul foglio sono quelli dei livelli visibili; con un livello solo non ce ne sono", () => {
    const { d, b, ab, bc } = pair();
    expect(layerTints(d).size).toBe(0);
    const y = addLayer(d), [one, two] = d.layers!.map((x) => x.color);
    putInLayer(d, [bc.id], y.id, true);
    expect(layerTints(d).get(ab.id)).toEqual([one]);
    expect(layerTints(d).get(bc.id)).toEqual([one, two]);
    expect(layerTints(d).has(b.id)).toBe(false);
    d.layers![0]!.hidden = true;
    expect(layerTints(d).get(bc.id)).toEqual([two]);
    expect(layerTints(d).get(ab.id)).toEqual([one]);
    const k = EXAMPLES.map((x) => x.build()).find((x) => x.cams.length)!;
    addLayer(k);
    expect(layerTints(k).get(k.cams[0]!.id)).toEqual([k.layers![0]!.color]);
  });

  it("il file conserva i livelli e ripara quelli sbagliati", () => {
    const { d, ab, bc } = pair(), y = addLayer(d);
    y.name = "Pressa"; y.hidden = true;
    putInLayer(d, [bc.id], y.id, true);
    expect(again(d).layers).toEqual(d.layers);
    expect(again(d).links).toEqual(d.links);
    ab.layers = ["y99"]; d.layers![0]!.hidden = true;
    const r = again(d);
    expect(r.links[0]!.layers).toEqual([d.layers![0]!.id]);
    expect(r.layers!.some((x) => !x.hidden)).toBe(true);
  });
});
