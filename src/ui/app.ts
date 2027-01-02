/** Editor e simulazione: stato, disegno con il puntatore, comandi, pannelli. */
import { $, type Drag, el, HINTS, type Hit, HIT, type Rail, show, type Tool, TOOLS } from "./parts/shared";
import { Timeline } from "./timeline";
import { deleteDraft, deleteProject, download, leftDrafts, listProjects, loadDraft, loadInfo, loadPaletteHidden, loadProject, newProjectId, openElsewhere, persistent, projectStamp, readDraft, readFile, saveDraft, saveInfo, savePaletteHidden, saveProject } from "./storage";
import { stepSeries } from "./steps";
import { beltExtent, bounds, camExtent, fmt, partExtent, type Pt, thumbnail } from "./render";
import { initPwa } from "./pwa";
import { Pane } from "./pane";
import { initNews, openNews } from "./news";
import { closeMenu, isRight, listing } from "./menu";
import { MANUAL_PARTS, renderManual } from "./manual";
import { loadImage, pack, unpack } from "./images";
import { hideInfo, hoverSheet, initInfo, setInfo } from "./hover";
import { Graph, QUANTITIES, type Quantity } from "./graph";
import { elementOpen } from "./element";
import { createDisk, diskSupported, forgetFile } from "./disk";
import { barHtml, canRun, type Command, commandForKey, ICON } from "./commands";
import { resample, type Solution } from "../sim/synthesis";
import { beltHolds, holds, isDefined, turnBelt } from "../sim/sketch";
import { keyedHold, nudge, settle, shapeChange, turnKeyed } from "../sim/settle";
import { crankAngle, csv } from "../sim/results";
import type { GuideRail } from "../sim/rails";
import type { Draft, SpeedBy } from "../sim/law";
import { checkCycle, checkDrives } from "../sim/inverse";
import { checkScrews } from "../sim/screw";
import { checkCollisions, collide, type Collisions, hasPlanes } from "../sim/collisions";
import { computeForces, type Forces, hasLoads } from "../sim/forces";
import { mainMotor } from "../sim/drive";
import { syncTurns } from "../sim/turn";
import { tableCam } from "../model/table";
import { computeCycle, type Cycle, type Sample, sampleAt, whyStuck } from "../sim/cycle";
import { followerOf } from "../sim/cam";
import { holdBases } from "../sim/apply";
import { analyse, type Analysis, type Remedy } from "../sim/analysis";
import { hiddenBy } from "../model/tree";
import { torsionOf, tuneTorsions } from "../model/torsion";
import { nearestInSlot } from "../model/slots";
import { skeletonExtent, type Snap, snapTo } from "../model/skeleton";
import { alignShafts, joinShaft, linksOn, motorOn, shaftOf } from "../model/shafts";
import { refuse } from "../model/rules";
import { compile, flipLaw, type Plan, type Planned } from "../model/plan";
import { leadOf, nameMotors, syncMotors } from "../model/motors";
import { layerIds, layersOf, layerTints, ownersOf, settleLayers, visibleIds } from "../model/layers";
import { filterKinds, type Kind, KINDS, newKinds } from "../model/kinds";
import type { Joint } from "../model/joints";
import { orbit } from "../model/gears";
import { toDxf } from "../model/dxf";
import { camOf, type CamType, cylinderFoot, cylinderOf, dist, driverIds, emptyDoc, guideLink, guideOf, hasOutline, hasRod, holdCylinders, isCamBody, linkOf, linksAt, type MBelt, type MCam, type MCylinder, type MechDoc, mergedInto, mergeDoc, mergePoints, type MGuide, mirrorSketch, type MLink, motionOf, type MPoint, type MotionStep, type MSpring, newId, pointOf, prune, putInSlot, reframeSketch, slideAt, slotEnds, slotOf, slotsOf, springNoun, springOf, springsAt, targetName, tuneSprings, usedPoints } from "../model/doc";
import { alignBelts, beltOf, rootMotor } from "../model/belts";
import { EXAMPLES } from "../examples";
import readmeText from "../../docs/manuale/README.md?raw";
import calcoliText from "../../docs/manuale/calcoli.md?raw";
import type { Ctx, Own, Parts } from "./parts/ctx";
import { hitTools } from "./parts/hit";
import { fieldTools } from "./parts/fields";
import { motorPanels } from "./parts/motors";
import { editRoute } from "../sim/route";
import { planPanels, unitsOf } from "./parts/plans";
import { tablePanels } from "./parts/table";
import { pointPanels } from "./parts/points";
import { motionPanels } from "./parts/motions";
import { screwPanels } from "./parts/screw";
import { springPanels } from "./parts/springs";
import { camPanels } from "./parts/cams";
import { linkPanels } from "./parts/links";
import { beltTools } from "./parts/belts";
import { resultPanels } from "./parts/results";
import { layerWindow } from "./parts/layers";
import { treeView } from "./parts/tree";
import { paletteSections } from "./parts/palettes";
import { aboutCards } from "./parts/about";
import { exportTools } from "./parts/export";
import { poseTools } from "./parts/poses";
import { contextMenus } from "./parts/menus";
import { createTools } from "./parts/create";
import { sheetDrawing } from "./parts/sheet";

export function start() {
  // --- parti: ognuna riceve il contesto e restituisce le sue funzioni ------------------------
  // i valori si leggono al momento dell'uso, quindi il contesto può nominare anche quello che è scritto più sotto
  const own: Own = {
    get view() { return view; },
    get doc() { return doc; }, set doc(v) { doc = v; },
    get opts() { return opts; },
    get cycle() { return cycle; },
    get railCache() { return railCache; }, set railCache(v) { railCache = v; },
    get info() { return info; },
    get seen() { return seen; },
    get iso() { return iso; }, set iso(v) { iso = v; },
    get tints() { return tints; },
    get offKinds() { return offKinds; },
    get lit() { return lit; }, set lit(v) { lit = v; },
    get spot() { return spot; }, set spot(v) { spot = v; },
    get sel() { return sel; }, set sel(v) { sel = v; },
    get pending() { return pending; }, set pending(v) { pending = v; },
    get rail() { return rail; }, set rail(v) { rail = v; },
    get sim() { return sim; },
    get goal() { return goal; },
    get calib() { return calib; }, set calib(v) { calib = v; },
    get marquee() { return marquee; }, set marquee(v) { marquee = v; },
    get caught() { return caught; }, set caught(v) { caught = v; },
    get hoverSnap() { return hoverSnap; },
    get drag() { return drag; }, set drag(v) { drag = v; },
    get viewport() { return viewport; },
    get playing() { return playing; },
    get graph() { return graph; },
    get imported() { return imported; },
    get backdrop() { return backdrop; },
    get canvas() { return canvas; },
    get meant() { return meant; }, set meant(v) { meant = v; },
    get asked() { return asked; }, set asked(v) { asked = v; },
    get pick() { return pick; }, set pick(v) { pick = v; },
    get speedBy() { return speedBy; }, set speedBy(v) { speedBy = v; },
    get syncView() { return syncView; },
    get growing() { return growing; }, set growing(v) { growing = v; },
    get stage() { return stage; },
    get current() { return current; }, set current(v) { current = v; },
    get offRows() { return offRows; },
    get compare() { return compare; }, set compare(v) { compare = v; },
    get tool() { return tool; },
    get offer() { return offer; }, set offer(v) { offer = v; },
    get camLinear() { return camLinear; },
    get camLever() { return camLever; },
    get camKind() { return camKind; },
    get commands() { return commands; },
    get press() { return press; },
    get touches() { return touches; },
    get held() { return held; },
    get sample() { return sample; }, get selPoints() { return selPoints; }, get shown() { return shown; }, get sees() { return sees; },
    get colorOf() { return colorOf; }, get gridStep() { return gridStep; }, get lawsButton() { return lawsButton; }, get openLaws() { return openLaws; },
    get showSkeleton() { return showSkeleton; }, get springTitle() { return springTitle; }, get activeLayer() { return activeLayer; },
    get isOff() { return isOff; }, get toggleLayer() { return toggleLayer; }, get onlyLayer() { return onlyLayer; }, get title() { return title; },
    get snapPt() { return snapPt; }, get snapV() { return snapV; }, get toWorld() { return toWorld; }, get baseName() { return baseName; },
    get lostWheels() { return lostWheels; }, get send() { return send; }, get fileName() { return fileName; },
    markRow: (id, n, draw) => { if (!$("#laws").hidden) timeline.mark(id, n, draw); },
    posAt, reference, forces, clashes, goTo, toast, edit, look, reveal, setTool, refresh, runCommand, changeLaw, setMode, renderPalette, fit, showLayers, showKinds,
    showRows, raiseSkeleton, open, begin, closeDialogs,
  };
  const ctx = own as Ctx;
  const hitPart = hitTools(ctx);
  const fieldsPart = fieldTools(ctx);
  const motorsPart = motorPanels(ctx);
  const pointsPart = pointPanels(ctx);
  const plansPart = planPanels(ctx);
  const tablePart = tablePanels(ctx);
  const motionsPart = motionPanels(ctx);
  const screwPart = screwPanels(ctx);
  const springsPart = springPanels(ctx);
  const camsPart = camPanels(ctx);
  const linksPart = linkPanels(ctx);
  const beltsPart = beltTools(ctx);
  const resultsPart = resultPanels(ctx);
  const layersPart = layerWindow(ctx);
  const treePart = treeView(ctx);
  const palettesPart = paletteSections(ctx);
  const aboutPart = aboutCards(ctx);
  const exportingPart = exportTools(ctx);
  const posesPart = poseTools(ctx);
  const menusPart = contextMenus(ctx);
  const createPart = createTools(ctx);
  const sheetPart = sheetDrawing(ctx);
  const parts: Parts = { ...hitPart, ...fieldsPart, ...motorsPart, ...pointsPart, ...plansPart, ...tablePart, ...motionsPart, ...screwPart, ...springsPart, ...camsPart, ...linksPart, ...beltsPart, ...resultsPart, ...layersPart, ...treePart, ...posesPart, ...palettesPart, ...aboutPart, ...menusPart, ...createPart, ...sheetPart };
  Object.assign(ctx, parts);
  const { hitPoint, hitLinks, hit, hitId, hitSlot, pathOfSlot } = hitPart;
  const { button, note, h2, tidyTurn, tidy, check } = fieldsPart;
  const { nameOf, commonShaft, shaftPanel, commonMotor, coaxial, shaftName } = motorsPart;
  const { pointPanel, removeSelection } = pointsPart;
  const { pickAt } = motionsPart;
  const { damperPanel, springPanel, torsionPanel } = springsPart;
  const { proposeRadius, camPanel, CAM_NAMES, PLATE_NAMES, camEdit } = camsPart;
  const { linkPanel, cylinderPanel, slotPanel, pairFields, planeFields, importPart, editElement, editBelt, editSkeleton } = linksPart;
  const { beltPanel, centerAt, growBelt } = beltsPart;
  const { resultPanel, docPanel, EMPTY, seriesFor } = resultsPart;
  const { syncLayers, syncKinds, placeLayerWindow, layerFields, showLayerWindow } = layersPart;
  const { treeKeys, shut, renderTree, treePalette } = treePart;
  const { skeletonPalette, synthPalette, variantPalette, imagePalette, insert, goalChanged } = palettesPart;
  const { about } = aboutPart;
  const { poseDown, poseMove, poseUp, posePalette, poseReset, posePoints } = posesPart;
  const { exportSvg, showReport, exportVideo, camOutlines, gearOutlines } = exportingPart;
  const { taking, menuAt } = menusPart;
  const { clickTool, asLink, finishLink, toggleSlide } = createPart;
  const { render, tracesOf, travels } = sheetPart;

  // --- stato ---------------------------------------------------------------------------
  let doc: MechDoc = emptyDoc();
  let project: { id: string | null; dirty: boolean; stamp?: string } = { id: null, dirty: false };
  let sel = new Set<string>();
  let tool: Tool = "select";
  let sim = false, playing = false, time = 0;
  /** istante mostrato sul foglio dalla finestra dei tratti; null è la posizione disegnata */
  let peek: number | null = null;
  /** si sta trascinando un tratto: il meccanismo com'era all'inizio, e l'ultimo riuscito */
  let lawDrag: { before: string; good: string } | null = null;
  /** che cosa cambia quando si scrive la velocità di un tratto */
  let speedBy: SpeedBy = "span";
  let rail: Rail = "draw";
  let undo: string[] = [], redo: string[] = [];
  let info: Analysis = analyse(doc), cycle: Cycle | null = null;
  const view = { x: 0, y: 0, k: 2 };
  const opts = { grid: true, snap: true, traces: true, names: true, lengths: true, vectors: true, loads: true, pitch: true, outlines: true, image: true, ghost: false, tints: true, tags: true, info: loadInfo() };
  let pending: { from: Pt; id: string | null; link: string | null; slot?: string; to: Pt; downAt: Pt } | null = null;
  let clashCache: { c: Cycle | null; x: Collisions | null } = { c: null, x: null };
  let forcesCache: { c: Cycle | null; f: Forces | null } = { c: null, f: null };
  /** variante con cui si confronta: è solo una scelta di vista, non entra nel file */
  let compare: string | null = null;
  let refCache: { key: string; doc: MechDoc; c: Cycle | null } | null = null;
  /** traiettoria voluta per la ricerca */
  const goal = { pts: [] as Pt[], free: true, closed: true, busy: false, done: 0, found: null as Solution[] | null, run: 0, placed: new Set<string>() };
  let calib: Pt[] = [];
  /** larghezza del foglio all'ultimo disegno: se cambia, la vista si adatta */
  let lastW = 0;
  let marquee: { a: Pt; b: Pt } | null = null;
  /** riscrive le spunte di «Mostra» */
  let syncView = () => {}, bonesKey = "";
  let drag: Drag = null, hoverSnap = false;
  /** collegamento indicato nel pannello, da mettere in evidenza sul foglio */
  let spot: Joint | null = null;
  /** albero indicato in un menu, evidenziato sul foglio con i suoi elementi */
  let lit: string | null = null;
  /** asta appena disegnata da un supporto con altri alberi: accanto compare la scelta, finché non si fa altro */
  let offer: { link: string; fresh: boolean } | null = null;
  /** selezione per cui Canc ha già elencato quello che va via */
  let asked = "";
  /** tratto di un movimento voluto di cui si sta scegliendo la posizione sul foglio */
  let pick: { motion: string; step: number } | null = null;
  /** la modifica toglie proprio un attuatore o un movimento: non serve avvisare */
  let meant = false;

  const stage = $("#stage"), canvas = $<SVGSVGElement>("#canvas"), viewport = $<SVGGElement>("#viewport"), backdrop = $<SVGGElement>("#background"), imported = $<SVGGElement>("#imported"), app = $("#app");

  // --- livelli ------------------------------------------------------------------------------
  /** id di quello che si vede; null senza livelli nascosti */
  let seen: Set<string> | null = null;
  /** livello scelto per i nuovi elementi */
  let current = "";
  const sees = (id: string) => !seen || seen.has(id);
  const shown = <T extends { id: string }>(list: T[]) => (seen ? list.filter((e) => seen!.has(e.id)) : list);
  /** i nuovi elementi vanno sempre in un livello visibile, altrimenti sparirebbero appena disegnati */
  const activeLayer = () => { const y = layersOf(doc).filter((l) => !l.hidden); return y.find((l) => l.id === current) ?? y[0]!; };
  /** colori dei livelli per il disegno */
  let tints = new Map<string, string[]>();
  /** tipi di elemento nascosti dal filtro: è solo una scelta di vista, non entra nel file */
  const offKinds = new Set<Kind>();
  /** righe spente dalla gerarchia, e quella isolata con le righe che erano spente prima. Anche questa è solo una scelta di vista */
  const offRows = new Set<string>();
  let iso: { key: string; was: string[] } | null = null;
  function showRows() { offRows.clear(); iso = null; }
  function look() {
    const base = visibleIds(doc);
    seen = filterKinds(doc, base, offKinds, hiddenBy(doc, offRows)) ?? base;
    tints = layerTints(doc); sel = new Set([...sel].filter(sees));
  }
  /** mostra solo i tipi indicati */
  function showKinds(on: (k: Kind) => boolean) {
    for (const [k] of KINDS) if (on(k)) offKinds.delete(k); else offKinds.add(k);
    look(); refresh();
  }
  /** mostra i livelli indicati e nasconde gli altri. È solo vista: non passa da Annulla e non ricalcola niente */
  function showLayers(on: (id: string) => boolean) {
    if (!doc.layers || !doc.layers.some((y) => on(y.id))) { toast("Almeno un livello resta visibile"); syncLayers(); return; }
    const was = JSON.stringify(doc.layers), next = doc.layers.map((y) => on(y.id));
    doc.layers.forEach((y, i) => { if (next[i]) delete y.hidden; else y.hidden = true; });
    if (JSON.stringify(doc.layers) !== was) project.dirty = true;
    look();
    keepDraft();
    refresh();
    if (rail === "draw") renderPalette();
  }
  /** come per i livelli: non passa da Annulla e si salva nel progetto */
  function viewSkeleton(key: "skeletonOff" | "skeletonFront", on: boolean) {
    if (!doc.skeleton || on === !!doc[key]) return;
    if (on) doc[key] = true; else delete doc[key];
    project.dirty = true;
    keepDraft();
    if (rail === "skeleton") renderPalette();
    refresh();
  }
  const showSkeleton = (on: boolean) => viewSkeleton("skeletonOff", !on);
  /** portarlo davanti lo mostra anche, altrimenti il comando sembrerebbe non fare niente */
  function raiseSkeleton(on: boolean) { if (on) showSkeleton(true); viewSkeleton("skeletonFront", on); }
  const isOff = (id: string) => !!layersOf(doc).find((y) => y.id === id)?.hidden;
  const toggleLayer = (id: string) => showLayers((y) => (y === id ? isOff(y) : !isOff(y)));
  const onlyLayer = (id: string) => { current = id; showLayers((y) => y === id); };
  /** accende un livello di ogni elemento indicato, per poterlo vedere */
  function reveal(ids: string[]) {
    if (offRows.size && ids.some((id) => !sees(id))) { showRows(); look(); refresh(); }
    if (offKinds.size && ids.some((id) => !sees(id))) showKinds(() => true);
    const lost = ids.filter((id) => !sees(id)).flatMap((id) => ownersOf(doc, id).slice(0, 1).map((e) => layerIds(doc, e)[0]!));
    if (lost.length) showLayers((y) => lost.includes(y) || !isOff(y));
  }
  /** elementi nascosti che la modifica ha cambiato: l'utente non li vede, quindi va detto */
  function touchedUnseen(before: MechDoc): string[] {
    if (!seen) return [];
    const held = (d: MechDoc, id: string) => { const p = pointOf(d, id); return p && `${p.kind}${JSON.stringify(guideOf(d, id)?.on ?? null)}`; };
    const out: string[] = [];
    for (const e of [...before.links, ...before.cylinders]) {
      if (seen.has(e.id)) continue;
      const pts = "points" in e ? e.points : [e.a, e.b], c = cylinderOf(doc, e.id), now = linkOf(doc, e.id)?.points ?? (c ? [c.a, c.b] : []);
      const size = (d: MechDoc) => dist(pointOf(d, pts[0]!)!, pointOf(d, pts[1]!)!);
      if (now.join() !== pts.join() || ("points" in e ? shapeChange(before, doc, e.id) : Math.abs(size(before) - size(doc))) > 1e-5 || pts.some((p) => held(before, p) !== held(doc, p))) out.push(nameOf(e.id, before));
    }
    // una trasmissione nascosta cambia se le si tolgono o le si spostano i centri, che possono vedersi con altri elementi
    for (const b of before.belts) {
      const now = beltOf(doc, b.id), span = (d: MechDoc) => b.wheels.slice(1).map((w, i) => dist(pointOf(d, b.wheels[i]!.point)!, pointOf(d, w.point)!)), same = now?.wheels.map((w) => w.point).join() === b.wheels.map((w) => w.point).join();
      if (!seen.has(b.id) && (!same || span(before).some((x, i) => Math.abs(x - span(doc)[i]!) > 1e-5))) out.push(nameOf(b.id, before));
    }
    // camme e motori nascosti dal filtro se ne vanno con l'asta che li porta
    for (const c of before.cams) if (!seen.has(c.id) && seen.has(c.link) && !camOf(doc, c.id)) out.push(`camma ${c.name}`);
    for (const m of before.motors) if (!m.belt && !seen.has(m.id) && seen.has(m.link) && !doc.motors.some((x) => x.id === m.id)) out.push(`motore ${m.name ?? ""}`);
    return out;
  }

  // --- colori delle serie: seguono l'elemento, non la posizione nell'elenco ----------------
  const colorOf = (id: string) => {
    const traced = doc.points.filter((p) => p.trace).map((p) => p.id);
    const list = id.startsWith("l") ? doc.links.map((l) => l.id) : /^[mcx]/.test(id) ? driverIds(doc) : id.startsWith("e") ? doc.cams.map((c) => c.id) : traced;
    const i = list.indexOf(id);
    // blu e arancione sul foglio dicono motore e selezione: le traiettorie li prendono per ultimi
    return i >= 0 && i < 8 ? `var(--s${[3, 4, 7, 6, 8, 5, 1, 2][i]})` : "var(--muted)";
  };

  // --- calcolo ---------------------------------------------------------------------------
  let redo1 = 0;
  /** trascinando basta un calcolo per fotogramma, a passi di 3°: al rilascio si rifà per intero */
  function recomputeSoon() {
    cancelAnimationFrame(redo1);
    redo1 = requestAnimationFrame(() => { recompute(drag || lawDrag ? 3 : 1); refresh(); });
  }
  function recompute(degStep = 1) {
    cancelAnimationFrame(redo1);
    look();
    info = analyse(doc);
    cycle = info.ok ? computeCycle(doc, degStep) : null;
    if (info.ok && !cycle) {
      info = { ...info, ok: false, issues: [...info.issues, { level: "error", ...whyStuck(doc) }] };
    }
    if (cycle) info = { ...info, issues: [...info.issues, ...checkCycle(doc, cycle)] };
    const hits = clashes();
    if (hits) info = { ...info, issues: [...info.issues, ...checkCollisions(doc, cycle!, hits)] };
    if (cycle && (doc.motions.length || doc.slides.length || doc.cylinders.some((c) => c.axis))) {
      const limited = [...doc.slides, ...doc.cylinders].some((x) => x.axis?.force !== undefined || x.axis?.screw), loads = limited ? forces() : null;
      info = { ...info, issues: [...info.issues, ...checkDrives(doc, cycle, loads), ...checkScrews(doc, cycle, loads).map((x) => ({ level: "warning" as const, ...x }))] };
    }
  }
  /** urti lungo il ciclo; null se nessun elemento ha un piano */
  function clashes(): Collisions | null {
    if (clashCache.c !== cycle) clashCache = { c: cycle, x: cycle && hasPlanes(doc) ? collide(doc, cycle) : null };
    return clashCache.x;
  }
  /** porta la simulazione al campione `i` */
  function goTo(i: number) { if (!cycle) return; playing = false; time = Math.min(cycle.samples[i]!.t, cycle.period * 0.999999); refresh(); }
  function forces(): Forces | null {
    if (forcesCache.c !== cycle) forcesCache = { c: cycle, f: cycle ? computeForces(doc, cycle) : null };
    return forcesCache.f;
  }
  /** meccanismo di confronto con il suo ciclo */
  function reference(): { doc: MechDoc; c: Cycle; name: string } | null {
    const v = doc.variants.find((x) => x.id === compare);
    if (!v) { compare = null; return null; }
    const key = v.id + JSON.stringify(v.doc);
    if (refCache?.key !== key) refCache = { key, doc: v.doc, c: analyse(v.doc).ok ? computeCycle(v.doc) : null };
    return refCache.c ? { doc: refCache.doc, c: refCache.c, name: v.name } : null;
  }
  /** modifica annullabile; `fn` restituisce false per rinunciare. Con `free` non si controllano quote e vincoli; con `swap` si cambia l'intero meccanismo */
  function edit(fn: () => boolean | void, free = false, swap = false) {
    const before = JSON.stringify(doc);
    if (fn() === false || (!free && !respectSketches(JSON.parse(before) as MechDoc))) { doc = JSON.parse(before) as MechDoc; refresh(); return; }
    changed(before, swap);
  }
  const baseName = (c: MCam) => (c.linear ? "altezza base" : "raggio base"), baseLocked = (c: MCam) => `Camma ${c.name}: ${baseName(c)} ${c.linear ? "bloccata" : "bloccato"} a ${show(c.base!)} mm`;
  const noReach = (c: MCam) => `${baseLocked(c)}. Con questa modifica il cedente non ci arriva: togli prima il blocco dal pannello della camma`;
  const tiedText = (b: MBelt) => b.module ? `Ingranaggi ${b.name}: denti e quote fissano le distanze tra i centri. Si cambiano dal pannello o nell'Editor` : `Trasmissione ${b.name}: le quote tra i centri non permettono questa modifica. Si cambiano nell'Editor`;
  /** dopo una modifica rimette i perni nelle asole e controlla che quote e vincoli degli elementi siano rispettati */
  function respectSketches(before: MechDoc): boolean {
    const no = (t: string) => { toast(t); return false; };
    const moved = new Set(doc.points.filter((p) => { const o = pointOf(before, p.id); return o && dist(o, p) > 1e-9; }).map((p) => p.id));
    if (moved.size && (doc.slots.length || doc.guides.some((g) => g.on.type === "link") || doc.links.some((l) => l.sketch?.cons.length || hasOutline(l)) || doc.cylinders.some((c) => c.length !== undefined))) settle(before, doc, moved);
    for (const o of before.links) {
      const l = linkOf(doc, o.id);
      // un elemento quotato si può eliminare intero, non a pezzi
      if (!l || !o.sketch || !(o.sketch.cons.length || hasOutline(o))) continue;
      if (hasOutline(o) && hasOutline(l) && (shapeChange(before, doc, o.id) > 1e-5 || JSON.stringify(slotsOf(before, o.id)) !== JSON.stringify(slotsOf(doc, o.id)))) return no(`${nameOf(o.id, before).replace(/^./, (c) => c.toUpperCase())}: ha un contorno. Per modificarlo aprilo nell'Editor`);
      const name = nameOf(o.id, before).replace(/^./, (c) => c.toUpperCase()), full = isDefined(before, o.id);
      if (o.sketch.cons.some((c) => !l.sketch?.cons.some((x) => x.id === c.id))) return no(`${name}: ci sono quote o vincoli su quello che vuoi togliere. Toglili prima nell'Editor`);
      if (full && (shapeChange(before, doc, o.id) > 1e-5 || JSON.stringify(slotsOf(before, o.id)) !== JSON.stringify(slotsOf(doc, o.id)))) return no(`${name}: vincolato del tutto. Per modificarlo cambia o togli una quota nell'Editor`);
      if (!holds(doc, o.id)) return no(`${name}: le quote e i vincoli non permettono questa modifica`);
    }
    for (const o of before.belts) {
      const b = beltOf(doc, o.id);
      if (!b || (!o.sketch?.cons.length && !b.module) || !beltHolds(before, o)) continue;
      if (o.sketch?.cons.some((c) => !b.sketch?.cons.some((x) => x.id === c.id))) return no(`Trasmissione ${o.name}: ci sono quote o vincoli su quello che vuoi togliere. Toglili prima nell'Editor`);
      if (!beltHolds(doc, b)) return no(tiedText(b));
    }
    // unita a un'altra nello stesso posto la cerniera non si è mossa: quella che resta prende il vincolo
    const still = before.points.find((p) => { const q = pointOf(doc, p.id) ?? mergedInto(before, doc, p.id); return p.locked && (!q || dist(q, p) > 1e-6); });
    return !still || no(`La cerniera ${still.name} ha il vincolo Fisso: toglilo dal suo pannello per spostarla`);
  }
  /** centri che una trasmissione rimasta sul foglio ha perso perché la loro cerniera a telaio non c'è più */
  const lostWheels = (was: MechDoc, now: MechDoc) => was.belts.flatMap((b) => { const x = beltOf(now, b.id); return x ? b.wheels.filter((w) => !x.wheels.some((y) => y.point === w.point) && pointOf(now, w.point)?.kind !== "ground").map((w) => ({ b, w })) : []; });
  const springTitle = (r: MSpring) => `${springNoun(r).replace(/^./, (c) => c.toUpperCase())} ${r.name}`;
  const springStuck = (r: MSpring) => `${springTitle(r)}: ${hasRod(r) ? "L1 è bloccata" : "Lo e f1 sono bloccate"} e il suo supporto non può seguire. Sblocca ${hasRod(r) ? "L1" : "f1"} per fare questa modifica`;
  const cylinderStuck = (c: MCylinder) => `${c.axis ? "Attuatore" : "Cilindro"} ${c.name}: la lunghezza è bloccata a ${show(c.length!)} mm e i suoi attacchi non possono seguire. Sbloccala per fare questa modifica`;
  /** il cilindro bloccato che da solo impedisce lo spostamento: senza il suo blocco i punti si riassestano */
  const cylinderBlame = (was: MechDoc, moved: ReadonlySet<string>, to: MechDoc, grab: string): MCylinder | undefined => doc.cylinders.find((c) => {
    if (c.length === undefined || cylinderFoot(doc, c, was)) return false;
    const d = structuredClone(to);
    delete cylinderOf(d, c.id)!.length;
    return settle(was, d, moved) && dist(pointOf(d, grab)!, pointOf(was, grab)!) > 0.01;
  });
  /** molle di torsione girate intere, con tutto il loro meccanismo: la freccia non cambia */
  const whole = new Set<string>();
  function changed(before: string, swap = false) {
    // il comando di un motore vale anche per quello che segue e per quelli che lo seguono
    if (!swap) syncMotors(JSON.parse(before) as MechDoc, doc);
    alignShafts(doc); nameMotors(doc); syncTurns(doc);
    const idle = alignBelts(doc);
    // un raggio base bloccato vale più della modifica: il cedente torna alla sua distanza, o la modifica non si fa
    const stuck = swap ? null : holdBases(JSON.parse(before) as MechDoc, doc);
    if (stuck) { meant = false; doc = JSON.parse(before) as MechDoc; toast(noReach(stuck)); refresh(); return; }
    const tight = tuneSprings(doc, JSON.parse(before) as MechDoc);
    if (!swap) tuneTorsions(doc, JSON.parse(before) as MechDoc, false, whole);
    if (tight && !swap) { meant = false; doc = JSON.parse(before) as MechDoc; toast(springStuck(tight)); refresh(); return; }
    const rod = holdCylinders(doc, JSON.parse(before) as MechDoc);
    if (rod && !swap) { meant = false; doc = JSON.parse(before) as MechDoc; toast(cylinderStuck(rod)); refresh(); return; }
    if (idle.length) warn(`${idle.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(idle.map((m) => m.name!))}: l'albero è già mosso dalla trasmissione`);
    if (offKinds.size) for (const k of newKinds(JSON.parse(before) as MechDoc, doc)) offKinds.delete(k);
    if (offRows.size) {
      // un id liberato può passare a un elemento nuovo, che deve vedersi
      const now = JSON.stringify(doc) === before ? null : treeKeys();
      if (now) { for (const k of offRows) if (!now.has(k)) offRows.delete(k); if (iso && !now.has(iso.key)) iso = null; }
    }
    if (doc.layers || offKinds.size || offRows.size) {
      const was = JSON.parse(before) as MechDoc, hurt = swap ? [] : touchedUnseen(was);
      settleLayers(was, doc, activeLayer().id);
      if (hurt.length) warn(`${hurt.length === 1 ? "È cambiato anche un elemento nascosto" : "Sono cambiati anche elementi nascosti"}: ${hurt.slice(0, 4).join(", ")}${hurt.length > 4 ? "…" : ""}`);
    }
    if (JSON.stringify(doc) === before) { meant = false; refresh(); return; }
    if (!swap && !meant) {
      const was = JSON.parse(before) as MechDoc, lost = [...was.slides.filter((s) => !doc.slides.some((x) => x.id === s.id)).map((s) => `l'attuatore ${s.name}`),
        ...was.motions.filter((m) => !doc.motions.some((x) => x.id === m.id)).map((m) => `il movimento voluto di ${targetName(was, m.on)}`),
        ...was.motors.filter((m) => !m.belt && pointOf(was, m.pivot)?.kind === "ground" && pointOf(doc, m.pivot)?.kind !== "ground" && !doc.motors.some((x) => x.id === m.id)).map((m) => `il motore ${m.name ?? ""}`),
        ...was.cams.filter((c) => !doc.cams.some((x) => x.id === c.id) && pointOf(was, c.pivot)?.kind === "ground" && pointOf(doc, c.pivot)?.kind === "free").map((c) => `la camma ${c.name}`),
        ...was.shafts.filter((x) => x.keep && !sel.has(x.id) && !shaftOf(doc, x.id)).map((x) => `l'albero ${x.name}`),
        ...was.torsions.filter((t) => !sel.has(t.id) && !torsionOf(doc, t.id)).map((t) => `la molla di torsione ${t.name}`),
        ...was.belts.filter((b) => !sel.has(b.id) && !beltOf(doc, b.id)).map((b) => `la trasmissione ${b.name}`),
        ...lostWheels(was, doc).map(({ b, w }) => `il centro ${pointOf(was, w.point)!.name} della trasmissione ${b.name}`)];
      if (lost.length) warn(`Con questa modifica ${lost.length > 1 ? "vanno" : "va"} via anche ${lost.join(" e ")}`);
    }
    meant = false;
    // i passi di seguito con le frecce di un campo si annullano in una volta sola
    const steps = stepSeries();
    if (!steps || run?.sel !== steps || undo[undo.length - 1] !== run.undo) undo.push(before);
    if (undo.length > 200) undo.shift();
    if (steps) run = { undo: undo[undo.length - 1]!, sel: steps, t: 0 };
    redo = [];
    project.dirty = true;
    afterChange();
  }
  function afterChange() {
    const ids = new Set([...doc.points, ...doc.links, ...doc.cylinders, ...doc.slots, ...doc.cams, ...doc.belts, ...doc.shafts, ...doc.springs, ...doc.torsions].map((e) => e.id));
    sel = new Set([...sel].filter((s) => ids.has(s)));
    alignShafts(doc); nameMotors(doc); alignBelts(doc);
    recompute();
    if (sim && !cycle) setMode(false);
    keepDraft();
    refresh();
  }
  function travelBack(from: string[], to: string[]) {
    const s = from.pop();
    if (!s) return;
    // si torna al foglio che c'era prima di aprire il file: quel lavoro non deve finirci dentro
    if (from === undo && s === before) { before = null; const n = disk.detach(); if (n) toast(`Foglio di prima: non è più collegato a «${n}»`); }
    to.push(JSON.stringify(doc));
    run = null;
    // annullare una modifica non accende e non spegne i livelli
    const off = new Map(doc.layers?.map((y) => [y.id, y.hidden])), { skeleton: had, skeletonOff, skeletonFront } = doc;
    doc = JSON.parse(s) as MechDoc;
    for (const y of doc.layers ?? []) if (off.has(y.id)) { if (off.get(y.id)) y.hidden = true; else delete y.hidden; }
    if (doc.layers?.every((y) => y.hidden)) delete doc.layers[0]!.hidden;
    if (doc.skeleton && had) { delete doc.skeletonOff; delete doc.skeletonFront; Object.assign(doc, skeletonOff && { skeletonOff }, skeletonFront && { skeletonFront }); }
    project.dirty = true;
    afterChange();
    if (rail !== "synth" && rail !== "ready") renderPalette();
  }
  function open(d: MechDoc, id: string | null, dirty = false) {
    if (sim) setMode(false);
    if (doc.points.length || doc.skeleton) undo.push(before = JSON.stringify(doc)); else { undo = []; before = null; }
    disk.restore(id);
    redo = [];
    doc = unpack(d); railCache = { c: null, r: new Map() }; compare = null; poseReset(); goal.pts = []; goal.found = null; goal.run++; goal.busy = false; offKinds.clear(); showRows(); shut.clear();
    project = { id, dirty, ...(id ? { stamp: projectStamp(id) } : {}) }; sel.clear(); pending = null; time = 0;
    setTool("select");
    afterChange();
    renderPalette();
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
    const pts: Pt[] = [...shown(doc.points), ...camExtent({ ...doc, cams: shown(doc.cams) }), ...beltExtent({ ...doc, belts: shown(doc.belts) }), ...(opts.outlines ? partExtent(doc, shown(doc.links), posAt(sample())) : []), ...goal.pts, ...(rail === "synth" ? posePoints() : []), ...(doc.skeleton && !doc.skeletonOff ? skeletonExtent(doc.skeleton) : [])];
    if (!pts.length && doc.background) { const g = doc.background; pts.push({ x: g.x, y: g.y }, { x: g.x + g.width, y: g.y - g.width * g.ratio }); }
    if (cycle) { const at = shown(doc.points).map((p) => cycle!.index.get(p.id)! * 2); for (const s of cycle.samples) for (const i of at) pts.push({ x: s.q[i]!, y: s.q[i + 1]! }); }
    const b = bounds(pts), H = canvas.clientHeight, box = $("#layers-window");
    // con la finestra dei livelli aperta si usa il lato più largo che lascia libero, se il disegno non rimpicciolisce troppo
    const all = canvas.clientWidth, right = all - box.offsetLeft - box.offsetWidth, free = Math.max(box.offsetLeft, right);
    if (!b || !all || !H) { view.k = 2; view.x = all / 2; view.y = H / 2; render(); return; }
    const w = Math.max(20, b.x1 - b.x0), h = Math.max(20, b.y1 - b.y0);
    // la finestra dei tratti, se copre quasi tutta la larghezza, lascia la striscia più alta sopra o sotto
    const laws = $("#laws"), over = laws.getBoundingClientRect(), area = canvas.getBoundingClientRect(), above = over.top - area.top, below = area.bottom - over.bottom, strip = Math.max(above, below);
    const banded = !laws.hidden && Math.min(over.right, area.right) - Math.max(over.left, area.left) > all * 0.5 && strip < H && strip > 170, tall = banded ? strip + 60 : H, Y0 = banded && below > above ? H - strip : 0;
    const scale = (px: number) => Math.min(6, Math.max(0.05, Math.min(px / w, (tall - 150) / h)));
    const aside = !box.hidden && scale(free - 70) >= scale(all - 130) / 2, W = aside ? free : all, X0 = aside && free === right ? all - right : 0;
    view.k = aside ? scale(free - 70) : scale(all - 130);
    view.x = X0 + W / 2 - ((b.x0 + b.x1) / 2) * view.k;
    view.y = Y0 + (banded ? strip : H) / 2 + ((b.y0 + b.y1) / 2) * view.k - 6;
    render();
  }
  const gridStep = () => { let s = 1; while (s * view.k < 9) s *= String(s)[0] === "2" ? 2.5 : 2; return s; };
  const snapV = (v: number, e?: { altKey: boolean }) => { const s = gridStep(); return opts.snap && !e?.altKey ? Math.round(v / s) * s : Math.round(v * 1000) / 1000; };
  const gridPt = (p: Pt, e?: { altKey: boolean }): Pt => ({ x: snapV(p.x, e), y: snapV(p.y, e) });
  /** ultimo aggancio allo scheletro, da segnare sul foglio */
  let caught: Snap | null = null;
  /** aggancio di una posizione: prima lo scheletro, poi la griglia. Alt li sospende tutti e due */
  const snapPt = (p: Pt, e?: { altKey: boolean }): Pt => {
    caught = doc.skeleton && !doc.skeletonOff && !e?.altKey ? snapTo(doc.skeleton, p, 11 / view.k, 7 / view.k) : null;
    return caught ? { ...caught.p } : gridPt(p, e);
  };

  // --- posizioni correnti -------------------------------------------------------------------
  const sample = (): Sample | null => (!cycle ? null : sim ? sampleAt(cycle, time) : peek !== null ? sampleAt(cycle, peek % cycle.period) : null);
  function posAt(s: Sample | null) {
    return (id: string): Pt => {
      if (s) { const i = cycle!.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; }
      return pointOf(doc, id)!;
    };
  }
  let railCache: { c: Cycle | null; r: Map<string, GuideRail> } = { c: null, r: new Map() };
  function refresh() {
    spot = null; // il pannello si rifà: la riga indicata non c'è più
    lit = null; offer = null; asked = "";
    app.classList.toggle("simulating", sim);
    stage.classList.toggle("hide-grid", !opts.grid);
    if (pick && (sim || !doc.motions.some((m) => m.id === pick!.motion && (m.route ? m.route.points : m.law)[pick!.step]))) pick = null;
    canvas.classList.toggle("tool", !sim && (tool !== "select" || !!pick));
    $("#btn-draw").setAttribute("aria-pressed", String(!sim));
    $("#btn-sim").setAttribute("aria-pressed", String(sim));
    $("#sim-bar").hidden = !sim;
    $("#graph").hidden = !sim;
    $("#btn-play").textContent = playing ? "⏸ Pausa" : "▶ Avvia";
    $("#doc-name").textContent = doc.name;
    const st = $("#save-state");
    st.textContent = project.dirty ? (project.id ? "Modifiche non salvate" : "Bozza non salvata") : project.id ? "Salvato" : "";
    st.className = `save-state ${project.dirty ? "draft" : "saved"}`;
    const onDisk = !project.dirty || inFile ? disk.state() : null;
    if (onDisk) { st.textContent = onDisk.text; st.className = `save-state ${onDisk.kind}`; }
    $("#btn-unlink").hidden = !disk.linked();
    const errors = info.issues.filter((i) => i.level === "error"), status = $("#status");
    const blank = !doc.points.length;
    status.className = `status ${errors.length ? "error" : info.ok ? (info.issues.length ? "warning" : "ok") : "warning"}`;
    status.textContent = blank ? "Foglio vuoto" : errors.length ? (errors.length === 1 ? "1 problema" : `${errors.length} problemi`) : info.ok ? `Si muove · ${info.dof} GDL` : "Da completare";
    renderIssues();
    syncLayers(); syncKinds();
    if (rail === "tree" && !sim && !paletteHidden() && !(drag?.kind === "move" && drag.moved)) renderTree();
    // il menu «Mostra» si rifà solo se cambia lo scheletro, per non perdere il fuoco
    const bones = JSON.stringify([!!doc.skeleton, doc.skeletonOff, doc.skeletonFront]);
    if (bones !== bonesKey) { bonesKey = bones; syncView(); }
    const hint = $("#hint"), tip = TOOLS.find((x) => x.id === tool)?.hint ?? HINTS[tool] ?? "", choosing = pick && "Posizione voluta: fai clic sul foglio dove deve arrivare l'elemento.";
    hint.hidden = sim ? !cycle?.limits && cycle?.stop == null : !tip && !choosing;
    const ended = sim && cycle?.slotEnd.length ? ` Il perno ${cycle.slotEnd.map((p) => pointOf(doc, p)!.name).join(", ")} arriva in fondo all'asola.` : "";
    hint.textContent = sim ? (cycle?.limits ? `La manovella non fa il giro completo: si ferma a ${fmt(crankAngle(doc, cycle.limits.min), 0)}° e ${fmt(crankAngle(doc, cycle.limits.max), 0)}°, dove il motore inverte.${ended}` : cycle?.stop != null ? `Il meccanismo si blocca dopo ${fmt(cycle.stop, 2)} s e torna indietro: la corsa richiesta è troppo lunga.${ended}` : "") : `${choosing || tip} Esc per finire.`;
    for (const b of document.querySelectorAll<HTMLElement>("[data-tool]")) b.classList.toggle("on", b.dataset.tool === tool);
    for (const c of commands) { const b = $<HTMLButtonElement>(`#cmdbar [data-act="${c.id}"]`); if (b) b.disabled = !canRun(c, undefined); }
    if (sim) drawGraph();
    renderPanel();
    if (!$("#laws").hidden) { timeline.draw(true, tablesAside()); markSides(); }
    render();
  }
  function renderIssues() {
    $("#issues").replaceChildren(...(info.issues.length ? info.issues.map((i) => {
      const li = el("li", { className: i.level + (i.ids.length ? " clickable" : "") }, el("span", { className: "badge", textContent: i.level === "error" ? "Errore" : "Avviso" }), el("span", { textContent: i.text }));
      if (i.ids.length) li.onclick = () => { reveal(i.ids); sel = new Set(i.ids); setMode(false); };
      if (i.fix && !drag) {
        const { fix } = i, b = button("base" in fix ? fix.label : taking(fix.label, () => fix.apply(doc), i.ids), (e) => { e.stopPropagation(); remedy(fix); }, "remedy");
        b.title = "Ctrl+Z torna indietro";
        li.append(b);
      }
      return li;
    }) : [el("li", { className: "ok", textContent: `Nessun problema: ${info.dof} ${info.dof === 1 ? "grado" : "gradi"} di libertà e ${info.drivers} ${info.drivers === 1 ? "azionamento" : "azionamenti"}.` })]));
  }

  /** applica il rimedio di un problema, come una modifica qualsiasi */
  function remedy(fix: Remedy) {
    if (sim) setMode(false);
    if ("base" in fix) { reveal([fix.base]); sel = new Set([fix.base]); refresh(); proposeRadius(fix.base); return; }
    const was = JSON.stringify(doc);
    edit(() => fix.apply(doc));
    if (JSON.stringify(doc) !== was) toast(`${fix.label}: fatto. Ctrl+Z torna indietro`);
  }
  {
    const head = $("#layers-window header");
    let grab: { x: number; y: number } | null = null;
    head.onpointerdown = (e) => {
      if ((e.target as Element).closest("button")) return;
      const box = $("#layers-window");
      grab = { x: e.clientX - box.offsetLeft, y: e.clientY - box.offsetTop };
      head.setPointerCapture(e.pointerId);
    };
    head.onpointermove = (e) => { if (grab) placeLayerWindow(e.clientX - grab.x, e.clientY - grab.y); };
    head.onpointerup = head.onpointercancel = () => { grab = null; };
  }
  /** cerniere «Fisso» nella selezione: la tengono ferma, quindi si possono liberare tutte da qui */
  /** motori degli elementi scelti */
  const pickedShaftIds = () => [...sel].flatMap((id) => shaftOf(doc, linkOf(doc, camOf(doc, id)?.link ?? id)?.shaft ?? id)?.id ?? []);
  const pickedMotors = () => { const on = new Set(pickedShaftIds()); return shown(doc.motors).filter((m) => sel.has(m.pivot) || on.has(m.shaft!)); };
  const pickedShafts = () => commonShaft(pickedShaftIds(), "Gli elementi scelti hanno lo stesso centro. Per farli girare insieme scegli un albero solo.");
  function fixedFields(): HTMLElement[] {
    const held = [...selPoints()].map((id) => pointOf(doc, id)!).filter((p) => p.locked);
    return held.length ? [note(`${held.length > 1 ? `Le cerniere ${held.map((p) => p.name).join(", ")} hanno` : `La cerniera ${held[0]!.name} ha`} il vincolo Fisso: la selezione non si sposta.`),
      button("Togli Fisso", () => edit(() => { for (const p of held) delete pointOf(doc, p.id)!.locked; }, true))] : [];
  }
  function renderPanel() {
    const box = $("#properties"), top = box.scrollTop;
    const p = sel.size === 1 ? pointOf(doc, [...sel][0]!) : undefined, l = sel.size === 1 ? linkOf(doc, [...sel][0]!) : undefined, y = sel.size === 1 ? cylinderOf(doc, [...sel][0]!) : undefined, k = sel.size === 1 ? slotOf(doc, [...sel][0]!) : undefined, cam = sel.size === 1 ? camOf(doc, [...sel][0]!) : undefined, belt = sel.size === 1 ? beltOf(doc, [...sel][0]!) : undefined, axle = sel.size === 1 ? shaftOf(doc, [...sel][0]) : undefined;
    const nodes = sim && cycle ? resultPanel() : p ? pointPanel(p) : l ? linkPanel(l) : y ? cylinderPanel(y) : sel.size === 1 && springOf(doc, [...sel][0]!) ? (springOf(doc, [...sel][0]!)!.type === "damp" ? damperPanel : springPanel)(springOf(doc, [...sel][0]!)!) : sel.size === 1 && torsionOf(doc, [...sel][0]!) ? torsionPanel(torsionOf(doc, [...sel][0]!)!) : k ? slotPanel(k) : cam ? camPanel(cam) : belt ? beltPanel(belt) : axle ? shaftPanel(axle) : sel.size > 1
      ? [h2(`${sel.size} elementi selezionati`), ...pairFields(), ...fixedFields(), ...planeFields(), ...pickedShafts(), ...commonMotor(pickedMotors(), "Gli elementi scelti hanno motori diversi. Per dare a tutti lo stesso comando scegli quale seguire."), note("Unisci in un corpo rigido blocca tra loro i punti e le aste scelti."), el("div", { className: "actions" }, button("Unisci in un corpo rigido", () => runCommand("join")), button("Elimina", () => runCommand("delete"), "danger"))]
      : docPanel();
    if (!sim && sel.size) {
      const last = nodes[nodes.length - 1] as Element, fields = layerFields();
      if (last.classList.contains("actions")) nodes.splice(-1, 0, ...fields); else nodes.push(...fields);
    }
    box.replaceChildren(...nodes);
    box.scrollTop = top;
  }

  // --- palette --------------------------------------------------------------------------
  const paletteHidden = () => app.classList.contains("palette-hidden");
  /** nasconde o riapre la palette: resta la barra delle sezioni e il disegno non si muove sullo schermo */
  function setPaletteHidden(hidden: boolean) {
    if (hidden === paletteHidden()) return;
    const x = canvas.getBoundingClientRect().left;
    app.classList.toggle("palette-hidden", hidden);
    view.x += x - canvas.getBoundingClientRect().left;
    lastW = canvas.clientWidth; // la larghezza cambia per scelta: niente adattamento della vista
    savePaletteHidden(hidden);
    syncRail();
    render();
  }
  function syncRail() {
    const hidden = paletteHidden(), wide = rail === "tree";
    // la gerarchia ha bisogno di più spazio: il disegno non si muove sullo schermo
    if (wide !== app.classList.contains("tree-open")) {
      const x = canvas.getBoundingClientRect().left;
      app.classList.toggle("tree-open", wide);
      view.x += x - canvas.getBoundingClientRect().left;
      lastW = canvas.clientWidth;
    }
    for (const b of document.querySelectorAll<HTMLElement>("[data-rail]")) {
      const on = b.dataset.rail === rail;
      b.classList.toggle("on", on);
      b.setAttribute("aria-expanded", String(on && !hidden));
      b.title = b.title.split(" · ")[0]! + (hidden ? " · clic per aprire la palette" : on ? " · clic di nuovo per nascondere la palette" : "");
    }
  }
  function renderPalette() {
    syncRail();
    const box = $("#palette");
    const grid = el("div", { className: "palette-grid" });
    if (rail === "draw") {
      for (const t of TOOLS) {
        const b = el("button", { className: "palette-item", title: `${t.name} (${t.key.toUpperCase()})` });
        b.dataset.tool = t.id;
        b.dataset.info = (t.hint || "Seleziona: un clic sceglie un elemento e ne apre il pannello, trascinando si sposta. Maiusc aggiunge alla selezione, dal vuoto si sceglie con un riquadro.").replace(/^[^:]*: (.)/, (_, c: string) => c.toUpperCase());
        b.innerHTML = `<svg viewBox="0 0 36 32" width="42" height="37" aria-hidden="true">${t.icon}</svg><span></span>`;
        b.querySelector("span")!.textContent = t.name;
        b.onclick = () => { setTool(t.id); refresh(); };
        grid.append(b);
      }
      const kinds = el("select", {}, el("optgroup", { label: "Camme a disco" }, ...Object.entries(CAM_NAMES).map(([v, t]) => el("option", { value: v, textContent: t }))),
        el("optgroup", { label: "Camme lineari" }, ...Object.entries(PLATE_NAMES).map(([v, t]) => el("option", { value: `linear-${v}`, textContent: t }))));
      kinds.value = `${camLinear ? "linear-" : ""}${camKind}`; kinds.setAttribute("aria-label", "Tipo di camma nuova"); kinds.onchange = () => { camLinear = kinds.value.startsWith("linear-"); camKind = kinds.value.replace("linear-", "") as CamType; };
      const lever = el("select", {}, el("option", { value: "", textContent: "Punteria" }), el("option", { value: "1", textContent: "Leva oscillante" }));
      lever.value = camLever ? "1" : ""; lever.setAttribute("aria-label", "Cedente della camma nuova"); lever.onchange = () => { camLever = !!lever.value; };
      box.replaceChildren(el("div", { className: "palette-title", textContent: "Elementi" }), grid,
        ...(tool === "cam" ? [el("label", { className: "field cam-kind" }, el("span", { textContent: "Tipo di camma" }), kinds), el("label", { className: "field cam-kind" }, el("span", { textContent: "Cedente" }), lever)] : []),
        button("Parte da DXF…", importPart, "el-load"),
        note("Per un corpo con più di due punti: seleziona aste e punti e premi Unisci (U)."),
        note("Le misure libere si cambiano nel pannello a destra: le altre aste restano uguali."),
        note("Scheletro (K): linee, archi e circonferenze quotate a cui agganciare gli elementi."),
        note("Doppio clic su un'asta: si apre nell'Editor, dove la quoti e la vincoli."));
      if (layersOf(doc).length > 1) box.insertBefore(note(`Gli elementi nuovi vanno in «${activeLayer().name}».`), grid.nextSibling);
    }
    else if (rail === "tree") { box.replaceChildren(...treePalette()); renderTree(); }
    else if (rail === "skeleton") box.replaceChildren(...skeletonPalette());
    else if (rail === "synth") box.replaceChildren(...synthPalette(), ...posePalette());
    else if (rail === "variants") box.replaceChildren(...variantPalette());
    else if (rail === "image") box.replaceChildren(...imagePalette());
    else {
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
  const title = (t: string) => el("div", { className: "palette-title", textContent: t });
  function setTool(t: Tool) {
    // il tipo di camma si sceglie nella palette solo con il suo strumento
    if ((t === "cam") !== (tool === "cam") && rail === "draw") queueMicrotask(renderPalette);
    tool = t; pending = null; growing = null; hoverSnap = false; if (t !== "calibrate" && calib.length) { calib = []; queueMicrotask(renderPalette); } if (t !== "select") sel.clear();
  }

  // --- trasmissioni ------------------------------------------------------------------------
  /** trasmissione a cui lo strumento sta aggiungendo un centro */
  let growing: string | null = null;
  /** tipo che lo strumento Camma dà alle camme nuove */
  let camKind: CamType = "roller";
  /** le camme nuove sono piastre che traslano invece di dischi */
  let camLinear = false;
  /** nel vuoto lo strumento Camma crea una leva oscillante invece di una punteria */
  let camLever = false;

  // --- puntatore ----------------------------------------------------------------------------
  let space = false, lastClick = { t: 0, x: 0, y: 0 };
  const touches = new Map<number, Pt>();
  let pinch: { d: number; c: Pt } | null = null;
  const selPoints = (of: Iterable<string> = sel) => new Set([...of].flatMap((id) => {
    // con una camma si muove anche il suo cedente, altrimenti cambierebbe il raggio base
    const e = camOf(doc, id), f = e && followerOf(doc, e);
    if (e) return [...linkOf(doc, e.link)!.points, ...(e.linear ? doc.cylinders.filter((y) => [y.a, y.b].some((p) => linkOf(doc, e.link)!.points.includes(p))).flatMap((y) => [y.a, y.b]) : []), e.point, ...(f?.type === "rocker" ? f.link.points : linksAt(doc, e.point).flatMap((l) => l.points))];
    // il rullo di una punteria porta con sé lo stelo
    const own = doc.cams.find((x) => x.point === id), rail = own && guideOf(doc, id)?.on;
    if (beltOf(doc, id)) return [];
    const axle = shaftOf(doc, id); if (axle) return [axle.at];
    if (rail?.type === "ground") return [id, ...linksAt(doc, id).filter((l) => l.points.every((p) => { const o = guideOf(doc, p)?.on; return o?.type === "ground" && o.angle === rail.angle; })).flatMap((l) => l.points)]; const c = cylinderOf(doc, id), k = slotOf(doc, id); if (k) return [k.a, k.b]; const r = springOf(doc, id); if (r) return [r.a, r.b].filter((p) => pointOf(doc, p)!.kind === "ground"); if (torsionOf(doc, id)) return []; return c ? [c.a, c.b] : linkOf(doc, id)?.points ?? [id]; }));

  /** la selezione è fatta di più elementi: i punti di un'asta scelta non contano a parte */
  const several = () => { const own = new Set([...sel].flatMap((id) => (pointOf(doc, id) ? [] : [...selPoints([id])]))); return [...sel].filter((id) => !own.has(id)).length > 1; };
  /** punti da spostare con la selezione. `hidden`: riferimenti invisibili delle camme, che seguono sempre il loro centro. `no`: perché non si può spostare */
  function movers(): { ids: string[]; hidden: string[]; no?: string } {
    const all = [...selPoints()], fixed = all.map((id) => pointOf(doc, id)!).filter((p) => p.locked), marks = new Map<string, string>();
    for (const c of doc.cams) { const l = linkOf(doc, c.link)!; if (isCamBody(doc, l)) marks.set(l.points.find((p) => p !== c.pivot)!, c.pivot); }
    const ids = all.filter((id) => !pointOf(doc, id)!.locked && !marks.has(id)), hidden = [...marks].filter(([, o]) => ids.includes(o)).map(([m]) => m);
    // con una cerniera ferma il resto della selezione si deformerebbe invece di spostarsi
    const no = fixed.length && (!ids.length || several()) ? `${fixed.length > 1 ? `Le cerniere ${fixed.map((p) => p.name).join(", ")} hanno` : `La cerniera ${fixed[0]!.name} ha`} il vincolo Fisso: toglilo dal pannello per spostare ${several() ? "tutta la selezione" : "l'elemento"}` : undefined;
    return { ids, hidden, ...(no ? { no } : {}) };
  }

  /** ultima pressione: col tasto destro non si disegna e non si trascina; `held` finché è premuto il sinistro */
  let right = false, held = false;
  canvas.addEventListener("pointerdown", (e) => {
    right = isRight(e); held = !right && e.button === 0;
    (document.activeElement as HTMLElement | null)?.blur?.();
    $("#issues-panel").hidden = true;
    if (offer) { offer = null; lit = null; render(); }
    for (const d of document.querySelectorAll<HTMLDetailsElement>("details.menu[open]")) d.open = false;
    canvas.setPointerCapture(e.pointerId);
    clearTimeout(press); pressed = -Infinity;
    if (e.pointerType === "touch") {
      // iPad non manda «contextmenu»: il dito fermo si riconosce da qui, uguale su tutti i tablet
      pressAt = e; press = window.setTimeout(() => { if (touches.size === 1) { pressed = performance.now(); menuAt(e, true); } }, 500);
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
    if (right || e.button !== 0) return;
    if (sim) {
      const p = hitPoint(w);
      if (p && p.kind !== "ground") { playing = false; drag = { kind: "scrub", id: p.id }; refresh(); } else drag = { kind: "pan", x: e.clientX, y: e.clientY };
      return;
    }
    if (pick) { pickAt(w); return; }
    if (tool === "pose" || tool === "zone") { if (poseDown(w, e)) drag = { kind: "pose" }; return; }
    if (tool === "curve") { drag = { kind: "curve", pts: [w] }; return; }
    if (tool === "image") { if (doc.background) drag = { kind: "image", from: w, x: doc.background.x, y: doc.background.y, before: JSON.stringify(doc) }; return; }
    if (tool === "calibrate") { if (calib.length > 1) calib = []; calib.push(w); renderPalette(); render(); if (calib.length === 2) { setPaletteHidden(false); $<HTMLInputElement>('[aria-label="Distanza reale"]').select(); } return; }
    if (tool === "slot") {
      if (pending) return;
      const l = hitLinks(w)[0];
      if (!l) { toast("L'asola si disegna dentro un'asta: parti da lì"); return; }
      if (isDefined(doc, l.id)) { toast("L'elemento è vincolato del tutto: aggiungi l'asola nell'Editor"); return; }
      pending = { from: w, id: null, link: l.id, to: w, downAt: { x: e.clientX, y: e.clientY } };
      return;
    }
    if (tool === "cam" && !pending) {
      const h = hit(w), slides = h?.type === "point" && guideOf(doc, h.p.id)?.on.type === "ground";
      if (camLinear && h?.type === "point" && !slides) { toast(refuse(doc, "plate", h.p.id)); return; }
      if (h?.type === "point" && h.p.kind !== "ground" && !slides) { toast(refuse(doc, "cam", h.p.id)); return; }
    }
    if (tool === "belt" || tool === "gear") {
      if (pending) return;
      const c = centerAt(w);
      if (typeof c === "string") { toast(c); return; }
      if (growing) { growBelt(growing, c); return; }
      pending = { from: c.at, id: c.point, link: c.link ?? null, to: c.at, downAt: { x: e.clientX, y: e.clientY } };
      render();
      return;
    }
    if (tool === "link" || tool === "cylinder" || tool === "spring" || tool === "damper" || tool === "actuator" || tool === "cam") {
      if (pending) return; // secondo clic: si conclude al rilascio
      begin(tool === "cam" && hit(w)?.type !== "point" ? null : hit(w), w, e);
      render();
      return;
    }
    if (tool !== "select") { clickTool(w, e); return; }
    const h = hit(w);
    // il disegno si riscrive a ogni clic e il browser non manda «dblclick»: il doppio clic si riconosce da qui
    const twice = !e.shiftKey && e.timeStamp - lastClick.t < 400 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 6;
    lastClick = { t: twice || e.shiftKey ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
    if (twice && (h?.type === "link" || h?.type === "slot")) { editElement(h.type === "link" ? h.l.id : h.s.link); return; }
    if (twice && h?.type === "belt") { editBelt(h.b.id); return; }
    const id = hitId(h);
    if (!id) {
      const keep = e.shiftKey ? new Set(sel) : new Set<string>();
      sel = new Set(keep);
      drag = { kind: "marquee", keep };
      marquee = { a: w, b: w };
      refresh();
      return;
    }
    if (e.shiftKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); refresh(); return; }
    // si può afferrare la selezione anche da una sua cerniera, asola o camma: si sposta comunque tutta
    const all = selPoints(), part = !sel.has(id) && sel.size > 1 && [...selPoints([id])].every((i) => all.has(i));
    if (!sel.has(id) && !part) sel = new Set([id]);
    const { ids, hidden, no } = movers();
    if (!ids.length && !no) { refresh(); return; }
    drag = { kind: "move", ...(part ? { only: id } : {}), ...(no ? { no } : {}), ids, grab: ids.includes(id) ? id : ids[0]!, start: w, before: JSON.stringify(doc), was: structuredClone(doc), orig: new Map([...ids, ...hidden].map((i) => { const p = pointOf(doc, i)!; return [i, { x: p.x, y: p.y }]; })), moved: false };
    refresh();
  });
  /** primo estremo di un'asta, di un cilindro o di una camma */
  function begin(on: Hit, w: Pt, e: MouseEvent) {
    const h = asLink(on), from = h?.type === "point" ? { x: h.p.x, y: h.p.y } : h ? w : snapPt(w, e);
    pending = { from, id: h?.type === "point" ? h.p.id : null, link: h?.type === "link" ? h.l.id : null, ...(h?.type === "slot" ? { slot: h.s.id } : {}), to: from, downAt: { x: e.clientX, y: e.clientY } };
  }
  /** ultimo spostamento con le frecce: finché si continua, Annulla lo toglie in un colpo solo */
  let run: { undo: string; sel: string; t: number } | null = null;
  function nudgeSelection(dx: number, dy: number) {
    const before = JSON.stringify(doc), picked = [...sel].join(), now = performance.now(), { ids, hidden, no } = movers();
    if (no) { toast(no); return; }
    if (!nudge(doc, [...ids, ...hidden], dx, dy)) { toast("La selezione non si sposta in questa direzione: la tengono quote, vincoli, misure bloccate o cerniere con il vincolo Fisso"); return; }
    const tied = doc.belts.find((b) => !beltHolds(doc, b));
    if (tied) { toast(tiedText(tied)); doc = JSON.parse(before) as MechDoc; refresh(); return; }
    const was0 = JSON.parse(before) as MechDoc, stuck = holdBases(was0, doc), still = doc.points.every((p, i) => dist(p, was0.points[i]!) < 1e-6);
    if (stuck || still) { const c = stuck ?? doc.cams.find((x) => x.base !== undefined); if (c) toast(stuck ? noReach(c) : baseLocked(c)); doc = was0; refresh(); return; }
    const same = !!run && run.sel === picked && now - run.t < 1000 && undo[undo.length - 1] === run.undo, was = undo.slice();
    changed(before);
    if (same) undo = was;
    run = { undo: undo[undo.length - 1]!, sel: picked, t: now };
    const p = ids.length === 1 ? pointOf(doc, ids[0]!) : null, over = p && shown(doc.points).find((q) => q.id !== p.id && dist(p, q) < 1e-9);
    if (over) toast(`${p.name} è sopra ${over.name} ma non è unito: per unirli trascinalo`);
  }
  function pinchState() { const [a, b] = [...touches.values()] as [Pt, Pt]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; }

  canvas.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pressAt && Math.hypot(e.clientX - pressAt.clientX, e.clientY - pressAt.clientY) > 8) clearTimeout(press);
    if (pinch && touches.size === 2) {
      const n = pinchState(), r = canvas.getBoundingClientRect();
      view.x += n.c.x - pinch.c.x; view.y += n.c.y - pinch.c.y;
      zoomAt(n.d / pinch.d, n.c.x - r.left, n.c.y - r.top);
      pinch = n;
      return;
    }
    const w = toWorld(e);
    if (pending && drag?.kind !== "pan") {
      const p = hitPoint(w);
      if (p) caught = null;
      pending.to = p ? { x: p.x, y: p.y } : snapPt(w, e);
      render();
      return;
    }
    if (!drag && !sim && doc.skeleton && (tool === "link" || tool === "cylinder" || tool === "spring" || tool === "damper" || tool === "actuator" || tool === "cam" || tool === "ground" || tool === "belt" || tool === "gear" || tool === "curve")) {
      // prima del clic si vede già dove si aggancia
      const was = hoverSnap;
      if (hitPoint(w)) hoverSnap = false; else { snapPt(w, e); hoverSnap = !!caught; }
      if (hoverSnap || was) render();
    }
    if (!drag) {
      if (e.buttons) return;
      const h = sim || tool === "select" ? hit(w) : null, id = hitId(h);
      canvas.classList.toggle("over", sim ? h?.type === "point" : !!h);
      hoverSheet(e, pick || offer ? null : id, () => about(id!));
      return;
    }
    if (drag.kind === "pan") {
      view.x += e.clientX - drag.x; view.y += e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      render();
    } else if (drag.kind === "marquee") {
      marquee!.b = w;
      const { a, b } = marquee!, inside = (p: Pt) => p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);
      sel = new Set([...drag.keep, ...shown(doc.points).filter(inside).map((p) => p.id), ...shown(doc.links).filter((l) => l.points.every((id) => inside(pointOf(doc, id)!))).map((l) => l.id), ...shown(doc.cylinders).filter((c) => inside(pointOf(doc, c.a)!) && inside(pointOf(doc, c.b)!)).map((c) => c.id), ...shown(doc.springs).filter((r) => inside(pointOf(doc, r.a)!) && inside(pointOf(doc, r.b)!)).map((r) => r.id), ...shown(doc.torsions).filter((t) => [t.at, ...linkOf(doc, t.b)!.points].every((id) => inside(pointOf(doc, id)!))).map((t) => t.id)]);
      render();
    } else if (drag.kind === "scrub") scrubTo(drag.id, w);
    else if (drag.kind === "pose") poseMove(w, e);
    else if (drag.kind === "image") { const g = doc.background!; g.x = drag.x + w.x - drag.from.x; g.y = drag.y + w.y - drag.from.y; render(); }
    else if (drag.kind === "curve") {
      const l = drag.pts[drag.pts.length - 1]!;
      if (Math.hypot(w.x - l.x, w.y - l.y) * view.k < 3) return;
      drag.pts.push(w);
      if (drag.pts.length > 2) { goal.free = true; goal.pts = drag.pts; goal.closed = false; render(); }
    }
    else {
      if (!drag.moved && Math.hypot(w.x - drag.start.x, w.y - drag.start.y) * view.k < 4) return;
      if (drag.no) { toast(drag.no); drag = null; return; }
      drag.moved = true;
      const o = drag.orig.get(drag.grab!)!;
      const g = snapPt({ x: o.x + w.x - drag.start.x, y: o.y + w.y - drag.start.y }, e);
      const over = drag.ids.length === 1 && !e.altKey ? hitPoint(w, new Set(drag.orig.keys())) : null;
      if (over) caught = null;
      let t: Pt = over ?? g;
      // una ruota dentata resta a contatto con quella vicina: le gira attorno
      const { x: tx, y: ty } = t, round = orbit(drag.was, new Set(drag.orig.keys()), (id) => { const q = drag!.kind === "move" ? drag!.orig.get(id)! : o; return { x: q.x + tx - o.x, y: q.y + ty - o.y }; });
      if (round) t = { x: tx + round.dx, y: ty + round.dy };
      for (const p of doc.points) { const q = drag.orig.get(p.id), w0 = pointOf(drag.was, p.id)!; p.x = q ? q.x + t.x - o.x : w0.x; p.y = q ? q.y + t.y - o.y : w0.y; }
      // quote, vincoli e asole restano rispettati: gli altri punti seguono
      for (const l of doc.links) if (l.sketch?.cons.length) l.sketch = structuredClone(linkOf(drag.was, l.id)!.sketch!);
      for (const b of doc.belts) { const o0 = beltOf(drag.was, b.id)!; if (o0.sketch) b.sketch = structuredClone(o0.sketch); }
      const start = drag.was, phases = () => { for (const c of doc.cams) c.phase = camOf(start, c.id)!.phase; };
      phases();
      const turned = turnKeyed(drag.was, doc, new Set(drag.orig.keys()));
      const aim = doc.cylinders.some((c) => c.length !== undefined) ? structuredClone(doc) : null, all = new Set([...drag.orig.keys(), ...turned]);
      const free = settle(drag.was, doc, all) && keyedHold(drag.was, doc, turned), tied = doc.belts.find((b) => !beltHolds(doc, b));
      drag.tied = tied && tiedText(tied);
      // rifiutato, o tornato dov'era
      if (aim && (!free || dist(pointOf(doc, drag.grab!)!, pointOf(drag.was, drag.grab!)!) < 0.01)) { const c = cylinderBlame(drag.was, all, aim, drag.grab!); if (c) drag.tied = cylinderStuck(c); }
      // con il raggio base bloccato il cedente resta alla sua distanza dalla camma
      const target = { ...pointOf(doc, drag.grab!)! }, stuck = free && !tied && doc.cams.some((c) => c.base !== undefined) ? holdBases(drag.was, doc) : null, back = pointOf(doc, drag.grab!)!;
      if (stuck) drag.tied = noReach(stuck);
      else if (free && dist(target, back) > 0.01) { const id = drag.grab!, by = doc.cams.find((c) => c.base !== undefined && (c.point === id || linksAt(doc, c.point).some((l) => l.points.includes(id)))) ?? doc.cams.find((c) => c.base !== undefined)!; drag.tied = `${baseLocked(by)}: il cedente resta a quella distanza`; }
      const tight = free && !tied && !stuck ? tuneSprings(doc, drag.was) : null;
      if (tight) drag.tied = springStuck(tight);
      const rod = free && !tied && !stuck && !tight ? holdCylinders(doc, drag.was) : null;
      if (rod) drag.tied = cylinderStuck(rod);
      if (!free || tied || stuck || tight || rod) { phases(); for (const p of doc.points) { const w0 = pointOf(drag.was, p.id)!; p.x = w0.x; p.y = w0.y; } tuneSprings(doc, drag.was); }
      tuneTorsions(doc, drag.was, true);
      recomputeSoon();
    }
  });
  function endPointer(e: PointerEvent) {
    touches.delete(e.pointerId);
    held = false;
    if (right) return;
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    canvas.classList.remove("panning");
    // spostare la vista non conclude l'elemento che si sta disegnando
    if (drag?.kind === "pan") { drag = null; return; }
    if (pending && e.type === "pointerup") {
      // un clic lascia l'asta attaccata al puntatore: finisce al clic successivo
      if (Math.hypot(e.clientX - pending.downAt.x, e.clientY - pending.downAt.y) > 6) finishLink(e);
      else if (tool === "actuator" && pending.id && guideOf(doc, pending.id)?.on.type === "ground") { const { id } = pending; pending = null; toggleSlide(id); }
      return;
    }
    const d = drag;
    drag = null;
    if (d?.kind === "move" && !d.moved && d.only) { sel = new Set([d.only]); refresh(); }
    if (d?.kind === "marquee") { marquee = null; refresh(); }
    if (d?.kind === "image") { changed(d.before); renderPalette(); }
    if (d?.kind === "curve") finishStroke(d.pts, e);
    if (d?.kind === "pose") poseUp(e.type === "pointercancel");
    if (d?.kind === "move" && d.moved) {
      if (e.type === "pointercancel") { doc = JSON.parse(d.before) as MechDoc; afterChange(); return; }
      const p = d.ids.length === 1 ? pointOf(doc, d.ids[0]!)! : null;
      const over = p && !e.altKey ? shown(doc.points).find((q) => q.id !== p.id && dist(p, q) < 1e-9) : undefined;
      if (p && over) { const no = mergePoints(doc, p.id, over.id); if (no) toast(no); else sel = new Set([over.id]); }
      else if (p && !e.altKey && p.kind === "free" && !guideOf(doc, p.id) && !slotEnds(doc).has(p.id)) {
        // lasciato sopra un'asola, il punto diventa il suo perno
        const k = hitSlot(p, p.id);
        if (k) { putInSlot(doc, p.id, k.id); const w0 = structuredClone(doc); Object.assign(p, nearestInSlot(pathOfSlot(k), p)); settle(w0, doc, new Set([p.id])); toast(`${p.name} scorre nell'asola ${k.name}`); }
      }
      changed(d.before);
      if (d.tied) toast(d.tied);
      if (!e.altKey) hintCoaxial(JSON.parse(d.before) as MechDoc);
    }
  }
  /** due alberi portati sullo stesso asse con motori diversi: i loro comandi restano separati, e va detto */
  function hintCoaxial(was: MechDoc) {
    for (const m of doc.motors) {
      const o = was.motors.find((x) => x.id === m.id), before = o ? coaxial(o, was).map((x) => x.id) : [];
      const other = coaxial(m).find((x) => rootMotor(doc, x) !== rootMotor(doc, m) && !before.includes(x.id));
      if (other) { warn(`${shaftName(m)} e ${shaftName(other)} ora sono sullo stesso asse ma hanno due motori, ${m.name} e ${other.name}. Per farli girare insieme calettali su un albero solo dal pannello, con «Calettato su»`); return; }
    }
  }
  /** un tratto trascinato è la traiettoria a mano libera, un clic aggiunge un punto */
  function finishStroke(pts: Pt[], e: PointerEvent) {
    const len = pts.reduce((s, p, i) => (i ? s + dist(p, pts[i - 1]!) : 0), 0);
    if (pts.length > 2 && len * view.k > 25) {
      goal.free = true;
      goal.closed = dist(pts[0]!, pts[pts.length - 1]!) < Math.max(18 / view.k, len * 0.08);
      // si toglie il tremolio della mano con due medie mobili
      let p = resample(pts, 80, goal.closed);
      const n = p.length, at = (i: number) => (goal.closed ? p[(i + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!);
      for (let k = 0; k < 2; k++) p = p.map((q, i) => (!goal.closed && (i === 0 || i === n - 1) ? q : { x: (at(i - 1).x + 2 * q.x + at(i + 1).x) / 4, y: (at(i - 1).y + 2 * q.y + at(i + 1).y) / 4 }));
      goal.pts = p;
      setTool("select");
    } else {
      if (goal.free) { goal.pts = []; goal.free = false; goal.closed = false; }
      const w = snapPt(pts[0]!, e), first = goal.pts[0];
      if (first && goal.pts.length > 2 && dist(first, w) * view.k < HIT) { goal.closed = true; setTool("select"); }
      else if (!goal.pts.some((p) => dist(p, w) < 1e-6)) goal.pts.push(w);
    }
    goalChanged(); refresh();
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
    closeMenu(); hideInfo();
    if (on && !cycle) { $("#issues-panel").hidden = false; toast("Il meccanismo non è ancora simulabile"); refresh(); return; }
    if (on) { timeline.rest(); $("#laws").hidden = true; } else { $("#laws").hidden = !lawsOpen; lawsPane.place(); }
    if (on !== sim) { sim = on; playing = on; time = 0; pending = null; if (on) { setTool("select"); sel.clear(); } }
    refresh();
    fit();
  }
  const graph = new Graph($("#graph"), (f) => { if (!cycle) return; playing = false; time = f * cycle.period * 0.999999; $("#btn-play").textContent = "▶ Avvia"; render(); });
  const graphQ = $<HTMLSelectElement>("#graph-q");
  graphQ.append(...QUANTITIES.map((q) => el("option", { value: q.id, textContent: `${q.name} [${q.unit}]` })));
  graphQ.onchange = () => { drawGraph(); render(); };
  // --- finestra dei tratti --------------------------------------------------------------------
  let lawsOpen = false;
  /** modifica la legge di una camma, di un movimento o di un azionamento */
  function changeLaw(id: string, fn: (d: Draft) => unknown, keep = true): boolean {
    const c = camOf(doc, id);
    if (c) return camEdit(id, (k) => (fn({ law: k.law, mode: k.linear ? "line" : "loop", keep, shift: (d) => { k.phase = tidyTurn(k.phase + d); } }) === false ? false : undefined));
    const law = doc.motions.find((m) => m.id === id)?.law ?? doc.motors.find((m) => m.id === id)?.law ?? doc.slides.find((s) => s.id === id)?.axis.law ?? cylinderOf(doc, id)?.axis?.law;
    return !!law && fn({ law, mode: "time", keep, shift: () => {} }) !== false;
  }
  /** modifica il metodo da cui si ricava una legge; torna perché non si può */
  function changePlan(id: string, fn: (p: Plan, law: MotionStep[]) => string | void): string | null {
    if (camOf(doc, id)?.plan) {
      let why: string | void = undefined;
      const done = camEdit(id, (k) => { why = fn(k.plan!, k.law as unknown as MotionStep[]); const law = why || tableCam(k.plan!); if (typeof law === "string") { why = law; return false; } k.law = law; });
      return done ? null : why ?? "Con questi valori la camma non si può costruire";
    }
    const x: Planned | undefined = doc.motions.find((m) => m.id === id) ?? doc.motors.find((m) => m.id === id) ?? doc.slides.find((s) => s.id === id)?.axis ?? cylinderOf(doc, id)?.axis;
    if (!x?.plan || !x.law) return "Questa legge non si modifica qui";
    const why = fn(x.plan, x.law);
    if (why) return why;
    const motor = doc.motors.some((m) => m.id === id), unit = motor || doc.motions.find((m) => m.id === id)?.on.type === "turn" ? "°" : "mm", u = unitsOf(unit, motor);
    const law = compile(x.plan, unit, (v) => `${show(v / u.speed[1], 2)} ${u.speed[0]}`);
    if (typeof law === "string") return law;
    x.law = law;
    return null;
  }
  const timeline = new Timeline($("#laws"), {
    doc: () => doc, seen: sees, picked: () => sel, can: () => !!cycle, toast,
    color: (l) => (l.kind === "motion" ? "var(--given)" : colorOf(l.id)),
    pick: (l) => { if (pick) pick = null; if (!sel.has(l.target) || sel.size > 1) sel = new Set([l.target]); refresh(); },
    part: (id, n) => tablePart.chooseRow(id, n), table: (l) => tablePart.laneTable(l), before: (id) => tablePart.before(id), tabled: () => lawsPane.place(),
    degrees: () => { const m = mainMotor(doc); return m && m.rpm ? 6 * Math.abs(m.rpm) : null; },
    begin: () => { const now = JSON.stringify(doc); lawDrag = { before: now, good: now }; },
    live: (l, fn) => {
      if (!lawDrag) return;
      doc = JSON.parse(lawDrag.before) as MechDoc;
      if (changeLaw(l.id, fn)) lawDrag.good = JSON.stringify(doc); else doc = JSON.parse(lawDrag.good) as MechDoc;
      recomputeSoon();
    },
    livePlan: (l, fn) => {
      if (!lawDrag) return null;
      doc = JSON.parse(lawDrag.before) as MechDoc;
      const why = changePlan(l.id, fn);
      if (why === null) lawDrag.good = JSON.stringify(doc); else doc = JSON.parse(lawDrag.good) as MechDoc;
      recomputeSoon();
      return why;
    },
    liveRoute: (l, fn) => {
      if (!lawDrag) return;
      doc = JSON.parse(lawDrag.before) as MechDoc;
      if (editRoute(doc.motions.find((m) => m.id === l.id)!, fn) === null) lawDrag.good = JSON.stringify(doc); else doc = JSON.parse(lawDrag.good) as MechDoc;
      recomputeSoon();
    },
    applyRoute: (l, fn) => edit(() => { const why = editRoute(doc.motions.find((m) => m.id === l.id)!, fn); if (why) { toast(why); return false; } }),
    applyPlan: (l, fn) => edit(() => { const why = changePlan(l.id, fn); if (why) { toast(why); return false; } }),
    end: (keep) => {
      const { before } = lawDrag!;
      lawDrag = null;
      if (!keep || !respectSketches(JSON.parse(before) as MechDoc)) doc = JSON.parse(before) as MechDoc;
      changed(before);
      // anche se non è cambiato niente: durante il trascinamento i passi erano larghi
      if (JSON.stringify(doc) === before) { recompute(); refresh(); }
    },
    apply: (l, fn) => edit(() => changeLaw(l.id, fn)),
    peek: (t) => { peek = t; render(); },
    close: () => showLaws(false),
    big: () => lawsPane.big, enlarge: (on) => lawsPane.fill(on),
  });
  const lawsPane: Pane = new Pane($("#laws"), {
    handle: $("#laws .tl-bar"), key: "motiontrack.tratti", min: { w: 380, h: 200 },
    // in basso sul foglio, sopra i comandi dello zoom
    start: () => {
      const r = stage.getBoundingClientRect(), t = timeline.tabled, h = timeline.routed ? Math.max(380, Math.min(580, r.height * 0.74)) : t ? Math.max(340, Math.min(460, r.height * 0.6)) : Math.min(380, r.height * 0.55);
      // con la tabella serve più larghezza: se il foglio è stretto la finestra si allunga sopra gli elenchi a sinistra
      const x = t ? Math.max(8, Math.min(r.left + 8, r.right - 1008)) : r.left + 8;
      return { x, y: t ? Math.max(r.top + 4, r.bottom - h - 62) : r.bottom - h - 62, w: r.right - 8 - x, h };
    },
    room: () => { const y = stage.getBoundingClientRect().top + 4; return { x: 8, y, w: innerWidth - 16, h: innerHeight - y - 8 }; },
  });
  function showLaws(on: boolean) {
    if (!on) timeline.rest();
    lawsOpen = on;
    $("#laws").hidden = !on;
    lawsPane.place();
    refresh(); fit();
  }
  /** pulsante dei pannelli: apre la finestra sulla legge di quell'elemento */
  const openLaws = (id: string) => { timeline.show(id); showLaws(true); };
  const lawsButton = (id: string) => button("Modifica nel grafico…", () => openLaws(id), "link");
  /** leggi scritte in una tabella tra quelle del pannello a destra */
  const sides = () => [...document.querySelectorAll<HTMLElement>("#properties .tt-side")];
  const tablesAside = () => (sel.size ? sides().map((x) => x.dataset.id!) : []);
  /** se la tabella è già nella finestra, nel pannello non serve ripetere il grafico */
  const markSides = () => { for (const x of sides()) x.classList.toggle("here", !$("#laws").hidden && timeline.current === x.dataset.id); };
  // sul foglio si lavora sempre sulla posizione disegnata
  stage.addEventListener("pointerdown", () => { if (peek !== null) timeline.rest(); }, true);

  function drawGraph() {
    if (!cycle) return;
    const q = graphQ.value as Quantity, of = QUANTITIES.find((x) => x.id === q)!.of;
    const empty = seen ? "Tra gli elementi visibili non c'è niente da mostrare per questa grandezza." : EMPTY[q] ?? (of === "point" ? "Attiva la traiettoria di un punto per vederlo qui." : !hasLoads(doc) ? "Aggiungi in Disegno un carico a un punto o una massa a un'asta." : q === "torque" ? "Il meccanismo non ha motori." : q === "contact" ? "Il meccanismo non ha camme." : "Il meccanismo non ha cilindri né attuatori.");
    graph.draw(doc, cycle, q, seriesFor(q), empty);
  }
  let last = 0;
  function frame(now: number) {
    // prima di disegnare: un errore in un fotogramma non deve fermare quelli dopo
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (sim && playing && cycle) {
      time = (time + dt * Number($<HTMLSelectElement>("#sim-speed").value)) % cycle.period;
      render();
    } else if (!sim) timeline.tick(dt * 0.5);
  }
  /** un errore del programma in Simula si dice, invece di lasciare il foglio fermo senza spiegazioni. Il messaggio resta fino al prossimo `refresh` */
  function simFault(e: ErrorEvent) {
    // gli avvisi del browser, come quelli di ResizeObserver, non portano un errore
    if (!sim || !(e.error instanceof Error)) return;
    playing = false;
    $("#btn-play").textContent = "▶ Avvia";
    const status = $("#status"), hint = $("#hint");
    status.className = "status error"; status.textContent = "Simulazione in errore";
    hint.hidden = false;
    hint.textContent = `La simulazione si è fermata per un errore di Motiontrack, non del meccanismo. Torna a Disegno, salva il file e segnalalo con questo testo: ${e.error.message}`;
  }
  $<HTMLInputElement>("#scrub").oninput = (e) => { if (!cycle) return; playing = false; time = (Number((e.target as HTMLInputElement).value) / 1000) * cycle.period * 0.999999; $("#btn-play").textContent = "▶ Avvia"; render(); };

  // --- comandi ----------------------------------------------------------------------------
  const drawing = () => !sim;
  const act = (id: string, label: string, title: string, icon: string, run: () => void, extra: Partial<Command<undefined>> = {}): Command<undefined> => ({ id, label, title, icon, run, enabled: drawing, ...extra });
  const JOIN = `<path d="M4 15 L10 4 L16 15 Z"/><circle cx="4" cy="15" r="1.6"/><circle cx="10" cy="4" r="1.6"/><circle cx="16" cy="15" r="1.6"/>`;
  function transform(fn: (p: Pt) => Pt, angle: (a: number) => number, mirror = false) {
    whole.clear();
    edit(() => {
      const ids = sel.size ? selPoints() : new Set(shown(doc.points).map((p) => p.id)), b = bounds(doc.points.filter((p) => ids.has(p.id)));
      if (!b) return;
      const c = gridPt({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
      for (const p of doc.points) if (ids.has(p.id)) { const q = fn({ x: p.x - c.x, y: p.y - c.y }); p.x = c.x + q.x; p.y = c.y + q.y; }
      const plates = doc.cams.filter((k) => k.linear && ids.has(k.pivot)), way = (k: MCam) => { const on = guideOf(doc, k.pivot)!.on, a = on.type === "ground" ? (on.angle * Math.PI) / 180 : 0, s = k.cw ? -1 : 1; return { x: s * Math.cos(a), y: s * Math.sin(a) }; }, ways = plates.map((k) => fn(way(k)));
      const railDir = (point: string): Pt => { const on = guideOf(doc, point)!.on, a = on.type === "ground" ? (on.angle * Math.PI) / 180 : 0; return { x: Math.cos(a), y: Math.sin(a) }; };
      const rails = new Map([...doc.slides.map((s) => s.point), ...doc.motions.flatMap((m) => (m.on.type === "slide" ? [m.on.point] : []))].filter((p) => ids.has(p)).map((p) => [p, fn(railDir(p))]));
      for (const g of doc.guides) if (ids.has(g.point) && g.on.type === "ground") g.on.angle = angle(g.on.angle);
      // una camma lineare avanza ancora verso la stessa parte del disegno
      plates.forEach((k, i) => { const a = way(k); if (a.x * ways[i]!.x + a.y * ways[i]!.y < 0) { if (k.cw) delete k.cw; else k.cw = true; } });
      for (const m of doc.motions) if (m.on.type === "path" && ids.has(m.on.point)) if (m.route) editRoute(m, (r) => { for (const q of r.points) { const f = fn(q); q.x = tidy(f.x) || 0; q.y = tidy(f.y) || 0; } }); else for (const s of m.law) { const f = fn({ x: s.to, y: s.y ?? 0 }); s.to = tidy(f.x) || 0; s.y = tidy(f.y) || 0; }
      for (const l of doc.loads) if (ids.has(l.point)) { const f = fn({ x: l.fx, y: l.fy }); l.fx = f.x || 0; l.fy = f.y || 0; }
      if (mirror) for (const c of doc.cams) if (ids.has(c.pivot) && !c.linear) { if (c.cw) delete c.cw; else c.cw = true; }
      // allo specchio anche i motori girano al contrario
      if (mirror) for (const l of doc.links) if (l.sketch && l.points.every((p) => ids.has(p))) mirrorSketch(l.sketch);
      // il verso relativo cambia se si specchia solo uno tra chi segue e chi è seguito
      if (mirror) for (const m of doc.motors) { const lead = leadOf(doc, m); if (lead && ids.has(m.pivot) !== ids.has(lead.pivot)) { if (m.rev) delete m.rev; else m.rev = true; } }
      if (mirror) for (const m of doc.motors) if (ids.has(m.pivot) && !m.belt) { m.rpm = -m.rpm; if (m.swing) m.swing.angle = -m.swing.angle; flipLaw(m); }
      for (const t of doc.torsions) if ([t.b, ...(t.a ? [t.a] : [])].every((l) => linkOf(doc, l)!.points.every((p) => ids.has(p)))) { whole.add(t.id); if (mirror) t.dir = t.dir === 1 ? -1 : 1; }
      let lost = 0;
      for (const b of doc.belts) if (b.wheels.every((w) => ids.has(w.point))) lost += turnBelt(doc, b, fn);
      if (lost) warn(`Nelle trasmissioni ${lost > 1 ? `sono decaduti ${lost} vincoli` : "è decaduto un vincolo"} che non si potevano girare`);
      if (mirror) for (const m of doc.motions) if (m.on.type === "turn" && ids.has(m.on.pivot)) flipLaw(m);
      // corsoi: se la direzione della guida ora punta dall'altra parte, cambiano segno le posizioni
      for (const [point, was] of rails) {
        const now = railDir(point);
        if (now.x * was.x + now.y * was.y > 0) continue;
        const s = slideAt(doc, point), m = doc.motions.find((x) => x.on.type === "slide" && x.on.point === point);
        if (s) flipLaw(s.axis);
        if (m) flipLaw(m);
      }
    });
    whole.clear();
  }
  function join() {
    const ids = [...selPoints()], links = [...sel].filter((id) => linkOf(doc, id));
    if (ids.length < 2) { toast("Seleziona almeno due punti o due aste"); return; }
    if (links.some((id, i) => (i ? linkOf(doc, id)!.sketch?.cons.length || hasOutline(linkOf(doc, id)!) : isDefined(doc, id)))) { toast("Un elemento quotato o con un contorno non si può unire: togli prima le quote o il contorno nell'Editor"); return; }
    edit(() => {
      const keep = links.length ? linkOf(doc, links[0]!)! : null;
      const motors = doc.motors.filter((m) => !m.belt);
      // il corpo unito prende un albero solo: quello che uno dei suoi pezzi divide con altri, o quello con il motore
      const own = links.map((id) => linkOf(doc, id)!).filter((l) => l.shaft), host = own.find((l) => linksOn(doc, l.shaft!).some((x) => !links.includes(x.id))) ?? own.find((l) => motorOn(doc, l.shaft!)) ?? own[0], shaft = host?.shaft;
      for (const l of own) if (l.shaft !== shaft && shaftOf(doc, l.shaft)!.at === shaftOf(doc, shaft)!.at) { const no = joinShaft(doc, l.id, shaft!); if (no) { toast(no); return false; } }
      const body: MLink = keep ?? { id: newId(doc, "l"), name: String(doc.links.length + 1), points: [] };
      if (!keep) doc.links.push(body);
      const frame = body.points.slice(0, 2);
      body.points = ids;
      if (body.sketch && (frame[0] !== ids[0] || frame[1] !== ids[1])) reframeSketch(body, frame.map((p) => pointOf(doc, p)!) as [MPoint, MPoint], ids.slice(0, 2).map((p) => pointOf(doc, p)!) as [MPoint, MPoint]);
      const gone = new Set(links.slice(1));
      for (const m of doc.motors) if (gone.has(m.link)) m.link = body.id;
      for (const g of doc.guides) if (g.on.type === "link" && gone.has(g.on.link)) g.on.link = body.id;
      for (const w of doc.motions) if (w.on.type === "turn" && gone.has(w.on.link)) w.on.link = body.id;
      for (const k of doc.slots) if (gone.has(k.link)) k.link = body.id;
      for (const k of doc.cams) if (gone.has(k.link)) k.link = body.id;
      for (const b of doc.belts) for (const w of b.wheels) if (w.link && gone.has(w.link)) w.link = body.id;
      doc.links = doc.links.filter((l) => !gone.has(l.id));
      if (shaft) body.shaft = shaft;
      prune(doc);
      const lost = motors.filter((m) => !doc.motors.some((x) => x.id === m.id));
      if (lost.length) toast(`${lost.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(lost.map((m) => m.name!))}: il corpo unito gira su un albero solo, con un motore solo`);
      sel = new Set([body.id]);
      return true;
    });
  }
  function duplicate() {
    // i tipi nascosti dal filtro si copiano lo stesso, o la copia sarebbe un meccanismo a metà; i livelli nascosti no
    // una molla da sola resterebbe appesa a un punto libero
    if ([...sel].every((id) => springOf(doc, id) || torsionOf(doc, id))) { toast("Molle e smorzatori si copiano insieme all'elemento a cui sono attaccati: scegli anche quello"); return; }
    const ids = selPoints(), base = visibleIds(doc), layered = <T extends { id: string }>(list: T[]) => (base ? list.filter((e) => base.has(e.id)) : list);
    if (!ids.size) { toast("Per copiare una trasmissione scegli anche gli elementi sui suoi centri"); return; }
    const part: MechDoc = { ...emptyDoc(), points: doc.points.filter((p) => ids.has(p.id)), links: layered(doc.links).filter((l) => l.points.every((p) => ids.has(p))) };
    const has = new Set(part.links.map((l) => l.id));
    part.guides = doc.guides.filter((g: MGuide) => ids.has(g.point) && (g.on.type === "ground" || has.has(guideLink(doc, g)!)));
    part.slots = doc.slots.filter((k) => has.has(k.link));
    // un albero si copia, con il suo motore, se porta un elemento scelto o se è scelto lui
    part.shafts = doc.shafts.filter((s) => ids.has(s.at) && (sel.has(s.id) || linksOn(doc, s.id).some((l) => has.has(l.id))));
    const axles = new Set(part.shafts.map((s) => s.id));
    part.motors = doc.motors.filter((m) => axles.has(m.shaft!)).map((m) => ({ ...m, link: has.has(m.link) ? m.link : "" }));
    part.cylinders = layered(doc.cylinders).filter((c) => ids.has(c.a) && ids.has(c.b));
    part.cams = doc.cams.filter((c) => has.has(c.link) && ids.has(c.point));
    const held = usedPoints(part);
    part.springs = layered(doc.springs).filter((r) => [r.a, r.b].every((p) => ids.has(p) && (held.has(p) || pointOf(doc, p)!.kind === "ground")));
    part.torsions = layered(doc.torsions).filter((t) => ids.has(t.at) && has.has(t.b) && (t.a === null || has.has(t.a)));
    part.points = part.points.filter((p) => p.kind === "ground" || held.has(p.id) || sel.has(p.id) || !springsAt(doc, p.id).length);
    part.slides = doc.slides.filter((s) => ids.has(s.point));
    part.motions = doc.motions.filter((m) => (m.on.type !== "turn" ? ids.has(m.on.point) : has.has(m.on.link)));
    part.loads = doc.loads.filter((l) => ids.has(l.point));
    // una trasmissione si copia intera: senza uno dei centri gli alberi tengono un motore con la loro velocità
    part.belts = layered(doc.belts).filter((b) => b.wheels.every((w) => ids.has(w.point))).map((b) => ({ ...b, wheels: b.wheels.map((w) => {
      const { link: _l, shaft, ...rest } = w;
      return { ...rest, ...(shaft && axles.has(shaft) ? { shaft } : {}) };
    }) }));
    // senza livelli propri le copie vanno in quello attivo, come ogni elemento nuovo
    const bare = <T extends { layers?: string[] }>(list: T[]) => list.map((e) => { const c = { ...e }; delete c.layers; return c; });
    part.points = bare(part.points); part.links = bare(part.links); part.cylinders = bare(part.cylinders); part.springs = bare(part.springs); part.torsions = bare(part.torsions); part.belts = bare(part.belts);
    // un motore ricavato da un movimento non può muovere anche la copia
    part.motors = part.motors.map((m) => { const c = { ...m }; if (motionOf(doc, m.id)) delete c.name; return c; });
    const kept = part.motors.flatMap((m) => (m.belt || motionOf(doc, m.id) ? [] : leadOf(doc, m)?.name ?? m.name ?? []));
    edit(() => { sel = new Set(mergeDoc(doc, part, gridStep() * 3, -gridStep() * 3, true)); });
    if (kept.length) toast(`La copia ha ${kept.length > 1 ? "motori suoi, che seguono" : "un motore suo, che segue"} ${listing([...new Set(kept)])}. Per separarla scegli «Suo» in «Comando»`);
  }
  const pickedLink = () => { const id = sel.size === 1 ? [...sel][0]! : ""; return linkOf(doc, id)?.id ?? slotOf(doc, id)?.link; };
  const pickedBelt = () => (sel.size === 1 ? beltOf(doc, [...sel][0]!) : undefined);
  const some = () => !sim && sel.size > 0, any = () => !sim && doc.points.length > 0;
  const commands: Command<undefined>[] = [
    act("undo", "Annulla", "Annulla", ICON.undo, () => travelBack(undo, redo), { keys: [{ key: "z", mod: true }], enabled: () => !sim && undo.length > 0 }),
    act("redo", "Ripeti", "Ripeti", ICON.redo, () => travelBack(redo, undo), { keys: [{ key: "y", mod: true }, { key: "z", mod: true, shift: true }], enabled: () => !sim && redo.length > 0 }),
    act("duplicate", "Duplica", "Duplica la selezione", ICON.duplicate, duplicate, { keys: [{ key: "d", mod: true }], enabled: some }),
    act("delete", "Elimina", "Elimina la selezione. Da un punto toglie prima i collegamenti", ICON.delete, removeSelection, { keys: [{ key: "delete" }, { key: "backspace" }], enabled: some, danger: true }),
    act("select-all", "Seleziona tutto", "Seleziona tutto quello che si vede sul foglio", ICON.selectAll, () => { setTool("select"); sel = new Set([...doc.points, ...doc.links, ...doc.cylinders, ...doc.springs, ...doc.torsions, ...doc.slots, ...doc.cams, ...doc.belts].map((x) => x.id).filter(sees)); refresh(); }, { keys: [{ key: "a", mod: true }], enabled: any }),
    act("join", "Unisci", "Unisci aste e punti selezionati in un solo corpo rigido", JOIN, join, { keys: [{ key: "u" }], enabled: () => !sim && sel.size > 1 }),
    act("element", "Editor", "Apri l'elemento selezionato nell'Editor: quote e vincoli", `<path d="M3 15 L17 15M3 12v5M17 12v5"/><path d="M5 9 L15 4" stroke-width="4"/>`, () => { const l = pickedLink(), b = pickedBelt(); if (l) editElement(l); else if (b) editBelt(b.id); }, { keys: [{ key: "q" }], enabled: () => !sim && !!(pickedLink() ?? pickedBelt()) }),
    act("skeleton", "Scheletro", "Disegna o modifica lo scheletro di riferimento", `<path d="M3 17 L10 3 L17 17 Z" stroke-dasharray="3 2"/><circle cx="10" cy="12" r="3.4"/>`, () => editSkeleton(), { keys: [{ key: "k" }] }),
    act("laws", "Tratti", "Apri o chiudi la finestra dei tratti: le leggi di camme e movimenti in fase, da trascinare", `<path d="M2 3 V17 H18"/><path d="M3 14 C7 14 6 6 10 6 H12 C15 6 14 14 18 14"/><circle cx="10" cy="6" r="1.7"/>`, () => showLaws(!lawsOpen), { keys: [{ key: "d" }] }),
    act("layers", "Livelli", "Apri o chiudi la finestra dei livelli: nomi, colori, cosa si vede", `<path d="M10 3 L18 7.5 L10 12 L2 7.5 Z"/><path d="M2 11 L10 15.5 L18 11M2 14 L10 18.5 L18 14"/>`, () => showLayerWindow($("#layers-window").hidden), { keys: [{ key: "l" }], enabled: () => true }),
    act("rotate", "Ruota", "Ruota di 90° (la selezione o tutto)", ICON.rotate90, () => transform((p) => ({ x: p.y, y: -p.x }), (a) => a - 90), { keys: [{ key: "r" }], enabled: any }),
    act("mirror-h", "Specchia ↔", "Specchia sinistra ↔ destra (la selezione o tutto)", ICON.mirrorH, () => transform((p) => ({ x: -p.x, y: p.y }), (a) => -a, true), { keys: [{ key: "h" }], enabled: any }),
    act("mirror-v", "Specchia ↕", "Specchia alto ↕ basso (la selezione o tutto)", ICON.mirrorV, () => transform((p) => ({ x: p.x, y: -p.y }), (a) => -a, true), { enabled: any }),
  ];

  /** dito fermo sul foglio: conto alla rovescia, dove è cominciato e quando ha aperto il menu */
  let press = 0, pressed = -Infinity, pressAt: PointerEvent | null = null;
  for (const t of ["pointerup", "pointercancel"] as const) canvas.addEventListener(t, () => { clearTimeout(press); pressAt = null; });
  // alzando il dito il clic finirebbe sul menu appena aperto
  canvas.addEventListener("touchend", (e) => { if (pressed > -Infinity) e.preventDefault(); }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (performance.now() - pressed > 1000) menuAt(e, (e as PointerEvent).pointerType === "touch");
  });

  const LAYOUT = [{ name: "Cronologia", ids: ["undo", "redo"] }, { name: "Modifica", ids: ["duplicate", "delete"] }, { name: "Selezione", ids: ["select-all", "join", "element"] }, { name: "Riferimento", ids: ["skeleton", "laws", "layers"] }, { name: "Trasforma", ids: ["rotate", "mirror-h", "mirror-v"] }];

  let toastTimer = 0, said = "";
  /** avviso che si aggiunge al messaggio del comando, senza coprirlo */
  function warn(t: string) { said = ""; queueMicrotask(() => toast(said ? `${said}. ${t}` : t)); }
  function toast(t: string) {
    said = t;
    const b = $("#toast");
    b.textContent = t; b.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => b.classList.remove("show"), Math.max(3200, t.length * 55));
  }
  const fileName = (ext: string) => `${doc.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "meccanismo"}.${ext}`;
  const send = (ext: string, text: string, type: string) => void download(fileName(ext), text, type).catch((e: Error) => toast(`File non salvato: ${e.message}`));

  /** conserva il lavoro aperto; se non c'è spazio lo dice finché non torna al sicuro */
  function keepDraft() {
    inFile = false;
    $("#draft-bar").hidden = saveDraft({ id: project.id, dirty: project.dirty, stamp: project.stamp, file: disk.key(), doc: pack(doc) });
  }
  const fileText = () => JSON.stringify(pack(doc), null, 1);
  /** ultimo contenuto scritto nel file quando nel browser non c'era spazio */
  let inFile = false;
  /** foglio che c'era prima dell'ultima apertura, come sta in `undo` */
  let before: string | null = null;
  const disk = createDisk({
    project: () => project, text: fileText, suggested: () => fileName("motiontrack"), toast,
    open(text, id, dirty) {
      if (elementOpen()) { toast("Prima chiudi l'ambiente di modifica, poi riapri il file"); return false; }
      try { open(readFile(text), id, dirty); closeDialogs(); return true; } catch (e) { toast(`File non aperto: ${(e as Error).message}`); return false; }
    },
    saveInBrowser: () => saveHere(false),
    safe() { inFile = true; $("#draft-bar").hidden = true; },
    changed() { const was = inFile, bar = $("#draft-bar").hidden; keepDraft(); if (was) { inFile = true; $("#draft-bar").hidden = bar; } refresh(); },
  });
  function save(copy = false) {
    const id = project.id, ok = saveHere(copy);
    // una copia non è collegata, e il file resta del progetto di prima
    if (!copy && (!id || project.id === id)) void disk.saved(ok);
  }
  /** salva nel browser; falso se la memoria è piena */
  function saveHere(copy: boolean): boolean {
    // un'altra scheda ha salvato lo stesso progetto: sovrascriverlo cancellerebbe quel lavoro
    const known = project.id && project.stamp, now = known && projectStamp(project.id!), clash = !copy && !!now && now !== known;
    const id = !copy && !clash && project.id ? project.id : (!copy && !clash && disk.key()) || newProjectId(), was = doc.name;
    let full = false;
    try {
      if (copy || clash) doc.name = `${doc.name} (copia)`;
      project = { id, dirty: false, stamp: saveProject(id, pack(doc)) };
      if (copy || clash) disk.leave();
      keepDraft();
      toast(clash ? `«${was}» è stato salvato anche da un'altra scheda: questa versione è in «${doc.name}»` : persistent ? "Progetto salvato in questo browser" : "Salvato solo finché la pagina resta aperta: esporta il file per conservarlo");
    } catch { full = true; doc.name = was; toast("Memoria del browser piena: esporta il file per non perdere il lavoro"); }
    refresh();
    return !full;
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
        if (rm.dataset.sure) { deleteProject(p.id); if (project.id === p.id) project = { id: null, dirty: true }; else void forgetFile(p.id); showProjects(); refresh(); }
        else { rm.dataset.sure = "1"; rm.textContent = "Elimina per sempre?"; }
      }, "danger");
      li.append(openB, el("div", { className: "project-actions" }, rm));
      return li;
    }) : [el("li", { className: "empty", textContent: "Nessun progetto salvato." })]));
    void showDrafts();
    $("#projects-dialog").hidden = false;
  }
  /** lavori mai salvati di schede chiuse: senza questo elenco non si ritroverebbero */
  async function showDrafts() {
    const list = await leftDrafts();
    $("#drafts-left").hidden = !list.length;
    $("#drafts-list").replaceChildren(...list.map((p) => {
      const openB = el("button", { className: "project-open" }, el("div", { className: "project-name", textContent: p.name }), el("div", { className: "project-meta", textContent: p.at ? new Date(p.at).toLocaleString("it-IT") : "" }));
      // resta nell'elenco finché non la si elimina: aprirla non la toglie
      openB.onclick = () => { try { const d = readDraft(p.key); open(d.doc, d.id, true); if (d.stamp) project.stamp = d.stamp; if (d.file) disk.restore(d.file); keepDraft(); $("#projects-dialog").hidden = true; } catch (e) { toast(`Bozza non aperta: ${(e as Error).message}`); } };
      const rm = button("Elimina", () => { if (rm.dataset.sure) { deleteDraft(p.key); void showDrafts(); } else { rm.dataset.sure = "1"; rm.textContent = "Elimina per sempre?"; } }, "danger");
      return el("li", {}, openB, el("div", { className: "project-actions" }, rm));
    }));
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
  const actions: Record<string, () => void> = {
    "mode-draw": () => setMode(false), "mode-sim": () => setMode(true),
    "zoom-in": () => zoomAt(1.25), "zoom-out": () => zoomAt(0.8), "zoom-reset": () => zoomAt(2 / view.k), "fit": fit,
    "issues": () => { const p = $("#issues-panel"); p.hidden = !p.hidden; $("#status").setAttribute("aria-expanded", String(!p.hidden)); },
    "play": () => { playing = !playing; refresh(); }, "restart": () => { time = 0; render(); },
    "new": () => { open(emptyDoc(), null); toast("Foglio vuoto (Ctrl+Z per tornare indietro)"); },
    "projects": showProjects, "save": () => save(), "save-copy": () => save(true),
    "import": () => $<HTMLInputElement>("#file-input").click(),
    "export": () => send("motiontrack", fileText(), "application/json"),
    "disk-open": () => void disk.pickAndOpen(), "disk-save": () => void disk.saveAs(),
    "disk-leave": () => { const n = disk.detach(); keepDraft(); refresh(); if (n) toast(`Da ora Salva scrive solo nel browser. «${n}» resta com'è`); },
    "export-svg": exportSvg, "report": showReport, "export-video": () => void exportVideo(),
    "export-dxf": () => { if (doc.points.length) send("dxf", toDxf({ ...doc, skeleton: doc.skeletonOff ? undefined : doc.skeleton, points: shown(doc.points), links: shown(doc.links), cylinders: shown(doc.cylinders), springs: shown(doc.springs), torsions: shown(doc.torsions), slots: shown(doc.slots), belts: shown(doc.belts) }, posAt(sample()), cycle && opts.traces ? tracesOf(doc, cycle, false).map((t) => (t.closed ? [...t.points, t.points[0]!] : t.points)) : [], travels(), camOutlines(), gearOutlines()), "application/dxf"); else toast("Il foglio è vuoto"); },
    "export-csv": () => { if (cycle) send("csv", csv(doc, cycle, forces()), "text/csv"); else toast("Prima completa il meccanismo: i dati vengono dalla simulazione"); },
    "manual": () => showManual(),
    "news": () => void openNews(),
    "close-dialog": closeDialogs,
  };
  function closeDialogs() { for (const o of document.querySelectorAll<HTMLElement>(".overlay")) o.hidden = true; }
  function runCommand(id: string) {
    const c = commands.find((x) => x.id === id);
    if (c) { if (canRun(c, undefined)) c.run(); } else actions[id]?.();
  }
  document.addEventListener("click", (e) => {
    const t = e.target as Element, b = t.closest<HTMLElement>("[data-act]");
    for (const d of document.querySelectorAll<HTMLDetailsElement>("details.menu[open]")) if ((t.isConnected && !d.contains(t)) || (b && d.id === "file-menu")) d.open = false;
    if (t.classList.contains("overlay")) closeDialogs();
    const r = t.closest<HTMLElement>("[data-rail]");
    // clic sulla sezione già aperta: la palette si nasconde e lo strumento resta quello scelto
    if (r && r.dataset.rail === rail && !paletteHidden()) setPaletteHidden(true);
    else if (r) { rail = r.dataset.rail as Rail; setPaletteHidden(false); if (!TOOLS.some((x) => x.id === tool)) setTool("select"); renderPalette(); refresh(); }
    const m = t.closest<HTMLElement>("[data-manual-anchor]");
    if (m) { e.preventDefault(); const cur = document.querySelector("#manual-tabs [aria-selected=true]")?.textContent; showManual(m.dataset.manualPart || MANUAL_PARTS.find((p) => p.title === cur)?.file, m.dataset.manualAnchor); }
    if (b) runCommand(b.dataset.act!);
  });
  document.addEventListener("keydown", (e) => {
    if (elementOpen()) return; // l'ambiente dell'elemento ha i suoi tasti
    const t = e.target as HTMLElement;
    if (e.key === "Escape" && pick) { pick = null; refresh(); return; }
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
    const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key];
    if (way) {
      if (sim || !sel.size || pick || pending || drag || e.ctrlKey || e.metaKey || t.matches("input[type=range]")) return;
      e.preventDefault();
      // tenendo premuto, le ripetizioni rimaste indietro si saltano: al rilascio il disegno si ferma subito
      if (e.repeat && performance.now() - e.timeStamp > 60) return;
      const mm = e.altKey ? 0.1 : e.shiftKey ? 10 : 1;
      nudgeSelection(way[0] * mm, way[1] * mm);
      return;
    }
    const c = commandForKey(commands, e);
    if (c) { e.preventDefault(); if (canRun(c, undefined)) c.run(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === "f") { fit(); return; }
    const k = TOOLS.find((x) => x.key === e.key.toLowerCase());
    if (k && !sim) { setTool(k.id); if (rail !== "draw") { rail = "draw"; renderPalette(); } refresh(); }
  });
  document.addEventListener("keyup", (e) => { if (e.key === " ") space = false; });

  async function openFile(f: File) {
    if (elementOpen()) { toast("Prima chiudi l'ambiente di modifica, poi riapri il file"); return; }
    try { open(readFile(await f.text()), null, true); closeDialogs(); } catch (err) { toast(`File non aperto: ${(err as Error).message}`); }
  }
  $<HTMLInputElement>("#file-input").onchange = async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = "";
    if (f) await openFile(f);
  };
  $<HTMLInputElement>("#image-input").onchange = async (e) => {
    const input = e.target as HTMLInputElement, f = input.files?.[0];
    input.value = "";
    if (!f) return;
    try {
      const { key, ratio } = await loadImage(f), old = doc.background;
      edit(() => {
        // la prima volta l'immagine riempie quello che si vede del foglio
        const w = (canvas.clientWidth * 0.8) / view.k, a = { x: (canvas.clientWidth * 0.1 - view.x) / view.k, y: (view.y - canvas.clientHeight * 0.08) / view.k };
        doc.background = old ? { ...old, image: key, ratio } : { image: key, ratio, x: snapV(a.x), y: snapV(a.y), width: Math.max(1, Math.round(w)), opacity: 0.5 };
      });
      renderPalette();
    } catch { toast("Immagine non leggibile: usa un file PNG, JPEG o WebP"); }
  };
  const examples = $<HTMLSelectElement>("#examples");
  examples.append(...EXAMPLES.map((x) => el("option", { value: x.id, textContent: x.name })));
  examples.onchange = () => {
    const x = EXAMPLES.find((y) => y.id === examples.value);
    examples.value = "";
    if (x) { open(x.build(), null); toast("Esempio caricato (Ctrl+Z per tornare indietro)"); }
  };

  // --- avvio ------------------------------------------------------------------------------
  setInfo(opts.info); initInfo(about);
  initNews();
  if (!diskSupported()) document.querySelectorAll<HTMLElement>("#file-menu .disk").forEach((x) => { x.hidden = true; });
  $("#cmdbar").innerHTML = barHtml(commands, LAYOUT);
  for (const [id, icon] of [["zoom-out", ICON.zoomOut], ["zoom-in", ICON.zoomIn], ["fit", ICON.fit]] as const) $(`#view-tools [data-act="${id}"]`).innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>`;
  const labels: [keyof typeof opts, string][] = [["grid", "Griglia"], ["snap", "Aggancio alla griglia (Alt lo sospende)"], ["traces", "Traiettorie"], ["pitch", "Percorso dell'asse del rullo nelle camme"], ["outlines", "Contorni delle parti"], ["names", "Nomi dei punti"], ["tags", "Sigle di motori, alberi ed elementi"], ["lengths", "Lunghezze delle aste"], ["vectors", "Vettori velocità in Simula"], ["loads", "Carichi"], ["image", "Immagine di sfondo"], ["tints", "Colori dei livelli"], ["ghost", "Elementi nascosti in trasparenza"], ["info", "Informazioni al passaggio del mouse"]];
  syncView = () => $("#view-filter-body").replaceChildren(...labels.map(([k, t]) => check(t, opts[k], (v) => { opts[k] = v; if (k === "info") { setInfo(v); saveInfo(v); } if (k === rail) renderPalette(); refresh(); })), ...(doc.skeleton ? [check("Scheletro di riferimento", !doc.skeletonOff, showSkeleton), check("Scheletro in primo piano", !!doc.skeletonFront, raiseSkeleton)] : []));
  syncView();
  const d = loadDraft();
  if (d && (d.doc.points.length || d.doc.background || d.doc.skeleton)) { doc = unpack(d.doc); project = { id: d.id, dirty: d.dirty, stamp: d.stamp }; disk.restore(d.file, () => { if (!project.id && !project.dirty) { project.dirty = true; refresh(); } }); } else doc = EXAMPLES[0]!.build();
  recompute();
  app.classList.toggle("palette-hidden", loadPaletteHidden());
  renderPalette();
  refresh();
  fit();
  lastW = canvas.clientWidth;
  new ResizeObserver(() => { if (sim) drawGraph(); if (Math.abs(canvas.clientWidth - lastW) > 1) { lastW = canvas.clientWidth; fit(); } else render(); }).observe(stage);
  window.addEventListener("error", simFault);
  requestAnimationFrame((t) => { last = t; frame(t); });
  initPwa({ toast, openHandle: (h) => disk.openHandle(h), busy: () => (elementOpen() ? "Prima chiudi l'ambiente di modifica: le modifiche non applicate andrebbero perse" : null) });
  if (openElsewhere) toast("Il lavoro di prima è aperto in un'altra scheda: questa ha una bozza sua");
  document.body.dataset.ready = "1";
}
