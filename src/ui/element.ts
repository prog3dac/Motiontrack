/** Editor: quote e vincoli di un solo elemento, oppure lo scheletro di riferimento del foglio. */
import { type ConstraintType, degrees, edgesOf, emptyDoc, linkOf, emptySketch, letter, type MBelt, type MConstraint, type MechDoc, type MRef } from "../model/doc";
import { beltRun } from "../model/belts";
import { MAX_TEETH, meshSpan, MIN_TEETH, NEW_TEETH, ringFault } from "../model/gears";
import { contourOf } from "../model/outline";
import { boxes, distanceTo, isFull, momentsOf, movedRef, near, refPath, refsPath } from "../model/refs";
import { MAX_PART, MAX_REFS, withIds } from "../model/dxfread";
import { curves, features, importedNear, nearestOnArc, nearestOnLine, onArc, type SkelArc } from "../model/skeleton";
import { nearestInSlot, slotPath } from "../model/slots";
import { type Anchor, arc as arcFigure, circle, circumcenter, convertRefs, freeId as free, line, type Made, mark, MAX_SOLVED, polygon, rectangle } from "../sim/figures";
import { applyCut, type Cut, cutAt } from "../sim/trim";
import { addConstraint, beltShape, dimAnchor, entity, freedom, isDim, newDimension, removeFromShape, setValue, type Shape, meshShape, missing, shapeOf, skeletonShape, solveShape, type XY } from "../sim/sketch";
import { ICON } from "./commands";
import { geometries, pickDxf } from "./dxfdialog";
import { type Card, hideInfo, hoverSheet } from "./hover";
import { RULE_INFO } from "./infos";
import { closeMenu, isRight, listing, type MenuItem, openMenu } from "./menu";
import { bounds, drawMechanism, fmt } from "./render";
import { MODULE_STEP, type StepOptions, stepSeries, withSteps } from "./steps";

type Tool = "select" | "hole" | "slot" | "point" | "line" | "poly" | "axis" | "circle" | "arc" | "rect" | "polygon" | "dim" | "angle" | "trim" | "shift" | "align";
type RuleId = ConstraintType | "concentric";

/** `only`: strumento del solo elemento o del solo scheletro; `short` è il nome nello scheletro */
const TOOLS: { id: Tool; name: string; short?: string; key: string; icon: string; hint: string; only?: "element" | "skeleton" }[] = [
  { id: "select", name: "Seleziona", key: "v", icon: `<path d="M12 5 L12 23 L17 18.5 L20.5 26 L23.5 24.5 L20 17.5 L26.5 17 Z"/>`, hint: "" },
  { id: "dim", name: "Quota", key: "d", icon: `<path d="M6 8v16M30 8v16M6 16h24M10 13l-4 3 4 3M26 13l4 3-4 3"/>`, hint: "Quota: scegli due elementi (punti, linee, cerchi). Per la lunghezza di una linea o un raggio, scegline uno e poi fai clic nel vuoto." },
  { id: "angle", name: "Angolo", key: "a", icon: `<path d="M7 25 H30 M7 25 L25 7 M20 25 A13 13 0 0 0 16.2 15.8"/>`, hint: "Angolo: scegli due linee, oppure tre punti con il vertice per secondo." },
  { id: "hole", name: "Foro", key: "f", icon: `<circle cx="18" cy="16" r="8"/><path d="M18 5v22M7 16h22" stroke-dasharray="3 2"/>`, hint: "Foro: fai clic dove serve una cerniera. Su una linea o un cerchio, ci resta sopra.", only: "element" },
  { id: "slot", name: "Asola", key: "s", icon: `<path d="M12 11 H24 A5 5 0 0 1 24 21 H12 A5 5 0 0 1 12 11 Z"/>`, hint: "Asola: fai clic sul centro dei due estremi.", only: "element" },
  { id: "point", name: "Punto", key: "p", icon: `<path d="M18 9v14M11 16h14"/>`, hint: "Punto: fai clic dove serve un riferimento.", only: "skeleton" },
  { id: "line", name: "Linea di costruzione", short: "Linea", key: "l", icon: `<path d="M7 25 L29 7" stroke-dasharray="5 3"/><circle cx="7" cy="25" r="1.8"/><circle cx="29" cy="7" r="1.8"/>`, hint: "Linea: fai clic sui due estremi. Vicino all'orizzontale o alla verticale ci si allinea; Alt lo sospende." },
  { id: "poly", name: "Polilinea", key: "o", icon: `<path d="M6 24 L13 9 L21 20 L30 8"/><circle cx="6" cy="24" r="1.8"/><circle cx="13" cy="9" r="1.8"/><circle cx="21" cy="20" r="1.8"/><circle cx="30" cy="8" r="1.8"/>`, hint: "Polilinea: un clic per ogni vertice. Si chiude tornando sul primo punto.", only: "skeleton" },
  { id: "axis", name: "Asse", key: "e", icon: `<path d="M5 27 L31 5" stroke-dasharray="8 3 1.5 3"/>`, hint: "Asse: fai clic sui due estremi. È una linea a tratto e punto, comoda per le simmetrie.", only: "skeleton" },
  { id: "circle", name: "Cerchio di costruzione", short: "Circonferenza", key: "c", icon: `<circle cx="18" cy="16" r="10" stroke-dasharray="5 3"/><circle cx="18" cy="16" r="1.5"/>`, hint: "Circonferenza: fai clic sul centro, poi sul raggio." },
  { id: "arc", name: "Arco di costruzione", short: "Arco", key: "r", icon: `<path d="M7 24 A13 13 0 0 1 29 24" stroke-dasharray="5 3"/><circle cx="7" cy="24" r="1.8"/><circle cx="29" cy="24" r="1.8"/>`, hint: "Arco: fai clic sui due estremi, poi su un punto dell'arco." },
  { id: "rect", name: "Rettangolo di costruzione", short: "Rettangolo", key: "t", icon: `<rect x="7" y="9" width="22" height="14" stroke-dasharray="5 3"/>`, hint: "Rettangolo: fai clic su due angoli opposti." },
  { id: "polygon", name: "Poligono di costruzione", short: "Poligono", key: "g", icon: `<path d="M18 5 L28 10.5 V21.5 L18 27 L8 21.5 V10.5 Z" stroke-dasharray="5 3"/>`, hint: "Poligono regolare: scegli i lati nel pannello, poi fai clic sul centro e su un vertice." },
  { id: "trim", name: "Taglia", key: "x", icon: `<path d="M6 21 H30" stroke-dasharray="9 6"/><path d="M12 27 L20 6 M24 27 L16 6"/>`, hint: "Taglia: fai clic sul tratto da togliere, tra due incroci. In rosso si vede quale sparisce." },
];
const RULES: { type: RuleId; name: string; mark: string; only?: "skeleton" }[] = [
  { type: "horizontal", name: "Orizzontale", mark: "―" }, { type: "vertical", name: "Verticale", mark: "|" },
  { type: "parallel", name: "Parallele", mark: "∥" }, { type: "perpendicular", name: "Perpendicolari", mark: "⊥" },
  { type: "coincident", name: "Coincidenti", mark: "•" }, { type: "tangent", name: "Tangenti", mark: "◯" },
  { type: "equal", name: "Uguali", mark: "=" }, { type: "midpoint", name: "Punto medio", mark: "M" },
  { type: "concentric", name: "Concentriche", mark: "◎" }, { type: "symmetric", name: "Simmetrici", mark: "⇔" },
  { type: "fix", name: "Fisso", mark: "▣", only: "skeleton" },
];

let open = false;
export const elementOpen = () => open;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const parseNum = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? NaN : Number(t); };
const show = (n: number) => { const s = fmt(n, 3); return s.includes(",") ? s.replace(/,?0+$/, "") : s; };
const n2 = (n: number) => String(Math.round(n * 1e4) / 1e4);
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** editor di un elemento. `done` rimette la forma nel meccanismo: restituisce un messaggio se non è possibile */
export const openElement = (doc: MechDoc, link: string, done: (s: Shape) => string | null) => openEditor(doc, link, done);
/** scheletro del foglio. `backdrop` disegna sotto il meccanismo, che qui non si può toccare; `load` chiede subito un DXF da importare */
export const openSkeleton = (doc: MechDoc, backdrop: (k: number) => string, done: (s: Shape) => string | null, load = false) => openEditor(doc, null, done, backdrop, undefined, load);

/** centri di una trasmissione, con il diametro e il lato di ognuno. `backdrop` disegna il meccanismo, con l'origine nel primo centro */
export const openBelt = (doc: MechDoc, belt: MBelt, backdrop: (k: number) => string, done: (s: Shape) => string | null) => openEditor(doc, null, done, backdrop, belt);

const CENTER = { name: "Centro", hint: "Centro: fai clic su un supporto del meccanismo per aggiungerlo alla trasmissione, con una puleggia sul suo albero." };
/** parte nuova da un DXF: i primi due fori danno il riferimento. `done` riceve la forma con l'origine nel primo */
export const openPart = (doc: MechDoc, list: MRef[], done: (s: Shape) => string | null) => openEditor(doc, null, done, undefined, undefined, false, list);

const WHEEL = { name: "Ruota", hint: "Ruota: fai clic su un supporto del meccanismo per montarci una ruota che ingrana con l'ultima. Il supporto si sposta a contatto." };

function openEditor(doc: MechDoc, link: string | null, done: (s: Shape) => string | null, backdrop?: (k: number) => string, belt?: MBelt, load = false, part?: MRef[]): void {
  const world = link === null && !belt && !part, here = world ? "skeleton" : "element", tools0 = TOOLS.filter((t) => (!t.only || t.only === here) && !(belt && t.id === "slot")).map((t) => (belt && t.id === "hole" ? { ...t, ...(belt.module ? WHEEL : CENTER) } : t)), rules0 = RULES.filter((r) => !r.only || r.only === here);
  let S: Shape = part ? { points: [], slots: [], sketch: { ...emptySketch(), refs: part } } : belt ? beltShape(doc, belt) : world ? skeletonShape(doc) : shapeOf(doc, link!), second0: Anchor | null = null, sides = 6, tool: Tool = "select", sel = new Set<string>(), picks: string[] = [], first: Anchor | null = null, cursor: (Anchor & { caught?: boolean }) | null = null;
  let hover: string | null = null, undo: string[] = [], redo: string[] = [], editing: string | null = null;
  const view = { x: 0, y: 0, k: 2 }, autoWidth = link ? linkOf(doc, link)?.width : undefined;
  S = solveShape(S) ?? S;
  // una parte appena letta è già lavoro da non perdere
  const opened = part ? "" : JSON.stringify(S);
  /** finché mancano i due fori di riferimento della parte non si può fare altro */
  const unset = () => !!part && S.points.length < 2;

  // --- struttura ---------------------------------------------------------------------------
  const root = document.querySelector<HTMLElement>("#element")!;
  root.setAttribute("aria-label", world ? "Scheletro di riferimento" : "Editor");
  root.innerHTML = `<header class="el-bar"><b id="el-title"></b><span id="el-state" class="status ok" role="status"></span><span class="spacer"></span><span id="el-actions" class="el-actions"></span></header>
    <aside class="el-tools" aria-label="Strumenti"></aside>
    <main class="el-stage"><svg class="el-canvas" aria-label="${world ? "Scheletro di riferimento" : "Elemento da quotare"}"><g class="el-refs"></g><g></g></svg><div class="hint" role="status" hidden></div><form class="el-input" hidden></form>
      <div class="floating el-zoom"><button type="button" class="ic" aria-label="Riduci" title="Riduci"><svg viewBox="0 0 20 20">${ICON.zoomOut}</svg></button><button type="button" class="ic" aria-label="Ingrandisci" title="Ingrandisci"><svg viewBox="0 0 20 20">${ICON.zoomIn}</svg></button><button type="button" class="ic" aria-label="Adatta" title="Adatta la vista"><svg viewBox="0 0 20 20">${ICON.fit}</svg></button></div></main>
    <aside class="el-side" aria-label="Quote e vincoli"></aside><div class="el-toast" role="status" aria-live="polite"></div>`;
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as unknown as T;
  const svg = q<SVGSVGElement>(".el-canvas"), refLayer = q<SVGGElement>(".el-refs"), layer = q<SVGGElement>(".el-refs + g"), side = q(".el-side"), tools = q(".el-tools"), hint = q(".hint"), box = q<HTMLFormElement>(".el-input");
  root.hidden = false; open = true;
  /** la trasmissione come foglio a parte, con le coordinate di qui */
  const beltDoc = (s: Shape): MechDoc => ({ ...emptyDoc(), points: s.points.map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, kind: "ground", trace: false })), belts: [{ id: belt!.id, name: belt!.name, ...(s.module ? { module: s.module } : {}), wheels: s.points.map((p) => ({ point: p.id, d: p.d!, ...(p.out ? { out: true } : {}), ...(p.z ? { z: p.z } : {}), ...(p.ring ? { ring: true } : {}) })) }] });
  const runOf = (s: Shape) => { const d = beltDoc(s); return beltRun(d, d.belts[0]!); };
  const whole = belt?.module ? "del treno" : belt ? "della trasmissione" : "dell'elemento";
  const title = () => belt ? `Editor · ${belt.module ? "Ingranaggi" : "Trasmissione"} ${belt.name}` : world ? "Scheletro di riferimento" : part && core().length < 2 ? "Editor · Parte nuova da DXF" : `Editor · ${core().length > 2 ? "Corpo" : "Asta"} ${core().map((p) => p.name).join("–")}`;
  const ends = () => new Set(S.slots.flatMap((k) => [k.a, k.b]));
  const core = () => { const e = ends(); return S.points.filter((p) => !e.has(p.id)); };

  let timer = 0;
  function toast(t: string) { const b = q(".el-toast"); b.textContent = t; b.classList.add("show"); clearTimeout(timer); timer = window.setTimeout(() => b.classList.remove("show"), 4200); }

  // --- modifiche ---------------------------------------------------------------------------
  let run: { undo: string; sel: string } | null = null;
  function commit(next: Shape | null, fail = "Con questa modifica le quote non si possono rispettare"): boolean {
    if (!next) { toast(fail); refresh(); return false; }
    const before = JSON.stringify(S);
    if (JSON.stringify(next) !== before) {
      // i passi di seguito con le frecce di un campo si annullano in una volta sola
      const steps = stepSeries();
      if (!steps || run?.sel !== steps || undo[undo.length - 1] !== run.undo) undo.push(before);
      run = steps ? { undo: undo[undo.length - 1]!, sel: steps } : null;
      redo = []; S = next;
    }
    refresh();
    return true;
  }
  function step(from: string[], to: string[]) { const s = from.pop(); if (!s) return; to.push(JSON.stringify(S)); const n = S.points.length; S = JSON.parse(s) as Shape; clean(); refresh(); if (!n !== !S.points.length) fit(); }
  function clean() { knife = null; sel = new Set([...sel].filter((id) => exists(id))); picks = []; first = null; second0 = null; closeInput(); }
  const exists = (id: string) => [...S.points, ...S.slots, ...S.sketch.nodes, ...S.sketch.lines, ...S.sketch.circles, ...S.sketch.arcs, ...S.sketch.cons].some((x) => x.id === id) || !!refAt(id);
  /** geometrie importate: solo lo scheletro ne ha */
  const refs = () => S.sketch.refs ?? [], isRef = (id: string) => /^d\d/.test(id), refAt = (id: string) => { if (!isRef(id)) return undefined; if (indexed !== S.sketch.refs) { indexed = S.sketch.refs; index = new Map(refs().map((r) => [r.id, r])); } return index.get(id); };
  let indexed: Shape["sketch"]["refs"], index = new Map<string, NonNullable<Shape["sketch"]["refs"]>[number]>();
  const freeName = () => { const used = new Set([...doc.points, ...S.points].map((p) => p.name)); let n = 0; while (used.has(letter(n))) n++; return letter(n); };
  const usedPoints = () => [...doc.points, ...S.points, ...undo.flatMap((u) => (JSON.parse(u) as Shape).points)];

  /** punto dell'elemento nella posizione scelta con un clic */
  function place(s: Shape, a: Anchor, name: string): { s: Shape; id: string } {
    let n = structuredClone(s);
    const id = free("p", [...usedPoints(), ...n.points]);
    n.points.push({ id, name, ...a.p });
    for (const b of a.ref ? [a.ref] : a.on) { const r = addConstraint(n, { type: "coincident", a: id, b }); if (r.ok) n = r.shape; }
    return { s: n, id };
  }
  const NO_MESH = "Con questi valori le ruote non possono restare a contatto: controlla quote e vincoli";
  /** cambia modulo o denti: le ruote si spostano per restare a contatto */
  const regear = (fn: (s: Shape) => void) => { const n = structuredClone(S); fn(n); return mesh(n); };
  const mesh = (n: Shape) => { const no = ringFault(n.points as { d: number }[], (i) => n.points[i]!.name); return commit(no ? null : meshShape(n), no ? no.replace(/^./, (c) => c.toUpperCase()) : NO_MESH); };
  /** nuovo centro, su un supporto che c'è già. Diametro e lato sono i primi con cui la cinghia passa */
  function addCenter(a: Anchor) {
    const o = doc.points.find((p) => p.id === S.points[0]!.id)!, there = doc.points.find((p) => p.kind === "ground" && !S.points.some((x) => x.id === p.id) && dist({ x: p.x - o.x, y: p.y - o.y }, a.p) < 1e-9);
    if (S.points.some((p) => dist(p, a.p) < 1e-9)) { toast("Qui c'è già un centro"); return; }
    if (!there) { toast("Qui non c'è un supporto: mettilo prima sul foglio, con Supporto a telaio"); return; }
    const r = place(S, a, there.name), id = there.id, last = S.points[S.points.length - 1]!.d!;
    r.s = JSON.parse(JSON.stringify(r.s).replaceAll(`"${r.id}"`, `"${id}"`)) as Shape;
    const wheel = r.s.points[r.s.points.length - 1]!;
    wheel.d = last;
    if (S.module) {
      wheel.z = NEW_TEETH;
      if (mesh(r.s)) { sel = new Set([id]); refresh(); }
      return;
    }
    for (const k of [1, 0.7, 0.5, 0.35]) for (const out of [false, true]) {
      const x = { ...wheel, d: Math.max(0.1, Math.round(last * k * 10) / 10), ...(out ? { out } : {}) };
      if (!wheel.out && typeof runOf({ ...r.s, points: [...r.s.points.slice(0, -1), wheel] }) === "string" && typeof runOf({ ...r.s, points: [...r.s.points.slice(0, -1), x] }) !== "string") Object.assign(wheel, x);
    }
    if (commit(r.s)) { sel = new Set([id]); refresh(); }
  }
  /** mette nello schizzo una figura appena disegnata e la sceglie */
  function put(m: Made | null, why = "Troppo piccolo: scegli punti più lontani"): Made | null {
    if (!m) { toast(why); refresh(); return null; }
    if (!commit(m.shape)) return null;
    sel = new Set([m.id]); refresh();
    return m;
  }
  function addSlotHere(from: Anchor, to: Anchor) {
    if (dist(from.p, to.p) * view.k < 6) { toast("L'asola è troppo corta"); return; }
    let n = 1;
    while ([...doc.slots, ...S.slots].some((k) => k.name === `S${n}`)) n++;
    const A = place(S, from, `S${n}a`), B = place(A.s, to, `S${n}b`), size = Math.max(...S.points.map((p) => Math.hypot(p.x, p.y)));
    const id = free("s", [...doc.slots, ...B.s.slots, ...undo.flatMap((u) => (JSON.parse(u) as Shape).slots)]);
    if (commit({ ...B.s, slots: [...B.s.slots, { id, name: `S${n}`, link: link ?? "", a: A.id, b: B.id, width: Math.max(2, Math.round(size * 0.05)) }] })) { sel = new Set([id]); refresh(); }
  }
  function dimension(a: string, b: string | undefined, at: XY | null, prefer: "auto" | "x" | "y" | "angle" = "auto") {
    picks = [];
    const arc = b === undefined ? S.slots.find((k) => k.id === a && k.c) : undefined;
    const c = arc ? newDimension(S, arc.c!, arc.a) : newDimension(S, a, b, prefer);
    if (!c) { toast("Questi elementi non si possono quotare insieme"); refresh(); return; }
    if (world && c.type === "radius" && S.sketch.circles.some((k) => k.id === c.a)) c.dia = true;
    if (c.type === "distance" && c.b !== undefined && !c.axis && c.value! < 1e-9 && !c.sign) { toast("I due punti coincidono"); refresh(); return; }
    const probe = { ...c, id: "" }, an = dimAnchor(S, probe);
    if (at && an) { const o = "vertex" in an ? an.vertex : "center" in an ? an.center : { x: (an.a.x + an.b.x) / 2, y: (an.a.y + an.b.y) / 2 }; c.off = [at.x - o.x, at.y - o.y]; }
    const r = addConstraint(S, c);
    if (!r.ok) { toast(r.why === "redundant" ? `Misura già determinata dalle altre quote: vale ${show(shown(c))}${c.type === "angle" ? "°" : " mm"}` : "Questa quota non è compatibile con le altre"); refresh(); return; }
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
  /** valore da scrivere: un raggio può essere quotato come diametro */
  const shown = (c: Omit<MConstraint, "id">) => (c.value ?? 0) * (c.dia ? 2 : 1);
  function changeValue(id: string, text: string): boolean {
    const c = S.sketch.cons.find((x) => x.id === id), n = parseNum(text), v = c?.dia ? n / 2 : n;
    if (!c) return false;
    if (!Number.isFinite(v) || v < 0 || (c.type === "angle" ? v > 360 : v === 0 && (!c.sign || c.type === "radius")) || v > 1e6) { toast("Valore non valido"); return false; }
    if (Math.abs(v - (c.value ?? 0)) < 1e-9) return true;
    return commit(setValue(S, id, v), `Con ${show(n)}${c.type === "angle" ? "°" : " mm"} le altre quote non si possono rispettare`);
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
  /** circonferenze e archi con i centri risolti, anche se stanno su un punto dell'elemento */
  const shapeCurves = () => ({ ...S.sketch, lines: [], nodes: [...S.sketch.nodes, ...S.points] });
  function nearCurves(w: XY, axes = false): string[] {
    const out: { id: string; d: number }[] = [], tol = 7 / view.k;
    for (const l of [...S.sketch.lines, ...(axes ? [{ id: "X" }, { id: "Y" }] : [])]) {
      const e = entity(S, l.id);
      if (e?.kind !== "line") continue;
      const L = dist(e.a, e.b) || 1, ux = (e.b.x - e.a.x) / L, uy = (e.b.y - e.a.y) / L, t = (w.x - e.a.x) * ux + (w.y - e.a.y) * uy, d = Math.abs((w.x - e.a.x) * uy - (w.y - e.a.y) * ux);
      if (d < tol && (l.id === "X" || l.id === "Y" || (t > -tol && t < L + tol))) out.push({ id: l.id, d: d + (axes && l.id.length === 1 ? tol : 0) });
    }
    for (const c of curves(shapeCurves()).arcs) { const d = dist(nearestOnArc(c, w), w); if (d < tol) out.push({ id: c.id, d }); }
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
  const pick = (w: XY): string | null => nearPoint(w) ?? nearCurves(w)[0] ?? slotAt(w) ?? nearRef(w) ?? nearCurves(w, true)[0] ?? null;
  function nearRef(w: XY): string | null {
    let best: string | null = null, d = 7 / view.k;
    for (const r of near(S.sketch.refs, w, d)) { const e = distanceTo(r, w); if (e < d) { d = e; best = r.id; } }
    return best;
  }
  /** figure disegnate con gli estremi risolti, anche quelli che sono punti dell'elemento */
  function drawnFeatures() { if (featured?.s !== S) featured = { s: S, f: features({ ...S.sketch, nodes: [...S.sketch.nodes, ...S.points] }) }; return featured.f; }
  let featured: { s: Shape; f: ReturnType<typeof features> } | null = null;
  /** punto notevole importato, o il più vicino su una geometria importata */
  function onRef(w: XY, point: boolean): XY | null {
    if (!S.sketch.refs) return null;
    const max = (point ? 9 : 7) / view.k, f = importedNear(S.sketch, drawnFeatures(), w, max), list = point ? f.points : [...f.lines.map((l) => nearestOnLine(l, w)), ...f.arcs.map((a) => nearestOnArc(a, w))];
    let best: XY | null = null, d = max;
    for (const p of list) { const e = dist(p, w); if (e < d) { d = e; best = { x: p.x, y: p.y }; } }
    return best;
  }
  function anchor(w: XY, e: { altKey: boolean }): Anchor & { caught?: boolean } {
    // il punto da spostare si prende sul disegno importato, quello di arrivo prima sul resto
    if (((tool === "shift" && !first) || (tool === "align" && marks4.length % 2 === 0)) && !e.altKey) { const r = onRef(w, true); if (r) return { p: r, on: [], caught: true }; }
    const ref = nearPoint(w);
    if (ref) { const { x, y } = pointAt(ref)!; return { ref, p: { x, y }, on: [] }; }
    const g = grid(), r = (v: number) => (e.altKey ? Math.round(v * 1000) / 1000 : Math.round(v / g) * g);
    if (world && !e.altKey) { const q = doc.points.find((x) => dist(x, w) < 9 / view.k); if (q) return { p: { x: q.x, y: q.y }, on: [] }; const r = onRef(w, true); if (r) return { p: r, on: [], caught: true }; }
    if (!world && !e.altKey) { const r = onRef(w, true); if (r) return { p: r, on: [], caught: true }; }
    if (belt && tool === "hole") { const o = doc.points.find((x) => x.id === S.points[0]!.id)!, q = doc.points.find((x) => x.kind === "ground" && dist({ x: x.x - o.x, y: x.y - o.y }, w) < 11 / view.k); if (q) return { p: { x: q.x - o.x, y: q.y - o.y }, on: [] }; }
    const on = e.altKey ? [] : nearCurves(w, world).slice(0, 2);
    if (on.length) return { p: on.every((x) => x === "X" || x === "Y") ? { x: on.includes("Y") ? 0 : r(w.x), y: on.includes("X") ? 0 : r(w.y) } : w, on };
    const along = e.altKey ? null : onRef(w, false);
    if (along) return { p: along, on: [], caught: true };
    const p = { x: r(w.x), y: r(w.y) };
    if (first && (tool === "line" || tool === "poly" || tool === "axis") && !e.altKey) {
      // allineamento con il primo estremo
      const dx = w.x - first.p.x, dy = w.y - first.p.y;
      if (Math.abs(dy) < 0.06 * Math.abs(dx)) p.y = first.p.y; else if (Math.abs(dx) < 0.06 * Math.abs(dy)) p.x = first.p.x;
    }
    return { p, on: [] };
  }

  // --- taglio ------------------------------------------------------------------------------
  /** tratto sotto il puntatore, da togliere con un clic */
  let knife: { cut: Cut; at: XY } | null = null;
  const lostText = (c: Cut) => `Toglie anche ${c.lost.length === 1 ? "1 quota o vincolo" : `${c.lost.length} quote o vincoli`}`;
  const cutHere = (w: XY) => { const id = nearCurves(w)[0]; return id ? cutAt(S, id, w) : null; };
  function trimAt(w: XY) {
    const c = cutHere(w);
    knife = null;
    if (!c) { if (nearRef(w)) toast(world ? "Le geometrie importate non si tagliano: sceglile e usa Rendi quotabile" : "Il contorno importato non si taglia: si taglia quello disegnato qui"); draw(); return; }
    if (typeof c === "string") { toast(c); draw(); return; }
    const names = c.lost.map(conName);
    sel.clear();
    if (commit(applyCut(c)) && names.length) toast(`Con il tratto ${names.length > 1 ? "sono andati via" : "è andato via"}: ${names.slice(0, 4).join("; ")}${names.length > 4 ? ` e altri ${names.length - 4}` : ""}`);
  }

  // --- disegno -----------------------------------------------------------------------------
  function dimSvg(c: MConstraint): string {
    const an = dimAnchor(S, c), k = 1 / view.k;
    if (!an) return "";
    const cls = `e-dim${sel.has(c.id) ? " sel" : ""}`, text = (x: number, y: number, t: string) => { const w = (t.length * 7.4 + 8) * k; return `<rect class="e-tag" x="${n2(x - w / 2)}" y="${n2(-y - 9 * k)}" width="${n2(w)}" height="${n2(18 * k)}" rx="${n2(3 * k)}"/><text x="${n2(x)}" y="${n2(-y + 4.3 * k)}" font-size="${n2(12.5 * k)}">${t}</text>`; };
    const line = (a: XY, b: XY) => `M${n2(a.x)} ${n2(-a.y)}L${n2(b.x)} ${n2(-b.y)}`, wrap = (d: string, t: string) => `<g class="${cls}" data-dim="${c.id}"><path stroke-width="${n2(1.1 * k)}" d="${d}"/>${t}</g>`;
    const tip = (p: XY, ux: number, uy: number) => line(p, { x: p.x + (ux * 8 - uy * 3) * k, y: p.y + (uy * 8 + ux * 3) * k }) + line(p, { x: p.x + (ux * 8 + uy * 3) * k, y: p.y + (uy * 8 - ux * 3) * k });
    const val = show(shown(c));
    if ("center" in an) {
      const o = c.off ?? [an.r * 0.7 + 26 * k, an.r * 0.7 + 18 * k], L = Math.hypot(...o) || 1, e = { x: an.center.x + (o[0] / L) * an.r, y: an.center.y + (o[1] / L) * an.r }, p = { x: an.center.x + o[0], y: an.center.y + o[1] };
      return wrap(line(L > an.r ? p : an.center, e) + tip(e, (o[0] / L) * (L > an.r ? 1 : -1), (o[1] / L) * (L > an.r ? 1 : -1)), text(p.x, p.y, `${c.dia ? "Ø" : "R"} ${val}`));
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
    if (!c.off) { const g = bounds(world ? S.sketch.nodes : S.points)!, away = (m.x - (g.x0 + g.x1) / 2) * nx + (m.y - (g.y0 + g.y1) / 2) * ny; if (away < -1e-6 || (Math.abs(away) <= 1e-6 && ny > 0)) { nx = -nx; ny = -ny; } }
    const lane = 30 + 20 * (S.sketch.cons.filter(isDim).findIndex((x) => x.id === c.id) % 3), o = c.off ?? [nx * lane * k, ny * lane * k], h = o[0] * nx + o[1] * ny, along = o[0] * ux + o[1] * uy;
    const on = (p: XY): XY => { const t = (p.x - m.x) * ux + (p.y - m.y) * uy; return { x: m.x + ux * t + nx * h, y: m.y + uy * t + ny * h }; }, A = on(a), B = on(b), w = { x: m.x + ux * along + nx * h, y: m.y + uy * along + ny * h };
    const out = Math.abs(along) > L / 2 ? line(along > 0 ? B : A, w) : "";
    return wrap(line(a, A) + line(b, B) + line(A, B) + out + tip(A, ux, uy) + tip(B, -ux, -uy), text(w.x, w.y, val));
  }
  /** segno di un vincolo: sotto una circonferenza, accanto al punto di mezzo di un arco */
  function markAt(id: string, c: XY, r: number): XY {
    const q = curves(shapeCurves()).arcs.find((x) => x.id === id)!, t = q.sweep > 6.283 ? -Math.PI / 2 : q.from + q.sweep / 2;
    return { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) };
  }
  function marks(): string {
    const k = 1 / view.k, count = new Map<string, number>(), out: string[] = [];
    for (const c of S.sketch.cons) if (!isDim(c) && c.type !== "coincident") for (const id of c.type === "midpoint" || c.type === "fix" ? [c.a] : [c.a, ...(c.b ? [c.b] : [])]) {
      const e = entity(S, id);
      if (!e || id === "X" || id === "Y") continue;
      const i = count.get(id) ?? 0;
      count.set(id, i + 1);
      const p = e.kind === "point" ? { x: e.p.x + 12 * k, y: e.p.y - 12 * k } : e.kind === "circle" ? markAt(id, e.c, e.r + 10 * k) : { x: (e.a.x + e.b.x) / 2 + 10 * k, y: (e.a.y + e.b.y) / 2 + 10 * k };
      out.push(`<text class="e-mark${sel.has(c.id) ? " sel" : ""}" x="${n2(p.x + i * 13 * k)}" y="${n2(-p.y)}" font-size="${n2(12 * k)}">${RULES.find((r) => r.type === c.type)!.mark}</text>`);
    }
    return out.join("");
  }
  const arcPath = (c: SkelArc) => { const p = onArc(c, c.from), q = onArc(c, c.from + c.sweep); return `M${n2(p.x)} ${n2(-p.y)}A${n2(c.r)} ${n2(c.r)} 0 ${c.sweep > Math.PI ? 1 : 0} 0 ${n2(q.x)} ${n2(-q.y)}`; };
  /** figura che si sta disegnando, con la sua misura */
  function ghost(a: XY, b: XY, k: number): string {
    const seg = (p: XY[], close = false) => `<path class="e-ghost" stroke-width="${n2(1.5 * k)}" d="M${p.map((q) => `${n2(q.x)} ${n2(-q.y)}`).join("L")}${close ? "Z" : ""}"/>`, d = dist(a, b), r1 = (v: number) => show(Math.round(v * 10) / 10);
    const label = (t: string) => `<text class="e-mark sel" x="${n2(b.x + 12 * k)}" y="${n2(-b.y - 12 * k)}" font-size="${n2(12.5 * k)}">${t}</text>`;
    if (tool === "circle") return `<circle class="e-ghost" stroke-width="${n2(1.5 * k)}" cx="${n2(a.x)}" cy="${n2(-a.y)}" r="${n2(d)}"/>` + label(world ? `Ø ${r1(2 * d)}` : `R ${r1(d)}`);
    if (tool === "rect") return seg([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], true) + label(`${r1(Math.abs(b.x - a.x))} × ${r1(Math.abs(b.y - a.y))}`);
    if (tool === "polygon") { const t = Math.atan2(b.y - a.y, b.x - a.x); return seg(Array.from({ length: sides }, (_, i) => ({ x: a.x + d * Math.cos(t + (2 * Math.PI * i) / sides), y: a.y + d * Math.sin(t + (2 * Math.PI * i) / sides) })), true) + label(`R ${r1(d)}`); }
    if (tool === "arc" && second0) {
      const e = second0.p, c = circumcenter(a, e, b);
      if (!c) return seg([a, e]);
      const right = (e.x - a.x) * (b.y - a.y) - (e.y - a.y) * (b.x - a.x) < 0, [p, q] = right ? [a, e] : [e, a], from = Math.atan2(p.y - c.y, p.x - c.x);
      const sweep = (Math.atan2(q.y - c.y, q.x - c.x) - from + 4 * Math.PI) % (2 * Math.PI);
      return `<path class="e-ghost" stroke-width="${n2(1.5 * k)}" d="${arcPath({ id: "", c, r: dist(a, c), from, sweep, aux: false })}"/>` + label(`R ${r1(dist(a, c))}`);
    }
    return seg([a, b]) + label(r1(d));
  }
  /** quelle già disegnate: possono essere migliaia e si riscrivono solo se cambiano */
  let drawnRefs: Shape["sketch"]["refs"];
  let state = freedom(S), marquee: { a: XY; b: XY } | null = null;
  /** l'elemento da solo, com'è adesso, per disegnarlo */
  const shapeDoc = (): MechDoc => ({ ...emptyDoc(), points: S.points.map((p) => ({ ...p, kind: "free", trace: false })), links: S.points.length > 1 ? [{ id: link ?? "", name: "", points: S.points.map((p) => p.id), ...(autoWidth ? { width: autoWidth } : {}), ...(S.sketch.refs || edgesOf(S.sketch).length ? { sketch: { ...S.sketch, turn: degrees(Math.atan2(S.points[1]!.y, S.points[1]!.x)) } } : {}) }] : [], slots: S.slots });
  function draw() {
    const k = 1 / view.k, lit = (id: string) => (sel.has(id) || picks.includes(id) ? " sel" : id === hover ? " over" : ""), W = svg.clientWidth, H = svg.clientHeight;
    const x0 = -view.x * k, x1 = (W - view.x) * k, y0 = -view.y * k, y1 = (H - view.y) * k;
    const d = shapeDoc();
    let h = `<path class="e-axis${lit("X")}" stroke-width="${n2(k)}" d="M${n2(x0)} 0H${n2(x1)}"/><path class="e-axis${lit("Y")}" stroke-width="${n2(k)}" d="M0 ${n2(y0)}V${n2(y1)}"/>`;
    if (world) h += `<path class="e-origin" stroke-width="${n2(1.4 * k)}" d="M${n2(-9 * k)} 0H${n2(9 * k)}M0 ${n2(-9 * k)}V${n2(9 * k)}"/><g class="e-back">${backdrop!(k)}</g>`;
    else if (belt) h += `<g class="e-back">${backdrop!(k)}</g>` + drawMechanism(beltDoc(S), (id) => pointAt(id)!, { k, sel: new Set([...sel, ...picks]) });
    else h += drawMechanism(d, (id) => pointAt(id)!, { k, sel: new Set([...sel, ...picks]) });
    // nello scheletro le geometrie sono a tratto pieno e gli assi a tratto e punto; in un elemento servono solo a costruire
    const dash = ({ aux, edge }: { aux?: boolean; edge?: boolean }) => { const p = world ? (aux ? [12, 4, 2, 4] : []) : edge ? [] : [8, 4]; return p.length ? ` stroke-dasharray="${p.map((v) => n2(v * k)).join(" ")}"` : ""; }, wide = (world ? 1.8 : 1.5) * k, solid = world ? " solid" : "";
    const chosen = refs().filter((r) => lit(r.id));
    if (chosen.length) h += `<path class="e-line sel" stroke-width="${n2(2.4 * k)}" stroke-linecap="round" d="${chosen.map(refPath).join("")}"/>`;
    for (const l of S.sketch.lines) { const a = pointAt(l.a)!, b = pointAt(l.b)!; h += `<path class="e-line${state.fixed.has(l.a) && state.fixed.has(l.b) ? " done" : ""}${solid}${lit(l.id)}" stroke-width="${n2(wide)}"${dash(l)} d="M${n2(a.x)} ${n2(-a.y)}L${n2(b.x)} ${n2(-b.y)}"/>`; }
    for (const c of S.sketch.circles) { const o = pointAt(c.c)!; h += `<circle class="e-line${state.fixed.has(c.id) ? " done" : ""}${solid}${lit(c.id)}" stroke-width="${n2(wide)}"${dash(c)} cx="${n2(o.x)}" cy="${n2(-o.y)}" r="${n2(c.r)}"/>`; }
    for (const c of curves(shapeCurves()).arcs.slice(S.sketch.circles.length)) h += `<path class="e-line${state.fixed.has(c.id) ? " done" : ""}${solid}${lit(c.id)}" stroke-width="${n2(wide)}"${dash(S.sketch.arcs.find((x) => x.id === c.id)!)} d="${arcPath(c)}"/>`;
    for (const p of S.sketch.nodes) if (p.mark) h += `<path class="e-line${state.fixed.has(p.id) ? " done" : ""} solid${lit(p.id)}" stroke-width="${n2(1.5 * k)}" d="M${n2(p.x - 7 * k)} ${n2(-p.y)}h${n2(14 * k)}M${n2(p.x)} ${n2(-p.y - 7 * k)}v${n2(14 * k)}"/>`;
    for (const p of S.sketch.nodes) h += `<rect class="e-node${state.fixed.has(p.id) ? " done" : ""}${lit(p.id)}" x="${n2(p.x - 3 * k)}" y="${n2(-p.y - 3 * k)}" width="${n2(6 * k)}" height="${n2(6 * k)}"/>`;
    for (const p of S.points) if (!state.fixed.has(p.id) || lit(p.id)) h += `<circle class="e-free${state.fixed.has(p.id) ? " done" : ""}${lit(p.id)}" stroke-width="${n2(1.5 * k)}" cx="${n2(p.x)}" cy="${n2(-p.y)}" r="${n2(8 * k)}"/>`;
    h += S.sketch.cons.filter(isDim).map(dimSvg).join("") + marks();
    if (knife) {
      const c = knife.cut.piece;
      h += `<path class="e-cut" stroke-width="${n2(3.4 * k)}" d="${"c" in c ? arcPath(c) : `M${n2(c.a.x)} ${n2(-c.a.y)}L${n2(c.b.x)} ${n2(-c.b.y)}`}"/>`;
      if (knife.cut.lost.length) h += `<text class="e-mark cut" x="${n2(knife.at.x + 12 * k)}" y="${n2(-knife.at.y - 12 * k)}" font-size="${n2(12.5 * k)}">${lostText(knife.cut)}</text>`;
    }
    if (first && cursor) h += ghost(first.p, cursor.p, k);
    if (cursor && (cursor.ref || cursor.on.length || cursor.caught)) h += `<circle class="e-snap" stroke-width="${n2(1.5 * k)}" cx="${n2(cursor.p.x)}" cy="${n2(-cursor.p.y)}" r="${n2(10 * k)}"/>`;
    for (const g of [refLayer, layer]) g.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    if (drawnRefs !== S.sketch.refs) { drawnRefs = S.sketch.refs; refLayer.innerHTML = drawnRefs ? `<path class="e-ref" vector-effect="non-scaling-stroke" d="${refsPath(drawnRefs)}"/>` : ""; }
    layer.innerHTML = h;
    if (marquee) { const { a, b } = marquee; layer.insertAdjacentHTML("beforeend", `<rect class="marquee" style="vector-effect:non-scaling-stroke" x="${Math.min(a.x, b.x)}" y="${Math.min(-a.y, -b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}"/>`); }
    if (editing) seatInput();
  }
  function fit() {
    const pts: XY[] = [...(world ? doc.points : S.points), ...(belt ? S.points.flatMap((p) => [{ x: p.x - p.d! / 2, y: p.y - p.d! / 2 }, { x: p.x + p.d! / 2, y: p.y + p.d! / 2 }]) : []), ...(S.sketch.refs ? boxes(S.sketch.refs).flatMap((r) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y1 }]) : []), ...S.sketch.nodes, ...S.sketch.circles.flatMap((c) => { const o = pointAt(c.c)!; return [{ x: o.x - c.r, y: o.y - c.r }, { x: o.x + c.r, y: o.y + c.r }]; }), ...curves(shapeCurves()).arcs.slice(S.sketch.circles.length).map((c) => onArc(c, c.from + c.sweep / 2))], b = bounds(pts.length ? pts : [{ x: -100, y: -75 }, { x: 100, y: 75 }])!, W = svg.clientWidth, H = svg.clientHeight;
    view.k = Math.min(12, Math.max(0.05, Math.min((W - 190) / Math.max(20, b.x1 - b.x0), (H - 220) / Math.max(20, b.y1 - b.y0))));
    view.x = W / 2 - ((b.x0 + b.x1) / 2) * view.k; view.y = H / 2 + ((b.y0 + b.y1) / 2) * view.k;
    draw();
  }
  function zoom(f: number, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) { const k = Math.min(80, Math.max(0.05, view.k * f)), r = k / view.k; view.x = cx - (cx - view.x) * r; view.y = cy - (cy - view.y) * r; view.k = k; draw(); }

  // --- valore scritto accanto alla quota -----------------------------------------------------
  function openInput(id: string) {
    const c = S.sketch.cons.find((x) => x.id === id);
    if (!c) return;
    editing = id;
    const input = el("input", { type: "text", inputMode: "decimal", value: show(shown(c)) });
    input.setAttribute("aria-label", "Valore della quota");
    const plain = c.type === "distance" && c.b !== undefined && [c.a, c.b].every((r) => entity(S, r)?.kind === "point");
    const pickAxis = el("select", {}, ...[["auto", "Allineata"], ["x", "Orizzontale"], ["y", "Verticale"]].map(([v, t]) => el("option", { value: v!, textContent: t! })));
    pickAxis.setAttribute("aria-label", "Direzione della quota");
    pickAxis.value = c.axis ?? "auto";
    pickAxis.onchange = () => { const v = pickAxis.value as "auto" | "x" | "y"; closeInput(); redirect(id, v); };
    const how = el("select", {}, el("option", { value: "", textContent: "Raggio" }), el("option", { value: "1", textContent: "Diametro" }));
    how.setAttribute("aria-label", "Raggio o diametro");
    how.value = c.dia ? "1" : "";
    how.onchange = () => { closeInput(); if (commit({ ...S, sketch: { ...S.sketch, cons: S.sketch.cons.map((x) => { if (x.id !== id) return x; const { dia: _, ...y } = x; return how.value ? { ...y, dia: true } : y; }) } })) openInput(id); };
    box.replaceChildren(withSteps(input, { exact: shown(c), test: (n) => n >= 0, draft: true }), el("span", { textContent: c.type === "angle" ? "°" : "mm" }), ...(plain ? [pickAxis] : []), ...(c.type === "radius" ? [how] : []));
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
  /** vincoli da aggiungere per la selezione; vuoto se non si può */
  function rulesFor(type: RuleId): Omit<MConstraint, "id">[] {
    if (type === "fix") {
      const ends = [...sel].flatMap((id) => { const l = [...S.sketch.lines, ...S.sketch.arcs].find((x) => x.id === id), c = S.sketch.circles.find((x) => x.id === id); return l ? [l.a, l.b, ...("c" in l ? [l.c as string] : [])] : c ? [c.c] : pointAt(id) ? [id] : []; });
      return [...new Set(ends)].filter((id) => !S.sketch.cons.some((c) => c.type === "fix" && c.a === id)).map((a) => { const p = pointAt(a)!; return { type: "fix", a, at: [p.x, p.y] }; });
    }
    const c = ruleFor(type);
    return c ? [c] : [];
  }
  const centerOf = (id: string) => [...S.sketch.circles, ...S.sketch.arcs].find((x) => x.id === id)!.c;
  function applyRule(type: RuleId) {
    let s = S, added = 0, conflict = false;
    for (const c of rulesFor(type)) { const r = addConstraint(s, c); if (r.ok) { s = r.shape; added++; } else conflict ||= r.why === "conflict"; }
    if (added) commit(s); else toast(conflict ? "Questo vincolo non è compatibile con gli altri" : "Vincolo già rispettato dagli altri");
  }
  function ruleFor(type: RuleId): Omit<MConstraint, "id"> | null {
    const ids = [...sel].filter((id) => !id.startsWith("q")), kinds = ids.map((id) => entity(S, id)?.kind), [a, b] = ids as [string, string], [ka, kb] = kinds, two = ids.length === 2;
    switch (type) {
      case "concentric": return two && ka === "circle" && kb === "circle" && centerOf(a) !== centerOf(b) ? { type: "coincident", a: centerOf(a), b: centerOf(b) } : null;
      case "symmetric": {
        const axis = ids.filter((_, i) => kinds[i] === "line"), rest = ids.filter((_, i) => kinds[i] !== "line");
        return ids.length === 3 && axis.length === 1 ? { type, a: rest[0]!, b: rest[1]!, c: axis[0]! } : null;
      }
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
  /** i primi due punti danno il riferimento dell'elemento: qui non si eliminano e non si spostano con altri */
  const frameIn = (ids: Iterable<string>) => { const l = new Set(ids); return S.points.slice(0, 2).filter((p) => l.has(p.id)); };
  const removable = () => { const f = frameIn(sel); return new Set([...sel].filter((id) => !f.some((p) => p.id === id))); };
  /** delle ruote dentate si tolgono solo le ultime: in mezzo il treno si interromperebbe */
  const trainEnd = (ids: ReadonlySet<string>) => { const cut = S.points.findIndex((p) => ids.has(p.id)); return !S.module || cut < 0 || S.points.slice(cut).every((p) => ids.has(p.id)); };
  function remove() {
    if (!sel.size) return;
    const ids = removable(), kept = frameIn(sel), [p, r] = S.points;
    if (!ids.size && part) { toast("I primi due fori danno il riferimento della parte: per cambiarli usa Annulla l'ultima modifica"); return; }
    if (!ids.size) { toast(`${p!.name} e ${r!.name} danno il riferimento ${whole}: si eliminano dal foglio`); return; }
    if (!trainEnd(ids)) { toast("Un treno di ingranaggi si accorcia dal fondo: togli prima l'ultima ruota"); return; }
    if (!commit(removeFromShape(S, ids))) return;
    clean(); refresh();
    if (kept.length) toast(`${kept.map((x) => x.name).join(" e ")} ${kept.length > 1 ? "restano" : "resta"}: il riferimento ${whole} si elimina dal foglio`);
  }

  // --- pannelli ------------------------------------------------------------------------------
  const refName = (id: string) => { const r = refAt(id); return !r ? "" : `${"l" in r ? "linea importata" : "x" in r ? "punto importato" : "p" in r ? "curva importata" : isFull(r.a) ? "circonferenza importata" : "arco importato"} ${id.slice(1)}`; };
  const nameOf = (id: string): string => isRef(id) ? refName(id) : id === "X" ? "asse X" : id === "Y" ? "asse Y" : S.points.find((p) => p.id === id)?.name ?? (S.slots.find((k) => k.id === id) ? `asola ${S.slots.find((k) => k.id === id)!.name}` : /^r/.test(id) ? `linea ${id.slice(1)}` : /^k/.test(id) ? `cerchio ${id.slice(1)}` : /^a/.test(id) ? `arco ${id.slice(1)}` : `${world ? "punto" : "nodo"} ${id.slice(1)}`);
  const conName = (c: MConstraint) => c.type === "radius" ? `${c.dia ? "Diametro" : "Raggio"} ${nameOf(c.a)}` : c.type === "angle" ? `Angolo ${nameOf(c.a)} / ${nameOf(c.b!)}` : c.type === "distance"
    ? c.b === undefined ? `Lunghezza ${nameOf(c.a)}` : `${c.axis === "x" ? "Orizzontale" : c.axis === "y" ? "Verticale" : "Distanza"} ${nameOf(c.a)} – ${nameOf(c.b)}`
    : `${RULES.find((r) => r.type === c.type)!.name}: ${nameOf(c.a)}${c.b ? `, ${nameOf(c.b)}` : ""}${c.c ? ` rispetto a ${nameOf(c.c)}` : ""}`;
  function refRows(id: string): [string, string][] {
    const r = refAt(id)!, at = (x: number, y: number) => `X ${show(x)}, Y ${show(y)} mm`;
    if ("x" in r) return [["Posizione", at(r.x[0]!, r.x[1]!)]];
    if ("a" in r) return [["Raggio", `${show(r.a[2]!)} mm`], ["Centro", at(r.a[0]!, r.a[1]!)]];
    if ("l" in r) { const [x, y, z, t] = r.l as [number, number, number, number]; return [["Lunghezza", `${show(Math.hypot(z - x, t - y))} mm`], ["Inclinazione", `${show((Math.atan2(t - y, z - x) * 180) / Math.PI)}°`]]; }
    return [["Da", at(r.p[0]!, r.p[1]!)], ["A", at(r.p[r.p.length - 2]!, r.p[r.p.length - 1]!)]];
  }
  /** un elemento dello schizzo in breve, per il passaggio del mouse */
  function about(id: string): Card | null {
    const con = S.sketch.cons.find((c) => c.id === id);
    if (con) return { title: conName(con), value: `${show(shown(con))}${con.type === "angle" ? "°" : " mm"}`, note: "Doppio clic: cambia il valore. Trascinando si sposta il numero." };
    const e = entity(S, id), k = S.slots.find((x) => x.id === id), rows: [string, string][] = [], ref = refAt(id);
    if (ref) return { title: refName(id).replace(/^./, (c) => c.toUpperCase()), rows: refRows(id), note: "Fa da riferimento: ci si aggancia, ma non si quota." };
    if (!e || (id !== "X" && id !== "Y" && !exists(id))) return null;
    if (id === "X" || id === "Y") return { title: `Asse ${id}`, text: "Riferimento fisso: quote e vincoli possono partire da qui." };
    if (e.kind === "point") rows.push(["Posizione", `X ${show(e.p.x)}, Y ${show(e.p.y)} mm`]);
    if (e.kind === "line") rows.push([k ? "Interasse" : "Lunghezza", `${show(dist(e.a, e.b))} mm`], ["Inclinazione", `${show((Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180) / Math.PI)}°`]);
    if (e.kind === "circle") rows.push(["Raggio", `${show(e.r)} mm`]);
    if (k) rows.push(["Larghezza", `${show(k.width)} mm`]);
    const ends = [...pointsOf([id])], on = S.sketch.cons.filter((c) => c.a === id || c.b === id || c.c === id).map(conName);
    if (ends.length) rows.push(["Stato", state.fixed.has(id) || (e.kind === "line" && ends.every((x) => state.fixed.has(x))) ? "fermo, determinato da quote e vincoli" : "si può ancora muovere"]);
    if (on.length) rows.push(["Quote e vincoli", on.join("; ")]);
    return { title: nameOf(id).replace(/^./, (c) => c.toUpperCase()), rows };
  }
  function button(text: string, run: () => void, cls = "", off = false) { const b = el("button", { type: "button", textContent: text, className: cls, disabled: off }); b.onclick = run; return b; }
  const note = (t: string) => el("p", { className: "panel-note", textContent: t }), h3 = (t: string) => el("h3", { textContent: t });
  function field(label: string, value: string, unit: string, apply: (s: string) => boolean | void, steps?: StepOptions) {
    const input = el("input", { type: "text", value });
    input.setAttribute("aria-label", label);
    input.onchange = () => { if (apply(input.value) === false) refresh(); };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); };
    const cell = steps ? withSteps(input, steps) : input;
    return el("label", { className: "field" }, el("span", { textContent: label }), unit ? el("span", { className: "unit" }, cell, el("span", { textContent: unit })) : cell);
  }
  /** cosa si segna sulle geometrie: gli assi nello scheletro, il contorno in un elemento */
  const flag = world ? "aux" as const : "edge" as const;
  function setFlag(on: boolean) {
    const set = <T extends { id: string; aux?: boolean; edge?: boolean }>(l: T[]) => l.map((x) => { if (!sel.has(x.id)) return x; const y = { ...x }; delete y[flag]; if (on) y[flag] = true; return y; });
    commit({ ...S, sketch: { ...S.sketch, lines: set(S.sketch.lines), circles: set(S.sketch.circles), arcs: set(S.sketch.arcs) } });
  }
  /** asse o contorno, per le geometrie scelte */
  function flagBox(): Node[] {
    const all = [...S.sketch.lines, ...S.sketch.circles, ...S.sketch.arcs].filter((x) => sel.has(x.id));
    if (belt || !all.length) return [];
    const c = el("input", { type: "checkbox", checked: all.every((x) => x[flag]) });
    c.onchange = () => setFlag(c.checked);
    return [el("label", { className: "check" }, c, world ? "Asse o costruzione (tratto e punto)" : "Fa parte del contorno")];
  }
  const whole1 = (t: string) => { const n = parseNum(t), ok = Number.isInteger(n) && n >= MIN_TEETH && n <= MAX_TEETH; if (!ok) toast("Valore non valido"); return ok ? n : null; };
  /** denti e dentatura di una ruota */
  function gearFields(p: Shape["points"][number]): Node[] {
    const i = S.points.indexOf(p), near = [S.points[i - 1], S.points[i + 1]].filter((x) => x !== undefined), s = el("select", {}, el("option", { value: "", textContent: "Esterna" }), el("option", { value: "1", textContent: "Interna (corona)" }));
    s.value = p.ring ? "1" : ""; s.setAttribute("aria-label", "Dentatura");
    s.onchange = () => {
      if (!regear((n) => { const x = n.points[i]!; if (s.value) x.ring = true; else delete x.ring; })) refresh();
    };
    return [field("Denti", String(p.z), "", (t) => { const z = whole1(t); return z === null ? false : regear((n) => { n.points[i]!.z = z; }); }, { whole: true }),
      el("label", { className: "field" }, el("span", { textContent: "Dentatura" }), s), note(`Diametro primitivo ${show(p.d!)} mm. Interasse ${near.map((x) => `con ${x.name} ${show(meshSpan(p as { d: number }, x as { d: number }))} mm`).join(", ")}.`)];
  }
  /** diametro e lato della puleggia di un centro */
  function wheelFields(p: Shape["points"][number]): Node[] {
    if (S.module) return gearFields(p);
    const set = (fn: (x: Shape["points"][number]) => Shape["points"][number]) => commit({ ...S, points: S.points.map((x) => (x.id === p.id ? fn(x) : x)) });
    const s = el("select", {}, el("option", { value: "", textContent: "Dentro" }), el("option", { value: "1", textContent: "Fuori, al contrario" })), run = runOf(S), at = typeof run === "string" ? null : run.stops.find((x) => x.point === p.id)!;
    s.value = p.out ? "1" : ""; s.setAttribute("aria-label", "Cinghia");
    s.onchange = () => { set(({ out: _, ...x }) => (s.value ? { ...x, out: true } : x)); };
    return [field("Diametro", show(p.d!), "mm", (t) => { const n = parseNum(t); if (!(n > 0 && n <= 1e5)) { toast("Valore non valido"); return false; } return set((x) => ({ ...x, d: n })); }, { exact: p.d! }),
      el("label", { className: "field" }, el("span", { textContent: "Cinghia" }), s), ...(at ? [note(`Avvolgimento ${fmt((at.wrap * 180) / Math.PI, 0)}°`)] : [])];
  }
  // --- allineamento di quello che si importa su due punti ---
  let marks4: XY[] = [];
  function alignAt(p: XY) {
    marks4.push(p);
    if (marks4.length < 4) { refresh(); return; }
    const [a, A, b, B] = marks4 as [XY, XY, XY, XY], ids = shifting, was = dist(a, b), now = dist(A, B);
    setTool("select");
    if (was < 1e-6 || now < 1e-6) { toast("I due punti coincidono: scegli due punti lontani"); return; }
    const t = Math.atan2(B.y - A.y, B.x - A.x) - Math.atan2(b.y - a.y, b.x - a.x), cs = Math.cos(t), sn = Math.sin(t);
    moveRefs(ids, A.x - cs * a.x + sn * a.y, A.y - sn * a.x - cs * a.y, t);
    // il disegno non si scala: se le misure non tornano si dice
    if (Math.abs(was - now) > 0.005) toast(`Allineato, ma tra i due punti il disegno misura ${show(was)} mm e qui ce ne sono ${show(now)}: il secondo non coincide`);
  }
  // --- geometrie importate --------------------------------------------------------------------
  const chosenRefs = () => (S.sketch.refs ? [...sel].filter((id) => refAt(id)) : []);
  const freeButton = () => (world && chosenRefs().length ? [button(sel.size > 1 ? "Rendi quotabili" : "Rendi quotabile", makeFree)] : []);
  const withRefs = (list: NonNullable<Shape["sketch"]["refs"]>): Shape => ({ ...S, sketch: { ...S.sketch, refs: list } });
  function importDxf() {
    pickDxf((world ? MAX_REFS : MAX_PART) - refs().length, (list) => {
      if (!open || !root.contains(svg)) return;
      setTool("select");
      if (commit(withRefs([...refs(), ...withIds(list, refs())]))) { fit(); toast(`Importate ${geometries(list.length)}`); }
    }, toast);
  }
  /** da riferimento a geometria dello scheletro, che si quota e si sposta */
  function makeFree() {
    const ids = new Set(chosenRefs()), k = S.sketch, total = ids.size + k.lines.length + k.circles.length + k.arcs.length;
    if (total > MAX_SOLVED) { toast(`Le geometrie quotabili possono essere al massimo ${MAX_SOLVED}, qui sarebbero ${total}: scegline meno`); return; }
    const r = convertRefs(S, ids), left = r.curves ? (r.curves === 1 ? "1 curva resta riferimento: non si può quotare" : `${r.curves} curve restano riferimenti: non si possono quotare`) : "";
    if (r.curves === ids.size) { toast(left); return; }
    if (!commit(solveShape(r.shape), "Queste geometrie non si possono rendere quotabili")) return;
    sel = new Set(r.made); refresh();
    if (left) toast(left);
  }
  /** quelle scelte, o tutte */
  const aimed = () => { const c = chosenRefs(); return new Set(c.length ? c : refs().map((r) => r.id)); };
  let shifting = new Set<string>();
  function moveRefs(ids: ReadonlySet<string>, dx: number, dy: number, turn = 0) {
    const some = ids.size < refs().length;
    if (commit(withRefs(refs().map((r) => (ids.has(r.id) ? movedRef(r, dx, dy, turn) : r))))) { sel = new Set(some ? ids : []); refresh(); }
  }
  function refPanel(): Node[] {
    const n = refs().length, some = chosenRefs().length;
    if (!n) return [];
    const turn = () => {
      const ids = aimed(), b = boxes(refs().filter((r) => ids.has(r.id))), cx = (Math.min(...b.map((x) => x.x0)) + Math.max(...b.map((x) => x.x1))) / 2, cy = (Math.min(...b.map((x) => x.y0)) + Math.max(...b.map((x) => x.y1))) / 2;
      moveRefs(ids, cx + cy, cy - cx, Math.PI / 2);
    };
    return [h3("Importate da DXF"), note(`${geometries(n)}. ${world ? "Fanno da riferimento: le figure nuove ci si agganciano." : "Sono il contorno della parte: sul foglio si muovono con l'elemento. Fori e asole si agganciano a centri ed estremi."} ${some ? "I comandi valgono per quelle scelte." : "I comandi valgono per tutte, se non ne scegli."}`),
      el("div", { className: "actions" }, button("Scegli tutte", () => { setTool("select"); sel = new Set(refs().map((r) => r.id)); refresh(); }), button("Sposta…", () => { const ids = aimed(); setTool("shift"); shifting = ids; }), button("Allinea…", () => { const ids = aimed(); setTool("align"); shifting = ids; }), button("Ruota di 90°", turn))];
  }
  /** contorno disegnato: quante geometrie ne fanno parte e se si chiude */
  function edgePanel(): Node[] {
    if (world || belt) return [];
    const n = edgesOf(S.sketch).length;
    if (S.points.length < 2) return [];
    if (!n) return S.sketch.lines.length + S.sketch.circles.length + S.sketch.arcs.length && !S.sketch.refs ? [note("Per dare un contorno all'elemento scegli le geometrie disegnate e spunta «Fa parte del contorno».")] : [];
    const d = shapeDoc(), c = contourOf(d, d.links[0]!), ok = !!c && !!momentsOf(c);
    return [h3("Contorno disegnato"), note(`${geometries(n)}. ${ok ? "Il contorno è chiuso: i giri interni sono vuoti." : "Il contorno non è ancora chiuso: gli estremi devono coincidere."}`)];
  }
  function picked(): Node[] {
    if (sel.size !== 1) return sel.size > 1 ? [h3(`${sel.size} elementi scelti`), note([...[...sel].filter((id) => !isRef(id)).map((id) => nameOf(id)), ...(chosenRefs().length ? [`${geometries(chosenRefs().length)} da DXF`] : [])].join(", ")), ...flagBox(), el("div", { className: "actions" }, ...freeButton(), button("Elimina", () => remove(), "danger"))] : [];
    const id = [...sel][0]!, p = S.points.find((x) => x.id === id), k = S.slots.find((x) => x.id === id), c = [...S.sketch.circles, ...S.sketch.arcs].find((x) => x.id === id), n = S.sketch.nodes.find((x) => x.id === id), r = S.sketch.lines.find((x) => x.id === id), con = S.sketch.cons.find((x) => x.id === id), frame = S.points.slice(0, 2).some((x) => x.id === id);
    const out: Node[] = [h3(con ? conName(con) : p ? `${belt ? "Centro" : "Punto"} ${p.name}` : nameOf(id))];
    if (p) out.push(field("Nome", p.name, "", (t) => { const n = t.trim(); if (!n) return false; return commit({ ...S, points: S.points.map((x) => (x.id === id ? { ...x, name: n.slice(0, 60) } : x)) }); }), note(`X ${show(p.x)} mm, Y ${show(p.y)} mm`), ...(belt ? wheelFields(p) : []));
    if (k) {
      const c0 = el("select", {}, el("option", { value: "", textContent: "Diritta" }), ...[...core(), ...S.sketch.nodes].filter((x) => x.id !== k.a && x.id !== k.b).filter((x) => x.id.startsWith("p")).map((x) => el("option", { value: x.id, textContent: `Arco con centro ${nameOf(x.id)}` })));
      c0.value = k.c ?? ""; c0.setAttribute("aria-label", "Forma dell'asola");
      c0.onchange = () => {
        const s = structuredClone(S), t = s.slots.find((x) => x.id === id)!;
        if (c0.value) t.c = c0.value; else delete t.c;
        // un'asola ad arco non è più una linea: le quote che la usavano come tale decadono
        if (t.c) s.sketch.cons = s.sketch.cons.filter((x) => x.a !== id && x.b !== id);
        commit(solveShape(s), "Con questo centro le quote non si possono rispettare");
      };
      out.push(field("Larghezza", show(k.width), "mm", (t) => { const n = parseNum(t); if (!(n > 0)) { toast("Valore non valido"); return false; } return commit({ ...S, slots: S.slots.map((x) => (x.id === id ? { ...x, width: n } : x)) }); }, { exact: k.width }), el("label", { className: "field" }, el("span", { textContent: "Forma" }), c0));
      const w = slotPath(pointAt(k.a)!, pointAt(k.b)!, k.c ? pointAt(k.c) : undefined);
      out.push(note(w.arc ? `Raggio ${show(w.radius)} mm, apertura ${show(((w.length / w.radius) * 180) / Math.PI)}°` : `Interasse ${show(w.length)} mm`));
    }
    if (c && !S.sketch.cons.some((x) => x.type === "radius" && x.a === id)) out.push(note(`Raggio ${show((entity(S, id) as { r: number }).r)} mm, non quotato`));
    if (r) { const a = pointAt(r.a)!, b = pointAt(r.b)!; out.push(note(`Lunghezza ${show(dist(a, b))} mm, inclinazione ${show(Math.round(((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) * 1000) / 1000)}°`)); }
    if (n) out.push(note(`X ${show(n.x)} mm, Y ${show(n.y)} mm`));
    if (refAt(id)) out.push(...refRows(id).map(([t, v]) => note(`${t} ${v}`)));
    out.push(...flagBox());
    if (!frame) out.push(el("div", { className: "actions" }, ...freeButton(), button("Elimina", () => remove(), "danger")));
    return out;
  }
  /** che cosa si sa dell'inclinazione della base di un elemento */
  function tiltNote(): string {
    if (belt) return `L'origine è in ${S.points[0]!.name}, che resta fermo; gli assi sono quelli del foglio. Trascina un centro o quotalo: quello che c'è montato lo segue.`;
    if (S.points.length < 2) return S.points.length ? "Il primo foro è l'origine. Il secondo completa il riferimento della parte." : "Fai clic con Foro sul centro di due fori del disegno: il primo diventa l'origine.";
    if (S.sketch.refs || edgesOf(S.sketch).length) return "Con un contorno la forma dell'elemento cambia solo qui: sul foglio si sposta e si ruota, ma non si allunga. Se togli tutto il contorno torna come prima.";
    const [a, b] = S.points as [Shape["points"][number], Shape["points"][number]], base = `${a.name}–${b.name}`, origin = `L'origine è in ${a.name}, che resta fermo.`;
    if (state.turns) return `${origin} ${b.name} si può inclinare trascinandolo: l'inclinazione di ${base} non conta tra le quote mancanti e non gira l'elemento sul foglio.`;
    const r = state.dof && Math.abs(b.y) < 1e-9 ? addConstraint(S, { type: "horizontal", a: a.id, b: b.id }) : null;
    return r?.ok && missing(r.shape) < missing(S) ? `${origin} Ci sono quote riferite agli assi: manca l'inclinazione di ${base}. Scegli i due punti e metti Orizzontale, oppure quotala.` : origin;
  }
  function row(c: MConstraint, input: boolean) {
    const x = button("✕", () => { if (commit(removeFromShape(S, new Set([c.id])))) { clean(); refresh(); } }, "icon");
    x.setAttribute("aria-label", `Togli ${conName(c)}`);
    const name = button(conName(c), () => { sel = new Set([c.id]); refresh(); }, "link"), li = el("li", { className: sel.has(c.id) ? "on" : "" }, name);
    if (input) {
      const v = el("input", { type: "text", inputMode: "decimal", value: show(shown(c)) });
      v.setAttribute("aria-label", conName(c));
      v.onchange = () => { if (!changeValue(c.id, v.value)) refresh(); };
      v.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") v.blur(); };
      li.append(el("span", { className: "unit" }, withSteps(v, { exact: shown(c) }), el("span", { textContent: c.type === "angle" ? "°" : "mm" })));
    }
    li.append(x);
    return li;
  }
  function refresh() {
    state = freedom(S);
    q("#el-title").textContent = title();
    const st = q("#el-state");
    // per un elemento contano i suoi punti: la costruzione può restare libera
    const blank = world && !S.sketch.nodes.length && !S.sketch.refs, bare = world && !S.sketch.nodes.length, left = world || belt ? state.dof + (state.turns ? 1 : 0) : missing(S), way = belt ? runOf(S) : null;
    const solid = !world && !!S.sketch.refs;
    st.className = `status ${unset() ? "warning" : solid || bare || !left ? "ok" : "warning"}`;
    st.textContent = unset() ? `Mett${S.points.length ? "i il secondo foro" : "i i due fori di riferimento"}` : solid ? "Forma fissata dal contorno" : blank ? "Vuoto" : bare ? "Solo riferimenti" : left ? (left === 1 ? "Manca 1 quota" : `Mancano ${left} quote`) : world ? "Definito del tutto" : "Vincolato del tutto";
    const acts = q("#el-actions"), icon = (name: string, path: string, run: () => void, off: boolean) => { const b = button("", run, "ic", off); b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${path}</svg>`; b.title = name; b.setAttribute("aria-label", name); return b; };
    const cancel = button("Annulla", () => { if (JSON.stringify(S) !== opened && !cancel.dataset.sure) { cancel.dataset.sure = "1"; cancel.textContent = "Scarto le modifiche?"; return; } close(); });
    const steps = () => [icon("Annulla l'ultima modifica", ICON.undo, () => step(undo, redo), !undo.length), icon("Ripeti", ICON.redo, () => step(redo, undo), !redo.length), cancel];
    acts.replaceChildren(...steps(), button("Fine, torna al foglio", finish, "primary"));
    const g = el("div", { className: "palette-grid" });
    for (const t of tools0) {
      const name = (world && t.short) || t.name;
      const b = el("button", { type: "button", className: `palette-item${t.id === tool ? " on" : ""}`, title: `${name} (${t.key.toUpperCase()})` });
      b.innerHTML = `<svg viewBox="0 0 36 32" width="42" height="37" aria-hidden="true">${t.icon}</svg><span>${name}</span>`;
      b.dataset.eltool = t.id;
      b.dataset.info = (t.hint || "Seleziona: un clic sceglie un elemento, trascinando si sposta. Maiusc ne aggiunge altri, dal vuoto si sceglie con un riquadro.").replace(/^[^:]*: (.)/, (_, c: string) => c.toUpperCase());
      b.onclick = () => setTool(t.id);
      g.append(b);
    }
    const r = el("div", { className: "el-rules" });
    for (const x of rules0) { const b = button("", () => applyRule(x.type), "", !rulesFor(x.type).length); b.append(el("b", { textContent: x.mark }), x.name); b.dataset.info = RULE_INFO[x.type]!; b.dataset.infoTitle = x.name; r.append(b); }
    const count = el("input", { type: "number", min: 3, max: 24, value: sides });
    count.setAttribute("aria-label", "Lati del poligono");
    count.onchange = () => { sides = Math.min(24, Math.max(3, Math.round(Number(count.value)) || 6)); count.value = String(sides); };
    count.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") count.blur(); };
    const load = button("Importa DXF…", importDxf, "el-load");
    load.dataset.info = world ? "Porta qui le geometrie di un disegno CAD, come riferimento a cui agganciarsi. Si possono eliminare, spostare o rendere quotabili." : "Dà all'elemento il contorno di una parte disegnata nel CAD. Poi lo allinei ai suoi punti.";
    tools.replaceChildren(el("div", { className: "palette-title", textContent: "Strumenti" }), g, ...(belt ? [] : [load]), ...(tool === "polygon" ? [el("label", { className: "field" }, el("span", { textContent: "Lati" }), count)] : []), el("div", { className: "palette-title", textContent: "Vincoli" }), r, el("p", { className: "palette-note", textContent: "Per i vincoli scegli prima gli elementi. Maiusc + clic ne sceglie più di uno, trascinando dal vuoto si scelgono con un riquadro. Per la simmetria: due punti e un asse." }));
    const dims = S.sketch.cons.filter(isDim), rules = S.sketch.cons.filter((c) => !isDim(c)), top = side.scrollTop;
    side.replaceChildren(...(S.module ? [...(typeof way === "string" ? [note(`Così ${way}.`)] : []), field("Modulo", show(S.module), "mm", (t) => { const m = parseNum(t); if (!(m > 0 && m <= 1000)) { toast("Valore non valido"); return false; } return regear((n) => { n.module = m; }); }, { step: MODULE_STEP })] : way ? [note(typeof way === "string" ? `Così ${way}.` : `Lunghezza della cinghia ${fmt(way.length, 1)} mm.`)] : []), ...picked(), ...edgePanel(), ...refPanel(), h3("Quote"), dims.length ? el("ul", { className: "el-list" }, ...dims.map((c) => row(c, true))) : note("Nessuna quota. Premi Quota e scegli due elementi."),
      ...(rules.length ? [h3("Vincoli"), el("ul", { className: "el-list" }, ...rules.map((c) => row(c, false)))] : []),
      ...(bare ? [] : [note(state.dof ? "Quello che è in blu si può ancora muovere: trascinalo o quotalo." : "Ogni misura è determinata.")]),
      note(world ? "Quote e vincoli possono partire anche dagli assi X e Y del foglio. Fisso blocca un punto dov'è. Il meccanismo in trasparenza qui non si modifica."
        : `${tiltNote()} Le geometrie tratteggiate servono solo a quotare: nel foglio non compaiono.`));
    side.scrollTop = top;
    const tip = tool === "align" ? `Allinea: ${["fai clic sul primo punto del disegno importato.", "ora il punto dove deve arrivare.", "ora un secondo punto del disegno importato.", "ora il punto verso cui deve stare."][marks4.length]}` : tool === "shift" ? "Sposta: fai clic su un punto del disegno importato, poi dove deve arrivare." : tools0.find((t) => t.id === tool)!.hint, extra = tool === "dim" && picks.length ? `Hai scelto ${nameOf(picks[0]!)}: fai clic sul secondo elemento, o nel vuoto per quotarne la misura.` : tool === "angle" && picks.length === 1 ? "Ora la seconda linea, o il punto al vertice." : tool === "angle" && picks.length === 2 ? "Ora il terzo punto." : tool === "arc" && second0 ? "Ora un punto dell'arco." : "";
    hint.hidden = !tip; hint.textContent = `${extra || tip} Esc per finire.`;
    svg.classList.toggle("tool", tool !== "select");
    draw();
  }
  function setTool(t: Tool) { if (unset() && t !== "select" && t !== "hole" && t !== "shift") { toast("Metti prima due fori: danno il riferimento della parte"); return; } tool = t; knife = null; marks4 = []; picks = []; first = null; second0 = null; cursor = null; sel.clear(); closeInput(); refresh(); }
  function finish() {
    if (unset()) { toast("Metti almeno due fori: una parte si collega con le sue cerniere"); return; }
    const err = done(S);
    if (err) { toast(err); return; }
    close();
  }
  function close() { closeMenu(); hideInfo(); open = false; root.hidden = true; root.replaceChildren(); document.removeEventListener("keydown", keys); document.removeEventListener("keyup", released); seen.disconnect(); }

  // --- puntatore -----------------------------------------------------------------------------
  /** gli stessi gesti del foglio (app.ts). `only`: con un clic senza trascinare resta scelto solo questo; `no`: perché la selezione non si sposta */
  let drag: { kind: "pan"; x: number; y: number; moved: boolean } | { kind: "marquee"; from: XY; keep: Set<string>; moved: boolean } | { kind: "move"; id: string; group: boolean; only?: string; no?: string; before: string; start: XY; moved: boolean } | { kind: "label"; id: string; before: string; start: XY; off: [number, number]; moved: boolean } | null = null, downAt: XY = { x: 0, y: 0 }, last: { id: string | null; t: number } = { id: null, t: 0 };
  // il clic che crea una quota apre la sua casella: non deve toglierle subito il fuoco
  svg.addEventListener("mousedown", (e) => e.preventDefault());
  let right = false, held = false, space = false;
  const touches = new Map<number, XY>();
  let pinch: { d: number; c: XY } | null = null;
  function pinchState() { const [a, b] = [...touches.values()] as [XY, XY]; return { d: dist(a, b) || 1, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; }
  /** punti su cui poggiano le geometrie scelte */
  const pointsOf = (ids: Iterable<string>) => new Set([...ids].flatMap((id) => {
    const l = S.sketch.lines.find((x) => x.id === id) ?? S.slots.find((x) => x.id === id), a = S.sketch.arcs.find((x) => x.id === id), c = S.sketch.circles.find((x) => x.id === id);
    return l ? [l.a, l.b] : a ? [a.a, a.b, a.c] : c ? [c.c] : pointAt(id) ? [id] : [];
  }));
  /** la geometria fa parte di una selezione più ampia: per esempio l'estremo di una linea scelta con altre */
  const partOfSel = (id: string) => { if (sel.size < 2 || sel.has(id)) return false; const all = pointsOf(sel), own = pointsOf([id]); return own.size > 0 && [...own].every((p) => all.has(p)); };
  /** geometrie del tutto dentro il riquadro. Gli estremi seguono la loro figura e non contano a parte, così i vincoli tra le figure restano disponibili */
  function inside(a: XY, b: XY): string[] {
    const is = (p: XY) => p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y), at = (id: string) => is(pointAt(id)!);
    const arcs = curves(shapeCurves()).arcs.slice(S.sketch.circles.length).filter((c) => Array.from({ length: 25 }, (_, i) => onArc(c, c.from + (c.sweep * i) / 24)).every(is));
    const figures = [...S.sketch.lines.filter((l) => at(l.a) && at(l.b)), ...S.slots.filter((k) => at(k.a) && at(k.b)), ...arcs, ...S.sketch.circles.filter((c) => { const o = pointAt(c.c)!; return is({ x: o.x - c.r, y: o.y - c.r }) && is({ x: o.x + c.r, y: o.y + c.r }); })].map((x) => x.id);
    if (S.sketch.refs) { const all = boxes(S.sketch.refs); S.sketch.refs.forEach((r, i) => { const q = all[i]!; if (is({ x: q.x0, y: q.y0 }) && is({ x: q.x1, y: q.y1 })) figures.push(r.id); }); }
    const own = pointsOf(figures), slotted = ends();
    return [...S.points.filter((p) => is(p) && !(own.has(p.id) && slotted.has(p.id))), ...S.sketch.nodes.filter((p) => is(p) && !own.has(p.id))].map((p) => p.id).concat(figures);
  }
  /** perché più geometrie insieme non si possono spostare: con un punto fermo si deformerebbero */
  function stuck(): string | undefined {
    if (chosenRefs().length) return "Le geometrie importate non si trascinano: usa Sposta nel pannello a destra";
    const pts = pointsOf(sel), origin = world ? undefined : S.points[0], still = [...pts].filter((id) => state.fixed.has(id));
    if (origin && pts.has(origin.id)) return `${origin.name} è l'origine ${whole} e resta fermo: per spostare il resto toglilo dalla selezione, con le geometrie che vi si appoggiano`;
    return still.length ? `La selezione non si sposta: ${listing(still.map(nameOf))} ${still.length > 1 ? "sono fermi" : "è fermo"} per quote e vincoli` : undefined;
  }
  svg.addEventListener("pointerdown", (e) => {
    right = isRight(e); held = !right && e.button === 0;
    (document.activeElement as HTMLElement | null)?.blur?.();
    svg.setPointerCapture(e.pointerId);
    downAt = { x: e.clientX, y: e.clientY };
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        if (drag && "before" in drag && drag.moved) S = JSON.parse(drag.before) as Shape;
        drag = null; marquee = null; first = null; second0 = null; cursor = null;
        pinch = pinchState();
        refresh();
        return;
      }
    }
    const w = toWorld(e);
    if (e.button === 1 || space) { e.preventDefault(); drag = { kind: "pan", x: e.clientX, y: e.clientY, moved: true }; svg.classList.add("panning"); return; }
    if (right || e.button !== 0) return;
    if (tool === "select") {
      const point = nearPoint(w), label = point ? null : labelAt(e), id = label ?? pick(w), twice = !!label && last.id === label && e.timeStamp - last.t < 400;
      last = { id: label, t: e.timeStamp };
      if (twice) { sel = new Set([label]); refresh(); openInput(label); return; }
      if (e.shiftKey && id) { if (sel.has(id)) sel.delete(id); else sel.add(id); refresh(); return; }
      if (!id || id === "X" || id === "Y") {
        // gli assi attraversano tutto il foglio: un clic li sceglie, ma da lì parte anche il riquadro
        const keep = e.shiftKey ? new Set(sel) : new Set<string>();
        sel = new Set(id ? [id] : keep);
        drag = { kind: "marquee", from: w, keep, moved: false };
        refresh();
        return;
      }
      if (label) {
        sel = new Set([label]);
        const c = S.sketch.cons.find((x) => x.id === label)!, t = layer.querySelector<SVGGraphicsElement>(`[data-dim="${label}"] text`)!.getBoundingClientRect(), p = toWorld({ clientX: t.x + t.width / 2, clientY: t.y + t.height / 2 }), an = dimAnchor(S, c)!;
        const o = "vertex" in an ? an.vertex : "center" in an ? an.center : { x: (an.a.x + an.b.x) / 2, y: (an.a.y + an.b.y) / 2 };
        drag = { kind: "label", id: label, before: JSON.stringify(S), start: w, off: [p.x - o.x, p.y - o.y], moved: false };
      } else {
        // si può afferrare la selezione anche da un suo estremo: si sposta comunque tutta
        const part = partOfSel(id);
        if (!sel.has(id) && !part) sel = new Set([id]);
        const group = [...sel].filter((x) => pointsOf([x]).size).length > 1, no = group || chosenRefs().length ? stuck() : undefined;
        drag = { kind: "move", id, group, ...(sel.size > 1 ? { only: id } : {}), ...(no ? { no } : {}), before: JSON.stringify(S), start: w, moved: false };
      }
      refresh();
      return;
    }
    if (tool === "dim" || tool === "angle") {
      const id = pick(w);
      if (!id) { if (tool === "dim" && picks.length === 1) dimension(picks[0]!, undefined, w); return; }
      if (isRef(id)) { toast(world ? "Le geometrie importate non si quotano: sceglile e usa Rendi quotabile" : "Il contorno importato non si quota: quota i fori"); return; }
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
    if (tool === "trim") { trimAt(w); return; }
    const a = anchor(w, e);
    if (tool === "point") { put(mark(S, a)); return; }
    if (tool === "hole" && belt) { addCenter(a); return; }
    if (tool === "align") { alignAt(a.p); return; }
    if (tool === "hole" && part && !S.points.length) {
      // il primo foro è l'origine: il disegno gli si sposta attorno, e la vista resta dov'è
      const s = place({ ...S, sketch: { ...S.sketch, refs: refs().map((r) => movedRef(r, -a.p.x, -a.p.y)) } }, { p: { x: 0, y: 0 }, on: [] }, freeName());
      view.x += a.p.x * view.k; view.y -= a.p.y * view.k;
      commit(s.s); return;
    }
    if (tool === "hole" && part && S.points.length === 1 && dist(a.p, S.points[0]!) < 1e-6) { toast("Qui c'è già il primo foro"); return; }
    if (tool === "hole") { const r = place(S, a, freeName()); if (commit(r.s)) { sel = new Set([r.id]); refresh(); } return; }
    if (!first) { first = a; cursor = a; sel.clear(); refresh(); return; }
    second(a, e.altKey);
  });
  function second(a: Anchor, alt: boolean) {
    const f = first!, e = second0;
    if (tool !== "arc" || e) { first = null; second0 = null; cursor = null; }
    if (dist(f.p, a.p) * view.k < 4) { if (tool === "poly") first = f; draw(); return; }
    if (tool === "shift") { const ids = shifting; setTool("select"); moveRefs(ids, a.p.x - f.p.x, a.p.y - f.p.y); }
    else if (tool === "slot") addSlotHere(f, a);
    else if (tool === "circle") put(circle(S, f, a));
    else if (tool === "rect") put(rectangle(S, f, a), "Scegli due angoli che non siano sulla stessa linea");
    else if (tool === "polygon") put(polygon(S, f, a, sides));
    else if (tool === "arc") { if (e) put(arcFigure(S, f, e, a), "I tre punti sono allineati: l'arco non esiste"); else { second0 = a; cursor = a; refresh(); } }
    else {
      const m = put(line(S, f, a, tool === "axis", !alt), "Questa linea c'è già");
      // la polilinea continua dall'ultimo vertice, finché non torna su un punto che c'era
      if (m && tool === "poly" && !a.ref) { const { x, y } = pointAt(m.end!)!; first = { ref: m.end!, p: { x, y }, on: [] }; cursor = first; sel.clear(); refresh(); }
    }
  }
  svg.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size === 2) {
      const n = pinchState(), r = svg.getBoundingClientRect();
      view.x += n.c.x - pinch.c.x; view.y += n.c.y - pinch.c.y;
      zoom(n.d / pinch.d, n.c.x - r.left, n.c.y - r.top);
      pinch = n;
      return;
    }
    const w = toWorld(e);
    if (!drag) {
      if (tool === "trim") { const c = cutHere(w), was = knife; knife = c && typeof c !== "string" ? { cut: c, at: w } : null; if (knife || was) draw(); hoverSheet(e, null, () => null); return; }
      const over = tool === "select" || tool === "dim" || tool === "angle" ? pick(w) : null;
      cursor = tool !== "select" && tool !== "dim" && tool !== "angle" ? anchor(w, e) : null;
      if (over !== hover || cursor) { hover = over; draw(); }
      const aim = tool === "select" ? over ?? labelAt(e) : null;
      svg.classList.toggle("over", !!aim);
      hoverSheet(e, aim, () => about(aim!));
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4) return;
    drag.moved = true;
    if (drag.kind === "pan") { view.x += e.clientX - drag.x; view.y += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; draw(); return; }
    if (drag.kind === "marquee") { marquee = { a: drag.from, b: w }; sel = new Set([...drag.keep, ...inside(drag.from, w)]); draw(); return; }
    const d = drag;
    if (d.kind === "move" && d.no) { toast(d.no); drag = null; return; }
    if (d.kind === "label") { S = { ...S, sketch: { ...S.sketch, cons: S.sketch.cons.map((c) => (c.id === d.id ? { ...c, off: [d.off[0] + w.x - d.start.x, d.off[1] + w.y - d.start.y] } : c)) } }; draw(); return; }
    const g = grid(), t = e.altKey ? w : { x: Math.round(w.x / g) * g, y: Math.round(w.y / g) * g }, pins = new Map<string, XY>(), was = JSON.parse(d.before) as Shape;
    const at = (id: string) => [...was.points, ...was.sketch.nodes].find((p) => p.id === id)!, shift = (id: string) => { const p = at(id); pins.set(id, { x: p.x + w.x - d.start.x, y: p.y + w.y - d.start.y }); };
    if (d.group) {
      // tutta la selezione, della stessa quantità; si aggancia alla griglia il punto afferrato
      const pts = [...pointsOf(sel)], o = at(pts.includes(d.id) ? d.id : pts[0]!), r = (v: number) => (e.altKey ? v : Math.round(v / g) * g), dx = r(o.x + w.x - d.start.x) - o.x, dy = r(o.y + w.y - d.start.y) - o.y;
      for (const id of pts) { const p = at(id); pins.set(id, { x: p.x + dx, y: p.y + dy }); }
      for (const c of was.sketch.circles) if (sel.has(c.id)) pins.set(c.id, { x: c.r, y: 0 });
      S = solveShape(S, pins) ?? S;
      state = freedom(S);
      draw();
      return;
    }
    const line = S.sketch.lines.find((l) => l.id === d.id) ?? S.slots.find((k) => k.id === d.id), circle = S.sketch.circles.find((c) => c.id === d.id), arc = S.sketch.arcs.find((c) => c.id === d.id);
    if (line) { shift(line.a); shift(line.b); } else if (arc) { shift(arc.a); shift(arc.b); shift(arc.c); } else if (circle) pins.set(circle.id, { x: dist(pointAt(circle.c)!, t), y: 0 }); else if (pointAt(d.id)) pins.set(d.id, (!e.altKey && onRef(w, true)) || t); else return;
    S = solveShape(S, pins) ?? S;
    state = freedom(S);
    draw();
  });
  const up = (e: PointerEvent) => {
    touches.delete(e.pointerId);
    held = false;
    if (right) return;
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    svg.classList.remove("panning");
    const d = drag;
    drag = null;
    // spostare la vista non conclude la figura che si sta disegnando
    if (d?.kind === "pan") return;
    if (first && e.type === "pointerup" && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) { second(anchor(toWorld(e), e), e.altKey); return; }
    if (!d) return;
    if (d.kind === "marquee") { marquee = null; refresh(); return; }
    if (d.kind === "move" && !d.moved && d.only) { sel = new Set([d.only]); refresh(); }
    if (d.moved && e.type === "pointercancel") { S = JSON.parse(d.before) as Shape; refresh(); return; }
    if (d.moved && JSON.stringify(S) !== d.before) { undo.push(d.before); redo = []; refresh(); }
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  /** voce Elimina: dice prima quali altre geometrie, quote e vincoli vanno via */
  function removeItem(): MenuItem {
    const ids = removable(), next = removeFromShape(S, ids), frame = S.points.slice(0, 2), kept = ids.size ? frameIn(sel).map((p) => p.name) : [], one = sel.size === 1 ? [...sel][0]! : "", con = S.sketch.cons.find((c) => c.id === one);
    const all = (s: Shape) => [...s.points, ...s.slots, ...s.sketch.nodes, ...s.sketch.lines, ...s.sketch.circles, ...s.sketch.arcs], left = new Set([...all(next), ...next.sketch.cons].map((x) => x.id));
    // gli estremi di linee e asole vanno via con loro: non serve nominarli
    const ends = new Set([...S.sketch.nodes.filter((x) => !x.mark).map((x) => x.id), ...S.slots.flatMap((k) => [k.a, k.b])]), shapes = all(S).filter((x) => !left.has(x.id) && !sel.has(x.id) && !ends.has(x.id)).map((x) => nameOf(x.id));
    const n = S.sketch.cons.filter((c) => !left.has(c.id) && !sel.has(c.id) && c.type !== "coincident").length, extra = [...shapes, ...(n ? [n === 1 ? "1 quota o vincolo" : `${n} quote o vincoli`] : [])];
    const what = !one ? "la selezione" : con ? (isDim(con) ? "la quota" : "il vincolo") : S.points.some((p) => p.id === one) ? `punto ${nameOf(one)}` : nameOf(one);
    return { label: `Elimina ${what}${extra.length || kept.length ? ` (${[extra.length && `toglie ${listing(extra)}`, kept.length && `${kept.join(" e ")} ${kept.length > 1 ? "restano" : "resta"}`].filter(Boolean).join("; ")})` : ""}`, icon: ICON.delete, key: "Canc", danger: true, run: () => remove(),
      off: !ids.size && part ? "I primi due fori danno il riferimento della parte" : !ids.size ? `${frame[0]!.name} e ${frame[1]!.name} danno il riferimento ${whole}: si eliminano dal foglio` : (one === "X" || one === "Y") && "Gli assi del foglio non si eliminano" };
  }
  svg.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const touch = (e as PointerEvent).pointerType === "touch";
    if (touch ? touches.size > 1 || tool !== "select" || !!drag?.moved : held || drag) return;
    drag = null; marquee = null;
    // come Esc: interrompe la figura o la quota che si stava disegnando
    if (picks.length || first) { picks = []; first = null; second0 = null; cursor = null; refresh(); return; }
    if (tool !== "select") setTool("select");
    const w = toWorld(e), point = nearPoint(w), id = (point ? null : labelAt(e)) ?? pick(w);
    if (!id) sel.clear(); else if (!sel.has(id) && !partOfSel(id)) sel = new Set([id]);
    refresh();
    const undos: MenuItem[] = [{ label: "Annulla l'ultima modifica", icon: ICON.undo, key: "Ctrl+Z", off: !undo.length && "Niente da annullare", run: () => step(undo, redo) }, { label: "Ripeti", icon: ICON.redo, key: "Ctrl+Y", off: !redo.length && "Niente da ripetere", run: () => step(redo, undo) }];
    if (!id) { openMenu(e.clientX, e.clientY, world ? "Scheletro" : "Editor", [undos, [{ label: "Adatta la vista", icon: ICON.fit, run: fit }], [{ label: "Fine, torna al foglio", run: finish }]]); return; }
    const ids = [...sel], con = ids.length === 1 ? S.sketch.cons.find((c) => c.id === ids[0]) : undefined, geo = ids.every((x) => !S.sketch.cons.some((c) => c.id === x)), [a, b] = ids as [string, string | undefined];
    const arc = ids.length === 1 && S.slots.some((k) => k.id === a && k.c), aux = [...S.sketch.lines, ...S.sketch.circles, ...S.sketch.arcs].filter((x) => sel.has(x.id));
    openMenu(e.clientX, e.clientY, ids.length > 1 ? `${ids.length} elementi scelti` : con ? conName(con) : S.points.some((p) => p.id === a) ? `Punto ${nameOf(a)}` : nameOf(a).replace(/^./, (c) => c.toUpperCase()), [
      [con && isDim(con) && { label: "Cambia valore", run: () => openInput(con.id) }, geo && ids.length < 3 && (arc || !!newDimension(S, a, b)) && { label: ids.length > 1 ? "Quota tra i due" : "Quota", run: () => dimension(a, b, null) }],
      geo ? rules0.filter((x) => rulesFor(x.type).length).map((x) => ({ label: x.name, run: () => applyRule(x.type) })) : [],
      [!belt && aux.length > 0 && { label: world ? "Asse o costruzione" : "Fa parte del contorno", checked: aux.every((x) => x[flag]), run: () => setFlag(!aux.every((x) => x[flag])) }, chosenRefs().length > 0 && { label: ids.length > 1 ? "Rendi quotabili" : "Rendi quotabile", run: makeFree }],
      [removeItem()],
    ]);
  });
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const [out, into, all] = root.querySelectorAll<HTMLButtonElement>(".el-zoom button");
  out!.onclick = () => zoom(0.8); into!.onclick = () => zoom(1.25); all!.onclick = fit;
  function keys(e: KeyboardEvent) {
    if ((e.target as HTMLElement).matches("input, select") || document.querySelector("dialog[open]")) return;
    const k = e.key.toLowerCase();
    if (e.key === " ") { if (!(e.target as HTMLElement).matches("button, summary")) { e.preventDefault(); space = true; } return; }
    if (e.key === "Escape") { if (picks.length || first) { picks = []; first = null; second0 = null; cursor = null; refresh(); } else setTool("select"); return; }
    if (e.ctrlKey || e.metaKey) { if (k === "z" || k === "y") { e.preventDefault(); if (k === "y" || e.shiftKey) step(redo, undo); else step(undo, redo); } else if (k === "s") e.preventDefault(); return; }
    if (k === "delete" || k === "backspace") { e.preventDefault(); remove(); return; }
    if (e.key === "Enter" && tool === "dim" && picks.length === 1) { dimension(picks[0]!, undefined, null); return; }
    const t = tools0.find((x) => x.key === k);
    if (t && !e.altKey) setTool(t.id);
  }
  function released(e: KeyboardEvent) { if (e.key === " ") space = false; }
  document.addEventListener("keydown", keys);
  document.addEventListener("keyup", released);
  let width = 0;
  const seen = new ResizeObserver(() => { if (Math.abs(svg.clientWidth - width) > 1) { width = svg.clientWidth; fit(); } else draw(); });
  seen.observe(svg);
  if (part) tool = "hole";
  refresh(); fit();
  if (load) importDxf();
}
