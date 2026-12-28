import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { isCamBody, type MechDoc } from "../src/model/doc";
import { byKind, filterKinds, type Kind, KINDS, newKinds } from "../src/model/kinds";
import { addShaft } from "../src/model/shafts";
import { drawMechanism } from "../src/ui/render";

const only = (k: Kind) => new Set(KINDS.map(([x]) => x).filter((x) => x !== k));
const draw = (d: MechDoc, off: Set<Kind>) => { const f = filterKinds(d, null, off); return drawMechanism(d, (id) => d.points.find((p) => p.id === id)!, { k: 0.5, show: f, frames: !off.has("support"), tags: true }); };

describe("filtro per tipo", () => {
  it("senza tipi nascosti non cambia niente; nascondendoli tutti restano solo i punti isolati", () => {
    for (const x of EXAMPLES) {
      const d = x.build();
      expect(filterKinds(d, null, new Set())).toBeNull();
      const none = filterKinds(d, null, new Set(KINDS.map(([k]) => k)))!, used = new Set(d.links.flatMap((l) => l.points).concat(d.cylinders.flatMap((c) => [c.a, c.b])));
      expect([...none].filter((id) => used.has(id) || !id.startsWith("p")), x.id).toEqual([]);
    }
  });
  it("con un tipo solo si vedono tutti i suoi elementi, con i loro punti, e nessun altro", () => {
    for (const x of EXAMPLES) {
      const d = x.build(), all = byKind(d);
      for (const [k] of KINDS) {
        const f = filterKinds(d, null, only(k))!;
        for (const e of all[k]) if (k !== "guide" || d.guides.find((g) => g.id === e.id)!.on.type === "ground") expect(f.has(e.id), `${x.id} ${k}`).toBe(true);
        for (const [o] of KINDS) if (o !== k && o !== "support") for (const e of all[o]) expect(f.has(e.id), `${x.id} ${k}/${o}`).toBe(false);
        for (const l of d.links) if (isCamBody(d, l)) expect(f.has(l.id)).toBe(k === "cam");
        if (k === "cam") for (const c of d.cams) expect([c.pivot, c.point].every((p) => f.has(p))).toBe(true);
      }
    }
  });
  it("si somma ai livelli: quello che nascondono resta nascosto", () => {
    const d = EXAMPLES.find((e) => e.id === "quadrilatero")!.build(), l = d.links[0]!, base = new Set([l.id, ...l.points]);
    expect([...filterKinds(d, base, new Set<Kind>(["motor"]))!].sort()).toEqual([...base].sort());
  });
  it("il disegno segue il filtro, alberi compresi", () => {
    const d = EXAMPLES.find((e) => e.id === "quadrilatero")!.build();
    expect(draw(d, new Set())).toMatch(/m-motor[\s\S]*m-key/);
    expect(draw(d, new Set<Kind>(["shaft"]))).not.toMatch(/m-key/);
    expect(draw(d, new Set<Kind>(["motor"]))).not.toMatch(/"m-motor"/);
    const shafts = draw(d, only("shaft"));
    expect(shafts).toMatch(/m-key/);
    expect(shafts).not.toMatch(/m-link/);
    // senza il simbolo del telaio il perno resta
    const pins = (svg: string) => svg.match(/class="m-(pin|shaft)/g)!.length, all = draw(d, new Set()), bare = draw(d, new Set<Kind>(["support"]));
    expect(pins(bare)).toBe(pins(all)); expect(bare).not.toMatch(/m-hatch/); expect(all).toMatch(/m-hatch/);
  });
  it("riconosce i tipi appena aggiunti", () => {
    const d = EXAMPLES.find((e) => e.id === "quadrilatero")!.build(), bare = structuredClone(d);
    bare.motors = [];
    expect(newKinds(bare, d)).toEqual(["motor"]);
    expect(newKinds(d, d)).toEqual([]);
    const s = addShaft(d, d.points.find((p) => p.kind === "ground")!.id, true);
    expect(newKinds(bare, d)).toEqual(["shaft", "motor"]);
    expect(byKind(d).shaft.map((e) => e.id)).toContain(s.id);
    expect(draw(d, only("shaft"))).toContain(`>${s.name}</text>`);
  });
});
