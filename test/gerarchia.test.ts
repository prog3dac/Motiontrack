import { describe, expect, it } from "vitest";
import { EXAMPLES, fourBar } from "../src/examples";
import { alignBelts } from "../src/model/belts";
import { addLink, addPoint, emptyDoc, isCamBody, type MechDoc, usedPoints } from "../src/model/doc";
import { filterKinds } from "../src/model/kinds";
import { alignShafts } from "../src/model/shafts";
import { branch, buildTree, carried, hiddenBy, type TreeNode, wheelKey } from "../src/model/tree";

const all = (n: TreeNode[]): TreeNode[] => n.flatMap((x) => [x, ...all(x.kids)]);
const rows = (d: MechDoc) => all(buildTree(d));
const text = (n: TreeNode[], deep = 0): string[] => n.flatMap((x) => [`${" ".repeat(deep)}${x.ref ? ">" : ""}${x.kind} ${x.id}`, ...text(x.kids, deep + 1)]);
const see = (d: MechDoc, off: string[]) => filterKinds(d, null, new Set(), hiddenBy(d, new Set(off)));

describe("gerarchia", () => {
  it("in ogni esempio ogni elemento ha una riga sola, e ogni richiamo porta a una riga vera", () => {
    for (const e of EXAMPLES) {
      const d = e.build(); alignBelts(d);
      const r = rows(d), real = r.filter((x) => !x.ref).map((x) => x.key), used = usedPoints(d);
      const want = [...d.points.filter((p) => p.kind === "ground").map((p) => p.id), ...d.guides.filter((g) => g.on.type === "ground").map((g) => g.point), ...d.shafts.map((s) => s.id), ...d.links.filter((l) => !isCamBody(d, l)).map((l) => l.id),
        ...d.cams.map((c) => c.id), ...d.cylinders.map((c) => c.id), ...d.slides.map((s) => s.id), ...d.motors.filter((m) => !m.belt).map((m) => m.id), ...d.belts.flatMap((b) => b.wheels.map((w) => wheelKey(b.id, w.point)))];
      for (const p of d.points) if (!used.has(p.id) && !want.includes(p.id)) want.push(p.id);
      expect([...real].sort(), e.name).toEqual([...want].sort());
      expect(new Set(r.map((x) => x.key)).size, e.name).toBe(r.length);
      for (const x of r) if (x.ref) expect(real, e.name).toContain(x.id);
    }
  });
  it("quadrilatero: la biella sta sotto la manovella, e il bilanciere la richiama", () => {
    const d = fourBar(40, 120, 80, 100); alignShafts(d);
    const [a, b, c] = d.links.map((l) => l.id), g = d.points.filter((p) => p.kind === "ground").map((p) => p.id), h = d.shafts.map((s) => s.id);
    const t = text(buildTree(d));
    expect(t).toContain(`   link ${b}`);
    expect(t.filter((x) => x.includes(`>link ${b}`))).toHaveLength(1);
    expect(t.slice(0, 4)).toEqual([`support ${g[0]}`, ` shaft ${h[0]}`, `  motor ${d.motors[0]!.id}`, `  link ${a}`]);
    expect(t).toContain(`  link ${c}`);
  });
  it("nascondere un ramo toglie i suoi elementi e lascia i punti in comune", () => {
    const d = fourBar(40, 120, 80, 100); alignShafts(d);
    const [a, b, c] = d.links as [MechDoc["links"][0], MechDoc["links"][0], MechDoc["links"][0]], crank = rows(d).find((x) => x.id === a.id && !x.ref)!;
    expect(branch(crank).map((x) => x.id)).toEqual([a.id, b.id]);
    expect(carried(crank)).toEqual([a.id, b.id]);
    const s = see(d, branch(crank).map((x) => x.key))!;
    expect([s.has(a.id), s.has(b.id), s.has(c.id)]).toEqual([false, false, true]);
    expect(c.points.every((p) => s.has(p))).toBe(true);
    expect(see(d, [])).toBeNull();
  });
  it("una trasmissione resta finché si vede una delle sue ruote", () => {
    const d = EXAMPLES.find((e) => /trasmissione flessibile/i.test(e.name))!.build(); alignBelts(d);
    const b = d.belts[0]!, keys = b.wheels.map((w) => wheelKey(b.id, w.point));
    expect(hiddenBy(d, new Set(keys.slice(1))).size).toBe(0);
    expect(see(d, keys)!.has(b.id)).toBe(false);
  });
  it("pezzi senza telaio e punti isolati sono in fondo", () => {
    const d = emptyDoc(), a = addPoint(d, 0, 0), b = addPoint(d, 10, 0), l = addLink(d, [a.id, b.id]), p = addPoint(d, 50, 50);
    expect(text(buildTree(d))).toEqual([`link ${l.id}`, `point ${p.id}`]);
  });
});
