/** Editor e simulazione: stato, disegno con il puntatore, comandi, pannelli. */
import readmeText from "../../docs/manuale/README.md?raw";
import calcoliText from "../../docs/manuale/calcoli.md?raw";
import { EXAMPLES } from "../examples";
import {
  addGroundGuide, addLink, addPoint, dist, emptyDoc, guideOf, linkOf, linksAt, type MechDoc, mergeDoc, type MGuide, type MLink,
  type MPoint, newId, parseDoc, pointOf, prune, removeItems,
} from "../model/doc";
import { type Analysis, analyse, describe } from "../sim/analysis";
import { type Cycle, computeCycle, type Sample, sampleAt, withMeasure, withRotation } from "../sim/cycle";
import { crankAngle, csv, movingLinks, movingPoints, peak, swingOf, travelOf } from "../sim/results";
import { basePair, localOf } from "../sim/system";
import { barHtml, canRun, type Command, commandForKey, ICON } from "./commands";
import { Graph, QUANTITIES, type Quantity } from "./graph";
import { MANUAL_PARTS, renderManual } from "./manual";
import { bounds, drawMechanism, fmt, hull, type Pt, thumbnail } from "./render";
import { deleteProject, download, listProjects, loadDraft, loadProject, newProjectId, persistent, saveDraft, saveProject } from "./storage";

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
/** le quote scritte dall'utente accettano sia la virgola sia il punto */
const parseNum = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? NaN : Number(t); };
const show = (n: number, dec = 3) => fmt(n, dec).replace(/,?0+$/, (m) => (m.startsWith(",") ? "" : m.replace(/0+$/, ""))).replace(/^$/, "0");

type Tool = "select" | "link" | "ground" | "guide" | "motor" | "trace";
type Hit = { type: "point"; p: MPoint } | { type: "link"; l: MLink } | null;

const TOOLS: { id: Tool; name: string; key: string; icon: string; hint: string }[] = [
  { id: "select", name: "Seleziona e sposta", key: "v", icon: `<path d="M12 5 L12 23 L17 18.5 L20.5 26 L23.5 24.5 L20 17.5 L26.5 17 Z"/>`, hint: "" },
  { id: "link", name: "Asta", key: "a", icon: `<path d="M9 24 L27 8" stroke-width="7"/><path d="M9 24 L27 8" stroke="var(--panel)" stroke-width="4"/><circle cx="9" cy="24" r="2"/><circle cx="27" cy="8" r="2"/>`,
    hint: "Asta: trascina da un punto all'altro. Se parti o arrivi su un punto o su un'asta, si collega." },
  { id: "ground", name: "Cerniera a telaio", key: "t", icon: `<circle cx="18" cy="9" r="3"/><path d="M16.5 11.5 L11 21 H25 L19.5 11.5 M8 21 H28 M12 21l-3 4M17 21l-3 4M22 21l-3 4M27 21l-3 4"/>`,
    hint: "Telaio: fai clic su un punto per fissarlo o liberarlo." },
  { id: "guide", name: "Corsoio su guida", key: "g", icon: `<rect x="10" y="9" width="16" height="10"/><circle cx="18" cy="14" r="2"/><path d="M5 19 H31 M10 19l-3 4M16 19l-3 4M22 19l-3 4M28 19l-3 4"/>`,
    hint: "Corsoio: fai clic su un punto. Se sotto c'è un'altra asta scorre lungo quella, altrimenti su una guida fissa." },
  { id: "motor", name: "Motore", key: "m", icon: `<circle cx="18" cy="16" r="3"/><path d="M27 21 A10 10 0 1 0 9 21 M9 21l-3.5-3.5M9 21l3.5-4"/>`,
    hint: "Motore: fai clic su una cerniera a telaio, o sull'asta da far girare." },
  { id: "trace", name: "Punto e traiettoria", key: "p", icon: `<path d="M6 22 C8 4 28 4 30 18" stroke-dasharray="3 3"/><circle cx="17.5" cy="8.5" r="3" fill="var(--accent)" stroke="none"/>`,
    hint: "Punto: fai clic su un'asta per aggiungerle un punto con traiettoria, o su un punto per mostrarla o nasconderla." },
];
const HIT = 13; // pixel

export function start() {
  // --- stato ---------------------------------------------------------------------------
  let doc: MechDoc = emptyDoc();
  let project: { id: string | null; dirty: boolean } = { id: null, dirty: false };
  let sel = new Set<string>();
  let tool: Tool = "select";
  let sim = false, playing = false, time = 0;
  let rail: "draw" | "ready" = "draw";
  let undo: string[] = [], redo: string[] = [];
  let info: Analysis = analyse(doc), cycle: Cycle | null = null;
  const view = { x: 0, y: 0, k: 2 };
  const opts = { grid: true, snap: true, traces: true, names: true, lengths: true, vectors: true };
  let pending: { from: Pt; id: string | null; link: string | null; to: Pt; downAt: Pt } | null = null;
  let marquee: { a: Pt; b: Pt } | null = null;

  const stage = $("#stage"), canvas = $<SVGSVGElement>("#canvas"), viewport = $<SVGGElement>("#viewport"), app = $("#app");

  // --- colori delle serie: seguono l'elemento, non la posizione nell'elenco ----------------
  const colorOf = (id: string) => {
    const traced = doc.points.filter((p) => p.trace).map((p) => p.id);
    const list = id.startsWith("l") ? doc.links.map((l) => l.id) : traced;
    const i = list.indexOf(id);
    return i >= 0 && i < 8 ? `var(--s${i + 1})` : "var(--muted)";
  };

  // --- calcolo ---------------------------------------------------------------------------
  function recompute() {
    info = analyse(doc);
    cycle = info.ok ? computeCycle(doc) : null;
    if (info.ok && !cycle) {
      info = { ...info, ok: false, issues: [...info.issues, { level: "error", text: "Dalla posizione disegnata il motore non riesce a muovere il meccanismo (punto morto). Sposta un po' la manovella.", ids: doc.motors.map((m) => m.pivot) }] };
    }
  }
  /** modifica annullabile; `fn` restituisce false per rinunciare */
  function edit(fn: () => boolean | void) {
    const before = JSON.stringify(doc);
    if (fn() === false) { doc = JSON.parse(before) as MechDoc; refresh(); return; }
    changed(before);
  }
  function changed(before: string) {
    if (JSON.stringify(doc) === before) { refresh(); return; }
    undo.push(before);
    if (undo.length > 200) undo.shift();
    redo = [];
    project.dirty = true;
    afterChange();
  }
  function afterChange() {
    const ids = new Set([...doc.points, ...doc.links].map((e) => e.id));
    sel = new Set([...sel].filter((s) => ids.has(s)));
    recompute();
    if (sim && !cycle) setMode(false);
    saveDraft({ id: project.id, dirty: project.dirty, doc });
    refresh();
  }
  function travelBack(from: string[], to: string[]) {
    const s = from.pop();
    if (!s) return;
    to.push(JSON.stringify(doc));
    doc = JSON.parse(s) as MechDoc;
    project.dirty = true;
    afterChange();
  }
  function open(d: MechDoc, id: string | null, dirty = false) {
    if (sim) setMode(false);
    if (doc.points.length) undo.push(JSON.stringify(doc)); else undo = [];
    redo = [];
    doc = d; project = { id, dirty }; sel.clear(); pending = null; time = 0;
    setTool("select");
    afterChange();
    fit();
  }

  // --- vista -----------------------------------------------------------------------------
  const toWorld = (e: { clientX: number; clientY: number }): Pt => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.k, y: -(e.clientY - r.top - view.y) / view.k };
  };
  function zoomAt(f: number, cx = canvas.clientWidth / 2, cy = canvas.clientHeight / 2) {
    const k = Math.min(60, Math.max(0.05, view.k * f)), r = k / view.k;
    view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.k = k;
    render();
  }
  function fit() {
    const pts: Pt[] = [...doc.points];
    if (cycle) for (const s of cycle.samples) for (let i = 0; i < s.q.length; i += 2) pts.push({ x: s.q[i]!, y: s.q[i + 1]! });
    const b = bounds(pts), W = canvas.clientWidth, H = canvas.clientHeight;
    if (!b || !W || !H) { view.k = 2; view.x = W / 2; view.y = H / 2; render(); return; }
    const w = Math.max(20, b.x1 - b.x0), h = Math.max(20, b.y1 - b.y0);
    view.k = Math.min(6, Math.max(0.05, Math.min((W - 130) / w, (H - 150) / h)));
    view.x = W / 2 - ((b.x0 + b.x1) / 2) * view.k;
    view.y = H / 2 + ((b.y0 + b.y1) / 2) * view.k - 6;
    render();
  }
  const gridStep = () => { let s = 1; while (s * view.k < 9) s *= String(s)[0] === "2" ? 2.5 : 2; return s; };
  const snapV = (v: number, e?: { altKey: boolean }) => { const s = gridStep(); return opts.snap && !e?.altKey ? Math.round(v / s) * s : Math.round(v * 1000) / 1000; };
  const snapPt = (p: Pt, e?: { altKey: boolean }): Pt => ({ x: snapV(p.x, e), y: snapV(p.y, e) });

  // --- posizioni correnti -------------------------------------------------------------------
  const sample = (): Sample | null => (sim && cycle ? sampleAt(cycle, time) : null);
  function posAt(s: Sample | null) {
    return (id: string): Pt => {
      if (s) { const i = cycle!.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; }
      return pointOf(doc, id)!;
    };
  }

  // --- ricerca sotto il puntatore -------------------------------------------------------------
  function hitPoint(w: Pt, except?: ReadonlySet<string>): MPoint | null {
    const pos = posAt(sample());
    let best: MPoint | null = null, d = HIT / view.k;
    for (const p of doc.points) { if (except?.has(p.id)) continue; const e = dist(pos(p.id), w); if (e < d) { d = e; best = p; } }
    return best;
  }
  function hitLinks(w: Pt): MLink[] {
    const pos = posAt(sample()), found: { l: MLink; d: number }[] = [];
    for (const l of doc.links) {
      const h = hull(l.points.map(pos));
      let d = Infinity, inside = h.length > 2;
      h.forEach((a, i) => {
        const b = h[(i + 1) % h.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
        d = Math.min(d, Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)));
        if ((b.x - a.x) * (w.y - a.y) - (b.y - a.y) * (w.x - a.x) < 0) inside = false;
      });
      if (inside || d < 9 / view.k) found.push({ l, d: inside ? 5 / view.k : d });
    }
    return found.sort((a, b) => a.d - b.d).map((f) => f.l);
  }
  const hit = (w: Pt): Hit => { const p = hitPoint(w); if (p) return { type: "point", p }; const l = hitLinks(w)[0]; return l ? { type: "link", l } : null; };

  // --- disegno ----------------------------------------------------------------------------
  function traces() {
    if (!opts.traces || !cycle) return [];
    const n = Math.max(1, Math.floor(cycle.samples.length / 1500));
    return doc.points.filter((p) => p.trace && p.kind !== "ground").map((p) => {
      const i = cycle!.index.get(p.id)! * 2;
      return { color: colorOf(p.id), closed: cycle!.closed && !cycle!.limits, points: cycle!.samples.filter((_, j) => j % n === 0).map((s) => ({ x: s.q[i]!, y: s.q[i + 1]! })) };
    });
  }
  let travelCache: { c: Cycle | null; m: Map<string, [number, number]> } = { c: null, m: new Map() };
  function travels() {
    if (travelCache.c !== cycle) {
      const m = new Map<string, [number, number]>();
      if (cycle) for (const g of doc.guides) { const t = travelOf(doc, cycle, g.point); if (t) m.set(g.point, [t.min, t.max]); }
      travelCache = { c: cycle, m };
    }
    return travelCache.m;
  }
  function vectors(s: Sample | null) {
    if (!s || !opts.vectors || !cycle) return [];
    const pts = doc.points.filter((p) => p.trace && p.kind !== "ground");
    // la velocità massima del ciclo è lunga 70 pixel, uguale per tutti i punti
    let vm = 0;
    const speeds = cycle.samples.map((q) => Math.max(0, ...pts.map((p) => { const i = cycle!.index.get(p.id)! * 2; return Math.hypot(q.v[i]!, q.v[i + 1]!); })));
    if (speeds.length) { const o = [...speeds].sort((a, b) => a - b); vm = cycle.limits ? o[Math.floor(o.length * 0.9)]! * 1.3 : o[o.length - 1]!; }
    if (vm < 1e-6) return [];
    return pts.map((p) => {
      const i = cycle!.index.get(p.id)! * 2, v = Math.hypot(s.v[i]!, s.v[i + 1]!), f = (70 / view.k / vm) * Math.min(1, vm / (v || 1));
      return { at: { x: s.q[i]!, y: s.q[i + 1]! }, v: { x: s.v[i]! * f, y: s.v[i + 1]! * f }, color: colorOf(p.id) };
    });
  }
  function mechanism(s: Sample | null, forFile = false) {
    const bad = new Set(info.issues.filter((i) => i.level === "error").flatMap((i) => i.ids));
    return drawMechanism(doc, posAt(s), {
      k: 1 / view.k, sel: forFile ? undefined : sel, bad: forFile ? undefined : bad, names: opts.names, lengths: opts.lengths && !s,
      traces: traces(), vectors: vectors(s), travel: travels(),
      colors: new Map(doc.points.filter((p) => p.trace).map((p) => [p.id, colorOf(p.id)])),
    });
  }
  function render() {
    const s = sample();
    let extra = "";
    if (pending) extra += `<path class="m-ghost" stroke-width="2" d="M${pending.from.x} ${-pending.from.y}L${pending.to.x} ${-pending.to.y}"/>`;
    if (marquee) {
      const { a, b } = marquee;
      extra += `<rect class="marquee" style="vector-effect:non-scaling-stroke" x="${Math.min(a.x, b.x)}" y="${Math.min(-a.y, -b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}"/>`;
    }
    viewport.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    viewport.innerHTML = mechanism(s) + extra;
    const g = $("#grid-pattern"), step = gridStep() * view.k * (gridStep() * view.k < 14 ? 2 : 1);
    for (const a of ["width", "height"]) g.setAttribute(a, String(step));
    g.setAttribute("x", String((view.x % step) - 1.2)); g.setAttribute("y", String((view.y % step) - 1.2));
    $("#zoom-level").textContent = `${Math.round(view.k * 50)}%`;
    if (s) {
      const frac = s.t / cycle!.period;
      $("#sim-time").textContent = `${fmt(s.t, 2)} s · ${fmt(crankAngle(doc, s.angle), 0)}°`;
      const scrub = $<HTMLInputElement>("#scrub");
      if (document.activeElement !== scrub || playing) scrub.value = String(Math.round(frac * 1000));
      graph.cursor(frac, s);
    }
  }
  function refresh() {
    app.classList.toggle("simulating", sim);
    stage.classList.toggle("hide-grid", !opts.grid);
    canvas.classList.toggle("tool", !sim && tool !== "select");
    $("#btn-draw").setAttribute("aria-pressed", String(!sim));
    $("#btn-sim").setAttribute("aria-pressed", String(sim));
    $("#sim-bar").hidden = !sim;
    $("#graph").hidden = !sim;
    $("#btn-play").textContent = playing ? "⏸ Pausa" : "▶ Avvia";
    $("#doc-name").textContent = doc.name;
    const st = $("#save-state");
    st.textContent = project.dirty ? (project.id ? "Modifiche non salvate" : "Bozza non salvata") : project.id ? "Salvato" : "";
    st.className = `save-state ${project.dirty ? "draft" : "saved"}`;
    const errors = info.issues.filter((i) => i.level === "error"), status = $("#status");
    const blank = !doc.points.length;
    status.className = `status ${errors.length ? "error" : info.ok ? (info.issues.length ? "warning" : "ok") : "warning"}`;
    status.textContent = blank ? "Foglio vuoto" : errors.length ? (errors.length === 1 ? "1 problema" : `${errors.length} problemi`) : info.ok ? `Si muove · ${info.dof} GDL` : "Da completare";
    renderIssues();
    const hint = $("#hint"), t = TOOLS.find((x) => x.id === tool)!;
    hint.hidden = sim ? !cycle?.limits : !t.hint;
    hint.textContent = sim ? (cycle?.limits ? `La manovella non fa il giro completo: si ferma a ${fmt(crankAngle(doc, cycle.limits.min), 0)}° e ${fmt(crankAngle(doc, cycle.limits.max), 0)}°, dove il motore inverte.` : "") : `${t.hint} Esc per finire.`;
    for (const b of document.querySelectorAll<HTMLElement>("[data-tool]")) b.classList.toggle("on", b.dataset.tool === tool);
    for (const c of commands) { const b = $<HTMLButtonElement>(`#cmdbar [data-act="${c.id}"]`); if (b) b.disabled = !canRun(c, undefined); }
    if (sim) drawGraph();
    renderPanel();
    render();
  }
  function renderIssues() {
    $("#issues").replaceChildren(...(info.issues.length ? info.issues.map((i) => {
      const li = el("li", { className: i.level + (i.ids.length ? " clickable" : "") }, el("span", { className: "badge", textContent: i.level === "error" ? "Errore" : "Avviso" }), el("span", { textContent: i.text }));
      if (i.ids.length) li.onclick = () => { sel = new Set(i.ids); setMode(false); };
      return li;
    }) : [el("li", { className: "ok", textContent: `Nessun problema: ${info.dof} ${info.dof === 1 ? "grado" : "gradi"} di libertà e ${info.motors} ${info.motors === 1 ? "motore" : "motori"}.` })]));
  }

  // --- pannello di destra ----------------------------------------------------------------
  function field(label: string, value: number, unit: string, apply: (n: number) => boolean | void, test: (n: number) => boolean = Number.isFinite, name = label) {
    const input = el("input", { type: "text", inputMode: "decimal", value: show(value) });
    input.setAttribute("aria-label", name);
    const row = el("label", { className: "field" }, el("span", { textContent: label }), el("span", { className: "unit" }, input, el("span", { textContent: unit })));
    input.onchange = () => {
      const n = parseNum(input.value);
      if (!Number.isFinite(n) || !test(n)) { row.classList.add("invalid"); toast("Valore non valido"); return; }
      edit(() => apply(n));
    };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return row;
  }
  function textField(label: string, value: string, apply: (s: string) => void) {
    const input = el("input", { type: "text", value, maxLength: 60 });
    input.onchange = () => edit(() => { const v = input.value.trim(); if (!v) return false; apply(v); });
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return el("label", { className: "field" }, el("span", { textContent: label }), input);
  }
  function choice(label: string, value: string, options: [string, string][], apply: (v: string) => void) {
    const s = el("select", {}, ...options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = value;
    s.onchange = () => edit(() => apply(s.value));
    return el("label", { className: "field" }, el("span", { textContent: label }), s);
  }
  function check(label: string, on: boolean, apply: (v: boolean) => void) {
    const c = el("input", { type: "checkbox", checked: on });
    c.onchange = () => apply(c.checked);
    return el("label", { className: "check" }, c, label);
  }
  const h2 = (t: string) => el("h2", { textContent: t }), h3 = (t: string) => el("h3", { textContent: t });
  const note = (t: string) => el("p", { className: "panel-note", textContent: t });
  function table(rows: [string, string][]) {
    return el("table", { className: "res" }, ...rows.map(([a, b]) => el("tr", {}, el("td", { textContent: a }), el("td", { textContent: b }))));
  }
  function button(text: string, run: () => void, cls = "") { const b = el("button", { textContent: text, className: cls }); b.onclick = run; return b; }

  const place = (q: Float64Array | null, what: string) => {
    if (!q) { toast(`Con ${what} il meccanismo non si chiude: misura non cambiata`); return false; }
    doc.points.forEach((p, i) => { if (p.kind !== "ground") { p.x = q[2 * i]!; p.y = q[2 * i + 1]!; } });
    return true;
  };
  const linkTitle = (l: MLink) => `${l.points.length > 2 ? "Corpo" : "Asta"} ${l.points.map((p) => pointOf(doc, p)!.name).join("–")}`;
  const lengthOf = (l: MLink) => { const [a, b] = basePair(doc, l.id); return dist(pointOf(doc, a)!, pointOf(doc, b)!); };

  /** misure di un corpo: lunghezza della base e posizione degli altri punti */
  function measureFields(l: MLink, short = false): Node[] {
    const [a, b] = basePair(doc, l.id), A = pointOf(doc, a)!, B = pointOf(doc, b)!, out: Node[] = [];
    const name = `${A.name}–${B.name}`;
    if (A.kind === "ground" && B.kind === "ground") out.push(note(`${name}: ${show(lengthOf(l))} mm, tra due cerniere a telaio. Si cambia spostando le cerniere.`));
    else out.push(field(short ? linkTitle(l) : `Lunghezza ${name}`, lengthOf(l), "mm", (n) => place(withMeasure(doc, { link: l.id, length: n }), `${name} = ${show(n)} mm`), (n) => n > 0));
    for (const id of l.points) if (id !== a && id !== b) {
      const p = pointOf(doc, id)!, [u, v] = localOf(doc, l.id, id);
      const set = (nu: number, nv: number) => place(withMeasure(doc, { link: l.id, local: { point: id, u: nu, v: nv } }), "questa posizione");
      out.push(field(`${p.name} lungo ${name}`, u, "mm", (n) => set(n, v)), field(`${p.name} di lato`, v, "mm", (n) => set(u, n)));
    }
    return out;
  }
  function motorFields(m: MechDoc["motors"][number]): Node[] {
    const get = () => doc.motors.find((x) => x.id === m.id)!;
    return [
      field("Velocità", Math.abs(m.rpm), "g/min", (n) => { get().rpm = n * (Math.sign(m.rpm) || 1); }, (n) => n > 0 && n <= 100000),
      choice("Verso", m.rpm < 0 ? "cw" : "ccw", [["ccw", "Antiorario"], ["cw", "Orario"]], (v) => { get().rpm = Math.abs(m.rpm) * (v === "cw" ? -1 : 1); }),
    ];
  }

  function pointPanel(p: MPoint): Node[] {
    const get = () => pointOf(doc, p.id)!, g = guideOf(doc, p.id);
    const out: Node[] = [h2(`Punto ${p.name}`), textField("Nome", p.name, (s) => { get().name = s; }),
      field("X", p.x, "mm", (n) => { get().x = n; }), field("Y", p.y, "mm", (n) => { get().y = n; })];
    const kinds: [string, string][] = [["free", "Mobile"], ["ground", "Cerniera a telaio"], ["guide", "Corsoio su guida fissa"]];
    // guide possibili: ogni coppia di punti dei corpi che non contengono questo punto
    const slots: [string, string][] = doc.links.filter((l) => !l.points.includes(p.id)).flatMap((l) =>
      l.points.flatMap((a, i) => l.points.slice(i + 1).map((b): [string, string] => [`${l.id}/${a}/${b}`, `Corsoio lungo ${pointOf(doc, a)!.name}–${pointOf(doc, b)!.name}`])));
    const now = p.kind === "ground" ? "ground" : !g ? "free" : g.on.type === "ground" ? "guide" : `${g.on.link}/${g.on.a}/${g.on.b}`;
    if (g?.on.type === "link" && !slots.some(([v]) => v === now)) slots.push([now, `Corsoio lungo ${pointOf(doc, g.on.a)!.name}–${pointOf(doc, g.on.b)!.name}`]);
    out.push(choice("Vincolo", now, [...kinds, ...slots], (v) => setKind(p.id, v)));
    if (g?.on.type === "ground") {
      const on = g.on;
      out.push(field("Direzione guida", on.angle, "°", (n) => { const x = guideOf(doc, p.id)!; if (x.on.type === "ground") x.on.angle = n; }));
    }
    if (p.kind !== "ground") out.push(check("Mostra traiettoria e grafico", p.trace, (v) => edit(() => { get().trace = v; })));
    for (const m of doc.motors.filter((x) => x.pivot === p.id)) out.push(h3("Motore"), ...motorFields(m));
    out.push(el("div", { className: "actions" }, button("Elimina punto", () => runCommand("delete"), "danger")));
    return out;
  }
  function setKind(id: string, v: string) {
    const p = pointOf(doc, id)!;
    doc.guides = doc.guides.filter((g) => g.point !== id);
    p.kind = v === "ground" ? "ground" : "free";
    if (v === "guide") addGroundGuide(doc, id, 0);
    if (v.includes("/")) { const [link, a, b] = v.split("/") as [string, string, string]; doc.guides.push({ id: newId(doc, "g"), point: id, on: { type: "link", link, a, b } }); }
    prune(doc);
  }
  function linkPanel(l: MLink): Node[] {
    const out: Node[] = [h2(linkTitle(l)), textField("Nome", l.name, (s) => { linkOf(doc, l.id)!.name = s; }), ...measureFields(l)];
    const pivot = l.points.find((id) => pointOf(doc, id)!.kind === "ground"), [a, b] = basePair(doc, l.id);
    const A = pointOf(doc, pivot === b ? b : a)!, B = pointOf(doc, pivot === b ? a : b)!;
    const deg = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI;
    const grounds = l.points.filter((id) => pointOf(doc, id)!.kind === "ground").length;
    if (pivot && grounds === 1) {
      out.push(field("Angolo", deg, "°", (n) => {
        let d = (n - deg) % 360;
        if (d > 180) d -= 360; else if (d < -180) d += 360;
        return place(withRotation(doc, l.id, pivot, d), `l'angolo ${show(n)}°`);
      }));
      const m = doc.motors.find((x) => x.link === l.id);
      out.push(check("Mossa da un motore", !!m, (v) => edit(() => { if (v) putMotor(pivot, l.id); else doc.motors = doc.motors.filter((x) => x.link !== l.id); })));
      if (m) out.push(...motorFields(m));
    } else out.push(table([["Angolo", `${show(deg, 2)}°`]]));
    out.push(el("div", { className: "actions" }, button("Elimina", () => runCommand("delete"), "danger")));
    return out;
  }
  function docPanel(): Node[] {
    const out: Node[] = [h2("Meccanismo"), textField("Nome", doc.name, (s) => { doc.name = s; })];
    if (!doc.points.length) {
      out.push(note("Il foglio è vuoto. Scegli un meccanismo dalla sezione Pronti, oppure disegna le aste dalla sezione Disegna."));
      return out;
    }
    const fam = describe(doc);
    out.push(table([...(fam ? [["Tipo", fam] as [string, string]] : []), ["Gradi di libertà", String(info.dof)], ["Motori", String(info.motors)]]));
    if (doc.links.length) out.push(h3("Misure"), ...doc.links.flatMap((l) => measureFields(l, true)));
    const gr = doc.points.filter((p) => p.kind === "ground");
    if (gr.length > 1) out.push(table(gr.slice(1).map((p) => [`Telaio ${gr[0]!.name}–${p.name}`, `${show(dist(gr[0]!, p))} mm`])));
    for (const m of doc.motors) out.push(h3(`Motore in ${pointOf(doc, m.pivot)!.name}`), ...motorFields(m));
    return out;
  }
  function resultPanel(): Node[] {
    const c = cycle!, out: Node[] = [h2("Risultati")];
    const deg = (n: number) => `${fmt(n, 1)}°`;
    out.push(table([["Ciclo", `${fmt(c.period, 3)} s`], ...(c.limits ? [["Corsa del motore", deg(c.limits.max - c.limits.min)] as [string, string]] : [])]));
    if (c.limits) out.push(note("Vicino ai fine corsa le velocità crescono senza limite: i massimi non sono significativi."));
    for (const g of doc.guides) {
      const t = travelOf(doc, c, g.point);
      if (!t) continue;
      out.push(h3(`Corsoio ${pointOf(doc, g.point)!.name}`), table([["Corsa", `${fmt(t.max - t.min, 2)} mm`], ...t.dead.slice(0, 6).map((d, i): [string, string] => [`Punto morto ${i + 1}`, `manovella a ${deg(d.angle)}`])]));
    }
    for (const p of movingPoints(doc).filter((q) => q.trace)) {
      const i = c.index.get(p.id)! * 2, xs = c.samples.map((s) => s.q[i]!), ys = c.samples.map((s) => s.q[i + 1]!), v = peak(c, p.id, "v"), a = peak(c, p.id, "a");
      const head = h3(`Punto ${p.name}`);
      const sw = el("span", { className: "swatch" });
      sw.style.background = colorOf(p.id);
      head.prepend(sw);
      out.push(head, table([["Ingombro X × Y", `${fmt(Math.max(...xs) - Math.min(...xs), 1)} × ${fmt(Math.max(...ys) - Math.min(...ys), 1)} mm`],
        ...(c.limits ? [] : [["Velocità massima", `${fmt(v.value, 3)} m/s a ${deg(crankAngle(doc, v.travelled))}`], ["Accelerazione massima", `${fmt(a.value, 2)} m/s² a ${deg(crankAngle(doc, a.travelled))}`]] as [string, string][])]));
    }
    const sw = movingLinks(doc).flatMap((l): [string, string][] => { const w = swingOf(doc, c, l.id); return w === null ? [] : [[linkTitle(l), deg(w)]]; });
    if (sw.length) out.push(h3("Oscillazione delle aste"), table(sw));
    for (const m of doc.motors) out.push(h3(`Motore in ${pointOf(doc, m.pivot)!.name}`), ...motorFields(m));
    out.push(note("Trascina un punto del disegno, il cursore in basso o il grafico per portare il meccanismo in una posizione precisa."));
    return out;
  }
  function renderPanel() {
    const box = $("#properties"), top = box.scrollTop;
    const p = sel.size === 1 ? pointOf(doc, [...sel][0]!) : undefined, l = sel.size === 1 ? linkOf(doc, [...sel][0]!) : undefined;
    const nodes = sim && cycle ? resultPanel() : p ? pointPanel(p) : l ? linkPanel(l) : sel.size > 1
      ? [h2(`${sel.size} elementi selezionati`), note("Unisci in un corpo rigido blocca tra loro i punti e le aste scelti."), el("div", { className: "actions" }, button("Unisci in un corpo rigido", () => runCommand("join")), button("Elimina", () => runCommand("delete"), "danger"))]
      : docPanel();
    box.replaceChildren(...nodes);
    box.scrollTop = top;
  }

  // --- palette --------------------------------------------------------------------------
  function renderPalette() {
    for (const b of document.querySelectorAll<HTMLElement>("[data-rail]")) b.classList.toggle("on", b.dataset.rail === rail);
    const box = $("#palette");
    const grid = el("div", { className: "palette-grid" });
    if (rail === "draw") {
      for (const t of TOOLS) {
        const b = el("button", { className: "palette-item", title: `${t.name} (${t.key.toUpperCase()})` });
        b.dataset.tool = t.id;
        b.innerHTML = `<svg viewBox="0 0 36 32" width="42" height="37" aria-hidden="true">${t.icon}</svg><span></span>`;
        b.querySelector("span")!.textContent = t.name;
        b.onclick = () => { setTool(t.id); refresh(); };
        grid.append(b);
      }
      box.replaceChildren(el("div", { className: "palette-title", textContent: "Elementi" }), grid,
        note("Per un corpo con più di due punti: seleziona aste e punti e premi Unisci (U)."),
        note("Le misure si cambiano nel pannello a destra: le altre aste restano uguali."));
    } else {
      for (const x of EXAMPLES) {
        const b = el("button", { className: "palette-item", title: x.note });
        b.innerHTML = `${thumbnail(x.build())}<span></span><small></small>`;
        b.querySelector("span")!.textContent = x.name;
        b.querySelector("small")!.textContent = x.note;
        b.onclick = () => insert(x.build());
        grid.append(b);
      }
      box.replaceChildren(el("div", { className: "palette-title", textContent: "Meccanismi pronti" }), grid, note("Si aggiungono accanto a quello che c'è già nel foglio."));
    }
  }
  function insert(src: MechDoc) {
    if (!doc.points.length) { src = { ...src }; open(src, null, true); return; }
    edit(() => {
      const a = bounds(doc.points)!, b = bounds(src.points)!;
      sel = new Set(mergeDoc(doc, src, Math.ceil((a.x1 - b.x0 + 60) / 10) * 10, 0));
    });
    fit();
  }
  function setTool(t: Tool) { tool = t; pending = null; if (t !== "select") sel.clear(); }

  // --- azioni degli strumenti --------------------------------------------------------------
  function putMotor(pivot: string, link: string) {
    doc.motors = doc.motors.filter((m) => m.link !== link);
    doc.motors.push({ id: newId(doc, "m"), pivot, link, rpm: 30 });
  }
  function clickTool(w: Pt, e: PointerEvent) {
    const h = hit(w);
    if (tool === "ground") {
      edit(() => {
        if (h?.type === "point") { setKind(h.p.id, h.p.kind === "ground" ? "free" : "ground"); sel = new Set([h.p.id]); }
        else if (h) { const p = addOnLink(h.l, w, e); p.kind = "ground"; sel = new Set([p.id]); }
        else { const s = snapPt(w, e); sel = new Set([addPoint(doc, s.x, s.y, "ground").id]); }
      });
    } else if (tool === "guide") {
      if (h?.type !== "point") { toast("Fai clic su un punto da far scorrere"); return; }
      const p = h.p;
      edit(() => {
        const under = hitLinks({ x: p.x, y: p.y }).find((l) => !l.points.includes(p.id));
        if (guideOf(doc, p.id)) setKind(p.id, "free");
        else if (under) { const [a, b] = basePair(doc, under.id); setKind(p.id, `${under.id}/${a}/${b}`); }
        else setKind(p.id, "guide");
        sel = new Set([p.id]);
      });
    } else if (tool === "motor") {
      const pivotOf = (l: MLink) => l.points.find((id) => pointOf(doc, id)!.kind === "ground");
      const link = h?.type === "link" ? h.l : h ? linksAt(doc, h.p.id)[0] : undefined;
      const pivot = h?.type === "point" ? (h.p.kind === "ground" ? h.p.id : undefined) : link && pivotOf(link);
      if (!link || !pivot) { toast("Il motore va su una cerniera a telaio con un'asta collegata"); return; }
      edit(() => {
        if (doc.motors.some((m) => m.pivot === pivot && m.link === link.id)) doc.motors = doc.motors.filter((m) => !(m.pivot === pivot && m.link === link.id));
        else putMotor(pivot, link.id);
        sel = new Set([link.id]);
      });
    } else if (tool === "trace") {
      if (!h) { toast("Fai clic su un'asta o su un punto"); return; }
      edit(() => {
        if (h.type === "point") { const p = pointOf(doc, h.p.id)!; p.trace = !p.trace; sel = new Set([p.id]); }
        else { const p = addOnLink(h.l, w, e); p.trace = true; sel = new Set([p.id]); }
      });
    }
  }
  /** nuovo punto del corpo, sull'asse se si tratta di un'asta semplice */
  function addOnLink(l: MLink, w: Pt, e: { altKey: boolean }): MPoint {
    let q = snapPt(w, e);
    if (l.points.length === 2) {
      const [a, b] = l.points.map((id) => pointOf(doc, id)!) as MPoint[] as [MPoint, MPoint], L = dist(a, b) || 1;
      const t = Math.min(L, Math.max(0, snapV(((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L, e)));
      q = { x: a.x + (t * (b.x - a.x)) / L, y: a.y + (t * (b.y - a.y)) / L };
    }
    const p = addPoint(doc, q.x, q.y);
    linkOf(doc, l.id)!.points.push(p.id);
    return p;
  }
  function finishLink(e: PointerEvent) {
    const s = pending!, w = toWorld(e);
    pending = null;
    const end = hit(w), to = end?.type === "point" ? end.p : snapPt(w, e);
    if (dist(s.from, to) < 1e-6 || (end?.type === "point" && end.p.id === s.id)) { render(); return; }
    edit(() => {
      const endLink = end?.type === "link" && end.l.id !== s.link && !(s.id && end.l.points.includes(s.id)) ? end.l : null;
      const a = s.id ? pointOf(doc, s.id)! : s.link ? addOnLink(linkOf(doc, s.link)!, s.from, e) : addPoint(doc, s.from.x, s.from.y);
      const b = end?.type === "point" ? pointOf(doc, end.p.id)! : endLink ? addOnLink(linkOf(doc, endLink.id)!, w, e) : addPoint(doc, to.x, to.y);
      const l = addLink(doc, [a.id, b.id]);
      sel = new Set([l.id]);
    });
  }
  /** due punti sovrapposti diventano uno solo */
  function mergePoints(from: string, into: string): boolean {
    if (doc.links.some((l) => l.points.includes(from) && l.points.includes(into))) return false;
    const a = pointOf(doc, from)!, b = pointOf(doc, into)!;
    if (a.kind === "ground") b.kind = "ground";
    b.trace ||= a.trace;
    const r = (id: string) => (id === from ? into : id);
    for (const l of doc.links) l.points = l.points.map(r);
    for (const g of doc.guides) { g.point = r(g.point); if (g.on.type === "link") { g.on.a = r(g.on.a); g.on.b = r(g.on.b); } }
    for (const m of doc.motors) m.pivot = r(m.pivot);
    const seen = new Set<string>();
    doc.guides = doc.guides.filter((g) => b.kind !== "ground" && !seen.has(g.point) && !!seen.add(g.point));
    doc.points = doc.points.filter((p) => p.id !== from);
    prune(doc);
    return true;
  }

  // --- puntatore ----------------------------------------------------------------------------
  type Drag = { kind: "pan"; x: number; y: number } | { kind: "move"; ids: string[]; grab: string | null; start: Pt; before: string; orig: Map<string, Pt>; moved: boolean }
    | { kind: "marquee"; keep: Set<string> } | { kind: "scrub"; id: string } | null;
  let drag: Drag = null, space = false;
  const touches = new Map<number, Pt>();
  let pinch: { d: number; c: Pt } | null = null;
  const selPoints = () => new Set([...sel].flatMap((id) => linkOf(doc, id)?.points ?? [id]));

  canvas.addEventListener("pointerdown", (e) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    $("#issues-panel").hidden = true;
    for (const d of document.querySelectorAll<HTMLDetailsElement>("details.menu[open]")) d.open = false;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        if (drag?.kind === "move" && drag.moved) { doc = JSON.parse(drag.before) as MechDoc; afterChange(); }
        drag = null; marquee = null; pending = null;
        pinch = pinchState();
        return;
      }
    }
    const w = toWorld(e);
    if (e.button === 1 || space) { e.preventDefault(); drag = { kind: "pan", x: e.clientX, y: e.clientY }; canvas.classList.add("panning"); return; }
    if (e.button !== 0) return;
    if (sim) {
      const p = hitPoint(w);
      if (p && p.kind !== "ground") { playing = false; drag = { kind: "scrub", id: p.id }; refresh(); } else drag = { kind: "pan", x: e.clientX, y: e.clientY };
      return;
    }
    if (tool === "link") {
      if (pending) return; // secondo clic: si conclude al rilascio
      const h = hit(w), from = h?.type === "point" ? { x: h.p.x, y: h.p.y } : h ? w : snapPt(w, e);
      pending = { from, id: h?.type === "point" ? h.p.id : null, link: h?.type === "link" ? h.l.id : null, to: from, downAt: { x: e.clientX, y: e.clientY } };
      render();
      return;
    }
    if (tool !== "select") { clickTool(w, e); return; }
    const h = hit(w), id = h ? (h.type === "point" ? h.p.id : h.l.id) : null;
    if (!id) {
      const keep = e.shiftKey ? new Set(sel) : new Set<string>();
      sel = new Set(keep);
      drag = { kind: "marquee", keep };
      marquee = { a: w, b: w };
      refresh();
      return;
    }
    if (e.shiftKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); refresh(); return; }
    if (!sel.has(id)) sel = new Set([id]);
    const ids = [...selPoints()];
    drag = { kind: "move", ids, grab: h!.type === "point" ? id : ids[0]!, start: w, before: JSON.stringify(doc), orig: new Map(ids.map((i) => { const p = pointOf(doc, i)!; return [i, { x: p.x, y: p.y }]; })), moved: false };
    refresh();
  });
  function pinchState() { const [a, b] = [...touches.values()] as [Pt, Pt]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; }

  canvas.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const n = pinchState(), r = canvas.getBoundingClientRect();
      view.x += n.c.x - pinch.c.x; view.y += n.c.y - pinch.c.y;
      zoomAt(n.d / pinch.d, n.c.x - r.left, n.c.y - r.top);
      pinch = n;
      return;
    }
    const w = toWorld(e);
    if (pending) {
      const p = hitPoint(w);
      pending.to = p ? { x: p.x, y: p.y } : snapPt(w, e);
      render();
      return;
    }
    if (!drag) { if (!e.buttons) canvas.classList.toggle("over", sim ? !!hitPoint(w) : tool === "select" && !!hit(w)); return; }
    if (drag.kind === "pan") {
      view.x += e.clientX - drag.x; view.y += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      render();
    } else if (drag.kind === "marquee") {
      marquee!.b = w;
      const { a, b } = marquee!, inside = (p: Pt) => p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
      sel = new Set([...drag.keep, ...doc.points.filter(inside).map((p) => p.id), ...doc.links.filter((l) => l.points.every((id) => inside(pointOf(doc, id)!))).map((l) => l.id)]);
      render();
    } else if (drag.kind === "scrub") scrubTo(drag.id, w);
    else {
      if (!drag.moved && Math.hypot(w.x - drag.start.x, w.y - drag.start.y) * view.k < 4) return;
      drag.moved = true;
      const o = drag.orig.get(drag.grab!)!;
      const g = snapPt({ x: o.x + w.x - drag.start.x, y: o.y + w.y - drag.start.y }, e);
      const over = drag.ids.length === 1 && !e.altKey ? hitPoint(w, new Set(drag.ids)) : null;
      const t = over ?? g;
      for (const id of drag.ids) { const p = pointOf(doc, id)!, q = drag.orig.get(id)!; p.x = q.x + t.x - o.x; p.y = q.y + t.y - o.y; }
      recompute();
      refresh();
    }
  });
  function endPointer(e: PointerEvent) {
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    canvas.classList.remove("panning");
    if (pending && e.type === "pointerup") {
      // un clic lascia l'asta attaccata al puntatore: finisce al clic successivo
      if (Math.hypot(e.clientX - pending.downAt.x, e.clientY - pending.downAt.y) > 6) finishLink(e);
      return;
    }
    const d = drag;
    drag = null;
    if (d?.kind === "marquee") { marquee = null; refresh(); }
    if (d?.kind === "move" && d.moved) {
      if (e.type === "pointercancel") { doc = JSON.parse(d.before) as MechDoc; afterChange(); return; }
      const p = d.ids.length === 1 ? pointOf(doc, d.ids[0]!)! : null;
      const over = p && !e.altKey ? doc.points.find((q) => q.id !== p.id && dist(p, q) < 1e-9) : undefined;
      if (p && over) { if (mergePoints(p.id, over.id)) sel = new Set([over.id]); else toast("Due punti della stessa asta non si possono unire"); }
      changed(d.before);
    }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  /** porta il ciclo alla posizione in cui il punto è più vicino al puntatore, senza salti lungo la traiettoria */
  function scrubTo(id: string, w: Pt) {
    const c = cycle!, n = c.samples.length - 1, i = c.index.get(id)! * 2;
    const now = Math.round((sampleAt(c, time).t / c.period) * n), reach = Math.ceil(n / 8);
    let best = now, bd = Infinity;
    for (let o = -reach; o <= reach; o++) {
      const j = (((now + o) % n) + n) % n, s = c.samples[j]!;
      const d = Math.hypot(s.q[i]! - w.x, s.q[i + 1]! - w.y) + Math.abs(o) * 1e-6;
      if (d < bd) { bd = d; best = j; }
    }
    time = c.samples[best]!.t;
    render();
  }

  // --- simulazione -------------------------------------------------------------------------
  function setMode(on: boolean) {
    if (on && !cycle) { $("#issues-panel").hidden = false; toast("Il meccanismo non è ancora simulabile"); refresh(); return; }
    if (on !== sim) { sim = on; playing = on; time = 0; pending = null; if (on) { setTool("select"); sel.clear(); } }
    refresh();
    fit();
  }
  const graph = new Graph($("#graph"), (f) => { if (!cycle) return; playing = false; time = f * cycle.period * 0.999999; $("#btn-play").textContent = "▶ Avvia"; render(); });
  const graphQ = $<HTMLSelectElement>("#graph-q");
  graphQ.append(...QUANTITIES.map((q) => el("option", { value: q.id, textContent: `${q.name} [${q.unit}]` })));
  graphQ.onchange = () => { drawGraph(); render(); };
  function drawGraph() {
    if (!cycle) return;
    const q = graphQ.value as Quantity, point = QUANTITIES.find((x) => x.id === q)!.of === "point";
    const items = point ? movingPoints(doc).filter((p) => p.trace).map((p) => ({ id: p.id, name: `Punto ${p.name}`, color: colorOf(p.id) }))
      : movingLinks(doc).map((l) => ({ id: l.id, name: linkTitle(l), color: colorOf(l.id) }));
    graph.draw(doc, cycle, q, items.slice(0, 8));
  }
  let last = 0;
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (sim && playing && cycle) {
      time = (time + dt * Number($<HTMLSelectElement>("#sim-speed").value)) % cycle.period;
      render();
    }
    requestAnimationFrame(frame);
  }
  $<HTMLInputElement>("#scrub").oninput = (e) => { if (!cycle) return; playing = false; time = (Number((e.target as HTMLInputElement).value) / 1000) * cycle.period * 0.999999; $("#btn-play").textContent = "▶ Avvia"; render(); };

  // --- comandi ----------------------------------------------------------------------------
  const drawing = () => !sim;
  const act = (id: string, label: string, title: string, icon: string, run: () => void, extra: Partial<Command<undefined>> = {}): Command<undefined> => ({ id, label, title, icon, run, enabled: drawing, ...extra });
  const JOIN = `<path d="M4 15 L10 4 L16 15 Z"/><circle cx="4" cy="15" r="1.6"/><circle cx="10" cy="4" r="1.6"/><circle cx="16" cy="15" r="1.6"/>`;
  function transform(fn: (p: Pt) => Pt, angle: (a: number) => number) {
    edit(() => {
      const ids = sel.size ? selPoints() : new Set(doc.points.map((p) => p.id)), b = bounds(doc.points.filter((p) => ids.has(p.id)));
      if (!b) return;
      const c = snapPt({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
      for (const p of doc.points) if (ids.has(p.id)) { const q = fn({ x: p.x - c.x, y: p.y - c.y }); p.x = c.x + q.x; p.y = c.y + q.y; }
      for (const g of doc.guides) if (ids.has(g.point) && g.on.type === "ground") g.on.angle = angle(g.on.angle);
    });
  }
  function join() {
    const ids = [...selPoints()], links = [...sel].filter((id) => linkOf(doc, id));
    if (ids.length < 2) { toast("Seleziona almeno due punti o due aste"); return; }
    edit(() => {
      const keep = links.length ? linkOf(doc, links[0]!)! : null;
      const body = keep ?? { id: newId(doc, "l"), name: String(doc.links.length + 1), points: [] };
      if (!keep) doc.links.push(body);
      body.points = ids;
      const gone = new Set(links.slice(1)), done = new Set<string>();
      for (const m of doc.motors) if (gone.has(m.link)) m.link = body.id;
      doc.motors = doc.motors.filter((m) => !done.has(m.link) && !!done.add(m.link));
      for (const g of doc.guides) if (g.on.type === "link" && gone.has(g.on.link)) g.on.link = body.id;
      doc.links = doc.links.filter((l) => !gone.has(l.id));
      prune(doc);
      sel = new Set([body.id]);
    });
  }
  function duplicate() {
    const ids = selPoints();
    const part: MechDoc = { ...emptyDoc(), points: doc.points.filter((p) => ids.has(p.id)), links: doc.links.filter((l) => l.points.every((p) => ids.has(p))) };
    const has = new Set(part.links.map((l) => l.id));
    part.guides = doc.guides.filter((g: MGuide) => ids.has(g.point) && (g.on.type === "ground" || has.has(g.on.link)));
    part.motors = doc.motors.filter((m) => has.has(m.link));
    edit(() => { sel = new Set(mergeDoc(doc, part, gridStep() * 3, -gridStep() * 3)); });
  }
  const some = () => !sim && sel.size > 0, any = () => !sim && doc.points.length > 0;
  const commands: Command<undefined>[] = [
    act("undo", "Annulla", "Annulla", ICON.undo, () => travelBack(undo, redo), { keys: [{ key: "z", mod: true }], enabled: () => !sim && undo.length > 0 }),
    act("redo", "Ripeti", "Ripeti", ICON.redo, () => travelBack(redo, undo), { keys: [{ key: "y", mod: true }, { key: "z", mod: true, shift: true }], enabled: () => !sim && redo.length > 0 }),
    act("duplicate", "Duplica", "Duplica la selezione", ICON.duplicate, duplicate, { keys: [{ key: "d", mod: true }], enabled: some }),
    act("delete", "Elimina", "Elimina la selezione", ICON.delete, () => edit(() => removeItems(doc, sel)), { keys: [{ key: "delete" }, { key: "backspace" }], enabled: some, danger: true }),
    act("select-all", "Seleziona tutto", "Seleziona tutto il foglio", ICON.selectAll, () => { setTool("select"); sel = new Set([...doc.points, ...doc.links].map((x) => x.id)); refresh(); }, { keys: [{ key: "a", mod: true }], enabled: any }),
    act("join", "Unisci", "Unisci aste e punti selezionati in un solo corpo rigido", JOIN, join, { keys: [{ key: "u" }], enabled: () => !sim && sel.size > 1 }),
    act("rotate", "Ruota", "Ruota di 90° (la selezione o tutto)", ICON.rotate90, () => transform((p) => ({ x: p.y, y: -p.x }), (a) => a - 90), { keys: [{ key: "r" }], enabled: any }),
    act("mirror-h", "Specchia ↔", "Specchia sinistra ↔ destra (la selezione o tutto)", ICON.mirrorH, () => transform((p) => ({ x: -p.x, y: p.y }), (a) => -a), { keys: [{ key: "h" }], enabled: any }),
    act("mirror-v", "Specchia ↕", "Specchia alto ↕ basso (la selezione o tutto)", ICON.mirrorV, () => transform((p) => ({ x: p.x, y: -p.y }), (a) => -a), { enabled: any }),
  ];
  const LAYOUT = [{ name: "Cronologia", ids: ["undo", "redo"] }, { name: "Modifica", ids: ["duplicate", "delete"] }, { name: "Selezione", ids: ["select-all", "join"] }, { name: "Trasforma", ids: ["rotate", "mirror-h", "mirror-v"] }];

  let toastTimer = 0;
  function toast(t: string) {
    const b = $("#toast");
    b.textContent = t; b.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => b.classList.remove("show"), 3200);
  }
  const fileName = (ext: string) => `${doc.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "meccanismo"}.${ext}`;
  const send = (ext: string, text: string, type: string) => void download(fileName(ext), text, type).catch((e: Error) => toast(`File non salvato: ${e.message}`));

  function save(copy = false) {
    const id = !copy && project.id ? project.id : newProjectId();
    try {
      if (copy) doc.name = `${doc.name} (copia)`;
      saveProject(id, doc);
      project = { id, dirty: false };
      saveDraft({ id, dirty: false, doc });
      toast(persistent ? "Progetto salvato in questo browser" : "Salvato solo finché la pagina resta aperta: esporta il file per conservarlo");
    } catch { toast("Memoria del browser piena: esporta il file per non perdere il lavoro"); }
    refresh();
  }
  function showProjects() {
    $("#store-label").textContent = persistent ? "Salvati in questo browser, solo su questo dispositivo: esporta il file per averli altrove."
      : "Qui il browser non conserva i dati: i progetti si perdono chiudendo la pagina. Esporta il file per tenerli.";
    const list = listProjects();
    $("#projects-list").replaceChildren(...(list.length ? list.map((p) => {
      const li = el("li", { className: p.id === project.id ? "current" : "" });
      const openB = el("button", { className: "project-open" }, el("div", { className: "project-name", textContent: p.name }), el("div", { className: "project-meta", textContent: new Date(p.updatedAt).toLocaleString("it-IT") }));
      openB.onclick = () => { try { open(loadProject(p.id), p.id); $("#projects-dialog").hidden = true; } catch (e) { toast(`Progetto non aperto: ${(e as Error).message}`); } };
      const rm = button("Elimina", () => {
        if (rm.dataset.sure) { deleteProject(p.id); if (project.id === p.id) project = { id: null, dirty: true }; showProjects(); refresh(); }
        else { rm.dataset.sure = "1"; rm.textContent = "Elimina per sempre?"; }
      }, "danger");
      li.append(openB, el("div", { className: "project-actions" }, rm));
      return li;
    }) : [el("li", { className: "empty", textContent: "Nessun progetto salvato." })]));
    $("#projects-dialog").hidden = false;
  }
  function showManual(file = "README.md", anchor = "") {
    const text = file === "calcoli.md" ? calcoliText : readmeText;
    $("#manual-tabs").replaceChildren(...MANUAL_PARTS.map((p) => { const b = button(p.title, () => showManual(p.file)); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(p.file === file)); return b; }));
    const box = $("#manual");
    box.innerHTML = renderManual(text);
    $("#manual-dialog").hidden = false;
    box.scrollTop = 0;
    if (anchor) box.querySelector(`[id="${CSS.escape(anchor)}"]`)?.scrollIntoView();
  }
  function exportSvg() {
    const pts: Pt[] = [...doc.points, ...traces().flatMap((t) => t.points)], s = sample(), pos = posAt(s), b = bounds([...pts, ...doc.points.map((p) => pos(p.id))]);
    if (!b) return;
    const m = 50 / view.k, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m;
    // il file non ha il foglio di stile: si scrivono i colori effettivi del tema chiaro
    const colors: Record<string, string> = { "--ink": "#1d2430", "--text": "#1d2430", "--muted": "#5a6577", "--sheet": "#ffffff", "--accent": "#2563eb", "--accent-soft": "#dbe6fd", "--body": "#e8edf6",
      "--s1": "#257de0", "--s2": "#f47230", "--s3": "#00b894", "--s4": "#f2a600", "--s5": "#ee7fac", "--s6": "#008a17", "--s7": "#6a4ce2", "--s8": "#ec4647" };
    const plain = (t: string) => t.replace(/var\((--[\w-]+)\)/g, (_, v: string) => colors[v] ?? "#000000");
    const css = [...document.styleSheets].flatMap((x) => { try { return [...x.cssRules]; } catch { return []; } }).map((r) => r.cssText).filter((t) => /^\.m-/.test(t)).join("\n");
    send("svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm" viewBox="${b.x0 - m} ${-b.y1 - m} ${w} ${h}"><style>${plain(css)}</style>${plain(mechanism(s, true))}</svg>\n`, "image/svg+xml");
  }
  const actions: Record<string, () => void> = {
    "mode-draw": () => setMode(false), "mode-sim": () => setMode(true),
    "zoom-in": () => zoomAt(1.25), "zoom-out": () => zoomAt(0.8), "zoom-reset": () => zoomAt(2 / view.k), "fit": fit,
    "issues": () => { const p = $("#issues-panel"); p.hidden = !p.hidden; $("#status").setAttribute("aria-expanded", String(!p.hidden)); },
    "play": () => { playing = !playing; refresh(); }, "restart": () => { time = 0; render(); },
    "new": () => { open(emptyDoc(), null); toast("Foglio vuoto (Ctrl+Z per tornare indietro)"); },
    "projects": showProjects, "save": () => save(), "save-copy": () => save(true),
    "import": () => $<HTMLInputElement>("#file-input").click(),
    "export": () => send("motiontrack", JSON.stringify(doc, null, 1), "application/json"),
    "export-svg": exportSvg,
    "export-csv": () => { if (cycle) send("csv", csv(doc, cycle), "text/csv"); else toast("Prima completa il meccanismo: i dati vengono dalla simulazione"); },
    "manual": () => showManual(),
    "close-dialog": closeDialogs,
  };
  function closeDialogs() { for (const o of document.querySelectorAll<HTMLElement>(".overlay")) o.hidden = true; }
  function runCommand(id: string) {
    const c = commands.find((x) => x.id === id);
    if (c) { if (canRun(c, undefined)) c.run(); } else actions[id]?.();
  }
  document.addEventListener("click", (e) => {
    const t = e.target as Element, b = t.closest<HTMLElement>("[data-act]");
    for (const d of document.querySelectorAll<HTMLDetailsElement>("details.menu[open]")) if (!d.contains(t) || (b && d.id === "file-menu")) d.open = false;
    if (t.classList.contains("overlay")) closeDialogs();
    const r = t.closest<HTMLElement>("[data-rail]");
    if (r) { rail = r.dataset.rail as typeof rail; renderPalette(); refresh(); }
    const m = t.closest<HTMLElement>("[data-manual-anchor]");
    if (m) { e.preventDefault(); const cur = document.querySelector("#manual-tabs [aria-selected=true]")?.textContent; showManual(m.dataset.manualPart || MANUAL_PARTS.find((p) => p.title === cur)?.file, m.dataset.manualAnchor); }
    if (b) runCommand(b.dataset.act!);
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (e.key === "Escape") {
      const openDialog = [...document.querySelectorAll<HTMLElement>(".overlay")].some((o) => !o.hidden);
      if (openDialog) closeDialogs(); else if (pending) { pending = null; render(); } else { setTool("select"); sel.clear(); refresh(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
    if (t.matches("input:not([type=range]):not([type=checkbox]), select, textarea") || [...document.querySelectorAll<HTMLElement>(".overlay")].some((o) => !o.hidden)) return;
    if (e.key === " ") {
      if (sim) { e.preventDefault(); if (!e.repeat) runCommand("play"); } else if (!t.matches("button, summary")) { e.preventDefault(); space = true; }
      return;
    }
    if (sim && cycle && (e.key === "ArrowRight" || e.key === "ArrowLeft") && !t.matches("input")) {
      e.preventDefault(); playing = false;
      time = (time + (e.key === "ArrowRight" ? 1 : -1) * cycle.period / (cycle.samples.length - 1) + cycle.period) % cycle.period;
      refresh();
      return;
    }
    const c = commandForKey(commands, e);
    if (c) { e.preventDefault(); if (canRun(c, undefined)) c.run(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === "f") { fit(); return; }
    const k = TOOLS.find((x) => x.key === e.key.toLowerCase());
    if (k && !sim) { setTool(k.id); refresh(); }
  });
  document.addEventListener("keyup", (e) => { if (e.key === " ") space = false; });

  $<HTMLInputElement>("#file-input").onchange = async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = "";
    if (!f) return;
    try { open(parseDoc(await f.text()), null, true); } catch (err) { toast(`File non aperto: ${(err as Error).message}`); }
  };
  const examples = $<HTMLSelectElement>("#examples");
  examples.append(...EXAMPLES.map((x) => el("option", { value: x.id, textContent: x.name })));
  examples.onchange = () => {
    const x = EXAMPLES.find((y) => y.id === examples.value);
    examples.value = "";
    if (x) { open(x.build(), null); toast("Esempio caricato (Ctrl+Z per tornare indietro)"); }
  };

  // --- avvio ------------------------------------------------------------------------------
  $("#app-version").textContent = `v${__APP_VERSION__}`;
  $("#cmdbar").innerHTML = barHtml(commands, LAYOUT);
  for (const [id, icon] of [["zoom-out", ICON.zoomOut], ["zoom-in", ICON.zoomIn], ["fit", ICON.fit]] as const) $(`#view-tools [data-act="${id}"]`).innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>`;
  const labels: [keyof typeof opts, string][] = [["grid", "Griglia"], ["snap", "Aggancio alla griglia (Alt lo sospende)"], ["traces", "Traiettorie"], ["names", "Nomi dei punti"], ["lengths", "Lunghezze delle aste"], ["vectors", "Vettori velocità in Simula"]];
  $("#view-filter-body").append(...labels.map(([k, t]) => check(t, opts[k], (v) => { opts[k] = v; refresh(); })));
  const d = loadDraft();
  if (d?.doc.points.length) { doc = d.doc; project = { id: d.id, dirty: d.dirty }; } else doc = EXAMPLES[0]!.build();
  recompute();
  renderPalette();
  refresh();
  fit();
  let lastW = canvas.clientWidth;
  new ResizeObserver(() => { if (sim) drawGraph(); if (Math.abs(canvas.clientWidth - lastW) > 1) { lastW = canvas.clientWidth; fit(); } else render(); }).observe(stage);
  requestAnimationFrame((t) => { last = t; frame(t); });
  document.body.dataset.ready = "1";
}
