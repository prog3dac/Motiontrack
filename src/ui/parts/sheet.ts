/** Disegno del foglio: meccanismo, traiettorie, vettori, griglia e sfondo. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { $ } from "./shared";
import { drawMechanism, drawRefs, drawSkeleton, fmt } from "../render";
import { imageData } from "../images";
import { crankAngle } from "../../sim/results";
import { rails, ranges } from "../../sim/rails";
import { mainMotor } from "../../sim/drive";
import { clashAt } from "../../sim/collisions";
import type { Cycle, Sample } from "../../sim/cycle";
import { deflection } from "../../model/torsion";
import { linksOn } from "../../model/shafts";
import { type MechDoc, type MTorsion, pointOf } from "../../model/doc";
import type { Ctx } from "./ctx";

export function sheetDrawing(ctx: Ctx) {
  // --- disegno ----------------------------------------------------------------------------
  function tracesOf(d: MechDoc, c: Cycle, dashed: boolean) {
    const n = Math.max(1, Math.floor(c.samples.length / 1500));
    return d.points.filter((p) => p.trace && p.kind !== "ground" && (ctx.sees(p.id) || !pointOf(ctx.doc, p.id))).map((p) => {
      const i = c.index.get(p.id)! * 2;
      return { dashed, color: dashed && !ctx.doc.points.some((q) => q.id === p.id && q.trace) ? "var(--muted)" : ctx.colorOf(p.id), closed: c.closed && !c.limits && c.stop === null,
        points: c.samples.filter((_, j) => j % n === 0).map((s) => ({ x: s.q[i]!, y: s.q[i + 1]! })) };
    });
  }
  function traces() {
    if (!ctx.opts.traces) return [];
    const r = ctx.reference();
    return [...(r ? tracesOf(r.doc, r.c, true) : []), ...(ctx.cycle ? tracesOf(ctx.doc, ctx.cycle, false) : [])];
  }
  /** tratti di guida da disegnare: senza un ciclo valido restano quelli dell'ultimo riuscito */
  function travels() {
    if (!ctx.cycle) return ranges(rails(ctx.doc, null, ctx.railCache.r));
    if (ctx.railCache.c !== ctx.cycle) ctx.railCache = { c: ctx.cycle, r: rails(ctx.doc, ctx.cycle, ctx.railCache.r) };
    return ranges(ctx.railCache.r);
  }
  function vectors(s: Sample | null) {
    if (!s || !ctx.opts.vectors || !ctx.cycle) return [];
    const pts = ctx.shown(ctx.doc.points).filter((p) => p.trace && p.kind !== "ground");
    // la velocità massima del ciclo è lunga 70 pixel, uguale per tutti i punti
    let vm = 0;
    const speeds = ctx.cycle.samples.map((q) => Math.max(0, ...pts.map((p) => { const i = ctx.cycle!.index.get(p.id)! * 2; return Math.hypot(q.v[i]!, q.v[i + 1]!); })));
    if (speeds.length) { const o = [...speeds].sort((a, b) => a - b); vm = ctx.cycle.limits || ctx.cycle.stop !== null ? o[Math.floor(o.length * 0.9)]! * 1.3 : o[o.length - 1]!; }
    if (vm < 1e-6) return [];
    return pts.map((p) => {
      const i = ctx.cycle!.index.get(p.id)! * 2, v = Math.hypot(s.v[i]!, s.v[i + 1]!), f = (70 / ctx.view.k / vm) * Math.min(1, vm / (v || 1));
      return { at: { x: s.q[i]!, y: s.q[i + 1]! }, v: { x: s.v[i]! * f, y: s.v[i + 1]! * f }, color: ctx.colorOf(p.id) };
    });
  }
  /** freccia di una molla di torsione in un istante del ciclo */
  function bendAt(t: MTorsion, s: Sample): number {
    const d = deflection(ctx.doc, t, ctx.posAt(s)), all = ctx.forces()?.torsions.find((x) => x.id === t.id)?.bend;
    if (!all?.length || !ctx.cycle) return d;
    const i = ctx.cycle.samples.reduce((b, x, j) => (Math.abs(x.t - s.t) < Math.abs(ctx.cycle!.samples[b]!.t - s.t) ? j : b), 0);
    return d + 360 * Math.round((all[i]! - d) / 360);
  }
  function mechanism(s: Sample | null, forFile = false) {
    const bad = new Set(ctx.info.issues.filter((i) => i.level === "error").flatMap((i) => i.ids));
    const hits = s && !forFile ? ctx.clashes() : null;
    if (hits) for (const id of clashAt(hits, Math.round((s!.t / ctx.cycle!.period) * (ctx.cycle!.samples.length - 1)))) bad.add(id);
    const turn = (id: string) => { const t = s && ctx.cycle!.turns.get(id); return t ? s.q[t.i]! / t.r : undefined; };
    const faint = ctx.seen && (ctx.opts.ghost || ctx.iso) && !forFile ? `<g class="m-unseen">${drawMechanism(ctx.doc, ctx.posAt(s), { k: 1 / ctx.view.k, turn, names: false, tags: false, travel: travels(), tints: ctx.opts.tints ? ctx.tints : undefined,
      show: new Set([...ctx.doc.points, ...ctx.doc.links, ...ctx.doc.cylinders, ...ctx.doc.springs, ...ctx.doc.torsions, ...ctx.doc.cams, ...ctx.doc.belts, ...ctx.doc.guides, ...ctx.doc.motors, ...ctx.doc.slides, ...ctx.doc.motions, ...ctx.doc.shafts].map((e) => e.id).filter((id) => !ctx.sees(id))) })}</g>` : "";
    // in Simula la freccia viene dal ciclo, che conta anche i giri interi
    const bends = s && ctx.doc.torsions.length ? new Map(ctx.doc.torsions.map((t) => [t.id, bendAt(t, s)])) : null;
    return faint + drawMechanism(ctx.doc, ctx.posAt(s), {
      turn, bend: (id) => bends?.get(id),
      k: 1 / ctx.view.k, show: ctx.seen, frames: !ctx.offKinds.has("support"), sel: forFile ? undefined : ctx.lit ? new Set([ctx.lit, ...linksOn(ctx.doc, ctx.lit).map((l) => l.id)]) : ctx.spot ? new Set([...ctx.sel, ...(ctx.spot.type === "hinge" ? [ctx.spot.element, ...ctx.spot.others] : ctx.spot.type === "motor" ? [ctx.spot.link] : [])]) : ctx.sel, bad: forFile ? undefined : bad, names: ctx.opts.names, tags: ctx.opts.tags, lengths: ctx.opts.lengths && !s,
      traces: traces(), vectors: vectors(s), travel: travels(), loads: ctx.opts.loads, pitch: ctx.opts.pitch, outlines: ctx.opts.outlines, locks: !s && !forFile, motions: !forFile, over: ctx.doc.skeletonFront ? `<g class="m-skel-front">${importedTag(forFile ? 1 / ctx.view.k : undefined)}${skeletonTag()}</g>` : "", tints: ctx.opts.tints ? ctx.tints : undefined,
      colors: new Map(ctx.doc.points.filter((p) => p.trace).map((p) => [p.id, ctx.colorOf(p.id)])),
    });
  }
  function render() {
    const s = ctx.sample();
    let extra = "";
    if (ctx.pending) extra += `<path class="m-ghost" stroke-width="2" d="M${ctx.pending.from.x} ${-ctx.pending.from.y}L${ctx.pending.to.x} ${-ctx.pending.to.y}"/>`;
    if (ctx.rail === "synth" && !ctx.sim && ctx.goal.pts.length) {
      const g = ctx.goalCurve();
      extra += `<path class="m-target" d="M${g.map((p) => `${p.x} ${-p.y}`).join("L")}${ctx.goal.closed ? "Z" : ""}"/>`;
      if (!ctx.goal.free) for (const p of ctx.goal.pts) extra += `<circle class="m-vertex" cx="${p.x}" cy="${-p.y}" r="${3.5 / ctx.view.k}"/>`;
    }
    // anche in Simula: si vede se il pezzo ci passa
    if (ctx.rail === "synth") extra += ctx.poseTag();
    for (const p of ctx.calib) extra += `<circle class="m-vertex" cx="${p.x}" cy="${-p.y}" r="${4.5 / ctx.view.k}"/>`;
    if (ctx.marquee) {
      const { a, b } = ctx.marquee;
      extra += `<rect class="marquee" style="vector-effect:non-scaling-stroke" x="${Math.min(a.x, b.x)}" y="${Math.min(-a.y, -b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}"/>`;
    }
    if (ctx.caught && !ctx.sim && (ctx.pending || ctx.hoverSnap || (ctx.drag?.kind === "move" && ctx.drag.moved))) extra += `<circle class="m-snap" stroke-width="${1.8 / ctx.view.k}" cx="${ctx.caught.p.x}" cy="${-ctx.caught.p.y}" r="${(ctx.caught.kind === "point" ? 10 : 6) / ctx.view.k}"/>`;
    if (ctx.spot) { const p = ctx.posAt(s)(ctx.spot.at); extra += `<circle class="m-spot" stroke-width="${3 / ctx.view.k}" cx="${p.x}" cy="${-p.y}" r="${12 / ctx.view.k}"/>`; }
    drawBackdrop(); drawImported();
    ctx.viewport.setAttribute("transform", `translate(${ctx.view.x} ${ctx.view.y}) scale(${ctx.view.k})`);
    ctx.viewport.innerHTML = (ctx.doc.skeletonFront ? "" : skeletonTag()) + mechanism(s) + extra;
    drawGrid();
    ctx.placeOffer();
    $("#zoom-level").textContent = `${Math.round(ctx.view.k * 50)}%`;
    if (s && ctx.sim) {
      const frac = s.t / ctx.cycle!.period;
      $("#sim-time").textContent = `${fmt(s.t, 2)} s${mainMotor(ctx.doc) ? ` · ${fmt(crankAngle(ctx.doc, s.angle), 0)}°` : ""}`;
      const scrub = $<HTMLInputElement>("#scrub");
      if (document.activeElement !== scrub || ctx.playing) scrub.value = String(Math.round(frac * 1000));
      ctx.graph.cursor(frac);
    }
  }
  const imageTag = () => {
    const g = ctx.doc.background, data = g && imageData(g.image);
    return g && data && ctx.opts.image ? `<image href="${data}" x="${g.x}" y="${-g.y}" width="${g.width}" height="${g.width * g.ratio}" opacity="${g.opacity}" preserveAspectRatio="none"/>` : "";
  };
  const skeletonTag = () => (ctx.doc.skeleton && !ctx.doc.skeletonOff ? drawSkeleton(ctx.doc.skeleton, 1 / ctx.view.k) : "");
  /** in SVG e in primo piano le geometrie importate stanno con il resto; altrimenti hanno un gruppo loro, che non si riscrive a ogni fotogramma */
  const importedTag = (k?: number) => (ctx.doc.skeleton && !ctx.doc.skeletonOff ? drawRefs(ctx.doc.skeleton, k) : "");
  let importedKey: unknown = null;
  function drawImported() {
    const key = ctx.doc.skeletonOff || ctx.doc.skeletonFront ? null : ctx.doc.skeleton?.refs ?? null;
    if (key !== importedKey) { importedKey = key; ctx.imported.innerHTML = key ? importedTag() : ""; }
    if (key) ctx.imported.setAttribute("transform", `translate(${ctx.view.x} ${ctx.view.y}) scale(${ctx.view.k})`);
  }
  let backdropKey = "";
  /** l'immagine può essere grande: si riscrive solo quando cambia, non a ogni fotogramma */
  function drawBackdrop() {
    const key = JSON.stringify([ctx.doc.background, ctx.opts.image]);
    if (key !== backdropKey) { backdropKey = key; ctx.backdrop.innerHTML = imageTag(); }
    ctx.backdrop.setAttribute("transform", `translate(${ctx.view.x} ${ctx.view.y}) scale(${ctx.view.k})`);
  }
  let gridKey = "";
  /** una riga per ogni passo dell'aggancio, più marcata ogni 10, 50, 100… mm. Sta sui pixel interi, così resta nitida a ogni zoom */
  function drawGrid() {
    const W = ctx.canvas.clientWidth, H = ctx.canvas.clientHeight, key = [ctx.view.x, ctx.view.y, ctx.view.k, W, H].join(" ");
    if (key === gridKey) return;
    gridKey = key;
    const s = ctx.gridStep(), px = s * ctx.view.k, every = String(s)[0] === "2" ? 5 : 10, d = ["", ""];
    const rows = (from: number, size: number, line: (at: number) => string) => {
      for (let i = Math.ceil(-from / px); from + i * px <= size; i++) d[i % every ? 0 : 1] += line(Math.round(from + i * px) + 0.5);
    };
    rows(ctx.view.x, W, (x) => `M${x} 0V${H}`);
    rows(ctx.view.y, H, (y) => `M0 ${y}H${W}`);
    document.querySelectorAll("#grid path").forEach((p, i) => p.setAttribute("d", d[i]!));
  }

  return { render, imageTag, bendAt, traces, importedTag, skeletonTag, mechanism, tracesOf, travels };
}
