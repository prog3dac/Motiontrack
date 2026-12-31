import { describe, expect, it } from "vitest";
import { addLink, addPoint, emptyDoc, type MechDoc, parseDoc } from "../src/model/doc";
import { EXAMPLES, fourBar } from "../src/examples";
import { analyse } from "../src/sim/analysis";
import { checkCollisions, clashAt, collide } from "../src/sim/collisions";
import { computeCycle } from "../src/sim/cycle";

/** manovella da 40 mm larga 10 nell'origine, con un'asta ferma verticale a distanza `x` */
function post(x: number, width = 10): MechDoc {
  const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), p = addPoint(d, 40, 0), a = addPoint(d, x, -30, "ground"), b = addPoint(d, x, 30, "ground");
  const l = addLink(d, [o.id, p.id]), k = addLink(d, [a.id, b.id]);
  Object.assign(l, { width, plane: 1 }); k.plane = 1;
  d.motors.push({ id: "m1", name: "M1", pivot: o.id, link: l.id, rpm: 30 });
  return d;
}
const run = (d: MechDoc) => { const c = computeCycle(d, 1)!; return { c, x: collide(d, c) }; };

describe("urti", () => {
  it("la distanza minima è quella geometrica", () => {
    const { c, x } = run(post(60)), g = x.list[0]!;
    expect(x.list).toHaveLength(1); expect(g.spans).toEqual([]);
    expect(g.gap!.d).toBeCloseTo(15, 6); expect(((c.samples[g.gap!.i]!.angle % 360) + 360) % 360).toBeCloseTo(0, 6);
  });
  it("il tratto d'urto comincia e finisce dove dice la formula", () => {
    const { c, x } = run(post(40)), limit = (Math.acos(35 / 40) * 180) / Math.PI, [span, ...more] = x.list[0]!.spans;
    expect(more).toEqual([]);
    // il tratto passa dalla ripartenza: un urto solo, non due
    expect(span![0]).toBeGreaterThan(span![1]);
    expect(c.samples[span![1]]!.angle).toBeGreaterThan(limit - 1.01); expect(c.samples[span![1]]!.angle).toBeLessThanOrEqual(limit);
    expect(360 - c.samples[span![0]]!.angle).toBeLessThanOrEqual(limit + 1e-6);
    expect(clashAt(x, 0).size).toBe(2); expect(clashAt(x, 180).size).toBe(0);
    const [issue] = checkCollisions(post(40), c, x);
    expect(issue!.level).toBe("warning"); expect(issue!.text).toMatch(/^Asta .* si urtano da \d+° a \d+°\.$/);
  });
  it("vale anche senza larghezza, e per un pezzo tutto dentro l'altro", () => {
    expect(run(post(40, 0)).x.list[0]!.spans.length).toBe(1); expect(run(post(41, 0)).x.list[0]!.gap!.d).toBeCloseTo(1, 6);
    const d = emptyDoc(), o = addPoint(d, 0, 0, "ground"), p = addPoint(d, 5, 0), l = addLink(d, [o.id, p.id]);
    const big = addLink(d, [[-50, -50], [50, -50], [0, 80]].map(([x, y]) => addPoint(d, x!, y!, "ground").id));
    l.plane = big.plane = 3; d.motors.push({ id: "m1", name: "M1", pivot: o.id, link: l.id, rpm: 30 });
    const { c, x } = run(d); expect(checkCollisions(d, c, x)[0]!.text).toMatch(/in tutto il ciclo/);
  });
  it("piani diversi o elementi collegati non si controllano", () => {
    const d = post(40); d.links[1]!.plane = 2; expect(run(d).x.list).toEqual([]);
    const q = fourBar(40, 120, 80, 100); for (const l of q.links) l.plane = 1;
    const { x } = run(q); expect(x.list).toHaveLength(1); expect(x.joined).toHaveLength(2);
  });
  it("lo scheletro è un ostacolo solo se lo si chiede, tranne attorno ai supporti", () => {
    const d = post(500), wall = (x: number, aux = false) => { d.skeleton = { nodes: [{ id: "n1", x, y: -90 }, { id: "n2", x, y: 90 }], lines: [{ id: "r1", a: "n1", b: "n2", ...(aux ? { aux } : {}) }], circles: [], arcs: [], cons: [] }; };
    wall(30); expect(run(d).x.list).toHaveLength(1);
    d.walls = true; expect(run(d).x.list[1]!.spans).toHaveLength(1);
    wall(30, true); expect(run(d).x.list).toHaveLength(1);
    wall(46); expect(run(d).x.list[1]!.spans).toEqual([]);
    // il muro passa dal supporto: la manovella lo tocca solo quando gli è quasi parallela
    wall(0); const s = run(d).x.list[1]!.spans; expect(s).toHaveLength(2); for (const [a, b] of s) expect(b - a).toBeLessThan(90);
  });
  it("piano e ostacolo restano nel file; senza piani il file non cambia", () => {
    const d = post(40); d.skeleton = { nodes: [{ id: "n1", x: 0, y: 0 }, { id: "n2", x: 9, y: 0 }], lines: [{ id: "r1", a: "n1", b: "n2" }], circles: [], arcs: [], cons: [] }; d.walls = true;
    const r = parseDoc(JSON.stringify(d)); expect(r.links.map((l) => l.plane)).toEqual([1, 1]); expect(r.walls).toBe(true);
    for (const v of [0, -1, 1.5, 100, "2"]) { const y = JSON.parse(JSON.stringify(d)); y.links[0].plane = v; expect(parseDoc(JSON.stringify(y)).links[0]!.plane).toBeUndefined(); }
    expect(JSON.stringify(fourBar(40, 120, 80, 100))).not.toMatch(/plane|walls/);
  });
  it("in tutti gli esempi il controllo è rapido", () => {
    for (const e of EXAMPLES) {
      const d = e.build(); d.links.forEach((l) => { l.plane = 1; if (d.links.length < 40) l.width = 8; });
      if (!analyse(d).ok) continue;
      const c = computeCycle(d, 1); if (!c) continue;
      const t = performance.now(), x = collide(d, c), ms = performance.now() - t;
      if (ms > 40) console.log(e.id, Math.round(ms), "ms", d.links.length, "elementi", c.samples.length, "campioni", x.list.length, "coppie");
      expect(ms).toBeLessThan(3000);
    }
  });
});
