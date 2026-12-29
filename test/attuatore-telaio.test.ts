import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCylinder, addGroundGuide, addPoint, defaultSteps, emptyDoc, type MechDoc, pointOf } from "../src/model/doc";
import { analyse } from "../src/sim/analysis";
import { derivedCurve } from "../src/sim/camlaw";
import { computeCycle } from "../src/sim/cycle";
import { checkDrives, driveSeries } from "../src/sim/inverse";
import { drawMechanism } from "../src/ui/render";

const errors = (d: MechDoc) => analyse(d).issues.filter((i) => i.level === "error");
/** camma ricavata da un movimento voluto, più un attuatore a parte tra due punti */
function withActuator(rail: boolean, times = [1, 0.5, 1, 0.5]) {
  const d = EXAMPLES.find((e) => e.id === "voluto-camma")!.build();
  const a = addPoint(d, -300, -400, "ground"), b = addPoint(d, -100, -400, rail ? "free" : "ground");
  if (rail) addGroundGuide(d, b.id);
  const c = addCylinder(d, a.id, b.id);
  c.name = "A9";
  c.axis = { law: defaultSteps(80).map((s, i) => ({ ...s, time: times[i]! })) };
  return { d, a, b, c };
}

describe("attuatore tra due punti a telaio", () => {
  it("l'errore nomina l'attuatore e gli attacchi, e non accusa le camme", () => {
    const { d, a, b, c } = withActuator(false), e = errors(d);
    expect(e).toHaveLength(1);
    expect(e[0]!.ids).toEqual([c.id]);
    expect(e[0]!.text).toContain(`L'attuatore A9 non può muoversi: i suoi attacchi ${a.name} e ${b.name}`);
    delete c.axis;
    expect(errors(d)[0]!.text).toContain("Il cilindro A9");
  });
});

describe("tempi degli azionamenti e camme ricavate", () => {
  it("un attuatore separato può avere una durata sua, e la camma resta la stessa", () => {
    const alone = EXAMPLES.find((e) => e.id === "voluto-camma")!.build(), { d, b, c } = withActuator(true, [1.1, 0.4, 1.1, 0.4]), cam = d.cams[0]!.id;
    expect(errors(d)).toEqual([]);
    const k = derivedCurve(d, cam), k0 = derivedCurve(alone, cam);
    if (!k || !k0 || typeof k === "string" || typeof k0 === "string") throw new Error("camma non ricavata");
    k.s.forEach((s, i) => expect(s).toBeCloseTo(k0.s[i]!, 6));
    const cy = computeCycle(d)!, one = computeCycle(alone)!.period;
    expect(cy.closed).toBe(true);
    expect(Math.abs(one - 3)).toBeGreaterThan(0.1);
    for (const T of [one, 3]) expect(cy.period / T).toBeCloseTo(Math.round(cy.period / T), 6);
    expect(Math.max(...driveSeries(d, cy, c.id).pos)).toBeCloseTo(80, 3);
    expect(checkDrives(d, cy)).toEqual([]);
    expect(pointOf(d, b.id)!.kind).toBe("free");
  });
  it("se è collegato alla camma, l'errore dice quale azionamento non torna e quanto dura", () => {
    const { d, b } = withActuator(true, [1.1, 0.4, 1.1, 0.4]), cam = d.cams[0]!;
    // la guida del corsoio sta sull'asta del cedente o su quella mossa dal movimento voluto
    const l = d.links.find((x) => x.points.includes(cam.point)) ?? d.links.find((x) => x.id !== cam.link)!;
    const [p, q] = l.points as [string, string];
    d.guides = d.guides.filter((g) => g.point !== b.id);
    d.guides.push({ id: "g99", point: b.id, on: { type: "link", link: l.id, a: p, b: q } });
    const P = pointOf(d, p)!, Q = pointOf(d, q)!; b.x = (P.x + Q.x) / 2; b.y = (P.y + Q.y) / 2;
    const e = errors(d).map((x) => x.text).join("\n");
    expect(e).toMatch(/deve ripetersi a ogni suo giro, che dura .* s\. Non è così per: Attuatore A9 \(3 s\)/);
  });
});

describe("disegno del motore dell'attuatore", () => {
  const draw = (x: number, y: number, axis = true) => {
    const d = emptyDoc(), a = addPoint(d, 0, 0, "ground"), b = addPoint(d, x, y), c = addCylinder(d, a.id, b.id);
    if (axis) c.axis = { law: defaultSteps(40) };
    return drawMechanism(d, (id) => pointOf(d, id)!, { k: 1, sel: new Set() });
  };
  it("ha la M solo se è elettrico, e la M resta dritta", () => {
    expect(draw(200, 0, false)).not.toContain("m-drive");
    expect(draw(0, 200)).toMatch(/rotate\(-90\)"[\s\S]*class="m-drive-name" transform="[^"]*rotate\(90\)"/);
  });
  it("il nome dell'attacco si sposta solo se coprirebbe il motore", () => {
    expect(draw(200, 0)).toMatch(/class="m-name" text-anchor="end"/);
    for (const s of [draw(-200, 0), draw(200, 0, false)]) expect(s).not.toMatch(/class="m-name" text-anchor/);
  });
});
