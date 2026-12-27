import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { addCam, addCamBody, addGroundGuide, addLink, addMotion, addPoint, defaultLaw, defaultProgram, defaultSteps, emptyDoc, type MechDoc, mergeDoc, motorMates, parseDoc, setLoad, sourceIds } from "../src/model/doc";
import { flipShaft, joinMotor, motorGroups, nameMotors, splitMotor, syncMotors } from "../src/model/motors";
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
  nameMotors(d);
  return d;
}
const profiles = (d: MechDoc) => d.cams.map((c) => camProfile(c, camMotion(d, c)!, 10));

describe("motori con lo stesso nome", () => {
  it("tre camme sullo stesso asse passano a un motore solo senza cambiare posizione, fase, legge e profilo", () => {
    const d = threeCams([30, 45, 60]), was = structuredClone(d);
    expect(d.motors.map((m) => m.name)).toEqual(["M1", "M2", "M3"]);
    expect(analyse(d)).toMatchObject({ dof: 3, drivers: 3, ok: true });
    expect([joinMotor(d, "m2", "m1"), joinMotor(d, "m3", "M1")]).toEqual([null, null]);
    expect(d.motors.map((m) => [m.name, m.rpm])).toEqual([["M1", 30], ["M1", 30], ["M1", 30]]);
    expect([d.points, d.links, d.cams]).toEqual([was.points, was.links, was.cams]);
    expect(profiles(d)).toEqual(profiles(was));
    expect(analyse(d)).toMatchObject({ dof: 1, drivers: 1, ok: true, issues: [] });
    expect(computeCycle(d)!.period).toBeCloseTo(2, 9);
  });
  it("il comando cambiato in un albero vale per tutti, anche quando cambia tipo", () => {
    const d = threeCams();
    joinMotor(d, "m2", "M1");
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
  it("un albero al contrario segue i giri ma non il verso; staccato tiene il suo comando", () => {
    const d = threeCams();
    joinMotor(d, "m2", "M1");
    let was = structuredClone(d);
    flipShaft(d.motors[1]!);
    syncMotors(was, d);
    expect(d.motors.map((m) => m.rpm)).toEqual([30, -30, 30]);
    was = structuredClone(d);
    d.motors[1]!.rpm = -50;
    syncMotors(was, d);
    expect(d.motors.map((m) => m.rpm)).toEqual([50, -50, 30]);
    splitMotor(d, "m2");
    expect(d.motors[1]).toMatchObject({ name: "M2", rpm: -50 });
    expect(d.motors[1]!.rev).toBeUndefined();
    expect(motorGroups(d)).toHaveLength(3);
  });
  it("coppia e potenza si sommano, con il segno di chi gira al contrario", () => {
    for (const rev of [false, true]) {
      const d = threeCams();
      joinMotor(d, "m2", "M1"); joinMotor(d, "m3", "M1");
      if (rev) flipShaft(d.motors[2]!);
      const c = computeCycle(d)!, F = computeForces(d, c)!, [t, ...rest] = driverTotals(d, F), w = (30 * 2 * Math.PI) / 60;
      expect(rest).toEqual([]);
      expect(t).toMatchObject({ name: "Motore M1", shafts: ["m1", "m2", "m3"] });
      t!.power.forEach((p, i) => {
        expect(p).toBeCloseTo(F.drivers.reduce((s, x) => s + x.power[i]!, 0), 9);
        expect(p).toBeCloseTo(t!.effort[i]! * w, 6);
      });
      const [head, first] = csv(d, c, F).split("\r\n");
      expect(head).toContain("Motore M1 coppia totale [N·m];Motore M1 potenza totale [W]");
      expect(first!.split(";").length).toBe(head!.split(";").length);
    }
  });
  it("un motore ricavato da un movimento voluto non si collega, e uno in comune non si ricava", () => {
    const d = EXAMPLES.find((e) => e.id === "quadrilatero")!.build();
    mergeDoc(d, structuredClone(d), 400, 0);
    expect(d.motors.map((m) => m.name)).toEqual(["M1", "M2"]);
    const shared = structuredClone(d), link = d.links[2]!, pivot = link.points.find((p) => d.points.find((q) => q.id === p)!.kind === "ground")!;
    expect(addMotion(d, { type: "turn", link: link.id, pivot }).driver).toBe("m1");
    expect(joinMotor(d, "m2", "M1")).toMatch(/movimento voluto/);
    expect(joinMotor(d, "m1", "M2")).toMatch(/movimento voluto/);
    expect(joinMotor(shared, "m2", "M1")).toBeNull();
    expect(sourceIds(shared)).toEqual([]);
    expect(addMotion(shared, { type: "turn", link: link.id, pivot }).driver).toBe("");
  });
});

describe("motori nei file e nelle copie", () => {
  it("un file senza nomi li riceve; con lo stesso nome vale il comando del primo", () => {
    const old = JSON.parse(JSON.stringify(threeCams([30, 40, -50])));
    for (const m of old.motors) delete m.name;
    expect(parseDoc(JSON.stringify(old)).motors.map((m) => [m.name, m.rpm])).toEqual([["M1", 30], ["M2", 40], ["M3", -50]]);
    old.motors[0].name = "Albero"; old.motors[1].name = " albero"; old.motors[2].name = "Albero"; old.motors[2].rev = true;
    const d = parseDoc(JSON.stringify(old));
    expect(d.motors.map((m) => [m.name, m.rpm])).toEqual([["Albero", 30], ["Albero", 30], ["Albero", -30]]);
    expect(parseDoc(JSON.stringify(d))).toEqual(d);
  });
  it("una copia può restare sullo stesso motore; un meccanismo aggiunto ne ha di suoi, collegati tra loro come prima", () => {
    const d = threeCams();
    joinMotor(d, "m2", "M1");
    const copy = structuredClone(d), added = structuredClone(d);
    mergeDoc(copy, structuredClone(d), 300, 0, true);
    expect(copy.motors.map((m) => m.name)).toEqual(["M1", "M1", "M3", "M1", "M1", "M3"]);
    mergeDoc(added, structuredClone(d), 300, 0);
    expect(added.motors.map((m) => m.name)).toEqual(["M1", "M1", "M3", "M2", "M2", "M4"]);
    expect(motorMates(added, added.motors[3]!.id)).toHaveLength(1);
  });
});
