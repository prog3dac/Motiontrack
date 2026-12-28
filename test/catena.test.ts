import { describe, expect, it } from "vitest";
import { addBelt, beltOf } from "../src/model/belts";
import { chainTo, isMoved, leadWheel, shaftInfos } from "../src/model/chain";
import { addCylinder, addLink, addPoint, addSlide, emptyDoc, letter, type MechDoc, nextPointName, retagCylinder } from "../src/model/doc";
import { refuse } from "../src/model/rules";
import { addShaft, alignShafts, joinShaft } from "../src/model/shafts";
import { EXAMPLES } from "../src/examples";
import { analyse } from "../src/sim/analysis";
import { drawMechanism } from "../src/ui/render";
import { pointOf } from "../src/model/doc";

const example = (name: RegExp): MechDoc => { const d = EXAMPLES.map((e) => e.build()).find((x) => name.test(x.name))!; alignShafts(d); return d; };
const draw = (d: MechDoc, o = {}) => drawMechanism(d, (id) => pointOf(d, id)!, { k: 0.5, ...o });
/** quadrilatero con il motore in A e una cinghia che parte dal bilanciere */
function fromRocker(): MechDoc {
  const d = example(/^Quadrilatero/), ground = d.points.filter((p) => p.kind === "ground"), rocker = d.links.find((l) => l.points.includes(ground[1]!.id))!;
  const o = addPoint(d, 400, 0, "ground"), e = addPoint(d, 420, 0), free = addLink(d, [o.id, e.id]);
  alignShafts(d);
  addBelt(d, [{ point: ground[1]!.id, link: rocker.id, d: 40 }, { point: o.id, link: free.id, d: 40 }]);
  return d;
}

describe("catena del moto", () => {
  it("attraversa le trasmissioni in cascata con i loro rapporti", () => {
    const d = example(/Riduttore/), last = shaftInfos(d).find((s) => s.belts.length === 1 && s.belts[0]!.name === "T2")!;
    const steps = chainTo(d, last.id);
    expect(steps.map((s) => s.name)).toEqual(["M1", "AL1", "T1", "AL2", "T2", "AL3"]);
    expect(steps.flatMap((s) => (s.type === "belt" ? [s.ratio] : []))).toEqual([-0.5, expect.closeTo(-0.5, 9)]);
  });
  it("un bilanciere riceve il moto dal meccanismo; se non lo muove niente c'è solo l'albero", () => {
    const d = example(/^Quadrilatero/), s = shaftInfos(d);
    expect(s).toHaveLength(2);
    expect(chainTo(d, s[0]!.id).map((x) => x.name)).toEqual(["M1", "AL1"]);
    expect(chainTo(d, s[1]!.id).map((x) => x.name)).toEqual(["Meccanismo", "AL2"]);
    expect(chainTo({ ...d, motors: [] }, s[1]!.id).map((x) => x.name)).toEqual(["AL2"]);
  });
  it("un bilanciere è mosso dal meccanismo, un'asta sciolta no", () => {
    const d = fromRocker(), [, rocker, free] = shaftInfos(d);
    expect(isMoved(d, rocker!.id)).toBe(true);
    expect(isMoved(d, free!.id)).toBe(false);
  });
  it("una cinghia dal bilanciere porta il moto del meccanismo; senza azionamenti si segnala", () => {
    const d = fromRocker(), free = shaftInfos(d)[2]!;
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true });
    expect(chainTo(d, free.id).map((x) => x.name)).toEqual(["Meccanismo", "AL2", "T1", "AL3"]);
    expect(leadWheel(d, d.belts[0]!)).toBe(d.belts[0]!.wheels[0]);
    expect(analyse({ ...d, motors: [] }).issues.map((i) => i.text).join("\n")).toMatch(/non ha niente che la muova/);
  });
});

describe("nomi", () => {
  it("dopo Z i punti continuano con AA e non prendono la sigla di un altro elemento", () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(letter)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
    const d = emptyDoc();
    for (let i = 0; i < 26; i++) addPoint(d, i, 0);
    expect(nextPointName(d)).toBe("AA");
  });
  it("C per i cilindri, A per tutti gli attuatori elettrici", () => {
    const d = emptyDoc(), p = [0, 1, 2, 3].map((i) => addPoint(d, i * 50, 0).id), s = addSlide(d, p[3]!), c = addCylinder(d, p[0]!, p[1]!);
    expect([s.name, c.name]).toEqual(["A1", "C1"]);
    c.axis = { law: [] }; retagCylinder(d, c);
    expect(c.name).toBe("A2");
    delete c.axis; retagCylinder(d, c);
    expect(c.name).toBe("C1");
    c.name = "Pinza"; c.axis = { law: [] }; retagCylinder(d, c);
    expect(c.name).toBe("Pinza");
  });
});

describe("simboli", () => {
  const count = (svg: string, cls: string) => svg.match(new RegExp(`class="${cls}[ "]`, "g"))?.length ?? 0;
  it("perno pieno e tacca solo dove un albero porta qualcosa", () => {
    const svg = draw(example(/^Quadrilatero/));
    expect([count(svg, "m-shaft"), count(svg, "m-key"), count(svg, "m-ring")]).toEqual([1, 1, 0]);
  });
  it("un albero folle ha il perno bianco, e i nomi compaiono quando il supporto ne porta più di uno", () => {
    const d = emptyDoc(), A = addPoint(d, 0, 0, "ground"), rod = (x: number, y: number) => { const l = addLink(d, [A.id, addPoint(d, x, y).id]); alignShafts(d); return l; }, look = () => { const s = draw(d); return ["m-shaft", "m-ring", "m-key", "m-tag loose"].map((c) => count(s, c)); };
    const a = rod(50, 0);
    expect(look()).toEqual([0, 0, 0, 0]);
    const b = rod(0, 50);
    expect(look()).toEqual([0, 0, 0, 2]);
    // due elementi calettati su un albero folle: tacche, ma perno bianco
    joinShaft(d, b.id, a.id);
    expect(look()).toEqual([0, 0, 2, 1]);
    d.motors.push({ id: "m1", name: "M1", shaft: a.shaft!, pivot: A.id, link: a.id, rpm: 30 });
    expect(look()).toEqual([1, 0, 2, 0]);
    addShaft(d, A.id, true);
    expect(look()).toEqual([1, 1, 2, 1]);
  });
  it("le sigle si nascondono da sole", () => {
    const d = example(/Trasmissione flessibile|Biella e camma/), all = draw(d);
    for (const t of ["M1", "AL1", "AL2", "T1", "K1"]) expect(all).toContain(`>${t}</text>`);
    expect(count(draw(d, { tags: false }), "m-tag")).toBe(0);
    expect(count(draw(d, { names: false, tags: true }), "m-name")).toBe(0);
  });
  it("le sigle restano ferme mentre il meccanismo si muove", () => {
    const d = example(/Riduttore/), spots = (svg: string) => [...svg.matchAll(/class="m-tag[^"]*" transform="([^"]+)"/g)].map((m) => m[1]);
    const moved = drawMechanism(d, (id) => { const p = pointOf(d, id)!; return p.kind === "ground" ? p : { x: p.x + 7, y: p.y - 9 }; }, { k: 0.5 });
    expect(spots(moved)).toEqual(spots(draw(d)));
  });
  it("i denti di due ruote vicine si alternano, anche con una corona interna", () => {
    for (const ring of [false, true]) {
      const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), m = 2, z = [20, 50] as const, L = ring ? (m * (z[1] - z[0])) / 2 : (m * (z[0] + z[1])) / 2, t = 0.7;
      const b = addPoint(d, L * Math.cos(t), L * Math.sin(t), "ground");
      const { belt } = addBelt(d, [{ point: a.id, d: 0, z: z[0] }, { point: b.id, d: 0, z: z[1], ...(ring ? { ring: true } : {}) }], m);
      expect(beltOf(d, belt.id)!.wheels).toHaveLength(2);
      // il contatto: sulla congiungente, dalla parte di A per una corona. Una ruota ci porta un dente, l'altra un vano
      const s = ring ? -1 : 1, P = { x: (s * m * z[0] * Math.cos(t)) / 2, y: (s * m * z[0] * Math.sin(t)) / 2 };
      const phase = [a, b].map((c, i) => {
        const path = [...draw(d, { k: 0.05 }).matchAll(/class="m-pulley"[^>]* d="([^"]+)"/g)][i]![1]!, last = path.split("M").pop()!, pts = last.replace("Z", "").split("L").map((q) => q.split(" ").map(Number) as [number, number]);
        const tooth = Math.atan2(-(pts[1]![1] + pts[2]![1]), pts[1]![0] + pts[2]![0]), at = Math.atan2(P.y - c.y, P.x - c.x), u = ((at - tooth) * z[i]!) / (2 * Math.PI);
        return u - Math.floor(u);
      });
      const gap = ring ? phase[1]! - phase[0]! : phase[0]! + phase[1]!;
      expect(Math.abs(gap - Math.floor(gap) - 0.5)).toBeLessThan(0.01);
    }
  });
});

describe("rifiuti", () => {
  it("dicono che cosa si è scelto e dove va l'elemento", () => {
    const d = emptyDoc(), A = addPoint(d, 0, 0, "ground"), B = addPoint(d, 50, 0), C = addPoint(d, 90, 0, "ground");
    addLink(d, [A.id, B.id]); const l = addLink(d, [B.id, addPoint(d, 50, 60).id]), still = addLink(d, [A.id, C.id]);
    expect(refuse(d, "motor", B.id)).toBe("B è una cerniera mobile. Un motore sta su un albero: scegli un supporto o un elemento che gira attorno a uno");
    expect(refuse(d, "pulley", l.id)).toMatch(/^Questo elemento non gira attorno a un supporto\. Una puleggia/);
    expect(refuse(d, "motor", still.id)).toMatch(/due supporti, quindi è fermo/);
    expect(refuse(d, "slide", A.id)).toMatch(/^A è un supporto\. Un attuatore lineare muove un corsoio a guida fissa/);
    expect(refuse(d, "motor")).toMatch(/^Un motore sta su un albero/);
  });
});
