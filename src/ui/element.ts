/** Ambiente per definire un solo elemento: quote, vincoli, geometrie di costruzione, fori e asole. */
import { type ConstraintType, emptyDoc, letter, linkOf, type MConstraint, type MechDoc } from "../model/doc";
import { nearestInSlot, slotPath } from "../model/slots";
import { addConstraint, dimAnchor, entity, freedom, isDim, newDimension, removeFromShape, setValue, type Shape, shapeOf, solveShape, syncValues, type XY } from "../sim/sketch";
import { ICON } from "./commands";
import { bounds, drawMechanism, fmt } from "./render";

type Tool = "select" | "hole" | "slot" | "line" | "circle" | "dim" | "angle";
/** posizione scelta con un clic: un punto che c'è già, o un punto nuovo che sta su altre geometrie */
interface Anchor { ref?: string; p: XY; on: string[] }

const TOOLS: { id: Tool; name: string; key: string; icon: string; hint: string }[] = [
  { id: "select", name: "Seleziona", key: "v", icon: `<path d="M12 5 L12 23 L17 18.5 L20.5 26 L23.5 24.5 L20 17.5 L26.5 17 Z"/>`, hint: "" },
  { id: "dim", name: "Quota", key: "d", icon: `<path d="M6 8v16M30 8v16M6 16h24M10 13l-4 3 4 3M26 13l4 3-4 3"/>`, hint: "Quota: scegli due elementi (punti, linee, cerchi). Per la lunghezza di una linea o un raggio, scegline uno e poi fai clic nel vuoto." },
  { id: "angle", name: "Angolo", key: "a", icon: `<path d="M7 25 H30 M7 25 L25 7 M20 25 A13 13 0 0 0 16.2 15.8"/>`, hint: "Angolo: scegli due linee, oppure tre punti con il vertice per secondo." },
  { id: "hole", name: "Foro", key: "f", icon: `<circle cx="18" cy="16" r="8"/><path d="M18 5v22M7 16h22" stroke-dasharray="3 2"/>`, hint: "Foro: fai clic dove serve una cerniera. Su una linea o un cerchio, ci resta sopra." },
  { id: "slot", name: "Asola", key: "s", icon: `<path d="M12 11 H24 A5 5 0 0 1 24 21 H12 A5 5 0 0 1 12 11 Z"/>`, hint: "Asola: fai clic sul centro dei due estremi." },
  { id: "line", name: "Linea di costruzione", key: "l", icon: `<path d="M7 25 L29 7" stroke-dasharray="5 3"/><circle cx="7" cy="25" r="1.8"/><circle cx="29" cy="7" r="1.8"/>`, hint: "Linea: fai clic sui due estremi. Vicino all'orizzontale o alla verticale ci si allinea; Alt lo sospende." },
  { id: "circle", name: "Cerchio di costruzione", key: "c", icon: `<circle cx="18" cy="16" r="10" stroke-dasharray="5 3"/><circle cx="18" cy="16" r="1.5"/>`, hint: "Cerchio: fai clic sul centro, poi sul raggio." },
];
const RULES: { type: ConstraintType; name: string; mark: string }[] = [
  { type: "horizontal", name: "Orizzontale", mark: "―" }, { type: "vertical", name: "Verticale", mark: "|" },
  { type: "parallel", name: "Parallele", mark: "∥" }, { type: "perpendicular", name: "Perpendicolari", mark: "⊥" },
  { type: "coincident", name: "Coincidenti", mark: "•" }, { type: "tangent", name: "Tangenti", mark: "◯" },
  { type: "equal", name: "Uguali", mark: "=" }, { type: "midpoint", name: "Punto medio", mark: "M" },
];

let open = false;
export const elementOpen = () => open;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const parseNum = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? NaN : Number(t); };
const show = (n: number) => { const s = fmt(n, 3); return s.includes(",") ? s.replace(/,?0+$/, "") : s; };
const n2 = (n: number) => String(Math.round(n * 1e4) / 1e4);
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** `done` rimette la forma nel meccanismo: restituisce un messaggio se non è possibile */
export function openElement(doc: MechDoc, link: string, done: (s: Shape, locked: boolean) => string | null): void {
  const source = linkOf(doc, link)!;
  let S = shapeOf(doc, link), locked = !!source.locked, tool: Tool = "select", sel = new Set<string>(), picks: string[] = [], first: Anchor | null = null, cursor: Anchor | null = null;
  let hover: string | null = null, undo: string[] = [], redo: string[] = [], editing: string | null = null;
  const view = { x: 0, y: 0, k: 2 };
  const synced = syncValues(S);
  S = solveShape(S) ?? S;
  const opened = JSON.stringify(S);

  // --- struttura ---------------------------------------------------------------------------
  const root = document.querySelector<HTMLElement>("#element")!;
  root.innerHTML = `<header class="el-bar"><b id="el-title"></b><span id="el-state" class="status ok" role="status"></span><span class="spacer"></span><span id="el-actions" class="el-actions"></span></header>
    <aside class="el-tools" aria-label="Strumenti dell'elemento"></aside>
    <main class="el-stage"><svg class="el-canvas" aria-label="Elemento da quotare"><g></g></svg><div class="hint" role="status" hidden></div><form class="el-input" hidden></form>
      <div class="floating el-zoom"><button type="button" class="ic" aria-label="Riduci" title="Riduci"><svg viewBox="0 0 20 20">${ICON.zoomOut}</svg></button><button type="button" class="ic" aria-label="Ingrandisci" title="Ingrandisci"><svg viewBox="0 0 20 20">${ICON.zoomIn}</svg></button><button type="button" class="ic" aria-label="Adatta" title="Adatta la vista"><svg viewBox="0 0 20 20">${ICON.fit}</svg></button></div></main>
    <aside class="el-side" aria-label="Quote dell'elemento"></aside><div class="el-toast" role="status" aria-live="polite"></div>`;
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as unknown as T;
  const svg = q<SVGSVGElement>(".el-canvas"), layer = q<SVGGElement>(".el-canvas g"), side = q(".el-side"), tools = q(".el-tools"), hint = q(".hint"), box = q<HTMLFormElement>(".el-input");
  root.hidden = false; open = true;
  const title = () => `${core().length > 2 ? "Corpo" : "Asta"} ${core().map((p) => p.name).join("–")}`;
  const ends = () => new Set(S.slots.flatMap((k) => [k.a, k.b]));
  const core = () => { const e = ends(); return S.points.filter((p) => !e.has(p.id)); };

  let timer = 0;
  function toast(t: string) { const b = q(".el-toast"); b.textContent = t; b.classList.add("show"); clearTimeout(timer); timer = window.setTimeout(() => b.classList.remove("show"), 4200); }

  // --- modifiche ---------------------------------------------------------------------------
  function commit(next: Shape | null, fail = "Con questa modifica le quote non si possono rispettare"): boolean {
    if (locked) { toast("L'elemento è bloccato: premi Sblocca per modificarlo"); return false; }
    if (!next) { toast(fail); refresh(); return false; }
    const before = JSON.stringify(S);
    if (JSON.stringify(next) !== before) { undo.push(before); redo = []; S = next; }
    refresh();
    return true;
  }
  function step(from: string[], to: string[]) { const s = from.pop(); if (!s) return; to.push(JSON.stringify(S)); S = JSON.parse(s) as Shape; clean(); refresh(); }
  function clean() { sel = new Set([...sel].filter((id) => exists(id))); picks = []; first = null; closeInput(); }
  const exists = (id: string) => [...S.points, ...S.slots, ...S.sketch.nodes, ...S.sketch.lines, ...S.sketch.circles, ...S.sketch.cons].some((x) => x.id === id);
  const free = (prefix: string, used: { id: string }[]) => { let n = 1; while (used.some((x) => x.id === prefix + n)) n++; return prefix + n; };
  const freeName = () => { const used = new Set([...doc.points, ...S.points].map((p) => p.name)); let n = 0; while (used.has(letter(n))) n++; return letter(n); };
  const usedPoints = () => [...doc.points, ...S.points, ...undo.flatMap((u) => (JSON.parse(u) as Shape).points)];

  /** aggiunge il punto scelto con un clic: un nodo di costruzione, o un punto dell'elemento se `name` è dato */
  function place(s: Shape, a: Anchor, name?: string): { s: Shape; id: string } {
    if (a.ref && name === undefined) return { s, id: a.ref };
    let n = structuredClone(s);
    const id = name === undefined ? free("n", n.sketch.nodes) : free("p", [...usedPoints(), ...n.points]);
    if (name === undefined) n.sketch.nodes.push({ id, ...a.p }); else n.points.push({ id, name, ...a.p });
    for (const b of a.ref ? [a.ref] : a.on) { const r = addConstraint(n, { type: "coincident", a: id, b }); if (r.ok) n = r.shape; }
    return { s: n, id };
  }
  function rule(s: Shape, type: ConstraintType, a: string, b?: string): Shape { const r = addConstraint(s, { type, a, ...(b ? { b } : {}) }); return r.ok ? r.shape : s; }
  function addLine(from: Anchor, to: Anchor, alt: boolean) {
    const A = place(S, from), B = place(A.s, to);
    if (A.id === B.id || S.sketch.lines.some((l) => (l.a === A.id && l.b === B.id) || (l.a === B.id && l.b === A.id))) { toast("Questa linea c'è già"); return; }
    const id = free("r", B.s.sketch.lines), dx = Math.abs(to.p.x - from.p.x), dy = Math.abs(to.p.y - from.p.y);
    let s: Shape = { ...B.s, sketch: { ...B.s.sketch, lines: [...B.s.sketch.lines, { id, a: A.id, b: B.id }] } };
    if (!alt && !to.ref) { if (dy < 1e-6 * dx) s = rule(s, "horizontal", id); else if (dx < 1e-6 * dy) s = rule(s, "vertical", id); }
    if (commit(s)) { sel = new Set([id]); refresh(); }
  }
  function addCircle(c: Anchor, rim: Anchor) {
    const C = place(S, c), id = free("k", C.s.sketch.circles), r = dist(c.p, rim.p);
    if (r * view.k < 4) { toast("Il cerchio è troppo piccolo"); return; }
    let s: Shape = { ...C.s, sketch: { ...C.s.sketch, circles: [...C.s.sketch.circles, { id, c: C.id, r }] } };
    if (rim.ref) s = rule(s, "coincident", rim.ref, id);
    if (commit(s)) { sel = new Set([id]); refresh(); }
  }
  function addSlotHere(from: Anchor, to: Anchor) {
    if (dist(from.p, to.p) * view.k < 6) { toast("L'asola è troppo corta"); return; }
    let n = 1;
    while ([...doc.slots, ...S.slots].some((k) => k.name === `S${n}`)) n++;
    const A = place(S, from, `S${n}a`), B = place(A.s, to, `S${n}b`), size = Math.max(...S.points.map((p) => Math.hypot(p.x, p.y)));
    const id = free("s", [...doc.slots, ...B.s.slots, ...undo.flatMap((u) => (JSON.parse(u) as Shape).slots)]);
    if (commit({ ...B.s, slots: [...B.s.slots, { id, name: `S${n}`, link, a: A.id, b: B.id, width: Math.max(2, Math.round(size * 0.05)) }] })) { sel = new Set([id]); refresh(); }
  }
  function dimension(a: string, b: string | undefined, at: XY | null, prefer: "auto" | "x" | "y" | "angle" = "auto") {
    picks = [];
    const arc = b === undefined ? S.slots.find((k) => k.id === a && k.c) : undefined;
    const c = arc ? newDimension(S, arc.c!, arc.a) : newDimension(S, a, b, prefer);
    if (!c) { toast("Questi elementi non si possono quotare insieme"); refresh(); return; }
    if (c.type === "distance" && c.b !== undefined && !c.axis && c.value! < 1e-9 && !c.sign) { toast("I due punti coincidono"); refresh(); return; }
    const probe = { ...c, id: "" }, an = dimAnchor(S, probe);
    if (at && an) { const o = "vertex" in an ? an.vertex : "center" in an ? an.center : { x: (an.a.x + an.b.x) / 2, y: (an.a.y + an.b.y) / 2 }; c.off = [at.x - o.x, at.y - o.y]; }
    const r = addConstraint(S, c);
    if (!r.ok) { toast(r.why === "redundant" ? `Misura già determinata dalle altre quote: vale ${show(c.value!)}${c.type === "angle" ? "°" : " mm"}` : "Questa quota non è compatibile con le altre"); refresh(); return; }
    if (commit(r.shape)) { sel = new Set([r.id]); refresh(); openInput(r.id); }
  }
  function angleOf3(a: string, v: string, b: string) {
    let s = structuredClone(S);
    const line = (p: string) => { const l = s.sketch.lines.find((x) => (x.a === v && x.b === p) || (x.a === p && x.b === v)); if (l) return l.id; const id = free("r", s.sketch.lines); s.sketch.lines.push({ id, a: v, b: p }); return id; };
    const r1 = line(a), r2 = line(b), old = S;
    S = s;
    const n = undo.length;
    dimension(r1, r2, null, "angle");
    // un solo passo di annulla, e niente linee orfane se la quota è stata rifiutata
    if (undo.length > n) undo[undo.length - 1] = JSON.stringify(old); else { S = old; refresh(); }
  }
  function changeValue(id: string, text: string): boolean {
    const c = S.sketch.cons.find((x) => x.id === id), v = parseNum(text);
    if (!c) return false;
    if (!Number.isFinite(v) || v < 0 || (c.type === "angle" ? v > 360 : v === 0 && (!c.sign || c.type === "radius")) || v > 1e6) { toast("Valore non valido"); return false; }
    if (Math.abs(v - (c.value ?? 0)) < 1e-9) return true;
    return commit(setValue(S, id, v), `Con ${show(v)}${c.type === "angle" ? "°" : " mm"} le altre quote non si possono rispettare`);
  }

  // --- coordinate e puntamento --------------------------------------------------------------
  const toWorld = (e: { clientX: number; clientY: number }): XY => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.k, y: -(e.clientY - r.top - view.y) / view.k }; };
  const pointAt = (id: string): XY | undefined => S.points.find((p) => p.id === id) ?? S.sketch.nodes.find((p) => p.id === id);
  const grid = () => { let s = 1; while (s * view.k < 9) s *= String(s)[0] === "2" ? 2.5 : 2; return s; };
  function nearPoint(w: XY, not?: string): string | null {
    let best: string | null = null, d = 11 / view.k;
    for (const p of [...S.points, ...S.sketch.nodes]) if (p.id !== not) { const e = dist(p, w); if (e < d) { d = e; best = p.id; } }
    return best;
  }
  function nearCurves(w: XY, axes = false): string[] {
    const out: { id: string; d: number }[] = [], tol = 7 / view.k;
    for (const l of [...S.sketch.lines, ...(axes ? [{ id: "X" }, { id: "Y" }] : [])]) {
      const e = entity(S, l.id);
      if (e?.kind !== "line") continue;
      const L = dist(e.a, e.b) || 1, ux = (e.b.x - e.a.x) / L, uy = (e.b.y - e.a.y) / L, t = (w.x - e.a.x) * ux + (w.y - e.a.y) * uy, d = Math.abs((w.x - e.a.x) * uy - (w.y - e.a.y) * ux);
      if (d < tol && (l.id === "X" || l.id === "Y" || (t > -tol && t < L + tol))) out.push({ id: l.id, d: d + (axes && l.id.length === 1 ? tol : 0) });
    }
    for (const c of S.sketch.circles) { const d = Math.abs(dist(pointAt(c.c)!, w) - c.r); if (d < tol) out.push({ id: c.id, d }); }
    return out.sort((a, b) => a.d - b.d).map((x) => x.id);
  }
  function slotAt(w: XY): string | null {
    const k = S.slots.find((x) => { const p = slotPath(pointAt(x.a)!, pointAt(x.b)!, x.c ? pointAt(x.c) : undefined); return dist(nearestInSlot(p, w), w) < Math.max(x.width / 2, 6 / view.k); });
    return k?.id ?? null;
  }
  function labelAt(e: { clientX: number; clientY: number }): string | null {
    const t = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x instanceof SVGElement && x.closest("[data-dim]"));
    return t?.closest<SVGElement>("[data-dim]")?.dataset.dim ?? null;
  }
  const pick = (w: XY): string | null => nearPoint(w) ?? nearCurves(w)[0] ?? slotAt(w) ?? nearCurves(w, true)[0] ?? null;
  function anchor(w: XY, e: { altKey: boolean }): Anchor {
    const ref = nearPoint(w);
    if (ref) { const { x, y } = pointAt(ref)!; return { ref, p: { x, y }, on: [] }; }
    const on = e.altKey ? [] : nearCurves(w).slice(0, 2);
    if (on.length) return { p: w, on };
    const g = grid(), r = (v: number) => (e.altKey ? Math.round(v * 1000) / 1000 : Math.round(v / g) * g);
    const p = { x: r(w.x), y: r(w.y) };
    if (first && tool === "line" && !e.altKey) {
      // allineamento con il primo estremo
      const dx = w.x - first.p.x, dy = w.y - first.p.y;
      if (Math.abs(dy) < 0.06 * Math.abs(dx)) p.y = first.p.y; else if (Math.abs(dx) < 0.06 * Math.abs(dy)) p.x = first.p.x;
    }
    return { p, on: [] };
  }

  // --- disegno -----------------------------------------------------------------------------
  function dimSvg(c: MConstraint): string {
    const an = dimAnchor(S, c), k = 1 / view.k;
    if (!an) return "";
    const cls = `e-dim${sel.has(c.id) ? " sel" : ""}`, text = (x: number, y: number, t: string) => { const w = (t.length * 7.4 + 8) * k; return `<rect class="e-tag" x="${n2(x - w / 2)}" y="${n2(-y - 9 * k)}" width="${n2(w)}" height="${n2(18 * k)}" rx="${n2(3 * k)}"/><text x="${n2(x)}" y="${n2(-y + 4.3 * k)}" font-size="${n2(12.5 * k)}">${t}</text>`; };
    const line = (a: XY, b: XY) => `M${n2(a.x)} ${n2(-a.y)}L${n2(b.x)} ${n2(-b.y)}`, wrap = (d: string, t: string) => `<g class="${cls}" data-dim="${c.id}"><path stroke-width="${n2(1.1 * k)}" d="${d}"/>${t}</g>`;
    const tip = (p: XY, ux: number, uy: number) => line(p, { x: p.x + (ux * 8 - uy * 3) * k, y: p.y + (uy * 8 + ux * 3) * k }) + line(p, { x: p.x + (ux * 8 + uy * 3) * k, y: p.y + (uy * 8 - ux * 3) * k });
    const val = show(c.value ?? 0);
    if ("center" in an) {
      const o = c.off ?? [an.r * 0.7 + 26 * k, an.r * 0.7 + 18 * k], L = Math.hypot(...o) || 1, e = { x: an.center.x + (o[0] / L) * an.r, y: an.center.y + (o[1] / L) * an.r }, p = { x: an.center.x + o[0], y: an.center.y + o[1] };
      return wrap(line(L > an.r ? p : an.center, e) + tip(e, (o[0] / L) * (L > an.r ? 1 : -1), (o[1] / L) * (L > an.r ? 1 : -1)), text(p.x, p.y, `R ${val}`));
    }
    if ("vertex" in an) {
      const mid = (an.from + an.to) / 2, o = c.off ?? [46 * k * Math.cos(mid), 46 * k * Math.sin(mid)], R = Math.max(14 * k, Math.hypot(...o)), v = an.vertex, at = (t: number): XY => ({ x: v.x + R * Math.cos(t), y: v.y + R * Math.sin(t) }), a = at(an.from), b = at(an.to), ccw = an.to > an.from;
      return wrap(`M${n2(a.x)} ${n2(-a.y)}A${n2(R)} ${n2(R)} 0 ${Math.abs(an.to - an.from) > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${n2(b.x)} ${n2(-b.y)}` + line(v, a) + line(v, b), text(v.x + o[0], v.y + o[1], `${val}°`));
    }
    const { a, b } = an, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let ux = b.x - a.x, uy = b.y - a.y;
    if (c.axis === "x") uy = 0; else if (c.axis === "y") ux = 0;
    const L = Math.hypot(ux, uy);
    if (L > 1e-9) { ux /= L; uy /= L; } else { ux = c.axis === "y" ? 0 : 1; uy = c.axis === "y" ? 1 : 0; }
    let nx = -uy, ny = ux;
    if (!c.off) { const g = bounds(S.points)!, away = (m.x - (g.x0 + g.x1) / 2) * nx + (m.y - (g.y0 + g.y1) / 2) * ny; if (away < -1e-6 || (Math.abs(away) <= 1e-6 && ny > 0)) { nx = -nx; ny = -ny; } }
    const lane = 30 + 20 * (S.sketch.cons.filter(isDim).findIndex((x) => x.id === c.id) % 3), o = c.off ?? [nx * lane * k, ny * lane * k], h = o[0] * nx + o[1] * ny, along = o[0] * ux + o[1] * uy;
    const on = (p: XY): XY => { const t = (p.x - m.x) * ux + (p.y - m.y) * uy; return { x: m.x + ux * t + nx * h, y: m.y + uy * t + ny * h }; }, A = on(a), B = on(b), w = { x: m.x + ux * along + nx * h, y: m.y + uy * along + ny * h };
    const out = Math.abs(along) > L / 2 ? line(along > 0 ? B : A, w) : "";
    return wrap(line(a, A) + line(b, B) + line(A, B) + out + tip(A, ux, uy) + tip(B, -ux, -uy), text(w.x, w.y, val));
  }
  function marks(): string {
    const k = 1 / view.k, count = new Map<string, number>(), out: string[] = [];
    for (const c of S.sketch.cons) if (!isDim(c) && c.type !== "coincident") for (const id of c.type === "midpoint" ? [c.a] : [c.a, ...(c.b ? [c.b] : [])]) {
      const e = entity(S, id);
      if (!e || id === "X" || id === "Y") continue;
      const i = count.get(id) ?? 0;
      count.set(id, i + 1);
      const p = e.kind === "point" ? { x: e.p.x + 12 * k, y: e.p.y - 12 * k } : e.kind === "circle" ? { x: e.c.x, y: e.c.y - e.r - 10 * k } : { x: (e.a.x + e.b.x) / 2 + 10 * k, y: (e.a.y + e.b.y) / 2 + 10 * k };
      out.push(`<text class="e-mark${sel.has(c.id) ? " sel" : ""}" x="${n2(p.x + i * 13 * k)}" y="${n2(-p.y)}" font-size="${n2(12 * k)}">${RULES.find((r) => r.type === c.type)!.mark}</text>`);
    }
    return out.join("");
  }
  let state = freedom(S);
  function draw() {
    const k = 1 / view.k, lit = (id: string) => (sel.has(id) || picks.includes(id) ? " sel" : id === hover ? " over" : ""), W = svg.clientWidth, H = svg.clientHeight;
    const x0 = -view.x * k, x1 = (W - view.x) * k, y0 = -view.y * k, y1 = (H - view.y) * k;
    const d: MechDoc = { ...emptyDoc(), points: S.points.map((p) => ({ ...p, kind: "free", trace: false })), links: [{ id: link, name: "", points: S.points.map((p) => p.id) }], slots: S.slots };
    let h = `<path class="e-axis${lit("X")}" stroke-width="${n2(k)}" d="M${n2(x0)} 0H${n2(x1)}"/><path class="e-axis${lit("Y")}" stroke-width="${n2(k)}" d="M0 ${n2(y0)}V${n2(y1)}"/>`;
    h += drawMechanism(d, (id) => pointAt(id)!, { k, sel: new Set([...sel, ...picks]) });
    for (const l of S.sketch.lines) { const a = pointAt(l.a)!, b = pointAt(l.b)!; h += `<path class="e-line${state.fixed.has(l.a) && state.fixed.has(l.b) ? " done" : ""}${lit(l.id)}" stroke-width="${n2(1.5 * k)}" stroke-dasharray="${n2(8 * k)} ${n2(4 * k)}" d="M${n2(a.x)} ${n2(-a.y)}L${n2(b.x)} ${n2(-b.y)}"/>`; }
    for (const c of S.sketch.circles) { const o = pointAt(c.c)!; h += `<circle class="e-line${state.fixed.has(c.id) ? " done" : ""}${lit(c.id)}" stroke-width="${n2(1.5 * k)}" stroke-dasharray="${n2(8 * k)} ${n2(4 * k)}" cx="${n2(o.x)}" cy="${n2(-o.y)}" r="${n2(c.r)}"/>`; }
    for (const p of S.sketch.nodes) h += `<rect class="e-node${state.fixed.has(p.id) ? " done" : ""}${lit(p.id)}" x="${n2(p.x - 3 * k)}" y="${n2(-p.y - 3 * k)}" width="${n2(6 * k)}" height="${n2(6 * k)}"/>`;
    for (const p of S.points) if (!state.fixed.has(p.id) || lit(p.id)) h += `<circle class="e-free${state.fixed.has(p.id) ? " done" : ""}${lit(p.id)}" stroke-width="${n2(1.5 * k)}" cx="${n2(p.x)}" cy="${n2(-p.y)}" r="${n2(8 * k)}"/>`;
    h += S.sketch.cons.filter(isDim).map(dimSvg).join("") + marks();
    if (first && cursor) {
      const a = first.p, b = cursor.p;
      h += tool === "circle" ? `<circle class="e-ghost" stroke-width="${n2(1.5 * k)}" cx="${n2(a.x)}" cy="${n2(-a.y)}" r="${n2(dist(a, b))}"/>` : `<path class="e-ghost" stroke-width="${n2(1.5 * k)}" d="M${n2(a.x)} ${n2(-a.y)}L${n2(b.x)} ${n2(-b.y)}"/>`;
      const t = tool === "circle" ? `R ${show(Math.round(dist(a, b) * 10) / 10)}` : show(Math.round(dist(a, b) * 10) / 10);
      h += `<text class="e-mark sel" x="${n2(b.x + 12 * k)}" y="${n2(-b.y - 12 * k)}" font-size="${n2(12.5 * k)}">${t}</text>`;
    }
    if (cursor && (cursor.ref || cursor.on.length)) h += `<circle class="e-snap" stroke-width="${n2(1.5 * k)}" cx="${n2(cursor.p.x)}" cy="${n2(-cursor.p.y)}" r="${n2(10 * k)}"/>`;
    layer.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    layer.innerHTML = h;
    if (editing) seatInput();
  }
  function fit() {
    const pts: XY[] = [...S.points, ...S.sketch.nodes, ...S.sketch.circles.flatMap((c) => { const o = pointAt(c.c)!; return [{ x: o.x - c.r, y: o.y - c.r }, { x: o.x + c.r, y: o.y + c.r }]; })], b = bounds(pts)!, W = svg.clientWidth, H = svg.clientHeight;
    view.k = Math.min(12, Math.max(0.05, Math.min((W - 190) / Math.max(20, b.x1 - b.x0), (H - 220) / Math.max(20, b.y1 - b.y0))));
    view.x = W / 2 - ((b.x0 + b.x1) / 2) * view.k; view.y = H / 2 + ((b.y0 + b.y1) / 2) * view.k;
    draw();
  }
  function zoom(f: number, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) { const k = Math.min(80, Math.max(0.05, view.k * f)), r = k / view.k; view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.k = k; draw(); }

  // --- valore scritto accanto alla quota -----------------------------------------------------
  function openInput(id: string) {
    const c = S.sketch.cons.find((x) => x.id === id);
    if (!c || locked) return;
    editing = id;
    const input = el("input", { type: "text", inputMode: "decimal", value: show(c.value ?? 0) });
    input.setAttribute("aria-label", "Valore della quota");
    const plain = c.type === "distance" && c.b !== undefined && [c.a, c.b].every((r) => entity(S, r)?.kind === "point");
    const pickAxis = el("select", {}, ...[["auto", "Allineata"], ["x", "Orizzontale"], ["y", "Verticale"]].map(([v, t]) => el("option", { value: v!, textContent: t! })));
    pickAxis.setAttribute("aria-label", "Direzione della quota");
    pickAxis.value = c.axis ?? "auto";
    pickAxis.onchange = () => { const v = pickAxis.value as "auto" | "x" | "y"; closeInput(); redirect(id, v); };
    box.replaceChildren(input, el("span", { textContent: c.type === "angle" ? "°" : "mm" }), ...(plain ? [pickAxis] : []));
    box.onsubmit = (e) => { e.preventDefault(); if (changeValue(id, input.value)) { closeInput(); if (tool === "select") sel = new Set([id]); refresh(); } else input.select(); };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") { closeInput(); refresh(); } };
    box.hidden = false;
    seatInput(); input.focus(); input.select();
  }
  // uscendo dalla casella il valore scritto vale come con Invio
  box.addEventListener("focusout", (e) => {
    const id = editing, input = box.querySelector("input");
    if (!id || !input || box.contains(e.relatedTarget as Node | null)) return;
    const v = input.value;
    closeInput(); changeValue(id, v);
  });
  function seatInput() {
    const t = layer.querySelector<SVGGraphicsElement>(`[data-dim="${editing}"] text`)?.getBoundingClientRect(), r = svg.getBoundingClientRect();
    if (!t) { closeInput(); return; }
    box.style.left = `${Math.max(4, Math.min(r.width - box.offsetWidth - 4, t.x + t.width / 2 - r.x - 40))}px`; box.style.top = `${Math.max(4, Math.min(r.height - 40, t.y - r.y - 8))}px`;
  }
  function closeInput() { editing = null; box.hidden = true; box.replaceChildren(); }
  /** la stessa distanza misurata in un'altra direzione */
  function redirect(id: string, axis: "auto" | "x" | "y") {
    const c = S.sketch.cons.find((x) => x.id === id)!, s = removeFromShape(S, new Set([id])), n = newDimension(s, c.a, c.b, axis)!, r = addConstraint(s, n);
    if (!r.ok) { toast("In questa direzione la misura è già determinata"); refresh(); return; }
    if (commit(r.shape)) { sel = new Set([r.id]); refresh(); openInput(r.id); }
  }

  // --- vincoli sulla selezione ----------------------------------------------------------------
  function ruleFor(type: ConstraintType): Omit<MConstraint, "id"> | null {
    const ids = [...sel].filter((id) => !id.startsWith("q")), kinds = ids.map((id) => entity(S, id)?.kind), [a, b] = ids as [string, string], [ka, kb] = kinds, two = ids.length === 2;
    switch (type) {
      case "horizontal": case "vertical": return ids.length === 1 && ka === "line" ? { type, a } : two && ka === "point" && kb === "point" ? { type, a, b } : null;
      case "parallel": case "perpendicular": return two && ka === "line" && kb === "line" ? { type, a, b } : null;
      case "coincident": return two && ka === "point" ? { type, a, b } : two && kb === "point" ? { type, a: b, b: a } : null;
      case "midpoint": return two && ka === "point" && kb === "line" ? { type, a, b } : two && ka === "line" && kb === "point" ? { type, a: b, b: a } : null;
      case "equal": return two && ka === kb && ka !== "point" && ka ? { type, a, b } : null;
      case "tangent": {
        if (!two || ka === "point" || kb === "point" || (ka === "line" && kb === "line")) return null;
        const [l, c] = ka === "line" ? [a, b] : [b, a], L = entity(S, l)!, C = entity(S, c)!;
        if (L.kind === "line" && C.kind === "circle") return { type, a: l, b: c, sign: (L.b.x - L.a.x) * (C.c.y - L.a.y) - (L.b.y - L.a.y) * (C.c.x - L.a.x) < 0 ? -1 : 1 };
        if (L.kind === "circle" && C.kind === "circle") return { type, a: l, b: c, sign: dist(L.c, C.c) > Math.max(L.r, C.r) ? 1 : -1 };
        return null;
      }
      default: return null;
    }
  }
  function remove(ids = sel) {
    if (!ids.size) return;
    const frame = S.points.slice(0, 2);
    if (frame.some((p) => ids.has(p.id))) { toast(`${frame[0]!.name} e ${frame[1]!.name} danno il riferimento dell'elemento: si eliminano dal foglio`); return; }
    if (commit(removeFromShape(S, ids))) { clean(); refresh(); }
  }

  // --- pannelli ------------------------------------------------------------------------------
  const nameOf = (id: string): string => id === "X" ? "asse X" : id === "Y" ? "asse Y" : S.points.find((p) => p.id === id)?.name ?? (S.slots.find((k) => k.id === id) ? `asola ${S.slots.find((k) => k.id === id)!.name}` : /^r/.test(id) ? `linea ${id.slice(1)}` : /^k/.test(id) ? `cerchio ${id.slice(1)}` : `nodo ${id.slice(1)}`);
  const conName = (c: MConstraint) => c.type === "radius" ? `Raggio ${nameOf(c.a)}` : c.type === "angle" ? `Angolo ${nameOf(c.a)} / ${nameOf(c.b!)}` : c.type === "distance"
    ? c.b === undefined ? `Lunghezza ${nameOf(c.a)}` : `${c.axis === "x" ? "Orizzontale" : c.axis === "y" ? "Verticale" : "Distanza"} ${nameOf(c.a)} – ${nameOf(c.b)}`
    : `${RULES.find((r) => r.type === c.type)!.name}: ${nameOf(c.a)}${c.b ? `, ${nameOf(c.b)}` : ""}`;
  function button(text: string, run: () => void, cls = "", off = false) { const b = el("button", { type: "button", textContent: text, className: cls, disabled: off }); b.onclick = run; return b; }
  const note = (t: string) => el("p", { className: "panel-note", textContent: t }), h3 = (t: string) => el("h3", { textContent: t });
  function field(label: string, value: string, unit: string, apply: (s: string) => boolean | void) {
    const input = el("input", { type: "text", value, disabled: locked });
    input.setAttribute("aria-label", label);
    input.onchange = () => { if (apply(input.value) === false) refresh(); };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); };
    return el("label", { className: "field" }, el("span", { textContent: label }), unit ? el("span", { className: "unit" }, input, el("span", { textContent: unit })) : input);
  }
  function picked(): Node[] {
    if (sel.size !== 1) return sel.size > 1 ? [h3(`${sel.size} elementi scelti`), note([...sel].map((id) => nameOf(id)).join(", ")), el("div", { className: "actions" }, button("Elimina", () => remove(), "danger", locked))] : [];
    const id = [...sel][0]!, p = S.points.find((x) => x.id === id), k = S.slots.find((x) => x.id === id), c = S.sketch.circles.find((x) => x.id === id), con = S.sketch.cons.find((x) => x.id === id), frame = S.points.slice(0, 2).some((x) => x.id === id);
    const out: Node[] = [h3(con ? conName(con) : p ? `Punto ${p.name}` : nameOf(id))];
    if (p) out.push(field("Nome", p.name, "", (t) => { const n = t.trim(); if (!n) return false; return commit({ ...S, points: S.points.map((x) => (x.id === id ? { ...x, name: n.slice(0, 60) } : x)) }); }), note(`X ${show(p.x)} mm, Y ${show(p.y)} mm`));
    if (k) {
      const c0 = el("select", { disabled: locked }, el("option", { value: "", textContent: "Diritta" }), ...[...core(), ...S.sketch.nodes].filter((x) => x.id !== k.a && x.id !== k.b).filter((x) => x.id.startsWith("p")).map((x) => el("option", { value: x.id, textContent: `Arco con centro ${nameOf(x.id)}` })));
      c0.value = k.c ?? ""; c0.setAttribute("aria-label", "Forma dell'asola");
      c0.onchange = () => {
        const s = structuredClone(S), t = s.slots.find((x) => x.id === id)!;
        if (c0.value) t.c = c0.value; else delete t.c;
        // un'asola ad arco non è più una linea: le quote che la usavano come tale decadono
        if (t.c) s.sketch.cons = s.sketch.cons.filter((x) => x.a !== id && x.b !== id);
        commit(solveShape(s), "Con questo centro le quote non si possono rispettare");
      };
      out.push(field("Larghezza", show(k.width), "mm", (t) => { const n = parseNum(t); if (!(n > 0)) { toast("Valore non valido"); return false; } return commit({ ...S, slots: S.slots.map((x) => (x.id === id ? { ...x, width: n } : x)) }); }), el("label", { className: "field" }, el("span", { textContent: "Forma" }), c0));
      const w = slotPath(pointAt(k.a)!, pointAt(k.b)!, k.c ? pointAt(k.c) : undefined);
      out.push(note(w.arc ? `Raggio ${show(w.radius)} mm, apertura ${show(((w.length / w.radius) * 180) / Math.PI)}°` : `Interasse ${show(w.length)} mm`));
    }
    if (c && !S.sketch.cons.some((x) => x.type === "radius" && x.a === id)) out.push(note(`Raggio ${show(c.r)} mm, non quotato`));
    if (!frame) out.push(el("div", { className: "actions" }, button("Elimina", () => remove(), "danger", locked)));
    return out;
  }
  function row(c: MConstraint, input: boolean) {
    const x = button("✕", () => { if (commit(removeFromShape(S, new Set([c.id])))) { clean(); refresh(); } }, "icon", locked);
    x.setAttribute("aria-label", `Togli ${conName(c)}`);
    const name = button(conName(c), () => { sel = new Set([c.id]); refresh(); }, "link"), li = el("li", { className: sel.has(c.id) ? "on" : "" }, name);
    if (input) {
      const v = el("input", { type: "text", inputMode: "decimal", value: show(c.value ?? 0), disabled: locked });
      v.setAttribute("aria-label", conName(c));
      v.onchange = () => { if (!changeValue(c.id, v.value)) refresh(); };
      v.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") v.blur(); };
      li.append(el("span", { className: "unit" }, v, el("span", { textContent: c.type === "angle" ? "°" : "mm" })));
    }
    li.append(x);
    return li;
  }
  function refresh() {
    state = freedom(S);
    q("#el-title").textContent = title();
    const st = q("#el-state");
    st.className = `status ${locked || !state.dof ? "ok" : "warning"}`;
    st.textContent = locked ? "Bloccato" : state.dof ? (state.dof === 1 ? "Manca 1 quota" : `Mancano ${state.dof} quote`) : "Definito del tutto";
    const acts = q("#el-actions"), icon = (name: string, path: string, run: () => void, off: boolean) => { const b = button("", run, "ic", off); b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${path}</svg>`; b.title = name; b.setAttribute("aria-label", name); return b; };
    const cancel = button("Annulla", () => { if (JSON.stringify(S) !== opened && !cancel.dataset.sure) { cancel.dataset.sure = "1"; cancel.textContent = "Scarto le modifiche?"; return; } close(); });
    acts.replaceChildren(...(locked
      ? [button("Sblocca", () => { locked = false; refresh(); }), button("Chiudi", close, "primary")]
      : [icon("Annulla l'ultima modifica", ICON.undo, () => step(undo, redo), !undo.length), icon("Ripeti", ICON.redo, () => step(redo, undo), !redo.length), cancel, button("Chiudi senza bloccare", () => finish(false)), button("Blocca e chiudi", () => finish(true), "primary")]));
    const g = el("div", { className: "palette-grid" });
    for (const t of TOOLS) {
      const b = el("button", { type: "button", className: `palette-item${t.id === tool ? " on" : ""}`, title: `${t.name} (${t.key.toUpperCase()})`, disabled: locked && t.id !== "select" });
      b.innerHTML = `<svg viewBox="0 0 36 32" width="42" height="37" aria-hidden="true">${t.icon}</svg><span>${t.name}</span>`;
      b.dataset.eltool = t.id;
      b.onclick = () => setTool(t.id);
      g.append(b);
    }
    const r = el("div", { className: "el-rules" });
    for (const x of RULES) { const c = ruleFor(x.type), b = button("", () => { const n = ruleFor(x.type); if (!n) return; const a = addConstraint(S, n); if (a.ok) commit(a.shape); else toast(a.why === "redundant" ? "Vincolo già rispettato dagli altri" : "Questo vincolo non è compatibile con gli altri"); }, "", !c || locked); b.append(el("b", { textContent: x.mark }), x.name); r.append(b); }
    tools.replaceChildren(el("div", { className: "palette-title", textContent: "Strumenti" }), g, el("div", { className: "palette-title", textContent: "Vincoli" }), r, el("p", { className: "palette-note", textContent: "Per i vincoli scegli prima gli elementi. Maiusc + clic ne sceglie più di uno." }));
    const dims = S.sketch.cons.filter(isDim), rules = S.sketch.cons.filter((c) => !isDim(c)), top = side.scrollTop;
    side.replaceChildren(...picked(), h3("Quote"), dims.length ? el("ul", { className: "el-list" }, ...dims.map((c) => row(c, true))) : note("Nessuna quota. Premi Quota e scegli due punti."),
      ...(rules.length ? [h3("Vincoli"), el("ul", { className: "el-list" }, ...rules.map((c) => row(c, false)))] : []),
      note(state.dof && !locked ? "I punti cerchiati e le linee in blu si possono ancora muovere: trascinali o quotali." : "Ogni misura è determinata."),
      note(`L'origine è in ${S.points[0]!.name} e l'asse X passa per ${S.points[1]!.name}. Le geometrie tratteggiate servono solo a quotare: nel foglio non compaiono.`));
    side.scrollTop = top;
    const tip = TOOLS.find((t) => t.id === tool)!.hint, extra = tool === "dim" && picks.length ? `${nameOf(picks[0]!)} scelto: fai clic sul secondo elemento, o nel vuoto per quotarlo da solo.` : tool === "angle" && picks.length === 1 ? "Ora la seconda linea, o il punto al vertice." : tool === "angle" && picks.length === 2 ? "Ora il terzo punto." : "";
    hint.hidden = !tip; hint.textContent = `${extra || tip} Esc per finire.`;
    svg.classList.toggle("tool", tool !== "select");
    draw();
  }
  function setTool(t: Tool) { if (locked && t !== "select") return; tool = t; picks = []; first = null; cursor = null; sel.clear(); closeInput(); refresh(); }
  function finish(lock: boolean) {
    const err = done(S, lock);
    if (err) { toast(err); return; }
    close();
  }
  function close() { open = false; root.hidden = true; root.replaceChildren(); document.removeEventListener("keydown", keys); seen.disconnect(); }

  // --- puntatore -----------------------------------------------------------------------------
  let drag: { kind: "pan"; x: number; y: number; moved: boolean } | { kind: "move"; id: string; before: string; start: XY; moved: boolean } | { kind: "label"; id: string; before: string; start: XY; off: [number, number]; moved: boolean } | null = null, downAt: XY = { x: 0, y: 0 }, last: { id: string | null; t: number } = { id: null, t: 0 };
  // il clic che crea una quota apre la sua casella: non deve toglierle subito il fuoco
  svg.addEventListener("mousedown", (e) => e.preventDefault());
  svg.addEventListener("pointerdown", (e) => {
    if (editing) { (document.activeElement as HTMLElement | null)?.blur(); }
    svg.setPointerCapture(e.pointerId);
    downAt = { x: e.clientX, y: e.clientY };
    const w = toWorld(e);
    if (e.button === 1) { e.preventDefault(); drag = { kind: "pan", x: e.clientX, y: e.clientY, moved: false }; return; }
    if (e.button !== 0) return;
    if (tool === "select") {
      const point = nearPoint(w), label = point ? null : labelAt(e), id = label ?? pick(w), twice = !!label && last.id === label && e.timeStamp - last.t < 400;
      last = { id: label, t: e.timeStamp };
      if (twice) { sel = new Set([label]); refresh(); openInput(label); return; }
      if (e.shiftKey && id) { if (sel.has(id)) sel.delete(id); else sel.add(id); refresh(); return; }
      if (!id) { drag = { kind: "pan", x: e.clientX, y: e.clientY, moved: false }; return; }
      sel = new Set([id]);
      if (label) {
        const c = S.sketch.cons.find((x) => x.id === label)!, t = layer.querySelector<SVGGraphicsElement>(`[data-dim="${label}"] text`)!.getBoundingClientRect(), p = toWorld({ clientX: t.x + t.width / 2, clientY: t.y + t.height / 2 }), an = dimAnchor(S, c)!;
        const o = "vertex" in an ? an.vertex : "center" in an ? an.center : { x: (an.a.x + an.b.x) / 2, y: (an.a.y + an.b.y) / 2 };
        drag = { kind: "label", id: label, before: JSON.stringify(S), start: w, off: [p.x - o.x, p.y - o.y], moved: false };
      } else drag = { kind: "move", id, before: JSON.stringify(S), start: w, moved: false };
      refresh();
      return;
    }
    if (tool === "dim" || tool === "angle") {
      const id = pick(w);
      if (!id) { if (tool === "dim" && picks.length === 1) dimension(picks[0]!, undefined, w); return; }
      if (picks.includes(id)) { if (tool === "dim") dimension(id, undefined, null); return; }
      picks.push(id);
      const kinds = picks.map((x) => entity(S, x)?.kind);
      if (tool === "dim" && picks.length === 2) dimension(picks[0]!, picks[1], null);
      else if (tool === "angle" && kinds.includes("circle")) { picks = []; toast("L'angolo si misura tra linee o tra tre punti"); refresh(); }
      else if (tool === "angle" && picks.length === 2 && kinds.every((x) => x === "line")) dimension(picks[0]!, picks[1], null, "angle");
      else if (tool === "angle" && picks.length === 2 && kinds.includes("line")) { picks = []; toast("Scegli due linee, oppure tre punti"); refresh(); }
      else if (tool === "angle" && picks.length === 3) { const [a, v, b] = picks as [string, string, string]; angleOf3(a, v, b); }
      else refresh();
      return;
    }
    const a = anchor(w, e);
    if (tool === "hole") { const r = place(S, a, freeName()); if (commit(r.s)) { sel = new Set([r.id]); refresh(); } return; }
    if (!first) { first = a; cursor = a; draw(); return; }
    second(a, e.altKey);
  });
  function second(a: Anchor, alt: boolean) {
    const f = first!;
    first = null; cursor = null;
    if (tool === "line") { if (dist(f.p, a.p) * view.k < 4) { draw(); return; } addLine(f, a, alt); } else if (tool === "circle") addCircle(f, a); else addSlotHere(f, a);
  }
  svg.addEventListener("pointermove", (e) => {
    const w = toWorld(e);
    if (!drag) {
      const over = tool === "select" || tool === "dim" || tool === "angle" ? pick(w) : null;
      cursor = tool === "hole" || tool === "slot" || tool === "line" || tool === "circle" ? anchor(w, e) : null;
      if (over !== hover || cursor) { hover = over; draw(); }
      svg.classList.toggle("over", tool === "select" && !!(over ?? labelAt(e)));
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4) return;
    drag.moved = true;
    if (drag.kind === "pan") { view.x += e.clientX - drag.x; view.y += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; draw(); return; }
    const d = drag;
    if (d.kind === "label") { S = { ...S, sketch: { ...S.sketch, cons: S.sketch.cons.map((c) => (c.id === d.id ? { ...c, off: [d.off[0] + w.x - d.start.x, d.off[1] + w.y - d.start.y] } : c)) } }; draw(); return; }
    if (locked) return;
    const g = grid(), t = e.altKey ? w : { x: Math.round(w.x / g) * g, y: Math.round(w.y / g) * g }, pins = new Map<string, XY>(), was = JSON.parse(d.before) as Shape;
    const at = (id: string) => [...was.points, ...was.sketch.nodes].find((p) => p.id === id)!, shift = (id: string) => { const p = at(id); pins.set(id, { x: p.x + w.x - d.start.x, y: p.y + w.y - d.start.y }); };
    const line = S.sketch.lines.find((l) => l.id === d.id) ?? S.slots.find((k) => k.id === d.id), circle = S.sketch.circles.find((c) => c.id === d.id);
    if (line) { shift(line.a); shift(line.b); } else if (circle) pins.set(circle.id, { x: dist(pointAt(circle.c)!, t), y: 0 }); else if (pointAt(d.id)) pins.set(d.id, t); else return;
    S = solveShape(S, pins) ?? S;
    state = freedom(S);
    draw();
  });
  const up = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (first && e.type === "pointerup" && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) { second(anchor(toWorld(e), e), e.altKey); return; }
    if (d?.kind === "pan" && !d.moved && tool === "select") { sel.clear(); refresh(); }
    if (d && d.kind !== "pan" && d.moved && JSON.stringify(S) !== d.before) { if (!locked) { undo.push(d.before); redo = []; } refresh(); }
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const [out, into, all] = root.querySelectorAll<HTMLButtonElement>(".el-zoom button");
  out!.onclick = () => zoom(0.8); into!.onclick = () => zoom(1.25); all!.onclick = fit;
  function keys(e: KeyboardEvent) {
    if ((e.target as HTMLElement).matches("input, select")) return;
    const k = e.key.toLowerCase();
    if (e.key === "Escape") { if (picks.length || first) { picks = []; first = null; cursor = null; refresh(); } else setTool("select"); return; }
    if (e.ctrlKey || e.metaKey) { if (k === "z" || k === "y") { e.preventDefault(); if (k === "y" || e.shiftKey) step(redo, undo); else step(undo, redo); } else if (k === "s") e.preventDefault(); return; }
    if (k === "delete" || k === "backspace") { e.preventDefault(); remove(); return; }
    if (e.key === "Enter" && tool === "dim" && picks.length === 1) { dimension(picks[0]!, undefined, null); return; }
    const t = TOOLS.find((x) => x.key === k);
    if (t && !e.altKey) setTool(t.id);
  }
  document.addEventListener("keydown", keys);
  let width = 0;
  const seen = new ResizeObserver(() => { if (Math.abs(svg.clientWidth - width) > 1) { width = svg.clientWidth; fit(); } else draw(); });
  seen.observe(svg);
  refresh(); fit();
  if (synced) toast(synced === 1 ? "Una quota è stata aggiornata: la forma era cambiata sul foglio" : `${synced} quote sono state aggiornate: la forma era cambiata sul foglio`);
}
