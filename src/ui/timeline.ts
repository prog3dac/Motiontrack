/** Finestra dei tratti: le leggi di camme e movimenti sullo stesso asse, da modificare trascinando nodi e tratti. */
import type { MechDoc } from "../model/doc";
import { type Axis, type Draft, dropNode, endOf, isBlend, isLocked, isStill, lawSpan, lift, liftGroup, roams, shiftEnd, shiftStep, split, startOf } from "../sim/law";
import { groupLanes, type Lane, type LaneGroup, lanesOf, lawPoint, pace, pieces, spots } from "../sim/lanes";
import { ticks } from "./graph";
import { fmt } from "./render";

export type TimelineView = "lanes" | "over" | "bars";
const VIEWS: [TimelineView, string, string][] = [["lanes", "Corsie", "Una corsia per ogni curva, ognuna con la sua scala"], ["over", "Sovrapposte", "Tutte le curve in un grafico: si modifica quella scelta"], ["bars", "Ciclogramma", "Una riga di blocchi per elemento: chi si muove e quando"]];

export interface TimelineHost {
  doc: () => MechDoc;
  seen: (id: string) => boolean;
  color: (l: Lane) => string;
  /** elementi scelti sul foglio */
  picked: () => ReadonlySet<string>;
  pick: (l: Lane) => void;
  /** gradi al secondo dell'albero di riferimento, se ce n'è uno */
  degrees: () => number | null;
  /** trascinamento: ogni passo riparte dal meccanismo com'era all'inizio */
  begin: () => void;
  live: (l: Lane, fn: (d: Draft) => unknown) => void;
  end: (keep: boolean) => void;
  /** modifica in un colpo solo */
  apply: (l: Lane, fn: (d: Draft) => unknown) => void;
  /** mostra il meccanismo in un istante, o com'è disegnato */
  peek: (t: number | null) => void;
  can: () => boolean;
  toast: (t: string) => void;
  close: () => void;
  /** la finestra riempie lo spazio */
  big: () => boolean;
  enlarge: (on: boolean) => void;
}
type Row = { y: number; h: number; lo: number; hi: number };
type Grab = { kind: "ruler" } | { kind: "node" | "step" | "bar" | "edge"; lane: Lane; group: LaneGroup; i: number; axis: Axis; /** fine del tratto sull'asse */ t: number; x: number; y: number; row: Row | undefined; rows: Row[]; on: boolean; tip: string; at: [number, number]; guide: number | null };

/** scala del percorso: x e y in mm di foglio, con lo stesso ingrandimento */
type Fit = { k: number; ox: number; oy: number };
type Pull = { lane: Lane; i: number; /** si trascina il nodo, o si è premuto un tratto */ node: boolean; /** punto della legge premuto */ u: number; x: number; y: number; fit: Fit; on: boolean; tip: string; at: [number, number]; lines: [number | null, number | null] };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const dec = (v: number, n = 2) => { const t = fmt(v, n); return t.includes(",") ? t.replace(/,?0+$/, "") : t; };

export class Timeline {
  private view: TimelineView = "lanes";
  private lane = "";
  private step = 0;
  /** è scelto il nodo a fine tratto, non il tratto */
  private node = true;
  private snap = true; private speed = false; private accel = false; private secs = false;
  private time = 0;
  playing = false;
  private grab: Grab | null = null;
  private pull: Pull | null = null;
  private fit: Fit = { k: 1, ox: 0, oy: 0 };
  private plan: SVGSVGElement;
  private tap: { t: number; x: number; y: number } | null = null;
  private rows: Row[] = [];
  private x0 = 104; private x1 = 0;
  private group: LaneGroup | null = null;
  private groups: LaneGroup[] = [];
  private svg: SVGSVGElement;
  private bar: HTMLElement;

  constructor(private root: HTMLElement, private host: TimelineHost) {
    root.innerHTML = `<div class="tl-bar"></div><div class="tl-main"><div class="tl-body"><svg tabindex="0" role="application" aria-label="Grafici dei tratti. Le frecce spostano il nodo scelto, Canc lo toglie"></svg></div><svg class="tl-plan" tabindex="0" role="application" aria-label="Percorso della traiettoria. Le frecce spostano il nodo scelto, Canc lo toglie" hidden></svg></div>`;
    this.svg = root.querySelector("svg")!; this.plan = root.querySelector(".tl-plan")!; this.bar = root.querySelector(".tl-bar")!;
    this.svg.addEventListener("pointerdown", (e) => this.down(e));
    this.svg.addEventListener("pointermove", (e) => this.move(e));
    this.svg.addEventListener("pointerup", () => this.up(true));
    this.svg.addEventListener("pointercancel", () => this.up(false));
    this.svg.addEventListener("keydown", (e) => this.key(e));
    this.plan.addEventListener("pointerdown", (e) => this.planDown(e));
    this.plan.addEventListener("pointermove", (e) => this.planMove(e));
    this.plan.addEventListener("pointerup", () => this.planUp(true));
    this.plan.addEventListener("pointercancel", () => this.planUp(false));
    this.plan.addEventListener("keydown", (e) => this.key(e, true));
    let size = "";
    new ResizeObserver(() => { const now = `${root.clientWidth} ${root.clientHeight}`; if (now !== size) { size = now; if (!root.hidden) this.draw(); } }).observe(root);
  }

  /** sceglie la corsia di un elemento e il suo tratto */
  show(id: string, step = 0) { this.lane = id; this.step = step; this.node = false; }
  /** posizione del cursore, s */
  get at() { return this.time; }
  /** avanza il cursore; falso se l'asse non è nel tempo */
  tick(dt: number): boolean {
    if (!this.playing || this.group?.unit !== "s") return false;
    this.time = (this.time + dt) % this.group.span;
    this.host.peek(this.time);
    this.drawChart();
    return true;
  }
  /** torna alla posizione disegnata */
  rest() { if (!this.playing && !this.time) return; this.playing = false; this.time = 0; this.host.peek(null); if (!this.root.hidden) this.draw(); }

  draw() {
    const { host } = this, lanes = lanesOf(host.doc(), host.seen), picked = host.picked();
    // la corsia scelta segue la selezione sul foglio
    const now = lanes.find((l) => l.id === this.lane);
    if (!this.grab && !this.pull && (!now || (picked.size && !picked.has(now.target)))) {
      const next = lanes.find((l) => picked.has(l.target)) ?? now ?? lanes[0];
      if (next && next !== now) { this.lane = next.id; this.step = 0; this.node = false; }
    }
    this.groups = groupLanes(lanes);
    this.group = this.groups.find((g) => g.lanes.some((l) => l.id === this.lane)) ?? null;
    const l = this.active();
    if (l) this.step = Math.min(this.step, l.law.length - 1);
    if (this.group?.unit !== "s") { this.playing = false; if (this.time) { this.time = 0; host.peek(null); } } else if (this.time >= this.group.span) this.time = 0;
    this.drawBar();
    this.drawChart();
  }
  private active() { return this.group?.lanes.find((l) => l.id === this.lane); }

  // --- barra --------------------------------------------------------------------------------
  private drawBar() {
    const g = this.group, focus = this.bar.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : null, l = this.active(), timed = g?.unit === "s";
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); Object.assign(e, props); e.append(...kids); return e; };
    const btn = (k: string, text: string, title: string, run: () => void, on?: boolean, off = false) => { const b = el("button", { textContent: text, title, onclick: () => { run(); this.draw(); }, disabled: off }); b.dataset.k = k; if (on !== undefined) b.setAttribute("aria-pressed", String(on)); return b; };
    const tick = (k: string, text: string, title: string, on: boolean, set: (v: boolean) => void) => { const c = el("input", { type: "checkbox", checked: on, onchange: () => { set(c.checked); this.draw(); } }); c.dataset.k = k; return el("label", { title }, c, text); };
    const out: Node[] = [el("h2", { textContent: "Tratti" }), el("div", { className: "tl-views", role: "group", ariaLabel: "Vista" }, ...VIEWS.map(([v, name, title]) => btn(v, name, title, () => { this.view = v; }, this.view === v)))];
    if (this.groups.length > 1) {
      const s = el("select", { title: "Curve che si possono mettere in fase: hanno un ciclo comune. Le altre hanno un asse loro" }, ...this.groups.map((x, i) => el("option", { value: String(i), textContent: `${x.lanes.map((y) => y.name).join(", ")} · ${x.unit === "s" ? `${dec(x.span, 3)} s` : x.unit === "mm" ? "corsa della piastra" : "un giro"}` })));
      s.dataset.k = "group"; s.setAttribute("aria-label", "Curve in fase");
      s.value = String(g ? this.groups.indexOf(g) : 0);
      s.onchange = () => { this.choose(this.groups[Number(s.value)]!.lanes[0]!, 0, false); };
      out.push(s);
    }
    out.push(btn("play", this.playing ? "⏸ Pausa" : "▶ Avvia", timed ? "Muove il meccanismo mentre modifichi le curve" : "Senza un motore a giri costanti non si sa quando la legge viene percorsa", () => { this.playing = !this.playing; if (this.playing) this.host.peek(this.time); }, undefined, !timed || !this.host.can()));
    if (this.time || this.playing) out.push(btn("rest", "⟲ Come disegnato", "Riporta il meccanismo alla posizione disegnata", () => this.rest()));
    out.push(el("span", { className: "spacer" }));
    out.push(tick("snap", "Aggancia", "Trascinando, i nodi si agganciano a quelli delle altre curve (Alt lo sospende)", this.snap, (v) => { this.snap = v; }),
      tick("speed", "Velocità", "Velocità della curva scelta", this.speed, (v) => { this.speed = v; }), tick("accel", "Accelerazione", "Accelerazione della curva scelta", this.accel, (v) => { this.accel = v; }));
    if (timed && this.host.degrees()) out.push(btn("unit", this.secs ? "In gradi" : "In secondi", "Unità dell'asse: gradi del motore di riferimento dalla posizione disegnata, o secondi", () => { this.secs = !this.secs; }));
    const size = btn("big", this.host.big() ? "⤡" : "⤢", this.host.big() ? "Torna alla misura di prima" : "Riempi lo spazio", () => this.host.enlarge(!this.host.big())); size.setAttribute("aria-label", this.host.big() ? "Riduci" : "Ingrandisci");
    const x = el("button", { className: "icon", textContent: "✕", onclick: () => this.host.close() }); x.setAttribute("aria-label", "Chiudi"); out.push(el("div", { className: "tl-win" }, size, x));
    this.bar.replaceChildren(...out);
    if (focus) this.bar.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.focus();
    this.svg.toggleAttribute("data-fixed", !!l?.fixed);
  }
  private choose(l: Lane, i: number, node: boolean) { this.lane = l.id; this.step = i; this.node = node; this.host.pick(l); }

  // --- disegno --------------------------------------------------------------------------------
  /** scrive un punto dell'asse nell'unità scelta */
  private label(t: number) {
    const g = this.group!, d = this.host.degrees();
    return g.unit !== "s" ? `${dec(t, 1)}${g.unit === "mm" ? " mm" : "°"}` : d && !this.secs ? `${dec(t * d, 1)}°` : `${dec(t, 3)} s`;
  }
  private X = (t: number) => this.x0 + (t / this.group!.span) * (this.x1 - this.x0);
  private drawChart() {
    this.drawPlan();
    const { svg, group: g, X } = this;
    if (!g) { svg.style.height = "60px"; svg.innerHTML = `<text class="g-text" x="16" y="34">Qui compaiono le leggi di camme, attuatori, motori a posizioni e movimenti voluti: aggiungine uno al foglio.</text>`; return; }
    const W = svg.clientWidth || 800, top = 30, act = this.active(), body = (this.root.querySelector(".tl-body") as HTMLElement).clientHeight - 6;
    this.x0 = W < 620 ? 78 : 104; this.x1 = W - 18;
    const { x0, x1 } = this, tracks = g.lanes.flatMap((lane) => lane.axes.map((axis) => ({ lane, axis }))), extra = [...(this.speed ? [1] : []), ...(this.accel ? [2] : [])] as (1 | 2)[];
    type R = { h: number; lane?: Lane; axis?: Axis; rate?: 1 | 2 };
    const room = body - top - extra.length * 78, rows: R[] = this.view === "over" ? [{ h: Math.max(170, room - 8) }] : this.view === "bars" ? g.lanes.map((lane) => ({ h: 46, lane }))
      : tracks.map((t) => ({ h: Math.max(74, Math.min(220, room / tracks.length - 8)), ...t }));
    if (act && extra.length) { let j = rows.length - 1; rows.forEach((r, i) => { if (r.lane === act) j = i; }); rows.splice(j + 1, 0, ...extra.map((rate) => ({ h: 70, lane: act, rate }))); }
    const total = top + rows.reduce((a, r) => a + r.h + 8, 0), old = this.grab && "rows" in this.grab ? this.grab.rows : null;
    let s = "", y = top;
    // asse: gradi a multipli di 30, 45 o 90, altrimenti divisioni tonde
    const deg = this.host.degrees(), scale = g.unit === "s" ? (deg && !this.secs ? deg : 1) : 1, whole = g.span * scale, turns = g.unit === "°" || (g.unit === "s" && scale !== 1), room1 = (x1 - x0) / 62;
    const every = [15, 30, 45, 90, 180, 360, 720].find((v) => whole / v <= room1) ?? 1440, marks = turns ? Array.from({ length: Math.floor(whole / every + 1e-6) + 1 }, (_, i) => i * every) : ticks(0, whole, Math.max(2, Math.min(12, Math.floor(room1))));
    for (const m of marks) { const x = X(m / scale); s += `<line class="tl-grid" x1="${x}" x2="${x}" y1="${top - 6}" y2="${total}"/><text class="g-text" x="${x}" y="15" text-anchor="${m === 0 ? "start" : x > x1 - 12 ? "end" : "middle"}">${this.label(m / scale)}</text>`; }
    s += `<rect data-ruler="1" x="${x0 - 8}" y="0" width="${x1 - x0 + 16}" height="${top - 4}" fill="transparent"/>`;
    this.rows = [];
    const at = (l: Lane, t: number, c: Axis, k: 0 | 1 | 2 = 0) => l.value(lawPoint(g, l, t), c)[k] * (k ? (g.unit === "s" ? pace(g, l) ** k : 1) : 1);
    const curve = (l: Lane, c: Axis, Y: (v: number) => number, a = 0, b = g.span) => {
      const n = Math.max(2, Math.ceil(((X(b) - X(a)) / 3))), e = (b - a) * 1e-7;
      return Array.from({ length: n + 1 }, (_, i) => { const t = i === 0 ? a + e : i === n ? b - e : a + ((b - a) * i) / n; return `${i ? "L" : "M"}${X(t).toFixed(1)} ${Y(at(l, t, c)).toFixed(1)}`; }).join("");
    };
    const span = (l: Lane, c: Axis): [number, number] => {
      let lo = Math.min(0, ...l.law.map((q) => (c === "to" ? q.to : ("y" in q && q.y) || 0))), hi = Math.max(0, ...l.law.map((q) => (c === "to" ? q.to : ("y" in q && q.y) || 0)));
      if (l.smooth || l.law.some((_, i) => roams(l.law, i, l.mode))) for (let i = 0; i <= 120; i++) { const v = l.value((lawSpan(l.law) * i) / 120.001, c)[0]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const h = Math.max(1, hi - lo);
      return [lo - h * (lo < 0 ? 0.2 : 0.12), hi + h * 0.32];
    };
    const handles = (l: Lane, c: Axis, Y: (v: number) => number) => {
      const on = l === act, idx = g.lanes.indexOf(l), place = (q: { to: number }) => (c === "to" ? q.to : ("y" in q && Number(q.y)) || 0);
      let o = "";
      l.law.forEach((_, i) => { for (const p of pieces(g, l, i)) {
        const d = curve(l, c, Y, p.a, p.b);
        if (on && i === this.step && !l.fixed) o += `<path class="tl-on" stroke-width="${this.node ? 2.6 : 5}" d="${d}"/>`;
        o += `<path class="tl-hit" data-kind="step" data-lane="${idx}" data-i="${i}" data-c="${c}" data-t="${p.end}" d="${d}"/>`;
      } });
      if (!l.fixed) l.law.forEach((q, i) => { for (const t of spots(g, l, endOf(l.law, i))) {
        const sel = on && this.node && i === this.step, cy = Y(place(q)), x = X(t);
        o += `<g class="tl-node${sel ? " on" : ""}${isLocked(l.law, i, l.mode) ? " locked" : ""}" data-kind="node" data-lane="${idx}" data-i="${i}" data-c="${c}" data-t="${t}" style="--c:${this.host.color(l)}"><circle class="area" cx="${x}" cy="${cy}" r="13"/><circle cx="${x}" cy="${cy}" r="${sel ? 6.5 : 4.5}"/></g>`;
        if (x > x0 + 16 && x < x1 - 16 && place(q) !== startOf(l.law, i, c, l.mode)) o += `<text class="tl-val" x="${x}" y="${cy - 11}" text-anchor="middle">${dec(place(q))}</text>`;
      } });
      return o;
    };
    const gutter = (l: Lane, name: string, lines: string[], h: number) => `<g data-pick="${g.lanes.indexOf(l)}"><title>${esc(l.fixed ? `${l.name}. ${l.fixed}` : l.name)}</title><rect class="tl-tab${l === act ? " on" : ""}" x="0" y="${y}" width="${x0 - 10}" height="${h}" rx="6"/><text class="tl-name" x="8" y="${y + 18}" style="fill:${this.host.color(l)}">${esc(name.length > 13 ? `${name.slice(0, 12)}…` : name)}</text>${lines.map((t, i) => `<text class="g-text" x="8" y="${y + 34 + i * 14}">${esc(t)}</text>`).join("")}</g>`;
    rows.forEach((r, ri) => {
      const { h } = r, yb = y + h, l = r.lane;
      s += `<line class="tl-line" x1="0" x2="${W}" y1="${yb + 4}" y2="${yb + 4}"/>`;
      if (l && r.rate) {
        const k = r.rate, n = 360, vals = l.axes.length > 1 ? Array.from({ length: n + 1 }, (_, i) => { const t = (g.span * Math.min(i, n - 1e-4)) / n; return Math.hypot(at(l, t, "to", k), at(l, t, "y", k)); }) : Array.from({ length: n + 1 }, (_, i) => at(l, (g.span * Math.min(i, n - 1e-4)) / n, "to", k));
        const m = Math.max(1e-9, ...vals.map(Math.abs)), Y = (v: number) => (l.path ? yb - 4 - (v / m) * (h - 12) : y + h / 2 - (v / m) * (h / 2 - 6)), big = k === 2 && l.unit === "mm" && g.unit === "s";
        const u = g.unit === "s" ? (k === 1 ? `${l.unit}/s` : big ? "m/s²" : `${l.unit}/s²`) : `${l.unit}/${g.unit}${k === 2 ? "²" : ""}`;
        s += gutter(l, k === 1 ? "Velocità" : "Acceleraz.", [`max ${dec(big ? m / 1000 : m, g.unit === "s" ? 2 : 3)}`, u], h) + `<line class="tl-line" x1="${x0}" x2="${x1}" y1="${Y(0)}" y2="${Y(0)}"/><path class="tl-curve thin" stroke="${this.host.color(l)}" d="${vals.map((v, i) => `${i ? "L" : "M"}${X((g.span * i) / n).toFixed(1)} ${Y(v).toFixed(1)}`).join("")}"/>`;
      } else if (l && this.view === "bars") {
        const idx = g.lanes.indexOf(l), reps = Math.round(g.unit === "s" ? g.span / l.period! : 1);
        s += gutter(l, l.name, [reps > 1 ? `${reps} volte` : l.path ? "X, Y" : l.unit], h);
        l.law.forEach((q, i) => {
          const still = isStill(l.law, i, l.mode) && !l.smooth, from = startOf(l.law, i, "to", l.mode), text = still ? "fermo" : l.path ? `a ${dec(q.to, 1)}; ${dec(("y" in q && q.y) || 0, 1)}` : `${q.to > from ? "sale" : "scende"} a ${dec(q.to, 1)}`;
          for (const p of pieces(g, l, i)) {
            const x = X(p.a) + 1, w = Math.max(1, X(p.b) - X(p.a) - 2);
            s += `<rect class="tl-block${still ? " still" : ""}${l === act && i === this.step ? " on" : ""}" style="--c:${this.host.color(l)}" data-kind="bar" data-lane="${idx}" data-i="${i}" data-c="to" data-t="${p.end}" x="${x}" y="${y + 7}" width="${w}" height="${h - 14}" rx="4"/>`;
            if (w > text.length * 6.4 + 8) s += `<text class="tl-text" x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle">${text}</text>`;
          }
        });
        if (!l.fixed) l.law.forEach((_, i) => { if (!isLocked(l.law, i, l.mode)) for (const t of spots(g, l, endOf(l.law, i))) s += `<rect class="tl-edge" data-kind="edge" data-lane="${idx}" data-i="${i}" data-c="to" data-t="${t}" x="${X(t) - 6}" y="${y + 3}" width="12" height="${h - 6}"/>`; });
      } else {
        const list = l ? [{ lane: l, axis: r.axis! }] : [...tracks].sort((a, b) => Number(a.lane === act) - Number(b.lane === act));
        // nelle curve sovrapposte ogni unità ha la sua scala
        const scales = new Map<string, Row>();
        for (const u of new Set(list.map((t) => t.lane.unit))) { const v = list.filter((t) => t.lane.unit === u).map((t) => span(t.lane, t.axis)), was = u === (act ?? list[0]!.lane).unit || l ? old?.[ri] : undefined; scales.set(u, was ?? { y, h, lo: Math.min(...v.map((x) => x[0])), hi: Math.max(...v.map((x) => x[1])) }); }
        const own = scales.get(l ? l.unit : (act ?? list[0]!.lane).unit)!, Yof = (q: Row) => (v: number) => yb - ((v - q.lo) / (q.hi - q.lo)) * h;
        this.rows[ri] = own;
        if (!l) { const Y = Yof(own); for (const v of ticks(own.lo, own.hi, 5)) s += `<line class="tl-grid" x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="g-text" x="${x0 - 14}" y="${Y(v) + 4}" text-anchor="end">${dec(v)}</text>`; s += `<text class="g-text" x="${x0 - 14}" y="${y + 6}" text-anchor="end">${own === scales.get("°") ? "°" : "mm"}</text>`; }
        s += `<line class="tl-line" x1="${x0}" x2="${x1}" y1="${Yof(own)(0)}" y2="${Yof(own)(0)}"/>`;
        for (const t of list) {
          const Y = Yof(scales.get(t.lane.unit)!), dim = !l && t.lane !== act, d = curve(t.lane, t.axis, Y);
          s += `<path class="tl-curve${dim ? " dim" : ""}"${t.lane.fixed || (t.axis === "y" && !l) ? ` stroke-dasharray="7 4"` : ""} stroke="${this.host.color(t.lane)}" d="${d}"/>`;
          s += dim ? `<path class="tl-hit" data-pick="${g.lanes.indexOf(t.lane)}" d="${d}"/>` : handles(t.lane, t.axis, Y);
        }
        if (l) s += gutter(l, `${l.name}${l.path ? (r.axis === "y" ? " Y" : " X") : ""}`, [`${dec(at(l, this.time, r.axis!))} ${l.unit}`, l.fixed ? "ricavata" : ""].filter(Boolean), h);
        else g.lanes.forEach((q, i) => { s += `<g data-pick="${i}"><rect class="tl-chip${q === act ? " on" : ""}" x="4" y="${y + 4 + i * 27}" width="${x0 > 90 ? 56 : 36}" height="22" rx="6" stroke="${this.host.color(q)}"/><text class="tl-name" x="${x0 > 90 ? 32 : 22}" y="${y + 19 + i * 27}" text-anchor="middle" style="fill:${this.host.color(q)}">${esc(q.name.slice(0, x0 > 90 ? 7 : 4))}</text></g>`; });
      }
      y = yb + 8;
    });
    const k = this.grab;
    if (k && k.kind !== "ruler" && k.guide !== null) s += `<line class="tl-guide" x1="${X(k.guide)}" x2="${X(k.guide)}" y1="${top - 6}" y2="${total}"/>`;
    if (g.unit === "s") s += `<g pointer-events="none"><line class="g-now" x1="${X(this.time)}" x2="${X(this.time)}" y1="${top - 8}" y2="${total}"/><path class="tl-cursor" d="M${X(this.time) - 6} ${top - 15}h12l-6 9z"/></g>`;
    if (k && k.kind !== "ruler" && k.on && k.tip) { const w = k.tip.length * 6.8 + 16, x = Math.min(W - w - 4, Math.max(4, k.at[0] - w / 2)), ty = Math.max(2, k.at[1] - 44); s += `<g pointer-events="none"><rect class="tl-tip" x="${x}" y="${ty}" width="${w}" height="23" rx="6"/><text class="tl-tip-text" x="${x + w / 2}" y="${ty + 16}" text-anchor="middle">${esc(k.tip)}</text></g>`; }
    svg.style.height = `${Math.max(total, body)}px`;
    svg.innerHTML = s;
  }

  // --- percorso di una traiettoria ---------------------------------------------------------------
  private at2 = (q: { to: number }): [number, number] => [q.to, ("y" in q && Number(q.y)) || 0];
  /** vista X-Y della traiettoria scelta, accanto alle curve */
  private drawPlan() {
    const { plan, group: g } = this, l = this.active(), show = !!g && !!l?.path;
    plan.toggleAttribute("hidden", !show);
    if (!show) return;
    const { law } = l, W = plan.clientWidth || 260, H = plan.clientHeight || 260, T = lawSpan(law), k0 = this.pull;
    const pt = (u: number): [number, number] => [l.value(u, "to")[0], l.value(u, "y")[0]];
    const seg = (i: number) => { const b = endOf(law, i), a = i ? endOf(law, i - 1) : 0, e = T * 1e-7, n = l.smooth || isBlend(law, i, l.mode) ? 24 : 1; return Array.from({ length: n + 1 }, (_, j) => pt(a + e + ((b - a - 2 * e) * j) / n)); };
    const segs = law.map((_, i) => seg(i)), all = segs.flat();
    // la scala resta ferma mentre si trascina
    if (!k0) {
      const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((W - 84) / Math.max(1, x1 - x0), (H - 72) / Math.max(1, y1 - y0));
      this.fit = { k, ox: W / 2 - ((x0 + x1) / 2) * k, oy: H / 2 + 8 + ((y0 + y1) / 2) * k };
    }
    const { k, ox, oy } = this.fit, P = ([x, y]: [number, number]) => `${(ox + x * k).toFixed(1)} ${(oy - y * k).toFixed(1)}`, c = this.host.color(l);
    let s = `<text class="tl-name" x="12" y="20" style="fill:${c}">${esc(l.name)}</text><text class="g-text" x="${W - 10}" y="20" text-anchor="end">X, Y in mm</text>`;
    if (k0) { const [gx, gy] = k0.lines; if (gx !== null) s += `<line class="tl-guide" x1="${ox + gx * k}" x2="${ox + gx * k}" y1="26" y2="${H}"/>`; if (gy !== null) s += `<line class="tl-guide" x1="0" x2="${W}" y1="${oy - gy * k}" y2="${oy - gy * k}"/>`; }
    const lines = segs.map((p) => `M${p.map(P).join("L")}`);
    s += lines.map((d) => `<path class="tl-curve" stroke="${c}" d="${d}"/>`).join("");
    if (!isStill(law, this.step, l.mode)) s += `<path class="tl-on" stroke-width="${this.node ? 2.6 : 5}" d="${lines[this.step]}"/>`;
    s += lines.map((d, i) => `<path class="tl-hit" data-seg="${i}" d="${d}"/>`).join("");
    // una sosta, o un punto in cui si ripassa, ha più numeri
    const names = new Map<string, number[]>();
    law.forEach((q, i) => { const key = this.at2(q).join(); names.set(key, [...(names.get(key) ?? []), i + 1]); });
    // il nodo scelto sta sopra: così si prende anche dove ce ne sono altri
    for (const i of [...law.keys()].filter((j) => j !== this.step).concat(this.step)) {
      const p = this.at2(law[i]!), [x, y] = P(p).split(" "), on = this.node && i === this.step;
      s += `<g class="tl-node${on ? " on" : ""}${this.stuck(l, i) ? " locked" : ""}" data-node="${i}" style="--c:${c}"><circle class="area" cx="${x}" cy="${y}" r="14"/><circle cx="${x}" cy="${y}" r="${on ? 6.5 : 4.5}"/></g>`;
    }
    for (const [key, n] of names) { const [x, y] = P(key.split(",").map(Number) as [number, number]).split(" ").map(Number) as [number, number]; s += `<text class="tl-val" x="${x + 9}" y="${y - 9}">${n.join(", ")}</text>`; }
    const [mx, my] = P(pt(lawPoint(g, l, this.time))).split(" ");
    s += `<circle class="tl-dot" style="fill:${c}" cx="${mx}" cy="${my}" r="4"/>`;
    if (k0?.on && k0.tip) { const w = k0.tip.length * 6.8 + 16, x = Math.min(W - w - 4, Math.max(4, k0.at[0] - w / 2)), ty = Math.max(2, k0.at[1] - 44); s += `<g pointer-events="none"><rect class="tl-tip" x="${x}" y="${ty}" width="${w}" height="23" rx="6"/><text class="tl-tip-text" x="${x + w / 2}" y="${ty + 16}" text-anchor="middle">${esc(k0.tip)}</text></g>`; }
    plan.innerHTML = s;
  }
  /** nodi che si spostano insieme: una sosta ne ha due */
  private mates = (l: Lane, i: number) => (l.smooth ? [i] : liftGroup(l.law, i, l.mode));
  /** è la partenza della traiettoria, o una sosta che la tocca */
  private stuck = (l: Lane, i: number) => this.mates(l, i).some((j) => j < 0 || isLocked(l.law, j, l.mode));
  private planDown(e: PointerEvent) {
    const l = this.active(), t = (e.target as Element).closest<SVGElement>("[data-node], [data-seg]");
    if (e.button || !l || !t || this.pull || this.grab) return;
    e.preventDefault();
    const r = this.plan.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, node = t.dataset.node !== undefined, i = Number(node ? t.dataset.node : t.dataset.seg), { k, ox, oy } = this.fit;
    this.plan.focus({ preventScroll: true });
    this.choose(l, i, node);
    // punto del tratto più vicino a dove si è premuto
    const a = i ? endOf(l.law, i - 1) : 0, w = endOf(l.law, i) - a;
    let u = a, best = Infinity;
    if (!node) for (let j = 1; j < 100; j++) { const v = a + (w * j) / 100, d = Math.hypot(ox + l.value(v, "to")[0] * k - x, oy - l.value(v, "y")[0] * k - y); if (d < best) { best = d; u = v; } }
    if (node && this.stuck(l, i)) { this.host.toast("È la partenza della traiettoria: sta nella posizione disegnata e non si sposta"); return; }
    this.plan.setPointerCapture(e.pointerId);
    this.pull = { lane: l, i, node, u, x, y, fit: this.fit, on: false, tip: "", at: [x, y], lines: [null, null] };
  }
  private planMove(e: PointerEvent) {
    const p = this.pull;
    if (!p?.node) return;
    const r = this.plan.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, { lane: l, i } = p, group = this.mates(l, i), from = this.at2(l.law[i]!), q = Timeline.rise(l);
    if (!p.on) { if (Math.hypot(x - p.x, y - p.y) < 4) return; p.on = true; this.tap = null; this.host.begin(); }
    p.at = [x, y];
    const want = [from[0] + (x - p.x) / p.fit.k, from[1] - (y - p.y) / p.fit.k];
    // allineamento con gli altri nodi, in orizzontale e in verticale
    const to = ([0, 1] as const).map((c) => {
      const free = Math.round(want[c]! / q) * q;
      p.lines[c] = null;
      if (!this.snap || e.altKey) return free;
      let near = 7 / p.fit.k, v = free;
      l.law.forEach((s, j) => { const o = this.at2(s)[c]; if (!group.includes(j) && Math.abs(o - want[c]!) < near) { near = Math.abs(o - want[c]!); v = p.lines[c] = o; } });
      return v;
    });
    this.host.live(l, (f) => { lift(f, group, "to", to[0]!); lift(f, group, "y", to[1]!); });
    p.tip = `X ${dec(to[0]!)} · Y ${dec(to[1]!)} mm`;
    this.draw();
  }
  private planUp(keep: boolean) {
    const p = this.pull;
    this.pull = null;
    if (!p) return;
    if (p.on) { this.host.end(keep); this.draw(); return; }
    if (!p.node && this.twice(p.x, p.y)) this.cut(p.lane, this.group!, p.u);
  }
  /** due clic ravvicinati nello stesso punto */
  private twice(x: number, y: number): boolean {
    const now = performance.now(), yes = !!this.tap && now - this.tap.t <= 450 && Math.hypot(x - this.tap.x, y - this.tap.y) <= 8;
    this.tap = yes ? null : { t: now, x, y };
    return yes;
  }
  /** aggiunge un nodo nel punto `u` della legge */
  private cut(l: Lane, g: LaneGroup, u: number) {
    this.host.apply(l, (f) => { const j = split(f, u, this.grain(l, g), l.path); if (j < 0) { this.host.toast(f.law.length >= 36 ? "Al massimo 36 tratti" : "Qui non c'è posto per un nodo nuovo"); return false; } this.step = j; this.node = true; });
  }

  // --- mouse e tastiera ------------------------------------------------------------------------
  private pos(e: PointerEvent): [number, number] { const r = this.svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  private scrub(x: number) {
    const g = this.group;
    if (g?.unit !== "s") return;
    this.playing = false;
    this.time = Math.min(g.span * (1 - 1e-6), Math.max(0, ((x - this.x0) / (this.x1 - this.x0)) * g.span));
    this.host.peek(this.time);
    this.drawBar(); this.drawChart();
  }
  private down(e: PointerEvent) {
    const g = this.group, [x, y] = this.pos(e);
    if (e.button || !g || this.grab || this.pull) return;
    const t = (e.target as Element).closest<SVGElement>("[data-ruler], [data-pick], [data-kind]"), d = t?.dataset;
    if (!d) return;
    e.preventDefault();
    this.svg.focus({ preventScroll: true });
    if (d.ruler) { this.svg.setPointerCapture(e.pointerId); this.grab = { kind: "ruler" }; this.scrub(x); return; }
    if (d.pick) { this.choose(g.lanes[Number(d.pick)]!, 0, false); return; }
    const lane = g.lanes[Number(d.lane)]!, i = Number(d.i), kind = d.kind as "node" | "step" | "bar" | "edge";
    this.choose(lane, i, kind === "node" || kind === "edge");
    if (lane.fixed) { this.host.toast(`${lane.name}. ${lane.fixed}`); return; }
    this.svg.setPointerCapture(e.pointerId);
    this.grab = { kind, lane, group: g, i, axis: d.c as Axis, t: Number(d.t), x, y, row: this.rows.find((r) => r && y >= r.y - 4 && y <= r.y + r.h + 4), rows: this.rows, on: false, tip: "", at: [x, y], guide: null };
  }
  /** passo di arrotondamento della durata, nell'unità della legge: un grado di camma o dell'asse, un centesimo di secondo */
  private grain(l: Lane, g: LaneGroup): number {
    const d = this.host.degrees();
    if (l.mode === "loop") return 1;
    if (l.mode === "line") return 0.5;
    return d && !this.secs && g.unit === "s" ? (pace(g, l) / d) : l.period! < 1 ? 0.005 : 0.01;
  }
  /** posizione sull'asse: prima il nodo di un'altra curva, poi un valore tondo */
  private snapTo(k: Exclude<Grab, { kind: "ruler" }>, t: number, free: boolean): { t: number; to: string | null } {
    const near = (8 / (this.x1 - this.x0)) * k.group.span;
    let best = near, out: { t: number; to: string | null } | null = null;
    if (this.snap && !free) for (const l of k.group.lanes) if (l.id !== k.lane.id) l.law.forEach((_, i) => { for (const s of spots(k.group, l, endOf(l.law, i))) if (Math.abs(s - t) < best) { best = Math.abs(s - t); out = { t: s, to: l.name }; } });
    if (out) return out;
    // si arrotonda la durata del tratto, così nella tabella restano numeri tondi
    const p = pace(k.group, k.lane), q = this.grain(k.lane, k.group);
    return { t: k.t + (Math.round(((t - k.t) * p) / q) * q) / p, to: null };
  }
  /** passo delle posizioni: più fine per le corse corte */
  private static rise = (l: Lane) => { const v = l.law.flatMap((s) => [s.to, ("y" in s && s.y) || 0]), h = Math.max(0, ...v) - Math.min(0, ...v); return h > 20 ? 0.5 : h > 4 ? 0.1 : 0.01; };
  private move(e: PointerEvent) {
    const k = this.grab, [x, y] = this.pos(e);
    if (!k) return;
    if (k.kind === "ruler") { this.scrub(x); return; }
    if (!k.on) { if (Math.hypot(x - k.x, y - k.y) < 4) return; k.on = true; this.tap = null; this.host.begin(); }
    k.at = [x, y];
    const { lane, i, axis } = k, to = this.snapTo(k, k.t + ((x - k.x) / (this.x1 - this.x0)) * k.group.span, e.altKey), d = (to.t - k.t) * pace(k.group, lane), whole = e.shiftKey && lane.mode === "loop";
    const still = isStill(lane.law, i, lane.mode), level = !whole && k.row && (k.kind === "node" || (k.kind === "step" && still)) ? k.row : null, q = Timeline.rise(lane);
    this.host.live(lane, (f) => {
      if (whole) f.shift(-d); else if (k.kind === "node" || k.kind === "edge") shiftEnd(f, i, d); else shiftStep(f, i, d);
      if (level) { const was = axis === "to" ? f.law[i]!.to : ("y" in f.law[i]! && (f.law[i] as { y?: number }).y) || 0, v = was - ((y - k.y) / level.h) * (level.hi - level.lo); lift(f, lane.smooth ? [i] : liftGroup(f.law, i, f.mode), axis, Math.max(level.lo, Math.min(level.hi, Math.round(v / q) * q))); }
    });
    // quello che è successo davvero, dopo i limiti
    const now = lanesOf(this.host.doc(), this.host.seen).find((l) => l.id === lane.id);
    if (now) {
      const ends = spots(k.group, now, endOf(now.law, i)), end = ends.reduce((a, b) => (Math.abs(b - to.t) < Math.abs(a - to.t) ? b : a), ends[0] ?? 0), met = to.to && Math.abs(end - to.t) < k.group.span * 1e-6, s = now.law[i]!;
      k.guide = met ? to.t : null;
      k.tip = `${this.label(end)}${level ? ` · ${dec(axis === "to" ? s.to : ("y" in s && s.y) || 0)} ${lane.unit}` : ""}${met ? ` · in fase con ${to.to}` : ""}`;
    }
    this.draw();
  }
  private up(keep: boolean) {
    const k = this.grab;
    this.grab = null;
    if (!k || k.kind === "ruler") return;
    if (k.on) { this.host.end(keep); this.draw(); return; }
    // il disegno si rifà a ogni pressione, quindi il doppio clic si riconosce qui: vale anche con il dito
    if (k.kind !== "step") return;
    if (this.twice(k.x, k.y)) this.cut(k.lane, k.group, lawPoint(k.group, k.lane, ((k.x - this.x0) / (this.x1 - this.x0)) * k.group.span));
  }
  private key(e: KeyboardEvent, plan = false) {
    const l = this.active(), g = this.group, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key], del = e.key === "Delete" || e.key === "Backspace";
    if (e.key === "Escape" && this.grab) { e.stopPropagation(); this.up(false); return; }
    if (e.key === "Escape" && this.pull) { e.stopPropagation(); this.planUp(false); return; }
    if (!l || !g || e.ctrlKey || e.metaKey || !(way || del)) return;
    // Canc e frecce qui valgono per il nodo, non per l'elemento scelto sul foglio
    e.preventDefault(); e.stopPropagation();
    if (this.grab || this.pull) return;
    if (l.fixed) { this.host.toast(`${l.name}. ${l.fixed}`); return; }
    if (del) {
      if (!this.node) { this.host.toast("Scegli un nodo per toglierlo. Per togliere un tratto usa la × nella tabella"); return; }
      this.host.apply(l, (f) => { if (!dropNode(f, this.step)) { this.host.toast("L'ultimo nodo chiude la legge e non si toglie"); return false; } this.step = Math.max(0, this.step - 1); });
      return;
    }
    const f10 = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    if (plan) {
      // nel percorso le quattro frecce muovono il punto
      if (this.stuck(l, this.step)) { this.host.toast("È la partenza della traiettoria: sta nella posizione disegnata e non si sposta"); return; }
      const c: Axis = way![0] ? "to" : "y", v = this.at2(l.law[this.step]!)[way![0] ? 0 : 1] + (way![0] + way![1]) * f10 * Timeline.rise(l);
      this.node = true;
      this.host.apply(l, (f) => lift(f, this.mates(l, this.step), c, v));
      return;
    }
    this.host.apply(l, (f) => { if (way![0]) shiftEnd(f, this.step, way![0] * f10 * this.grain(l, g)); else lift(f, l.smooth ? [this.step] : liftGroup(f.law, this.step, f.mode), "to", f.law[this.step]!.to + way![1] * f10 * Timeline.rise(l)); });
  }
}
