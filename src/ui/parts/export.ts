/** Esportazioni: SVG, DXF, CSV, relazione e video. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { passSpeed } from "../../sim/law";
import { $, el, PROFILES, show } from "./shared";
import { record, videoExt, videoKind } from "../video";
import { download } from "../storage";
import { buildReport, flatten, printReport } from "../report";
import { beltExtent, bounds, camExtent, fmt, followerShape, partExtent, type Pt, wheelAngles } from "../render";
import { QUANTITIES, type Quantity, type Series } from "../graph";
import { type Sample, sampleAt } from "../../sim/cycle";
import { camMotion, camPitch, camPlace, camShape } from "../../sim/cam";
import { TORSION_KEYS } from "../../model/torsion";
import { gearOutline } from "../../model/teeth";
import { skeletonExtent } from "../../model/skeleton";
import { bodyMass } from "../../model/outline";
import { driverName, loadOf, motionOf, type MotionStep, pointOf, type Profile, SPRING_KEYS } from "../../model/doc";
import { beltRun } from "../../model/belts";
import type { Ctx } from "./ctx";

export function exportTools(ctx: Ctx) {
  /** colori del tema chiaro: file, relazione e video non dipendono da quello dello schermo */
  const LIGHT: Record<string, string> = { "--ink": "#1d2430", "--text": "#1d2430", "--muted": "#5a6577", "--sheet": "#ffffff", "--accent": "#2563eb", "--accent-soft": "#dbe6fd", "--body": "#e8edf6", "--spring": "#0f766e",
    "--sel": "#ea580c", "--given": "#b0179a", "--twin": "#96591a", "--error": "#d92d20", "--s1": "#257de0", "--s2": "#f47230", "--s3": "#00b894", "--s4": "#f2a600", "--s5": "#ee7fac", "--s6": "#008a17", "--s7": "#6a4ce2", "--s8": "#ec4647" };
  const lightOnly = (t: string) => t.replace(/var\((--[\w-]+)\)/g, (_, v: string) => LIGHT[v] ?? "#000000");
  /** il file non ha il foglio di stile: si scrivono le regole del disegno con i colori effettivi */
  const sheetCss = () => lightOnly([...document.styleSheets].flatMap((x) => { try { return [...x.cssRules]; } catch { return []; } }).map((r) => r.cssText).filter((t) => /^\.m-/.test(t)).join("\n"));
  const extent = (s: Sample | null): Pt[] => { const pos = ctx.posAt(s); return [...ctx.shown(ctx.doc.points), ...ctx.traces().flatMap((t) => t.points), ...beltExtent({ ...ctx.doc, belts: ctx.shown(ctx.doc.belts) }), ...camExtent({ ...ctx.doc, cams: ctx.shown(ctx.doc.cams) }), ...ctx.shown(ctx.doc.points).map((p) => pos(p.id)), ...(ctx.opts.outlines ? partExtent(ctx.doc, ctx.shown(ctx.doc.links), pos) : []), ...(ctx.doc.skeleton && !ctx.doc.skeletonOff ? skeletonExtent(ctx.doc.skeleton) : [])]; };
  const inkOf = (s: Sample | null) => ctx.imageTag() + lightOnly((ctx.doc.skeletonFront ? "" : ctx.importedTag(1 / ctx.view.k) + ctx.skeletonTag()) + ctx.mechanism(s, true));
  /** esegue `fn` con segni e scritte grandi come se il disegno fosse a `k` pixel per mm */
  function atScale<T>(k: number, fn: () => T): T { const was = ctx.view.k; ctx.view.k = k; try { return fn(); } finally { ctx.view.k = was; } }
  function drawingSvg(size: (w: number, h: number) => string): string | null {
    const b = bounds(extent(ctx.sample()));
    if (!b) return null;
    const m = 50 / ctx.view.k, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m;
    return `<svg xmlns="http://www.w3.org/2000/svg" ${size(w, h)} viewBox="${b.x0 - m} ${-b.y1 - m} ${w} ${h}"><style>${sheetCss()}</style>${inkOf(ctx.sample())}</svg>\n`;
  }
  function exportSvg() {
    const svg = drawingSvg((w, h) => `width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm"`);
    if (svg) ctx.send("svg", svg, "image/svg+xml");
  }
  // --- relazione
  const wants = { drawing: true, data: true, results: true };
  /** grandezze che in questo meccanismo hanno qualcosa da mostrare */
  const plotted = () => (ctx.cycle ? QUANTITIES.map((q) => ({ q, series: ctx.seriesFor(q.id) })).filter((x) => x.series.length) : []);
  function showReport() {
    if (!ctx.doc.points.length) { ctx.toast("Il foglio è vuoto: disegna prima un meccanismo"); return; }
    const all = plotted(), first = new Set<string>(["torque", "thrust", "lift", "v"]), picked = new Set(all.filter((x) => first.has(x.q.id)).map((x) => x.q.id));
    const text = el("textarea", { rows: 3, maxLength: 2000, placeholder: "Facoltative: cliente, macchina, condizioni di lavoro…" }), tick = (label: string, on: boolean, set: (v: boolean) => void) => ctx.check(label, on, set);
    text.setAttribute("aria-label", "Note");
    $("#report-body").replaceChildren(
      tick("Disegno, come si vede ora", wants.drawing, (v) => { wants.drawing = v; }), tick("Dati: misure, motori, molle e carichi", wants.data, (v) => { wants.data = v; }),
      ...(ctx.cycle ? [tick("Risultati della simulazione", wants.results, (v) => { wants.results = v; })] : [ctx.note("Il meccanismo non si muove ancora: la relazione avrà solo disegno e dati.")]),
      ...(all.length ? [ctx.h3("Grafici"), ...all.map((x) => tick(`${x.q.name} [${x.q.unit}]`, picked.has(x.q.id), (v) => { if (v) picked.add(x.q.id); else picked.delete(x.q.id); }))] : []),
      ctx.h3("Note"), text,
      el("div", { className: "actions" }, ctx.button("Stampa o salva in PDF…", () => {
        ctx.closeDialogs();
        printReport(makeReport(text.value, all.filter((x) => picked.has(x.q.id))));
      }, "primary")));
    $("#report-dialog").hidden = false;
  }
  function makeReport(text: string, graphs: { q: { id: Quantity }; series: Series[] }[]): HTMLElement {
    const b = bounds(extent(ctx.sample())), k = b ? Math.min(560 / Math.max(b.x1 - b.x0, 1), 300 / Math.max(b.y1 - b.y0, 1)) : 1;
    const loads = ctx.shown(ctx.doc.points).flatMap((p): [string, string][] => { const l = loadOf(ctx.doc, p.id); return l ? [[`Punto ${p.name}`, [(l.fx || l.fy) && `X ${show(l.fx)}, Y ${show(l.fy)} N`, l.resist && `resistenza ${show(l.resist)} N`, l.mass && `${show(l.mass)} kg`].filter(Boolean).join("; ")]] : []; });
    const mass = ctx.shown(ctx.doc.links).flatMap((l): [string, string][] => { const m = bodyMass(ctx.doc, l); return m ? [[ctx.linkTitle(l), `${show(m)} kg`]] : []; });
    // le leggi si scrivono qui: nel pannello del meccanismo ci sono solo i pulsanti per aprirle
    const law = (steps: { to: number; y?: number; profile: Profile; run?: MotionStep["run"] }[], size: (i: number) => string, unit: string, speeds: (i: number) => number, per: string): [string, string][] => steps.map((s, i) => {
      const was = i ? steps[i - 1]! : { to: 0, y: 0 }, still = s.to === was.to && (s.y ?? 0) === (was.y ?? 0);
      const r = s.run, name = PROFILES.find(([v]) => v === s.profile)![1].toLowerCase();
      if (r) return [`${i + 1}. ${size(i)}`, r.some((v) => v) ? `${s.profile !== "const" ? `raccordo, ${name}` : r[0] === r[1] ? "velocità costante" : "rampa"}, da ${show(r[0], 2)} a ${show(r[1], 2)} ${unit}/s, fino a ${show(s.to)} ${unit}` : "Sosta"];
      return [`${i + 1}. ${size(i)}`, still ? "Sosta" : `a ${s.y === undefined ? show(s.to) : `X ${show(s.to)}, Y ${show(s.y)}`} ${unit}, ${PROFILES.find(([v]) => v === s.profile)![1].toLowerCase()}${speeds(i) ? `, senza fermarsi: ${show(speeds(i), 2)} ${per}` : ""}`];
    });
    const timed = (title: string, steps: MotionStep[], unit: string): Node[] => (steps.length ? [ctx.h3(`Legge di ${title}`), ctx.table(law(steps, (i) => `${show(steps[i]!.time)} s`, unit, (i) => passSpeed(steps, i, "time"), `${unit}/s`))] : []);
    const extra: Node[] = [
      ...ctx.shown(ctx.doc.motors).flatMap((m) => (m.law && !m.follow && !m.belt && !motionOf(ctx.doc, m.id) ? timed(driverName(ctx.doc, m.id), m.law, "°") : [])),
      ...ctx.shown(ctx.doc.cylinders).flatMap((c) => { if (motionOf(ctx.doc, c.id)) return []; if (c.axis) return timed(driverName(ctx.doc, c.id), c.axis.law, "mm"); const p = c.program;
        return [ctx.h3(`Legge di ${driverName(ctx.doc, c.id)}`), ctx.table([["Attesa", p.delay], ["Andata", p.out], ["Sosta", p.hold], ["Ritorno", p.back], ["Sosta finale", p.rest]].map(([a, v]): [string, string] => [String(a), `${show(Number(v))} s`])), ctx.table([["Legge di moto", PROFILES.find(([v]) => v === p.profile)![1]]])]; }),
      ...ctx.shown(ctx.doc.cams).flatMap((c) => (c.curve || motionOf(ctx.doc, c.id) ? [] : [ctx.h3(`Legge della camma ${c.name}`), ctx.table(law(c.law, (i) => `${show(c.law[i]!.deg)}${c.linear ? " mm" : "°"}`, camMotion(ctx.doc, c)?.type !== "slide" && !c.mm ? "°" : "mm", (i) => passSpeed(c.law, i, c.linear ? "line" : "loop"), `${camMotion(ctx.doc, c)?.type !== "slide" && !c.mm ? "°" : "mm"}/${c.linear ? "mm" : "°"}`))])),
      ...ctx.shown(ctx.doc.belts).flatMap((b) => [ctx.h3(b.module ? `Ruote di ${b.name}, modulo ${show(b.module)} mm` : `Pulegge di ${b.name}`), ctx.table(b.wheels.map((w): [string, string] => [`In ${pointOf(ctx.doc, w.point)!.name}`, w.z ? `${w.z} denti${w.ring ? ", corona interna" : ""}` : `Ø ${show(w.d)} mm${w.idle ? ", folle" : ""}`]))]),
      ...ctx.shown(ctx.doc.springs).flatMap((r) => [ctx.h3(ctx.springTitle(r)), ctx.table([["Tipo", { push: "Compressione", pull: "Trazione", gas: "A gas", damp: "Smorzatore" }[r.type]], ...SPRING_KEYS[r.type].map((x): [string, string] => { const [sign, name, unit] = ctx.springData()[x]; return [`${sign} ${name}`, `${show(r[x] ?? 0)} ${unit}`]; })])]),
      ...ctx.shown(ctx.doc.torsions).flatMap((t) => [ctx.h3(`Molla ${t.name}`), ctx.table(TORSION_KEYS.map((x): [string, string] => { const [sign, name, unit] = ctx.torsionData[x]; return [`${sign} ${name}`, `${show(t[x])} ${unit}`]; }))]),
      ...(loads.length ? [ctx.h3("Carichi"), ctx.table(loads)] : []), ...(mass.length ? [ctx.h3("Masse delle aste"), ctx.table(mass)] : [])];
    return buildReport({ title: ctx.doc.name || "Meccanismo", note: text, version: __APP_VERSION__, doc: ctx.doc, cycle: ctx.cycle,
      drawing: wants.drawing ? atScale(k, () => drawingSvg(() => "")) : null,
      data: wants.data ? flatten([...ctx.docPanel(), ...extra], () => false) : [],
      results: wants.results && ctx.cycle ? flatten(ctx.resultPanel(), (n) => !/^(Trascina un punto|Per coppie e forze)/.test(n), false) : [],
      graphs: graphs.map((x) => ({ q: x.q.id, series: x.series })) });
  }
  // --- video
  let filming: AbortController | null = null;
  async function exportVideo() {
    if (filming) { filming.abort(); return; }
    if (!ctx.cycle) { ctx.toast("Prima completa il meccanismo: il video viene dalla simulazione"); return; }
    const kind = videoKind();
    if (!kind) { ctx.toast("Questo browser non registra video: prova con Chrome o Edge aggiornati"); return; }
    const W = 1280, H = 720, c = ctx.cycle, pts: Pt[] = [];
    for (let i = 0; i < 60; i++) pts.push(...extent(sampleAt(c, (i / 60) * c.period)));
    const b = bounds(pts);
    if (!b) return;
    // cicli interi, da 4 secondi in su: un video più corto si guarda male
    const speed = Number($<HTMLSelectElement>("#sim-speed").value), one = c.period / speed, length = Math.min(60, one * Math.max(1, Math.ceil(4 / one))), k = Math.min((W - 120) / Math.max(b.x1 - b.x0, 1), (H - 130) / Math.max(b.y1 - b.y0, 1), 12);
    const w = W / k, h = H / k, x = (b.x0 + b.x1 - w) / 2, y = -(b.y0 + b.y1) / 2 - h / 2, css = sheetCss(), frozen = ctx.doc;
    const bar = $("#video-bar"), text = bar.querySelector("span")!;
    filming = new AbortController(); bar.hidden = false;
    try {
      const clip = await record(kind, { width: W, height: H, length, stop: filming.signal, progress: (f) => { text.textContent = `Registro il video: ${Math.round(f * 100)}% di ${fmt(length, 0)} s. Tieni aperta questa scheda.`; },
        frame: (t) => {
          // un foglio modificato durante la registrazione darebbe un video a metà
          if (ctx.doc !== frozen || ctx.cycle !== c) { filming!.abort(); return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"/>`; }
          const s = sampleAt(c, (t * speed) % c.period);
          return atScale(k, () => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}"><style>${css}</style>${inkOf(s)}</svg>`);
        } });
      if (clip) { await download(ctx.fileName(videoExt(kind)), clip, clip.type); ctx.toast(length === 60 && one > 60 ? "Video salvato: il ciclo è lungo, ci sono i primi 60 secondi. Con una velocità più alta entra tutto" : "Video salvato"); }
      else ctx.toast(ctx.doc !== frozen || ctx.cycle !== c ? "Video annullato: il meccanismo è cambiato durante la registrazione" : "Video annullato");
    } catch (e) { ctx.toast(`Video non riuscito: ${(e as Error).message}`); }
    finally { filming = null; bar.hidden = true; }
  }
  /** denti veri delle ruote nella posizione mostrata: il foglio li disegna schematici */
  function gearOutlines(): Pt[][] {
    const s = ctx.sample(), pos = ctx.posAt(s), turn = (id: string) => { const t = s && ctx.cycle!.turns.get(id); return t ? s.q[t.i]! / t.r : undefined; };
    return ctx.shown(ctx.doc.belts).flatMap((b) => {
      if (!b.module || typeof beltRun(ctx.doc, b) === "string") return [];
      const { phases } = wheelAngles(ctx.doc, b, pos, turn);
      // una corona accorcia i denti secondo le ruote che ci girano dentro
      return b.wheels.map((w, i) => { const o = pos(w.point); return gearOutline(b.module!, w, phases[i]!, w.ring ? [b.wheels[i - 1], b.wheels[i + 1]].flatMap((x) => (x ? [x.z!] : [])) : []).map((p) => ({ x: o.x + p.x, y: o.y + p.y })); });
    });
  }
  /** profili delle camme nella posizione mostrata */
  function camOutlines() {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.cams).flatMap((c) => {
      const m = camMotion(ctx.doc, c);
      if (!m || !(m.base > 0)) return [];
      const to = camPlace(ctx.doc, c, m, pos), f = followerShape(ctx.doc, c, m, pos);
      const placed = (x: { points: Pt[]; closed: boolean }) => ({ ...x, points: x.points.map(to) });
      return [{ cuts: camShape(c, m).cuts.map(placed), pitch: ctx.opts.pitch ? camPitch(c, m).map(placed) : [], rollers: f.rollers }];
    });
  }

  return { exportSvg, showReport, exportVideo, camOutlines, gearOutlines };
}
