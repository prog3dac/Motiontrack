/** Tabella dei tratti, accanto al grafico nella finestra Tratti: una riga per tratto, sempre tutte in vista; il resto sta nelle impostazioni. Nel pannello a destra resta il riassunto. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { type CamView, el, parseNum, show, keepOpen } from "./shared";
import { type PlanUnits, unitsOf } from "./plans";
import { withSteps } from "../steps";
import { compile, type Planned } from "../../model/plan";
import { addRow, at, blend, type Copied, copyRows, type Env, envOf, freeArrival, inSeg, proposeCopy, removeRow, rest, type Row, type RowLaw, setRowArrival, setRowEnd, setRowLaw, setRowSpeed, setRowTime, setSpace, setTurn, settleTable, type Solved, tableCam, type TablePlan } from "../../model/table";
import { camOf, cylinderOf, type MAxis, type MCam } from "../../model/doc";
import { camAngle, camMotion, camParts, pressLimit } from "../../sim/cam";
import { camPeriod, type Lane } from "../../sim/lanes";
import { fullScrew, type MScrew } from "../../model/screw";
import { camTurn } from "../../sim/turn";
import { dropPoint, type Geo, geoOf, insertPoint, spotName, type Route } from "../../model/route";
import { editRoute, fastCorners, overrun } from "../../sim/route";
import type { Ctx } from "./ctx";

const NAMES: [RowLaw, string][] = [["cycloidal", "Cicloidale"], ["poly5", "Polinomiale 3-4-5"], ["modtrap", "Trapezia modif."], ["modsine", "Seno modif."], ["harmonic", "Armonica"], ["trapezoid", "Trapezia"], ["ramp", "Rampa"]];
const gearOf = (s: MScrew) => fullScrew(s, 0);
type Cmd = (p: TablePlan, m: Solved, e: Env) => void;
/** elemento di cui si mostra la tabella: `kt`, `kv` e `ka` portano durate, velocità e accelerazioni nelle unità del pannello, `ks` le durate in secondi */
interface Sheet { id: string; plan: TablePlan; what: string; pos: string; mark: string; vel: string; acc: string; kt: number; kv: number; ka: number; ks: number; deg: boolean; /** camma lineare: le durate sono mm della piastra e le velocità pendenze */ line?: true; /** decimali delle velocità */ dv: number; turns: boolean; axis?: MAxis; cam?: { c: MCam; m: CamView }; /** giro della camma a cui ci si può riferire, s */ ref: number | null; /** traiettoria: la forma */ route?: Route; put: (fn: (p: TablePlan) => void) => void }

export function tablePanels(ctx: Ctx) {
  const chosen = new Map<string, number>(), seen = new Map<string, Map<string, string>>();
  let more = false, facts = true, copy: { id: string; a: number; b: number; back: boolean } | null = null;
  /** ultima modifica: la curva e i valori di prima restano in vista finché non se ne fa un'altra */
  let last: { id: string; after: string; was: Solved; vals: Map<string, string>; mine: string; rows: number; form: string; line: boolean } | null = null;
  /** durata di un tratto, con la sua unità */
  const span = (s: Sheet, t: number) => (s.line ? `${show(t, 1)} mm` : s.deg ? `${show(t * s.kt, 1)}°` : `${show(t * s.kt)} s`);
  const form = (p: TablePlan) => `${p.space}${p.ends}${p.turn}`, near = (v: number) => Math.abs(v) < 1e-7;
  const envFor = (s: Sheet, sel = 0): Env => envOf(s.plan, { sel, turns: s.turns, ...(s.route && !s.route.open ? { lap: true } : {}), v: (v) => `${show(v * s.kv, s.dv)} ${s.vel}`, t: (t) => span(s, t), p: (p) => `${show(p, 1)}${s.mark}` });

  /** esegue un comando e rifà la legge; se non si può dice perché e non cambia niente */
  function run(s: Sheet, fn: Cmd, mine = "") {
    const was = settleTable(structuredClone(s.plan), envFor(s)), vals = seen.get(s.id) ?? new Map(), rows = s.plan.rows.length, old = form(s.plan), e = envFor(s, chosen.get(s.id) ?? 0);
    let after = "", no = false;
    ctx.edit(() => {
      try { s.put((p) => { fn(p, settleTable(p, e), e); settleTable(p, e); after = JSON.stringify(p); }); } catch (x) { if (typeof x !== "string") throw x; if (x) ctx.toast(x); no = true; return false; }
      chosen.set(s.id, Math.max(0, e.sel));
      last = { id: s.id, after, was, vals, mine, rows, form: old, line: !!s.line };
    });
    if (!no && e.said) ctx.toast(e.said);
  }
  /** scrive la legge ricavata; chi non può lancia il motivo */
  function write(x: Planned, u: PlanUnits, e: () => Env) { const law = compile(x.plan!, u.unit, e().v); if (typeof law === "string") throw law; x.law = law; }

  /** tabella di un motore, di un attuatore o di un movimento voluto */
  function planSheet(id: string, get: () => Planned, u: PlanUnits, what: string): Sheet {
    const { route } = get() as Planned & { route?: Route }, plan = get().plan as TablePlan, turn = plan.turn, own = ctx.doc.slides.find((s) => s.id === id)?.axis ?? cylinderOf(ctx.doc, id)?.axis;
    const s: Sheet = { id, plan, what, pos: u.unit, mark: u.unit === "°" ? "°" : " mm", vel: u.speed[0], acc: u.acc[0], kt: turn ? 360 / turn : 1, kv: 1 / u.speed[1], ka: 1 / u.acc[1], ks: 1, dv: 1, deg: !!turn, turns: u.unit === "°", ...(own ? { axis: own } : {}), ref: camTurn(ctx.doc), ...(route ? { route } : {}),
      put: (fn) => { const x = get(); fn(x.plan as TablePlan); write(x, u, () => envFor(s)); } };
    return s;
  }
  /** tabella di una camma: sempre in gradi, il tempo si ricava dal suo motore. Se è lineare, in mm di corsa della piastra */
  function camSheet(c: MCam, m: CamView): Sheet {
    const T = camPeriod(ctx.doc, c), k = T ? 360 / T : 1, mm = m.type === "slide" || !!c.mm, pos = mm ? "mm" : "°", line = !!c.linear;
    return { id: c.id, plan: c.plan!, what: c.name, pos, mark: mm ? " mm" : "°", vel: line ? `${pos}/mm` : T ? `${pos}/s` : mm ? "mm/°" : "°/°", acc: line ? `${pos}/mm²` : T ? (mm ? "m/s²" : "°/s²") : mm ? "mm/°²" : "°/°²", kt: 1, kv: k, ka: (k * k) / (T && mm ? 1000 : 1), ks: T ? T / 360 : 0, dv: T ? 1 : 3, deg: !line, ...(line ? { line } : {}), turns: false, cam: { c, m }, ref: null,
      put: (fn) => {
        let why: unknown = null;
        const done = ctx.camEdit(c.id, (x) => { try { fn(x.plan!); const law = tableCam(x.plan!); if (typeof law === "string") throw law; x.law = law; } catch (e) { why = e; return false; } });
        if (why !== null) throw why;
        if (!done) throw "";
      } };
  }
  /** tabella della corsia scelta nella finestra Tratti; niente se la legge è scritta in un altro modo */
  function laneTable(l: Lane): Node[] | null {
    if (l.fixed || l.plan?.type !== "table") return null;
    const cam = camOf(ctx.doc, l.id), m = cam && camMotion(ctx.doc, cam);
    if (cam) return m ? panel(camSheet(cam, m)) : null;
    const get = (): Planned => ctx.doc.motions.find((x) => x.id === l.id) ?? ctx.doc.motors.find((x) => x.id === l.id) ?? ctx.doc.slides.find((x) => x.id === l.id)?.axis ?? cylinderOf(ctx.doc, l.id)!.axis!, motor = l.kind === "motor";
    return panel(planSheet(l.id, get, unitsOf(l.unit, motor), l.name));
  }
  /** nel pannello a destra: la legge in piccolo e il pulsante che apre la tabella. Se è già aperta, solo dov'è */
  function side(s: Sheet): Node[] {
    const p = structuredClone(s.plan);
    let m: Solved;
    try { m = settleTable(p, envFor(s)); } catch (x) { return [ctx.note(String(x))]; }
    const lo = Math.min(...m.seg.map((g) => Math.min(g.s0, g.s0 + g.h))), hi = Math.max(...m.seg.map((g) => Math.max(g.s0, g.s0 + g.h))), n = p.rows.length, open = ctx.button("Apri la tabella…", () => ctx.openLaws(s.id));
    const box = el("div", { className: "tt tt-side" }, chart(s, m, (i) => { chosen.set(s.id, i); ctx.openLaws(s.id); }),
      el("p", { className: "panel-note", textContent: `${n === 1 ? "Un tratto" : `${n} tratti`}, da ${show(lo, 1)} a ${show(hi, 1)}${s.mark}, ${s.line ? `su ${show(m.T, 1)} mm di piastra` : s.deg ? `in 360°${s.ks ? ` · ${show(m.T * s.ks)} s` : ""}` : `in ${show(m.T)} s`}.` }), el("div", { className: "actions" }, open), el("p", { className: "panel-note tt-here", textContent: "La tabella è nella finestra Tratti, accanto al grafico." }));
    box.dataset.id = s.id;
    return [box];
  }
  const tableFields = (id: string, get: () => Planned, u: PlanUnits, what: string): Node[] => side(planSheet(id, get, u, what));
  const camPlan = (c: MCam, m: CamView): Node[] => side(camSheet(c, m));

  function panel(s: Sheet): Node[] {
    const p = structuredClone(s.plan), e = envFor(s);
    let m: Solved;
    try { m = settleTable(p, e); } catch (x) { return [ctx.note(String(x))]; }
    const n = p.rows.length, sel = Math.min(chosen.get(s.id) ?? Math.max(0, p.rows.findIndex((x) => x.k === "r")), n - 1);
    chosen.set(s.id, sel);
    if (last && (last.id !== s.id || last.after !== JSON.stringify(s.plan))) last = null;
    if (copy && copy.id !== s.id) copy = null;
    const body = el("div", { className: "tt" }), strip = factsOf(s, p, m);
    /** sceglie un tratto senza rifare il pannello, così il campo attivo resta */
    const pick = (i: number, mine = true) => { if (mine && chosen.get(s.id) !== i) { chosen.set(s.id, i); ctx.markRow(s.id, i, true); } body.querySelectorAll<HTMLElement>(".tt-row").forEach((r) => r.classList.toggle("on", Number(r.dataset.row) === i)); strip.show(i); };
    const grid = rows(s, p, m, pick);
    grid.addEventListener("pointerover", (x) => { const r = (x.target as Element).closest<HTMLElement>(".tt-row"); strip.show(r ? Number(r.dataset.row) : chosen.get(s.id)!); });
    grid.addEventListener("pointerleave", () => strip.show(chosen.get(s.id)!));
    const open = ctx.button("Copia…", () => { copy = copy ? null : start(s, p, m, e, !s.turns); ctx.refresh(); });
    open.title = "Ripete uno o più tratti, uguali o al contrario"; open.setAttribute("aria-expanded", String(!!copy));
    const add = ctx.button("Aggiungi tratto", () => run(s, (d, q, v) => addRow(d, q, v, chosen.get(s.id)!)));
    add.title = "Dopo il tratto scelto";
    body.append(el("h3", { textContent: s.cam ? `Camma ${s.what}` : s.axis ? `Attuatore ${s.what}` : s.what }), el("div", { className: "actions tt-bar" }, add, open), ...(copy ? [copyBox(s, p, m)] : []), grid, ...warnings(s, p, m), strip.node, ...(s.route ? [pointsBox(s)] : []), settings(s, p, m));
    pick(sel, false);
    ctx.markRow(s.id, sel, false);
    return [body];
  }

  // --- righe -----------------------------------------------------------------------------------
  function rows(s: Sheet, p: TablePlan, m: Solved, pick: (i: number) => void): HTMLElement {
    const ends = !!p.deg || !!p.turn || !!p.ends, vals = new Map<string, string>(), n = p.rows.length, head = (a: string, b: string) => el("span", {}, a, el("br"), b);
    const box = el("div", { className: "tt-rows" }, el("div", { className: "tt-head" }, el("span"), el("span", { textContent: "Legge" }), head(s.line ? "Pendenza" : "Velocità", s.vel), head(ends ? "Fino a" : s.line ? "Lunghezza" : "Durata", s.line ? "mm piastra" : s.deg ? "gradi" : "secondi"), head(p.space ? "Spazio" : s.line ? "Alzata" : "Arriva a", s.pos), el("span")));
    const moved = (key: string, v: string) => !!last && last.rows === n && last.form === form(p) && key !== last.mine && last.vals.has(key) && last.vals.get(key) !== v;
    /** campo di una riga; vuoto toglie il valore scritto, se `clear` lo permette */
    const cell = (key: string, i: number, value: number, dec: number, name: string, o: { calc?: string; step: number; test?: (v: number) => boolean; apply: (v: number, p: TablePlan, m: Solved, e: Env) => void; clear?: Cmd; text?: (t: string) => number | null }) => {
      const id = `${key}-${i}`, t = show(value, dec), x = el("input", { type: "text", inputMode: "decimal", value: t, className: `${o.calc ? "calc" : ""}${moved(id, t) ? " moved" : ""}` });
      vals.set(id, t);
      x.setAttribute("aria-label", `${name}, tratto ${i + 1}: ${s.what}`); x.dataset.tt = `${s.id} ${id}`;
      if (o.calc) x.title = o.calc;
      x.onfocus = () => { pick(i); x.select(); };
      x.onchange = () => {
        const raw = x.value.trim(), v = o.text?.(raw) ?? parseNum(raw);
        if (!raw && o.clear) { run(s, o.clear, id); return; }
        if (!Number.isFinite(v) || (o.test && !o.test(v))) { x.classList.add("invalid"); ctx.toast("Valore non valido"); return; }
        run(s, (d, q, e) => o.apply(v, d, q, e), id);
      };
      x.onkeydown = (k) => { if (k.key === "Enter" || k.key === "Tab") { k.preventDefault(); next(x, k.key === "Enter", k.shiftKey ? -1 : 1); } };
      return withSteps(x, { exact: value, step: o.step, ...(o.test ? { test: o.test } : {}), limit: ctx.atLimit });
    };
    const own = "Ricavato: scrivi qui per imporlo", part = s.cam && camParts(s.cam.c, s.cam.m, m.seg.map((g) => g.t0 + g.T)), top = s.cam && pressLimit(s.cam.m);
    p.rows.forEach((x, i) => {
      const g = m.seg[i]!, wrote = (!!s.line && g.close) || (x.k === "c" ? x.w!.includes("h") && !g.close : x.s !== undefined || x.h !== undefined), V = (v: number) => { const x = v * s.kv; return show(Math.abs(x) < 10 ? x : Math.round(x), Math.min(2, s.dv)); }, out: Node[] = [];
      const law = el("select", {}, el("option", { value: "stop", textContent: "Sosta" }), el("option", { value: "const", textContent: "Costante" }), Object.assign(el("optgroup", {}, ...NAMES.map(([v, t]) => el("option", { value: v, textContent: t }))), { label: "Legge di moto" }));
      law.value = x.k === "s" ? "stop" : x.k === "c" ? "const" : x.law!;
      law.setAttribute("aria-label", `Legge, tratto ${i + 1}: ${s.what}`);
      law.onfocus = () => pick(i);
      law.onchange = () => run(s, (d, q, e) => setRowLaw(d, q, e, i, law.value as RowLaw | "stop" | "const"));
      const fast = x.k === "c" ? cell("v", i, x.v! * s.kv, s.dv, s.line ? "Pendenza" : "Velocità", { ...(g.autoV ? { calc: own } : {}), step: s.dv > 1 ? 0.01 : Math.abs(x.v! * s.kv) < 10 ? 0.1 : 1, apply: (v, d, q, e) => setRowSpeed(d, q, e, i, v / s.kv) })
        : el("span", { className: "tt-read", textContent: x.k === "s" ? "ferma" : g.move ? (near(g.h) ? "ferma" : `max ${V(g.top)}`) : `${V(g.v0)}→${V(g.v1)}`, title: x.k === "r" && !s.line ? `Accelerazione massima ${show(g.acc * s.ka, 2)} ${s.acc}` : "" });
      const time = g.rest ? el("span", { className: "tt-read", textContent: "360" }) : cell("t", i, (ends ? g.t0 + g.T : g.T) * s.kt, s.deg || s.line ? 1 : 3, ends ? "Fine" : s.line ? "Lunghezza" : "Durata", { ...(g.autoT ? { calc: own } : {}), step: s.deg || s.line ? 1 : 0.05, test: (v) => v > 0, apply: (v, d, q, e) => (ends ? setRowEnd(d, q, e, i, v / s.kt) : setRowTime(d, q, i, v / s.kt)) });
      const to = x.k === "s" ? el("span", { className: "tt-read", textContent: p.space ? "" : show(g.s0, 1) }) : cell("to", i, p.space ? g.h : g.s0 + g.h, 1, p.space ? "Spazio" : s.line ? "Alzata" : "Arrivo", { ...(wrote ? {} : { calc: g.close ? "Il ciclo finisce qui: se scrivi un altro arrivo aggiungo il ritorno" : own }), step: 1, clear: (d) => freeArrival(d, i),
        text: (t) => s.route && /^p\d+$/i.test(t) ? spotOf(s.route, t, g.s0, !!p.space) : (s.axis?.stroke && /^-?[\d.,]+\s*%$/.test(t) ? (parseNum(t.replace("%", "")) / 100) * s.axis.stroke : null), apply: (v, d, q, e) => setRowArrival(d, q, e, i, v, !!d.space) });
      if (s.route && x.k !== "s") { const k = named(s.route, g.s0 + g.h); if (k) to.dataset.at = k; to.title = "Millimetri lungo il percorso. Puoi scrivere anche il nome di un punto, per esempio P1"; }
      const rm = ctx.button("×", () => run(s, (d, q, e) => removeRow(d, q, e, i)));
      rm.title = "Togli il tratto"; rm.setAttribute("aria-label", `Togli il tratto ${i + 1}: ${s.what}`); rm.disabled = n < 2;
      const row = el("div", { className: `tt-row ${x.k}${copy && i >= copy.a && i <= copy.b ? " copied" : ""}` }, el("span", { className: "tt-n", textContent: String(i + 1) }), law, fast, time, to, rm);
      row.dataset.row = String(i);
      row.onpointerdown = (k) => { if (!(k.target as Element).closest("input, select, button")) pick(i); };
      out.push(row);
      if (g.link) out.push(el("div", { className: "tt-sub" }, `Tra ${i + 1} e ${i + 2} passa a `, cell("ve", i, g.v1 * s.kv, s.dv, s.line ? "Pendenza di passaggio" : "Velocità di passaggio", { ...(x.ve === "auto" ? { calc: `Ricavata: 0 ${s.line ? "è una sosta" : "si ferma"}, vuoto si ricava` } : {}), step: s.dv > 1 ? 0.01 : 1, clear: (d, q, e) => setRowSpeed(d, q, e, i), apply: (v, d, q, e) => setRowSpeed(d, q, e, i, v / s.kv) }), ` ${s.vel}`));
      if (g.off !== undefined) out.push(el("div", { className: "tt-sub bad" }, `${s.line ? "Alzata, lunghezza e pendenza" : `Arrivo, ${s.deg ? "gradi" : "durata"} e velocità`} non vanno d'accordo: la ${s.line ? "pendenza" : "velocità"} va a ${V(g.off)} ${s.vel}. `, ctx.button("Correggi", () => run(s, (d) => freeArrival(d, d.rows[i - 1]?.k === "c" && d.rows[i - 1]!.w!.includes("h") ? i - 1 : i)), "link")));
      const q = part?.[i];
      if (q && (q.press > top! || q.radius < 0)) out.push(el("div", { className: "tt-sub bad", textContent: [...(q.press > top! ? [`Angolo di pressione ${show(q.press, 1)}°, oltre ${top}°`] : []), ...(q.radius < 0 ? ["sottotaglio"] : [])].join(" e ").replace(/^./, (c) => c.toUpperCase()) + (s.line ? `: allunga il tratto${q.radius < 0 ? ", riduci l'alzata o il raggio del rullo" : " o riduci l'alzata"}.` : ": allunga il tratto, riduci l'alzata o aumenta il raggio base.") }));
      box.append(...out);
    });
    seen.set(s.id, vals);
    return box;
  }
  /** conferma il campo e passa al successivo. La modifica rifà il pannello, quindi si ritrova dal nome */
  function next(x: HTMLInputElement, down: boolean, dir: 1 | -1) {
    const all = () => [...document.querySelectorAll<HTMLInputElement>("[data-tt]")], key = x.dataset.tt!, [col] = key.split(" ")[1]!.split("-"), same = (k: HTMLInputElement) => !down || k.dataset.tt!.split(" ")[1]!.startsWith(`${col}-`);
    const list = all().filter(same), to = list[list.indexOf(x) + dir]?.dataset.tt, many = document.querySelectorAll(".tt-row").length;
    x.blur();
    all().find((k) => k.dataset.tt === (to && document.querySelectorAll(".tt-row").length === many ? to : key))?.focus();
  }

  // --- grafico ---------------------------------------------------------------------------------
  /** posizione e velocità in piccolo, con i tratti numerati: un clic apre la tabella su quel tratto */
  function chart(s: Sheet, m: Solved, pick: (i: number) => void): HTMLElement {
    const N = 360, pts = Array.from({ length: N + 1 }, (_, i) => at(m, (m.T * i) / N)), heights = [60, 44], H = 110;
    let y0 = 0, body = "";
    const X = (t: number) => ((t / m.T) * N).toFixed(2);
    heights.forEach((h, j) => {
      const limit = j ? undefined : s.axis?.stroke, all = pts.map((q) => q[j as 0 | 1]), hi0 = Math.max(0, ...all), lo = Math.min(0, ...all), hi = limit && hi0 > 0 ? Math.max(hi0, limit) : hi0, y = (v: number) => (y0 + h - 2 - ((v - lo) / (hi - lo || 1)) * (h - 4)).toFixed(2);
      body += `<line class="edge" x1="0" x2="${N}" y1="${y(0)}" y2="${y(0)}"/>${limit ? `<line class="tt-limit" x1="0" x2="${N}" y1="${y(limit)}" y2="${y(limit)}"/>` : ""}<path class="curve ${j ? "second" : ""}" d="${pts.map((q, i) => `${i ? "L" : "M"}${i} ${y(q[j as 0 | 1])}`).join("")}"/>`;
      y0 += h + 6;
    });
    const node = el("div", { className: "tt-chart" }), cam = s.cam ? `<line class="now" x1="${X(s.cam.c.phase)}" x2="${X(s.cam.c.phase)}" y1="0" y2="${H}"/>` : "";
    node.innerHTML = `<div class="tt-strip"></div><svg class="cam-chart" style="height:${H}px" viewBox="0 0 ${N} ${H}" preserveAspectRatio="none" role="img" aria-label="${s.line ? "Alzata e pendenza lungo la piastra" : "Posizione e velocità lungo il ciclo"}">${body}${cam}</svg><p class="plan-key"><span class="first">${s.line ? "alzata" : "posizione"}, ${s.pos}</span><span class="second">${s.line ? "pendenza" : "velocità"}, ${s.vel}</span></p>`;
    m.seg.forEach((g, i) => { const b = ctx.button(String(i + 1), () => pick(i), g.k); b.style.width = `${(100 * g.T) / m.T}%`; b.title = `${i + 1}. ${g.k === "s" ? "Sosta" : g.k === "c" ? "Costante" : g.move ? "Movimento" : "Raccordo"}`; b.tabIndex = -1; node.firstElementChild!.append(b); });
    return node;
  }

  // --- dati ricavati ---------------------------------------------------------------------------
  /** una colonna per il tratto scelto, o sotto il puntatore, e una per tutto il ciclo */
  function factsOf(s: Sheet, _p: TablePlan, m: Solved) {
    const geo = s.route && geoOf(s.route), L: Partial<MAxis> = s.axis ?? {}, parts = s.cam && camParts(s.cam.c, s.cam.m, m.seg.map((g) => g.t0 + g.T)), lim = s.cam && pressLimit(s.cam.m), node = el("details", { className: "tt-facts", open: facts }, el("summary", { textContent: "Dati ricavati" })), slot = el("div");
    keepOpen(node, (on) => { facts = on; });
    node.append(slot);
    const sum = (t0: number, T: number) => { let road = 0, q = 0, side = 0, acc = 0; for (let i = 0; i < 300; i++) { const [x, v, b] = at(m, t0 + (T * (i + 0.5)) / 300), w = geo ? bendOf(geo, x) * v * v : 0, a = Math.hypot(b, w); side = Math.max(side, w); acc = Math.max(acc, a); road += (Math.abs(v) * T) / 300; q += (a * a) / 300; } return { T, road, side, all: acc, q: Math.sqrt(q) }; };
    const all = { ...sum(0, m.T), top: Math.max(...m.seg.map((g) => g.top)), acc: Math.max(...m.seg.map((g) => g.acc)) };
    if (geo) for (const g of m.seg) { const x = sum(g.t0, g.T); all.acc = Math.max(all.acc, x.all); all.side = Math.max(all.side, x.side); }
    let now = -1;
    const shown = (i: number) => {
      const g = m.seg[i];
      if (!g || i === now) return;
      now = i;
      const part = sum(g.t0, g.T), one = { ...part, top: g.top, acc: Math.max(g.acc, part.all) }, two = [one, all], R = (x: number) => (x === Infinity ? "–" : x < 0 ? "sottotaglio" : `${show(x, 1)} mm`), press = parts && Math.max(...parts.map((x) => x.press)), radius = parts && Math.min(...parts.map((x) => x.radius));
      const line = (name: string, f: (x: typeof one) => string, bad: (x: typeof one) => boolean = () => false) => el("tr", {}, el("th", { textContent: name }), ...two.map((x) => el("td", { textContent: f(x), className: bad(x) ? "warn" : "" })));
      const time = (x: typeof one) => (s.line ? span(s, x.T) : s.deg ? `${show(x.T * s.kt, 1)}°${s.ks ? ` · ${show(x.T * s.ks)} s` : ""}` : `${show(x.T)} s`);
      slot.replaceChildren(el("table", {}, el("tr", {}, el("th"), el("th", { textContent: `Tratto ${i + 1}` }), el("th", { textContent: s.line ? "Tutto" : "Ciclo" })), line(s.line ? "Lunghezza" : "Durata", time), line(s.line ? "Alzata percorsa" : "Strada", (x) => `${show(x.road, 1)}${s.mark}`), line(`${s.line ? "Pendenza" : "Velocità"} media, ${s.vel}`, (x) => show((x.road / x.T) * s.kv, s.dv)),
        line(`${s.line ? "Pendenza" : "Velocità"} max, ${s.vel}`, (x) => show(x.top * s.kv, s.dv), (x) => !!L.speed && x.top * s.kv > L.speed * 1.001), ...(L.screw ? [line("Motore, g/min", (x) => show((x.top * s.kv * 60 * gearOf(L.screw!).ratio) / gearOf(L.screw!).lead, 0), (x) => !!L.screw!.rpm && (x.top * s.kv * 60 * gearOf(L.screw!).ratio) / gearOf(L.screw!).lead > L.screw!.rpm * 1.001)] : []), ...(s.line ? [] : [line(`Accel. max, ${s.acc}`, (x) => show(x.acc * s.ka, 2), (x) => !!L.accel && x.acc * s.ka > L.accel * 1.001), line(`Accel. efficace, ${s.acc}`, (x) => show(x.q * s.ka, 2))]),
        ...(geo ? [line(`Accel. in curva, ${s.acc}`, (x) => show(x.side * s.ka, 2))] : []), ...(parts ? [el("tr", {}, el("th", { textContent: "Angolo di pressione" }), ...[parts[i]!.press, press!].map((x) => el("td", { textContent: `${show(x, 1)}°`, className: x > lim! ? "warn" : "" }))), el("tr", {}, el("th", { textContent: "Raggio min. profilo" }), ...[parts[i]!.radius, radius!].map((x) => el("td", { textContent: R(x), className: x < 0 ? "warn" : "" })))] : [])));
    };
    return { node, show: shown };
  }

  /** parte della legge che una camma lineare percorre in un ciclo, mm */
  function plateRange(s: Sheet): [number, number] | null {
    const c = ctx.cycle;
    if (!c || !s.cam) return null;
    const u = c.samples.map((x) => camAngle(ctx.doc, s.cam!.c, s.cam!.m, (id) => { const i = c.index.get(id)!; return { x: x.q[i]!, y: x.q[i + 1]! }; }));
    return [Math.min(...u), Math.max(...u)];
  }

  // --- avvisi ----------------------------------------------------------------------------------
  const listing = (w: number[]) => (w.length > 1 ? `nei tratti ${w.slice(0, -1).join(", ")} e ${w[w.length - 1]}` : `nel tratto ${w[0]}`);
  function warnings(s: Sheet, p: TablePlan, m: Solved): Node[] {
    const out: Node[] = [], n = m.seg.length, sel = chosen.get(s.id)!, g = m.seg[sel]!, some = p.rows.some((x) => x.k !== "s");
    if (!some) out.push(ctx.note("Qui è tutto fermo. Premi «Aggiungi tratto» oppure scegli una legge."));
    else if (g.move && near(g.h)) out.push(ctx.note(`Il tratto ${sel + 1} per ora resta fermo: scrivi ${p.space ? "quanto spazio fa" : s.line ? "a che alzata arriva" : "dove arriva"}.`));
    else out.push(ctx.note("I valori tratteggiati si ricavano. Scrivine uno per imporlo."));
    // nodi dove l'accelerazione salta
    const top = Math.max(...m.seg.map((x) => x.acc), 1e-12), bad = new Set<number>();
    let big = 0;
    // prima e dopo i tratti di una camma lineare non c'è pendenza
    if (s.line) for (const [q, a] of [[0, inSeg(m.seg[0]!, 0)[2]], [n - 1, inSeg(m.seg[n - 1]!, m.seg[n - 1]!.T)[2]]] as const) if (Math.abs(a) > top * 0.02) bad.add(q + 1);
    m.seg.forEach((x, i) => { const j = (i + 1) % n, d = s.line && !j ? 0 : Math.abs(inSeg(x, x.T)[2] - inSeg(m.seg[j]!, 0)[2]); if (d <= top * 0.02) return; big = Math.max(big, d); for (const q of [i, j]) if (p.rows[q]!.k === "r") bad.add(q + 1); });
    if (bad.size) out.push(ctx.note(`Scatti ${listing([...bad].sort((a, b) => a - b))}: l'accelerazione salta${s.line ? ", perché la pendenza cambia troppo in fretta" : ` di ${show(big * s.ka, 2)} ${s.acc}`}. Cicloidale e Seno modif. non ne hanno.`));
    if (s.route) out.push(...routeNotes(s, p));
    // tratti che la piastra non percorre
    const used = s.line && plateRange(s);
    if (used && (used[0] > 0.5 || used[1] < m.T - 0.5)) out.push(ctx.note(`In un ciclo la piastra percorre da ${show(Math.max(0, used[0]), 1)} a ${show(Math.min(m.T, used[1]), 1)} mm della legge, lunga ${show(m.T, 1)} mm: il resto non si usa.`));
    // in secondi il ciclo può non tornare con il giro della camma
    if (s.ref && !p.turn && !s.cam) {
      const q = m.T / s.ref, fits = (x: number) => Math.abs(x - Math.round(x)) < 1e-3 && Math.round(x) > 0, dt = s.ref - m.T;
      if (!fits(q) && !fits(1 / q)) {
        const list = p.rows.map((x, i) => ({ x, i })).filter((z) => z.x.k === "s").sort((a, b) => (dt > 0 ? b.i - a.i : b.x.d - a.x.d)), z = list[0], ok = z && z.x.d + dt > 0.005, w = `${show(Math.abs(dt))} s`;
        out.push(el("p", { className: "panel-note" }, `Il ciclo dura ${show(m.T)} s e la camma fa un giro in ${show(s.ref)} s: a ogni giro si sfasano. `, ...(ok || dt > 0 ? [ctx.button(ok ? `${dt > 0 ? "Allunga" : "Accorcia"} di ${w} la sosta ${z!.i + 1}` : `Aggiungi una sosta di ${w}`, () => run(s, (d) => { if (ok) d.rows[z!.i]!.d += dt; else d.rows.push(rest(dt)); }), "link")] : ["Per allinearli scegli 360° nelle impostazioni."])));
      }
    }
    return out;
  }

  // --- percorso di una traiettoria -------------------------------------------------------------
  /** nome del punto che sta a distanza `v`, se ce n'è uno */
  function named(r: Route, v: number): string { const g = geoOf(r), i = g.nodes.findIndex((n) => Math.abs(n - v) < 1e-4); return i >= 0 ? spotName(i) : !r.open && Math.abs(v - g.L) < 1e-4 ? "P0" : ""; }
  /** distanza di un punto scritto con il suo nome: il primo passaggio dopo `from` in un giro chiuso */
  function spotOf(r: Route, t: string, from: number, rel: boolean): number | null {
    const g = geoOf(r), n = g.nodes[Number(t.slice(1))];
    if (n === undefined) return null;
    const v = !r.open && !n ? g.L : n;
    return rel ? v - from : v;
  }
  const bendOf = (g: Geo, x: number) => { const q = g.at(x); return Math.hypot(q.kx, q.ky); };
  const change = (s: Sheet, fn: (r: Route) => (number | null)[] | void) => ctx.edit(() => { const why = editRoute(ctx.doc.motions.find((x) => x.id === s.id)!, fn); if (why) { ctx.toast(why); return false; } });
  const names = (l: number[]) => { const t = l.map(spotName); return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t[0]!; };
  function routeNotes(s: Sheet, p: TablePlan): Node[] {
    const r = s.route!, law = compile(p), g = geoOf(r), out: Node[] = [];
    if (typeof law === "string") return out;
    const fast = fastCorners(r, law), mid = fast.filter((x) => x.node), turn = r.r > 0 ? mid : [], far = overrun(r, law), bad = (...k: (Node | string)[]) => out.push(el("p", { className: "panel-note warn" }, ...k));
    if (mid.length > turn.length) bad(`${mid.length > 1 ? "Negli spigoli" : "Nello spigolo"} ${names(mid.map((x) => x.node))} si passa senza fermarsi, a ${show(Math.max(...mid.map((x) => x.v)), 0)} mm/s: c'è un urto. Fermati lì oppure `, ctx.button("arrotonda gli angoli", () => change(s, (q) => { q.r = 5; }), "link"), ".");
    else if (turn.length) bad(`In ${names(turn.map((x) => x.node))} si torna indietro: lì bisogna fermarsi.`);
    if (fast.some((x) => !x.node)) bad("In P0 il percorso ha uno spigolo e ci si passa in corsa. La partenza non si arrotonda: fermati lì, o sposta la partenza a metà di un lato.");
    const tight = [...g.radius].filter(([, v]) => v < r.r * 0.99);
    if (tight.length) out.push(ctx.note(`In ${names(tight.map(([i]) => i))} i lati sono corti: il raggio scende a ${show(Math.min(...tight.map(([, v]) => v)), 1)} mm.`));
    if (far) bad(`Si va ${show(far, 1)} mm oltre la fine del percorso, che è lungo ${show(g.L, 1)} mm.`);
    return out;
  }
  let shape = false;
  /** punti e forma del percorso: chiuso finché non serve, perché i punti si trascinano anche nel disegno */
  function pointsBox(s: Sheet): HTMLElement {
    const r = s.route!, g = geoOf(r), n = r.points.length, box = el("details", { className: "tt-points", open: shape }, el("summary", { textContent: `Percorso: ${n + 1} punti, ${show(g.L, 1)} mm` })), list = el("div", { className: "tt-pts" }, ...["", "X mm", "Y mm", "a mm", "", ""].map((t) => el("span", { textContent: t })));
    keepOpen(box, (on) => { shape = on; });
    [{ x: 0, y: 0 }, ...r.points].forEach((q, i) => {
      const cell = (c: "x" | "y") => {
        if (!i) return el("span", { className: "tt-read", textContent: "0" });
        const x = el("input", { type: "text", inputMode: "decimal", value: show(q[c], 1) });
        x.setAttribute("aria-label", `${c.toUpperCase()} del punto ${spotName(i)}: ${s.what}`);
        x.onchange = () => { const v = parseNum(x.value); if (!Number.isFinite(v)) { x.classList.add("invalid"); ctx.toast("Valore non valido"); return; } change(s, (z) => { z.points[i - 1]![c] = v; }); };
        x.onkeydown = (k) => { if (k.key === "Enter") x.blur(); };
        return withSteps(x, { exact: q[c], step: 1, limit: ctx.atLimit });
      };
      const aim = ctx.button("⌖", () => { ctx.pick = ctx.pick?.motion === s.id && ctx.pick.step === i - 1 ? null : { motion: s.id, step: i - 1 }; ctx.refresh(); }, ctx.pick?.motion === s.id && ctx.pick.step === i - 1 ? "on" : ""), rm = ctx.button("×", () => change(s, (z) => dropPoint(z, i)));
      aim.title = "Prendi la posizione dal foglio"; aim.setAttribute("aria-label", `Prendi dal foglio il punto ${spotName(i)}`);
      rm.title = "Togli il punto"; rm.setAttribute("aria-label", `Togli il punto ${spotName(i)}: ${s.what}`); rm.disabled = n < 2;
      list.append(el("strong", { textContent: spotName(i) }), cell("x"), cell("y"), el("span", { className: "tt-read", textContent: show(g.nodes[i]!, 1) }), ...(i ? [aim, rm] : [el("span"), el("span")]));
    });
    const add = ctx.button("Aggiungi punto", () => change(s, (z) => { const e = [...g.nodes, ...(z.open ? [] : [g.L])]; let k = 0; for (let i = 1; i < e.length - 1; i++) if (e[i + 1]! - e[i]! > e[k + 1]! - e[k]! + 1e-6) k = i; return insertPoint(z, (e[k]! + e[k + 1]!) / 2).keep; }));
    add.title = "A metà del lato più lungo";
    box.append(list, el("div", { className: "actions" }, add),
      ctx.choice("Percorso", r.curve ? "smooth" : "", [["", "Tratti dritti"], ["smooth", "Curva continua"]], () => {}, () => change(s, (z) => { if (z.curve) delete z.curve; else z.curve = true; })),
      ...(r.curve ? [] : [ctx.field("Raggio degli angoli", r.r, "mm", (v) => { change(s, (z) => { z.r = v; }); return false; }, (v) => v >= 0, `Raggio degli angoli: ${s.what}`, (f) => { f(); }, { step: 1 })]),
      ctx.choice("Dopo l'ultimo punto", r.open ? "open" : "", [["", "Si torna in P0"], ["open", "Ci si ferma e si torna indietro"]], () => {}, () => { change(s, (z) => { if (z.open) delete z.open; else z.open = true; }); ctx.toast("I tratti ripartono da una proposta: il percorso ha un'altra lunghezza. Ctrl+Z torna a prima"); }));
    return box;
  }

  // --- copia -----------------------------------------------------------------------------------
  const start = (s: Sheet, p: TablePlan, m: Solved, e: Env, back: boolean, whole = false) => { const [a, b] = proposeCopy(p, m, e, back, whole, chosen.get(s.id)!); return { id: s.id, a, b, back }; };
  /** prova la copia su un doppione e dice che cosa succederebbe */
  function tryCopy(s: Sheet, m: Solved): { ok: boolean; text: string; a: number; b: number } {
    const d = structuredClone(s.plan), e = envFor(s), c = copy!, list = (a: number, b: number) => (a === b ? `il tratto ${a + 1}` : `i tratti ${a + 1}–${b + 1}`);
    try {
      const o: Copied = copyRows(d, settleTable(d, e), e, c.a, c.b, c.back), q = settleTable(d, e), g = q.seg[o.at]!, z = q.seg[o.at + o.n - 1]!, t: string[] = [];
      t.push(`Ripete ${list(o.a, o.b)}${c.back ? " al contrario" : ""} dopo ${s.plan.rows[o.at - 1]!.k === "s" ? "la sosta" : "il tratto"} ${o.at}${o.cut ? `, al posto ${o.cut[0] === o.cut[1] ? `del tratto ${o.cut[0] + 1}` : `dei tratti ${o.cut[0] + 1}–${o.cut[1] + 1}`}` : ""}: va da ${e.p(g.s0)} a ${e.p(z.s0 + z.h)}.`);
      if (o.total !== undefined) t.push(o.total ? `${s.line ? "L'alzata finale" : "La corsa del ciclo"} diventa ${e.p(o.total)}.` : s.line ? "Alla fine l'alzata torna a zero." : "Il motore va avanti e indietro: la corsa del ciclo diventa 0°.");
      if (o.half) t.push("Il moto si ripete due volte in un giro: ogni tratto dura la metà dei gradi e va al doppio della velocità.");
      if (o.tight) t.push(`Servono ${e.t(o.tight[1])} ma ne restano ${e.t(o.tight[0])}: la copia si accorcia e va più veloce.`); else if (o.pay) t.push(`La sosta ${o.pay[0] + 1} si accorcia di ${e.t(o.pay[1])}.`); else if (o.rest) t.push(`Restano ${e.t(o.rest)} di sosta in fondo.`);
      if (!s.deg) t.push(`${s.line ? "La legge" : "Il ciclo"} passa da ${s.line ? `${show(m.T, 1)} a ${show(q.T, 1)} mm di piastra` : `${show(m.T)} a ${show(q.T)} s`}.`);
      return { ok: true, text: t.join(" "), a: o.a, b: o.b };
    } catch (x) { if (typeof x !== "string") throw x; return { ok: false, text: `${x}.`, a: c.a, b: c.b }; }
  }
  function copyBox(s: Sheet, p: TablePlan, m: Solved): HTMLElement {
    const n = p.rows.length, c = copy!, e = envFor(s);
    c.a = Math.min(c.a, n - 1); c.b = Math.max(c.a, Math.min(c.b, n - 1));
    const t = tryCopy(s, m);
    c.a = t.a; c.b = t.b;
    const plain = (fn: () => boolean | void) => { fn(); ctx.refresh(); }, nums = p.rows.map((_, i): [string, string] => [String(i), String(i + 1)]);
    const go = ctx.button("Copia", () => { const { a, b, back } = c; copy = null; run(s, (d, q, v) => { copyRows(d, q, v, a, b, back); }); }, "primary"), text = ctx.note(t.text);
    go.disabled = !t.ok; text.classList.toggle("warn", !t.ok); text.setAttribute("aria-live", "polite");
    return el("div", { className: "tt-copy" }, ctx.choice("Copia", c.back ? "back" : "", [["back", "Al contrario"], ["", "Uguale"]], (v) => { copy = start(s, p, m, e, v === "back", true); }, plain),
      ctx.choice("Dal tratto", String(c.a), nums, (v) => { c.a = Number(v); c.b = Math.max(c.a, c.b); }, plain), ctx.choice("al tratto", String(c.b), nums, (v) => { c.b = Number(v); c.a = Math.min(c.a, c.b); }, plain), text, el("div", { className: "actions" }, go, ctx.button("Chiudi", () => { copy = null; ctx.refresh(); })));
  }

  // --- impostazioni ----------------------------------------------------------------------------
  function settings(s: Sheet, p: TablePlan, m: Solved): HTMLElement {
    const box = el("details", { className: "tt-more", open: more }, el("summary", { textContent: "Impostazioni" })), cmd = (fn: Cmd) => (f: () => boolean | void) => { void f; run(s, fn); }, two = (label: string, on: boolean, a: string, b: string, fn: (on: boolean) => Cmd) => ctx.choice(label, on ? "1" : "", [["", a], ["1", b]], () => {}, cmd(fn(!on)));
    keepOpen(box, (on) => { more = on; });
    const rpm = s.cam || p.turn ? (s.cam ? s.ks * 360 : p.turn!) : 0;
    if (!s.cam && (s.ref || p.turn)) box.append(two("Riferimento", !!p.turn, "Secondi", "360° della camma", (on) => (d, q, e) => {
      if (!on) { setTurn(d, q); return; }
      setTurn(d, q, s.ref!);
      if (Math.abs(q.T / s.ref! - 1) > 1e-6) e.said = `Il ciclo passa da ${show(q.T)} a ${show(s.ref!)} s, come il giro della camma: le velocità cambiano in proporzione`;
    }));
    if (rpm) box.append(ctx.note(`Si lavora in gradi. Il tempo si ricava dal motore della camma: a ${show(60 / rpm, 2)} g/min un giro dura ${show(rpm)} s.`));
    else if (s.line) box.append(ctx.note("Si lavora in mm di corsa della piastra. Tempi e velocità dipendono da come si muove la piastra: si leggono nei Risultati."));
    else if (s.cam) box.append(ctx.note("Si lavora in gradi. Per avere anche tempi e velocità al secondo la camma deve girare a velocità costante."));
    if (!s.deg) box.append(two(s.line ? "Tratti scritti come" : "Tempi scritti come", !!p.ends, s.line ? "Lunghezza" : "Durata", s.line ? "Fino a" : "Istante di fine", (on) => (d) => { if (on) d.ends = true; else delete d.ends; }));
    if (!s.cam && !s.turns) box.append(two("Posizioni scritte come", !!p.space, "Arrivo", "Spazio", (on) => (d, q) => setSpace(d, q, on)));
    if (s.turns) box.append(ctx.field("Corsa del ciclo", p.total, "°", (v) => { run(s, (d) => { const t = Math.round(v / 360) * 360; if (!t && v) throw "La corsa è un numero intero di giri, per esempio 360°"; d.total = t; }); return false; }, Number.isFinite, `Corsa del ciclo: ${s.what}`, (f) => { f(); }, { step: 360 }));
    if (!s.deg && !s.line) {
      const most = Math.max(...m.seg.map((g) => g.acc));
      box.append(ctx.check("Le leggi durano quanto serve per stare a un'accelerazione", !!p.amax, (on) => run(s, (d) => { if (on) d.amax = s.axis?.accel ? s.axis.accel * 1000 : most; else delete d.amax; })));
      if (p.amax) box.append(ctx.field("Accelerazione", p.amax * s.ka, s.acc, (v) => { run(s, (d) => { d.amax = v / s.ka; }); return false; }, (v) => v > 0, `Accelerazione delle leggi: ${s.what}`, (f) => { f(); }, { step: s.acc === "m/s²" ? 0.1 : 10 }));
    }
    box.append(el("div", { className: "actions" }, ctx.button("Svuota e riparti da zero", () => run(s, (d, q, e) => { d.rows = [rest(e.period ?? (e.open ? q.T : 1))]; if (e.open) d.total = e.total = 0; e.sel = 0; }))));
    return box;
  }
  /** tabella di partenza di chi non ha ancora una legge: un motore che si ferma e poi fa un giro */
  const firstTable = (v: number): TablePlan => { const t = Math.min(0.2, 90 / Math.abs(v)), r: Row[] = [rest(0.4), blend(t), { k: "c", v, d: 360 / Math.abs(v) - t, w: ["v", "d"] }, blend(t)]; return { type: "table", rows: r, total: 360 * Math.sign(v), law: "cycloidal" }; };
  /** moto prima dell'ultima modifica, da lasciare tratteggiato nel grafico: posizione e velocità nel punto `t` della legge */
  const before = (id: string): ((t: number) => [number, number, number]) | null => { const w = last?.id === id ? last.was : null, line = !!last?.line; return w && ((t) => at(w, line ? t : ((t % w.T) + w.T) % w.T)); };
  return { tableFields, camPlan, laneTable, firstTable, before, chooseRow: (id: string, n: number) => { chosen.set(id, n); } };
}
