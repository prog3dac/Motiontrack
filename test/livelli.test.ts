import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCylinder, addLink, addPoint, emptyDoc, type MechDoc, mergeDoc, parseDoc, pointOf, removeItems } from "../src/model/doc";
import { addLayer, LAYER_COLORS, layerIds, layersOf, layerTints, mechanisms, putInLayer, removeLayer, settleLayers, splitLayer, taggedOf, visibleIds } from "../src/model/layers";
import { alignShafts } from "../src/model/shafts";
import { computeCycle } from "../src/sim/cycle";

const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const again = (d: MechDoc) => parseDoc(JSON.stringify(d));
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
