/** Schede che compaiono al passaggio del mouse. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { show } from "./shared";
import { fmt, type Pt } from "../render";
import { listing } from "../menu";
import type { Card } from "../hover";
import { basePair } from "../../sim/system";
import { missing, shapeOf } from "../../sim/sketch";
import { methodText } from "./plans";
import { lawTime, programTime } from "../../sim/drive";
import { linkValue, pointValue } from "../../sim/cycle";
import { camMotion, camReport, followerOf, pressLimit } from "../../sim/cam";
import { TORSION_KEYS, torsionOf, torsionsAt, torsionTorque } from "../../model/torsion";
import { linksOn, shaftOf, shaftsAt } from "../../model/shafts";
import { bodyMass } from "../../model/outline";
import { camOf, corePoints, cylinderOf, dist, driverName, guideOf, isCamBody, linkOf, linksAt, loadOf, motionOf, pointOf, slotOf, slotsOf, SPRING_KEYS, springForce, springOf, springsAt, targetName } from "../../model/doc";
import { leadWheel } from "../../model/chain";
import { beltOf, beltRatio, beltRun, wheelShaft } from "../../model/belts";
import type { Ctx } from "./ctx";

export function aboutCards(ctx: Ctx) {
  // --- informazioni al passaggio del mouse ----------------------------------------------------
  /** un elemento in breve. In Simula i valori sono quelli della posizione mostrata */
  function about(id: string): Card | null {
    const s = ctx.sample(), c = ctx.cycle, pos = ctx.posAt(s), rows: [string, string][] = [], add = (k: string, v: string | false | undefined | null) => { if (v) rows.push([k, v]); };
    const up = (t: string) => t.replace(/^./, (x) => x.toUpperCase()), names = (ids: string[]) => ids.map((x) => pointOf(ctx.doc, x)!.name).join(", ");
    const bad = ctx.info.issues.find((i) => i.ids.includes(id)), tail = { rows, ...(bad ? { bad: `${bad.level === "error" ? "Errore" : "Avviso"}: ${bad.text}` } : {}) };
    // vicino a un blocco velocità e forze crescono senza limite: lì non dicono niente
    const live = s && c && !c.limits && c.stop === null ? s : null, at = s && c ? Math.min(c.samples.length - 1, Math.round((s.t / c.period) * (c.samples.length - 1))) : 0, F = live && ctx.forces();
    const shaftOn = (key?: string) => { const x = shaftOf(ctx.doc, key); if (x) add("Albero", `${x.name}, ${ctx.shaftMotion(x.id)}`); };
    const p = pointOf(ctx.doc, id), l = linkOf(ctx.doc, id), y = cylinderOf(ctx.doc, id), k = slotOf(ctx.doc, id), cam = camOf(ctx.doc, id), b = beltOf(ctx.doc, id), axle = shaftOf(ctx.doc, id), motor = ctx.doc.motors.find((m) => m.id === id), slide = ctx.doc.slides.find((x) => x.id === id);
    if (p) {
      const q = pos(id), on = guideOf(ctx.doc, id)?.on, i = c?.index.get(id), load = loadOf(ctx.doc, id);
      add("Posizione", `X ${show(q.x, 2)}, Y ${show(q.y, 2)} mm`);
      add("Vincolo", p.kind === "ground" ? `cerniera a telaio${p.locked ? ", Fisso" : ""}` : !on ? "mobile" : on.type === "ground" ? `guida fissa a ${show(on.angle, 2)}°` : on.type === "slot" ? `perno nell'asola ${slotOf(ctx.doc, on.slot)!.name}` : `scorre lungo ${names([on.a, on.b]).replace(", ", "–")}`);
      if (live && p.kind !== "ground" && i !== undefined) { add("Velocità", `${fmt(pointValue(live, i, "v"), 3)} m/s`); add("Accelerazione", `${fmt(pointValue(live, i, "a"), 2)} m/s²`); }
      if (F) { const j = F.joints.find((x) => x.point === id) ?? F.guides.find((x) => x.point === id); add("Reazione", j && `${fmt(j.force[at]!, 1)} N`); }
      add("Unisce", listing([...linksAt(ctx.doc, id).filter((x) => !isCamBody(ctx.doc, x)).map((x) => ctx.nameOf(x.id)), ...ctx.doc.cylinders.filter((x) => x.a === id || x.b === id).map((x) => ctx.nameOf(x.id)), ...springsAt(ctx.doc, id).map((x) => ctx.nameOf(x.id)), ...torsionsAt(ctx.doc, id).map((x) => ctx.nameOf(x.id)), ...ctx.doc.cams.filter((x) => x.pivot === id || x.point === id).map((x) => ctx.nameOf(x.id))]));
      for (const x of shaftsAt(ctx.doc, id)) add(`Albero ${x.name}`, ctx.shaftMotion(x.id));
      for (const m of ctx.doc.motors) if (m.pivot === id && !m.belt) add(`Motore ${m.name}`, m.law ? methodText(m) : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : ctx.turnText(m.rpm));
      if (load) add("Carichi", [(load.fx || load.fy) && `forza X ${show(load.fx)}, Y ${show(load.fy)} N`, load.resist && `resistenza ${show(load.resist)} N`, load.mass && `massa ${show(load.mass)} kg`].filter(Boolean).join("; "));
      return { title: ctx.pointTitle(p), ...tail };
    }
    if (l && !isCamBody(ctx.doc, l)) {
      const [A, B] = basePair(ctx.doc, id).map(pos) as [Pt, Pt], core = corePoints(ctx.doc, l), left = l.sketch?.cons.length ? missing(shapeOf(ctx.doc, id)) : -1;
      add(core.length > 2 ? `Distanza ${names(basePair(ctx.doc, id)).replace(", ", "–")}` : "Lunghezza", `${show(dist(A, B))} mm`);
      add("Angolo", `${show((Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI, 2)}°`);
      if (live && c) { add("Velocità angolare", `${fmt(linkValue(ctx.doc, c, live, id, "omega"), 2)} rad/s`); add("Accelerazione angolare", `${fmt(linkValue(ctx.doc, c, live, id, "alpha"), 1)} rad/s²`); }
      if (!s) add("Quote", left < 0 ? "nessuna: si ridimensiona trascinandone i punti" : left ? `vincolato in parte, ${left === 1 ? "ne manca 1" : `ne mancano ${left}`}` : "vincolato del tutto");
      add("Asole", slotsOf(ctx.doc, id).map((x) => x.name).join(", "));
      const kg = bodyMass(ctx.doc, l); add("Massa", !!kg && `${show(kg)} kg`);
      shaftOn(l.shaft);
      return { title: ctx.linkTitle(l), ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    const spring = springOf(ctx.doc, id);
    if (spring) {
      const x = F?.springs.find((r) => r.id === id), len = dist(pos(spring.a), pos(spring.b));
      add("Lunghezza", `${show(len, 2)} mm`);
      add(spring.type === "damp" ? "Forza" : spring.type === "pull" ? "Tiro" : "Spinta", `${fmt(Math.abs(x && s ? x.force[at]! : springForce(spring, len)), 1)} N`);
      for (const k of SPRING_KEYS[spring.type]) { const [sign, , unit] = ctx.springData()[k]; add(sign, `${show(spring[k] ?? 0)} ${unit}${spring.locks.includes(k) ? ", bloccato" : ""}`); }
      return { title: ctx.springTitle(spring), ...tail };
    }
    const twist = torsionOf(ctx.doc, id);
    if (twist) {
      const bend = s ? ctx.bendAt(twist, s) : twist.a1;
      add("Lavora tra", ctx.between(twist)); add("Freccia", `${fmt(bend, 1)}°`); add("Coppia", `${fmt(torsionTorque(twist, bend), 0)} N·mm`);
      for (const k of TORSION_KEYS) { const [sign, , unit] = ctx.torsionData[k]; add(sign, `${show(twist[k])} ${unit}${twist.locks.includes(k) ? ", bloccato" : ""}`); }
      return { title: `Molla ${twist.name}`, ...tail };
    }
    if (y) {
      const d = F && F.drivers.find((x) => x.id === id), own = motionOf(ctx.doc, id);
      add("Lunghezza", `${show(dist(pos(y.a), pos(y.b)), 2)} mm${y.length !== undefined && !ctx.sim ? ", bloccata" : ""}`);
      if (own) add("Comando", `ricavato dal movimento di ${targetName(ctx.doc, own.on)}`);
      else if (y.axis) add("Ciclo", `${show(lawTime(y.axis.law))} s, ${methodText(y.axis)}`);
      else { add("Corsa", `${show(y.stroke)} mm${y.hold ? ", bloccata" : ""}, disegnato con stelo ${y.from === "in" ? "dentro" : "fuori"}`); add("Ciclo", `${show(programTime(y.program))} s`); }
      if (d) add(d.effort[at]! < 0 ? "Tiro" : "Spinta", `${fmt(Math.abs(d.effort[at]!), 1)} N`);
      return { title: up(driverName(ctx.doc, id)), ...tail };
    }
    if (k) {
      const w = ctx.pathOfSlot(k);
      add("Elemento", ctx.linkTitle(linkOf(ctx.doc, k.link)!)); add(w.arc ? "Raggio" : "Interasse", `${show(w.arc ? w.radius : w.length)} mm`); add("Larghezza", `${show(k.width)} mm`);
      add("Perni", names(ctx.doc.guides.filter((g) => g.on.type === "slot" && g.on.slot === id).map((g) => g.point)) || "nessuno");
      return { title: `Asola ${k.name}`, ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    if (cam) {
      const m = camMotion(ctx.doc, cam), f = followerOf(ctx.doc, cam);
      add("Tipo", (cam.linear && ctx.PLATE_NAMES[cam.type]) || ctx.CAM_NAMES[cam.type]);
      add("Cedente", f && `${f.type === "slide" ? "punteria" : "leva oscillante"}, rullo in ${pointOf(ctx.doc, cam.point)!.name}`);
      if (m) { const r = camReport(cam, m); add(up(ctx.baseName(cam)), `${show(m.base, 2)} mm${cam.base === undefined ? "" : cam.linear ? ", bloccata" : ", bloccato"}`); add("Raggio rullo", `${show(cam.roller)} mm`); add("Alzata massima", ctx.liftText(cam, m)); add("Angolo di pressione", `${fmt(r.press, 1)}°${r.press > pressLimit(m) ? `, oltre ${pressLimit(m)}°` : ""}`); }
      if (F) add("Spinta sul cedente", `${fmt(F.cams.find((x) => x.id === id)!.force[at]!, 1)} N`);
      if (!cam.linear) shaftOn(linkOf(ctx.doc, cam.link)?.shaft);
      return { title: `Camma ${cam.name}`, ...tail };
    }
    if (b) {
      const run = b.module ? null : beltRun(ctx.doc, b), lead = leadWheel(ctx.doc, b);
      add("Modulo", !!b.module && `${show(b.module)} mm`);
      for (const w of b.wheels) { const x = wheelShaft(ctx.doc, w), r = lead && x && w !== lead ? beltRatio(lead, w) : null; add(`Centro ${pointOf(ctx.doc, w.point)!.name}`, `${b.module ? `${w.z} denti` : `Ø ${show(w.d)} mm`}${w === lead ? ", motrice" : r ? `, ${show(Math.abs(r))} giri per giro${r < 0 ? " al contrario" : ""}` : x ? "" : ", folle"}`); }
      if (run && typeof run !== "string") add("Lunghezza della cinghia", `${fmt(run.length, 1)} mm`);
      return { title: `${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`, ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    if (axle) {
      add("Supporto", pointOf(ctx.doc, axle.at)!.name); add("Porta", linksOn(ctx.doc, id).length ? up(ctx.bodies(linksOn(ctx.doc, id))) : "niente"); add("Moto", ctx.motionText(id));
      return { title: `Albero ${axle.name}`, ...tail };
    }
    if (motor) { add("Comando", ctx.motorText(motor).replace(/^[^:]*: /, "")); return { title: `Motore ${motor.name}`, ...tail }; }
    if (slide) { add("Muove", `corsoio ${pointOf(ctx.doc, slide.point)!.name}`); add("Ciclo", motionOf(ctx.doc, id) ? "ricavato da un movimento voluto" : `${show(lawTime(slide.axis.law))} s, ${methodText(slide.axis)}`); return { title: `Attuatore ${slide.name}`, ...tail }; }
    return null;
  }

  return { about };
}
