/** Risultati della simulazione, confronto e serie dei grafici. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, show } from "./shared";
import { fmt } from "../render";
import { listing } from "../menu";
import { QUANTITIES, type Quantity, type Series, valuesOf } from "../graph";
import { crankAngle, cylinderLength, extremes, movingLinks, movingPoints, peak, slotUse, swingOf, travelOf } from "../../sim/results";
import { driveSeries } from "../../sim/inverse";
import { computeForces, driverTotals, hasLoads } from "../../sim/forces";
import { isSteady, mainMotor } from "../../sim/drive";
import type { Cycle } from "../../sim/cycle";
import { clashName, hasPlanes, planed, spanText } from "../../sim/collisions";
import { camMotion, camSeries, isPositive } from "../../sim/cam";
import { describe, family, transmission } from "../../sim/analysis";
import { torsionOf } from "../../model/torsion";
import { motorOn } from "../../model/shafts";
import { motorGroups } from "../../model/motors";
import { NEW_FRICTION } from "../../model/friction";
import { camOf, cylinderOf, dist, driverIds, driverName, isCamBody, isDriving, linkOf, type MechDoc, motionDrivers, motionOf, motorMates, pointOf, springOf, targetId, targetName } from "../../model/doc";
import { shaftInfos } from "../../model/chain";
import type { Ctx } from "./ctx";

export function resultPanels(ctx: Ctx) {
  function docPanel(): Node[] {
    const out: Node[] = [ctx.h2("Meccanismo"), ctx.textField("Nome", ctx.doc.name, (s) => { ctx.doc.name = s; })];
    if (!ctx.doc.points.length) {
      out.push(ctx.note("Il foglio è vuoto. Scegli un meccanismo dalla sezione Pronti, oppure disegna le aste dalla sezione Disegna."));
      return out;
    }
    const fam = describe(ctx.doc);
    out.push(ctx.table([...(fam ? [["Tipo", fam] as [string, string]] : []), ["Gradi di libertà", String(ctx.info.dof)], ["Azionamenti", String(ctx.info.drivers)]]));
    const rods = ctx.shown(ctx.doc.links).filter((l) => !isCamBody(ctx.doc, l));
    if (rods.length) out.push(ctx.h3("Misure"), ...rods.flatMap((l) => ctx.measureFields(l, true)));
    const gr = ctx.shown(ctx.doc.points).filter((p) => p.kind === "ground");
    if (gr.length > 1) out.push(ctx.table(gr.slice(1).map((p) => [`Telaio ${gr[0]!.name}–${p.name}`, `${show(dist(gr[0]!, p))} mm`])));
    out.push(...ctx.commonMotor(ctx.shown(ctx.doc.motors), "Ogni motore ha il suo comando. Per dare a tutti lo stesso scegli quale seguire."));
    out.push(...ctx.motorSections(false));
    const axles = shaftInfos(ctx.doc).filter((s) => ctx.sees(s.id));
    if (axles.length) out.push(ctx.h3("Alberi"), el("ul", { className: "joints" }, ...axles.map((s) => {
      const b = ctx.button("Apri", () => ctx.openShaft(s.id));
      b.setAttribute("aria-label", `Apri: albero ${s.name}`);
      return el("li", {}, el("span", { textContent: `${s.name} in ${pointOf(ctx.doc, s.at)!.name}: ${s.links.length ? ctx.bodies(s.links) : "vuoto"}. ${ctx.motionText(s.id)}` }), b);
    })));
    for (const s of ctx.shown(ctx.doc.slides)) out.push(ctx.h3(`Attuatore ${s.name}`), ctx.button(`Movimento di ${pointOf(ctx.doc, s.point)!.name}…`, () => { ctx.sel = new Set([s.point]); ctx.refresh(); }, "link"));
    for (const m of ctx.shown(ctx.doc.motions)) out.push(ctx.h3(`Movimento voluto di ${targetName(ctx.doc, m.on)}`), ctx.table([["Ricava", isDriving(m) ? motionDrivers(m).map((x) => driverName(ctx.doc, x)).join(" e ") : "niente (sospeso)"]]), ctx.button("Posizioni e tempi…", () => { ctx.sel = new Set([targetId(m.on)]); ctx.refresh(); }, "link"));
    for (const c of ctx.shown(ctx.doc.cylinders)) if (c.axis || motionOf(ctx.doc, c.id)) out.push(ctx.h3(driverName(ctx.doc, c.id)), ctx.button("Movimento e misure…", () => { ctx.sel = new Set([c.id]); ctx.refresh(); }, "link")); else out.push(ctx.h3(`Cilindro ${c.name}`), c.hold ? ctx.fixedField("Corsa", c.stroke, "mm", "Bloccata: si sblocca dal pannello del cilindro") : ctx.field("Corsa", c.stroke, "mm", (n) => { cylinderOf(ctx.doc, c.id)!.stroke = n; }, (n) => n > 0, `Corsa ${c.name}`), ctx.button("Ciclo e misure…", () => { ctx.sel = new Set([c.id]); ctx.refresh(); }, "link"));
    for (const r of ctx.shown(ctx.doc.springs)) out.push(ctx.h3(ctx.springTitle(r)), ctx.button("Dati e forza…", () => { ctx.sel = new Set([r.id]); ctx.refresh(); }, "link"));
    for (const t of ctx.shown(ctx.doc.torsions)) out.push(ctx.h3(`Molla ${t.name}`), ctx.button("Dati e coppia…", () => { ctx.sel = new Set([t.id]); ctx.refresh(); }, "link"));
    for (const b of ctx.shown(ctx.doc.belts)) out.push(ctx.h3(`${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`), ctx.button(b.module ? "Denti e rapporti…" : "Diametri e rapporti…", () => { ctx.sel = new Set([b.id]); ctx.refresh(); }, "link"));
    for (const c of ctx.shown(ctx.doc.cams)) { const m = camMotion(ctx.doc, c); if (m) out.push(ctx.h3(`Camma ${c.name}`), ctx.baseField(c, m, `Raggio base ${c.name}`), ctx.button("Legge e misure…", () => { ctx.sel = new Set([c.id]); ctx.refresh(); }, "link")); }
    if (hasLoads(ctx.doc)) out.push(ctx.h3("Forze"), ctx.check("Il peso agisce verso il basso", ctx.doc.gravity, (v) => ctx.edit(() => { ctx.doc.gravity = v; })),
      ctx.check("Attrito nei perni e nelle guide", !!ctx.doc.friction, (v) => { if (!v && ctx.doc.friction!.own.length) ctx.toast(`Tolti anche i valori diversi in ${listing(ctx.doc.friction!.own.map((o) => pointOf(ctx.doc, o.point)!.name))}. Annulla li riporta`); ctx.edit(() => { if (v) ctx.doc.friction = { ...NEW_FRICTION, own: [] }; else delete ctx.doc.friction; }); }),
      ...(ctx.doc.friction ? [...ctx.rubFields(ctx.doc.friction, () => ctx.doc.friction!), ...(ctx.doc.friction.own.length ? [ctx.note(`Valori diversi in ${listing(ctx.doc.friction.own.map((o) => pointOf(ctx.doc, o.point)!.name))}.`)] : [])] : []));
    if (hasPlanes(ctx.doc)) {
      const by = new Map<number, string[]>();
      for (const l of planed(ctx.doc)) by.set(l.plane!, [...(by.get(l.plane!) ?? []), ctx.linkTitle(l)]);
      out.push(ctx.h3("Urti"), ctx.table([...by].sort((a, b) => a[0] - b[0]).map(([n, l]): [string, string] => [`Piano ${n}`, l.join(", ")])),
        ...(ctx.doc.skeleton ? [ctx.check("Lo scheletro è un ostacolo", !!ctx.doc.walls, (v) => ctx.edit(() => { if (v) ctx.doc.walls = true; else delete ctx.doc.walls; }))] : []));
    }
    return out;
  }
  /** urti e distanze minime tra gli elementi con un piano */
  function clashRows(c: Cycle): Node[] {
    const x = ctx.clashes();
    if (!x) return [];
    const seen = x.list.filter((k) => ctx.sees(k.a) && (!k.b || ctx.sees(k.b))), hits = seen.filter((k) => k.spans.length), joined = x.joined.filter(([a, b]) => ctx.sees(a) && ctx.sees(b));
    if (!seen.length && !joined.length) return [];
    const t = ctx.table(seen.map((k) => [clashName(ctx.doc, k.a, k.b), k.spans.length ? spanText(ctx.doc, c, k, x.stride) : k.gap && Number.isFinite(k.gap.d) ? `${fmt(k.gap.d, 1)} mm ${when(ctx.doc, c, k.gap.i)}` : "nessun urto"]));
    seen.forEach((k, i) => { if (k.spans.length) t.querySelectorAll("tr")[i]!.querySelector("td:last-child")!.classList.add("warn"); });
    return [ctx.h3("Urti"), ...(seen.length ? [t] : []), ...hits.map((k) => ctx.button(`Vai all'urto: ${clashName(ctx.doc, k.a, k.b)}`, () => ctx.goTo(k.spans[0]![0]), "link")),
      ...(joined.length ? [ctx.note(`Collegati tra loro, quindi non controllati: ${joined.map(([a, b]) => clashName(ctx.doc, a, b)).join("; ")}.`)] : [])];
  }
  /** posizione del ciclo in cui cade un valore: gradi di manovella, o secondi */
  const when = (d: MechDoc, c: Cycle, i: number) => { const s = c.samples[i]!; return c.byAngle ? `a ${fmt(crankAngle(d, s.angle), 1)}°` : `a ${fmt(s.t, 2)} s`; };
  const muOf = (d: MechDoc, c: Cycle): number[] | null => { const f = family(d); return f && c.samples.map((s) => transmission(d, c, s, f)); };
  function resultPanel(): Node[] {
    const c = ctx.cycle!, out: Node[] = [ctx.h2("Risultati")];
    const deg = (n: number) => `${fmt(n, 1)}°`, wild = !!c.limits || c.stop !== null, F = ctx.forces(), ref = ctx.reference();
    out.push(ctx.table([["Ciclo", `${fmt(c.period, 3)} s`], ...(c.limits ? [["Corsa del motore", deg(c.limits.max - c.limits.min)] as [string, string]] : [])]));
    if (wild) out.push(ctx.note("Vicino al blocco velocità e forze crescono senza limite: i massimi non sono significativi."));
    if (F && !wild && c.samples.some((s) => s.weak)) out.push(ctx.note("Il meccanismo passa da posizioni con le aste allineate. Lì, con aste perfettamente rigide, le reazioni crescerebbero senza limite: entro 3° da quelle posizioni le forze sono ricavate dai valori vicini e i massimi non le considerano."));
    out.push(...clashRows(c));
    if (ref) out.push(compareTable(ref));
    if (ctx.seen) out.push(ctx.note("Il calcolo comprende tutto il foglio. Qui e nel grafico ci sono solo gli elementi visibili: li scelgono i livelli e il filtro per tipo."));
    if (ctx.shown(ctx.doc.springs).length || ctx.shown(ctx.doc.torsions).length) {
      if (ctx.hasSprings()) out.push(...ctx.springGain());
      for (const r of ctx.shown(ctx.doc.springs)) out.push(ctx.h3(ctx.springTitle(r)), ...(r.type === "damp" ? ctx.damperRows(r) : ctx.springRows(r)), ctx.button(`Regola ${r.name} in Disegno…`, () => { ctx.setMode(false); ctx.sel = new Set([r.id]); ctx.refresh(); }, "link"));
      for (const t of ctx.shown(ctx.doc.torsions)) out.push(ctx.h3(`Molla ${t.name}`), ...ctx.torsionRows(t), ctx.button(`Regola ${t.name} in Disegno…`, () => { ctx.setMode(false); ctx.sel = new Set([t.id]); ctx.refresh(); }, "link"));
    }
    out.push(...ctx.lossCard());
    for (const y of ctx.shown(ctx.doc.cylinders)) {
      const L = c.samples.map((s) => cylinderLength(c, s, y)), e = extremes(L), f = F?.drivers.find((d) => d.id === y.id), x = f && !wild ? extremes(f.effort) : null;
      const full = y.axis || motionOf(ctx.doc, y.id) ? ctx.driveRows(driveSeries(ctx.doc, c, y.id)) : [["Corsa", `${fmt(e.max - e.min, 1)} mm`] as [string, string]];
      out.push(ctx.h3(driverName(ctx.doc, y.id)), ctx.table([...full, ["Lunghezza", `${fmt(e.min, 1)} … ${fmt(e.max, 1)} mm`],
        ...(x && x.max > 1e-6 ? [["Spinta massima", `${fmt(x.max, 1)} N ${when(ctx.doc, c, x.iMax)}`] as [string, string]] : []),
        ...(x && x.min < -1e-6 ? [["Tiro massimo", `${fmt(-x.min, 1)} N ${when(ctx.doc, c, x.iMin)}`] as [string, string]] : []), ...ctx.screwRows(y.id)]));
    }
    for (const s of ctx.shown(ctx.doc.slides)) {
      const f = F?.drivers.find((d) => d.id === s.id), x = f && !wild ? extremes(f.effort.map(Math.abs)) : null;
      out.push(ctx.h3(`Attuatore ${s.name}`), ctx.table([...ctx.driveRows(driveSeries(ctx.doc, c, s.id)), ...(x ? [["Spinta massima", `${fmt(x.max, 1)} N ${when(ctx.doc, c, x.iMax)}`] as [string, string]] : []), ...ctx.screwRows(s.id)]));
    }
    for (const g of motorGroups(ctx.doc)) { const m = g.find((x) => ctx.sees(x.id)); if (m && (!isSteady(ctx.doc, m) && !m.swing || motionOf(ctx.doc, m.id))) out.push(ctx.h3(`Movimento: ${driverName(ctx.doc, g[0]!.id).replace(/^M/, "m")}`), ctx.table(ctx.driveRows(driveSeries(ctx.doc, c, m.id)))); }
    // coppia che la trasmissione porta a ogni albero: serve per scegliere cinghia o ruote
    const torqueOn = (shaft: string): [string, string][] => { const t = F!.shafts.find((x) => x.id === shaft); return t ? [[`Coppia su ${ctx.onShaft(shaft)}`, `${fmt(Math.max(...t.torque.map(Math.abs)), 3)} N·m`]] : []; };
    if (F && !wild) for (const d of driverTotals(ctx.doc, F).filter((x) => x.type === "motor" && x.shafts.some(ctx.sees))) {
      const t = extremes(d.effort.map(Math.abs)), w = extremes(d.power);
      const parts = d.shafts.length > 1 ? d.shafts.filter(ctx.sees).flatMap((id) => torqueOn(ctx.doc.motors.find((m) => m.id === id)!.shaft!)) : [];
      out.push(ctx.h3(d.name), ctx.table([["Coppia massima", `${fmt(t.max, 3)} N·m ${when(ctx.doc, c, t.iMax)}`], ["Potenza massima", `${fmt(w.max, 2)} W ${when(ctx.doc, c, w.iMax)}`], ...parts]));
    }
    const fed = F && !wild ? F.shafts.filter((x) => ctx.sees(x.id) && !motorMates(ctx.doc, motorOn(ctx.doc, x.id)?.id ?? "").length) : [];
    if (fed.length) out.push(ctx.h3("Alberi in trasmissione"), ctx.table(fed.flatMap((x) => torqueOn(x.id))));
    if (F && !wild) out.push(ctx.h3("Reazioni massime"), ctx.table([...F.joints.filter((j) => ctx.sees(j.point)).map((j): [string, string] => [ctx.hingeName(j.point), `${fmt(Math.max(...j.force), 1)} N`]),
      ...F.guides.filter((j) => ctx.sees(j.point)).map((j): [string, string] => [`Guida di ${pointOf(ctx.doc, j.point)!.name}`, `${fmt(Math.max(...j.force), 1)} N`])]));
    ctx.doc.cams.forEach((k, j) => {
      const m = camMotion(ctx.doc, k);
      if (!m || !ctx.sees(k.id)) return;
      const s = camSeries(ctx.doc, c, k), l = extremes(s.lift), p = extremes(s.press), x = F && !wild ? extremes(F.cams[j]!.force) : null, both = isPositive(k), other = k.type === "groove" ? "sull'altro fianco" : "sull'altro rullo";
      out.push(ctx.h3(`Camma ${k.name}`), ctx.camTable(k, m, [["Corsa del cedente", `${fmt(l.max - l.min, 2)} mm`]], `${deg(p.max)} ${when(ctx.doc, c, p.iMax)}`,
        !x ? [] : both ? [["Spinta massima", `${fmt(Math.max(0, x.max), 1)} N`], [`Spinta ${other}`, `${fmt(Math.max(0, -x.min), 1)} N`]] : [["Spinta massima", `${fmt(x.max, 1)} N ${when(ctx.doc, c, x.iMax)}`], ["Spinta minima", `${fmt(x.min, 1)} N ${when(ctx.doc, c, x.iMin)}`, x.min < -1e-6]]));
      if (x && x.min < -1e-6 && !both) out.push(ctx.note(`Dove la spinta è negativa il rullo si stacca dalla camma: serve una molla, o una molla più forte, oppure una camma che guida nei due versi.`));
    });
    const mu = muOf(ctx.doc, c);
    if (mu) {
      const e = extremes(mu), t = ctx.table([["Minimo", `${deg(e.min)} ${when(ctx.doc, c, e.iMin)}`]]);
      if (e.min < 40) t.querySelector("td:last-child")!.classList.add("warn");
      out.push(ctx.h3("Angolo di trasmissione"), t);
      if (e.min < 40) out.push(ctx.note("Sotto 40° il meccanismo trasmette male la spinta e può incepparsi."));
    }
    for (const g of ctx.shown(ctx.doc.guides)) {
      const t = travelOf(ctx.doc, c, g.point);
      if (!t || ctx.doc.cams.some((k) => k.point === g.point)) continue;
      out.push(ctx.h3(`Corsoio ${pointOf(ctx.doc, g.point)!.name}`), ctx.table([["Corsa", `${fmt(t.max - t.min, 2)} mm`], ...t.dead.slice(0, 6).map((d, i): [string, string] => [`Punto morto ${i + 1}`, `manovella a ${deg(d.angle)}`])]));
    }
    for (const g of ctx.shown(ctx.doc.guides)) {
      const u = slotUse(ctx.doc, c, g.point);
      if (u) out.push(ctx.h3(`Perno ${pointOf(ctx.doc, g.point)!.name} nell'asola ${u.name}`), ctx.table([["Corsa del perno", `${fmt(u.max - u.min, 2)} mm`], ["Margine all'inizio", `${fmt(Math.max(0, u.min), 2)} mm`], ["Margine alla fine", `${fmt(Math.max(0, u.length - u.max), 2)} mm`]]));
    }
    for (const p of ctx.shown(movingPoints(ctx.doc)).filter((q) => q.trace)) {
      const i = c.index.get(p.id)! * 2, xs = c.samples.map((s) => s.q[i]!), ys = c.samples.map((s) => s.q[i + 1]!), v = extremes(valuesOf(ctx.doc, c, "v", p.id)), a = extremes(valuesOf(ctx.doc, c, "a", p.id));
      const head = ctx.h3(`Punto ${p.name}`);
      const sw = el("span", { className: "swatch" });
      sw.style.background = ctx.colorOf(p.id);
      head.prepend(sw);
      out.push(head, ctx.table([["Ingombro X × Y", `${fmt(Math.max(...xs) - Math.min(...xs), 1)} × ${fmt(Math.max(...ys) - Math.min(...ys), 1)} mm`],
        ...(wild ? [] : [["Velocità massima", `${fmt(v.max, 3)} m/s ${when(ctx.doc, c, v.iMax)}`], ["Accelerazione massima", `${fmt(a.max, 2)} m/s² ${when(ctx.doc, c, a.iMax)}`]] as [string, string][])]));
    }
    const sw = ctx.shown(movingLinks(ctx.doc)).filter((l) => !isCamBody(ctx.doc, l)).flatMap((l): [string, string][] => { const w = swingOf(ctx.doc, c, l.id); return w === null ? [] : [[ctx.linkTitle(l), deg(w)]]; });
    if (sw.length) out.push(ctx.h3("Oscillazione delle aste"), ctx.table(sw));
    out.push(...ctx.motorSections(true));
    if (!hasLoads(ctx.doc)) out.push(ctx.note("Per coppie e forze aggiungi in Disegno un carico a un punto o una massa a un'asta."));
    out.push(ctx.note("Trascina un punto del disegno, il cursore in basso o il grafico per portare il meccanismo in una posizione precisa."));
    return out;
  }
  /** stesse grandezze per il meccanismo aperto e per la variante */
  function compareTable(ref: { doc: MechDoc; c: Cycle; name: string }): Node {
    const rows: [string, string, string][] = [];
    const both = (name: string, f: (d: MechDoc, c: Cycle) => number | null | undefined, dec: number, unit: string) => {
      const a = f(ctx.doc, ctx.cycle!), b = f(ref.doc, ref.c);
      if (a != null || b != null) rows.push([`${name} [${unit}]`, a == null ? "–" : fmt(a, dec), b == null ? "–" : fmt(b, dec)]);
    };
    both("Ciclo", (_, c) => c.period, 2, "s");
    for (const g of ctx.shown(ctx.doc.guides)) both(`Corsa ${pointOf(ctx.doc, g.point)!.name}`, (d, c) => { const t = c.index.has(g.point) ? travelOf(d, c, g.point) : null; return t && t.max - t.min; }, 2, "mm");
    for (const p of ctx.shown(movingPoints(ctx.doc)).filter((q) => q.trace)) {
      both(`Velocità max ${p.name}`, (_, c) => (c.index.has(p.id) ? peak(c, p.id, "v").value : null), 3, "m/s");
      both(`Acceler. max ${p.name}`, (_, c) => (c.index.has(p.id) ? peak(c, p.id, "a").value : null), 2, "m/s²");
    }
    both("Trasmissione min", (d, c) => { const m = muOf(d, c); return m && Math.min(...m); }, 1, "°");
    const most = (motor: boolean) => (d: MechDoc, c: Cycle) => { const f = d === ctx.doc ? ctx.forces() : computeForces(d, c), l = (f ? driverTotals(d, f) : []).filter((x) => (x.type === "motor") === motor); return l.length ? Math.max(...l.flatMap((x) => x.effort.map(Math.abs))) : null; };
    both("Coppia max", most(true), 3, "N·m");
    both("Spinta cilindri e attuatori max", most(false), 1, "N");
    const t = el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Aperto" }), el("th", { textContent: ref.name })), ...rows.map((r) => el("tr", {}, ...r.map((x) => el("td", { textContent: x })))));
    return el("div", {}, ctx.h3("Confronto"), t);
  }
  /** valori della variante agli stessi angoli di manovella (o alla stessa frazione del ciclo) */
  function aligned(ref: { doc: MechDoc; c: Cycle }, v: number[]): number[] {
    const c = ctx.cycle!, r = ref.c, n = r.samples.length - 1, total = r.samples[n]!.angle, m = mainMotor(ref.doc), here = mainMotor(ctx.doc);
    const byAngle = c.byAngle && r.byAngle && !!m && !!here;
    return c.samples.map((s, i) => {
      let f = i / (c.samples.length - 1);
      if (byAngle) f = (((crankAngle(ctx.doc, s.angle) - crankAngle(ref.doc, 0)) * Math.sign(m.rpm) + 7200 + (total > 361 ? s.angle - (s.angle % 360) : 0)) % total) / total;
      const x = Math.min(n, f * n), j = Math.min(n - 1, Math.floor(x));
      return v[j]! + (x - j) * (v[j + 1]! - v[j]!);
    });
  }
  function seriesFor(q: Quantity): Series[] {
    const c = ctx.cycle!, of = QUANTITIES.find((x) => x.id === q)!.of, F = ctx.forces(), ref = ctx.reference();
    if (of !== "other") {
      const items = of === "point" ? ctx.shown(movingPoints(ctx.doc)).filter((p) => p.trace).map((p) => ({ id: p.id, name: `Punto ${p.name}` })) : ctx.shown(movingLinks(ctx.doc)).map((l) => ({ id: l.id, name: ctx.linkTitle(l) }));
      return items.slice(0, 8).map((it) => {
        const same = ref && (of === "point" ? ref.c.index.has(it.id) : linkOf(ref.doc, it.id));
        return { ...it, color: ctx.colorOf(it.id), values: valuesOf(ctx.doc, c, q, it.id), ...(same ? { ref: aligned(ref, valuesOf(ref.doc, ref.c, q, it.id)) } : {}) };
      });
    }
    if (q === "mu") {
      const v = muOf(ctx.doc, c), r = ref && muOf(ref.doc, ref.c);
      return v ? [{ id: "mu", name: "Trasmissione", color: "var(--s1)", values: v, ...(ref && r ? { ref: aligned(ref, r) } : {}) }] : [];
    }
    if (q === "lift" || q === "press") return ctx.shown(ctx.doc.cams).slice(0, 8).map((k) => {
      const o = ref && camOf(ref.doc, k.id), v = o && camSeries(ref.doc, ref.c, o)[q];
      return { id: k.id, name: `Camma ${k.name}`, color: ctx.colorOf(k.id), values: camSeries(ctx.doc, c, k)[q], ...(ref && v?.length ? { ref: aligned(ref, v) } : {}) };
    });
    if (q === "stroke") return driverIds(ctx.doc).filter((id) => ctx.sees(id) && !ctx.doc.motors.some((m) => m.id === id)).slice(0, 8).map((id) => { const L = driveSeries(ctx.doc, c, id).pos, lo = Math.min(...L); return { id, name: driverName(ctx.doc, id), color: ctx.colorOf(id), values: L.map((x) => x - lo) }; });
    if (q === "rate") return driverIds(ctx.doc).filter((id) => ctx.sees(id) && !ctx.doc.motors.some((m) => m.id === id)).slice(0, 8).map((id) => ({ id, name: driverName(ctx.doc, id), color: ctx.colorOf(id), values: driveSeries(ctx.doc, c, id).vel }));
    if (!F) return [];
    if (q === "spring") return F.springs.filter((r) => ctx.sees(r.id)).slice(0, 8).map((r, i) => ({ id: r.id, name: ctx.springTitle(springOf(ctx.doc, r.id)!), color: `var(--s${i + 1})`, values: r.force }));
    if (q === "twist") return F.torsions.filter((t) => ctx.sees(t.id)).slice(0, 8).map((t, i) => ({ id: t.id, name: `Molla ${torsionOf(ctx.doc, t.id)!.name}`, color: `var(--s${i + 1})`, values: t.torque }));
    if (q === "contact") return ctx.shown(ctx.doc.cams).slice(0, 8).map((k) => ({ id: k.id, name: `Camma ${k.name}`, color: ctx.colorOf(k.id), values: F.cams[ctx.doc.cams.indexOf(k)]!.force }));
    if (q === "reaction") return F.joints.filter((j) => ctx.sees(j.point)).slice(0, 8).map((j, i) => ({ id: j.point, name: ctx.hingeName(j.point), color: `var(--s${i + 1})`, values: j.force }));
    const R = ref && computeForces(ref.doc, ref.c);
    // senza una variante di confronto, tratteggiato c'è lo stesso meccanismo senza molle
    const bare = !ref && ctx.hasSprings() ? computeForces(ctx.springless(), c) : null, plain = bare ? driverTotals(ctx.doc, bare) : [];
    const totals = R ? driverTotals(ref!.doc, R) : [];
    return driverTotals(ctx.doc, F).filter((d) => d.shafts.some(ctx.sees)).filter((d) => q === "power" || (d.type === "motor") === (q === "torque")).slice(0, 8).map((d) => {
      const k = q === "power" ? "power" as const : "effort" as const, r = totals.find((x) => x.id === d.id);
      const p = plain.find((x) => x.id === d.id);
      return { id: d.id, name: p ? `${d.name} (tratteggiato: senza molle)` : d.name, color: ctx.colorOf(d.id), values: d[k], ...(ref && r ? { ref: aligned(ref, r[k]) } : p ? { ref: p[k] } : {}) };
    }).concat(q === "torque" ? [...ctx.doc.slides, ...ctx.doc.cylinders].filter((x) => ctx.sees(x.id)).flatMap((x) => { const values = ctx.screwTorque(x.id); return values ? [{ id: x.id, name: `Motore di ${x.name}`, color: ctx.colorOf(x.id), values }] : []; }) : []).slice(0, 8);
  }
  const EMPTY: Partial<Record<Quantity, string>> = {
    spring: "Il meccanismo non ha molle: aggiungine una in Disegno.", twist: "Il meccanismo non ha molle di torsione: aggiungine una in Disegno.", stroke: "Il meccanismo non ha cilindri né attuatori.", rate: "Il meccanismo non ha cilindri né attuatori.", lift: "Il meccanismo non ha camme.", press: "Il meccanismo non ha camme.", mu: "L'angolo di trasmissione si calcola per quadrilateri e biella-manovella con un solo motore.",
  };

  return { when, resultPanel, docPanel, EMPTY, seriesFor };
}
