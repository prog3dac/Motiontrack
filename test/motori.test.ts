import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCam, addCamBody, addGroundGuide, addLink, addMotion, addPoint, defaultLaw, defaultProgram, defaultSteps, emptyDoc, type MechDoc, mergeDoc, parseDoc, setLoad, sourceIds } from "../src/model/doc";
import { flipShaft, joinMotor, nameMotors, splitMotor, syncMotors } from "../src/model/motors";
import { alignShafts } from "../src/model/shafts";
import { analyse } from "../src/sim/analysis";
import { camMotion, camProfile } from "../src/sim/cam";
import { computeCycle } from "../src/sim/cycle";
import { computeForces, driverTotals } from "../src/sim/forces";
import { csv } from "../src/sim/results";

/** tre camme con centri sovrapposti, ognuna col suo corpo, la sua fase e il suo motore */
function threeCams(rpm = [30, 30, 30]): MechDoc {
  const d = emptyDoc();
  [90, 210, 330].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180, at = (r: number) => [r * Math.cos(a), r * Math.sin(a)] as const;
    const o = addPoint(d, 0, 0, "ground"), body = addCamBody(d, o.id, 20), q = addPoint(d, ...at(60)), t = addPoint(d, ...at(130));
    addLink(d, [q.id, t.id]); addGroundGuide(d, q.id, deg); addGroundGuide(d, t.id, deg);
    d.motors.push({ id: `m${i + 1}`, pivot: o.id, link: body.id, rpm: rpm[i]! });
    Object.assign(addCam(d, body.id, o.id, q.id, 8, defaultLaw(10 + i)), { phase: 40 * i });
    setLoad(d, t.id, { fx: -20 * Math.cos(a), fy: -20 * Math.sin(a) });
  });
  alignShafts(d); nameMotors(d);
  return d;
}
const profiles = (d: MechDoc) => d.cams.map((c) => camProfile(c, camMotion(d, c)!, 10));

describe("motori che ne seguono un altro", () => {
  it("tre camme sullo stesso asse prendono lo stesso comando senza cambiare posizione, fase, legge e profilo, e restano tre motori", () => {
    const d = threeCams([30, 45, 60]), was = structuredClone(d);
    expect(d.motors.map((m) => m.name)).toEqual(["M1", "M2", "M3"]);
    expect([joinMotor(d, "m2", "m1"), joinMotor(d, "m3", "m1")]).toEqual([null, null]);
    expect(d.motors.map((m) => [m.name, m.rpm, m.follow])).toEqual([["M1", 30, undefined], ["M2", 30, "m1"], ["M3", 30, "m1"]]);
    expect([d.points, d.links, d.cams]).toEqual([was.points, was.links, was.cams]);
    expect(profiles(d)).toEqual(profiles(was));
    expect(analyse(d)).toMatchObject({ dof: 3, drivers: 3, ok: true, issues: [] });
    expect(computeCycle(d)!.period).toBeCloseTo(2, 9);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("chi segue un motore che ne segue un altro segue il primo", () => {
    const d = threeCams([30, 45, 60]);
    joinMotor(d, "m2", "m1"); joinMotor(d, "m3", "m2");
    expect(d.motors.map((m) => m.follow)).toEqual([undefined, "m1", "m1"]);
    // chi era seguito porta con sé gli altri
    const e = threeCams([30, 45, 60]);
    joinMotor(e, "m3", "m2"); joinMotor(e, "m2", "m1");
    expect(e.motors.map((m) => [m.follow, m.rpm])).toEqual([[undefined, 30], ["m1", 30], ["m1", 30]]);
    // chi è seguito non può seguire uno dei suoi
    expect(joinMotor(e, "m1", "m2")).toBeNull();
    expect(e.motors[0]!.follow).toBeUndefined();
  });
  it("il comando cambiato in uno vale per tutti, anche quando cambia tipo", () => {
    const d = threeCams();
    joinMotor(d, "m2", "m1");
    let was = structuredClone(d);
    d.motors[1]!.rpm = -75;
    syncMotors(was, d);
    expect(d.motors.map((m) => m.rpm)).toEqual([-75, -75, 30]);
    was = structuredClone(d);
    d.motors[0]!.swing = { angle: 50, program: defaultProgram() };
    syncMotors(was, d);
    expect(d.motors.map((m) => m.swing?.angle)).toEqual([50, 50, undefined]);
    was = structuredClone(d);
    delete d.motors[1]!.swing; d.motors[1]!.law = defaultSteps(90);
    syncMotors(was, d);
    expect(d.motors[0]).toMatchObject({ law: defaultSteps(90) });
    expect(d.motors[0]!.swing).toBeUndefined();
  });
  it("al contrario segue i giri ma non il verso; reso indipendente tiene nome e comando", () => {
    const d = threeCams();
    joinMotor(d, "m2", "m1");
    let was = structuredClone(d);
    flipShaft(d, d.motors[1]!);
    syncMotors(was, d);
    expect(d.motors.map((m) => m.rpm)).toEqual([30, -30, 30]);
    was = structuredClone(d);
    d.motors[1]!.rpm = -50;
    syncMotors(was, d);
    expect(d.motors.map((m) => m.rpm)).toEqual([50, -50, 30]);
    splitMotor(d, "m2");
    expect(d.motors[1]).toMatchObject({ name: "M2", rpm: -50 });
    expect([d.motors[1]!.rev, d.motors[1]!.follow]).toEqual([undefined, undefined]);
  });
  it("tolto il motore seguito, il primo che lo seguiva ne prende il posto e i versi restano", () => {
    const d = threeCams();
    joinMotor(d, "m2", "m1"); joinMotor(d, "m3", "m1"); flipShaft(d, d.motors[1]!);
    d.motors.shift(); nameMotors(d);
    expect(d.motors.map((m) => [m.id, m.follow, m.rev, m.rpm])).toEqual([["m2", undefined, undefined, -30], ["m3", "m2", true, 30]]);
  });
  it("ogni motore ha la sua coppia e la sua potenza", () => {
    const d = threeCams();
    joinMotor(d, "m2", "m1"); joinMotor(d, "m3", "m1");
    const c = computeCycle(d)!, F = computeForces(d, c)!, t = driverTotals(d, F);
    expect(t.map((x) => [x.name.slice(0, 9), x.shafts])).toEqual([["Motore M1", ["m1"]], ["Motore M2", ["m2"]], ["Motore M3", ["m3"]]]);
    t.forEach((x, i) => { expect(x.effort).toEqual(F.drivers[i]!.effort); });
    expect(Math.max(...t[1]!.effort.map(Math.abs))).toBeGreaterThan(0);
    const [head, first] = csv(d, c, F).split("\r\n");
    for (const n of ["M1", "M2", "M3"]) expect(head).toContain(n);
    expect(first!.split(";").length).toBe(head!.split(";").length);
  });
  it("un motore ricavato da un movimento voluto non segue e non si fa seguire, e uno che segue non si ricava", () => {
    const d = EXAMPLES.find((e) => e.id === "quadrilatero")!.build();
    mergeDoc(d, structuredClone(d), 400, 0);
    expect(d.motors.map((m) => m.name)).toEqual(["M1", "M2"]);
    const [a, b] = d.motors.map((m) => m.id) as [string, string], shared = structuredClone(d), link = d.links[2]!, pivot = link.points.find((p) => d.points.find((q) => q.id === p)!.kind === "ground")!;
    expect(addMotion(d, { type: "turn", link: link.id, pivot }).driver).toBe(a);
    expect(joinMotor(d, b, a)).toMatch(/movimento voluto/);
    expect(joinMotor(d, a, b)).toMatch(/movimento voluto/);
    expect(joinMotor(shared, b, a)).toBeNull();
    expect(sourceIds(shared)).toEqual([]);
    expect(addMotion(shared, { type: "turn", link: link.id, pivot }).driver).toBe("");
  });
});

describe("motori nei file e nelle copie", () => {
  it("un file di prima: chi non ha nome lo riceve, chi aveva lo stesso nome segue il primo", () => {
    const { shafts: _, ...x } = threeCams([30, 40, -50]), old = JSON.parse(JSON.stringify({ ...x, version: 1 }));
    for (const m of old.motors) { delete m.name; delete m.shaft; }
    for (const l of old.links) delete l.shaft;
    expect(parseDoc(JSON.stringify(old)).motors.map((m) => [m.name, m.rpm])).toEqual([["M1", 30], ["M2", 40], ["M3", -50]]);
    old.motors[0].name = "Albero"; old.motors[1].name = " albero"; old.motors[2].name = "Albero"; old.motors[2].rev = true;
    const d = parseDoc(JSON.stringify(old));
    expect(d.motors.map((m) => [m.name, m.rpm, m.follow, m.rev])).toEqual([["Albero", 30, undefined, undefined], ["M1", 30, "m1", undefined], ["M2", -30, "m1", true]]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("una copia può seguire l'originale; un meccanismo aggiunto ha motori suoi, collegati tra loro come prima", () => {
    const d = threeCams();
    joinMotor(d, "m2", "m1");
    const copy = structuredClone(d), added = structuredClone(d), leads = (x: MechDoc) => x.motors.map((m) => x.motors.findIndex((y) => y.id === m.follow));
    mergeDoc(copy, structuredClone(d), 300, 0, true);
    expect(leads(copy)).toEqual([-1, 0, -1, 0, 0, 2]);
    mergeDoc(added, structuredClone(d), 300, 0);
    expect(leads(added)).toEqual([-1, 0, -1, -1, 3, -1]);
    for (const x of [copy, added]) expect(new Set(x.motors.map((m) => m.name)).size).toBe(6);
  });
});
