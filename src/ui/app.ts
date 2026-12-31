/** Editor e simulazione: stato, disegno con il puntatore, comandi, pannelli. */
import readmeText from "../../docs/manuale/README.md?raw";
import calcoliText from "../../docs/manuale/calcoli.md?raw";
import { EXAMPLES } from "../examples";
import { degrees, hasOutline,
  addCam, addCamBody, addCylinder, addMotion, addSlide, retagCylinder, AXIS_LIMITS, defaultSteps, driverIds, driverName, type MAxis, type MMotion, type MotionStep, type MMotor, motionOf, isTied, motorMates, sourceIds, sameTarget, isDriving, motionDrivers, releaseDriver, slideAt, targetId, targetName, camOf, defaultLaw, isCamBody, type CamType, type MCam, type MCamStep, addGroundGuide, addLink, addPoint, addSlot, corePoints, cylinderOf, defaultProgram, dist, emptyDoc, freePoints, guideLink, guideOf, heldPoints, isEmptySketch, linkOf, linksAt, loadOf, mergedInto, mergePoints, type MBelt, type MBeltWheel, type MCylinder,
  type MechDoc, mergeDoc, type MGuide, type MLayer, type MLink, type MPoint, type MShaft, mirrorSketch, type MSlot, newId, pointOf, type Profile, type Program, prune, putInSlot, reframeSketch, removeItems, setLoad, slotEnds, slotOf, slotsOf, usedPoints,
} from "../model/doc";
import { toDxf } from "../model/dxf";
import { addBelt, addWheel, alignBelts, beltBar, beltOf, beltRatio, beltRun, leadFrom, rootMotor, wheelShaft } from "../model/belts";
import { MAX_TEETH, MIN_TEETH, meshSpan, NEW_MODULE, NEW_TEETH, orbit } from "../model/gears";
import { gearOutline } from "../model/teeth";
import { byKind, filterKinds, type Kind, KINDS, newKinds } from "../model/kinds";
import { flipShaft, followers, joinMotor, leadOf, linkBar, motorGroups, motorNamed, nameMotors, nextMotorName, sameCommand, splitMotor, syncMotors } from "../model/motors";
import { addShaft, alignShafts, coaxialShafts, isRoller, joinShaft, linksOn, motorAt, motorOn, leaveShafts, renameShaft, setWheel, shaftOf, shaftsAt, splitShaft } from "../model/shafts";
import { disconnect, type Joint, jointsOf, sharedPoints, splitAll } from "../model/joints";
import { addLayer, carriers, LAYER_COLORS, layerIds, layersOf, layerTints, ownersOf, putInLayer, removeLayer, settleLayers, splitLayer, taggedOf, visibleIds } from "../model/layers";
import { lineAngleAt, skeletonExtent, type Snap, snapTo } from "../model/skeleton";
import { nearestInSlot, slotPath } from "../model/slots";
import { type Analysis, analyse, describe, family, type Remedy, transmission } from "../sim/analysis";
import { camDir, camMotion, camPitch, camPlace, camReport, camSeries, camShape, camTypes, followerOf, isPlate, isPositive, pressLimit, ribRange } from "../sim/cam";
import { type Cycle, computeCycle, whyStuck, linkAngle, linkValue, pointValue, withGround, withBase, type Sample, sampleAt, withMeasure, withPose, withRotation } from "../sim/cycle";
import { isSteady, lawTime, mainMotor, programTime, runLaw, targetLaw } from "../sim/drive";
import { camLaw } from "../sim/camlaw";
import { camPeriod } from "../sim/lanes";
import { canFit, constSpeed, detach, type Draft, fitBlends, innerSides, isBlend, isConst, isLocked, type LawMode, type LawStep, liftGroup, setProfile, setSpeed, type SpeedBy, speedRange, troubles } from "../sim/law";
import { Pane } from "./pane";
import { Timeline } from "./timeline";
import { checkCycle, checkDrives, type DriveSeries, driveSeries, type Fixed, fixDrive, proposeBase } from "../sim/inverse";
import { computeForces, driverTotals, type Forces, hasLoads, torsionBends } from "../sim/forces";
import { crankAngle, csv, cylinderLength, extremes, movingLinks, movingPoints, peak, slotUse, swingOf, travelOf } from "../sim/results";
import { type GuideRail, rails, ranges } from "../sim/rails";
import { keyedHold, nudge, shapeChange, settle, turnKeyed } from "../sim/settle";
import { applyBelt, applyGears, applyMount, applyShape, holdBases, type Moved, putPose } from "../sim/apply";
import { type AskField, openAsk } from "./ask";
import { beltHolds, follow, freedom, turnBelt, holds, isDefined, isSet, missing, resize, type Shape, shapeOf } from "../sim/sketch";
import { resample, type Solution, solutionCurve, synthesize } from "../sim/synthesis";
import { basePair, localOf } from "../sim/system";
import { barHtml, canRun, type Command, commandForKey, ICON, keyLabel } from "./commands";
import { geometries, pickDxf } from "./dxfdialog";
import { elementOpen, openBelt, openElement, openPart, openSkeleton } from "./element";
import { MAX_PART, withIds } from "../model/dxfread";
import { bodyMass, computedMass, contourMoments, contourOf, STEEL } from "../model/outline";
import { isInside, outlineOf } from "../model/refs";
import { initPwa } from "./pwa";
import { addTorsion, arms, deflection, fitTorsion, TORSION_KEYS, torsionOf, torsionPairs, torsionsAt, torsionState, torsionTorque, tuneTorsions } from "../model/torsion";
import { MAX_MU, NEW_FRICTION, type Rubbing } from "../model/friction";
import { cylinderFoot, cylindersAt, hasRod, holdCylinders, springNoun, type MTorsion, type TorsionKey, addSpring, placeSpring, springLength, tuneSprings, type MSpring, fitSpring, SPRING_KEYS, type SpringKey, springForce, springOf, springsAt, springState } from "../model/doc";
import { Graph, QUANTITIES, type Quantity, type Series, valuesOf } from "./graph";
import { type Card, hideInfo, hoverSheet, initInfo, pinCard, setInfo } from "./hover";
import { imageData, loadImage, pack, unpack } from "./images";
import { MANUAL_PARTS, renderManual } from "./manual";
import { branch, buildTree, carried, hiddenBy, type TreeKind, type TreeNode } from "../model/tree";
import { type ChainStep, chainTo, isLoose, isMoved, leadWheel, netSource, shaftInfos } from "../model/chain";
import { refuse, type Rule, whatIs } from "../model/rules";
import { closeMenu, isRight, listing, type MenuGroups, type MenuItem, openMenu } from "./menu";
import { initNews, openNews } from "./news";
import { buildReport, flatten, printReport } from "./report";
import { record, videoExt, videoKind } from "./video";
import { MODULE_STEP, type StepOptions, stepOf, stepSeries, withSteps } from "./steps";
import { beltExtent, bounds, camExtent, drawMechanism, followerShape, drawRefs, drawSkeleton, fmt, hull, partExtent, partFrame, type Pt, thumbnail, wheelAngles } from "./render";
import { createDisk, diskSupported, forgetFile } from "./disk";
import { deleteDraft, deleteProject, download, leftDrafts, listProjects, loadDraft, loadInfo, loadPaletteHidden, loadProject, newProjectId, openElsewhere, persistent, projectStamp, readDraft, readFile, saveDraft, saveInfo, savePaletteHidden, saveProject } from "./storage";

/** materiali più comuni, con la densità in kg/m³ */
const MATERIALS: [string, number][] = [["Acciaio", STEEL], ["Acciaio inox", 7900], ["Alluminio", 2700], ["Ottone", 8500], ["POM", 1410], ["Nylon", 1140]];
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
/** le quote scritte dall'utente accettano sia la virgola sia il punto */
const parseNum = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? NaN : Number(t); };
const show = (n: number, dec = 3) => fmt(n, dec).replace(/,?0+$/, (m) => (m.startsWith(",") ? "" : m.replace(/0+$/, ""))).replace(/^$/, "0");

type Tool = "select" | "link" | "slot" | "cylinder" | "spring" | "damper" | "torsion" | "actuator" | "cam" | "ground" | "guide" | "motor" | "belt" | "gear" | "trace" | "curve" | "image" | "calibrate";
type Rail = "draw" | "tree" | "skeleton" | "ready" | "synth" | "variants" | "image";
type Hit = { type: "point"; p: MPoint } | { type: "link"; l: MLink } | { type: "cylinder"; c: MCylinder } | { type: "spring"; r: MSpring; at: Pt } | { type: "torsion"; t: MTorsion; at: Pt } | { type: "slot"; s: MSlot } | { type: "cam"; k: MCam } | { type: "belt"; b: MBelt } | null;

const TOOLS: { id: Tool; name: string; key: string; icon: string; hint: string }[] = [
  { id: "select", name: "Seleziona e sposta", key: "v", icon: `<path d="M12 5 L12 23 L17 18.5 L20.5 26 L23.5 24.5 L20 17.5 L26.5 17 Z"/>`, hint: "" },
  { id: "link", name: "Asta", key: "a", icon: `<path d="M9 24 L27 8" stroke-width="7"/><path d="M9 24 L27 8" stroke="var(--panel)" stroke-width="4"/><circle cx="9" cy="24" r="2"/><circle cx="27" cy="8" r="2"/>`,
    hint: "Asta: trascina da un punto all'altro. Se parti o arrivi su un punto o su un'asta, si collega." },
  { id: "slot", name: "Asola", key: "s", icon: `<path d="M9 24 L27 8" stroke-width="13"/><path d="M9 24 L27 8" stroke="var(--panel)" stroke-width="10"/><path d="M12.5 21 L23.5 11" stroke-width="5.5"/><path d="M12.5 21 L23.5 11" stroke="var(--panel)" stroke-width="2.6"/>`,
    hint: "Asola: trascina dentro un'asta, da un estremo all'altro. Poi trascina un punto sull'asola per farcelo scorrere." },
  { id: "cylinder", name: "Cilindro", key: "c", icon: `<path d="M5 25 L8 22.5"/><path d="M7 18.5 L17 10 L22 16 L12 24.5 Z"/><path d="M15 17 L30 5"/><circle cx="30" cy="5" r="1.8"/>`,
    hint: "Cilindro: trascina dall'attacco della camicia a quello dello stelo." },
  { id: "actuator", name: "Attuatore lineare", key: "x", icon: `<path d="M4 23 H32"/><path d="M8 23l3-4M13 23l3-4M18 23l3-4M23 23l3-4"/><rect x="12" y="9" width="12" height="10"/><path d="M8 14 H3 M5.5 11.5 L3 14 L5.5 16.5 M28 14 H33 M30.5 11.5 L33 14 L30.5 16.5"/>`,
    hint: "Attuatore lineare: fai clic su un corsoio per muoverlo lungo la sua guida, oppure trascina tra due punti." },
  { id: "spring", name: "Molla", key: "w", icon: `<path d="M4 27 L9 22 L7 15 L17 22 L12 10 L23 17 L19 6 L27 9 L32 4"/><circle cx="4" cy="27" r="1.8"/><circle cx="32" cy="4" r="1.8"/>`,
    hint: "Molla: trascina da un attacco all'altro. Su un punto o su un'asta si aggancia, nel vuoto nasce un supporto a telaio." },
  { id: "torsion", name: "Molla di torsione", key: "o", icon: `<path d="M31 25 H18 a8 8 0 1 1 8 -8 a5.4 5.4 0 1 1 -5.4 -5.4 L31 5"/><circle cx="31" cy="25" r="1.8"/><circle cx="31" cy="5" r="1.8"/>`,
    hint: "Molla di torsione: fai clic su una cerniera. Spinge un'asta a girare rispetto al telaio, o rispetto a un'altra asta." },
  { id: "cam", name: "Camma", key: "e", icon: `<path d="M11 21 C5 13 12 6 19 9 C27 5 32 12 27 18 C24 27 16 28 11 21 Z"/><circle cx="18" cy="17" r="2.4"/><circle cx="10" cy="7" r="4"/>`,
    hint: "Camma: trascina dal centro di rotazione al cedente. Nel vuoto nasce una punteria o una leva oscillante; su un'asta che c'è già il rullo si mette lì." },
  { id: "ground", name: "Supporto a telaio", key: "t", icon: `<circle cx="18" cy="9" r="3"/><path d="M16.5 11.5 L11 21 H25 L19.5 11.5 M8 21 H28 M12 21l-3 4M17 21l-3 4M22 21l-3 4M27 21l-3 4"/>`,
    hint: "Supporto: fai clic su un punto per incernierarlo al telaio, o nel vuoto per metterne uno nuovo." },
  { id: "guide", name: "Corsoio su guida", key: "g", icon: `<rect x="10" y="9" width="16" height="10"/><circle cx="18" cy="14" r="2"/><path d="M5 19 H31 M10 19l-3 4M16 19l-3 4M22 19l-3 4M28 19l-3 4"/>`,
    hint: "Corsoio: fai clic su un punto, o nel vuoto per metterne uno nuovo. Scorre nell'asola o lungo l'asta che ha sotto, altrimenti su una guida fissa." },
  { id: "motor", name: "Motore", key: "m", icon: `<circle cx="18" cy="16" r="3"/><path d="M27 21 A10 10 0 1 0 9 21 M9 21l-3.5-3.5M9 21l3.5-4"/>`,
    hint: "Motore: fai clic su un supporto, anche vuoto, o sull'asta da far girare." },
  { id: "belt", name: "Trasmissione flessibile", key: "b", icon: `<circle cx="10" cy="19" r="6"/><circle cx="27" cy="12" r="3.5"/><path d="M7.9 13.4 L25.8 8.7 M12.6 24.4 L28.6 15.1"/><circle cx="10" cy="19" r="1.3"/><circle cx="27" cy="12" r="1.3"/>`,
    hint: "Trasmissione flessibile: fai clic sul supporto che muove, poi su quello mosso, o su un'asta che ci gira attorno. Le pulegge si montano sugli alberi che ci sono già." },
  { id: "gear", name: "Ingranaggi", key: "i", icon: `<circle cx="12" cy="18" r="8.6" stroke-width="2.6" stroke-linecap="butt" stroke-dasharray="2.7 2.7"/><circle cx="12" cy="18" r="6.6"/><circle cx="12" cy="18" r="1.4"/><circle cx="26.5" cy="10" r="6" stroke-width="2.4" stroke-linecap="butt" stroke-dasharray="2.35 2.36"/><circle cx="26.5" cy="10" r="4.2"/><circle cx="26.5" cy="10" r="1.2"/>`,
    hint: "Ingranaggi: fai clic sul supporto della ruota che muove, poi su quello della ruota mossa, o su un'asta che ci gira attorno. Modulo e denti danno l'interasse." },
  { id: "trace", name: "Punto e traiettoria", key: "p", icon: `<path d="M6 22 C8 4 28 4 30 18" stroke-dasharray="3 3"/><circle cx="17.5" cy="8.5" r="3" fill="var(--accent)" stroke="none"/>`,
    hint: "Punto: fai clic su un'asta per aggiungerle un punto con traiettoria, o su un punto per mostrarla o nasconderla." },
  { id: "damper", name: "Smorzatore", key: "n", icon: `<path d="M4 28 L10 22.5"/><path d="M14 27 L6.5 18.5 L16 10 L23.5 18.5 Z"/><path d="M12.5 15.5 L18 21.5 M15.3 18.5 L32 4"/><circle cx="4" cy="28" r="1.8"/><circle cx="32" cy="4" r="1.8"/>`,
    hint: "Smorzatore: trascina da un attacco all'altro, come per una molla. Frena il movimento in proporzione alla velocità." },
];
/** strumenti delle altre sezioni della palette */
const HINTS: Partial<Record<Tool, string>> = {
  curve: "Traiettoria: disegnala a mano libera, oppure fai clic sui punti per cui deve passare.",
  image: "Sfondo: trascina l'immagine dove serve.",
  calibrate: "Scala: fai clic su due punti dell'immagine di cui conosci la distanza.",
};
const PROFILES: [Profile, string][] = [["cycloidal", "Cicloidale (dolce)"], ["poly5", "Polinomiale 3-4-5"], ["harmonic", "Armonica"], ["trapezoid", "Trapezia"], ["modtrap", "Trapezia modificata"], ["modsine", "Seno modificato"], ["const", "Velocità costante"]];
const HIT = 13; // pixel

export function start() {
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
  type Drag = { kind: "pan"; x: number; y: number } | { kind: "move"; ids: string[]; grab: string | null; start: Pt; before: string; orig: Map<string, Pt>; was: MechDoc; moved: boolean; /** perché non si può spostare */ no?: string; /** quote di una trasmissione, o raggio base bloccato, che hanno fermato lo spostamento */ tied?: string; /** elemento da scegliere da solo se era un semplice clic */ only?: string }
    | { kind: "marquee"; keep: Set<string> } | { kind: "curve"; pts: Pt[] } | { kind: "image"; from: Pt; x: number; y: number; before: string } | { kind: "scrub"; id: string } | null;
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
    if (cycle && (doc.motions.length || doc.slides.length || doc.cylinders.some((c) => c.axis))) {
      const limited = [...doc.slides, ...doc.cylinders].some((x) => x.axis?.force !== undefined);
      info = { ...info, issues: [...info.issues, ...checkDrives(doc, cycle, limited ? forces() : null)] };
    }
  }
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
    alignShafts(doc); nameMotors(doc);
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
    doc = unpack(d); railCache = { c: null, r: new Map() }; compare = null; goal.pts = []; goal.found = null; goal.run++; goal.busy = false; offKinds.clear(); showRows(); shut.clear();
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
    const pts: Pt[] = [...shown(doc.points), ...camExtent({ ...doc, cams: shown(doc.cams) }), ...beltExtent({ ...doc, belts: shown(doc.belts) }), ...(opts.outlines ? partExtent(doc, shown(doc.links), posAt(sample())) : []), ...goal.pts, ...(doc.skeleton && !doc.skeletonOff ? skeletonExtent(doc.skeleton) : [])];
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

  // --- ricerca sotto il puntatore -------------------------------------------------------------
  function hitPoint(w: Pt, except?: ReadonlySet<string>): MPoint | null {
    const pos = posAt(sample());
    let best: MPoint | null = null, d = HIT / view.k;
    // tra punti sovrapposti si prende quello dell'elemento scelto
    const mine = selPoints();
    for (const p of shown(doc.points)) { if (except?.has(p.id)) continue; const e = dist(pos(p.id), w); if (e < d - 1e-9 || (best && Math.abs(e - d) <= 1e-9 && mine.has(p.id) && !mine.has(best.id))) { d = e; best = p; } }
    return best;
  }
  function hitLinks(w: Pt): MLink[] {
    const pos = posAt(sample()), found: { l: MLink; d: number }[] = [];
    for (const l of shown(doc.links)) {
      if (isCamBody(doc, l)) continue;
      const h = hull(l.points.map(pos));
      let d = Infinity, inside = h.length > 2;
      h.forEach((a, i) => {
        const b = h[(i + 1) % h.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
        d = Math.min(d, Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)));
        if ((b.x - a.x) * (w.y - a.y) - (b.y - a.y) * (w.x - a.x) < 0) inside = false;
      });
      const c = !inside && opts.outlines ? contourOf(doc, l) : null;
      if (c) { const { o, turn } = partFrame(l, pos), x = w.x - o.x, y = w.y - o.y, cs = Math.cos(turn), sn = Math.sin(turn); inside = d > 5 / view.k && isInside(outlineOf(c).polys, { x: x * cs + y * sn, y: y * cs - x * sn }); }
      if (inside || d < 9 / view.k) found.push({ l, d: inside ? 5 / view.k : d });
    }
    return found.sort((a, b) => a.d - b.d).map((f) => f.l);
  }
  const hit = (w: Pt): Hit => { const p = hitPoint(w); if (p) return { type: "point", p }; const c = hitCylinder(w); if (c) return { type: "cylinder", c }; const r = hitSpring(w); if (r) return { type: "spring", r, at: w }; const o = hitTorsion(w); if (o) return { type: "torsion", t: o, at: w }; const s = hitSlot(w); if (s) return { type: "slot", s }; const l = hitLinks(w)[0]; if (l) return { type: "link", l }; const t = hitBelt(w, true); if (t) return { type: "belt", b: t }; const k = hitCam(w); if (k) return { type: "cam", k }; const b = hitBelt(w); return b ? { type: "belt", b } : null; };
  const hitId = (h: Hit) => (!h ? null : h.type === "point" ? h.p.id : h.type === "link" ? h.l.id : h.type === "cylinder" ? h.c.id : h.type === "spring" ? h.r.id : h.type === "torsion" ? h.t.id : h.type === "slot" ? h.s.id : h.type === "belt" ? h.b.id : h.k.id);
  /** trasmissione sotto il puntatore: una puleggia o la cinghia. Con `edge` solo il bordo delle pulegge e la cinghia, che si scelgono anche sopra una camma */
  function hitBelt(w: Pt, edge = false): MBelt | undefined {
    return shown(doc.belts).find((b) => {
      const run = beltRun(doc, b), near = 7 / view.k;
      return b.wheels.some((x) => { const r = dist(pointOf(doc, x.point)!, w) - x.d / 2; return r < near && (!edge || r > -near); }) || (typeof run !== "string" && run.stops.some((x, i, all) => dist(nearestInSlot(slotPath(x.to, all[(i + 1) % all.length]!.from), w), w) < near));
    });
  }
  const pathOfSlot = (k: MSlot, pos: (id: string) => Pt = (id) => pointOf(doc, id)!) => slotPath(pos(k.a), pos(k.b), k.c ? pos(k.c) : undefined);
  /** camma sotto il puntatore: dentro il suo profilo */
  function hitCam(w: Pt): MCam | undefined {
    const pos = posAt(sample());
    return shown(doc.cams).find((c) => {
      const m = camMotion(doc, c);
      if (!m || !(m.base > 0)) return false;
      const to = camPlace(doc, c, m, pos);
      return camShape(c, m, 3).solids.some(([edge]) => {
        const p = edge!.map(to);
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a.y > w.y !== b.y > w.y && w.x < ((b.x - a.x) * (w.y - a.y)) / (b.y - a.y) + a.x) inside = !inside; }
        return inside;
      });
    });
  }
  /** asola sotto il puntatore, escluse quelle dei corpi che contengono il punto `not` */
  function hitSlot(w: Pt, not?: string): MSlot | undefined {
    const pos = posAt(sample());
    return shown(doc.slots).find((k) => !(not && linkOf(doc, k.link)!.points.includes(not)) && dist(nearestInSlot(pathOfSlot(k, pos), w), w) < Math.max(k.width / 2, 6 / view.k));
  }
  /** la spira attorno alla cerniera, o il braccio fisso */
  function hitTorsion(w: Pt): MTorsion | undefined {
    const pos = posAt(sample());
    return shown(doc.torsions).find((t) => {
      const q = pos(t.at), r = Math.hypot(w.x - q.x, w.y - q.y) * view.k, th = (arms(doc, t, pos).a * Math.PI) / 180;
      return (r > HIT && r < 31) || (r >= 31 && r < 53 && Math.abs((w.x - q.x) * Math.sin(th) - (w.y - q.y) * Math.cos(th)) * view.k < 7 && (w.x - q.x) * Math.cos(th) + (w.y - q.y) * Math.sin(th) > 0);
    });
  }
  function hitSpring(w: Pt): MSpring | undefined {
    const pos = posAt(sample());
    return shown(doc.springs).find((r) => {
      const a = pos(r.a), b = pos(r.b), L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)) < 10 / view.k;
    });
  }
  function hitCylinder(w: Pt): MCylinder | undefined {
    const pos = posAt(sample());
    return shown(doc.cylinders).find((c) => {
      const a = pos(c.a), b = pos(c.b), L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)) < 10 / view.k;
    });
  }

  // --- disegno ----------------------------------------------------------------------------
  function tracesOf(d: MechDoc, c: Cycle, dashed: boolean) {
    const n = Math.max(1, Math.floor(c.samples.length / 1500));
    return d.points.filter((p) => p.trace && p.kind !== "ground" && (sees(p.id) || !pointOf(doc, p.id))).map((p) => {
      const i = c.index.get(p.id)! * 2;
      return { dashed, color: dashed && !doc.points.some((q) => q.id === p.id && q.trace) ? "var(--muted)" : colorOf(p.id), closed: c.closed && !c.limits && c.stop === null,
        points: c.samples.filter((_, j) => j % n === 0).map((s) => ({ x: s.q[i]!, y: s.q[i + 1]! })) };
    });
  }
  function traces() {
    if (!opts.traces) return [];
    const r = reference();
    return [...(r ? tracesOf(r.doc, r.c, true) : []), ...(cycle ? tracesOf(doc, cycle, false) : [])];
  }
  let railCache: { c: Cycle | null; r: Map<string, GuideRail> } = { c: null, r: new Map() };
  /** tratti di guida da disegnare: senza un ciclo valido restano quelli dell'ultimo riuscito */
  function travels() {
    if (!cycle) return ranges(rails(doc, null, railCache.r));
    if (railCache.c !== cycle) railCache = { c: cycle, r: rails(doc, cycle, railCache.r) };
    return ranges(railCache.r);
  }
  function vectors(s: Sample | null) {
    if (!s || !opts.vectors || !cycle) return [];
    const pts = shown(doc.points).filter((p) => p.trace && p.kind !== "ground");
    // la velocità massima del ciclo è lunga 70 pixel, uguale per tutti i punti
    let vm = 0;
    const speeds = cycle.samples.map((q) => Math.max(0, ...pts.map((p) => { const i = cycle!.index.get(p.id)! * 2; return Math.hypot(q.v[i]!, q.v[i + 1]!); })));
    if (speeds.length) { const o = [...speeds].sort((a, b) => a - b); vm = cycle.limits || cycle.stop !== null ? o[Math.floor(o.length * 0.9)]! * 1.3 : o[o.length - 1]!; }
    if (vm < 1e-6) return [];
    return pts.map((p) => {
      const i = cycle!.index.get(p.id)! * 2, v = Math.hypot(s.v[i]!, s.v[i + 1]!), f = (70 / view.k / vm) * Math.min(1, vm / (v || 1));
      return { at: { x: s.q[i]!, y: s.q[i + 1]! }, v: { x: s.v[i]! * f, y: s.v[i + 1]! * f }, color: colorOf(p.id) };
    });
  }
  /** freccia di una molla di torsione in un istante del ciclo */
  function bendAt(t: MTorsion, s: Sample): number {
    const d = deflection(doc, t, posAt(s)), all = forces()?.torsions.find((x) => x.id === t.id)?.bend;
    if (!all?.length || !cycle) return d;
    const i = cycle.samples.reduce((b, x, j) => (Math.abs(x.t - s.t) < Math.abs(cycle!.samples[b]!.t - s.t) ? j : b), 0);
    return d + 360 * Math.round((all[i]! - d) / 360);
  }
  function mechanism(s: Sample | null, forFile = false) {
    const bad = new Set(info.issues.filter((i) => i.level === "error").flatMap((i) => i.ids));
    const turn = (id: string) => { const t = s && cycle!.turns.get(id); return t ? s.q[t.i]! / t.r : undefined; };
    const faint = seen && (opts.ghost || iso) && !forFile ? `<g class="m-unseen">${drawMechanism(doc, posAt(s), { k: 1 / view.k, turn, names: false, tags: false, travel: travels(), tints: opts.tints ? tints : undefined,
      show: new Set([...doc.points, ...doc.links, ...doc.cylinders, ...doc.springs, ...doc.torsions, ...doc.cams, ...doc.belts, ...doc.guides, ...doc.motors, ...doc.slides, ...doc.motions, ...doc.shafts].map((e) => e.id).filter((id) => !sees(id))) })}</g>` : "";
    // in Simula la freccia viene dal ciclo, che conta anche i giri interi
    const bends = s && doc.torsions.length ? new Map(doc.torsions.map((t) => [t.id, bendAt(t, s)])) : null;
    return faint + drawMechanism(doc, posAt(s), {
      turn, bend: (id) => bends?.get(id),
      k: 1 / view.k, show: seen, frames: !offKinds.has("support"), sel: forFile ? undefined : lit ? new Set([lit, ...linksOn(doc, lit).map((l) => l.id)]) : spot ? new Set([...sel, ...(spot.type === "hinge" ? [spot.element, ...spot.others] : spot.type === "motor" ? [spot.link] : [])]) : sel, bad: forFile ? undefined : bad, names: opts.names, tags: opts.tags, lengths: opts.lengths && !s,
      traces: traces(), vectors: vectors(s), travel: travels(), loads: opts.loads, pitch: opts.pitch, outlines: opts.outlines, locks: !s && !forFile, motions: !forFile, over: doc.skeletonFront ? `<g class="m-skel-front">${importedTag(forFile ? 1 / view.k : undefined)}${skeletonTag()}</g>` : "", tints: opts.tints ? tints : undefined,
      colors: new Map(doc.points.filter((p) => p.trace).map((p) => [p.id, colorOf(p.id)])),
    });
  }
  function render() {
    const s = sample();
    let extra = "";
    if (pending) extra += `<path class="m-ghost" stroke-width="2" d="M${pending.from.x} ${-pending.from.y}L${pending.to.x} ${-pending.to.y}"/>`;
    if (rail === "synth" && !sim && goal.pts.length) {
      const g = goalCurve();
      extra += `<path class="m-target" d="M${g.map((p) => `${p.x} ${-p.y}`).join("L")}${goal.closed ? "Z" : ""}"/>`;
      if (!goal.free) for (const p of goal.pts) extra += `<circle class="m-vertex" cx="${p.x}" cy="${-p.y}" r="${3.5 / view.k}"/>`;
    }
    for (const p of calib) extra += `<circle class="m-vertex" cx="${p.x}" cy="${-p.y}" r="${4.5 / view.k}"/>`;
    if (marquee) {
      const { a, b } = marquee;
      extra += `<rect class="marquee" style="vector-effect:non-scaling-stroke" x="${Math.min(a.x, b.x)}" y="${Math.min(-a.y, -b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}"/>`;
    }
    if (caught && !sim && (pending || hoverSnap || (drag?.kind === "move" && drag.moved))) extra += `<circle class="m-snap" stroke-width="${1.8 / view.k}" cx="${caught.p.x}" cy="${-caught.p.y}" r="${(caught.kind === "point" ? 10 : 6) / view.k}"/>`;
    if (spot) { const p = posAt(s)(spot.at); extra += `<circle class="m-spot" stroke-width="${3 / view.k}" cx="${p.x}" cy="${-p.y}" r="${12 / view.k}"/>`; }
    drawBackdrop(); drawImported();
    viewport.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    viewport.innerHTML = (doc.skeletonFront ? "" : skeletonTag()) + mechanism(s) + extra;
    drawGrid();
    placeOffer();
    $("#zoom-level").textContent = `${Math.round(view.k * 50)}%`;
    if (s && sim) {
      const frac = s.t / cycle!.period;
      $("#sim-time").textContent = `${fmt(s.t, 2)} s${mainMotor(doc) ? ` · ${fmt(crankAngle(doc, s.angle), 0)}°` : ""}`;
      const scrub = $<HTMLInputElement>("#scrub");
      if (document.activeElement !== scrub || playing) scrub.value = String(Math.round(frac * 1000));
      graph.cursor(frac);
    }
  }
  const imageTag = () => {
    const g = doc.background, data = g && imageData(g.image);
    return g && data && opts.image ? `<image href="${data}" x="${g.x}" y="${-g.y}" width="${g.width}" height="${g.width * g.ratio}" opacity="${g.opacity}" preserveAspectRatio="none"/>` : "";
  };
  const skeletonTag = () => (doc.skeleton && !doc.skeletonOff ? drawSkeleton(doc.skeleton, 1 / view.k) : "");
  /** in SVG e in primo piano le geometrie importate stanno con il resto; altrimenti hanno un gruppo loro, che non si riscrive a ogni fotogramma */
  const importedTag = (k?: number) => (doc.skeleton && !doc.skeletonOff ? drawRefs(doc.skeleton, k) : "");
  let importedKey: unknown = null;
  function drawImported() {
    const key = doc.skeletonOff || doc.skeletonFront ? null : doc.skeleton?.refs ?? null;
    if (key !== importedKey) { importedKey = key; imported.innerHTML = key ? importedTag() : ""; }
    if (key) imported.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
  }
  let backdropKey = "";
  /** l'immagine può essere grande: si riscrive solo quando cambia, non a ogni fotogramma */
  function drawBackdrop() {
    const key = JSON.stringify([doc.background, opts.image]);
    if (key !== backdropKey) { backdropKey = key; backdrop.innerHTML = imageTag(); }
    backdrop.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
  }
  let gridKey = "";
  /** una riga per ogni passo dell'aggancio, più marcata ogni 10, 50, 100… mm. Sta sui pixel interi, così resta nitida a ogni zoom */
  function drawGrid() {
    const W = canvas.clientWidth, H = canvas.clientHeight, key = [view.x, view.y, view.k, W, H].join(" ");
    if (key === gridKey) return;
    gridKey = key;
    const s = gridStep(), px = s * view.k, every = String(s)[0] === "2" ? 5 : 10, d = ["", ""];
    const rows = (from: number, size: number, line: (at: number) => string) => {
      for (let i = Math.ceil(-from / px); from + i * px <= size; i++) d[i % every ? 0 : 1] += line(Math.round(from + i * px) + 0.5);
    };
    rows(view.x, W, (x) => `M${x} 0V${H}`);
    rows(view.y, H, (y) => `M0 ${y}H${W}`);
    document.querySelectorAll("#grid path").forEach((p, i) => p.setAttribute("d", d[i]!));
  }
  function refresh() {
    spot = null; // il pannello si rifà: la riga indicata non c'è più
    lit = null; offer = null; asked = "";
    app.classList.toggle("simulating", sim);
    stage.classList.toggle("hide-grid", !opts.grid);
    if (pick && (sim || !doc.motions.some((m) => m.id === pick!.motion && m.law[pick!.step]))) pick = null;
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
    if (!$("#laws").hidden) timeline.draw();
    renderPanel();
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

  // --- pannello di destra ----------------------------------------------------------------
  const atLimit = () => toast("Il campo non accetta valori oltre questo");
  function field(label: string, value: number, unit: string, apply: (n: number) => boolean | void, test: (n: number) => boolean = Number.isFinite, name = label, run: (fn: () => boolean | void) => void = edit, steps: StepOptions | null = {}) {
    const input = el("input", { type: "text", inputMode: "decimal", value: show(value) });
    input.setAttribute("aria-label", name);
    const row = el("label", { className: "field" }, el("span", { textContent: label }), el("span", { className: "unit" }, steps ? withSteps(input, { step: stepOf(unit), exact: value, test, limit: atLimit, ...steps }) : input, el("span", { textContent: unit })));
    input.onchange = () => {
      const n = parseNum(input.value);
      if (!Number.isFinite(n) || !test(n)) { row.classList.add("invalid"); toast("Valore non valido"); return; }
      run(() => apply(n));
    };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return row;
  }
  function textField(label: string, value: string, apply: (s: string) => boolean | void) {
    const input = el("input", { type: "text", value, maxLength: 60 });
    input.onchange = () => edit(() => { const v = input.value.trim(); if (!v) return false; return apply(v); });
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return el("label", { className: "field" }, el("span", { textContent: label }), input);
  }
  function choice(label: string, value: string, options: [string, string][], apply: (v: string) => boolean | void, run: (fn: () => boolean | void) => void = edit) {
    const s = el("select", {}, ...options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = value;
    s.setAttribute("aria-label", label);
    s.onchange = () => run(() => apply(s.value));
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
  function button(text: string, run: (e: MouseEvent) => void, cls = "") { const b = el("button", { textContent: text, className: cls }); b.onclick = run; return b; }

  /** toglie il rumore di calcolo */
  const tidy = (a: number) => Math.round(a * 1e6) / 1e6;
  const tidyTurn = (a: number) => { const r = tidy(((a % 360) + 360) % 360); return r >= 360 ? 0 : r; };
  const place = (q: Float64Array | null, what: string) => {
    if (!q) { toast(`Con ${what} il meccanismo non si chiude: misura non cambiata`); return false; }
    putPose(doc, q);
    return true;
  };
  function linkTitle(l: MLink, d = doc) { const c = corePoints(d, l); return `${c.length > 2 ? "Corpo" : "Asta"} ${c.map((p) => pointOf(d, p)!.name).join("–")}`; }
  const lengthOf = (l: MLink) => { const [a, b] = basePair(doc, l.id); return dist(pointOf(doc, a)!, pointOf(doc, b)!); };

  /** misura determinata da quote e vincoli: qui si legge soltanto */
  function fixedField(label: string, value: number, unit = "mm", title = "Determinata da quote e vincoli: si cambia nell'Editor") {
    return el("div", { className: "field set", title }, el("span", { textContent: label }), el("span", { className: "unit" }, el("output", { textContent: show(value) }), el("span", { textContent: unit })));
  }
  /** rimette nel meccanismo la forma nuova di un elemento; dice quali altre aste si sono adattate */
  function putShape(id: string, shape: Shape): string | null {
    const r = applyShape(doc, id, shape);
    if (!r) return "Con questa forma il meccanismo non si chiude, e le quote degli altri elementi non permettono di adattarli.";
    doc = r.doc; prune(doc);
    if (r.adapted.length) toast(`Per chiudere il meccanismo è cambiata la misura di: ${r.adapted.map((x) => linkTitle(linkOf(doc, x)!)).join(", ")}`);
    return null;
  }
  /** misure di un corpo: lunghezza della base e posizione degli altri punti. Quelle libere si scrivono, senza diventare quote */
  function measureFields(l: MLink, short = false): Node[] {
    const [a, b] = basePair(doc, l.id), A = pointOf(doc, a)!, B = pointOf(doc, b)!, out: Node[] = [];
    const name = `${A.name}–${B.name}`, others = corePoints(doc, l).filter((id) => id !== a && id !== b);
    const s = l.sketch?.cons.length || hasOutline(l) ? shapeOf(doc, l.id) : null, full = !!s && isDefined(doc, l.id), framed = a === l.points[0] && b === l.points[1];
    const change = (to: Shape | null) => { const no = to ? putShape(l.id, to) : "Le quote e i vincoli dell'elemento non permettono questa misura"; if (no) toast(no); return !no; };
    const title = short ? linkTitle(l) : `Lunghezza ${name}`;
    if (s && (full || isSet(s, a, b))) out.push(fixedField(title, lengthOf(l)));
    else if (A.kind === "ground" && B.kind === "ground") out.push(note(`${name}: ${show(lengthOf(l))} mm, tra due cerniere a telaio. Si cambia spostando le cerniere.`));
    else out.push(field(title, lengthOf(l), "mm", (n) => (s ? change(resize(s, a, b, n)) : place(withMeasure(doc, { link: l.id, length: n }), `${name} = ${show(n)} mm`)), (n) => n > 0));
    if (short && full) return out;
    for (const id of others) {
      const p = pointOf(doc, id)!, [u, v] = localOf(doc, l.id, id);
      const set = (nu: number, nv: number) => place(withMeasure(doc, { link: l.id, local: { point: id, u: nu, v: nv } }), "questa posizione");
      const one = (label: string, value: number, axis: "x" | "y", free: (n: number) => boolean) => out.push(s && (full || !framed || isSet(s, a, id, axis)) ? fixedField(label, value) : field(label, value, "mm", (n) => (s ? change(resize(s, a, id, n, axis)) : free(n))));
      one(`${p.name} lungo ${name}`, u, "x", (n) => set(n, v)); one(`${p.name} di lato`, v, "y", (n) => set(u, n));
    }
    return out;
  }
  /** quanto è vincolato un elemento, in una riga */
  function sketchNote(l: MLink) {
    if (hasOutline(l)) return note(`Ha ${l.sketch!.refs?.length ? "il contorno di una parte" : "un contorno disegnato"} (${geometries(contourOf(doc, l)!.length)}): la forma si cambia solo nell'Editor.`);
    const n = l.sketch?.cons.length ? missing(shapeOf(doc, l.id)) : -1;
    return note(n < 0 ? "Senza quote né vincoli: si ridimensiona trascinandone i punti." : n ? `Vincolato in parte: ${n === 1 ? "manca 1 quota" : `mancano ${n} quote`}. Si può cambiare solo quello che è libero.` : "Vincolato del tutto: per modificarlo cambia o togli una quota nell'Editor.");
  }
  function programFields(p: Program, get: () => Program): Node[] {
    const time = (label: string, k: Exclude<keyof Program, "profile">, min: boolean) => field(label, p[k], "s", (n) => { get()[k] = n; }, (n) => (min ? n > 0 : n >= 0) && n <= 3600);
    return [time("Attesa", "delay", false), time("Andata", "out", true), time("Sosta", "hold", false), time("Ritorno", "back", true), time("Sosta finale", "rest", false),
      choice("Legge di moto", p.profile, PROFILES, (v) => { get().profile = v as Profile; }), note(`Ciclo di ${show(programTime(p))} s. Con l'attesa si mettono in sequenza più movimenti.`)];
  }
  /** un elemento che gira: le camme che porta, o l'asta */
  function bodyName(link: string, d = doc): string {
    const cams = d.cams.filter((c) => c.link === link).map((c) => c.name);
    return !cams.length ? nameOf(link, d) : isCamBody(d, linkOf(d, link)!) ? cams.join(", ") : `${nameOf(link, d)} con ${cams.join(", ")}`;
  }
  const bodies = (g: MLink[], d = doc) => g.map((l) => bodyName(l.id, d)).join(", ");
  /** elementi di un albero, da mettere in una frase */
  const onShaft = (id: string | undefined, d = doc): string => (id && linksOn(d, id).length ? bodies(linksOn(d, id), d) : `albero ${shaftOf(d, id)?.name ?? ""} vuoto`);
  /** che cosa muove un motore: tutti gli elementi calettati sul suo albero */
  const shaftName = (m: MMotor, d = doc): string => onShaft(m.shaft, d);
  const shaftList = (g: MMotor[]) => g.map((m) => shaftName(m) + (m.belt ? ` (con ${beltOf(doc, m.belt)?.name ?? "la trasmissione"})` : "")).join(", ");
  const turnText = (rpm: number) => `${show(Math.abs(rpm))} g/min ${rpm < 0 ? "orario" : "antiorario"}`;
  const motorText = (m: MMotor) => `${m.name}: ${m.law ? "a posizioni" : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : turnText(m.rpm)}, muove ${shaftList([m, ...motorMates(doc, m.id)])}`;
  /** dà ai motori il comando di `to` e dice che cosa è cambiato; false se non si può */
  function toMotor(ids: string[], to: string): boolean {
    const was = structuredClone(doc), find = (id: string, d = doc) => d.motors.find((x) => x.id === id)!;
    for (const id of ids) { const no = joinMotor(doc, id, to); if (no) { toast(no); return false; } }
    const moved = doc.motors.filter((m) => !m.belt && m.follow !== find(m.id, was).follow);
    if (!moved.length) return false;
    // con il verso opposto la legge resta quella scritta e il profilo si specchia
    const turned = doc.cams.filter((c, i) => moved.some((m) => c.link && linkOf(doc, c.link)!.shaft === m.shaft) && camDir(doc, c) !== camDir(was, was.cams[i]!)).map((c) => c.name);
    const other = moved.filter((m) => !sameCommand(find(m.id, was), m)), lead = leadOf(doc, moved[0]!)!;
    toast(`${listing(moved.map((m) => m.name!))} ${moved.length > 1 ? "seguono" : "segue"} ${lead.name}${other.length ? `. ${other.length > 1 ? "Cambiano" : "Cambia"} comando: ${other.map((m) => shaftName(m)).join(", ")}` : ""}${turned.length ? `. Verso invertito per ${turned.join(", ")}: il profilo si specchia, la legge resta` : ""}`);
    return true;
  }
  /** un comando solo per più motori: l'elenco dice il comando di ognuno, così si vede quale resta */
  function commonMotor(ms: MMotor[], text: string): Node[] {
    // un albero trascinato segue il motore della sua trasmissione
    const leads = [...new Set(ms.map((m) => { const r = rootMotor(doc, m); return leadOf(doc, r) ?? r; }))];
    if (leads.length < 2 || leads.some((m) => linkBar(doc, m))) return [];
    return [note(text), choice("Un solo comando", "", [["", "Scegli quale seguire"], ...leads.map((m): [string, string] => [m.id, motorText(m)])], (v) => v !== "" && toMotor(leads.map((m) => m.id).filter((id) => id !== v), v))];
  }
  /** motori sullo stesso asse di questo, anche se i centri sono solo sovrapposti */
  const coaxial = (m: MMotor, d = doc) => d.motors.filter((x) => dist(pointOf(d, x.pivot)!, pointOf(d, m.pivot)!) < 1e-6);
  /** un albero in un elenco: nome, elementi e motore, così si vede che cosa resta */
  const shaftText = (s: MShaft) => { const m = motorOn(doc, s.id), g = linksOn(doc, s.id); return `${s.name}, ${g.length ? `con ${bodies(g)}` : "vuoto"}${m ? ` e il motore ${m.name}` : ""}`; };
  /** caletta gli elementi sull'albero `to` e dice che cosa è cambiato; false se non si può */
  function keyTo(ids: string[], to: string): boolean {
    const was = structuredClone(doc);
    for (const id of ids) { const no = joinShaft(doc, id, to); if (no) { toast(no); return false; } }
    const g = linksOn(doc, to), motor = motorOn(doc, to), lost = was.motors.filter((m) => !doc.motors.some((x) => x.id === m.id));
    const turned = doc.cams.filter((c) => { const o = was.cams.find((x) => x.id === c.id); return o && motorAt(was, c.link) && camDir(doc, c) !== camDir(was, o); }).map((c) => c.name);
    toast(`Albero ${shaftOf(doc, to)!.name}: ${bodies(g)} ${g.length > 1 ? "girano insieme" : "gira con lui"}${motor ? `, con il motore ${motor.name}` : ""}${lost.length ? `. ${lost.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(lost.map((m) => m.name!))}: un albero ne ha uno solo` : ""}${turned.length ? `. Verso invertito per ${turned.join(", ")}: il profilo si specchia, la legge resta` : ""}`);
    return true;
  }
  function loosen(link: string) {
    const motor = motorAt(doc, link);
    splitShaft(doc, link);
    toast(`${bodyName(link).replace(/^./, (c) => c.toUpperCase())} ora è folle, sull'albero ${shaftOf(doc, linkOf(doc, link)!.shaft)!.name}${motor ? `: non lo muove più il motore ${motor.name}` : ""}`);
  }
  /** scelta di un albero solo per più elementi con lo stesso centro */
  function commonShaft(ids: Iterable<string>, text: string): Node[] {
    const all = [...new Set([...ids].flatMap((id) => shaftOf(doc, linkOf(doc, id)?.shaft ?? id) ?? []))], links = all.flatMap((s) => linksOn(doc, s.id));
    if (all.length < 2 || !links.length || !all.every((s) => coaxialShafts(doc, all[0]!.at).includes(s))) return [];
    return [note(text), choice("Un solo albero", "", [["", "Scegli quale resta"], ...all.map((s): [string, string] => [s.id, shaftText(s)])], (v) => v !== "" && keyTo(links.filter((l) => l.shaft !== v).map((l) => l.id), v))];
  }
  /** nome di un albero: uno già usato non caletta niente */
  const shaftNameField = (s: MShaft) => textField("Nome dell'albero", s.name, (v) => {
    if (renameShaft(doc, s.id, v)) return;
    toast(`L'albero ${v} c'è già. ${coaxialShafts(doc, s.at).some((x) => x.name.toLowerCase() === v.trim().toLowerCase()) ? "Per far girare insieme gli elementi sceglilo in «Calettato su»" : "Ha un altro centro: per lo stesso comando usa «Comando» nel pannello del motore"}`);
    return false;
  });
  function openShaft(id: string) { offKinds.delete("shaft"); look(); reveal([id]); setTool("select"); sel = new Set([id]); refresh(); }
  /** albero di un elemento che gira: nome, e su che cosa è calettato */
  function shaftFields(link: string, cam = ""): Node[] {
    const l = linkOf(doc, link)!, s = shaftOf(doc, l.shaft);
    if (!s) return [];
    const mates = linksOn(doc, s.id).filter((x) => x !== l), others = coaxialShafts(doc, s.at).filter((x) => x !== s);
    // una camma e la sua asta, o più camme, possono essere lo stesso corpo: girano insieme senza essere calettate a parte
    const same = [...(cam && !isCamBody(doc, l) ? [nameOf(link)] : []), ...doc.cams.filter((c) => c.link === link && c.id !== cam).map((c) => `camma ${c.name}`)];
    return [h3("Albero"), shaftNameField(s), ...(mates.length || others.length ? [choice("Calettato su", "", [["", mates.length ? `${s.name}, con ${bodies(mates)}` : same.length ? `Nessun altro: gira con ${listing(same)}` : "Niente: gira da solo"], ...others.map((x): [string, string] => [x.id, shaftText(x)]), ...(mates.length ? [["\n", "Niente: rendi folle"] as [string, string]] : [])], (v) => {
      if (v !== "\n") return v !== "" && keyTo([link], v);
      loosen(link);
    })] : []),
    ...(same.length ? [note(`Nello stesso corpo c'è ${listing(same)}: girano sempre insieme.`)] : []),
    ...(mates.length ? [note(`Calettato con ${bodies(mates)}: girano insieme e l'angolo tra loro è bloccato. Si cambia nel pannello dell'albero.`), button(`Apri l'albero ${s.name}…`, () => openShaft(s.id), "link")] : [])];
  }
  /** pannello di un albero: dove gira, che cosa porta e chi lo muove */
  function shaftPanel(s: MShaft): Node[] {
    const links = linksOn(doc, s.id), m = motorOn(doc, s.id), i = shaftInfos(doc).find((x) => x.id === s.id)!, p = pointOf(doc, s.at)!;
    const row = (text: string, open: string, more?: HTMLElement) => { const b = button("Apri", () => { reveal([open]); sel = new Set([open]); refresh(); }); b.setAttribute("aria-label", `Apri: ${text}`); return el("li", {}, el("span", { textContent: text }), ...(more ? [more] : []), b); };
    const free = coaxialShafts(doc, s.at).filter((x) => x !== s).flatMap((x) => linksOn(doc, x.id));
    return [h2(`Albero ${s.name}`), shaftNameField(s), table([["Moto", isLoose(doc, s.id) ? (isMoved(doc, s.id) ? "Folle: lo muove il meccanismo" : "Folle") : motionText(s.id)]]),
      h3("Collegamenti"), el("ul", { className: "joints" }, row(`Gira sul supporto ${p.name}`, p.id), ...links.map((l) => {
        const loose = links.length > 1 ? button("Rendi folle", () => edit(() => loosen(l.id))) : undefined;
        loose?.setAttribute("aria-label", `Rendi folle: ${bodyName(l.id)}`);
        return row(`Porta ${bodyName(l.id)}`, isCamBody(doc, l) ? doc.cams.find((c) => c.link === l.id)!.id : l.id, loose);
      }), ...i.belts.map((b) => row(`Porta una ruota di ${b.name}`, b.id)), ...i.rollers.map((b) => row(`Porta un rullo folle di ${b.name}`, b.id))),
      ...(isRoller(doc, s.id) ? [note(`È l'albero del rullo, e la trasmissione non lo muove. Se disegni un'asta o una camma dal supporto ${p.name}, o gli dai un motore, il rullo gira con lui. Per eliminarlo togli il centro ${p.name} dalla trasmissione.`)] : []),
      ...keyAngles(s),
      ...(links.length || i.rollers.length ? [] : [note(`Non porta niente. Un'asta o una camma disegnata dal supporto ${p.name} si caletta qui da sola.`)]),
      ...(free.length ? [choice("Caletta qui", "", [["", "Scegli un elemento"], ...free.map((l): [string, string] => [l.id, bodyName(l.id)])], (v) => v !== "" && keyTo([v], s.id))] : []),
      h3("Motore"), ...motorCheck(s.id, m, "Mosso da un motore"), ...(m ? motorFields(m) : []),
      // un albero con i suoi elementi se ne va con loro: qui si toglie solo quello vuoto
      ...(links.length || isRoller(doc, s.id) ? [] : [el("div", { className: "actions" }, button(taking(`Elimina albero ${s.name}`, () => removeItems(doc, new Set([s.id])), [s.id]), () => runCommand("delete"), "danger"))])];
  }
  /** nome del motore, e il motore di cui segue il comando */
  function motorLinks(m: MMotor): Node[] {
    const get = () => doc.motors.find((x) => x.id === m.id)!, lead = leadOf(doc, m), crew = followers(doc, m.id), belts = motorMates(doc, m.id);
    const leads = doc.motors.filter((x) => !x.belt && !x.follow && x !== m && !linkBar(doc, x));
    return [textField("Nome del motore", m.name!, (v) => {
      const used = motorNamed(doc, v);
      if (used && used.id !== m.id) { toast(`Il motore ${used.name} c'è già. Per dargli lo stesso comando scegli «Segue ${used.name}» in «Comando»`); return false; }
      get().name = v;
    }), ...(linkBar(doc, m) || !leads.length ? [] : [choice("Comando", lead?.id ?? "", [["", "Suo"], ...leads.map((x): [string, string] => [x.id, `Segue ${motorText(x)}`])], (v) => {
      if (v) return toMotor([m.id], v);
      splitMotor(doc, m.id);
      toast(`${m.name} non segue più ${lead!.name}: tiene il comando che aveva`);
    })]),
    ...(lead ? [check(`Gira al contrario di ${lead.name}`, !!m.rev, (v) => edit(() => { if (!!get().rev !== v) flipShaft(doc, get()); })), note(`Ha lo stesso comando di ${lead.name}, ma è un motore a parte con la sua coppia. Se cambi il comando qui, cambia anche ${lead.name}.`)] : []),
    ...(crew.length ? [note(`${crew.length > 1 ? "Lo seguono" : "Lo segue"} ${listing(crew.map((x) => x.name!))}: il comando vale anche per ${crew.length > 1 ? "loro" : "lui"}.`)] : []),
    ...(belts.length ? [note(`Trascina ${shaftList(belts)}.`)] : [])];
  }
  /** campi di un motore. Con `whole` si parla solo del comando, senza nome e collegamenti */
  function motorFields(m: MMotor, whole = false): Node[] {
    const get = () => doc.motors.find((x) => x.id === m.id)!;
    if (m.belt) return whole ? motorFields(rootMotor(doc, m), true) : drivenFields(m);
    if (motionOf(doc, m.id)) return derivedFields(m.id);
    if (!whole) return [...motorLinks(m), ...commandFields(m, get)];
    const g = [m, ...motorMates(doc, m.id)];
    return [...(g.length > 1 ? [note(`Muove ${shaftList(g)}.`)] : []), ...commandFields(m, get)];
  }
  /** motori del foglio: quelli che ne seguono un altro in una riga, perché il comando è scritto lì */
  const motorSections = (whole: boolean): Node[] => motorGroups(doc).flatMap((g) => {
    const m = g.find((x) => sees(x.id)), lead = m && leadOf(doc, m);
    if (!m || (whole && motionOf(doc, m.id))) return [];
    return [h3(driverName(doc, g[0]!.id)), ...(lead ? [note(`Segue ${lead.name}${m.rev ? ", al contrario" : ""}. Muove ${shaftList(g)}.`), ...(sim ? [] : [button(`Apri l'albero ${shaftOf(doc, m.shaft)!.name}…`, () => openShaft(m.shaft!), "link")])] : motorFields(m, whole || g.length > 1))];
  });
  /** moto di un albero mosso da una trasmissione: si cambia dal motore o dai diametri */
  function drivenFields(m: MMotor): Node[] {
    const b = beltOf(doc, m.belt!)!, r = rootMotor(doc, m), how = m.law ? `a posizioni, ${show(Math.abs(m.ratio!))} volte quelle del motore` : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : turnText(m.rpm);
    return [note(`Mosso dalla trasmissione ${b.name} con il motore ${r.name}, che è su ${shaftName(r)}: ${how}.`), button(`Apri la trasmissione ${b.name}…`, () => { sel = new Set([b.id]); refresh(); }, "link")];
  }
  /** casella «Mossa da un motore»: un albero trascinato non ne può avere uno suo */
  const motorCheck = (shaft: string | undefined, m: MMotor | undefined, label = "Mossa da un motore"): Node[] => (m?.belt || !shaft ? [] : [check(label, !!m, (v) => edit(() => { if (v) putMotor(shaft); else dropMotor(shaft); }))]);
  function commandFields(m: MMotor, get: () => MMotor): Node[] {
    const kind = choice("Moto", m.law ? "law" : m.swing ? "swing" : "turn", [["turn", "Rotazione continua"], ["swing", "Avanti e indietro"], ["law", "A posizioni"]], (v) => {
      const g = get();
      if (v === "law") { g.law = defaultSteps(60 * (Math.sign(g.rpm) || 1)); return; }
      delete g.law;
      if (v === "swing") g.swing = { angle: 60 * (Math.sign(g.rpm) || 1), program: defaultProgram() }; else { delete g.swing; g.rpm ||= 30; }
    });
    if (m.law) return [...sourceField(m.id), kind, ...stepTable(m.id, m.law, "°", () => get().law!, `motore in ${pointOf(doc, m.pivot)!.name}`)];
    if (m.swing) return [...sourceField(m.id), kind, field("Corsa", m.swing.angle, "°", (n) => { get().swing!.angle = n; }, (n) => n !== 0 && Math.abs(n) <= 3600), ...programFields(m.swing.program, () => get().swing!.program)];
    return [...sourceField(m.id), kind,
      field("Velocità", Math.abs(m.rpm), "g/min", (n) => { get().rpm = n * (Math.sign(m.rpm) || 1); }, (n) => n > 0 && n <= 100000),
      choice("Verso", m.rpm < 0 ? "cw" : "ccw", [["ccw", "Antiorario"], ["cw", "Orario"]], (v) => { get().rpm = Math.abs(m.rpm) * (v === "cw" ? -1 : 1); }),
    ];
  }

  /** un punto a telaio è un supporto, uno su guida fissa un corsoio */
  const pointTitle = (p: MPoint) => `${p.kind === "ground" ? "Supporto" : guideOf(doc, p.id)?.on.type === "ground" ? "Corsoio" : "Punto"} ${p.name}`;
  /** dove si legge una reazione: su un supporto, o in una cerniera tra elementi */
  const hingeName = (id: string) => { const p = pointOf(doc, id)!; return `${p.kind === "ground" ? "Supporto" : "Cerniera"} ${p.name}`; };
  /** nome di un elemento, diverso da quello degli altri dello stesso tipo. Un nome doppio non collega niente e confonde gli elenchi */
  const nameField = <T extends { id: string; name: string }>(list: T[], x: T) => textField("Nome", x.name, (v) => {
    const used = list.find((y) => y.id !== x.id && y.name.trim().toLowerCase() === v.trim().toLowerCase());
    if (used) { toast(`Il nome ${used.name} è già usato: scegline un altro`); return false; }
    list.find((y) => y.id === x.id)!.name = v;
  });
  function pointPanel(p: MPoint): Node[] {
    const get = () => pointOf(doc, p.id)!, g = guideOf(doc, p.id);
    // con gli elementi calettati gira tutto l'albero, come trascinando
    const shift = (to: Partial<Pt>) => { const was = structuredClone(doc); Object.assign(get(), to); turnKeyed(was, doc, new Set([p.id])); };
    const out: Node[] = [h2(pointTitle(p)), nameField(doc.points, p),
      ...(p.locked ? [table([["X", `${show(p.x)} mm`], ["Y", `${show(p.y)} mm`]])] : [field("X", p.x, "mm", (n) => shift({ x: n })), field("Y", p.y, "mm", (n) => shift({ y: n }))])];
    if (p.kind === "ground") out.push(check("Fisso: non si sposta sul foglio", !!p.locked, (v) => edit(() => { if (v) get().locked = true; else delete get().locked; }, true)));
    const away = (v: string, label: string): [string, string] => [v, p.kind === "ground" ? taking(label, () => setKind(p.id, v), [p.id]) : label];
    const kinds: [string, string][] = [away("free", "Mobile"), ["ground", "Cerniera a telaio"], away("guide", "Corsoio su guida fissa")];
    // guide possibili: ogni coppia di punti dei corpi che non contengono questo punto
    const slots: [string, string][] = doc.links.filter((l) => !l.points.includes(p.id)).flatMap((l) => corePoints(doc, l).flatMap((a, i, core) => core.slice(i + 1).map((b): [string, string] => [`${l.id}/${a}/${b}`, `Corsoio lungo ${pointOf(doc, a)!.name}–${pointOf(doc, b)!.name}`])));
    slots.unshift(...doc.slots.filter((k) => !linkOf(doc, k.link)!.points.includes(p.id)).map((k): [string, string] => [`slot:${k.id}`, `Perno nell'asola ${k.name}`]));
    const now = p.kind === "ground" ? "ground" : !g ? "free" : g.on.type === "ground" ? "guide" : g.on.type === "slot" ? `slot:${g.on.slot}` : `${g.on.link}/${g.on.a}/${g.on.b}`;
    if (g?.on.type === "link" && !slots.some(([v]) => v === now)) slots.push([now, `Corsoio lungo ${pointOf(doc, g.on.a)!.name}–${pointOf(doc, g.on.b)!.name}`]);
    out.push(choice("Vincolo", now, [...kinds, ...slots], (v) => {
      // la voce ne nomina solo alcuni: se sono di più si elencano tutti prima
      const lost = p.kind === "ground" && v !== now ? losses(() => setKind(p.id, v), [p.id]) : [];
      if (lost.length > 3) { askLoss(`Togliendo il supporto ${p.name}`, lost, () => { meant = true; edit(() => setKind(p.id, v)); }); return false; }
      setKind(p.id, v);
    }));
    if (g?.on.type === "ground") {
      const on = g.on;
      if (!linksAt(doc, p.id).length && !doc.cylinders.some((c) => c.a === p.id || c.b === p.id)) out.push(note("La guida c'è, ma il corsoio è vuoto: disegna un'asta o un cilindro fino a qui."));
      out.push(field("Direzione guida", on.angle, "°", (n) => { const x = guideOf(doc, p.id)!; if (x.on.type === "ground") x.on.angle = n; }));
    }
    if (p.kind !== "ground") out.push(check("Mostra traiettoria e grafico", p.trace, (v) => edit(() => { get().trace = v; })));
    out.push(...(p.kind === "ground" ? shaftCards(p) : []), ...jointList(p.id));
    const own = doc.motors.filter((x) => x.pivot === p.id);
    if (p.kind === "ground") out.push(button(shaftsAt(doc, p.id).length ? "Aggiungi un altro albero" : "Aggiungi un albero", () => edit(() => { sel = new Set([addShaft(doc, p.id, true).id]); offKinds.delete("shaft"); }), "link"), ...commonShaft(shaftsAt(doc, p.id).filter((s) => linksOn(doc, s.id).length).map((s) => s.id), "Gli elementi incernierati qui girano ognuno per conto suo. Per calettarli scegli un albero solo."));
    // con più alberi i campi del motore stanno nel pannello del suo albero
    if (shaftsAt(doc, p.id).length === 1) for (const m of own) out.push(h3(`${m.belt ? "Moto" : "Motore"} di ${shaftName(m)}`), ...motorFields(m));
    if (g?.on.type === "ground") {
      const s = slideAt(doc, p.id);
      out.push(...(s ? [h3(`Attuatore ${s.name}`), ...slideFields(s.id)] : []), ...motionFields({ type: "slide", point: p.id }));
      if (!s) out.splice(-1, 0, button("Muovi con un attuatore lineare", () => edit(() => { addSlide(doc, p.id); }), "link"));
    }
    if (p.kind === "free" && !g && (sourceIds(doc).length > 1 || doc.motions.some((m) => m.on.type === "path" && m.on.point === p.id))) out.push(...motionFields({ type: "path", point: p.id }));
    const l = loadOf(doc, p.id) ?? { fx: 0, fy: 0, resist: 0, mass: 0 };
    if (p.kind !== "ground") out.push(h3("Carichi"),
      field("Forza X", l.fx, "N", (n) => setLoad(doc, p.id, { fx: n })), field("Forza Y", l.fy, "N", (n) => setLoad(doc, p.id, { fy: n })),
      field("Resistenza", l.resist, "N", (n) => setLoad(doc, p.id, { resist: n }), (n) => n >= 0), field("Massa", l.mass, "kg", (n) => setLoad(doc, p.id, { mass: n }), (n) => n >= 0),
      note("La resistenza si oppone sempre al moto del punto."));
    if (linksAt(doc, p.id).length || cylindersAt(doc, p.id).length) out.push(...ownFriction(p.id));
    // tolto il punto, un'asta con due soli punti e un cilindro non esistono più: il pulsante lo dice
    const lost = [...doc.links.filter((x) => x.points.includes(p.id) && x.points.length < 3 && !isCamBody(doc, x)).map((x) => linkTitle(x).replace(/^./, (c) => c.toLowerCase())), ...doc.cylinders.filter((c) => c.a === p.id || c.b === p.id).map((c) => `cilindro ${c.name}`), ...springsAt(doc, p.id).map((r) => `${springNoun(r)} ${r.name}`), ...torsionsAt(doc, p.id).map((t) => `molla ${t.name}`), ...doc.cams.filter((c) => c.point === p.id || c.pivot === p.id).map((c) => `camma ${c.name}`), ...doc.motors.filter((m) => m.pivot === p.id && !m.belt).map((m) => `motore ${m.name}`)];
    out.push(el("div", { className: "actions" },
      button(`Elimina ${pointTitle(p).split(" ")[0]!.toLowerCase()}${lost.length === 1 ? ` e ${lost[0]}` : lost.length ? ` e ${lost.length} elementi collegati` : ""}`, () => {
        const drop = () => removeItems(doc, new Set([p.id])), all = losses(drop, [p.id, ...doc.guides.filter((x) => x.point === p.id).map((x) => x.id)]), go = () => { meant = true; edit(drop); };
        if (lost.length > 1) askLoss(`Eliminando ${pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, all, go); else edit(drop);
      }, "danger")));
    return out;
  }
  const nameOf = (id: string, d = doc): string => { const l = linkOf(d, id); return l && isCamBody(d, l) ? nameOf(d.cams.find((c) => c.link === id)!.id, d) : l ? linkTitle(l, d).replace(/^./, (c) => c.toLowerCase()) : cylinderOf(d, id) ? `cilindro ${cylinderOf(d, id)!.name}` : springOf(d, id) ? `${springNoun(springOf(d, id)!)} ${springOf(d, id)!.name}` : torsionOf(d, id) ? `molla ${torsionOf(d, id)!.name}` : beltOf(d, id) ? `trasmissione ${beltOf(d, id)!.name}` : `camma ${camOf(d, id)!.name}`; };
  /** catena del moto in una riga. I giri sono quelli dati per ogni giro ricevuto, con il meno se il verso si inverte */
  const chainText = (steps: ChainStep[]) => steps.map((s) => (s.type === "belt" ? `${s.name} (×${show(s.ratio)})` : s.name)).join(" → ");
  /** chi muove un albero, in una riga */
  const motionText = (shaft: string) => { const s = chainTo(doc, shaft); return s.length === 1 ? "Senza motore" : s.length === 2 && s[0]!.type === "mech" ? "Lo muove il meccanismo" : chainText(s); };
  /** albero e trasmissioni legati a un elemento: qui si leggono, si cambiano dal loro pannello */
  function linkedShafts(id: string): { text: string; open?: string; label?: string }[] {
    const l = linkOf(doc, id) ?? (camOf(doc, id) && !camOf(doc, id)!.linear ? linkOf(doc, camOf(doc, id)!.link) : undefined);
    const kind = (b: MBelt) => (b.module ? "ingranaggi" : "trasmissione");
    return shaftInfos(doc).filter((s) => l && s.links.includes(l)).flatMap((s) => [{ open: s.id, label: `albero ${s.name}`, text: `Albero ${s.name}${isLoose(doc, s.id) ? ", folle" : ""}${s.links.length > 1 ? `, con ${bodies(s.links.filter((x) => x !== l))}` : ""}${chainTo(doc, s.id).length > 2 || s.motor ? `. Moto: ${motionText(s.id)}` : ""}` },
      ...s.belts.map((b) => ({ text: `Albero ${s.name} in ${kind(b)} ${b.name}, con ${listing(b.wheels.filter((w) => w.point !== s.at).map((w) => pointOf(doc, w.point)!.name))}`, open: b.id, label: `${kind(b)} ${b.name}` }))]);
  }
  /** angolo di un elemento calettato rispetto al primo del suo albero. Una camma lo ha nella fase */
  function keyAngles(s: MShaft): Node[] {
    const [a, ...rest] = linksOn(doc, s.id).filter((l) => !isCamBody(doc, l));
    if (!a || !rest.length) return [];
    return [...rest.map((l) => field(`Angolo di ${bodyName(l.id)}`, linkAngle(doc, a.id, l.id), "°", (n) => place(withPose(doc, { type: "angle", a: a.id, b: l.id }, n), `l'angolo ${show(n)}°`), (n) => Math.abs(n) <= 360, `Angolo di ${bodyName(l.id)}`)),
      note(`Misurato da ${bodyName(a.id)}, in senso antiorario. È bloccato: trascinando un elemento gira tutto l'albero, e qui se ne cambia uno solo.`)];
  }
  /** alberi di un supporto, ognuno con quello che porta: motore, elementi calettati, ruote */
  function shaftCards(p: MPoint): Node[] {
    const infos = shaftInfos(doc).filter((s) => s.at === p.id);
    const open = (id: string, label: string) => { const b = button("Apri", () => (shaftOf(doc, id) ? openShaft(id) : (reveal([id]), sel = new Set([id]), refresh()))); b.setAttribute("aria-label", `Apri: ${label}`); return b; };
    return infos.flatMap((s) => {
      const item = (text: string, ...more: Node[]) => el("li", {}, el("span", { textContent: text }), ...more);
      const own = s.motor && !s.motor.belt ? s.motor : undefined;
      const drive = own && jointsOf(doc, p.id).find((x) => x.type === "motor" && x.motor === own.id);
      const rows = [...(own ? [item(`Motore ${motorText(own).split(",")[0]}`, ...(drive ? [unhook(drive, `motore ${own.name}`)] : []))] : []),
        ...s.links.map((l) => {
          const cam = isCamBody(doc, l) ? doc.cams.find((c) => c.link === l.id) : undefined, name = nameOf(l.id).replace(/^./, (c) => c.toUpperCase()), j = jointsOf(doc, p.id).find((x) => x.type === "hinge" && x.element === l.id);
          const also = j && !cam ? jointLoss(j) : [];
          return item(also.length ? `${name} (scollegarlo toglie ${listing(also)})` : name, open(cam?.id ?? l.id, bodyName(l.id)), ...(j && !cam ? [unhook(j, name)] : []));
        }),
        ...[...s.belts, ...s.rollers].map((b) => { const w = b.wheels.find((x) => x.point === p.id && x.shaft === s.id), t = `${w?.idle ? "Rullo folle" : "Ruota"} di ${b.name}${w ? `, Ø ${show(w.d)}` : ""}`; return item(t, open(b.id, `trasmissione ${b.name}`)); })];
      const head = el("h3", { className: "shaft-head" }, el("span", {}, `Albero ${s.name}`, " ", el("i", { textContent: shaftMotion(s.id) })), open(s.id, `albero ${s.name}`));
      return [head, ...(rows.length ? [el("ul", { className: "joints" }, ...rows)] : [note("Vuoto: un'asta o una camma disegnata da qui ci va da sola.")])];
    });
  }
  /** collegamenti dell'elemento scelto, ognuno con il pulsante per toglierlo. Le misure non cambiano, quindi vale anche per gli elementi vincolati */
  function jointList(id: string): Node[] {
    const list = jointsOf(doc, id), hold = (at: string) => {
      const g = guideOf(doc, at), on = g?.on;
      return pointOf(doc, at)!.kind === "ground" ? "a telaio" : !on ? "" : on.type === "ground" ? "su guida fissa" : on.type === "slot" ? `nell'asola ${slotOf(doc, on.slot)!.name}` : `lungo ${nameOf(on.link)}`;
    };
    const cams = doc.cams.filter((c) => c.pivot === id || c.point === id || c.link === id || (linkOf(doc, id)?.points.includes(c.point) && !isCamBody(doc, linkOf(doc, id)!)));
    // su un supporto alberi ed elementi sono già divisi negli elenchi degli alberi
    const onFrame = pointOf(doc, id)?.kind === "ground", links = linkedShafts(id), gone = new Set(onFrame ? linksOnPoint(id) : []);
    if (!list.length && !cams.length && !links.length) return [];
    const rows = list.filter((j) => !(onFrame && (j.type === "motor" || (j.type === "hinge" && gone.has(j.element))))).map((j) => {
      const name = pointOf(doc, j.at)!.name, here = j.at === id;
      const text = j.type === "motor" ? `Motore ${doc.motors.find((m) => m.id === j.motor)!.name} su ${shaftName(doc.motors.find((m) => m.id === j.motor)!)}` : j.type === "hold" ? (here ? hold(j.at).replace(/^./, (c) => c.toUpperCase()) : `${name} scorre ${hold(j.at)}`)
        : here ? nameOf(j.element).replace(/^./, (c) => c.toUpperCase()) : `${name}: ${[hold(j.at), j.others.length ? `con ${j.others.map((x) => nameOf(x)).join(", ")}` : ""].filter(Boolean).join(", ")}`;
      const also = jointLoss(j), b = unhook(j, text, `${name} non è più ${hold(j.at)}`, here);
      const row = el("li", {}, el("span", { textContent: also.length ? `${text} (toglie ${listing(also)})` : text }), b), show = (on: boolean) => () => { spot = on ? j : null; render(); };
      row.onmouseenter = show(true); row.onmouseleave = show(false);
      b.onfocus = show(true); b.onblur = show(false);
      return row;
    });
    // la camma non si scollega da qui: la riga la apre
    for (const c of cams) if (!(onFrame && gone.has(c.link))) {
      const text = `Camma ${c.name}: ${c.link === id || c.pivot === id ? "muove" : "mosso in"} ${pointOf(doc, c.point)!.name}`, b = button("Apri", () => { sel = new Set([c.id]); refresh(); });
      b.setAttribute("aria-label", `Apri: camma ${c.name}`);
      rows.push(el("li", {}, el("span", { textContent: text }), b));
    }
    for (const { text, open, label } of links) {
      const b = open ? button("Apri", () => { if (shaftOf(doc, open)) openShaft(open); else { sel = new Set([open]); refresh(); } }) : null;
      b?.setAttribute("aria-label", `Apri: ${label}`);
      rows.push(el("li", {}, el("span", { textContent: text }), ...(b ? [b] : [])));
    }
    return rows.length ? [h3("Collegamenti"), el("ul", { className: "joints" }, ...rows)] : [];
  }
  const linksOnPoint = (p: string) => doc.links.filter((l) => shaftOf(doc, l.shaft)?.at === p).map((l) => l.id);
  const jointLoss = (j: Joint) => losses(() => { disconnect(doc, j); }, j.type === "motor" ? [j.motor] : [j.at, ...doc.guides.filter((g) => g.point === j.at).map((g) => g.id)]);
  /** pulsante che toglie un collegamento e dice che cosa è successo */
  function unhook(j: Joint, text: string, off = "", here = true): HTMLButtonElement {
    const b = button(j.type === "hinge" ? "Scollega" : "Togli", () => {
      const what = j.type === "motor" ? "Motore tolto" : j.type === "hold" ? off : `${nameOf(j.element).replace(/^./, (c) => c.toUpperCase())}: scollegato il punto ${pointOf(doc, j.at)!.name}`;
      const had = doc.cams.map((c) => c.name);
      edit(() => { const free = disconnect(doc, j); if (here && free) sel = new Set([free]); }, true);
      toast(`${j.type === "hinge" ? `${what}. Resta dov'è finché non lo trascini` : what}${lostCams(had)}`);
    });
    b.setAttribute("aria-label", `${b.textContent}: ${text}`);
    return b;
  }
  /** quali delle camme di prima non ci sono più, da aggiungere a un messaggio */
  function lostCams(had: string[]): string {
    const gone = had.filter((n) => !doc.cams.some((c) => c.name === n));
    return !gone.length ? "" : gone.length > 1 ? `. Eliminate anche le camme ${gone.join(", ")}` : `. Eliminata anche la camma ${gone[0]}`;
  }
  /** Canc: da un punto toglie prima la cerniera a telaio o la guida, poi separa le aste che unisce; alla fine elimina */
  function removeSelection() {
    const axles = [...sel].flatMap((id) => shaftOf(doc, id) ?? []), full = axles.find((s) => linksOn(doc, s.id).length);
    const roller = axles.find((s) => isRoller(doc, s.id));
    if (roller && axles.length === sel.size) { toast(`L'albero ${roller.name} porta il rullo di una trasmissione: togli il centro ${pointOf(doc, roller.at)!.name} dalla trasmissione`); return; }
    if (full && axles.length === sel.size) { toast(`L'albero ${full.name} porta ${onShaft(full.id)}: elimina prima questi elementi, o rendili folli`); return; }
    const held = heldPoints(doc, sel);
    if (!held.length) {
      // un punto che serve anche a un elemento nascosto resta: eliminarlo toglierebbe pure quello
      const used = usedPoints(doc);
      if (seen && [...sel].some((id) => !used.has(id))) { const ids = new Set([...sel].filter((id) => !used.has(id) || ownersOf(doc, id).every((e) => sees(e.id)))); edit(() => removeItems(doc, ids)); return; }
      const shared = sharedPoints(doc, sel), many = shared.length > 1;
      if (!shared.length) { edit(() => removeItems(doc, sel)); return; }
      edit(() => { for (const id of shared) splitAll(doc, id); }, true);
      toast(`${many ? "Separati gli elementi uniti nei punti scelti" : `Separati gli elementi uniti in ${pointOf(doc, shared[0]!)!.name}`}. Premi ancora Canc per eliminare ${many ? "i punti" : "il punto"}`);
      return;
    }
    const still = held.find((p) => p.locked);
    if (still) { toast(`La cerniera ${still.name} ha il vincolo Fisso: toglilo prima dal suo pannello`); return; }
    const [p] = held;
    // quello che va via si elenca prima: un secondo Canc conferma
    const free = () => freePoints(doc, new Set(held.map((x) => x.id))), lost = losses(free, [...sel, ...doc.guides.filter((g) => sel.has(g.point)).map((g) => g.id)]), key = [...sel].join();
    if (lost.length && asked !== key) {
      askLoss(held.length > 1 ? "Togliendo i vincoli dai punti scelti" : p!.kind === "ground" ? `Togliendo il supporto ${p!.name}` : `Togliendo la guida di ${p!.name}`, lost, removeSelection, "Canc");
      asked = key;
      return;
    }
    const what = held.length > 1 ? "Tolti i vincoli dai punti scelti" : p!.kind === "ground" ? `Tolta la cerniera a telaio da ${p!.name}` : `${p!.name} non scorre più sulla guida`;
    const cams = doc.cams.map((c) => c.name);
    meant = lost.length > 0;
    edit(free);
    const also = lost.length ? "" : lostCams(cams);
    if (!held.some((x) => pointOf(doc, x.id))) { toast(what + also); return; }
    toast(`${what}${also}. Premi ancora Canc per eliminare ${held.length > 1 ? "i punti" : "il punto"}`);
  }
  /** elenca tutto quello che va via, accanto al punto scelto; `go` lo toglie */
  function askLoss(title: string, lost: string[], go: () => void, key?: string) {
    const p = doc.points.find((x) => sel.has(x.id)), box = canvas.getBoundingClientRect(), at = p ? { x: box.left + view.x + p.x * view.k, y: box.top + view.y - p.y * view.k } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    openMenu(at.x + 16, at.y + 16, `${title} ${lost.length > 1 ? "vanno" : "va"} via anche: ${lost.join(", ")}`, [[{ label: "Togli tutto", icon: ICON.delete, ...(key ? { key } : {}), danger: true, run: () => { asked = [...sel].join(); go(); } }, { label: "Lascia com'è", run: () => { asked = ""; } }]]);
  }
  function setKind(id: string, v: string) {
    const p = pointOf(doc, id)!;
    doc.guides = doc.guides.filter((g) => g.point !== id);
    p.kind = v === "ground" ? "ground" : "free";
    if (p.kind !== "ground") delete p.locked;
    if (v.startsWith("slot:")) {
      const k = slotOf(doc, v.slice(5))!;
      putInSlot(doc, id, k.id);
      Object.assign(p, nearestInSlot(pathOfSlot(k), p));
    }
    // su una linea dello scheletro la guida ne prende la direzione
    if (v === "guide") addGroundGuide(doc, id, (doc.skeleton && !doc.skeletonOff && lineAngleAt(doc.skeleton, pointOf(doc, id)!)) || 0);
    if (v.includes("/")) { const [link, a, b] = v.split("/") as [string, string, string]; doc.guides.push({ id: newId(doc, "g"), point: id, on: { type: "link", link, a, b } }); }
    prune(doc);
  }
  // --- movimenti voluti e attuatori ---------------------------------------------------------
  /** tratti di un movimento a posizioni: secondi, posizione a fine tratto, legge di moto. `choose` prende la posizione dal foglio */
  function stepTable(id: string, law: MotionStep[], unit: "mm" | "°", get: () => MotionStep[], what: string, choose?: (i: number) => void, cam = false, path?: MMotion): Node[] {
    const T = lawTime(law), rules = path ? targetLaw(path) : [(t: number) => runLaw(law, t)], curves = rules.map((f) => Array.from({ length: 241 }, (_, i) => f((i / 240) * T * 0.999999).s)), pts = curves.flat(), hi = Math.max(1e-9, ...pts), lo = Math.min(0, ...pts), y = (v: number) => (76 - ((v - lo) / (hi - lo)) * 72).toFixed(2);
    let sum = 0;
    const edges = law.slice(0, -1).map((s) => { sum += s.time; const x = ((sum / T) * 360).toFixed(2); return `<line class="edge" x1="${x}" x2="${x}" y1="0" y2="80"/>`; }).join(""), chart = el("div");
    chart.innerHTML = `<svg class="cam-chart" viewBox="0 0 360 80" preserveAspectRatio="none" role="img" aria-label="Posizione nel tempo">${edges}<line class="edge" x1="0" x2="360" y1="${y(0)}" y2="${y(0)}"/>${curves.map((c, k) => `<path class="curve${k ? " second" : ""}" d="${c.map((v, i) => `${i ? "L" : "M"}${i * 1.5} ${y(v)}`).join("")}"/>`).join("")}</svg>`;
    const grid = el("div", { className: `cam-law${path ? ` path${path.smooth ? " smooth" : ""}` : choose ? " steps" : ""}` }, ...["", cam ? "Gradi" : "Tempo s", ...(path ? ["X mm", "Y mm"] : [`Fino a ${unit}`]), ...(path?.smooth ? [] : ["Legge"]), ...(choose ? [""] : []), ""].map((t) => el("span", { textContent: t, className: t === "X mm" ? "first" : t === "Y mm" ? "second" : "" })));
    const cell = (value: number, name: string, test: (v: number) => boolean, apply: (v: number) => void, step = 1) => {
      const i = el("input", { type: "text", inputMode: "decimal", value: show(value) });
      i.setAttribute("aria-label", name);
      i.onchange = () => { const v = parseNum(i.value); if (!Number.isFinite(v) || !test(v)) { i.classList.add("invalid"); toast("Valore non valido"); return; } edit(() => apply(v)); };
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
      return withSteps(i, { step, exact: value, test, limit: atLimit });
    };
    law.forEach((s, i) => {
      const still = s.to === (i ? law[i - 1]!.to : 0) && (s.y ?? 0) === (i ? law[i - 1]!.y ?? 0 : 0), blend = !path?.smooth && isBlend(law, i, "time"), kind = el("select", {}, ...(still || blend ? [el("option", { value: s.profile, textContent: still ? "Sosta" : "Raccordo" })] : PROFILES.map(([v, t]) => el("option", { value: v, textContent: t }))));
      kind.value = s.profile; kind.disabled = still || blend;
      kind.setAttribute("aria-label", `Legge del tratto ${i + 1}: ${what}`);
      kind.onchange = () => edit(() => { setProfile(get()[i]!, kind.value as Profile, !!path); });
      const rm = button("×", () => edit(() => { const l = get(), [x] = l.splice(i, 1) as [MotionStep]; if (cam) l[Math.max(0, i - 1)]!.time += x.time; })), aim = choose && button("⌖", () => choose(i), pick?.step === i ? "on" : "");
      rm.title = "Togli il tratto"; rm.setAttribute("aria-label", `Togli il tratto ${i + 1}: ${what}`); rm.disabled = law.length < 2;
      if (aim) { aim.title = "Prendi la posizione dal foglio"; aim.setAttribute("aria-label", `Prendi dal foglio la posizione del tratto ${i + 1}`); }
      grid.append(el("span", { textContent: String(i + 1) }), cam ? cell((s.time / T) * 360, `Gradi del tratto ${i + 1}: ${what}`, (v) => v > 0 && v < ((s.time + law[(i + 1) % law.length]!.time) / T) * 360 - 1e-6, (v) => {
          // il giro resta di 360°: i gradi si prendono dal tratto successivo
          const l = get(), next = l[(i + 1) % l.length]!, t = (v * T) / 360;
          next.time += s.time - t; l[i]!.time = t;
        }) : cell(s.time, `Tempo del tratto ${i + 1}: ${what}`, (v) => v > 0 && v <= 3600, (v) => { get()[i]!.time = v; }, stepOf("s")),
        cell(s.to, `${path ? "X" : "Posizione"} a fine tratto ${i + 1}: ${what}`, () => true, (v) => { get()[i]!.to = v; }),
        ...(path ? [cell(s.y ?? 0, `Y a fine tratto ${i + 1}: ${what}`, () => true, (v) => { get()[i]!.y = v; })] : []), ...(path?.smooth ? [] : [kind]), ...(aim ? [aim] : []), rm);
    });
    const add = button("Aggiungi tratto", () => edit(() => {
      // a metà strada del movimento più lungo
      const l = get(), from = (i: number) => (i ? l[i - 1]!.to : 0), up = (i: number) => (i ? l[i - 1]!.y ?? 0 : 0), run = (j: number) => Math.hypot(l[j]!.to - from(j), (l[j]!.y ?? 0) - up(j)), i = l.reduce((b, _s, j) => (run(j) > run(b) ? j : b), 0), s = l[i]!;
      s.time /= 2;
      l.splice(i, 0, { ...s, to: tidy((from(i) + s.to) / 2), ...(path ? { y: tidy((up(i) + (s.y ?? 0)) / 2) } : {}) });
    }));
    add.disabled = law.length >= 36;
    return [chart.firstElementChild!, lawsButton(id), grid, el("div", { className: "actions" }, add), ...(path?.smooth ? [] : constFields(law, "time", { unit, rate: cam ? wantedRate(id, T) : 1, per: "s", keep: cam, path: !!path, change: (fn) => changeLaw(id, fn, cam) })), note(`${cam ? "Un giro della camma, 360°: allungando un tratto si accorcia il successivo. La durata la dà il motore" : `Ciclo di ${show(T)} s`}. Le posizioni si misurano da quella disegnata, che è la partenza: l'ultima deve essere ${path ? "0, 0" : "0"}${unit === "°" ? " o un numero intero di giri" : ""}. ${path?.smooth ? "Il punto passa per le posizioni senza fermarsi, quindi non ci sono soste." : "Un tratto che lascia uguale la posizione è una sosta."}`)];
  }
  /** quanti secondi di legge passano in un secondo vero: un movimento ricavato da una camma dura un giro */
  function wantedRate(id: string, T: number): number {
    const c = camOf(doc, doc.motions.find((m) => m.id === id)?.driver ?? ""), t = c && camPeriod(doc, c);
    return t ? T / t : 1;
  }
  /** velocità e raccordi dei tratti a velocità costante, e avvisi della legge */
  function constFields(law: LawStep[], mode: LawMode, o: { unit: "mm" | "°"; rate: number; per: string; keep: boolean; path: boolean; change: (fn: (d: Draft) => unknown) => boolean }): Node[] {
    const out: Node[] = [], unit = `${o.unit}/${o.per}`, v = (x: number) => `${show(x * o.rate, 2)} ${unit}`, near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 0.002;
    law.forEach((s, i) => {
      if (!isConst(law, i, mode)) return;
      const inside = innerSides(law, i, mode), ways: [SpeedBy, string][] = [["span", "La durata del tratto"], ...(inside.length ? [["ease", "I raccordi interni"] as [SpeedBy, string]] : []), ["to", o.path ? "La posizione di arrivo" : "L'arrivo del tratto"]], by = ways.some(([w]) => w === speedBy) ? speedBy : "span";
      out.push(el("h3", { textContent: `Tratto ${i + 1}, velocità costante` }), field("Velocità costante", constSpeed(law, i, mode) * o.rate, unit, (n) => {
        const V = n / o.rate, [lo, hi] = speedRange(law, i, mode);
        if (by === "ease" && (V < lo * 0.998 || V > hi * 1.002)) { toast(`Con questa durata e questa corsa si può andare da ${v(lo)} a ${v(hi)}. Per un altro valore cambia la durata o l'arrivo`); return false; }
        if (by === "to" && liftGroup(law, i, mode).some((j) => j < 0 || isLocked(law, j, mode))) { toast("L'arrivo di questo tratto è la partenza del ciclo e non si sposta: cambia la durata"); return false; }
        let got = V;
        if (!o.change((d) => { got = setSpeed(d, i, V, by); })) return false;
        if (!near(got, V)) toast(by === "to" ? `L'alzata non può scendere sotto zero: si arriva a ${v(got)}` : `Il tratto accanto non ha abbastanza spazio: si arriva a ${v(got)}`);
      }, (n) => n > 0, `Velocità costante del tratto ${i + 1}`));
      out.push(choice("Per ottenerla cambia", by, ways, (w) => { speedBy = w as SpeedBy; refresh(); }, (fn) => { fn(); }));
      out.push(choice("Raccordi", s.join ? "join" : "own", [["join", "Nei tratti accanto"], ["own", "Dentro il tratto"]], (w) => o.change((d) => {
        // la velocità scritta resta quella: cambia la durata
        const V = constSpeed(d.law, i, d.mode), x = d.law[i]!;
        if (w === "join") x.join = true; else { delete x.join; x.ease ??= 0.15; }
        setSpeed(d, i, V, "span");
      })));
      if (inside.length) out.push(field("Raccordo interno", (s.ease ?? 0) * 100, "%", (n) => o.change((d) => { d.law[i]!.ease = n / 100; }), (n) => n >= 0 && n <= 50, `Raccordo interno del tratto ${i + 1}`));
      if (s.join && inside.length) out.push(note(`${inside.length > 1 ? "Prima e dopo" : inside[0]! < 0 ? "Prima" : "Dopo"} non c'è un tratto che possa fare da raccordo: una sosta deve restare ferma. Lì il raccordo sta dentro il tratto.`));
      if (inside.length && !s.ease) out.push(el("p", { className: "limit-note", textContent: "Senza raccordo la velocità cambia di colpo: c'è un urto." }));
      const more = [...(canFit(law, i, mode) ? [button("Adatta i tratti accanto", () => edit(() => o.change((d) => fitBlends(d, i))))] : []), ...(inside.length ? [button("Separa i raccordi in tratti", () => edit(() => o.change((d) => detach(d, i))))] : [])];
      if (more.length) out.push(el("div", { className: "actions" }, ...more));
    });
    for (const t of troubles(law, mode, o.path)) out.push(el("p", { className: "limit-note", textContent: t.kind === "jump" ? `Tra i tratti ${t.step + 1} e ${t.next + 1} la velocità salta di ${v(t.by)}: metti un tratto in mezzo.`
      : t.kind === "bend" ? `Il tratto ${t.step + 1} fa da raccordo: il percorso si piega e si scosta dalla retta di ${fmt(t.by, 1)} mm.` : `Il tratto ${t.step + 1} fa da raccordo e va oltre le posizioni scritte di ${fmt(t.by, 2)} ${o.unit}. Accorcialo o dagli più corsa.` }));
    return out;
  }
  /** da che cosa dipende un azionamento: dalla sua legge o da un movimento voluto. La scelta compare quando c'è un movimento */
  function sourceField(id: string): Node[] {
    // un motore che ne segue un altro, o è seguito, non si ricava da un movimento
    if (!doc.motions.length || isTied(doc, id)) return [];
    return [choice("Comandato da", motionOf(doc, id)?.id ?? "", [["", "Legge propria"], ...doc.motions.map((m): [string, string] => [m.id, `Movimento voluto di ${targetName(doc, m.on)}`])], (v) => {
      releaseDriver(doc, id);
      const m = doc.motions.find((x) => x.id === v);
      // una traiettoria ne vuole due: si riempie il posto libero
      if (m) { if (m.on.type === "path" && m.driver) m.second = id; else m.driver = id; }
    })];
  }
  let fixCache: { c: Cycle | null; r: Map<string, Fixed | string> } = { c: null, r: new Map() };
  /** legge propria più vicina a quella ricavata: si calcola una volta per ciclo */
  function fixedOf(m: MMotion): Fixed | string {
    if (fixCache.c !== cycle) fixCache = { c: cycle, r: new Map() };
    if (!fixCache.r.has(m.id)) fixCache.r.set(m.id, fixDrive(doc, cycle!, m.id));
    return fixCache.r.get(m.id)!;
  }
  /** corsa e massimi di un azionamento nel ciclo */
  function driveRows(d: DriveSeries): [string, string][] {
    const c = cycle!, u = d.type === "motor" ? "°" : " mm", p = extremes(d.pos), v = extremes(d.vel.map(Math.abs)), a = extremes(d.acc.map(Math.abs)), wild = c.limits || c.stop !== null;
    return [["Corsa", `${fmt(p.max - p.min, 2)}${u}`], ["Posizioni", `${fmt(p.min, 2)} … ${fmt(p.max, 2)}${u}`], ...(wild ? [] : [
      ["Velocità massima", `${d.type === "motor" ? `${fmt(v.max / 6, 1)} g/min` : `${fmt(v.max, 1)} mm/s`} ${when(doc, c, v.iMax)}`],
      ["Accelerazione massima", `${d.type === "motor" ? `${fmt((a.max * Math.PI) / 180, 1)} rad/s²` : `${fmt(a.max / 1000, 2)} m/s²`} ${when(doc, c, a.iMax)}`]] as [string, string][])];
  }
  /** pannello di un azionamento ricavato: che cosa deve fare, e la legge semplice che gli somiglia di più */
  function derivedFields(id: string): Node[] {
    const k = camOf(doc, id);
    if (k) {
      const m = camMotion(doc, k), r = m && camReport(k, m);
      return [...sourceField(id), ...(m && r ? [table([["Raggio base", `${show(m.base, 2)} mm`], ["Alzata", liftText(k, m)], ["Angolo di pressione", `${fmt(r.press, 1)}°`]])] : [note("La camma non si può ricavare: il motivo è negli avvisi in alto.")]), button("Apri la camma…", () => { sel = new Set([id]); refresh(); }, "link")];
    }
    const m = motionOf(doc, id)!, y = cylinderOf(doc, id), air = !!y && !y.axis, out: Node[] = sourceField(id), name = targetName(doc, m.on), unit = m.on.type === "turn" ? "°" : " mm";
    if (!cycle) return [...out, note("Il comando si ricava quando il meccanismo è calcolabile: guarda gli avvisi in alto.")];
    const d = driveSeries(doc, cycle, id), f = fixedOf(m);
    out.push(table(driveRows(d)));
    if (m.on.type === "path") return [...out, ...fixFields(m)];
    if (typeof f === "string") return [...out, note(f)];
    const gap = f.gap && `${fmt(f.gap.value, 2)}${unit} ${`dopo ${fmt(f.gap.t, 2)} s`}`;
    if (air) out.push(note(gap ? `Un cilindro pneumatico non segue questa curva: ha solo corsa e tempi. Con corsa ${fmt(Math.max(...d.pos) - Math.min(...d.pos), 1)} mm e gli stessi tempi, ${name} si scosta al massimo di ${gap}.` : "Con sola corsa e tempi il meccanismo si blocca: usa un attuatore lineare."));
    else out.push(note(gap ? `Per seguirlo serve un asse controllato. La curva completa è nel CSV. «Fissa» tiene solo le posizioni a fine tratto: ${name} si scosta al massimo di ${gap}.` : "Tenendo solo le posizioni a fine tratto il meccanismo si blocca."));
    if (f.gap) out.push(el("div", { className: "actions" }, button(air ? "Fissa corsa e tempi" : "Fissa come legge propria", () => { meant = true; edit(() => { doc = structuredClone(f.doc); }); toast(`${motionDrivers(m).map((x) => driverName(doc, x)).join(" e ")}: legge propria. Il movimento voluto di ${name} non c'è più`); })));
    return out;
  }
  /** i due comandi di una traiettoria, ridotti a leggi proprie insieme */
  function fixFields(m: MMotion): Node[] {
    const f = fixedOf(m), name = targetName(doc, m.on), names = motionDrivers(m).map((x) => driverName(doc, x)).join(" e ");
    if (typeof f === "string") return [note(f)];
    if (!f.gap) return [note("Tenendo solo le posizioni a fine tratto il meccanismo si blocca.")];
    return [note(`«Fissa» tiene solo le posizioni a fine tratto dei due comandi: ${name} si scosta al massimo di ${fmt(f.gap.value, 2)} mm. La curva completa è nel CSV.`),
      el("div", { className: "actions" }, button("Fissa come leggi proprie", () => { meant = true; edit(() => { doc = structuredClone(f.doc); }); toast(`${names}: legge propria. La traiettoria voluta di ${name} non c'è più`); }))];
  }
  /** movimento voluto di un corsoio, di un'asta a telaio o di un punto libero */
  function motionFields(on: MMotion["on"]): Node[] {
    const m = doc.motions.find((x) => sameTarget(x.on, on)), name = targetName(doc, on);
    if (!m) return [button(on.type === "path" ? "Imponi traiettoria" : "Imponi movimento", () => {
      edit(() => { addMotion(doc, on); });
      if (!doc.motions.some((x) => sameTarget(x.on, on) && isDriving(x))) toast(on.type === "path" ? "Servono due azionamenti, o due camme: aggiungili e sceglili qui" : "Aggiungi un motore, un cilindro, un attuatore o una camma: si ricaverà da questo movimento");
    }, "link")];
    const get = () => doc.motions.find((x) => x.id === m.id)!, d = m.driver, aim = (i: number) => { pick = pick?.motion === m.id && pick.step === i ? null : { motion: m.id, step: i }; refresh(); };
    const remove = (text: string) => el("div", { className: "actions" }, button(text, () => { meant = true; edit(() => { doc.motions = doc.motions.filter((x) => x.id !== m.id); }); }));
    if (on.type === "path") {
      const list: [string, string][] = [["", "Da scegliere"], ...sourceIds(doc).map((x): [string, string] => [x, driverName(doc, x)])];
      return [h3("Traiettoria voluta"), choice("Primo azionamento", d, list, (v) => { releaseDriver(doc, v); get().driver = v; }),
        choice("Secondo azionamento", m.second ?? "", list, (v) => { releaseDriver(doc, v); if (v) get().second = v; else delete get().second; }),
        choice("Percorso", m.smooth ? "smooth" : "", [["", "Tratti dritti"], ["smooth", "Curva continua"]], (v) => { if (v) get().smooth = true; else delete get().smooth; }),
        ...stepTable(m.id, m.law, "mm", () => get().law, name, aim, !!d && !!camOf(doc, d), m),
        ...(isDriving(m) ? motionDrivers(m).flatMap((x) => [h3(driverName(doc, x)), ...(camOf(doc, x) || !cycle ? derivedFields(x).slice(1) : [table(driveRows(driveSeries(doc, cycle, x)))])]) : []),
        ...(isDriving(m) && cycle ? fixFields(m) : []), remove("Togli traiettoria voluta")];
    }
    return [h3("Movimento voluto"), choice("Azionamento da ricavare", d, [["", "Nessuno (sospeso)"], ...sourceIds(doc).map((x): [string, string] => [x, driverName(doc, x)])], (v) => { releaseDriver(doc, v); get().driver = v; }),
      ...stepTable(m.id, m.law, on.type === "slide" ? "mm" : "°", () => get().law, name, aim, !!d && !!camOf(doc, d)),
      ...(d ? [h3(driverName(doc, d)), ...derivedFields(d).slice(1)] : []),
      remove("Togli movimento voluto")];
  }
  const LIMIT_NAMES: Record<(typeof AXIS_LIMITS)[number], [string, string]> = { stroke: ["Corsa utile", "mm"], speed: ["Velocità", "mm/s"], accel: ["Accelerazione", "m/s²"], force: ["Spinta", "N"] };
  /** limiti dell'asse: vuoti non si controllano */
  function limitFields(a: MAxis, get: () => MAxis): Node[] {
    return [h3("Limiti dell'asse"), ...AXIS_LIMITS.map((k) => {
      const [label, unit] = LIMIT_NAMES[k];
      if (k === "stroke" && a.hold) return lockRow(true, label, () => { delete get().hold; }, field(label, a.stroke!, unit, () => {}));
      const row = field(label, a[k] ?? 0, unit, () => {}, (n) => n > 0, `${label} massima`), i = row.querySelector("input")!;
      if (a[k] === undefined) i.value = "";
      i.placeholder = "–";
      i.onchange = () => {
        const t = i.value.trim(), n = parseNum(t);
        if (t && !(n > 0)) { row.classList.add("invalid"); toast("Valore non valido"); return; }
        edit(() => { if (t) get()[k] = n; else delete get()[k]; });
      };
      return k === "stroke" && a.stroke !== undefined ? lockRow(false, label, () => { get().hold = true; }, row) : row;
    }), note("Facoltativi: se il movimento li supera, un avviso dice quale e quando. La spinta si controlla solo con dei carichi.")];
  }
  function slideFields(id: string): Node[] {
    const get = () => doc.slides.find((x) => x.id === id)!, s = get(), derived = !!motionOf(doc, id);
    return [...(derived ? derivedFields(id) : [...sourceField(id), ...stepTable(s.id, s.axis.law, "mm", () => get().axis.law, s.name)]), ...limitFields(s.axis, () => get().axis),
      el("div", { className: "actions" }, button("Togli attuatore", () => { meant = true; edit(() => { doc.slides = doc.slides.filter((x) => x.id !== id); prune(doc); }); }))];
  }
  /** posizione voluta scelta con un clic sul foglio */
  function pickAt(w: Pt) {
    const { motion, step } = pick!, m = doc.motions.find((x) => x.id === motion)!, { on } = m;
    let v: number, up: number | undefined;
    if (on.type === "path") {
      const p = pointOf(doc, on.point)!;
      v = w.x - p.x; up = w.y - p.y;
    } else if (on.type === "slide") {
      const p = pointOf(doc, on.point)!, g = guideOf(doc, on.point)!.on, th = g.type === "ground" ? (g.angle * Math.PI) / 180 : 0;
      v = (w.x - p.x) * Math.cos(th) + (w.y - p.y) * Math.sin(th);
    } else {
      const o = pointOf(doc, on.pivot)!, far = corePoints(doc, linkOf(doc, on.link)!).map((id) => pointOf(doc, id)!).reduce((a, b) => (dist(b, o) > dist(a, o) + 1e-9 ? b : a), o);
      v = ((Math.atan2(w.y - o.y, w.x - o.x) - Math.atan2(far.y - o.y, far.x - o.x)) * 180) / Math.PI;
      if (v > 180) v -= 360; else if (v <= -180) v += 360;
    }
    pick = null;
    edit(() => { const s = doc.motions.find((x) => x.id === motion)!.law[step]!; s.to = Math.round(v * 10) / 10 || 0; if (up !== undefined) s.y = Math.round(up * 10) / 10 || 0; });
  }
  /** il massimo sforzo degli azionamenti e la spinta minima delle camme aperte con le molle `d` */
  function effects(d: MechDoc): { effort: number; unit: string; contact: number | null } | null {
    if (!cycle || cycle.limits || cycle.stop !== null) return null;
    const F = computeForces(d, cycle);
    if (!F) return { effort: 0, unit: "N·m", contact: null };
    const T = driverTotals(d, F), cams = d.cams.flatMap((k, i) => (isPositive(k) ? [] : [Math.min(...F.cams[i]!.force)]));
    return { effort: Math.max(0, ...T.flatMap((x) => x.effort.map(Math.abs))), unit: T.some((x) => x.type === "motor") ? "N·m" : "N", contact: cams.length ? Math.min(...cams) : null };
  }
  /** nomi e unità dei dati di una molla */
  const springData = (): Record<SpringKey, [sign: string, name: string, unit: string]> => ({ f1: ["f1", "freccia", "mm"], l1: ["L1", "lungh. libera", "mm"], lo: ["Lo", "lungh. libera", "mm"], lb: ["Lb", "lungh. minima", "mm"], k: ["K", "rigidezza", "N/mm"], p: ["P", "precarico", "N"], c: ["C", "corsa", "mm"], f: ["F", "forza", "N"], i: ["I", "incremento", "%"], cc: ["Cc", "smorz. in chiusura", "N·s/m"], co: ["Ca", "smorz. in apertura", "N·s/m"] });
  /** dato che le proposte possono cambiare: il primo non bloccato. Con f1 bloccata Lo non cambia senza spostare gli attacchi */
  const springFreeKey = (r: MSpring): SpringKey | undefined => ({ push: ["lo", "k"], pull: ["p", "lo", "k"], gas: ["f"], damp: [] } as Record<string, SpringKey[]>)[r.type]!.find((k) => !r.locks.includes(k) && !(k === "lo" && r.locks.includes("f1")));
  const cycleLengths = (c: Cycle | null, r: MSpring): [number, number] | null => { if (!c) return null; const e = extremes(c.samples.map((s) => cylinderLength(c, s, r))); return [e.min, e.max]; };
  /** cambia un solo dato della molla, dal valore più debole al più forte, per tenere il rullo appoggiato o ridurre lo sforzo */
  function propose(id: string, what: "contact" | "effort") {
    const r = springOf(doc, id)!, key = springFreeKey(r);
    if (!key || !cycle) return;
    const [sign, , unit] = springData()[key], L = dist(pointOf(doc, r.a)!, pointOf(doc, r.b)!);
    const [weak, strong, log] = ({ lo: r.type === "push" ? [L, L * 3, false] : [L, L * 0.3, false], k: [0.01, 1000, true], p: [0, 1000, false], f: [1, 20000, true] } as Record<string, [number, number, boolean]>)[key]!;
    seek({ sign, unit, weak, strong, log, wrong: "cambia il tipo o gli attacchi", set: (d, v) => { springOf(d, id)![key] = v; tuneSprings(d); }, drop: (d) => { d.springs = d.springs.filter((x) => x.id !== id); } }, what);
  }
  /** un dato che le proposte fanno variare tra il valore più debole e il più forte */
  interface Knob { sign: string; unit: string; weak: number; strong: number; log: boolean; wrong: string; set(d: MechDoc, v: number): void; drop(d: MechDoc): void }
  function seek({ sign, unit, weak, strong, log, wrong, ...knob }: Knob, what: "contact" | "effort") {
    const at = (t: number) => (log ? weak * (strong / weak) ** t : weak + (strong - weak) * t);
    const test = (v: number) => { const d = structuredClone(doc); knob.set(d, v); return effects(d)!; };
    // si arrotonda dalla parte più forte
    const round = (v: number) => { const p = 10 ** (Math.floor(Math.log10(Math.max(v, 1e-3))) - 1); return Number(((strong > weak ? Math.ceil(v / p - 1e-6) : Math.floor(v / p + 1e-6)) * p).toPrecision(4)); };
    const set = (v: number, say: string) => { edit(() => knob.set(doc, v)); toast(`${sign} = ${show(v)}${unit === "°" ? "" : " "}${unit}: ${say}`); };
    if (what === "contact") {
      const bare = structuredClone(doc); knob.drop(bare);
      const none = effects(bare)!.contact!, goal = Math.max(0, -none) * 0.1;
      if (test(strong).contact! <= goal) { toast(test(strong).contact! < none + 1e-6 ? `Questa molla lavora nel verso sbagliato: ${wrong}` : `Cambiando solo ${sign} non basta: sblocca un altro dato o sposta un attacco`); return; }
      let a = 0, b = 1;
      for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (test(at(m)).contact! > goal) b = m; else a = m; }
      const v = round(at(b));
      set(v, `il rullo resta appoggiato, contatto minimo ${fmt(test(v).contact!, 1)} N`);
      return;
    }
    let t = 0, val = Infinity;
    const take = (x: number) => { if (x < 0 || x > 1) return; const v = test(at(x)).effort; if (v < val - 1e-12) { val = v; t = x; } };
    for (let i = 0; i <= 24; i++) take(i / 24);
    for (let i = 0, h = 1 / 48; i < 9; i++, h /= 2) { const c = t; take(c - h); take(c + h); }
    const now = effects(doc)!, v = round(at(t)), next = test(v).effort, dec = now.unit === "N" ? 1 : 3, noun = now.unit === "N" ? "spinta" : "coppia";
    if (next > now.effort * 0.999) { toast(`Cambiando solo ${sign} la ${noun} massima non scende sotto ${fmt(now.effort, dec)} ${now.unit}`); return; }
    set(v, `la ${noun} massima scende da ${fmt(now.effort, dec)} a ${fmt(next, dec)} ${now.unit}`);
  }
  /** cosa fa la molla nel ciclo, uguale in Disegno e in Simula */
  function springRows(r: MSpring): Node[] {
    const F = forces(), x = F?.springs.find((s) => s.id === r.id), out: Node[] = [];
    if (!x || !cycle) return [note("Quando il meccanismo si muove qui leggi corsa e forza della molla nel ciclo.")];
    const L = extremes(x.length), S = extremes(x.force.map(Math.abs)), verb = r.type === "pull" ? "Tiro" : "Spinta";
    out.push(table([["Lunghezza", `${fmt(L.min, 1)} … ${fmt(L.max, 1)} mm`], ["Corsa", `${fmt(L.max - L.min, 1)} mm`], [`${verb} minima`.replace("Tiro minima", "Tiro minimo"), `${fmt(S.min, 1)} N`], [`${verb} massima`.replace("Tiro massima", "Tiro massimo"), `${fmt(S.max, 1)} N ${when(doc, cycle, S.iMax)}`]]));
    if (L.max - L.min < 1e-6) out.push(note("Gli attacchi restano sempre alla stessa distanza: la molla non lavora."));
    if (r.type === "push") out.push(table([["Margine su Lb", `${fmt(L.min - r.lb, 1)} mm`]]));
    if (r.type === "gas") out.push(table([["Corsa usata", `${fmt(r.l1 - L.min, 1)} di ${show(r.c)} mm`]]));
    if (springState(r, L.min) === "short") out.push(note(r.type === "gas" ? `La molla arriva a ${fmt(L.min, 1)} mm, ma chiusa del tutto è lunga ${show(r.l1 - r.c)} mm (L1 − C): il meccanismo vero si bloccherebbe.` : `La molla arriva a ${fmt(L.min, 1)} mm, sotto Lb: il meccanismo vero si bloccherebbe o la molla si rovinerebbe.`));
    if (r.type === "gas" && L.max > r.l1 + 1e-3) out.push(note(`Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre L1 (${when(doc, cycle, L.iMax)}): lo stelo è già tutto fuori e il meccanismo vero si fermerebbe. Disegna il meccanismo nella posizione in cui la molla è più lunga.`));
    if (r.type === "push" ? L.max > r.lo + 1e-3 : r.type === "pull" && L.min < r.lo - 1e-3) out.push(note(r.type === "push" ? `Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre Lo (${when(doc, cycle, L.iMax)}): lì la molla è scarica e balla. ${r.locks.includes("lo") ? "Lo è bloccata: sposta un attacco." : "Allunga Lo o sposta un attacco."}` : `Gli attacchi si avvicinano fino a ${fmt(L.min, 1)} mm, meno di Lo (${when(doc, cycle, L.iMin)}): lì la molla non tira. ${r.locks.includes("lo") ? "Lo è bloccata: sposta un attacco." : "Accorcia Lo o sposta un attacco."}`));
    return out;
  }
  const hasSprings = () => doc.torsions.length > 0 || doc.springs.some((r) => r.type !== "damp");
  /** lo stesso meccanismo senza molle: gli smorzatori restano */
  const springless = (): MechDoc => { const d = structuredClone(doc); d.springs = d.springs.filter((r) => r.type === "damp"); d.torsions = []; return d; };
  /** cosa costano attrito e smorzatori nel ciclo */
  function lossCard(): Node[] {
    const F = forces();
    if (!F?.lost || !cycle) return [];
    const plain = structuredClone(doc); delete plain.friction; plain.springs = plain.springs.filter((r) => r.type !== "damp");
    const now = effects(doc), was = effects(plain), dec = now?.unit === "N" ? 1 : 3, out: Node[] = [h3(doc.friction ? "Attrito e smorzatori" : "Effetto degli smorzatori")], t = cycle.samples.map((s) => s.t);
    const work = (w: number[]) => w.reduce((e, x, i) => (i ? e + ((x + w[i - 1]!) / 2) * (t[i]! - t[i - 1]!) : 0), 0), a = work(F.lost.rub), b = work(F.lost.damp), all = a + b, T = t[t.length - 1]! - t[0]!;
    if (now && was) out.push(el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Senza" }), el("th", { textContent: "Con" })), el("tr", {}, ...[now.unit === "N" ? "Spinta massima" : "Coppia massima", `${fmt(was.effort, dec)} ${now.unit}`, `${fmt(now.effort, dec)} ${now.unit}`].map((x) => el("td", { textContent: x })))));
    out.push(table([["Energia persa in un ciclo", `${fmt(all, 3)} J`], ...(doc.friction && b > 0 ? [["Negli attriti", `${fmt(a, 3)} J`], ["Negli smorzatori", `${fmt(b, 3)} J`]] as [string, string][] : []), ["Potenza persa media", `${fmt(T > 0 ? all / T : 0, 2)} W`]]));
    if (F.jam?.length) out.push(note(`Con questo attrito il meccanismo si impunta ${when(doc, cycle, F.jam[0]!)}${F.jam.length > 1 ? ` e in altre ${F.jam.length - 1} posizioni` : ""}: nessuna spinta lo muove. Lì i valori sono calcolati senza attrito. Riduci l'attrito, o cambia le misure perché la spinta sia meno inclinata.`));
    return out;
  }
  function damperRows(r: MSpring): Node[] {
    const x = forces()?.springs.find((s) => s.id === r.id), out: Node[] = [];
    if (!x || !cycle) return [note("Quando il meccanismo si muove qui leggi corsa, velocità e forza dello smorzatore.")];
    const L = extremes(x.length), S = extremes(x.force), a = cycle.index.get(r.a)! * 2, b = cycle.index.get(r.b)! * 2, V = extremes(cycle.samples.map((s, i) => Math.abs((s.q[b]! - s.q[a]!) * (s.v[b]! - s.v[a]!) + (s.q[b + 1]! - s.q[a + 1]!) * (s.v[b + 1]! - s.v[a + 1]!)) / (x.length[i]! || 1)));
    out.push(table([["Lunghezza", `${fmt(L.min, 1)} … ${fmt(L.max, 1)} mm`], ["Corsa usata", `${fmt(L.max - L.min, 1)} di ${show(r.c)} mm`], ["Velocità massima", `${fmt(V.max, 0)} mm/s ${when(doc, cycle, V.iMax)}`],
      ["Forza massima in chiusura", `${fmt(Math.max(0, S.max), 1)} N`], ["Forza massima in apertura", `${fmt(Math.max(0, -S.min), 1)} N`]]));
    if (L.max - L.min < 1e-6) out.push(note("Gli attacchi restano sempre alla stessa distanza: lo smorzatore non lavora."));
    if (springState(r, L.min) === "short") out.push(note(`Lo smorzatore arriva a ${fmt(L.min, 1)} mm, ma chiuso del tutto è lungo ${show(r.l1 - r.c)} mm (L1 − C): il meccanismo vero si bloccherebbe.`));
    if (L.max > r.l1 + 1e-3) out.push(note(`Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre L1 (${when(doc, cycle, L.iMax)}): lo stelo è già tutto fuori e il meccanismo vero si fermerebbe. Disegna il meccanismo nella posizione in cui lo smorzatore è più lungo.`));
    return out;
  }
  function damperPanel(r: MSpring): Node[] {
    const get = () => springOf(doc, r.id)!, A = pointOf(doc, r.a)!, B = pointOf(doc, r.b)!, keys = SPRING_KEYS.damp, all = keys.every((k) => r.locks.includes(k)), span = cycleLengths(cycle, r);
    const out: Node[] = [h2(`Smorzatore ${A.name}–${B.name}`), nameField(doc.springs, r), h3("Dati dello smorzatore"), ...keys.map((k) => springField(r, k)),
      button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => edit(() => { get().locks = all ? [] : [...keys]; }), "link"),
      note(r.locks.includes("l1") ? "L1 è bloccata: lo smorzatore resta lungo uguale e il suo supporto lo segue." : "Se sposti gli attacchi cambia L1."),
      note("La forza è Cc o Ca per la velocità dello stelo, sempre contro il moto. Con 0 in quel verso non frena.")];
    if (r.l1 < 2 * r.c) out.push(note("L1 è meno del doppio della corsa: lo stelo non starebbe nel corpo. Controlla i dati."));
    if (A.kind === "ground" && B.kind === "ground") out.push(note("I due attacchi sono a telaio: lo smorzatore non può lavorare. Trascinane uno su un punto mobile."));
    if (span && !r.locks.includes("c")) out.push(button("Adatta C alla corsa", () => edit(() => { fitSpring(get(), span[0], r.l1); }), "link"));
    out.push(h3("Nel ciclo"), ...damperRows(r), ...lossCard(), el("div", { className: "actions" }, button("Elimina smorzatore", () => edit(() => removeItems(doc, new Set([r.id]))), "danger")));
    return out;
  }
  // --- attrito
  const muField = (label: string, v: number, set: (n: number) => void) => field(label, v, "", set, (n) => n >= 0 && n <= MAX_MU);
  const rubFields = (x: Rubbing, get: () => Rubbing, pins = true, rails = true): Node[] => [
    ...(pins ? [muField("Attrito nei perni μ", x.mu, (n) => { get().mu = n; }), field("Diametro dei perni", x.d, "mm", (n) => { get().d = n; }, (n) => n >= 0)] : []), ...(rails ? [muField("Attrito nelle guide μ", x.guide, (n) => { get().guide = n; })] : [])];
  /** attrito di un solo punto, al posto di quello del meccanismo */
  function ownFriction(id: string): Node[] {
    if (!doc.friction || !hasLoads(doc)) return [];
    const x = doc.friction.own.find((o) => o.point === id);
    return [h3("Attrito"), check("Valori diversi in questo punto", !!x, (v) => edit(() => { const f = doc.friction!; if (v) f.own.push({ point: id, mu: f.mu, d: f.d, guide: f.guide }); else f.own = f.own.filter((o) => o.point !== id); })),
      ...(x ? rubFields(x, () => doc.friction!.own.find((o) => o.point === id)!, true, !!guideOf(doc, id)) : [])];
  }
  /** confronto con lo stesso meccanismo senza molle */
  function springGain(): Node[] {
    const now = effects(doc), was = effects(springless());
    if (!now || !was) return [];
    const dec = now.unit === "N" ? 1 : 3, rows: [string, string, string][] = [[now.unit === "N" ? "Spinta massima" : "Coppia massima", `${fmt(was.effort, dec)} ${now.unit}`, `${fmt(now.effort, dec)} ${now.unit}`]];
    if (now.contact !== null) rows.push(["Contatto minimo camma", `${fmt(was.contact ?? 0, 1)} N`, `${fmt(now.contact, 1)} N`]);
    const out: Node[] = [h3("Effetto delle molle"), el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Senza" }), el("th", { textContent: "Con" })), ...rows.map((r) => el("tr", {}, ...r.map((x) => el("td", { textContent: x })))))];
    if (now.contact !== null) out.push(note(now.contact > 0 ? "Il rullo resta sempre appoggiato alla camma." : "Il rullo si stacca ancora dalla camma: serve una molla più forte."));
    return out;
  }
  /** un dato della molla con il suo lucchetto */
  function springField(r: MSpring, key: SpringKey): Node {
    const get = () => springOf(doc, r.id)!, [sign, name, unit] = springData()[key], label = `${sign} ${name}`;
    const ok = (n: number) => (key === "f1" || key === "cc" || key === "co" || key === "p" || key === "i" || key === "lb" ? n >= 0 : n > 0) && (key === "lb" ? n < r.lo : key === "c" ? n < r.l1 : key === "lo" ? n > (r.type === "push" ? Math.max(r.lb, r.locks.includes("f1") ? r.f1 : 0) : 0) : key === "f1" && r.type === "push" ? n < r.lo : true);
    return withLock(() => springOf(doc, r.id)!, key, sign, field(label, r[key] ?? 0, unit, (n) => {
      const x = get();
      // la freccia scritta sposta il supporto e Lo resta; se il supporto non può muoversi cambia Lo, e si dice
      if (key === "f1" || key === "l1" || (key === "lo" && x.locks.includes("f1"))) {
        const was = { lo: x.lo, f1: x.f1, l1: x.l1 };
        x[key] = n;
        if (placeSpring(doc, x, springLength(x))) return;
        const L = dist(pointOf(doc, x.a)!, pointOf(doc, x.b)!);
        if (key === "f1" && !x.locks.includes("lo") && (x.type === "push" || L - n > 0)) { x.lo = x.type === "push" ? L + n : L - n; toast(`Gli attacchi non si possono spostare: per avere f1 = ${show(n)} mm cambia Lo, ora ${show(x.lo)} mm`); }
        else { Object.assign(x, was); toast(key === "l1" ? "Gli attacchi non si possono spostare da qui: per cambiare L1 trascinane uno" : `Gli attacchi non si possono spostare: sblocca ${key === "f1" ? "Lo" : "f1"} per cambiare ${sign}`); }
        return;
      }
      x[key] = n;
    }, ok));
  }
  /** un campo con il suo lucchetto */
  function withLock<K extends string>(get: () => { locks: K[] }, key: K, sign: string, row: HTMLElement): Node {
    const held = get().locks.includes(key);
    return lockRow(held, sign, () => { const x = get(); x.locks = held ? x.locks.filter((k) => k !== key) : [...x.locks, key]; }, row);
  }
  function lockRow(held: boolean, sign: string, toggle: () => void, row: HTMLElement): Node {
    const lock = el("button", { type: "button", className: `lock${held ? " held" : ""}`, title: held ? `Sblocca ${sign}` : `Blocca ${sign}: resta questo valore` });
    lock.setAttribute("aria-label", `Blocca ${sign}`); lock.setAttribute("aria-pressed", String(held));
    lock.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="${held ? "M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" : "M6.5 9V6.5a3.5 3.5 0 0 1 6.6 -1.6"}"/></svg>`;
    lock.onclick = () => edit(toggle);
    if (held) row.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button").forEach((x) => { x.disabled = true; });
    return el("div", { className: "lockable" }, row, lock);
  }
  let ideasOpen = false;
  /** forza e lunghezza della molla: la retta dei dati, il tratto usato nel ciclo, la posizione disegnata e i limiti */
  function springChart(r: MSpring, L: number, span: [number, number] | null): Node {
    const W = 260, H = 128, x0 = 34, x1 = W - 10, y0 = H - 30, y1 = 14, lo = r.type === "gas" ? r.l1 : r.lo, end = r.type === "push" ? r.lb : r.type === "gas" ? r.l1 - r.c : lo;
    const seen = [L, ...(span ?? []), lo, end], a = Math.min(...seen), b = Math.max(...seen), pad = Math.max(1, (b - a) * 0.06), from = a - pad, to = b + pad;
    const F = (v: number) => Math.abs(springForce(r, v)), top = Math.max(F(a), F(b), F(L), F(lo), 1e-6) * 1.08;
    const X = (v: number) => (x0 + ((v - from) / (to - from)) * (x1 - x0)).toFixed(1), Y = (v: number) => (y0 - (v / top) * (y0 - y1)).toFixed(1);
    const line = (p: number, q: number) => `M${X(p)} ${Y(F(p))}L${X(q)} ${Y(F(q))}`, clip = (v: number) => (r.type === "pull" ? Math.max(v, lo) : Math.min(v, lo));
    const whole = r.type === "pull" ? line(lo, b) : line(a, lo), used = span && clip(span[1]) > clip(span[0]) ? line(clip(span[0]), clip(span[1])) : "";
    const marks = ([[end, r.type === "push" ? "Lb" : "L1−C"], [lo, r.type === "gas" ? "L1" : "Lo"]] as [number, string][]).slice(r.type === "pull" ? 1 : 0);
    const box = el("div", { className: "spring-chart" });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Forza della molla secondo la lunghezza">
      <path class="axis" d="M${x0} ${y1 - 6}V${y0}H${x1}"/><text x="${x0 - 4}" y="${Number(Y(top / 1.08)) + 4}" text-anchor="end">${fmt(top / 1.08, 0)}</text><text x="${x0 - 4}" y="${y0 + 1}" text-anchor="end">0</text><text x="4" y="${y1 - 4}">N</text>
      ${marks.map(([v, t]) => `<path class="limit" d="M${X(v)} ${y1}V${y0}"/><text x="${X(v)}" y="${y0 + 12}" text-anchor="middle">${t}</text>`).join("")}
      <path class="whole" d="${whole}"/><path class="used" d="${used}"/><circle cx="${X(L)}" cy="${Y(F(L))}" r="4.5"/></svg>`;
    box.append(el("p", {}, el("i", { className: "k-dot" }), "disegno", el("i", { className: "k-used" }), "usata nel ciclo"));
    return box;
  }
  function springPanel(r: MSpring): Node[] {
    const get = () => springOf(doc, r.id)!, A = pointOf(doc, r.a)!, B = pointOf(doc, r.b)!, keys = SPRING_KEYS[r.type], all = keys.every((k) => r.locks.includes(k)), span = cycleLengths(cycle, r), L = dist(A, B), at = springState(r, L);
    const out: Node[] = [h2(`Molla ${A.name}–${B.name}`), nameField(doc.springs, r),
      choice("Tipo", r.type, [["push", "Compressione"], ["pull", "Trazione"], ["gas", "A gas"]], (v) => { const x = get(); x.type = v as MSpring["type"]; x.locks = []; tuneSprings(doc); if (span) fitSpring(x, span[0], L); }),
      h3("Dati della molla"), ...keys.map((k) => springField(r, k)),
      button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => edit(() => { get().locks = all ? [] : [...keys]; }), "link"),
      note(r.type === "gas" ? (r.locks.includes("l1") ? "L1 è bloccata: la molla resta lunga uguale e il suo supporto la segue." : "Se sposti gli attacchi cambia L1.") : !r.locks.includes("f1") ? "Se sposti gli attacchi cambia f1, Lo resta." : r.locks.includes("lo") ? "Lo e f1 sono bloccate: la molla resta lunga uguale e il suo supporto la segue." : "f1 è bloccata: se sposti gli attacchi cambia Lo."),
      ...(r.lo <= 0 ? [] : [springChart(r, L, span)]), h3("Nella posizione disegnata"), table([["Lunghezza", `${fmt(L, 1)} mm`], ["Forza", `${fmt(Math.abs(springForce(r, L)), 1)} N`]])];
    if (r.type === "gas") {
      out.push(table([["Forza a fine corsa", `${fmt(r.f * (1 + r.i / 100), 1)} N`]]));
      if (r.l1 < 2 * r.c) out.push(note("L1 è meno del doppio della corsa: lo stelo non starebbe nel corpo. Una molla a gas vera è più lunga, controlla i dati."));
    }
    if (at === "slack") out.push(note(`Gli attacchi sono ${r.type === "push" ? "più lontani" : "più vicini"} di Lo: qui la molla è scarica.`));
    if (r.type === "pull" && r.lo <= 0) out.push(note("Con questi dati Lo verrebbe negativa: la molla non esiste. Riduci f1 o allontana gli attacchi."));
    if (A.kind === "ground" && B.kind === "ground") out.push(note("I due attacchi sono a telaio: la molla non può lavorare. Trascinane uno su un punto mobile."));
    out.push(h3("Nel ciclo"), ...springRows(r));
    const e = effects(doc);
    if (e) {
      const key = springFreeKey(r), sign = key && springData()[key][0];
      out.push(...springGain());
      const fit = r.type === "push" ? "lb" : r.type === "gas" ? "c" : null, ideas = el("details", { className: "ideas", open: ideasOpen }, el("summary", { textContent: "Proposte" }));
      ideas.ontoggle = () => { ideasOpen = ideas.open; };
      if (span && fit && !r.locks.includes(fit)) ideas.append(button(`Adatta ${springData()[fit][0]} alla corsa`, () => edit(() => { fitSpring(get(), span[0], L); }), "link"));
      if (sign && e.contact !== null) ideas.append(button(`Trova ${sign} che tiene il contatto`, () => propose(r.id, "contact"), "link"));
      if (sign) ideas.append(button(`Trova ${sign} che riduce la ${e.unit === "N" ? "spinta" : "coppia"}`, () => propose(r.id, "effort"), "link"));
      else ideas.append(note("I dati che contano sono bloccati: l'app non propone valori. Puoi ancora spostare gli attacchi."));
      out.push(ideas);
    }
    out.push(el("div", { className: "actions" }, button("Elimina molla", () => edit(() => removeItems(doc, new Set([r.id]))), "danger")));
    return out;
  }
  // --- molle di torsione
  const torsionData: Record<TorsionKey, [sign: string, name: string, unit: string]> = { a0: ["αo", "angolo libero", "°"], am: ["αmax", "freccia massima", "°"], k: ["K", "rigidezza angolare", "N·mm/°"], a1: ["α1", "freccia angolare", "°"] };
  const torsionKey = (t: MTorsion): TorsionKey | undefined => (["a1", "k"] as const).find((k) => !t.locks.includes(k));
  const between = (p: { a: string | null; b: string }) => `${p.a === null ? "Telaio" : nameOf(p.a).replace(/^./, (c) => c.toUpperCase())} e ${nameOf(p.b)}`;
  const torsionSpan = (c: Cycle | null, t: MTorsion): [number, number] | null => { if (!c) return null; const e = extremes(torsionBends(doc, c, t)); return [e.min, e.max]; };
  function proposeTorsion(id: string, what: "contact" | "effort") {
    const t = torsionOf(doc, id)!, key = torsionKey(t), span = torsionSpan(cycle, t);
    if (!key || !span) return;
    const [sign, , unit] = torsionData[key];
    // la freccia si ferma dove la molla resterebbe comunque entro αmax
    seek({ sign, unit, weak: key === "a1" ? 0 : 0.1, strong: key === "a1" ? Math.max(1, t.am - (span[1] - t.a1)) : 1e6, log: key === "k", wrong: "cambia «Spinge»", set: (d, v) => { torsionOf(d, id)![key] = v; }, drop: (d) => { d.torsions = d.torsions.filter((x) => x.id !== id); } }, what);
  }
  function torsionRows(t: MTorsion): Node[] {
    const x = forces()?.torsions.find((s) => s.id === t.id), out: Node[] = [];
    if (!x || !cycle) return [note("Quando il meccanismo si muove qui leggi freccia e coppia della molla nel ciclo.")];
    const B = extremes(x.bend), T = extremes(x.torque);
    out.push(table([["Freccia nel ciclo", `${fmt(B.min, 1)} … ${fmt(B.max, 1)}°`], ["Coppia minima molla", `${fmt(T.min, 0)} N·mm`], ["Coppia massima molla", `${fmt(T.max, 0)} N·mm ${when(doc, cycle, T.iMax)}`], ["Margine su αmax", `${fmt(t.am - B.max, 1)}°`]]));
    if (cycle.closed && Math.abs(x.bend[x.bend.length - 1]! - x.bend[0]!) > 180) out.push(note("In un ciclo l'elemento fa giri interi: una molla di torsione vera si avvolgerebbe fino a rompersi. Mettila dove l'elemento oscilla."));
    else {
      if (B.max - B.min < 1e-6) out.push(note("L'angolo non cambia mai: la molla dà sempre la stessa coppia."));
      if (torsionState(t, B.max) === "over") out.push(note(`La molla arriva a ${fmt(B.max, 1)}°, oltre αmax (${when(doc, cycle, B.iMax)}): si rovinerebbe.`));
      if (torsionState(t, B.min) === "slack") out.push(note(`La molla si apre oltre l'angolo libero (${when(doc, cycle, B.iMin)}): lì è scarica e non spinge. ${t.locks.includes("a1") ? "α1 è bloccata." : "Aumenta α1."}`));
    }
    return out;
  }
  function torsionChart(t: MTorsion, span: [number, number] | null): Node {
    const W = 260, H = 128, x0 = 44, x1 = W - 10, y0 = H - 30, y1 = 14, seen = [0, t.am, t.a1, ...(span && span[1] - span[0] < 720 ? span : [])], a = Math.min(...seen), b = Math.max(...seen), pad = (b - a) * 0.05, from = a - pad, to = b + pad, top = Math.max(torsionTorque(t, b), 1e-6) * 1.08;
    const X = (v: number) => (x0 + ((v - from) / (to - from)) * (x1 - x0)).toFixed(1), Y = (v: number) => (y0 - (torsionTorque(t, v) / top) * (y0 - y1)).toFixed(1), line = (p: number, q: number) => `M${X(p)} ${Y(p)}L${X(q)} ${Y(q)}`;
    const used = span && span[1] - span[0] < 720 && span[1] > 0 ? line(Math.max(0, span[0]), span[1]) : "", box = el("div", { className: "spring-chart" });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Coppia della molla secondo la freccia angolare">
      <path class="axis" d="M${x0} ${y1 - 6}V${y0}H${x1}"/><text x="${x0 - 4}" y="${y1 + 10}" text-anchor="end">${fmt(top / 1.08, 0)}</text><text x="${x0 - 4}" y="${y0 + 1}" text-anchor="end">0</text><text x="4" y="${y1 - 4}">N·mm</text>
      ${([[0, "0°"], [t.am, "αmax"]] as [number, string][]).map(([v, n]) => `<path class="limit" d="M${X(v)} ${y1}V${y0}"/><text x="${X(v)}" y="${y0 + 12}" text-anchor="middle">${n}</text>`).join("")}
      <path class="whole" d="${line(0, b)}"/><path class="used" d="${used}"/><circle cx="${X(t.a1)}" cy="${Y(t.a1)}" r="4.5"/></svg>`;
    box.append(el("p", {}, el("i", { className: "k-dot" }), "disegno", el("i", { className: "k-used" }), "usata nel ciclo"));
    return box;
  }
  function torsionPanel(t: MTorsion): Node[] {
    const get = () => torsionOf(doc, t.id)!, pairs = torsionPairs(doc, t.at), same = (p: { a: string | null; b: string }) => p.a === t.a && p.b === t.b, all = TORSION_KEYS.every((k) => t.locks.includes(k)), span = torsionSpan(cycle, t), state = torsionState(t, t.a1);
    if (!pairs.some(same)) pairs.unshift({ a: t.a, b: t.b });
    const out: Node[] = [h2(`Molla di torsione in ${pointOf(doc, t.at)!.name}`), nameField(doc.torsions, t),
      choice("Lavora tra", String(pairs.findIndex(same)), pairs.map((p, i) => [String(i), between(p)]), (v) => { const p = pairs[Number(v)]!; Object.assign(get(), p); }),
      choice("Spinge", String(t.dir), [["1", "In senso antiorario"], ["-1", "In senso orario"]], (v) => { get().dir = v === "1" ? 1 : -1; }),
      note(`Il verso è quello in cui gira ${nameOf(t.b)}${t.a === null ? "" : ` rispetto a ${nameOf(t.a)}`}.`),
      h3("Dati della molla"), ...TORSION_KEYS.map((k) => { const [sign, name, unit] = torsionData[k], label = `${sign} ${name}`; return withLock(get, k, sign, field(label, t[k], unit, (n) => { get()[k] = n; }, (n) => (k === "a1" || k === "a0" ? n >= 0 : n > 0))); }),
      button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => edit(() => { get().locks = all ? [] : [...TORSION_KEYS]; }), "link"),
      note(t.locks.includes("a1") ? "α1 è bloccata: se giri l'elemento il braccio fisso lo segue." : "Se giri l'elemento cambia α1, il braccio fisso resta dov'è."),
      torsionChart(t, span), h3("Nella posizione disegnata"),
      table([["Angolo tra i bracci", `${fmt(t.a0 - t.a1, 1)}°`], ["Direzione braccio fisso", `${fmt(((arms(doc, t, (id) => pointOf(doc, id)!, t.a1).a % 360) + 360) % 360, 1)}°`], ["Coppia della molla", `${fmt(torsionTorque(t, t.a1), 0)} N·mm`]])];
    if (state === "slack") out.push(note("Qui la molla è oltre il suo angolo libero: è scarica e non spinge."));
    out.push(h3("Nel ciclo"), ...torsionRows(t));
    const e = effects(doc), key = torsionKey(t);
    if (e) {
      out.push(...springGain());
      const ideas = el("details", { className: "ideas", open: ideasOpen }, el("summary", { textContent: "Proposte" }));
      ideas.ontoggle = () => { ideasOpen = ideas.open; };
      if (span && span[1] - span[0] < 350 && !t.locks.includes("am")) ideas.append(button("Adatta αmax alla corsa", () => edit(() => fitTorsion(get(), ...span)), "link"));
      if (key && e.contact !== null) ideas.append(button(`Trova ${torsionData[key][0]} che tiene il contatto`, () => proposeTorsion(t.id, "contact"), "link"));
      if (key) ideas.append(button(`Trova ${torsionData[key][0]} che riduce la ${e.unit === "N" ? "spinta" : "coppia"}`, () => proposeTorsion(t.id, "effort"), "link"));
      else ideas.append(note("I dati che contano sono bloccati: l'app non propone valori."));
      out.push(ideas);
    }
    out.push(el("div", { className: "actions" }, button("Elimina molla", () => edit(() => removeItems(doc, new Set([t.id]))), "danger")));
    return out;
  }
  /** molla nuova su una cerniera: se può stare tra elementi diversi si sceglie prima tra quali */
  function placeTorsion(h: Hit, e: { clientX: number; clientY: number }) {
    if (h?.type === "torsion") { sel = new Set([h.t.id]); refresh(); return; }
    const p = h?.type === "point" ? h.p : null, pairs = p ? torsionPairs(doc, p.id) : [], free = pairs.filter((x) => !torsionsAt(doc, p!.id).some((t) => (t.a === x.a && t.b === x.b) || (t.a === x.b && t.b === x.a)));
    if (!p || !pairs.length) { toast(refuse(doc, "torsion", p?.id)); return; }
    if (!free.length) { sel = new Set([torsionsAt(doc, p.id)[0]!.id]); refresh(); toast(`In ${p.name} c'è già una molla di torsione`); return; }
    const put = (x: { a: string | null; b: string }) => edit(() => {
      const t = addTorsion(doc, p.id, x.a, x.b), span = analyse(doc).ok ? torsionSpan(computeCycle(doc, 3), t) : null;
      if (span) fitTorsion(t, ...span, true);
      sel = new Set([t.id]);
    });
    if (free.length === 1) put(free[0]!);
    else openMenu(e.clientX + 30, e.clientY, `Tra quali elementi lavora la molla in ${p.name}?`, [free.map((x) => ({ label: between(x), run: () => put(x) }))]);
  }
  /** le misure bloccabili: la lunghezza, e la corsa se c'è */
  const cylinderLocked = (c: MCylinder) => c.length !== undefined && (c.axis ? c.axis.stroke === undefined || !!c.axis.hold : !!c.hold);
  const holdLength = (c: MCylinder, on: boolean) => { if (on) c.length = tidy(dist(pointOf(doc, c.a)!, pointOf(doc, c.b)!)); else delete c.length; };
  function lockCylinder(c: MCylinder, on: boolean) {
    holdLength(c, on);
    const x = c.axis ?? c;
    if (on && x.stroke !== undefined) x.hold = true; else delete x.hold;
  }
  function cylinderPanel(c: MCylinder): Node[] {
    const get = () => cylinderOf(doc, c.id)!, A = pointOf(doc, c.a)!, B = pointOf(doc, c.b)!, out: Node[] = [h2(`${c.axis ? "Attuatore" : "Cilindro"} ${A.name}–${B.name}`)], name = c.axis ? "l'attuatore" : "il cilindro";
    out.push(nameField(doc.cylinders, c));
    if (A.kind === "ground" && B.kind === "ground") out.push(note(`I due attacchi sono a telaio: ${name} non può muoversi.`));
    if (A.kind !== "ground" || B.kind !== "ground" || c.length !== undefined) out.push(lockRow(c.length !== undefined, "la lunghezza", () => holdLength(get(), c.length === undefined), field(c.axis ? "Lungh. alla partenza" : c.from === "in" ? "Lungh. chiuso" : "Lungh. aperto", dist(A, B), "mm", (n) => place(withMeasure(doc, { link: c.id, length: n }), `${show(n)} mm`), (n) => n > 0)));
    const derived = !!motionOf(doc, c.id), full = cylinderLocked(c);
    out.push(choice("Tipo", c.axis ? "axis" : "air", [["air", "Cilindro pneumatico"], ["axis", "Attuatore lineare"]], (v) => {
      const y = get(), to = y.from === "in" ? y.stroke : -y.stroke, p = y.program;
      if (v === "air") { delete y.axis; retagCylinder(doc, y); return; }
      // il ciclo del cilindro diventa una tabella di posizioni
      y.axis = { law: ([[p.delay, 0], [p.out, to], [p.hold, to], [p.back, 0], [p.rest, 0]] as const).filter(([time]) => time > 0).map(([time, x]) => ({ time, to: x, profile: p.profile })) };
      retagCylinder(doc, y);
    }));
    if (!derived && !c.axis) out.push(lockRow(!!c.hold, "la corsa", () => { const y = get(); if (y.hold) delete y.hold; else y.hold = true; }, field("Corsa", c.stroke, "mm", (n) => { get().stroke = n; }, (n) => n > 0)),
      choice("Disegnato con", c.from, [["in", "Stelo dentro"], ["out", "Stelo fuori"]], (v) => {
        const y = get();
        if (y.length !== undefined) {
          // il cilindro bloccato è sempre lo stesso: con lo stelo dall'altra parte la sua lunghezza cambia della corsa
          const L = tidy(y.length + (v === "out" ? y.stroke : -y.stroke));
          if (!(L > 0)) { toast(`La corsa è più lunga del cilindro: sblocca la lunghezza per cambiare`); return false; }
          if (!place(withMeasure(doc, { link: y.id, length: L }), `il cilindro lungo ${show(L)} mm`)) return false;
          y.length = L;
        }
        y.from = v === "out" ? "out" : "in";
      }));
    out.push(button(full ? "Sblocca tutte le misure" : "Blocca tutte le misure", () => edit(() => lockCylinder(get(), !full)), "link"),
      note(c.length === undefined ? "Se sposti gli attacchi cambia la lunghezza." : cylinderFoot(doc, c) ? `La lunghezza è bloccata: trascinando ${name} gira, e il suo attacco lo segue.` : "La lunghezza è bloccata: se sposti un attacco si adattano le aste collegate, per quanto possono."));
    out.push(...jointList(c.id), h3(derived || c.axis ? "Movimento" : "Ciclo"), ...(derived ? derivedFields(c.id) : [...sourceField(c.id), ...(c.axis ? stepTable(c.id, c.axis.law, "mm", () => get().axis!.law, c.name) : programFields(c.program, () => get().program))]),
      ...(c.axis ? limitFields(c.axis, () => get().axis!) : []),
      el("div", { className: "actions" }, button("Inverti attacchi", () => edit(() => { const g = get(); [g.a, g.b] = [g.b, g.a]; })), button("Elimina", () => runCommand("delete"), "danger")));
    return out;
  }
  type CamView = NonNullable<ReturnType<typeof camMotion>>;
  /** alzata massima: per una leva in gradi e in mm al rullo, prima l'unità scelta */
  const liftText = (c: MCam, m: CamView) => { const mm = `${fmt(m.law.top * m.unit, 2)} mm`, deg = `${fmt(m.law.top, 2)}°`; return m.type === "slide" ? mm : c.mm ? `${mm} · ${deg}` : `${deg} · ${mm}`; };
  /** cambia l'unità in cui si scrive l'alzata di una leva: il moto resta lo stesso */
  function setLiftUnit(id: string, mm: boolean) {
    const c = camOf(doc, id)!, m = camMotion(doc, c);
    if (!m || !!c.mm === mm) return;
    for (const s of c.law) s.to = Math.round((mm ? s.to * m.unit : s.to / m.unit) * 1e9) / 1e9;
    if (mm) c.mm = true; else delete c.mm;
  }
  const CAM_NAMES: Record<CamType, string> = { roller: "Rullo", groove: "Rullo in gola", rib: "A nervatura", twin: "Coniugate" };
  const PLATE_NAMES: Partial<Record<CamType, string>> = { roller: "Rullino singolo", groove: "Rullino in cava", rib: "Doppio rullino" };
  const CAM_NOTES: Partial<Record<CamType, string>> = {
    groove: "La gola guida il rullo nei due versi: non serve una molla. Nella realtà il rullo ha un piccolo gioco e cambia fianco quando la spinta si inverte.",
    rib: "Detta anche a verme: una nervatura chiusa sul disco, stretta tra due rulli dello stesso cedente. Quello esterno spinge all'andata, quello interno al ritorno: non serve una molla.",
    twin: "Due camme sullo stesso albero e due rulli sullo stesso cedente: una lo spinge all'andata, l'altra al ritorno. Il secondo profilo si ricava dal primo.",
  };
  /** cerca il raggio base più piccolo senza avvisi e lo applica, se non è bloccato */
  function proposeRadius(id: string) {
    const c = camOf(doc, id), m = c && camMotion(doc, c);
    if (!c || !m) return;
    const b = proposeBase(doc, id);
    if (b === null) toast("Nessun raggio base rispetta l'angolo di pressione: allunga i tratti o riduci la corsa");
    else if (Math.abs(b - m.base) < 1e-6) toast("È già il più piccolo che rispetta angolo di pressione e sottotaglio");
    else if (c.base !== undefined) toast(`Il più piccolo senza avvisi è ${show(b)} mm, ma il raggio base è bloccato a ${show(c.base)} mm: per usarlo togli il blocco`);
    else edit(() => { if (!camEdit(id, () => {}, b)) return false; toast(`Raggio base ${show(b)} mm: il più piccolo senza avvisi. Il cedente si è spostato`); });
  }
  /** cambia la camma tenendo il raggio base (o portandolo a `base`): si sposta il cedente, le aste restano uguali */
  function camEdit(id: string, fn: (c: MCam) => boolean | void, base?: number): boolean {
    const c = camOf(doc, id)!, was = camMotion(doc, c);
    if (fn(c) === false) return false;
    if (!was) return true;
    const want = base ?? was.base, now = camMotion(doc, c);
    if (now && Math.abs(now.base - want) < 1e-9) return true;
    // una legge ricavata cambia un po' con la posizione del cedente: si ripete finché il raggio è quello chiesto
    for (let i = 0; i < (motionOf(doc, id) ? 6 : 1); i++) {
      const q = withBase(doc, id, want);
      if (!q || !place(q, "questi valori")) { if (!q) toast("Con questi valori il cedente non arriva sulla camma: misura non cambiata"); return false; }
      const m = camMotion(doc, c);
      if (!m) { toast("Con questi valori la camma non si può costruire: misura non cambiata"); return false; }
      if (Math.abs(m.base - want) < 1e-6) break;
    }
    return true;
  }
  /** blocca il raggio base al valore di adesso, o lo libera */
  function lockBase(id: string, on: boolean) {
    edit(() => { const c = camOf(doc, id)!, m = camMotion(doc, c); if (!on) delete c.base; else if (m && m.base > 0) c.base = tidy(m.base); else return false; });
  }
  /** raggio base: bloccato si legge soltanto, come le coordinate di una cerniera con il vincolo Fisso */
  function baseField(c: MCam, m: CamView, name?: string) {
    const label = c.linear ? "Altezza base" : "Raggio base";
    return c.base !== undefined ? fixedField(label, c.base, "mm", "Bloccato: per cambiarlo togli il blocco dal pannello della camma") : field(label, m.base, "mm", (n) => camEdit(c.id, () => {}, n), (n) => n > 0, name);
  }
  /** cambia tipo lasciando il cedente dov'è */
  function setCamType(id: string, type: CamType): boolean {
    const c = camOf(doc, id)!, was = camMotion(doc, c);
    c.type = type;
    if (type === "twin") c.base2 ??= Math.max(1, Math.round((was?.base ?? 20) * 2) / 2);
    if (type === "rib") c.rib ??= Math.max(1, Math.round(c.linear ? c.roller * 2 : (was?.base ?? 50) * 0.24) / 2);
    if (was && !camMotion(doc, c)) { toast("Qui questo tipo non si può costruire: sposta prima il cedente"); return false; }
    return true;
  }
  /** scambia punteria e leva oscillante tenendo rullo, raggio base e corsa. Solo se il cedente non muove altro, per non togliere pezzi non nominati */
  function setFollower(id: string, lever: boolean): boolean {
    const c = camOf(doc, id)!, was = camMotion(doc, c), Q = pointOf(doc, c.point)!, O = pointOf(doc, c.pivot)!, old = linksAt(doc, Q.id).filter((l) => l.id !== c.link), l = old[0];
    if (!was) { toast("Prima sistema la camma: il motivo è negli avvisi in alto"); return false; }
    const end = l && pointOf(doc, l.points.find((p) => p !== Q.id)!), own = (p: string) => linksAt(doc, p).length === 1 && !doc.cylinders.some((y) => y.a === p || y.b === p) && !doc.cams.some((k) => k.id !== id && (k.pivot === p || k.point === p)) && !doc.motors.some((m) => m.pivot === p);
    if (old.length > 1 || (l && (l.points.length > 2 || l.sketch || !own(Q.id) || !own(end!.id) || doc.guides.some((g) => g.on.type === "link" && g.on.link === l.id)))) {
      toast("Il cedente muove altri elementi o ha quote: prima scollegali e togli le quote nell'Editor, poi cambialo"); return false;
    }
    // carico e massa passano al rullo e al cedente nuovo
    const load = end && loadOf(doc, end.id), at = loadOf(doc, Q.id);
    if (load) setLoad(doc, Q.id, { fx: load.fx + (at?.fx ?? 0), fy: load.fy + (at?.fy ?? 0), resist: load.resist + (at?.resist ?? 0), mass: load.mass + (at?.mass ?? 0) });
    doc.guides = doc.guides.filter((g) => g.point !== Q.id && g.point !== end?.id);
    if (l) { doc.links = doc.links.filter((x) => x !== l); doc.points = doc.points.filter((p) => p !== end); }
    const P = dist(O, Q), size = was.linear ? was.pitch : P, [ux, uy] = was.linear ? [was.up.x, was.up.y] : [(Q.x - O.x) / P, (Q.y - O.y) / P];
    addFollower(Q, ux, uy, size, lever);
    // il cedente nuovo sta nei livelli di quello che sostituisce, o in quelli della camma
    const next = linksAt(doc, Q.id).find((x) => x.id !== c.link)!, tags = (l ?? linkOf(doc, c.link)!).layers;
    if (l?.mass) next.mass = l.mass;
    if (tags) next.layers = [...tags];
    prune(doc);
    const now = camMotion(doc, c);
    if (!now) { toast("Qui questo cedente non si può costruire: sposta prima il rullo"); return false; }
    const from = c.mm ? 1 : was.unit;
    delete c.mm;
    for (const s of c.law) s.to = Math.round((s.to * from * 10) / now.unit) / 10;
    const q = withBase(doc, id, was.base);
    if (!q || !place(q, "questo cedente")) return false;
    if (load) toast(`Il carico in ${end!.name} è passato al rullo ${Q.name}`);
    return true;
  }
  function lawChart(c: MCam): Node {
    const law = camLaw(doc, c);
    if (typeof law === "string") return note(law);
    const total = law.steps.reduce((a, s) => a + s, 0), now = law.phase, X = (v: number) => ((v * 360) / total).toFixed(2);
    const top = Math.max(1e-9, law.top) * 1.08, y = (v: number) => (78 - (v / top) * 74).toFixed(2), box = el("div");
    let at = 0, s = "";
    for (const t of law.steps) { at += t; if (at < total * 0.9999) s += `<line class="edge" x1="${X(at)}" x2="${X(at)}" y1="0" y2="80"/>`; }
    const curve = Array.from({ length: 361 }, (_, i) => `${i ? "L" : "M"}${i} ${y(law.at((Math.min(i, 359.9999) * total) / 360)[0])}`).join("");
    box.innerHTML = `<svg class="cam-chart" viewBox="0 0 360 80" preserveAspectRatio="none" role="img" aria-label="Legge di alzata della camma">${s}<line class="edge" x1="0" x2="360" y1="78" y2="78"/><path class="curve" d="${curve}"/><line class="now" x1="${X(now)}" x2="${X(now)}" y1="0" y2="80"/></svg>`;
    return box.firstElementChild!;
  }
  /** tratti della legge: gradi (o mm), alzata a fine tratto, legge di moto. In un giro, allungando un tratto si accorcia il successivo */
  function lawTable(c: MCam, unit: string): Node[] {
    const linear = !!c.linear, n = c.law.length, along = linear ? "Corsa mm" : "Gradi";
    const grid = el("div", { className: "cam-law" }, ...["", along, `Alzata ${unit}`, "Legge", ""].map((t) => el("span", { textContent: t })));
    const change = (fn: (law: MCamStep[]) => boolean | void) => edit(() => camEdit(c.id, (k) => fn(k.law)));
    const cell = (value: number, name: string, apply: (v: number, law: MCamStep[]) => boolean | void) => {
      const i = el("input", { type: "text", inputMode: "decimal", value: show(value) });
      i.setAttribute("aria-label", name);
      i.onchange = () => { const v = parseNum(i.value); if (!Number.isFinite(v) || v < 0) { i.classList.add("invalid"); toast("Valore non valido"); return; } change((law) => apply(v, law)); };
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
      return withSteps(i, { exact: value, test: (v) => v >= 0, limit: atLimit });
    };
    c.law.forEach((s, i) => {
      const before = i ? c.law[i - 1]!.to : linear ? 0 : c.law[c.law.length - 1]!.to, still = s.to === before, blend = isBlend(c.law, i, linear ? "line" : "loop");
      const kind = el("select", {}, ...(still || blend ? [el("option", { value: s.profile, textContent: still ? "Sosta" : "Raccordo" })] : PROFILES.map(([v, t]) => el("option", { value: v, textContent: t }))));
      kind.value = s.profile; kind.disabled = still || blend;
      kind.setAttribute("aria-label", `Legge del tratto ${i + 1}`);
      kind.onchange = () => change((law) => { setProfile(law[i]!, kind.value as Profile); });
      const rm = button("×", () => change((law) => { const [x] = law.splice(i, 1) as [MCamStep]; if (!linear) law[(i + n - 2) % (n - 1)]!.deg += x.deg; }));
      rm.title = linear ? "Togli il tratto" : "Togli il tratto: i suoi gradi passano al precedente"; rm.setAttribute("aria-label", `Togli il tratto ${i + 1}`); rm.disabled = n < 2;
      const deg = cell(s.deg, `${linear ? "Corsa" : "Gradi"} del tratto ${i + 1}`, (v, law) => {
        if (linear) { if (!(v > 0)) { toast("La corsa di un tratto deve essere maggiore di zero"); return false; } law[i]!.deg = v; return; }
        const next = law[(i + 1) % n]!, left = next.deg + s.deg - v;
        if (n < 2 || !(v > 0) || !(left > 1e-9)) { toast(n < 2 ? `Con un solo tratto i gradi sono 360` : `Al massimo ${show(next.deg + s.deg)}°: i gradi si prendono dal tratto successivo`); return false; }
        law[i]!.deg = v; next.deg = left;
      });
      grid.append(el("span", { textContent: String(i + 1) }), deg, cell(s.to, `Alzata a fine tratto ${i + 1}`, (v, law) => { law[i]!.to = v; }), kind, rm);
    });
    const add = button("Aggiungi tratto", () => change((law) => {
      // si divide a metà il tratto più lungo
      const i = law.reduce((b, s, j) => (s.deg > law[b]!.deg ? j : b), 0), s = law[i]!, from = i ? law[i - 1]!.to : linear ? 0 : law[law.length - 1]!.to;
      s.deg /= 2;
      law.splice(i, 0, { ...s, to: (from + s.to) / 2 });
    }));
    add.disabled = n >= 36;
    const T = camPeriod(doc, c), u = unit === "mm" ? "mm" : "°";
    return [lawsButton(c.id), grid, el("div", { className: "actions" }, add), ...constFields(c.law, linear ? "line" : "loop", { unit: u, rate: T ? 360 / T : 1, per: T ? "s" : linear ? "mm" : "°", keep: !linear, path: false, change: (fn) => changeLaw(c.id, fn, !linear) }), note(linear ? "L'alzata parte da zero e, finiti i tratti, resta all'ultimo valore. Un tratto che lascia uguale l'alzata è una sosta."
      : `I tratti fanno sempre 360°: allungandone uno si accorcia il successivo. Un tratto che lascia uguale l'alzata è una sosta.`)];
  }
  /** misure ricavate dal profilo, con in evidenza quelle fuori dai limiti consigliati */
  function camTable(c: MCam, m: NonNullable<ReturnType<typeof camMotion>>, first: [string, string][], press: string, last: [string, string, boolean?][] = []) {
    const r = camReport(c, m), rows: [string, string, boolean?][] = [...first];
    rows.push(["Angolo di pressione", press, r.press > pressLimit(m)], ["Raggio minimo profilo", r.radius === Infinity ? "–" : r.radius < 0 ? "sottotaglio" : `${fmt(r.radius, 1)} mm`, r.radius < 0]);
    if (m.mate) rows.push([c.type === "rib" || m.type === "slide" ? "Distanza tra i rulli" : "Angolo tra i bracci", `${show(m.mate.gap, 2)}${c.type === "twin" && m.type === "rocker" ? "°" : " mm"}`]);
    if (c.type === "rib") { const [lo, hi] = ribRange(c, m); rows.push(["Spessore reale", `da ${fmt(lo, 1)} a ${fmt(hi, 1)} mm`, lo < 0.5 * c.rib!]); }
    rows.push(...last);
    const t = table(rows.map(([a, b]): [string, string] => [a, b]));
    t.querySelectorAll("td:last-child").forEach((x, i) => x.classList.toggle("warn", !!rows[i]![2]));
    return t;
  }
  /** camma ricavata: che alzata serve, e la legge a tratti che le somiglia di più */
  function wantedCam(c: MCam, m: NonNullable<ReturnType<typeof camMotion>>, w: MMotion): Node[] {
    const name = targetName(doc, w.on), out: Node[] = [table([["Alzata", liftText(c, m)], ["Un giro", `${show(60 / Math.abs(motorAt(doc, c.link)!.rpm), 2)} s`]]),
      note(`Il profilo è quello esatto per il movimento voluto di ${name}. Si aggiorna quando cambi il movimento o le misure.`), button(`Movimento di ${name}…`, () => { sel = new Set([targetId(w.on)]); refresh(); }, "link")];
    const f = cycle && fixedOf(w), u = w.on.type === "turn" ? "°" : " mm";
    if (f && typeof f !== "string" && f.gap) out.push(note(`«Fissa» la trasforma in una legge a tratti modificabile: ${name} si scosta al massimo di ${fmt(f.gap.value, 2)}${u}.`),
      el("div", { className: "actions" }, button("Fissa come legge propria", () => { meant = true; edit(() => { doc = structuredClone(f.doc); }); toast(`${motionDrivers(w).map((x) => driverName(doc, x)).join(" e ")}: legge propria. Il movimento voluto di ${name} non c'è più`); })));
    return out;
  }
  function camPanel(c: MCam): Node[] {
    const wanted = c.linear ? undefined : motionOf(doc, c.id), m = camMotion(doc, c), f = followerOf(doc, c), roll = pointOf(doc, c.point)!.name, types = camTypes(c), at = c.linear ? "mm" : "°";
    const out: Node[] = [h2(`Camma ${c.name}`), nameField(doc.cams, c),
      choice("Tipo", c.type, (types.includes(c.type) ? types : [c.type, ...types]).map((t): [string, string] => [t, (c.linear && PLATE_NAMES[t]) || CAM_NAMES[t]]), (v) => setCamType(c.id, v as CamType))];
    if (f) out.push(choice("Cedente", f.type, [["slide", "Punteria"], ["rocker", "Leva oscillante"]], (v) => setFollower(c.id, v === "rocker")));
    if (c.linear && c.type === "rib") out.push(note("Una nervatura sulla piastra, stretta tra due rullini dello stesso cedente: uno lo spinge all'andata, l'altro al ritorno. Non serve una molla."));
    else if (CAM_NOTES[c.type]) out.push(note(CAM_NOTES[c.type]!));
    if (!m || !f) out.push(note(f ? "La camma così non si può costruire: il motivo è negli avvisi in alto." : `Il cedente ${roll} deve stare su una guida fissa, oppure su un'asta con una cerniera a telaio.`));
    else {
      const r = camReport(c, m);
      out.push(camTable(c, m, f.type === "rocker" ? [["Lunghezza della leva", `${show(m.unit * 180 / Math.PI, 2)} mm`], ...(wanted ? [] : [["Alzata massima", liftText(c, m)] as [string, string]])] : c.linear ? [] : [["Disassamento", `${show(m.offset, 2)} mm`]],
        `${fmt(r.press, 1)}° a ${fmt(r.pressAt, 0)}${c.linear ? " mm" : "°"}`),
        baseField(c, m), ...(m.base > 0 || c.base !== undefined ? [check(`Blocca ${c.linear ? "l'altezza" : "il raggio"} base`, c.base !== undefined, (v) => lockBase(c.id, v))] : []),
        ...(c.type === "twin" ? [field("Raggio base 2", c.base2 ?? m.base, "mm", (n) => camEdit(c.id, (k) => { k.base2 = n; }), (n) => n > 0)] : []),
        ...(c.type === "rib" ? [field("Spessore", c.rib!, "mm", (n) => { camOf(doc, c.id)!.rib = n; }, (n) => n > 0, "Spessore della nervatura")] : []),
        field("Raggio rullo", c.roller, "mm", (n) => camEdit(c.id, (k) => { k.roller = n; }), (n) => n >= 0),
        ...(c.linear ? [] : [button("Proponi il raggio base", () => proposeRadius(c.id), "link")]),
        ...(wanted ? [] : [field("Parte da", c.phase, at, (n) => {
          if (c.linear) return camEdit(c.id, (k) => { k.phase = n; });
          let d = (n - c.phase) % 360; if (d > 180) d -= 360; else if (d < -180) d += 360;
          return place(withRotation(doc, c.link, c.pivot, d * m.dir), `la camma a ${show(n)}°`) && void (camOf(doc, c.id)!.phase = tidyTurn(n));
        }, Number.isFinite, c.linear ? "Punto di partenza della camma" : "Angolo di partenza della camma")]),
        ...(c.linear ? [choice("Avanza verso", c.cw ? "cw" : "ccw", [["ccw", towards(m.along, !!c.cw)], ["cw", towards(m.along, !c.cw)]], (v) => { const k = camOf(doc, c.id)!; if (v === "cw") k.cw = true; else delete k.cw; })] : []),
        h3("Legge di alzata"), ...sourceField(c.id),
        ...(f.type === "rocker" ? [choice("Alzata in", c.mm ? "mm" : "deg", [["deg", "Gradi della leva"], ["mm", "Millimetri al rullo"]], (v) => setLiftUnit(c.id, v === "mm"))] : []),
        lawChart(c), ...(wanted ? wantedCam(c, m, wanted) : lawTable(c, f.type === "slide" || c.mm ? "mm" : "°")));
    }
    if (!m && wanted) out.push(...sourceField(c.id));
    const motor = motorAt(doc, c.link);
    if (!c.linear) out.push(...shaftFields(c.link, c.id), h3("Motore"), ...motorCheck(linkOf(doc, c.link)?.shaft, motor), ...(motor ? motorFields(motor) : []));
    out.push(...jointList(c.id));
    out.push(el("div", { className: "actions" }, button("Elimina camma", () => runCommand("delete"), "danger")));
    return out;
  }
  /** nome della direzione sul foglio, o della sua opposta */
  function towards(a: Pt, back: boolean): string {
    const x = back ? -a.x : a.x, y = back ? -a.y : a.y;
    return Math.abs(x) >= Math.abs(y) ? (x > 0 ? "Destra" : "Sinistra") : y > 0 ? "Alto" : "Basso";
  }
  /** larghezza del contorno automatico e, con un contorno chiuso, spessore e materiale per la massa */
  function contourFields(l: MLink): Node[] {
    const own = hasOutline(l), c = contourOf(doc, l), full = contourMoments(doc, l), out: Node[] = [h3("Contorno")];
    const put = (k: "width" | "thick" | "density", n: number) => { const x = linkOf(doc, l.id)!; if (n) x[k] = n; else delete x[k]; };
    if (!own) out.push(field("Larghezza", l.width ?? 0, "mm", (n) => put("width", n), (n) => n >= 0 && n <= 1e4));
    if (!c) return [...out, note("Con una larghezza l'elemento si disegna in misura, con le estremità tonde. Per un contorno a piacere aprilo nell'Editor.")];
    const wide = own ? [] : slotsOf(doc, l.id).filter((s) => s.width >= l.width!);
    if (wide.length) out.push(note(`${wide.length > 1 ? "Le asole" : "L'asola"} ${wide.map((s) => s.name).join(", ")} ${wide.length > 1 ? "sono larghe" : "è larga"} quanto il contorno o di più: aumenta la larghezza.`));
    if (!full) return [...out, note("Il contorno non è chiuso: la massa resta quella scritta, distribuita tra i punti.")];
    out.push(field("Spessore", l.thick ?? 0, "mm", (n) => put("thick", n), (n) => n >= 0 && n <= 1e4));
    if (!l.thick) return [...out, note("Con lo spessore la massa si calcola da sola.")];
    const kind = MATERIALS.find(([, d]) => d === (l.density ?? STEEL));
    return [...out, choice("Materiale", kind ? String(kind[1]) : "", [...MATERIALS.map(([t, d]): [string, string] => [String(d), t]), ...(kind ? [] : [["", "Altro"] as [string, string]])], (v) => (v ? put("density", +v === STEEL ? 0 : +v) : false)),
      field("Densità", l.density ?? STEEL, "kg/m³", (n) => put("density", n === STEEL ? 0 : n), (n) => n > 0 && n <= 3e4)];
  }
  function linkPanel(l: MLink): Node[] {
    const out: Node[] = [h2(linkTitle(l)), nameField(doc.links, l),
      ...measureFields(l), sketchNote(l), el("div", { className: "actions" }, button("Apri Editor", () => editElement(l.id), "primary"))];
    for (const k of slotsOf(doc, l.id)) out.push(h3(`Asola ${k.name}`), ...slotFields(k));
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
      const m = motorAt(doc, l.id);
      out.push(...shaftFields(l.id), ...motorCheck(l.shaft, m));
      if (m) out.push(...motorFields(m));
      out.push(...motionFields({ type: "turn", link: l.id, pivot }));
    } else out.push(table([["Angolo", `${show(deg, 2)}°`]]));
    out.push(...jointList(l.id));
    out.push(...contourFields(l));
    const kg = computedMass(doc, l);
    if (grounds < l.points.length) out.push(h3("Carichi"), kg !== null ? fixedField("Massa", kg, "kg", "Calcolata da contorno, spessore e densità. Per scriverla togli lo spessore") : field("Massa", l.mass ?? 0, "kg", (n) => { const x = linkOf(doc, l.id)!; if (n) x.mass = n; else delete x.mass; }, (n) => n >= 0));
    out.push(el("div", { className: "actions" }, button("Elimina", () => runCommand("delete"), "danger")));
    return out;
  }
  /** misure di un'asola: larghezza, posizione lungo la base del corpo, lunghezza (o raggio e apertura) */
  function slotFields(k: MSlot): Node[] {
    const l = linkOf(doc, k.link)!, [a, b] = basePair(doc, l.id), w = pathOfSlot(k), name = `${pointOf(doc, a)!.name}–${pointOf(doc, b)!.name}`;
    const L = (id: string): Pt => { const [x, y] = localOf(doc, l.id, id); return { x, y }; }, A = L(k.a), B = L(k.b);
    const deg = w.arc ? ((w.length / w.radius) * 180) / Math.PI : 0;
    if (isDefined(doc, l.id)) return [table([["Larghezza", `${show(k.width)} mm`], w.arc ? ["Raggio", `${show(w.radius)} mm`] : ["Interasse", `${show(w.length)} mm`], ...(w.arc ? [["Apertura", `${show(deg)}°`] as [string, string]] : [])])];
    const reshape = (to: Record<string, Pt>) => place(withMeasure(doc, { link: l.id, shape: new Map(l.points.map((id) => [id, to[id] ?? L(id)])) }), "questa asola") && sketchFits();
    /** la costruzione segue l'asola; se le quote dell'elemento non lo permettono la modifica non vale */
    const sketchFits = () => {
      const x = linkOf(doc, l.id)!, s = x.sketch?.cons.length ? follow(shapeOf(doc, l.id)) : null;
      if (s) x.sketch = s.sketch; else if (x.sketch?.cons.length) { toast("Le quote e i vincoli dell'elemento non permettono questa misura"); return false; }
      return true;
    };
    const out: Node[] = [field("Larghezza", k.width, "mm", (n) => { slotOf(doc, k.id)!.width = n; }, (n) => n > 0, `Larghezza ${k.name}`)];
    if (w.arc) {
      const c = L(k.c!), t = Math.atan2(A.y - c.y, A.x - c.x), on = (r: number, ang: number): Pt => ({ x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang) }), sweep = (w.arc.dir * w.length) / w.radius;
      out.push(field("Raggio", w.radius, "mm", (r) => reshape({ [k.a]: on(r, t), [k.b]: on(r, t + sweep) }), (n) => n > 0, `Raggio ${k.name}`),
        field("Apertura", deg, "°", (n) => reshape({ [k.b]: on(w.radius, t + (w.arc!.dir * n * Math.PI) / 180) }), (n) => n > 0 && n < 180, `Apertura ${k.name}`));
    } else {
      const ux = (B.x - A.x) / (w.length || 1), uy = (B.y - A.y) / (w.length || 1);
      const shift = (dx: number, dy: number) => reshape({ [k.a]: { x: A.x + dx, y: A.y + dy }, [k.b]: { x: B.x + dx, y: B.y + dy } });
      out.push(field("Interasse", w.length, "mm", (n) => reshape({ [k.b]: { x: A.x + ux * n, y: A.y + uy * n } }), (n) => n > 0, `Interasse ${k.name}`),
        field(`Inizio lungo ${name}`, A.x, "mm", (n) => shift(n - A.x, 0), Number.isFinite, `Inizio ${k.name}`), field("Inizio di lato", A.y, "mm", (n) => shift(0, n - A.y), Number.isFinite, `Lato ${k.name}`));
    }
    const centers = corePoints(doc, l).filter((id) => dist(pointOf(doc, id)!, pointOf(doc, k.a)!) > 1e-6 && dist(pointOf(doc, id)!, pointOf(doc, k.b)!) > 1e-6);
    out.push(choice("Forma", k.c ?? "", [["", "Diritta"], ...centers.map((id): [string, string] => [id, `Arco con centro ${pointOf(doc, id)!.name}`])], (v) => {
      const s = slotOf(doc, k.id)!, P = pointOf(doc, s.b)!;
      if (!v) { delete s.c; return; }
      s.c = v;
      const c = pointOf(doc, v)!, r = dist(pointOf(doc, s.a)!, c), q = dist(P, c);
      P.x = c.x + ((P.x - c.x) * r) / q; P.y = c.y + ((P.y - c.y) * r) / q;
    }));
    return out;
  }
  function slotPanel(k: MSlot): Node[] {
    const l = linkOf(doc, k.link)!, joints = jointList(k.id), pins = doc.guides.filter((g) => g.on.type === "slot" && g.on.slot === k.id).map((g) => pointOf(doc, g.point)!.name);
    return [h2(`Asola ${k.name}`), table([["Elemento", linkTitle(l)], ["Perni", pins.join(", ") || "nessuno"]]), ...slotFields(k),
      ...(pins.length ? [] : [note("Trascina un punto di un'altra asta sull'asola per farcelo scorrere.")]), sketchNote(l), ...joints,
      el("div", { className: "actions" }, button("Apri Editor", () => editElement(l.id), "primary"), ...(isDefined(doc, l.id) ? [] : [button("Elimina asola", () => runCommand("delete"), "danger")]))];
  }
  /** misure tra due elementi scelti insieme */
  function pairFields(): Node[] {
    const ids = [...sel];
    if (ids.length !== 2) return [];
    const [a, b] = ids as [string, string], la = linkOf(doc, a), lb = linkOf(doc, b), pa = pointOf(doc, a), pb = pointOf(doc, b);
    if (la && lb) {
      const v = linkAngle(doc, a, b), dir = (l: MLink) => basePair(doc, l.id).map((id) => pointOf(doc, id)!.name).join("→");
      return [h3("Angolo tra i due elementi"), field(`Da ${dir(la)} a ${dir(lb)}`, v, "°", (n) => place(withPose(doc, { type: "angle", a, b }, n), `l'angolo ${show(n)}°`), (n) => Math.abs(n) <= 360, "Angolo tra i due elementi"), note("Le aste restano uguali: cambia solo la posizione del meccanismo.")];
    }
    if (pa && pb) {
      const both = pa.kind === "ground" && pb.kind === "ground";
      return [h3(`Distanza ${pa.name}–${pb.name}`), field("Distanza", dist(pa, pb), "mm", (n) => {
        if (!both) return place(withPose(doc, { type: "distance", a, b }, n), `la distanza ${show(n)} mm`);
        // due cerniere a telaio: si sposta la seconda, le aste restano uguali
        const A = pointOf(doc, a)!, B = pointOf(doc, b)!, k = n / dist(A, B), to = { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k };
        if (B.locked) { toast(`La cerniera ${B.name} ha il vincolo Fisso: toglilo dal suo pannello per spostarla`); return false; }
        return place(withGround(doc, b, to), `la distanza ${show(n)} mm`) && void Object.assign(pointOf(doc, b)!, to);
      }, (n) => n > 0, "Distanza tra i due punti"), table([["Orizzontale", `${show(Math.abs(pa.x - pb.x))} mm`], ["Verticale", `${show(Math.abs(pa.y - pb.y))} mm`]])];
    }
    return [];
  }
  /** ambiente dello scheletro: il meccanismo resta in trasparenza e non si può toccare */
  function editSkeleton(load = false) {
    if (sim) setMode(false);
    setTool("select"); caught = null;
    $("#toast").classList.remove("show");
    const still = { ...doc, loads: [] }, show = seen;
    openSkeleton({ ...doc, points: shown(doc.points) }, (k) => imageTag() + drawMechanism(still, (id) => pointOf(still, id)!, { k, show, names: true }), (shape) => {
      edit(() => { if (isEmptySketch(shape.sketch)) delete doc.skeleton; else doc.skeleton = shape.sketch; }, true);
      showSkeleton(true);
      syncView(); renderPalette(); refresh(); fit();
      return null;
    }, load);
  }
  /** editor di una trasmissione: posizione, diametro e lato di ogni centro, con il meccanismo in trasparenza */
  function editBelt(id: string) {
    if (sim) setMode(false);
    $("#toast").classList.remove("show");
    const b = beltOf(doc, id)!, o = pointOf(doc, b.wheels[0]!.point)!, still: MechDoc = { ...doc, loads: [], belts: doc.belts.filter((x) => x !== b) }, show = seen;
    openBelt(doc, b, (k) => drawMechanism(still, (p) => { const q = pointOf(still, p)!; return { x: q.x - o.x, y: q.y - o.y }; }, { k, show, names: true }), (shape) => {
      let no: string | null = null;
      edit(() => {
        const r = applyBelt(doc, id, shape);
        if (typeof r === "string") { no = r; return false; }
        doc = r.doc; sel = new Set([id]);
        if (r.lost.length) toast(yielded(r.lost).slice(2));
      }, true);
      if (!no) fit();
      return no;
    });
  }
  /** editor: quote e vincoli di un solo elemento */
  function editElement(id: string) {
    if (sim) setMode(false);
    $("#toast").classList.remove("show");
    openElement(doc, id, (shape) => {
      let no: string | null = null;
      edit(() => { no = putShape(id, shape); if (no) return false; sel = new Set([id]); }, true);
      if (!no) fit();
      return no;
    });
  }
  /** parte nuova da un DXF: nell'Editor si mettono i fori, poi arriva sul foglio accanto a quello che c'è */
  function importPart() {
    if (sim) setMode(false);
    pickDxf(MAX_PART, (list) => {
      $("#toast").classList.remove("show");
      openPart(doc, withIds(list), (s) => {
        const src = emptyDoc(), id = "l1", turn = degrees(Math.atan2(s.points[1]!.y, s.points[1]!.x));
        src.points = s.points.map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, kind: "free", trace: false }));
        src.links = [{ id, name: "1", points: s.points.map((p) => p.id), sketch: { ...s.sketch, turn } }];
        src.slots = s.slots.map((k) => ({ ...k, link: id }));
        edit(() => {
          const pos = (p: string) => pointOf(doc, p)!, a = bounds([...doc.points, ...partExtent(doc, doc.links, pos)]), b = bounds([...src.points, ...partExtent(src, src.links, (p) => pointOf(src, p)!)])!;
          mergeDoc(doc, src, a ? Math.ceil((a.x1 - b.x0 + 30) / 10) * 10 : 0, 0);
          sel = new Set([doc.links[doc.links.length - 1]!.id]);
        });
        setTool("select"); refresh(); fit();
        return null;
      });
    }, toast);
  }
  /** chi si sposta quando cambiano i denti: si dice prima */
  function gearNote(b: MBelt, lead?: MBeltWheel): Node {
    const name = (w: MBeltWheel) => pointOf(doc, w.point)!.name, still = lead ?? b.wheels[0]!, idle = b.wheels.filter((w) => !w.link), locked = b.wheels.filter((w) => pointOf(doc, w.point)!.locked);
    return note(`L'interasse dipende da modulo e denti. Se li cambi ${idle.length && idle.length < b.wheels.length - 1 ? `si sposta prima il rinvio ${listing(idle.map(name))}, e se non basta anche le altre ruote. ${name(still)} resta` : `si sposta ${listing(b.wheels.filter((w) => w !== still).map(name))} con quello che c'è montato, e ${name(still)} resta`} al suo posto. ${locked.length ? `Con il vincolo Fisso non si ${locked.length > 1 ? "muovono" : "muove"} ${listing(locked.map(name))}.` : "Per tenere fermo un altro centro dagli il vincolo Fisso."}`);
  }
  /** denti e dentatura di una ruota */
  function gearFields(b: MBelt, w: MBeltWheel): Node[] {
    const i = b.wheels.indexOf(w), p = pointOf(doc, w.point)!;
    return [field("Denti", w.z!, "", (n) => { gearEdit(b.id, (g) => { g.wheels[i]!.z = n; }); }, isTeeth, `Denti in ${p.name}`, now, { whole: true }),
      choice(`Dentatura in ${p.name}`, w.ring ? "ring" : "", [["", "Esterna"], ["ring", "Interna (corona)"]], (v) => { gearEdit(b.id, (g) => { const x = g.wheels[i]!; if (v) x.ring = true; else delete x.ring; }); }, now),
      ...(!w.ring && w.z! < 17 ? [note("Con meno di 17 denti il profilo normale a 20° è indebolito alla base (sottotaglio).")] : [])];
  }
  function gearRows(b: MBelt, w: MBeltWheel): [string, string][] {
    const i = b.wheels.indexOf(w), next = b.wheels[i + 1];
    return b.module ? [["Diametro primitivo", `${show(w.d)} mm`], ...(next ? [[`Interasse ${pointOf(doc, w.point)!.name}–${pointOf(doc, next.point)!.name}`, `${show(meshSpan(w, next))} mm`] as [string, string]] : [])] : [];
  }
  /** albero su cui è montata una ruota: si può scegliere ogni albero del disegno, e i supporti ancora vuoti */
  function mountField(b: MBelt, w: MBeltWheel): Node {
    const p = pointOf(doc, w.point)!, taken = new Set(b.wheels.filter((x) => x !== w).map((x) => x.point)), free = doc.points.filter((q) => q.kind === "ground" && !taken.has(q.id));
    const text = (s: MShaft) => { const [name, ...more] = shaftText(s).split(", "); return `${name} in ${pointOf(doc, s.at)!.name}, ${isRoller(doc, s.id) ? "folle" : more.join(", ")}`; };
    const on = [p, ...free.filter((q) => q !== p)].flatMap((q) => shaftsAt(doc, q.id)), bare = free.filter((q) => q !== p && !shaftsAt(doc, q.id).length);
    const f = choice(`Montata su, in ${p.name}`, w.shaft ?? "", [...on.map((s): [string, string] => [s.id, text(s)]), ...(w.idle ? [] : [["", `Un albero folle suo in ${p.name}`] as [string, string]]), ...bare.map((q): [string, string] => [q.id, `Supporto ${q.name}, senza alberi`])], (v) => {
      if (v) mount(b, w.point, v, f); else edit(() => { setWheel(doc, beltOf(doc, b.id)!.wheels.find((x) => x.point === w.point)!, null); });
    }, now);
    f.querySelector("span")!.textContent = "Montata su";
    return f;
  }
  /** pannello di una trasmissione: centri, diametri, lato della cinghia e rapporti */
  function beltPanel(b: MBelt): Node[] {
    const get = () => beltOf(doc, b.id)!, run = beltRun(doc, b), motorOf = (w: MBeltWheel) => { const s = wheelShaft(doc, w); return s ? motorOn(doc, s) : undefined; };
    const lead = leadWheel(doc, b), by = lead && netSource(doc, wheelShaft(doc, lead)!)?.motor, out: Node[] = [h2(`${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`), nameField(doc.belts, b)];
    const shafts = b.wheels.filter((w) => wheelShaft(doc, w)), nameAt = (w: MBeltWheel) => pointOf(doc, w.point)!.name;
    if (lead && by && motionOf(doc, by.id)) out.push(note(`Il moto arriva dal motore ${by.name}, che segue un movimento voluto.`));
    else if (lead && by) {
      const m = motorOf(lead)!;
      out.push(choice("Motrice", lead.point, shafts.map((w): [string, string] => [w.point, `${nameAt(w)}, ${shaftText(shaftOf(doc, wheelShaft(doc, w)!)!)}`]), (v) => {
        const w = get().wheels.find((x) => x.point === v)!;
        const crew = [leadOf(doc, m)?.name ?? "", ...followers(doc, m.id).map((x) => x.name!)].filter(Boolean);
        leadFrom(doc, wheelShaft(doc, w)!);
        toast(`Il motore ${m.name} ora è in ${nameAt(w)}: le velocità restano quelle di prima${crew.length ? `, ma non è più legato a ${listing(crew)}` : ""}`);
      }));
    } else if (lead) out.push(note(`Il moto arriva dal meccanismo, attraverso ${shaftOf(doc, wheelShaft(doc, lead)!)!.name} in ${nameAt(lead)}. Non serve un motore.`));
    else if (shafts.length) out.push(el("div", { className: "actions" }, button(`Metti un motore in ${nameAt(shafts[0]!)}`, () => edit(() => putMotor(wheelShaft(doc, shafts[0]!)!)))));
    out.push(typeof run === "string" ? note(run.replace(/^./, (c) => c.toUpperCase()) + ".") : b.module ? gearNote(b, lead) : table([["Lunghezza della cinghia", `${fmt(run.length, 1)} mm`]]));
    if (b.module) out.push(field("Modulo", b.module, "mm", (n) => { gearEdit(b.id, (g) => { g.module = n; }); }, isModule, "Modulo", now, { step: MODULE_STEP }),
      button("Cambia modulo e denti insieme…", (e) => {
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect(), change = (m: number, z: number[]) => applyGears(doc, b.id, (g) => { g.module = m; g.wheels.forEach((w, i) => { w.z = z[i]!; }); });
        askGears({ x: box.left - 340, y: box.top }, `Dati delle ruote di ${b.name}`, "Applica", b.module!, b.wheels.map((w): [string, number] => [`Denti in ${nameAt(w)}`, w.z!]), (m, z) => ({ id: b.id, r: change(m, z) }), (m, z) => { gearApply(() => change(m, z)); });
      }, "link"));
    for (const w of b.wheels) {
      const at = () => get().wheels.find((x) => x.point === w.point)!, p = pointOf(doc, w.point)!, m = motorOf(w), stop = typeof run === "string" ? null : run.stops.find((s) => s.point === w.point)!;
      const shaft = wheelShaft(doc, w), r = lead && shaft && w !== lead ? beltRatio(lead, w) : null;
      out.push(h3(`Centro ${p.name}${w === lead ? ", motrice" : shaft ? "" : ", folle"}`),
        ...(b.module ? gearFields(b, w) : [field("Diametro", w.d, "mm", (n) => { at().d = n; }, (n) => n > 0 && n <= 1e5, `Diametro in ${p.name}`),
          choice(`Cinghia in ${p.name}`, w.out ? "out" : "", [["", "Dentro"], ["out", "Fuori, al contrario"]], (v) => { if (v) at().out = true; else delete at().out; })]),
        mountField(b, w),
        table([...gearRows(b, w), ...(m && !m.law && !m.swing ? [["Velocità", turnText(m.rpm)] as [string, string]] : []), ...(r ? [["Giri per ogni giro della motrice", `${show(Math.abs(r))}${r < 0 ? ", al contrario" : ""}`] as [string, string]] : []), ...(stop ? [["Avvolgimento", `${fmt((stop.wrap * 180) / Math.PI, 0)}°`] as [string, string]] : [])]),
        ...(canDropWheel(b, w) ? [button(`Togli il centro ${p.name}`, () => dropWheel(b.id, w.point), "link")] : []));
    }
    out.push(note(b.module ? "I denti disegnati sono schematici, la primitiva è a tratto e punto. Gioco, rendimento e spinta dei denti sui perni non sono calcolati." : "Per una catena il diametro è quello primitivo. La cinghia non slitta e il suo tiro sui perni non è calcolato."),
      el("div", { className: "actions" }, button(b.module ? "Aggiungi una ruota" : "Aggiungi un centro", () => { setTool(b.module ? "gear" : "belt"); growing = b.id; if (rail !== "draw") { rail = "draw"; } renderPalette(); refresh(); }), button("Apri Editor", () => editBelt(b.id), "primary"), button("Elimina", () => runCommand("delete"), "danger")));
    return out;
  }
  /** di un treno di ingranaggi si toglie solo una ruota in fondo; due centri servono sempre */
  const canDropWheel = (b: MBelt, w: MBeltWheel) => b.wheels.length > 2 && (!b.module || w === b.wheels[0] || w === b.wheels[b.wheels.length - 1]);
  function dropWheel(belt: string, point: string) {
    const { name } = pointOf(doc, point)!;
    edit(() => { const g = beltOf(doc, belt)!; leaveShafts(doc, g.wheels.filter((x) => x.point === point)); g.wheels = g.wheels.filter((x) => x.point !== point); });
    toast(`${name} non è più nella trasmissione. Supporto e albero restano sul foglio`);
  }
  function docPanel(): Node[] {
    const out: Node[] = [h2("Meccanismo"), textField("Nome", doc.name, (s) => { doc.name = s; })];
    if (!doc.points.length) {
      out.push(note("Il foglio è vuoto. Scegli un meccanismo dalla sezione Pronti, oppure disegna le aste dalla sezione Disegna."));
      return out;
    }
    const fam = describe(doc);
    out.push(table([...(fam ? [["Tipo", fam] as [string, string]] : []), ["Gradi di libertà", String(info.dof)], ["Azionamenti", String(info.drivers)]]));
    const rods = shown(doc.links).filter((l) => !isCamBody(doc, l));
    if (rods.length) out.push(h3("Misure"), ...rods.flatMap((l) => measureFields(l, true)));
    const gr = shown(doc.points).filter((p) => p.kind === "ground");
    if (gr.length > 1) out.push(table(gr.slice(1).map((p) => [`Telaio ${gr[0]!.name}–${p.name}`, `${show(dist(gr[0]!, p))} mm`])));
    out.push(...commonMotor(shown(doc.motors), "Ogni motore ha il suo comando. Per dare a tutti lo stesso scegli quale seguire."));
    out.push(...motorSections(false));
    const axles = shaftInfos(doc).filter((s) => sees(s.id));
    if (axles.length) out.push(h3("Alberi"), el("ul", { className: "joints" }, ...axles.map((s) => {
      const b = button("Apri", () => openShaft(s.id));
      b.setAttribute("aria-label", `Apri: albero ${s.name}`);
      return el("li", {}, el("span", { textContent: `${s.name} in ${pointOf(doc, s.at)!.name}: ${s.links.length ? bodies(s.links) : "vuoto"}. ${motionText(s.id)}` }), b);
    })));
    for (const s of shown(doc.slides)) out.push(h3(`Attuatore ${s.name}`), button(`Movimento di ${pointOf(doc, s.point)!.name}…`, () => { sel = new Set([s.point]); refresh(); }, "link"));
    for (const m of shown(doc.motions)) out.push(h3(`Movimento voluto di ${targetName(doc, m.on)}`), table([["Ricava", isDriving(m) ? motionDrivers(m).map((x) => driverName(doc, x)).join(" e ") : "niente (sospeso)"]]), button("Posizioni e tempi…", () => { sel = new Set([targetId(m.on)]); refresh(); }, "link"));
    for (const c of shown(doc.cylinders)) if (c.axis || motionOf(doc, c.id)) out.push(h3(driverName(doc, c.id)), button("Movimento e misure…", () => { sel = new Set([c.id]); refresh(); }, "link")); else out.push(h3(`Cilindro ${c.name}`), c.hold ? fixedField("Corsa", c.stroke, "mm", "Bloccata: si sblocca dal pannello del cilindro") : field("Corsa", c.stroke, "mm", (n) => { cylinderOf(doc, c.id)!.stroke = n; }, (n) => n > 0, `Corsa ${c.name}`), button("Ciclo e misure…", () => { sel = new Set([c.id]); refresh(); }, "link"));
    for (const r of shown(doc.springs)) out.push(h3(springTitle(r)), button("Dati e forza…", () => { sel = new Set([r.id]); refresh(); }, "link"));
    for (const t of shown(doc.torsions)) out.push(h3(`Molla ${t.name}`), button("Dati e coppia…", () => { sel = new Set([t.id]); refresh(); }, "link"));
    for (const b of shown(doc.belts)) out.push(h3(`${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`), button(b.module ? "Denti e rapporti…" : "Diametri e rapporti…", () => { sel = new Set([b.id]); refresh(); }, "link"));
    for (const c of shown(doc.cams)) { const m = camMotion(doc, c); if (m) out.push(h3(`Camma ${c.name}`), baseField(c, m, `Raggio base ${c.name}`), button("Legge e misure…", () => { sel = new Set([c.id]); refresh(); }, "link")); }
    if (hasLoads(doc)) out.push(h3("Forze"), check("Il peso agisce verso il basso", doc.gravity, (v) => edit(() => { doc.gravity = v; })),
      check("Attrito nei perni e nelle guide", !!doc.friction, (v) => { if (!v && doc.friction!.own.length) toast(`Tolti anche i valori diversi in ${listing(doc.friction!.own.map((o) => pointOf(doc, o.point)!.name))}. Annulla li riporta`); edit(() => { if (v) doc.friction = { ...NEW_FRICTION, own: [] }; else delete doc.friction; }); }),
      ...(doc.friction ? [...rubFields(doc.friction, () => doc.friction!), ...(doc.friction.own.length ? [note(`Valori diversi in ${listing(doc.friction.own.map((o) => pointOf(doc, o.point)!.name))}.`)] : [])] : []));
    return out;
  }
  /** posizione del ciclo in cui cade un valore: gradi di manovella, o secondi */
  const when = (d: MechDoc, c: Cycle, i: number) => { const s = c.samples[i]!; return c.byAngle ? `a ${fmt(crankAngle(d, s.angle), 1)}°` : `a ${fmt(s.t, 2)} s`; };
  const muOf = (d: MechDoc, c: Cycle): number[] | null => { const f = family(d); return f && c.samples.map((s) => transmission(d, c, s, f)); };
  function resultPanel(): Node[] {
    const c = cycle!, out: Node[] = [h2("Risultati")];
    const deg = (n: number) => `${fmt(n, 1)}°`, wild = !!c.limits || c.stop !== null, F = forces(), ref = reference();
    out.push(table([["Ciclo", `${fmt(c.period, 3)} s`], ...(c.limits ? [["Corsa del motore", deg(c.limits.max - c.limits.min)] as [string, string]] : [])]));
    if (wild) out.push(note("Vicino al blocco velocità e forze crescono senza limite: i massimi non sono significativi."));
    if (F && !wild && c.samples.some((s) => s.weak)) out.push(note("Il meccanismo passa da posizioni con le aste allineate. Lì, con aste perfettamente rigide, le reazioni crescerebbero senza limite: entro 3° da quelle posizioni le forze sono ricavate dai valori vicini e i massimi non le considerano."));
    if (ref) out.push(compareTable(ref));
    if (seen) out.push(note("Il calcolo comprende tutto il foglio. Qui e nel grafico ci sono solo gli elementi visibili: li scelgono i livelli e il filtro per tipo."));
    if (shown(doc.springs).length || shown(doc.torsions).length) {
      if (hasSprings()) out.push(...springGain());
      for (const r of shown(doc.springs)) out.push(h3(springTitle(r)), ...(r.type === "damp" ? damperRows(r) : springRows(r)), button(`Regola ${r.name} in Disegno…`, () => { setMode(false); sel = new Set([r.id]); refresh(); }, "link"));
      for (const t of shown(doc.torsions)) out.push(h3(`Molla ${t.name}`), ...torsionRows(t), button(`Regola ${t.name} in Disegno…`, () => { setMode(false); sel = new Set([t.id]); refresh(); }, "link"));
    }
    out.push(...lossCard());
    for (const y of shown(doc.cylinders)) {
      const L = c.samples.map((s) => cylinderLength(c, s, y)), e = extremes(L), f = F?.drivers.find((d) => d.id === y.id), x = f && !wild ? extremes(f.effort) : null;
      const full = y.axis || motionOf(doc, y.id) ? driveRows(driveSeries(doc, c, y.id)) : [["Corsa", `${fmt(e.max - e.min, 1)} mm`] as [string, string]];
      out.push(h3(driverName(doc, y.id)), table([...full, ["Lunghezza", `${fmt(e.min, 1)} … ${fmt(e.max, 1)} mm`],
        ...(x && x.max > 1e-6 ? [["Spinta massima", `${fmt(x.max, 1)} N ${when(doc, c, x.iMax)}`] as [string, string]] : []),
        ...(x && x.min < -1e-6 ? [["Tiro massimo", `${fmt(-x.min, 1)} N ${when(doc, c, x.iMin)}`] as [string, string]] : [])]));
    }
    for (const s of shown(doc.slides)) {
      const f = F?.drivers.find((d) => d.id === s.id), x = f && !wild ? extremes(f.effort.map(Math.abs)) : null;
      out.push(h3(`Attuatore ${s.name}`), table([...driveRows(driveSeries(doc, c, s.id)), ...(x ? [["Spinta massima", `${fmt(x.max, 1)} N ${when(doc, c, x.iMax)}`] as [string, string]] : [])]));
    }
    for (const g of motorGroups(doc)) { const m = g.find((x) => sees(x.id)); if (m && (!isSteady(doc, m) && !m.swing || motionOf(doc, m.id))) out.push(h3(`Movimento: ${driverName(doc, g[0]!.id).replace(/^M/, "m")}`), table(driveRows(driveSeries(doc, c, m.id)))); }
    // coppia che la trasmissione porta a ogni albero: serve per scegliere cinghia o ruote
    const torqueOn = (shaft: string): [string, string][] => { const t = F!.shafts.find((x) => x.id === shaft); return t ? [[`Coppia su ${onShaft(shaft)}`, `${fmt(Math.max(...t.torque.map(Math.abs)), 3)} N·m`]] : []; };
    if (F && !wild) for (const d of driverTotals(doc, F).filter((x) => x.type === "motor" && x.shafts.some(sees))) {
      const t = extremes(d.effort.map(Math.abs)), w = extremes(d.power);
      const parts = d.shafts.length > 1 ? d.shafts.filter(sees).flatMap((id) => torqueOn(doc.motors.find((m) => m.id === id)!.shaft!)) : [];
      out.push(h3(d.name), table([["Coppia massima", `${fmt(t.max, 3)} N·m ${when(doc, c, t.iMax)}`], ["Potenza massima", `${fmt(w.max, 2)} W ${when(doc, c, w.iMax)}`], ...parts]));
    }
    const fed = F && !wild ? F.shafts.filter((x) => sees(x.id) && !motorMates(doc, motorOn(doc, x.id)?.id ?? "").length) : [];
    if (fed.length) out.push(h3("Alberi in trasmissione"), table(fed.flatMap((x) => torqueOn(x.id))));
    if (F && !wild) out.push(h3("Reazioni massime"), table([...F.joints.filter((j) => sees(j.point)).map((j): [string, string] => [hingeName(j.point), `${fmt(Math.max(...j.force), 1)} N`]),
      ...F.guides.filter((j) => sees(j.point)).map((j): [string, string] => [`Guida di ${pointOf(doc, j.point)!.name}`, `${fmt(Math.max(...j.force), 1)} N`])]));
    doc.cams.forEach((k, j) => {
      const m = camMotion(doc, k);
      if (!m || !sees(k.id)) return;
      const s = camSeries(doc, c, k), l = extremes(s.lift), p = extremes(s.press), x = F && !wild ? extremes(F.cams[j]!.force) : null, both = isPositive(k), other = k.type === "groove" ? "sull'altro fianco" : "sull'altro rullo";
      out.push(h3(`Camma ${k.name}`), camTable(k, m, [["Corsa del cedente", `${fmt(l.max - l.min, 2)} mm`]], `${deg(p.max)} ${when(doc, c, p.iMax)}`,
        !x ? [] : both ? [["Spinta massima", `${fmt(Math.max(0, x.max), 1)} N`], [`Spinta ${other}`, `${fmt(Math.max(0, -x.min), 1)} N`]] : [["Spinta massima", `${fmt(x.max, 1)} N ${when(doc, c, x.iMax)}`], ["Spinta minima", `${fmt(x.min, 1)} N ${when(doc, c, x.iMin)}`, x.min < -1e-6]]));
      if (x && x.min < -1e-6 && !both) out.push(note(`Dove la spinta è negativa il rullo si stacca dalla camma: serve una molla, o una molla più forte, oppure una camma che guida nei due versi.`));
    });
    const mu = muOf(doc, c);
    if (mu) {
      const e = extremes(mu), t = table([["Minimo", `${deg(e.min)} ${when(doc, c, e.iMin)}`]]);
      if (e.min < 40) t.querySelector("td:last-child")!.classList.add("warn");
      out.push(h3("Angolo di trasmissione"), t);
      if (e.min < 40) out.push(note("Sotto 40° il meccanismo trasmette male la spinta e può incepparsi."));
    }
    for (const g of shown(doc.guides)) {
      const t = travelOf(doc, c, g.point);
      if (!t || doc.cams.some((k) => k.point === g.point)) continue;
      out.push(h3(`Corsoio ${pointOf(doc, g.point)!.name}`), table([["Corsa", `${fmt(t.max - t.min, 2)} mm`], ...t.dead.slice(0, 6).map((d, i): [string, string] => [`Punto morto ${i + 1}`, `manovella a ${deg(d.angle)}`])]));
    }
    for (const g of shown(doc.guides)) {
      const u = slotUse(doc, c, g.point);
      if (u) out.push(h3(`Perno ${pointOf(doc, g.point)!.name} nell'asola ${u.name}`), table([["Corsa del perno", `${fmt(u.max - u.min, 2)} mm`], ["Margine all'inizio", `${fmt(Math.max(0, u.min), 2)} mm`], ["Margine alla fine", `${fmt(Math.max(0, u.length - u.max), 2)} mm`]]));
    }
    for (const p of shown(movingPoints(doc)).filter((q) => q.trace)) {
      const i = c.index.get(p.id)! * 2, xs = c.samples.map((s) => s.q[i]!), ys = c.samples.map((s) => s.q[i + 1]!), v = extremes(valuesOf(doc, c, "v", p.id)), a = extremes(valuesOf(doc, c, "a", p.id));
      const head = h3(`Punto ${p.name}`);
      const sw = el("span", { className: "swatch" });
      sw.style.background = colorOf(p.id);
      head.prepend(sw);
      out.push(head, table([["Ingombro X × Y", `${fmt(Math.max(...xs) - Math.min(...xs), 1)} × ${fmt(Math.max(...ys) - Math.min(...ys), 1)} mm`],
        ...(wild ? [] : [["Velocità massima", `${fmt(v.max, 3)} m/s ${when(doc, c, v.iMax)}`], ["Accelerazione massima", `${fmt(a.max, 2)} m/s² ${when(doc, c, a.iMax)}`]] as [string, string][])]));
    }
    const sw = shown(movingLinks(doc)).filter((l) => !isCamBody(doc, l)).flatMap((l): [string, string][] => { const w = swingOf(doc, c, l.id); return w === null ? [] : [[linkTitle(l), deg(w)]]; });
    if (sw.length) out.push(h3("Oscillazione delle aste"), table(sw));
    out.push(...motorSections(true));
    if (!hasLoads(doc)) out.push(note("Per coppie e forze aggiungi in Disegno un carico a un punto o una massa a un'asta."));
    out.push(note("Trascina un punto del disegno, il cursore in basso o il grafico per portare il meccanismo in una posizione precisa."));
    return out;
  }
  /** stesse grandezze per il meccanismo aperto e per la variante */
  function compareTable(ref: { doc: MechDoc; c: Cycle; name: string }): Node {
    const rows: [string, string, string][] = [];
    const both = (name: string, f: (d: MechDoc, c: Cycle) => number | null | undefined, dec: number, unit: string) => {
      const a = f(doc, cycle!), b = f(ref.doc, ref.c);
      if (a != null || b != null) rows.push([`${name} [${unit}]`, a == null ? "–" : fmt(a, dec), b == null ? "–" : fmt(b, dec)]);
    };
    both("Ciclo", (_, c) => c.period, 2, "s");
    for (const g of shown(doc.guides)) both(`Corsa ${pointOf(doc, g.point)!.name}`, (d, c) => { const t = c.index.has(g.point) ? travelOf(d, c, g.point) : null; return t && t.max - t.min; }, 2, "mm");
    for (const p of shown(movingPoints(doc)).filter((q) => q.trace)) {
      both(`Velocità max ${p.name}`, (_, c) => (c.index.has(p.id) ? peak(c, p.id, "v").value : null), 3, "m/s");
      both(`Acceler. max ${p.name}`, (_, c) => (c.index.has(p.id) ? peak(c, p.id, "a").value : null), 2, "m/s²");
    }
    both("Trasmissione min", (d, c) => { const m = muOf(d, c); return m && Math.min(...m); }, 1, "°");
    const most = (motor: boolean) => (d: MechDoc, c: Cycle) => { const f = d === doc ? forces() : computeForces(d, c), l = (f ? driverTotals(d, f) : []).filter((x) => (x.type === "motor") === motor); return l.length ? Math.max(...l.flatMap((x) => x.effort.map(Math.abs))) : null; };
    both("Coppia max", most(true), 3, "N·m");
    both("Spinta cilindri e attuatori max", most(false), 1, "N");
    const t = el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Aperto" }), el("th", { textContent: ref.name })), ...rows.map((r) => el("tr", {}, ...r.map((x) => el("td", { textContent: x })))));
    return el("div", {}, h3("Confronto"), t);
  }
  /** livelli della selezione: una spunta per ognuno, incerta se vale solo per una parte */
  function layerFields(): Node[] {
    const all = layersOf(doc), items = taggedOf(doc, sel);
    if (all.length < 2) return sel.size > 1 && items.length ? [h3("Livelli"), button("Sposta in un livello nuovo", moveToNewLayer)] : [];
    if (!items.length) {
      const names = all.filter((y) => [...sel].some((id) => ownersOf(doc, id).some((e) => layerIds(doc, e).includes(y.id)))).map((y) => y.name);
      return names.length ? [h3("Livelli"), note(`${names.join(", ")}. Un punto segue gli elementi che unisce.`)] : [];
    }
    const rows = all.map((y) => {
      const n = items.filter((e) => layerIds(doc, e).includes(y.id)).length, row = check(y.name + (y.hidden ? " (nascosto)" : ""), n === items.length, (v) => {
        let kept = 0;
        edit(() => { kept = putInLayer(doc, sel, y.id, v); }, true);
        if (kept) toast("Un elemento sta sempre in almeno un livello: prima spunta quello in cui metterlo");
        else if (!sel.size) toast(`${items.length === 1 ? "L'elemento ora è" : "Gli elementi ora sono"} solo in livelli nascosti`);
      });
      row.querySelector("input")!.indeterminate = n > 0 && n < items.length;
      row.querySelector("input")!.after(swatch(y));
      return row;
    });
    return [h3("Livelli"), ...rows, button("Sposta in un livello nuovo", moveToNewLayer)];
  }
  function moveToNewLayer() {
    const ids = new Set(sel);
    let name = "";
    edit(() => {
      const y = addLayer(doc);
      name = y.name;
      putInLayer(doc, ids, y.id, true);
      for (const o of layersOf(doc)) if (o.id !== y.id) putInLayer(doc, ids, o.id, false);
    }, true);
    showLayerWindow(true);
    toast(`Spostati in «${name}»`);
  }
  // --- finestra dei livelli: resta sul foglio, che intanto si può usare --------------------------
  const swatch = (y: MLayer) => { const c = el("span", { className: "layer-dot" }); c.style.background = y.color ?? "var(--muted)"; return c; };
  /** livello di cui si sta scegliendo il colore */
  let picking: string | null = null;
  /** mentre si conferma un nome la finestra non si rifà, o il clic che ha chiuso il campo andrebbe perso */
  let naming = false;
  function showLayerWindow(on: boolean) {
    const box = $("#layers-window");
    box.hidden = !on;
    picking = null;
    refresh();
    if (on) placeLayerWindow(box.offsetLeft, box.offsetTop);
  }
  /** la tiene dentro il foglio */
  function placeLayerWindow(x: number, y: number) {
    const box = $("#layers-window");
    box.style.left = `${Math.max(4, Math.min(x, stage.clientWidth - box.offsetWidth - 4))}px`;
    box.style.top = `${Math.max(4, Math.min(y, stage.clientHeight - 48))}px`;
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
  function renderLayerWindow() {
    const open = !$("#layers-window").hidden, body = $("#layers-body");
    $("#rail-layers").classList.toggle("on", open);
    $("#rail-layers").setAttribute("aria-expanded", String(open));
    if (!open || naming) return;
    const all = layersOf(doc), act = activeLayer().id, many = all.length > 1, bodies = new Set(doc.cams.map((c) => c.link));
    /** aste, cilindri, camme, trasmissioni e punti isolati di un livello */
    const inside = (id: string) => carriers(doc).filter((e) => !bodies.has(e.id) && layerIds(doc, e).includes(id)).map((e) => e.id)
      .concat(doc.cams.filter((c) => layerIds(doc, linkOf(doc, c.link)!).includes(id)).map((c) => c.id));
    const own = (id: string) => { doc.layers ??= layersOf(doc); return doc.layers.find((x) => x.id === id)!; };
    const again = (fn: () => boolean | void) => { edit(fn, true); if (rail === "draw") renderPalette(); };
    /** pulsante che ritrova il fuoco quando la finestra si rifà */
    const tap = (key: string, text: string, label: string, run: () => void, cls = "") => { const b = button(text, run, cls); b.dataset.key = key; b.title = label; b.setAttribute("aria-label", label); return b; };
    const focus = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;

    const rows = all.flatMap((y) => {
      const ids = inside(y.id), here = y.id === act && many;
      const draw = tap(`draw-${y.id}`, "", `${y.name}: disegna qui i nuovi elementi`, () => { current = y.id; showLayers((x) => x === y.id || !isOff(x)); }, "icon eye");
      draw.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 L5 12.5 L13.5 4 L16 6.5 L7.5 15 Z"/></svg>`;
      draw.setAttribute("aria-pressed", String(here || !many));
      const eye = tap(`eye-${y.id}`, "", `${y.name}: visibile`, () => toggleLayer(y.id), "icon eye");
      eye.innerHTML = eyeIcon(!y.hidden);
      eye.title = y.hidden ? "Mostra il livello" : "Nascondi il livello";
      eye.setAttribute("aria-pressed", String(!y.hidden));
      draw.disabled = eye.disabled = !many;
      const color = tap(`color-${y.id}`, "", `${y.name}: colore`, () => { picking = picking === y.id ? null : y.id; renderLayerWindow(); }, "icon eye");
      color.append(swatch(y));
      color.setAttribute("aria-expanded", String(picking === y.id));
      const name = el("input", { type: "text", value: y.name, maxLength: 60 });
      name.setAttribute("aria-label", "Nome del livello");
      name.dataset.key = `name-${y.id}`;
      name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };
      name.onchange = () => {
        const t = name.value.trim();
        if (!t) { name.value = own(y.id).name; return; }
        naming = true;
        try { again(() => { own(y.id).name = t; }); } finally { naming = false; }
      };
      const count = tap(`count-${y.id}`, String(ids.length), `${y.name}: seleziona i suoi elementi (${ids.length})`, () => { setTool("select"); sel = new Set(ids); refresh(); }, "link");
      count.disabled = sim || !!y.hidden || !ids.length;
      const only = tap(`only-${y.id}`, "Solo", `Solo ${y.name}`, () => onlyLayer(y.id));
      const into = here ? all.find((x) => x.id !== y.id && !x.hidden) ?? all.find((x) => x.id !== y.id)! : activeLayer();
      const drop = tap(`drop-${y.id}`, "✕", many ? `Elimina ${y.name}. Gli elementi restano: quelli che stanno solo qui passano a ${into.name}` : "L'ultimo livello non si elimina", () => {
        let moved = 0;
        again(() => { moved = removeLayer(doc, y.id, into.id); });
        toast(`Livello «${y.name}» tolto${moved ? `: ${moved === 1 ? "un elemento passa" : `${moved} elementi passano`} a «${into.name}»` : ""}`);
      }, "icon danger");
      only.disabled = drop.disabled = !many;
      const row = el("div", { className: `layer${here ? " on" : ""}${y.hidden ? " off" : ""}` }, draw, eye, color, name, count, only, drop);
      return picking === y.id ? [row, colorRow(y, (c) => { picking = null; again(() => { own(y.id).color = c; }); })] : [row];
    });
    const foot = el("div", { className: "layers-foot" }, button("Nuovo livello", () => again(() => { current = addLayer(doc).id; }), "primary"),
      button("Un livello per meccanismo", () => {
        const y = activeLayer();
        let made = 0;
        again(() => { made = splitLayer(doc, y.id).length; if (!made) return false; });
        toast(made ? `«${y.name}» diviso in ${made + 1} livelli` : `In «${y.name}» c'è un solo meccanismo: per dividerlo seleziona gli elementi e usa il pannello a destra`);
      }));
    if (many) foot.append(button("Mostra tutti", () => showLayers(() => true)));
    const views = many ? [check("Colori dei livelli sul foglio", opts.tints, (v) => { opts.tints = v; syncView(); render(); }), check("Elementi nascosti in trasparenza", opts.ghost, (v) => { opts.ghost = v; syncView(); render(); })] : [];
    body.replaceChildren(el("div", { className: "layer layers-names" }, ...["Disegna", "Vedi", "Colore", "Nome", "Elementi"].map((t) => el("span", { textContent: t }))), ...rows, foot, ...views,
      note(many ? "Per assegnare gli elementi, selezionali e usa le spunte nel pannello a destra. Chi sta in più livelli visibili ne alterna i colori." : "Con un livello solo il disegno resta com'è: i colori compaiono dal secondo livello."));
    if (focus) body.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }
  function colorRow(y: MLayer, set: (c: string) => void): Node {
    const box = el("div", { className: "layer-colors" }), others = layersOf(doc).filter((x) => x.id !== y.id);
    for (const [c, name] of LAYER_COLORS) {
      const b = button("", () => set(c), "icon"), by = others.find((x) => x.color === c);
      b.append(swatch({ ...y, color: c }));
      b.title = name + (by ? `, già di «${by.name}»` : "");
      b.setAttribute("aria-label", b.title);
      b.setAttribute("aria-pressed", String(y.color === c));
      box.append(b);
    }
    const free = el("input", { type: "color", value: y.color ?? LAYER_COLORS[0]![0] });
    free.onchange = () => set(free.value);
    box.append(el("label", { className: "layer-free" }, free, "Altro"));
    return box;
  }
  const eyeIcon = (on: boolean) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10 C5 5 15 5 18 10 C15 15 5 15 2 10 Z"/><circle cx="10" cy="10" r="2.4"/>${on ? "" : `<path d="M4 17 L16 3"/>`}</svg>`;
  /** menu dei livelli in basso, che resta anche in Simula */
  function syncLayers() {
    const all = layersOf(doc), box = $("#layer-menu"), on = all.filter((y) => !y.hidden).length;
    box.hidden = all.length < 2;
    box.classList.toggle("partial", on < all.length);
    box.querySelector("summary")!.textContent = `${on < all.length ? `Livelli ${on} di ${all.length}` : "Livelli"} ▾`;
    renderLayerWindow();
    $("#layer-menu-body").replaceChildren(...all.map((y) => {
      const b = button("Solo", () => onlyLayer(y.id), "link");
      b.setAttribute("aria-label", `Solo ${y.name}`);
      const c = check(y.name, !y.hidden, () => toggleLayer(y.id));
      c.querySelector("input")!.after(swatch(y));
      return el("div", { className: "layer-row" }, c, b);
    }), button("Mostra tutti", () => showLayers(() => true)), button("Gestisci livelli…", () => showLayerWindow(true)));
  }
  /** menu dei tipi in basso: una riga per ogni tipo che c'è sul foglio, anche in Simula */
  function syncKinds() {
    const all = byKind(doc), here = KINDS.filter(([k]) => all[k].length), on = here.filter(([k]) => !offKinds.has(k)).length, box = $("#kind-menu"), base = visibleIds(doc);
    box.hidden = here.length < 2 && !offKinds.size && !offRows.size;
    box.classList.toggle("partial", on < here.length || offRows.size > 0);
    box.querySelector("summary")!.textContent = `${on < here.length ? `Tipi ${on} di ${here.length}` : "Tipi"}${offRows.size ? ", vista parziale" : ""} ▾`;
    const focus = box.contains(document.activeElement) ? document.activeElement!.getAttribute("aria-label") : null;
    $("#kind-menu-body").replaceChildren(...here.map(([k, name]) => {
      // si scelgono anche i tipi nascosti: scegliendoli si accendono
      const items = all[k].filter((e) => !base || base.has(e.id)), solo = button("Solo", () => showKinds((x) => x === k), "link"), pick = button(String(items.length), () => {
        offKinds.delete(k); look(); setTool("select"); sel = new Set(items.flatMap((e) => e.pick).filter(sees)); refresh();
      }, "link");
      solo.setAttribute("aria-label", `Solo ${name}`);
      pick.title = `Seleziona: ${name}`; pick.setAttribute("aria-label", `Seleziona ${name} (${items.length})`);
      pick.disabled = sim || !items.length;
      const c = check(name, !offKinds.has(k), (v) => showKinds((x) => (x === k ? v : !offKinds.has(x))));
      c.querySelector("input")!.setAttribute("aria-label", name);
      return el("div", { className: "layer-row kind-row" }, c, pick, solo);
    }), ...(offRows.size ? [note(iso ? "La gerarchia isola un ramo." : "La gerarchia nasconde alcuni elementi.")] : []), button("Mostra tutti", () => { showRows(); showKinds(() => true); }));
    if (focus) [...box.querySelectorAll<HTMLElement>("[aria-label]")].find((x) => x.getAttribute("aria-label") === focus)?.focus();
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
      ? [h2(`${sel.size} elementi selezionati`), ...pairFields(), ...fixedFields(), ...pickedShafts(), ...commonMotor(pickedMotors(), "Gli elementi scelti hanno motori diversi. Per dare a tutti lo stesso comando scegli quale seguire."), note("Unisci in un corpo rigido blocca tra loro i punti e le aste scelti."), el("div", { className: "actions" }, button("Unisci in un corpo rigido", () => runCommand("join")), button("Elimina", () => runCommand("delete"), "danger"))]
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
    else if (rail === "synth") box.replaceChildren(...synthPalette());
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

  // --- gerarchia: chi è collegato a chi ---------------------------------------------------------
  /** rami chiusi, testo cercato e ultima selezione mostrata */
  const shut = new Set<string>();
  let wanted = "", shownSel = "";
  const flat = (n: TreeNode[]): TreeNode[] => n.flatMap((x) => [x, ...flat(x.kids)]);
  const treeKeys = () => new Set(flat(buildTree(doc)).filter((n) => !n.ref).map((n) => n.key));
  const TREE_ICONS: Record<TreeKind | "loose", string> = {
    support: `<path d="M10 5 L5 14 H15 Z M3 14 H17 M5 14 l-2 3 M10 14 l-2 3 M15 14 l-2 3"/><circle cx="10" cy="5" r="2"/>`,
    slider: `<rect x="5" y="5" width="10" height="7"/><path d="M2 14.5 H18"/>`, slide: `<path d="M3 10 H17 M13 6 L17 10 L13 14"/>`,
    shaft: `<circle cx="10" cy="10" r="5" fill="currentColor"/>`, loose: `<circle cx="10" cy="10" r="5.5"/><circle cx="10" cy="10" r="1"/>`,
    motor: `<path d="M4 12 A6.5 6.5 0 1 1 15 14 M1.5 9.5 L4 12.5 L7 10"/>`, wheel: `<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="1.5"/>`,
    link: `<path d="M5 15 L15 5" stroke-width="5"/><path d="M5 15 L15 5" stroke="var(--panel)" stroke-width="2.4"/>`,
    cam: `<path d="M10 3 C15 3 17 7 15 11 C14 14 12 17 9 16 C5 15 3 12 4 8 C5 5 7 3 10 3 Z"/><circle cx="9.5" cy="10" r="1.5"/>`,
    cylinder: `<rect x="2.5" y="7" width="9" height="6"/><path d="M8 7 V13 M8 10 H17.5"/>`, point: `<circle cx="10" cy="10" r="2.5"/>`,
    spring: `<path d="M2 16 L5 13 L4 9 L10 13 L7 6 L13 10 L11 4 L15 6 L18 3"/>`,
  };
  const REF_ICON = `<path d="M5 4 V11 H14 M11 8 L14 11 L11 14"/>`, ISO_ICON = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3"/><path d="M3 7 V3 H7 M13 3 H17 V7 M17 13 V17 H13 M7 17 H3 V13"/></svg>`;
  /** che moto ha un albero, in due parole */
  function shaftMotion(id: string): string {
    if (isLoose(doc, id)) return "folle";
    const steps = chainTo(doc, id), last = steps[steps.length - 2];
    return last?.type === "belt" ? `con moto, da ${last.name}` : last?.type === "motor" ? "con moto" : last?.type === "mech" ? "mosso dal meccanismo" : "senza motore";
  }
  function rowText(n: TreeNode): [string, string] {
    const upper = (t: string) => t.replace(/^./, (c) => c.toUpperCase()), at = n.at ? pointOf(doc, n.at)!.name : "", joint = at && (n.how === "roller" ? `rullo in ${at}` : n.how === "slides" ? `scorre in ${at}` : `in ${at}`);
    if (n.kind === "support" || n.kind === "point") return [pointTitle(pointOf(doc, n.id)!), ""];
    if (n.kind === "slider") return [pointTitle(pointOf(doc, n.id)!), n.ref ? "" : "guida fissa"];
    if (n.kind === "shaft") return [shaftOf(doc, n.id)!.name, shaftMotion(n.id)];
    if (n.kind === "motor") { const m = doc.motors.find((x) => x.id === n.id)!, lead = leadOf(doc, m); return [`Motore ${m.name}`, lead ? `segue ${lead.name}` : m.law ? "a posizioni" : m.swing ? "avanti e indietro" : `${show(Math.abs(m.rpm))} g/min`]; }
    if (n.kind === "slide") return [`Attuatore ${doc.slides.find((s) => s.id === n.id)!.name}`, ""];
    if (n.kind === "wheel") { const b = beltOf(doc, n.id)!, w = b.wheels.find((x) => x.point === n.at)!; return [`${w.idle ? (b.module ? "Ruota folle" : "Tenditore") : b.module ? "Ruota" : "Puleggia"} di ${b.name}`, b.module ? `${w.z} denti` : `Ø ${show(w.d)}`]; }
    return [upper(nameOf(n.id)), joint];
  }
  /** che cosa si sceglie sul foglio con una riga: il motore si legge nel pannello del suo albero */
  const rowPick = (n: TreeNode, parent?: TreeNode) => ((n.kind === "motor" || n.kind === "slide") && parent ? parent.id : n.id);
  function treePalette(): Node[] {
    const find = el("input", { type: "search", placeholder: "Cerca un elemento", value: wanted, className: "tree-find" });
    find.setAttribute("aria-label", "Cerca nella gerarchia");
    find.oninput = () => { wanted = find.value; renderTree(); };
    const every = button("Mostra tutto", () => { showRows(); look(); refresh(); }, "primary");
    every.id = "tree-all";
    shownSel = "";
    return [el("div", { className: "tree-head" }, title("Gerarchia"), every), find, el("div", { id: "tree" })];
  }
  function renderTree() {
    const box = document.querySelector<HTMLElement>("#tree");
    if (!box) return;
    const roots = buildTree(doc), every = flat(roots), q = wanted.trim().toLowerCase(), picked = [...sel].join(), jump = picked !== shownSel && picked !== "";
    shownSel = picked;
    $("#tree-all").hidden = !offRows.size;
    const holds = (n: TreeNode, test: (x: TreeNode) => boolean): boolean => test(n) || n.kids.some((k) => holds(k, test));
    const chosen = (n: TreeNode) => !n.ref && n.kind !== "motor" && n.kind !== "slide" && sel.has(n.id), matches = (n: TreeNode) => rowText(n).join(" ").toLowerCase().includes(q);
    // scelto sul foglio, l'elemento deve vedersi anche qui
    if (jump) for (const n of every) if (n.kids.some((k) => holds(k, chosen))) shut.delete(n.key);
    const focus = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const icon = (key: string, html: string, label: string, run: (e: MouseEvent) => void, cls = "") => { const b = el("button", { className: `icon ${cls}`, title: label }); b.innerHTML = html; b.dataset.key = key; b.setAttribute("aria-label", label); b.onclick = run; return b; };
    const row = (n: TreeNode, deep: number, parent?: TreeNode): HTMLElement[] => {
      if (q && !holds(n, matches)) return [];
      const [name, more] = rowText(n), full = `${name}${n.kind === "wheel" ? ` in ${pointOf(doc, n.at!)!.name}` : ""}`, open = !!q || !shut.has(n.key), keys = branch(n).map((x) => x.key), on = chosen(n), off = !n.ref && offRows.has(n.key), dim = off || (!n.ref && !sees(n.id));
      const fold = n.kids.length ? icon(`fold-${n.key}`, open ? "▾" : "▸", `${open ? "Chiudi" : "Apri"} il ramo ${full}`, () => { if (shut.has(n.key)) shut.delete(n.key); else shut.add(n.key); renderTree(); }, "tree-fold") : el("span");
      if (n.kids.length) fold.setAttribute("aria-expanded", String(open));
      const main = el("button", { className: "tree-name", title: `${name}${more ? `, ${more}` : ""}${n.ref ? ": è già in un altro ramo, un clic ci va" : ""}` });
      main.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${n.ref ? REF_ICON : TREE_ICONS[n.kind === "shaft" && isLoose(doc, n.id) ? "loose" : n.kind]}</svg>`;
      main.append(el("span", {}, name, ...(more ? [" ", el("i", { textContent: more })] : [])));
      main.dataset.key = `row-${n.key}`;
      main.dataset.about = n.id;
      if (on) main.setAttribute("aria-current", "true");
      main.onclick = (e) => {
        const id = rowPick(n, parent);
        if (dim) { toast(`${full} è nascosto: per sceglierlo mostralo con l'occhio`); return; }
        if (!sees(id)) { toast(`${full} ora è nascosto`); return; }
        const next = e.shiftKey ? new Set(sel) : new Set<string>();
        if (e.shiftKey && next.has(id)) next.delete(id); else next.add(id);
        setTool("select"); sel = next; refresh();
      };
      const tools: Node[] = [], view: MenuItem[] = [];
      let menuAt: Pt = { x: 0, y: 0 };
      if (!n.ref) {
        const single = n.kind === "motor" || n.kind === "wheel" || n.kind === "slide", held = iso?.key === n.key;
        if (!single) {
          const b = icon(`iso-${n.key}`, ISO_ICON, held ? `Mostra di nuovo il resto` : `Isola ${full}`, () => isolate(n, roots), `tree-late${held ? " held" : ""}`); b.setAttribute("aria-pressed", String(held)); tools.push(b);
          view.push({ label: held ? "Mostra di nuovo il resto" : `Isola ${n.kids.length ? "il ramo" : "sul foglio"}`, run: () => isolate(n, roots) });
        }
        const items = carried(n, parent), dots = [...new Set(items.flatMap((id) => ownersOf(doc, id)).flatMap((o) => layerIds(doc, o)))].map((id) => layersOf(doc).find((y) => y.id === id)!);
        if (items.length) {
          const what = n.kind === "wheel" ? nameOf(n.id) : full, apart = n.kind === "wheel" ? [] : [...new Set(branch(n).filter((x) => x.kind === "wheel").map((x) => x.id))];
          const layers = (at: Pt) => layerMenu(at, items, what, dots.map((y) => y.id), apart);
          const b = icon(`layer-${n.key}`, "", `Livello di ${what}: ${dots.map((y) => y.name).join(", ")}`, (e) => { const at = (e.currentTarget as HTMLElement).getBoundingClientRect(); layers({ x: at.left, y: at.bottom + 2 }); });
          b.append(...dots.slice(0, 2).map(swatch)); tools.push(b);
          view.push({ label: n.kind === "wheel" ? "Livello della trasmissione…" : n.kind === "motor" ? "Livello di tutto l'albero…" : n.kids.length ? "Livello di tutto il ramo…" : "Livello…", run: () => layers(menuAt) });
        }
        const eye = () => {
          iso = null;
          if (dim) { for (const k of keys) offRows.delete(k); look(); reveal([rowPick(n, parent)]); } else for (const k of keys) offRows.add(k);
          look(); refresh();
        };
        tools.push(icon(`eye-${n.key}`, eyeIcon(!dim), `${dim ? "Mostra" : "Nascondi"} ${full}`, eye, dim ? "" : "tree-late"));
        view.push({ label: `${dim ? "Mostra" : "Nascondi"}${n.kids.length ? " il ramo" : n.kind === "wheel" ? " questa ruota" : ""}`, run: eye });
      } else if (!sees(n.id)) view.push({ label: "Mostra", run: () => { reveal([n.id]); refresh(); } });
      if (!n.ref && n.kids.length && n.kind !== "motor" && n.kind !== "wheel") view.unshift({ label: "Seleziona tutto il ramo", run: () => pickBranch(n, full) });
      const line = el("div", { className: `tree-row${on ? " on" : ""}${dim ? " dim" : ""}${n.ref ? " ref" : ""}` }, fold, main, el("span", { className: "tree-tools" }, ...tools));
      line.style.setProperty("--n", String(deep));
      line.oncontextmenu = (e) => { e.preventDefault(); menuAt = { x: e.clientX, y: e.clientY }; rowMenu(e, n, parent, full, view, dim); };
      return [line, ...(open ? n.kids.flatMap((k) => row(k, deep + 1, n)) : [])];
    };
    const rows = roots.flatMap((n) => row(n, 0));
    box.replaceChildren(...(rows.length ? rows : [note(q ? "Nessun elemento con questo nome." : "Il foglio è vuoto. Quello che disegni compare qui, a partire dai supporti.")]));
    if (focus) [...box.querySelectorAll<HTMLElement>("[data-key]")].find((x) => x.dataset.key === focus)?.focus({ preventScroll: true });
    if (jump) box.querySelector(".tree-row.on")?.scrollIntoView({ block: "nearest" });
  }
  /** sceglie gli elementi del ramo che si vedono. Supporti e trasmissioni restano fuori: servono anche ad altri rami */
  function pickBranch(n: TreeNode, full: string) {
    const items = carried(n), seen = items.filter(sees), left = items.length - seen.length;
    if (!seen.length) { toast(items.length ? "Gli elementi di questo ramo ora sono nascosti" : `${full} non porta elementi`); return; }
    setTool("select"); sel = new Set(seen); refresh();
    toast(`${seen.length === 1 ? "Scelto 1 elemento" : `Scelti ${seen.length} elementi`}${left ? `. ${left === 1 ? "Uno nascosto resta fuori" : `${left} nascosti restano fuori`}` : ""}`);
  }
  /** tasto destro su una riga: gli stessi comandi del foglio, più quelli della riga. Di una riga nascosta si cambia solo la vista */
  function rowMenu(e: MouseEvent, n: TreeNode, parent: TreeNode | undefined, full: string, view: MenuItem[], dim: boolean) {
    const id = rowPick(n, parent), open = (title: string, groups: MenuGroups) => openMenu(e.clientX, e.clientY, title, groups);
    if (dim || !sees(id) || !sees(n.id)) { open(`${full}, nascosto`, [view]); return; }
    // il motore non si evidenzia con il suo albero: la sua riga non fa parte della selezione
    const many = sel.size > 1 && sel.has(n.id);
    setTool("select");
    if (!many) sel = new Set([id]);
    refresh();
    if (many) { open(`${sel.size} elementi selezionati`, selectionMenu()); return; }
    const p = pointOf(doc, id), name = n.kind === "wheel" ? nameOf(n.id).replace(/^./, (c) => c.toUpperCase()) : n.kind === "shaft" ? `Albero ${full}` : full;
    const own = (): MenuGroups => {
      if (n.kind === "motor") return [[{ label: taking(`Togli motore ${doc.motors.find((m) => m.id === n.id)!.name}`, () => toggleMotor(id), [n.id]), icon: ICON.delete, danger: true, run: () => edit(() => toggleMotor(id)) }]];
      if (n.kind === "slide") return [[{ label: taking(`Togli attuatore ${doc.slides.find((s) => s.id === n.id)!.name}`, () => { doc.slides = doc.slides.filter((s) => s.id !== n.id); prune(doc); }, [n.id]), icon: ICON.delete, danger: true, run: () => toggleSlide(id) }]];
      if (n.kind === "shaft") return shaftMenu(shaftOf(doc, id)!);
      if (p) return pointMenu(p, { x: p.x, y: p.y }, e);
      const l = linkOf(doc, id), c = cylinderOf(doc, id), r = springOf(doc, id), t = torsionOf(doc, id), k = camOf(doc, id), b = beltOf(doc, id);
      if (b) { const w = b.wheels.find((x) => x.point === n.at)!; return [...itemMenu({ type: "belt", b }, id, null, e), [canDropWheel(b, w) && { label: `Togli il centro ${pointOf(doc, w.point)!.name}`, run: () => dropWheel(b.id, w.point) }]]; }
      return itemMenu(l ? { type: "link", l } : c ? { type: "cylinder", c } : r ? { type: "spring", r, at: { x: 0, y: 0 } } : t ? { type: "torsion", t, at: { x: 0, y: 0 } } : { type: "cam", k: k! }, id, null, e);
    };
    open(name, [...own(), view]);
  }
  /** resta visibile solo il ramo, con l'albero e il supporto che lo portano; di nuovo, torna la vista di prima */
  function isolate(n: TreeNode, roots: TreeNode[]) {
    if (iso?.key === n.key) { const { was } = iso; showRows(); for (const k of was) offRows.add(k); }
    else {
      const was = iso?.was ?? [...offRows], keep = new Set(branch(n).map((x) => x.key));
      const above = (list: TreeNode[], up: TreeNode[]): TreeNode[] | null => { for (const x of list) { if (x === n) return up; const r = above(x.kids, [...up, x]); if (r) return r; } return null; };
      for (const x of above(roots, []) ?? []) if (x.kind === "support" || x.kind === "shaft") keep.add(x.key);
      // supporti e guide su cui il ramo poggia altrove
      for (const x of flat([n])) if (x.ref && (x.kind === "slider" || x.kind === "support")) keep.add(x.id);
      offRows.clear();
      for (const x of flat(roots)) if (!x.ref && !keep.has(x.key)) offRows.add(x.key);
      iso = { key: n.key, was };
    }
    look(); refresh();
  }
  /** sposta gli elementi del ramo in un livello solo. `apart`: le sue trasmissioni, che uniscono anche altri rami e restano dove sono */
  function layerMenu(at: Pt, items: string[], what: string, now: string[], apart: string[]) {
    const move = (name: string, to: () => string) => edit(() => {
      const id = to();
      putInLayer(doc, items, id, true);
      for (const o of layersOf(doc)) if (o.id !== id) putInLayer(doc, items, o.id, false);
      const y = layersOf(doc).find((x) => x.id === id)!, left = apart.filter((b) => layerIds(doc, beltOf(doc, b)!).join() !== id).map((b) => nameOf(b));
      toast(`${what.replace(/^./, (c) => c.toUpperCase())}: ${items.length === 1 ? "spostato" : `spostati ${items.length} elementi`} in «${name || y.name}»${y.hidden ? ", che ora è nascosto" : ""}${left.length ? `. Non cambia livello: ${left.join(", ")}` : ""}`);
    }, true);
    openMenu(at.x, at.y, `Livello di ${what}`, [layersOf(doc).map((y): MenuItem => ({ label: `${y.name}${now.length > 1 && now.includes(y.id) ? " (una parte)" : ""}`, radio: true, checked: now.length === 1 && now[0] === y.id, run: () => { if (now.length > 1 || now[0] !== y.id) move(y.name, () => y.id); } })),
      [{ label: "Livello nuovo…", run: () => move("", () => addLayer(doc).id) }]]);
  }

  // --- ricerca da traiettoria ---------------------------------------------------------------
  /** curva voluta: a mano libera com'è, a punti con una curva morbida che ci passa (Catmull–Rom) */
  function goalCurve(): Pt[] {
    const p = goal.pts, n = p.length;
    if (goal.free || n < 3) return p;
    const at = (i: number) => (goal.closed ? p[(i + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!), out: Pt[] = [];
    for (let i = 0; i < (goal.closed ? n : n - 1); i++) for (let j = 0; j < 12; j++) {
      const t = j / 12, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const f = (k: "x" | "y") => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push({ x: f("x"), y: f("y") });
    }
    if (!goal.closed) out.push(p[n - 1]!);
    return out;
  }
  function goalChanged() { goal.found = null; goal.run++; goal.busy = false; goal.placed.clear(); renderPalette(); render(); }
  function synthPalette(): Node[] {
    const draw = button(goal.pts.length ? "Ridisegna la traiettoria" : "Disegna la traiettoria", () => { goal.pts = []; goalChanged(); setTool("curve"); refresh(); });
    const out: Node[] = [title("Ricerca da traiettoria"), note("Disegna il percorso che un punto deve fare: Motiontrack cerca quadrilateri e biella-manovella che lo seguono.")];
    const stack = el("div", { className: "stack" }, draw);
    if (goal.pts.length > 1) {
      stack.append(check("Traiettoria chiusa", goal.closed, (v) => { goal.closed = v; goalChanged(); }));
      const go = button(goal.busy ? "Interrompi" : "Cerca meccanismi", () => { if (goal.busy) goalChanged(); else void search(); }, "primary");
      stack.append(go);
    }
    if (goal.busy) { const p = el("progress", { max: 1, value: goal.done }); p.setAttribute("aria-label", "Avanzamento della ricerca"); stack.append(p); }
    out.push(stack);
    if (goal.found) {
      if (!goal.found.length) out.push(note("Nessun meccanismo trovato: prova con una traiettoria più semplice."));
      else {
        const grid = el("div", { className: "palette-grid" });
        goal.found.forEach((r, i) => {
          const b = el("button", { className: "palette-item", title: "Metti questo meccanismo nel foglio al posto dell'ultimo provato" });
          b.innerHTML = `${thumbnail(r.doc, 88, 62, solutionCurve(r.doc))}<b></b><small></small>`;
          b.querySelector("b")!.textContent = `${i + 1}. ${r.kind === "fourbar" ? "Quadrilatero" : "Biella-manovella"}`;
          b.querySelector("small")!.textContent = `scarto medio ${fmt(r.mean, 2)} mm, massimo ${fmt(r.max, 2)} mm`;
          b.onclick = () => placeSolution(r);
          grid.append(b);
        });
        out.push(title("Risultati"), grid, note("Fai clic per provarli uno alla volta sul foglio. Lo scarto è la distanza tra la traiettoria disegnata e quella ottenuta."));
      }
    }
    return out;
  }
  async function search() {
    const run = ++goal.run;
    goal.busy = true; goal.done = 0; goal.found = null;
    setTool("select"); refresh(); renderPalette();
    const found = await synthesize(goalCurve(), goal.closed, async (f) => {
      goal.done = f;
      const p = $<HTMLProgressElement>("#palette progress");
      if (p) p.value = f;
      await new Promise((r) => setTimeout(r));
      return goal.run === run;
    });
    if (goal.run !== run) return;
    goal.busy = false; goal.found = found; goal.placed.clear();
    renderPalette();
  }
  function placeSolution(r: Solution) {
    edit(() => {
      const old = new Set([...goal.placed].filter((id) => pointOf(doc, id)));
      if (old.size) removeItems(doc, old);
      goal.placed = new Set(mergeDoc(doc, r.doc, 0, 0));
      sel.clear();
    });
    fit();
  }

  // --- varianti --------------------------------------------------------------------------
  /** sfondo, scheletro ed elenco dei livelli appartengono al foglio, non alla variante */
  const plain = (d: MechDoc): MechDoc => { const { background: _, skeleton: __, skeletonOff: ____, skeletonFront: _____, layers: ___, ...rest } = structuredClone(d); return { ...rest, variants: [] }; };
  function variantPalette(): Node[] {
    const add = button("Salva come variante", () => {
      edit(() => { let n = 1; while (doc.variants.some((v) => v.name === `Variante ${n}`)) n++; doc.variants.push({ id: newId(doc, "v"), name: `Variante ${n}`, doc: plain(doc) }); });
      renderPalette();
    }, "primary");
    const list = doc.variants.map((v) => {
      const name = el("input", { type: "text", value: v.name, maxLength: 60 });
      name.setAttribute("aria-label", "Nome della variante");
      name.onchange = () => { edit(() => { const t = name.value.trim(); if (!t) return false; doc.variants.find((x) => x.id === v.id)!.name = t; }); renderPalette(); };
      const on = compare === v.id;
      return el("div", { className: `variant${on ? " on" : ""}` }, name, el("div", { className: "row" },
        button(on ? "Togli confronto" : "Confronta", () => { compare = on ? null : v.id; if (compare && !reference()) { compare = null; toast("Questa variante non si muove: non si può confrontare"); } renderPalette(); refresh(); }),
        button("Apri", () => { edit(() => { const { variants, background, skeleton, skeletonOff, skeletonFront, layers } = doc; doc = { ...structuredClone(v.doc), name: doc.name, variants, ...(background ? { background } : {}), ...(skeleton ? { skeleton } : {}), ...(skeletonOff ? { skeletonOff } : {}), ...(skeletonFront ? { skeletonFront } : {}), ...(layers ? { layers } : {}) }; sel.clear(); }, false, true); renderPalette(); fit(); }),
        button("Elimina", () => { edit(() => { doc.variants = doc.variants.filter((x) => x.id !== v.id); }); renderPalette(); }, "danger")));
    });
    return [title("Varianti"), el("div", { className: "stack" }, add, ...list),
      note("Salva il meccanismo, cambialo e premi Confronta: la variante compare tratteggiata nel disegno e nei grafici, con i valori affiancati nei Risultati."), ...(list.length ? [note("Apri sostituisce il meccanismo sul foglio. Ctrl+Z torna indietro.")] : [])];
  }

  // --- scheletro di riferimento --------------------------------------------------------------
  function skeletonPalette(): Node[] {
    const k = doc.skeleton, out: Node[] = [title("Scheletro di riferimento"),
      note("Linee, circonferenze, archi, rettangoli e poligoni quotati, su cui posizionare gli elementi. Non entra nel calcolo del moto.")];
    const stack = el("div", { className: "stack" }, button(k ? "Modifica scheletro" : "Disegna scheletro", () => editSkeleton(), "primary"), button("Importa DXF…", () => editSkeleton(true)));
    out.push(stack);
    if (!k) return out;
    const n = freedom({ points: [], slots: [], sketch: k, world: true }).dof, count = (v: number, one: string, many: string): string[] => (v ? [`${v} ${v === 1 ? one : many}`] : []);
    stack.append(check("Mostra sul foglio", !doc.skeletonOff, showSkeleton), check("In primo piano", !!doc.skeletonFront, raiseSkeleton));
    const rm = button("Elimina scheletro", () => { edit(() => { delete doc.skeleton; }); renderPalette(); }, "danger");
    stack.append(rm);
    out.push(note(`${[...count(k.lines.length, "linea", "linee"), ...count(k.circles.length, "circonferenza", "circonferenze"), ...count(k.arcs.length, "arco", "archi"), ...count(k.nodes.filter((x) => x.mark).length, "punto", "punti"), ...count(k.refs?.length ?? 0, "geometria importata", "geometrie importate")].join(", ")}. ${!k.nodes.length ? "" : n ? `${n === 1 ? "Manca 1 quota" : `Mancano ${n} quote`} per definirlo del tutto.` : "Definito del tutto."}`),
      note("Sul foglio non si può selezionare né spostare. Aste, cerniere, corsoi e punti si agganciano a estremi, centri, punti medi, quadranti e incroci, poi alle linee. Alt sospende l'aggancio."));
    return out;
  }

  // --- immagine di sfondo ------------------------------------------------------------------
  function imagePalette(): Node[] {
    const g = doc.background, pick = button(g ? "Cambia immagine…" : "Scegli immagine…", () => $<HTMLInputElement>("#image-input").click(), g ? "" : "primary");
    const out: Node[] = [title("Immagine di sfondo"), note("Una foto o un disegno da ricalcare. Resta nel progetto e nel file.")];
    const stack = el("div", { className: "stack" }, pick);
    out.push(stack);
    if (!g) return out;
    const get = () => doc.background!, again = <T>(fn: (n: number) => T) => (n: number) => { fn(n); queueMicrotask(renderPalette); };
    const op = el("input", { type: "range", min: 5, max: 100, value: Math.round(g.opacity * 100) });
    op.oninput = () => { backdrop.querySelector("image")?.setAttribute("opacity", String(Number(op.value) / 100)); };
    op.onchange = () => edit(() => { get().opacity = Number(op.value) / 100; });
    stack.append(button("Sposta trascinando", () => { setTool("image"); refresh(); }), button("Imposta la scala…", () => { calib = []; setTool("calibrate"); refresh(); renderPalette(); }));
    if (calib.length === 2) stack.append(field("Distanza", dist(calib[0]!, calib[1]!), "mm", (n) => {
      const b = get(), [a, c] = calib as [Pt, Pt], k = n / dist(a, c);
      b.x = a.x + (b.x - a.x) * k; b.y = a.y + (b.y - a.y) * k; b.width *= k;
      calib = []; setTool("select"); queueMicrotask(() => { renderPalette(); fit(); });
    }, (n) => n > 0, "Distanza reale", edit, null), note("Scrivi la distanza reale tra i due punti e premi Invio."));
    stack.append(field("X", g.x, "mm", again((n) => { get().x = n; }), Number.isFinite, "X dello sfondo"), field("Y", g.y, "mm", again((n) => { get().y = n; }), Number.isFinite, "Y dello sfondo"),
      field("Larghezza", g.width, "mm", again((n) => { get().width = n; }), (n) => n > 0, "Larghezza dello sfondo"),
      el("label", { className: "field" }, el("span", { textContent: "Opacità" }), op),
      button("Togli immagine", () => { edit(() => { delete doc.background; }); calib = []; renderPalette(); }, "danger"));
    return out;
  }

  function insert(src: MechDoc) {
    if (!doc.points.length && !doc.skeleton && !doc.background && !doc.layers) { src = { ...src }; open(src, null, true); return; }
    edit(() => {
      const a = bounds(doc.points), b = bounds(src.points)!;
      sel = new Set(mergeDoc(doc, src, a ? Math.ceil((a.x1 - b.x0 + 60) / 10) * 10 : 0, 0));
    });
    fit();
  }
  function setTool(t: Tool) {
    // il tipo di camma si sceglie nella palette solo con il suo strumento
    if ((t === "cam") !== (tool === "cam") && rail === "draw") queueMicrotask(renderPalette);
    tool = t; pending = null; growing = null; hoverSnap = false; if (t !== "calibrate" && calib.length) { calib = []; queueMicrotask(renderPalette); } if (t !== "select") sel.clear();
  }

  // --- trasmissioni ------------------------------------------------------------------------
  /** trasmissione a cui lo strumento sta aggiungendo un centro */
  let growing: string | null = null;
  /** `shaft` è l'albero scelto quando il supporto ne porta più di uno, "" per uno nuovo */
  type Center = { point: string; link?: string; shaft?: string; at: Pt };
  /** centro sotto il puntatore: un supporto, o quello di un elemento che gira. Testo se non va bene: una ruota non porta con sé il suo supporto */
  function centerAt(w: Pt): Center | string {
    const h = asLink(hit(w)), rule: Rule = tool === "gear" ? "gear" : "pulley";
    if (h?.type === "point") return h.p.kind === "ground" ? { point: h.p.id, at: { x: h.p.x, y: h.p.y } } : refuse(doc, rule, h.p.id);
    if (h?.type === "link") {
      const p = shaftOf(doc, h.l.shaft)?.at;
      return p ? { point: p, link: h.l.id, at: { x: pointOf(doc, p)!.x, y: pointOf(doc, p)!.y } } : refuse(doc, rule, h.l.id);
    }
    return refuse(doc, rule);
  }
  /** su quale albero va la ruota, se il supporto ne porta più di uno: true se lo sta chiedendo, e poi riparte da `go` */
  function askWheel(c: Center, go: (c: Center) => void): boolean {
    const here = !c.link && c.shaft === undefined ? shaftsAt(doc, c.point).filter((s) => !isRoller(doc, s.id)) : [];
    if (here.length < 2) return false;
    const box = canvas.getBoundingClientRect();
    openMenu(box.left + view.x + c.at.x * view.k + 16, box.top + view.y - c.at.y * view.k + 16, `Su quale albero va la ruota in ${pointOf(doc, c.point)!.name}?`,
      [here.map((s) => shaftItem(s, () => go({ ...c, shaft: s.id }))), [{ label: "Un albero nuovo", run: () => go({ ...c, shaft: "" }) }]]);
    render();
    return true;
  }
  /** centro da controllare con `beltBar` */
  const barOf = (c: Center) => ({ point: c.point, ...(c.link ? { link: c.link } : {}), ...(c.shaft !== undefined ? { shaft: c.shaft } : {}) });
  /** un albero nuovo nasce prima della sua ruota: `keep` lo tiene finché la ruota non c'è */
  const settled = () => { for (const b of doc.belts) for (const w of b.wheels) { const s = shaftOf(doc, w.shaft); if (s && newShafts.has(s.id)) delete s.keep; } newShafts.clear(); };
  const newShafts = new Set<string>();
  const shaftFor = (c: Center) => { if (c.shaft !== "") return c.shaft; const s = addShaft(doc, c.point, true); newShafts.add(s.id); return s.id; };
  const wheelOf = (c: Center, d: number, out = false, z?: number): MBeltWheel => ({ point: c.point, ...(c.link ? { link: c.link } : {}), ...(c.shaft !== undefined ? { shaft: shaftFor(c)! } : {}), d, ...(out ? { out: true } : {}), ...(z ? { z } : {}) });
  /** il motore che il condotto aveva non serve più: va detto */
  const yielded = (lost: MMotor[]) => (lost.length ? `. ${lost.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(lost.map((m) => m.name!))}: ora il moto arriva dalla trasmissione` : "");
  const tidyD = (n: number) => { const s = n >= 20 ? 5 : n >= 4 ? 1 : 0.1; return Math.max(0.1, Math.round((Math.floor(n / s + 1e-9) * s) * 10) / 10); };
  /** cerniere spostate da un cambio di denti: va detto */
  const movedText = (m: Moved["moved"]) => (m.length ? `${m.slice(0, 3).map((x) => `${x.name} di ${fmt(x.by, x.by < 1 ? 2 : 1)} mm`).join(", ")}${m.length > 3 ? "…" : ""}` : "");
  /** per i campi che fanno da sé la loro modifica annullabile */
  const now = (fn: () => boolean | void) => { fn(); };
  /** cambia un treno di ingranaggi spostando i supporti all'interasse che ne risulta; senza riuscirci non cambia niente e dice perché */
  const gearEdit = (id: string, change: (b: MBelt) => string | void) => gearApply(() => applyGears(doc, id, change));
  /** modifica già calcolata: `said` è quello che c'è da dire oltre ai supporti spostati */
  function gearApply(make: () => Moved | string, said: (r: Moved) => string = () => ""): boolean {
    let done = false;
    edit(() => {
      const r = make();
      if (typeof r === "string") { toast(r); return false; }
      const m = movedText(r.moved), text = [said(r), m && `Si ${r.moved.length > 1 ? "spostano" : "sposta"} ${m}`].filter(Boolean).join(". ");
      doc = r.doc; done = true;
      if (text) toast(`${text}${yielded(r.lost)}`);
    }, true);
    return done;
  }
  /** prova una costruzione su una copia del meccanismo */
  function onCopy<T>(fn: () => T): T {
    const now = doc;
    doc = structuredClone(now);
    try { return fn(); } finally { doc = now; newShafts.clear(); }
  }
  /** interassi del treno, supporti che si spostano e motori che vanno via, da dire prima */
  function gearPreview(r: Moved | string, id: string): { text: string; ok: boolean } {
    if (typeof r === "string") return { text: `${r}.`, ok: false };
    const b = beltOf(r.doc, id)!, m = movedText(r.moved), name = (w: MBeltWheel) => pointOf(r.doc, w.point)!.name;
    const spans = b.module ? b.wheels.slice(1).map((w, i) => `Interasse ${name(b.wheels[i]!)}–${name(w)} ${show(meshSpan(b.wheels[i]!, w))} mm.`) : [];
    return { ok: true, text: [...spans, m ? `Si ${r.moved.length > 1 ? "spostano" : "sposta"} ${m}, con quello che c'è montato.` : b.module ? "Nessun supporto si sposta." : "",
      r.lost.length ? `${r.lost.length > 1 ? "Vanno via i motori" : "Va via il motore"} ${listing(r.lost.map((x) => x.name!))}: il moto arriva dalla trasmissione.` : ""].filter(Boolean).join(" ") };
  }
  const isTeeth = (n: number) => Number.isInteger(n) && n >= MIN_TEETH && n <= MAX_TEETH, isModule = (n: number) => n > 0 && n <= 1000;
  /** chiede modulo e denti, o solo i denti, dicendo l'interasse che danno; `make` costruisce il risultato sul meccanismo di adesso */
  function askGears(at: { x: number; y: number }, title: string, verb: string, module: number | null, teeth: [string, number][], make: (module: number, z: number[]) => { r: Moved | string; id: string }, run: (module: number, z: number[]) => void, cancel = () => {}) {
    const fields: AskField[] = [...(module === null ? [] : [{ label: "Modulo", value: show(module), unit: "mm", steps: { step: MODULE_STEP, test: isModule } }]), ...teeth.map(([label, z]) => ({ label, value: String(z), steps: { whole: true, test: isTeeth } }))];
    const read = (v: string[]) => { const n = v.map(parseNum); return module === null ? { m: 0, z: n } : { m: n[0]!, z: n.slice(1) }; };
    openAsk(at.x, at.y, title, fields, verb, (v) => {
      const { m, z } = read(v);
      if (module !== null && !isModule(m)) return { text: "Il modulo deve essere maggiore di zero.", ok: false };
      if (!z.every(isTeeth)) return { text: `I denti sono un numero intero, almeno ${MIN_TEETH}.`, ok: false };
      return onCopy(() => { const { r, id } = make(m, z); return gearPreview(r, id); });
    }, (v) => { const { m, z } = read(v); run(m, z); }, cancel);
  }
  const besides = (p: Pt) => { const box = canvas.getBoundingClientRect(); return { x: box.left + view.x + p.x * view.k + 24, y: box.top + view.y - p.y * view.k + 24 }; };
  /** due ruote nuove: modulo e denti si scrivono prima, perché sono loro a dare l'interasse e non il posto dei supporti */
  function finishGears(from: Center, to: Center) {
    let made = "";
    const build = (module: number, z: number[]) => {
      const { belt, lost } = addBelt(doc, [wheelOf(from, module * z[0]!, false, z[0]), wheelOf(to, module * z[1]!, false, z[1])], module);
      settled();
      const r = applyGears(doc, belt.id, () => {}, [[from.point]]);
      made = belt.id;
      return { id: belt.id, r: typeof r === "string" ? r : { ...r, lost } };
    };
    const name = (c: Center) => pointOf(doc, c.point)!.name, last = [...doc.belts].reverse().find((b) => b.module);
    render();
    askGears(besides(to.at), `Ingranaggi tra ${name(from)} e ${name(to)}`, "Crea", last?.module ?? NEW_MODULE, [[`Denti in ${name(from)}`, NEW_TEETH], [`Denti in ${name(to)}`, NEW_TEETH]], build, (m, z) => {
      if (gearApply(() => build(m, z).r, (r) => `Ingranaggi ${beltOf(r.doc, made)!.name}`)) { setTool("select"); sel = new Set([made]); refresh(); }
    });
  }
  function finishBelt(from: Center, to: Center) {
    if (askWheel(from, (c) => finishBelt(c, to)) || askWheel(to, (c) => finishBelt(from, c))) return;
    const no = beltBar(doc, [from, to].map(barOf));
    if (no) { toast(no); render(); return; }
    if (tool === "gear") { finishGears(from, to); return; }
    let made = "";
    edit(() => {
      const d = tidyD(dist(from.at, to.at) * 0.36), { belt, lost } = addBelt(doc, [wheelOf(from, d), wheelOf(to, d)]);
      settled();
      made = belt.id; sel = new Set([made]);
      toast(`Trasmissione ${belt.name}: i diametri nel pannello danno il rapporto${yielded(lost)}`);
    });
    if (made) { setTool("select"); sel = new Set([made]); refresh(); }
  }
  /** aggiunge un centro alla trasmissione, con il primo diametro e il primo lato con cui la cinghia passa */
  function growBelt(id: string, c: Center) {
    const b = beltOf(doc, id)!;
    if (!b.wheels.some((w) => w.point === c.point) && askWheel(c, (x) => growBelt(id, x))) return;
    const no = beltBar(doc, [barOf(c)], b);
    if (no) { toast(no); return; }
    if (b.module) { growGears(b, c); return; }
    edit(() => {
      const w = wheelOf(c, b.wheels[b.wheels.length - 1]!.d), fits = [1, 0.7, 0.5, 0.35].flatMap((k) => [false, true].map((out) => ({ d: tidyD(w.d * k), out }))).find((x) => typeof beltRun(doc, { ...b, wheels: [...b.wheels, { point: w.point, d: x.d, ...(x.out ? { out: true } : {}) }] }) !== "string");
      if (fits) { w.d = fits.d; if (fits.out) w.out = true; }
      const lost = addWheel(doc, id, w);
      settled();
      toast(`${pointOf(doc, w.point)!.name} è nella trasmissione ${b.name}${w.out ? ", con la cinghia che passa all'esterno: gira al contrario" : ""}${yielded(lost)}`);
    });
    setTool("select"); sel = new Set([id]); refresh();
  }

  /** aggiunge in fondo al treno una ruota: i suoi denti dicono dove va il suo supporto */
  function growGears(b: MBelt, c: Center) {
    const last = b.wheels[b.wheels.length - 1]!, name = pointOf(doc, c.point)!.name, stay = b.wheels.map((w) => w.point);
    const build = (z: number) => {
      const lost = addWheel(doc, b.id, wheelOf(c, b.module! * z, false, z));
      settled();
      const r = applyGears(doc, b.id, () => {}, [stay]);
      return typeof r === "string" ? r : { ...r, lost };
    };
    askGears(besides(c.at), `Ruota in ${name}, che ingrana con ${pointOf(doc, last.point)!.name}`, "Aggiungi", null, [[`Denti in ${name}`, NEW_TEETH]], (_, z) => ({ id: b.id, r: build(z[0]!) }), (_, z) => {
      if (gearApply(() => build(z[0]!), () => `${name} ingrana con ${pointOf(doc, last.point)!.name}, con ${z[0]} denti`)) { setTool("select"); sel = new Set([b.id]); refresh(); }
    });
  }
  /** monta la ruota di `point` su un altro albero o su un supporto vuoto. Se per il contatto si spostano dei supporti lo dice prima */
  function mount(b: MBelt, point: string, to: string, near: HTMLElement) {
    const r = applyMount(doc, b.id, point, to), s = shaftOf(doc, to), where = `${s ? `${s.name} in ` : ""}${pointOf(doc, s?.at ?? to)!.name}`;
    if (typeof r === "string") { toast(r); refresh(); return; }
    const go = () => {
      if (b.module) gearApply(() => applyMount(doc, b.id, point, to), () => `La ruota ora è su ${where}`);
      else edit(() => { doc = r.doc; toast(`La puleggia ora è su ${where}${yielded(r.lost)}`); });
    };
    if (!r.moved.length && !r.lost.length) { go(); return; }
    const box = near.getBoundingClientRect();
    openAsk(box.left - 340, box.top, `Monta la ruota di ${b.name} su ${where}`, [], "Monta", () => gearPreview(r, b.id), go, refresh);
  }

  // --- azioni degli strumenti --------------------------------------------------------------
  const drivenWhy = (m: MMotor) => `L'albero è mosso dalla trasmissione ${beltOf(doc, m.belt!)!.name}: per dargli il motore scegli la motrice nel suo pannello`;
  function dropMotor(shaft: string) { doc.motors = doc.motors.filter((m) => m.shaft !== shaft); }
  function putMotor(shaft: string) {
    dropMotor(shaft);
    const l = linksOn(doc, shaft)[0];
    doc.motors.push({ id: newId(doc, "m"), name: nextMotorName(doc), shaft, pivot: shaftOf(doc, shaft)!.at, link: l?.id ?? "", rpm: 30 });
  }
  function toggleMotor(shaft: string) {
    const m = motorOn(doc, shaft);
    if (m?.belt) { toast(drivenWhy(m)); return; }
    if (m) dropMotor(shaft); else putMotor(shaft);
  }
  /** su che cosa scorrerebbe il punto dov'è adesso, come valore per `setKind`: l'asola o l'asta che ha sotto, altrimenti una guida fissa */
  function railUnder(p: MPoint): string {
    const slot = hitSlot({ x: p.x, y: p.y }, p.id), under = hitLinks({ x: p.x, y: p.y }).find((l) => !l.points.includes(p.id));
    if (slot) return `slot:${slot.id}`;
    return under ? `${under.id}/${basePair(doc, under.id).join("/")}` : "guide";
  }
  /** per gli strumenti che lavorano sulle aste, una camma vale come il corpo su cui è calettata */
  const asLink = (h: Hit): Exclude<Hit, { type: "cam" | "belt" | "spring" | "torsion" }> => (h?.type === "belt" ? null : h?.type === "spring" || h?.type === "torsion" ? (hitLinks(h.at)[0] ? { type: "link", l: hitLinks(h.at)[0]! } : null) : h?.type === "cam" ? { type: "link", l: linkOf(doc, h.k.link)! } : h);
  function clickTool(w: Pt, e: PointerEvent) {
    const h = asLink(hit(w));
    if (tool === "torsion") placeTorsion(hit(w), e);
    else if (tool === "ground") {
      // un supporto che c'è già si seleziona soltanto: toglierlo porterebbe via anche motori, camme e trasmissioni
      if (h?.type === "point" && h.p.kind === "ground") { sel = new Set([h.p.id]); refresh(); toast(`${h.p.name} è già un supporto. Per toglierlo usa «Vincolo» nel suo pannello`); return; }
      edit(() => {
        if (h?.type === "point") { setKind(h.p.id, "ground"); sel = new Set([h.p.id]); }
        else if (h?.type === "link") { const p = addOnLink(h.l, w, e); p.kind = "ground"; sel = new Set([p.id]); }
        else { const s = snapPt(w, e); sel = new Set([addPoint(doc, s.x, s.y, "ground").id]); }
      });
    } else if (tool === "guide") {
      // nel vuoto nasce un corsoio da solo, come fa il supporto: gli elementi si collegano dopo
      if (!h) { edit(() => { const s = snapPt(w, e), p = addPoint(doc, s.x, s.y); setKind(p.id, "guide"); sel = new Set([p.id]); }); return; }
      if (h.type !== "point") { toast("Fai clic su un punto da far scorrere, o nel vuoto per un corsoio nuovo"); return; }
      const p = h.p;
      if (guideOf(doc, p.id)) { sel = new Set([p.id]); refresh(); toast(`${p.name} è già un corsoio. Per liberarlo usa «Vincolo» nel suo pannello`); return; }
      edit(() => {
        setKind(p.id, railUnder(p));
        sel = new Set([p.id]);
      });
    } else if (tool === "motor") {
      const at = h?.type === "point" && h.p.kind === "ground" ? h.p : null, l = h?.type === "link" ? h.l : h?.type === "point" && !at ? (linksAt(doc, h.p.id).length > 1 ? undefined : linksAt(doc, h.p.id).find((x) => x.shaft)) : undefined;
      const here = at ? shaftsAt(doc, at.id) : l?.shaft ? [shaftOf(doc, l.shaft)!] : [];
      if (!at && !here.length) { toast(refuse(doc, "motor", h?.type === "point" ? h.p.id : h?.type === "link" ? h.l.id : undefined)); return; }
      if (here.length > 1) {
        // più alberi sullo stesso centro: quale muovere lo sceglie chi disegna
        openMenu(e.clientX + 30, e.clientY, `Quale albero muove il motore in ${at!.name}?`, [here.map((s) => { const m = motorOn(doc, s.id); return shaftItem(s, () => edit(() => { putMotor(s.id); sel = new Set([linksOn(doc, s.id)[0]?.id ?? s.id]); }), m && (m.belt ? drivenWhy(m) : `Ha già il motore ${m.name}`)); })]);
        return;
      }
      // come per il supporto: lo strumento non toglie quello che c'è già
      const has = here[0] && motorOn(doc, here[0].id);
      if (has) { sel = new Set([l?.id ?? linksOn(doc, here[0]!.id)[0]?.id ?? here[0]!.id]); refresh(); toast(has.belt ? drivenWhy(has) : `L'albero ${here[0]!.name} ha già il motore ${has.name}: un albero ne porta uno solo. Per toglierlo usa il suo pannello`); return; }
      // su un supporto ancora vuoto nascono l'albero e il suo motore
      edit(() => { const s = here[0] ?? addShaft(doc, at!.id); putMotor(s.id); sel = new Set([l?.id ?? linksOn(doc, s.id)[0]?.id ?? s.id]); });
    } else if (tool === "trace") {
      if (!h || h.type === "cylinder" || h.type === "slot") { toast("Fai clic su un'asta o su un punto"); return; }
      edit(() => {
        if (h.type === "point") { const p = pointOf(doc, h.p.id)!; p.trace = !p.trace; sel = new Set([p.id]); }
        else { const p = addOnLink(h.l, w, e); p.trace = true; sel = new Set([p.id]); }
      });
    }
  }
  /** mette o toglie l'attuatore su guida da un corsoio */
  function toggleSlide(id: string) {
    const s = slideAt(doc, id);
    if (guideOf(doc, id)?.on.type !== "ground") { toast(refuse(doc, "slide", id)); return; }
    meant = !!s;
    edit(() => { if (s) { doc.slides = doc.slides.filter((x) => x !== s); prune(doc); } else addSlide(doc, id); sel = new Set([id]); });
  }
  /** nuovo punto del corpo, sull'asse se si tratta di un'asta semplice */
  function addOnLink(l: MLink, w: Pt, e: { altKey: boolean }): MPoint {
    let q = snapPt(w, e);
    if (corePoints(doc, l).length === 2) {
      const [a, b] = corePoints(doc, l).map((id) => pointOf(doc, id)!) as MPoint[] as [MPoint, MPoint], L = dist(a, b) || 1;
      const t = Math.min(L, Math.max(0, snapV(((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L, e)));
      q = { x: a.x + (t * (b.x - a.x)) / L, y: a.y + (t * (b.y - a.y)) / L };
    }
    const p = addPoint(doc, q.x, q.y);
    linkOf(doc, l.id)!.points.push(p.id);
    return p;
  }
  function finishLink(e: PointerEvent) {
    const s = pending!, w = toWorld(e);
    if (tool === "belt" || tool === "gear") {
      const to = centerAt(w);
      if (typeof to === "string") { toast(to); return; }
      if (dist(s.from, to.at) * view.k < 6) return;
      pending = null;
      finishBelt({ at: s.from, point: s.id!, ...(s.link ? { link: s.link } : {}) }, to);
      return;
    }
    pending = null;
    if (tool === "slot") { finishSlot(s.link!, s.from, w, e); return; }
    if (tool === "cam") { finishCam(s.id, s.from, w, e); return; }
    const end = asLink(hit(w)), to = end?.type === "point" ? end.p : end?.type === "slot" ? nearestInSlot(pathOfSlot(end.s), w) : snapPt(w, e);
    if (dist(s.from, to) < 1e-6 || (end?.type === "point" && end.p.id === s.id)) { render(); return; }
    let made = "", fresh = false;
    const shafts = new Set(doc.shafts.map((x) => x.id));
    edit(() => {
      const endLink = end?.type === "link" && end.l.id !== s.link && !(s.id && end.l.points.includes(s.id)) ? end.l : null;
      const inSlot = (id: string, at: Pt) => { const k = slotOf(doc, id)!, q = nearestInSlot(pathOfSlot(k), at), p = addPoint(doc, q.x, q.y); putInSlot(doc, p.id, k.id); return p; };
      const a = s.id ? pointOf(doc, s.id)! : s.slot ? inSlot(s.slot, s.from) : s.link ? addOnLink(linkOf(doc, s.link)!, s.from, e) : addPoint(doc, s.from.x, s.from.y);
      const b = end?.type === "point" ? pointOf(doc, end.p.id)! : end?.type === "slot" && !(s.id && linkOf(doc, end.s.link)!.points.includes(s.id)) ? inSlot(end.s.id, w) : endLink ? addOnLink(linkOf(doc, endLink.id)!, w, e) : addPoint(doc, to.x, to.y);
      if (tool === "spring" || tool === "damper") {
        const one = tool === "damper" ? "lo smorzatore" : "la molla";
        // un attacco nel vuoto è a telaio: una molla non può reggere un punto libero
        if (!s.id && !s.slot && !s.link) a.kind = "ground";
        if (!end) b.kind = "ground";
        if (doc.springs.some((c) => (c.a === a.id && c.b === b.id) || (c.a === b.id && c.b === a.id))) { toast("Tra questi due punti c'è già una molla o uno smorzatore: usa un attacco vicino"); return false; }
        if (doc.links.some((l) => l.points.includes(a.id) && l.points.includes(b.id))) { toast(`I due attacchi sono sullo stesso elemento: ${one} non lavorerebbe`); return false; }
        if (a.kind === "ground" && b.kind === "ground") { toast("Un attacco deve stare su un elemento che si muove"); return false; }
        const made = addSpring(doc, a.id, b.id, tool === "damper" ? "damp" : "push"), span = analyse(doc).ok ? cycleLengths(computeCycle(doc, 3), made) : null;
        tuneSprings(doc);
        if (span) fitSpring(made, span[0], dist(a, b));
        sel = new Set([made.id]);
        fresh = true;
        return;
      }
      const piston = tool === "cylinder" || tool === "actuator";
      if (piston && doc.cylinders.some((c) => (c.a === a.id && c.b === b.id) || (c.a === b.id && c.b === a.id))) { toast("Tra questi due punti c'è già un cilindro o un attuatore"); return false; }
      const had = new Set(doc.links.map((x) => x.id)), l = piston ? addCylinder(doc, a.id, b.id) : addLink(doc, [a.id, b.id]);
      if (tool === "actuator") cylinderOf(doc, l.id)!.axis = { law: defaultSteps(cylinderOf(doc, l.id)!.stroke) };
      if (tool === "actuator") retagCylinder(doc, cylinderOf(doc, l.id)!);
      if (had.has(l.id) && !sees(l.id)) { toast(`Tra questi due punti c'è già ${nameOf(l.id)}, ma ora è nascosto`); return false; }
      sel = new Set([l.id]);
      if (!piston && !had.has(l.id)) made = l.id;
    });
    if (fresh) { const id = [...sel][0]!; setTool("select"); sel = new Set([id]); refresh(); }
    // l'albero nuovo o quello vuoto trovato sul supporto è già una risposta: la scelta si può ignorare
    const own = made && shaftOf(doc, linkOf(doc, made)?.shaft);
    if (own && (shafts.has(own.id) || otherShafts(own).length)) { offer = { link: made, fresh: !shafts.has(own.id) }; render(); }
  }
  const otherShafts = (s: MShaft) => coaxialShafts(doc, s.at).filter((x) => x !== s && !isRoller(doc, x.id));
  /** scelta dell'albero accanto all'asta appena disegnata. Segue la vista e sparisce appena si fa altro */
  function placeOffer() {
    const l = offer && !sim ? linkOf(doc, offer.link) : undefined, own = shaftOf(doc, l?.shaft);
    let box = document.querySelector<HTMLElement>("#shaft-offer");
    if (!offer || !l || !own || pending) { box?.remove(); return; }
    if (box?.dataset.link !== l.id) {
      box?.remove();
      const { fresh } = offer, item = (label: string, on: boolean, run: () => void, shaft?: string) => {
        const b = button(label, () => { if (on) { offer = null; render(); } else edit(run); });
        b.setAttribute("aria-pressed", String(on));
        const light = (x: boolean) => () => { lit = x && shaft ? shaft : null; if (offer) render(); };
        b.onpointerenter = light(true); b.onpointerleave = light(false); b.onfocus = light(true); b.onblur = light(false);
        return b;
      };
      const keyed = (s: MShaft) => `Calettata su ${s.name}`;
      box = el("div", { id: "shaft-offer" }, item("Albero nuovo", fresh, () => loosen(l.id)), ...(fresh ? [] : [item(keyed(own), true, () => {}, own.id)]), ...otherShafts(own).slice(0, 4).map((s) => item(keyed(s), false, () => keyTo([l.id], s.id), s.id)));
      box.dataset.link = l.id;
      box.setAttribute("role", "group"); box.setAttribute("aria-label", `Albero di ${nameOf(l.id)}`);
      stage.append(box);
    }
    // accanto alla metà dell'asta, dal lato che resta libero sotto
    const [a, b] = corePoints(doc, l).map((id) => pointOf(doc, id)!) as [MPoint, MPoint], L = dist(a, b) || 1, side = a.x <= b.x ? 1 : -1;
    const x = view.x + ((a.x + b.x) / 2 + (side * (b.y - a.y) * 22) / L / view.k) * view.k, y = view.y - ((a.y + b.y) / 2 - (side * (b.x - a.x) * 22) / L / view.k) * view.k;
    box.style.left = `${Math.max(8, Math.min(b.y - a.y > 0 === a.x <= b.x ? x : x - box.offsetWidth, canvas.clientWidth - box.offsetWidth - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(y, canvas.clientHeight - box.offsetHeight - 8))}px`;
  }
  /** tipo che lo strumento Camma dà alle camme nuove */
  let camKind: CamType = "roller";
  /** le camme nuove sono piastre che traslano invece di dischi */
  let camLinear = false;
  /** nel vuoto lo strumento Camma crea una leva oscillante invece di una punteria */
  let camLever = false;
  /** cedente nuovo per il rullo Q, che si muove nella direzione (ux, uy): uno stelo in due guide, o una leva che oscilla attorno a una cerniera a telaio */
  function addFollower(Q: MPoint, ux: number, uy: number, size: number, lever: boolean) {
    if (lever) { Q.trace = true; addLink(doc, [addPoint(doc, Q.x + uy * size * 1.6, Q.y - ux * size * 1.6, "ground").id, Q.id]); return; }
    const T = addPoint(doc, Q.x + ux * size * 1.4, Q.y + uy * size * 1.4, "free", true), a = tidy((Math.atan2(uy, ux) * 180) / Math.PI);
    addLink(doc, [Q.id, T.id]); addGroundGuide(doc, Q.id, a); addGroundGuide(doc, T.id, a);
  }
  /**
   * Dalla camma al cedente: nel vuoto nasce il cedente scelto, su un'asta il contatto ne diventa un punto.
   * `shaft` è l'albero su cui calettarla, "" per uno nuovo: se manca e il supporto ne porta più di uno, lo sceglie chi disegna.
   */
  function finishCam(start: string | null, from: Pt, w: Pt, e: PointerEvent, shaft?: string) {
    const h = hit(w), p = h?.type === "point" ? h.p : null, to = p ?? snapPt(w, e), linear = camLinear || (!!start && guideOf(doc, start)?.on.type === "ground");
    if (p && p.id === start) { render(); return; }
    const g = p && guideOf(doc, p.id);
    if (p && (p.kind === "ground" || doc.cams.some((c) => c.point === p.id) || (g && g.on.type !== "ground") || (start && linksAt(doc, start).some((l) => l.points.includes(p.id))))) {
      const by = doc.cams.find((c) => c.point === p.id);
      toast(by ? `${p.name} è già mosso dalla camma ${by.name}. Un punto segue una camma sola: scegline un altro` : `${p.kind === "ground" || (g && g.on.type !== "ground") ? whatIs(doc, p.id) : `${p.name} sta su un elemento che gira sullo stesso supporto della camma`}. Il cedente deve potersi muovere rispetto alla camma: scegli un altro punto`); return;
    }
    if (start && !linear && shaft === undefined && dist(pointOf(doc, start)!, to) * view.k >= 12) {
      const follower = (l: MLink) => (p ? l.points.includes(p.id) : h?.type === "link" && h.l.id === l.id);
      const here = shaftsAt(doc, start).filter((s) => !linksOn(doc, s.id).some(follower));
      if (here.length > 1) {
        openMenu(e.clientX, e.clientY, `Su quale albero va la camma in ${pointOf(doc, start)!.name}?`, [here.map((s) => shaftItem(s, () => finishCam(start, from, w, e, s.id))), [{ label: "Un albero nuovo", run: () => finishCam(start, from, w, e, "") }]]);
        render();
        return;
      }
      shaft = here[0]?.id;
    }
    let made = "", motor: MMotor | undefined;
    edit(() => {
      const alone = !doc.motors.length && !doc.cylinders.length, O = start ? pointOf(doc, start)! : addPoint(doc, from.x, from.y, linear ? "free" : "ground");
      const Q = p ? pointOf(doc, p.id)! : h?.type === "link" && !h.l.points.includes(O.id) ? addOnLink(h.l, w, e) : addPoint(doc, to.x, to.y), P = dist(O, Q);
      if (P * view.k < 12) { toast("Il cedente è troppo vicino alla camma: trascina più lontano"); return false; }
      const round = (v: number) => Math.max(0.5, Math.round(v * 2) / 2);
      if (!linksAt(doc, Q.id).length && !guideOf(doc, Q.id)) {
        addFollower(Q, (Q.x - O.x) / P, (Q.y - O.y) / P, P, camLever);
      }
      const c = linear ? plateCam(O, Q, round(P * 2.4), round) : discCam(O, Q, shaft, round), m = camMotion(doc, c);
      const on = linear ? undefined : linkOf(doc, c.link)!.shaft;
      if (on && (!shaft || alone) && !motorOn(doc, on)) { putMotor(on); motor = motorOn(doc, on); }
      if (m && !linear) c.law = defaultLaw(round((P * 0.35) / m.unit));
      if (m && linear) for (const s of c.law) if (s.to) s.to = round((P * 0.22) / m.unit);
      if (!m) toast("Metti il cedente su una guida fissa o su un'asta con una cerniera a telaio");
      else if (camKind !== "roller" && !setCamType(c.id, camKind)) { c.type = "roller"; toast("Con questo cedente il tipo scelto non si può costruire: ho messo un rullo sul profilo"); }
      made = c.id;
    });
    if (!made) return;
    setTool("select"); sel = new Set([made]); refresh(); fit();
    // a che cosa si è legata, e il motore nato con lei: sul foglio non si nota
    const cam = camOf(doc, made)!, axle = shaftOf(doc, linkOf(doc, cam.link)!.shaft), mates = axle ? linksOn(doc, axle.id).filter((l) => l.id !== cam.link) : [];
    if (axle && ((start && mates.length) || motor)) toast(`Camma ${cam.name} sull'albero ${axle.name}${mates.length ? `, con ${listing(mates.map((l) => nameOf(l.id)))}` : ""}${motor ? `. Aggiunto il motore ${motor.name}` : ""}`);
  }
  /** camma a disco attorno a O, sull'albero scelto o su uno nuovo. Ha un corpo suo, così l'asta calettata con lei resta sul foglio; due camme sullo stesso albero lo condividono */
  function discCam(O: MPoint, Q: MPoint, shaft: string | undefined, round: (v: number) => number): MCam {
    const P = dist(O, Q);
    let body = shaft ? linksOn(doc, shaft).find((l) => isCamBody(doc, l) && !l.points.includes(Q.id)) : undefined;
    if (!body) { body = addCamBody(doc, O.id, round(P * 0.45)); body.shaft = shaft || addShaft(doc, O.id).id; }
    return addCam(doc, body.id, O.id, Q.id, round(P * 0.2), defaultLaw(1));
  }
  /** camma lineare su una piastra guidata che parte da O: se la piastra non c'è nasce qui, e nel vuoto anche il cilindro che la tira */
  function plateCam(O: MPoint, Q: MPoint, length: number, round: (v: number) => number): MCam {
    const on = guideOf(doc, O.id)?.on, P = dist(O, Q), law: MCamStep[] = [[0.35, 1], [0.15, 1], [0.35, 0], [0.15, 0]].map(([f, to]) => ({ deg: tidy(length * f!), to: to!, profile: "cycloidal" }));
    let angle = on?.type === "ground" ? on.angle : tidy((Math.atan2(Q.y - O.y, Q.x - O.x) * 180) / Math.PI - 90);
    if (!on) { if (Math.cos((angle * Math.PI) / 180) < -1e-9) angle += 180; addGroundGuide(doc, O.id, angle); }
    const ux = Math.cos((angle * Math.PI) / 180), uy = Math.sin((angle * Math.PI) / 180);
    const c = addCam(doc, "", O.id, Q.id, round(P * 0.15), law);
    c.linear = true;
    let body = linksAt(doc, O.id).find((l) => { c.link = l.id; return isPlate(doc, c); });
    if (!body) { const B = addPoint(doc, O.x - ux * length, O.y - uy * length); addGroundGuide(doc, B.id, angle); body = addLink(doc, [O.id, B.id]); }
    c.link = body.id;
    if (!on) { const G = addPoint(doc, O.x + ux * length * 1.7, O.y + uy * length * 1.7, "ground"); Object.assign(addCylinder(doc, G.id, O.id), { stroke: length, from: "out" }); }
    return c;
  }
  function finishSlot(link: string, from: Pt, to: Pt, e: { altKey: boolean }) {
    const l = linkOf(doc, link)!, core = corePoints(doc, l).map((id) => pointOf(doc, id)!);
    edit(() => {
      let a = snapPt(from, e), b = snapPt(to, e);
      if (core.length === 2 && !e.altKey) {
        // in un'asta semplice l'asola sta sull'asse
        const [A, B] = core as [MPoint, MPoint], L = dist(A, B) || 1, on = (p: Pt): Pt => { const t = snapV(((p.x - A.x) * (B.x - A.x) + (p.y - A.y) * (B.y - A.y)) / L); return { x: A.x + (t * (B.x - A.x)) / L, y: A.y + (t * (B.y - A.y)) / L }; };
        a = on(from); b = on(to);
      }
      if (dist(a, b) * view.k < 6) { toast("L'asola è troppo corta: trascina più lontano"); return false; }
      const size = Math.max(...core.map((p) => dist(p, core[0]!)));
      sel = new Set([addSlot(doc, link, a, b, Math.max(2, Math.round(size * 0.05))).id]);
    });
  }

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

  // --- informazioni al passaggio del mouse ----------------------------------------------------
  /** un elemento in breve. In Simula i valori sono quelli della posizione mostrata */
  function about(id: string): Card | null {
    const s = sample(), c = cycle, pos = posAt(s), rows: [string, string][] = [], add = (k: string, v: string | false | undefined | null) => { if (v) rows.push([k, v]); };
    const up = (t: string) => t.replace(/^./, (x) => x.toUpperCase()), names = (ids: string[]) => ids.map((x) => pointOf(doc, x)!.name).join(", ");
    const bad = info.issues.find((i) => i.ids.includes(id)), tail = { rows, ...(bad ? { bad: `${bad.level === "error" ? "Errore" : "Avviso"}: ${bad.text}` } : {}) };
    // vicino a un blocco velocità e forze crescono senza limite: lì non dicono niente
    const live = s && c && !c.limits && c.stop === null ? s : null, at = s && c ? Math.min(c.samples.length - 1, Math.round((s.t / c.period) * (c.samples.length - 1))) : 0, F = live && forces();
    const shaftOn = (key?: string) => { const x = shaftOf(doc, key); if (x) add("Albero", `${x.name}, ${shaftMotion(x.id)}`); };
    const p = pointOf(doc, id), l = linkOf(doc, id), y = cylinderOf(doc, id), k = slotOf(doc, id), cam = camOf(doc, id), b = beltOf(doc, id), axle = shaftOf(doc, id), motor = doc.motors.find((m) => m.id === id), slide = doc.slides.find((x) => x.id === id);
    if (p) {
      const q = pos(id), on = guideOf(doc, id)?.on, i = c?.index.get(id), load = loadOf(doc, id);
      add("Posizione", `X ${show(q.x, 2)}, Y ${show(q.y, 2)} mm`);
      add("Vincolo", p.kind === "ground" ? `cerniera a telaio${p.locked ? ", Fisso" : ""}` : !on ? "mobile" : on.type === "ground" ? `guida fissa a ${show(on.angle, 2)}°` : on.type === "slot" ? `perno nell'asola ${slotOf(doc, on.slot)!.name}` : `scorre lungo ${names([on.a, on.b]).replace(", ", "–")}`);
      if (live && p.kind !== "ground" && i !== undefined) { add("Velocità", `${fmt(pointValue(live, i, "v"), 3)} m/s`); add("Accelerazione", `${fmt(pointValue(live, i, "a"), 2)} m/s²`); }
      if (F) { const j = F.joints.find((x) => x.point === id) ?? F.guides.find((x) => x.point === id); add("Reazione", j && `${fmt(j.force[at]!, 1)} N`); }
      add("Unisce", listing([...linksAt(doc, id).filter((x) => !isCamBody(doc, x)).map((x) => nameOf(x.id)), ...doc.cylinders.filter((x) => x.a === id || x.b === id).map((x) => nameOf(x.id)), ...springsAt(doc, id).map((x) => nameOf(x.id)), ...torsionsAt(doc, id).map((x) => nameOf(x.id)), ...doc.cams.filter((x) => x.pivot === id || x.point === id).map((x) => nameOf(x.id))]));
      for (const x of shaftsAt(doc, id)) add(`Albero ${x.name}`, shaftMotion(x.id));
      for (const m of doc.motors) if (m.pivot === id && !m.belt) add(`Motore ${m.name}`, m.law ? "a posizioni" : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : turnText(m.rpm));
      if (load) add("Carichi", [(load.fx || load.fy) && `forza X ${show(load.fx)}, Y ${show(load.fy)} N`, load.resist && `resistenza ${show(load.resist)} N`, load.mass && `massa ${show(load.mass)} kg`].filter(Boolean).join("; "));
      return { title: pointTitle(p), ...tail };
    }
    if (l && !isCamBody(doc, l)) {
      const [A, B] = basePair(doc, id).map(pos) as [Pt, Pt], core = corePoints(doc, l), left = l.sketch?.cons.length ? missing(shapeOf(doc, id)) : -1;
      add(core.length > 2 ? `Distanza ${names(basePair(doc, id)).replace(", ", "–")}` : "Lunghezza", `${show(dist(A, B))} mm`);
      add("Angolo", `${show((Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI, 2)}°`);
      if (live && c) { add("Velocità angolare", `${fmt(linkValue(doc, c, live, id, "omega"), 2)} rad/s`); add("Accelerazione angolare", `${fmt(linkValue(doc, c, live, id, "alpha"), 1)} rad/s²`); }
      if (!s) add("Quote", left < 0 ? "nessuna: si ridimensiona trascinandone i punti" : left ? `vincolato in parte, ${left === 1 ? "ne manca 1" : `ne mancano ${left}`}` : "vincolato del tutto");
      add("Asole", slotsOf(doc, id).map((x) => x.name).join(", "));
      const kg = bodyMass(doc, l); add("Massa", !!kg && `${show(kg)} kg`);
      shaftOn(l.shaft);
      return { title: linkTitle(l), ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    const spring = springOf(doc, id);
    if (spring) {
      const x = F?.springs.find((r) => r.id === id), len = dist(pos(spring.a), pos(spring.b));
      add("Lunghezza", `${show(len, 2)} mm`);
      add(spring.type === "damp" ? "Forza" : spring.type === "pull" ? "Tiro" : "Spinta", `${fmt(Math.abs(x && s ? x.force[at]! : springForce(spring, len)), 1)} N`);
      for (const k of SPRING_KEYS[spring.type]) { const [sign, , unit] = springData()[k]; add(sign, `${show(spring[k] ?? 0)} ${unit}${spring.locks.includes(k) ? ", bloccato" : ""}`); }
      return { title: springTitle(spring), ...tail };
    }
    const twist = torsionOf(doc, id);
    if (twist) {
      const bend = s ? bendAt(twist, s) : twist.a1;
      add("Lavora tra", between(twist)); add("Freccia", `${fmt(bend, 1)}°`); add("Coppia", `${fmt(torsionTorque(twist, bend), 0)} N·mm`);
      for (const k of TORSION_KEYS) { const [sign, , unit] = torsionData[k]; add(sign, `${show(twist[k])} ${unit}${twist.locks.includes(k) ? ", bloccato" : ""}`); }
      return { title: `Molla ${twist.name}`, ...tail };
    }
    if (y) {
      const d = F && F.drivers.find((x) => x.id === id), own = motionOf(doc, id);
      add("Lunghezza", `${show(dist(pos(y.a), pos(y.b)), 2)} mm${y.length !== undefined && !sim ? ", bloccata" : ""}`);
      if (own) add("Comando", `ricavato dal movimento di ${targetName(doc, own.on)}`);
      else if (y.axis) add("Ciclo", `${show(lawTime(y.axis.law))} s, tabella di posizioni`);
      else { add("Corsa", `${show(y.stroke)} mm${y.hold ? ", bloccata" : ""}, disegnato con stelo ${y.from === "in" ? "dentro" : "fuori"}`); add("Ciclo", `${show(programTime(y.program))} s`); }
      if (d) add(d.effort[at]! < 0 ? "Tiro" : "Spinta", `${fmt(Math.abs(d.effort[at]!), 1)} N`);
      return { title: up(driverName(doc, id)), ...tail };
    }
    if (k) {
      const w = pathOfSlot(k);
      add("Elemento", linkTitle(linkOf(doc, k.link)!)); add(w.arc ? "Raggio" : "Interasse", `${show(w.arc ? w.radius : w.length)} mm`); add("Larghezza", `${show(k.width)} mm`);
      add("Perni", names(doc.guides.filter((g) => g.on.type === "slot" && g.on.slot === id).map((g) => g.point)) || "nessuno");
      return { title: `Asola ${k.name}`, ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    if (cam) {
      const m = camMotion(doc, cam), f = followerOf(doc, cam);
      add("Tipo", (cam.linear && PLATE_NAMES[cam.type]) || CAM_NAMES[cam.type]);
      add("Cedente", f && `${f.type === "slide" ? "punteria" : "leva oscillante"}, rullo in ${pointOf(doc, cam.point)!.name}`);
      if (m) { const r = camReport(cam, m); add(up(baseName(cam)), `${show(m.base, 2)} mm${cam.base === undefined ? "" : cam.linear ? ", bloccata" : ", bloccato"}`); add("Raggio rullo", `${show(cam.roller)} mm`); add("Alzata massima", liftText(cam, m)); add("Angolo di pressione", `${fmt(r.press, 1)}°${r.press > pressLimit(m) ? `, oltre ${pressLimit(m)}°` : ""}`); }
      if (F) add("Spinta sul cedente", `${fmt(F.cams.find((x) => x.id === id)!.force[at]!, 1)} N`);
      if (!cam.linear) shaftOn(linkOf(doc, cam.link)?.shaft);
      return { title: `Camma ${cam.name}`, ...tail };
    }
    if (b) {
      const run = b.module ? null : beltRun(doc, b), lead = leadWheel(doc, b);
      add("Modulo", !!b.module && `${show(b.module)} mm`);
      for (const w of b.wheels) { const x = wheelShaft(doc, w), r = lead && x && w !== lead ? beltRatio(lead, w) : null; add(`Centro ${pointOf(doc, w.point)!.name}`, `${b.module ? `${w.z} denti` : `Ø ${show(w.d)} mm`}${w === lead ? ", motrice" : r ? `, ${show(Math.abs(r))} giri per giro${r < 0 ? " al contrario" : ""}` : x ? "" : ", folle"}`); }
      if (run && typeof run !== "string") add("Lunghezza della cinghia", `${fmt(run.length, 1)} mm`);
      return { title: `${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`, ...tail, ...(s ? {} : { note: "Doppio clic: apre l'Editor." }) };
    }
    if (axle) {
      add("Supporto", pointOf(doc, axle.at)!.name); add("Porta", linksOn(doc, id).length ? up(bodies(linksOn(doc, id))) : "niente"); add("Moto", motionText(id));
      return { title: `Albero ${axle.name}`, ...tail };
    }
    if (motor) { add("Comando", motorText(motor).replace(/^[^:]*: /, "")); return { title: `Motore ${motor.name}`, ...tail }; }
    if (slide) { add("Muove", `corsoio ${pointOf(doc, slide.point)!.name}`); add("Ciclo", motionOf(doc, id) ? "ricavato da un movimento voluto" : `${show(lawTime(slide.axis.law))} s, tabella di posizioni`); return { title: `Attuatore ${slide.name}`, ...tail }; }
    return null;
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
  /** valori della variante agli stessi angoli di manovella (o alla stessa frazione del ciclo) */
  function aligned(ref: { doc: MechDoc; c: Cycle }, v: number[]): number[] {
    const c = cycle!, r = ref.c, n = r.samples.length - 1, total = r.samples[n]!.angle, m = mainMotor(ref.doc), here = mainMotor(doc);
    const byAngle = c.byAngle && r.byAngle && !!m && !!here;
    return c.samples.map((s, i) => {
      let f = i / (c.samples.length - 1);
      if (byAngle) f = (((crankAngle(doc, s.angle) - crankAngle(ref.doc, 0)) * Math.sign(m.rpm) + 7200 + (total > 361 ? s.angle - (s.angle % 360) : 0)) % total) / total;
      const x = Math.min(n, f * n), j = Math.min(n - 1, Math.floor(x));
      return v[j]! + (x - j) * (v[j + 1]! - v[j]!);
    });
  }
  function seriesFor(q: Quantity): Series[] {
    const c = cycle!, of = QUANTITIES.find((x) => x.id === q)!.of, F = forces(), ref = reference();
    if (of !== "other") {
      const items = of === "point" ? shown(movingPoints(doc)).filter((p) => p.trace).map((p) => ({ id: p.id, name: `Punto ${p.name}` })) : shown(movingLinks(doc)).map((l) => ({ id: l.id, name: linkTitle(l) }));
      return items.slice(0, 8).map((it) => {
        const same = ref && (of === "point" ? ref.c.index.has(it.id) : linkOf(ref.doc, it.id));
        return { ...it, color: colorOf(it.id), values: valuesOf(doc, c, q, it.id), ...(same ? { ref: aligned(ref, valuesOf(ref.doc, ref.c, q, it.id)) } : {}) };
      });
    }
    if (q === "mu") {
      const v = muOf(doc, c), r = ref && muOf(ref.doc, ref.c);
      return v ? [{ id: "mu", name: "Trasmissione", color: "var(--s1)", values: v, ...(ref && r ? { ref: aligned(ref, r) } : {}) }] : [];
    }
    if (q === "lift" || q === "press") return shown(doc.cams).slice(0, 8).map((k) => {
      const o = ref && camOf(ref.doc, k.id), v = o && camSeries(ref.doc, ref.c, o)[q];
      return { id: k.id, name: `Camma ${k.name}`, color: colorOf(k.id), values: camSeries(doc, c, k)[q], ...(ref && v?.length ? { ref: aligned(ref, v) } : {}) };
    });
    if (q === "stroke") return driverIds(doc).filter((id) => sees(id) && !doc.motors.some((m) => m.id === id)).slice(0, 8).map((id) => { const L = driveSeries(doc, c, id).pos, lo = Math.min(...L); return { id, name: driverName(doc, id), color: colorOf(id), values: L.map((x) => x - lo) }; });
    if (q === "rate") return driverIds(doc).filter((id) => sees(id) && !doc.motors.some((m) => m.id === id)).slice(0, 8).map((id) => ({ id, name: driverName(doc, id), color: colorOf(id), values: driveSeries(doc, c, id).vel }));
    if (!F) return [];
    if (q === "spring") return F.springs.filter((r) => sees(r.id)).slice(0, 8).map((r, i) => ({ id: r.id, name: springTitle(springOf(doc, r.id)!), color: `var(--s${i + 1})`, values: r.force }));
    if (q === "twist") return F.torsions.filter((t) => sees(t.id)).slice(0, 8).map((t, i) => ({ id: t.id, name: `Molla ${torsionOf(doc, t.id)!.name}`, color: `var(--s${i + 1})`, values: t.torque }));
    if (q === "contact") return shown(doc.cams).slice(0, 8).map((k) => ({ id: k.id, name: `Camma ${k.name}`, color: colorOf(k.id), values: F.cams[doc.cams.indexOf(k)]!.force }));
    if (q === "reaction") return F.joints.filter((j) => sees(j.point)).slice(0, 8).map((j, i) => ({ id: j.point, name: hingeName(j.point), color: `var(--s${i + 1})`, values: j.force }));
    const R = ref && computeForces(ref.doc, ref.c);
    // senza una variante di confronto, tratteggiato c'è lo stesso meccanismo senza molle
    const bare = !ref && hasSprings() ? computeForces(springless(), c) : null, plain = bare ? driverTotals(doc, bare) : [];
    const totals = R ? driverTotals(ref!.doc, R) : [];
    return driverTotals(doc, F).filter((d) => d.shafts.some(sees)).filter((d) => q === "power" || (d.type === "motor") === (q === "torque")).slice(0, 8).map((d) => {
      const k = q === "power" ? "power" as const : "effort" as const, r = totals.find((x) => x.id === d.id);
      const p = plain.find((x) => x.id === d.id);
      return { id: d.id, name: p ? `${d.name} (tratteggiato: senza molle)` : d.name, color: colorOf(d.id), values: d[k], ...(ref && r ? { ref: aligned(ref, r[k]) } : p ? { ref: p[k] } : {}) };
    });
  }
  const EMPTY: Partial<Record<Quantity, string>> = {
    spring: "Il meccanismo non ha molle: aggiungine una in Disegno.", twist: "Il meccanismo non ha molle di torsione: aggiungine una in Disegno.", stroke: "Il meccanismo non ha cilindri né attuatori.", rate: "Il meccanismo non ha cilindri né attuatori.", lift: "Il meccanismo non ha camme.", press: "Il meccanismo non ha camme.", mu: "L'angolo di trasmissione si calcola per quadrilateri e biella-manovella con un solo motore.",
  };
  // --- finestra dei tratti --------------------------------------------------------------------
  let lawsOpen = false;
  /** modifica la legge di una camma, di un movimento o di un azionamento */
  function changeLaw(id: string, fn: (d: Draft) => unknown, keep = true): boolean {
    const c = camOf(doc, id);
    if (c) return camEdit(id, (k) => (fn({ law: k.law, mode: k.linear ? "line" : "loop", keep, shift: (d) => { k.phase = tidyTurn(k.phase + d); } }) === false ? false : undefined));
    const law = doc.motions.find((m) => m.id === id)?.law ?? doc.motors.find((m) => m.id === id)?.law ?? doc.slides.find((s) => s.id === id)?.axis.law ?? cylinderOf(doc, id)?.axis?.law;
    return !!law && fn({ law, mode: "time", keep, shift: () => {} }) !== false;
  }
  const timeline = new Timeline($("#laws"), {
    doc: () => doc, seen: sees, picked: () => sel, can: () => !!cycle, toast,
    color: (l) => (l.kind === "motion" ? "var(--given)" : colorOf(l.id)),
    pick: (l) => { if (pick) pick = null; if (!sel.has(l.target) || sel.size > 1) sel = new Set([l.target]); refresh(); },
    degrees: () => { const m = mainMotor(doc); return m && m.rpm ? 6 * Math.abs(m.rpm) : null; },
    begin: () => { const now = JSON.stringify(doc); lawDrag = { before: now, good: now }; },
    live: (l, fn) => {
      if (!lawDrag) return;
      doc = JSON.parse(lawDrag.before) as MechDoc;
      if (changeLaw(l.id, fn)) lawDrag.good = JSON.stringify(doc); else doc = JSON.parse(lawDrag.good) as MechDoc;
      recomputeSoon();
    },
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
    start: () => { const r = stage.getBoundingClientRect(), h = Math.min(380, r.height * 0.55); return { x: r.left + 8, y: r.bottom - h - 62, w: r.width - 16, h }; },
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
  const lawsButton = (id: string) => button("Modifica nel grafico…", () => { timeline.show(id); showLaws(true); }, "link");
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
      for (const m of doc.motions) if (m.on.type === "path" && ids.has(m.on.point)) for (const s of m.law) { const f = fn({ x: s.to, y: s.y ?? 0 }); s.to = tidy(f.x) || 0; s.y = tidy(f.y) || 0; }
      for (const l of doc.loads) if (ids.has(l.point)) { const f = fn({ x: l.fx, y: l.fy }); l.fx = f.x || 0; l.fy = f.y || 0; }
      if (mirror) for (const c of doc.cams) if (ids.has(c.pivot) && !c.linear) { if (c.cw) delete c.cw; else c.cw = true; }
      // allo specchio anche i motori girano al contrario
      if (mirror) for (const l of doc.links) if (l.sketch && l.points.every((p) => ids.has(p))) mirrorSketch(l.sketch);
      // il verso relativo cambia se si specchia solo uno tra chi segue e chi è seguito
      if (mirror) for (const m of doc.motors) { const lead = leadOf(doc, m); if (lead && ids.has(m.pivot) !== ids.has(lead.pivot)) { if (m.rev) delete m.rev; else m.rev = true; } }
      if (mirror) for (const m of doc.motors) if (ids.has(m.pivot) && !m.belt) { m.rpm = -m.rpm; if (m.swing) m.swing.angle = -m.swing.angle; for (const s of m.law ?? []) s.to = -s.to || 0; }
      for (const t of doc.torsions) if ([t.b, ...(t.a ? [t.a] : [])].every((l) => linkOf(doc, l)!.points.every((p) => ids.has(p)))) { whole.add(t.id); if (mirror) t.dir = t.dir === 1 ? -1 : 1; }
      let lost = 0;
      for (const b of doc.belts) if (b.wheels.every((w) => ids.has(w.point))) lost += turnBelt(doc, b, fn);
      if (lost) warn(`Nelle trasmissioni ${lost > 1 ? `sono decaduti ${lost} vincoli` : "è decaduto un vincolo"} che non si potevano girare`);
      const flip = (law: MotionStep[]) => { for (const s of law) s.to = -s.to || 0; };
      if (mirror) for (const m of doc.motions) if (m.on.type === "turn" && ids.has(m.on.pivot)) flip(m.law);
      // corsoi: se la direzione della guida ora punta dall'altra parte, cambiano segno le posizioni
      for (const [point, was] of rails) {
        const now = railDir(point);
        if (now.x * was.x + now.y * was.y > 0) continue;
        const s = slideAt(doc, point), m = doc.motions.find((x) => x.on.type === "slide" && x.on.point === point);
        if (s) flip(s.axis.law);
        if (m) flip(m.law);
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
  // --- tasto destro ---------------------------------------------------------------------------
  /** che cos'altro sparirebbe con questa modifica, oltre a `named`: si prova su una copia */
  function losses(fn: () => void, named: Iterable<string> = []): string[] {
    const was = doc, skip = new Set(named);
    let next = was;
    doc = structuredClone(was);
    try { fn(); next = doc; } finally { doc = was; }
    const gone = <T extends { id: string }>(a: T[], b: T[], name: (x: T) => string) => a.filter((x) => !skip.has(x.id) && !b.some((y) => y.id === x.id)).map(name);
    return [...gone(was.links.filter((l) => !isCamBody(was, l)), next.links, (l) => nameOf(l.id)), ...gone(was.cylinders, next.cylinders, (c) => `${c.axis ? "attuatore" : "cilindro"} ${c.name}`),
      ...gone(was.springs, next.springs, (r) => `${springNoun(r)} ${r.name}`), ...gone(was.torsions, next.torsions, (t) => `molla ${t.name}`), ...gone(was.cams, next.cams, (c) => `camma ${c.name}`), ...gone(was.slots, next.slots, (k) => `asola ${k.name}`), ...gone(was.belts, next.belts, (b) => `trasmissione ${b.name}`), ...gone(was.motors.filter((m) => !m.belt), next.motors, (m) => `motore ${m.name ?? ""}`), ...gone(was.shafts.filter((s) => s.keep), next.shafts, (s) => `albero ${s.name}`),
      ...lostWheels(was, next).map(({ b, w }) => `centro ${pointOf(was, w.point)!.name} di ${b.name}`),
      ...gone(was.slides, next.slides, (s) => `attuatore ${s.name}`), ...gone(was.motions, next.motions, (m) => `movimento voluto di ${targetName(was, m.on)}`),
      ...gone(was.guides.filter((g) => !skip.has(g.point) && pointOf(next, g.point)), next.guides, (g) => `guida di ${pointOf(was, g.point)!.name}`)];
  }
  /** voce che porta via qualcosa: il nome lo dice prima */
  const taking = (label: string, fn: () => void, named: Iterable<string>) => { const l = losses(fn, named); return l.length ? `${label} (toglie ${listing(l)})` : label; };
  const cmdItem = (id: string, more: Partial<MenuItem> = {}): MenuItem | false => {
    const c = commands.find((x) => x.id === id)!;
    return canRun(c, undefined) && { label: c.label, icon: c.icon, ...(c.keys ? { key: keyLabel(c.keys[0]!) } : {}), ...(c.danger ? { danger: true } : {}), run: c.run, ...more };
  };
  /** icone 20×20 degli elementi che si aggiungono dal menu */
  const ADD = { link: `<path d="M5 15 L15 5"/><circle cx="3.8" cy="16.2" r="1.8"/><circle cx="16.2" cy="3.8" r="1.8"/>`, cylinder: `<path d="M2 18 L4 16M3 13 L9 7 L13 11 L7 17 Z M11 9 L17 3"/><circle cx="17.5" cy="2.5" r="1.3"/>`,
    spring: `<path d="M2 16 L5 13 L4 9 L10 13 L7 6 L13 10 L11 4 L15 6 L18 3"/>`,
    damper: `<path d="M2 17 L5 14M7.5 16.5 L3.5 12 L9 7 L13 11.5 Z M7 10 L10 13.3 M8.5 11.6 L18 3"/>`,
    torsion: `<path d="M17.5 14 H10 a4.5 4.5 0 1 1 4.5 -4.5 a3 3 0 1 1 -3 -3 L17.5 3"/>`,
    ground: `<circle cx="10" cy="5" r="2.2"/><path d="M9 7 L5.5 14 H14.5 L11 7M3.5 14 H16.5M6 14l-2 3M10 14l-2 3M14 14l-2 3"/>`, guide: `<rect x="5" y="5" width="10" height="6"/><circle cx="10" cy="8" r="1.4"/><path d="M2.5 13 H17.5M6 13l-2 3M10 13l-2 3M14 13l-2 3"/>`, point: `<circle cx="10" cy="10" r="2.5"/><path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3"/>` };
  /** «Asta da qui»: il primo estremo è dove si è aperto il menu, il secondo si sceglie con un clic */
  const fromHere = (t: "link" | "cylinder" | "spring" | "damper", h: Hit, w: Pt, e: MouseEvent): MenuItem => ({ label: `${t === "link" ? "Asta" : t === "cylinder" ? "Cilindro" : t === "damper" ? "Smorzatore" : "Molla"} da ${h?.type === "point" ? h.p.name : "qui"}`, icon: ADD[t], run: () => {
    setTool(t); if (rail !== "draw") { rail = "draw"; renderPalette(); }
    begin(h, w, e); refresh();
  } });
  /** un albero da scegliere in un menu: indicandolo si evidenzia sul foglio */
  const shaftItem = (s: MShaft, run: () => void, off?: string | false): MenuItem => ({ label: `${s.name}, ${linksOn(doc, s.id).length ? `con ${onShaft(s.id)}` : "vuoto"}`, off, run, show: (on) => { lit = on ? s.id : null; render(); } });
  const motorItem = (shaft: string, label = "Motore"): MenuItem => { const m = motorOn(doc, shaft); return m?.belt ? { label, checked: false, off: drivenWhy(m), run: () => {} } : { checked: !!m, run: () => edit(() => toggleMotor(shaft)), label: taking(label, () => toggleMotor(shaft), m ? [m.id] : []) }; };
  /** calettare su un altro albero con lo stesso centro, o rendere folle */
  const shaftItems = (link: string): MenuItem[] => {
    const s = shaftOf(doc, linkOf(doc, link)?.shaft);
    if (!s) return [];
    return [...coaxialShafts(doc, s.at).filter((x) => x !== s).slice(0, 4).map((x): MenuItem => ({ label: taking(`Caletta su ${x.name}, ${linksOn(doc, x.id).length ? `con ${onShaft(x.id)}` : "vuoto"}`, () => joinShaft(doc, link, x.id), []), run: () => edit(() => keyTo([link], x.id)) })),
      ...(linksOn(doc, s.id).length > 1 ? [{ label: `Rendi folle su ${s.name}`, run: () => edit(() => loosen(link)) }] : []), { label: `Apri albero ${s.name}`, run: () => openShaft(s.id) }];
  };

  function pointMenu(p: MPoint, w: Pt, e: MouseEvent): MenuGroups {
    const id = p.id, on = guideOf(doc, id)?.on, still = !!p.locked && "Prima togli «Fisso»";
    const kindNow = p.kind === "ground" ? "ground" : on ? "rail" : "free", rail0 = on ? "" : railUnder(p);
    const slotName = on?.type === "slot" ? on.slot : rail0.startsWith("slot:") ? rail0.slice(5) : "", [, a, b] = on?.type === "link" ? ["", on.a, on.b] : rail0.split("/");
    const railName = slotName ? `Perno nell'asola ${slotOf(doc, slotName)!.name}` : a && b ? `Corsoio lungo ${pointOf(doc, a)!.name}–${pointOf(doc, b)!.name}` : "Corsoio su guida fissa";
    const kind = (k: "free" | "ground" | "rail", label: string): MenuItem => {
      const set = () => setKind(id, k === "rail" ? rail0 : k), now = k === kindNow;
      return { label: now ? label : taking(label, set, [id, ...doc.guides.filter((g) => g.point === id).map((g) => g.id)]), radio: true, checked: now, off: !now && still, run: () => { if (!now) listed(`Togliendo il vincolo da ${p.name}`, set); } };
    };
    // la voce ne nomina solo alcuni: se sono di più si elencano tutti prima
    const listed = (title: string, fn: () => void) => { const lost = losses(fn, [id, ...doc.guides.filter((g) => g.point === id).map((g) => g.id)]); if (lost.length > 3) askLoss(title, lost, () => { meant = true; edit(fn); }); else edit(fn); };
    const shafts = p.kind === "ground" ? shaftsAt(doc, id) : [], shared = sharedPoints(doc, new Set([id])).length > 0, slide = slideAt(doc, id);
    const seenAll = !seen || ownersOf(doc, id).every((o) => sees(o.id)), drop = () => removeItems(doc, new Set([id]));
    return [
      [fromHere("link", { type: "point", p }, w, e), fromHere("cylinder", { type: "point", p }, w, e), fromHere("spring", { type: "point", p }, w, e), fromHere("damper", { type: "point", p }, w, e),
        torsionPairs(doc, id).length > 0 && { label: "Molla di torsione", icon: ADD.torsion, run: () => placeTorsion({ type: "point", p }, e) }],
      [kind("free", "Mobile"), kind("ground", "Cerniera a telaio"), kind("rail", railName)],
      [...shafts.map((s) => motorItem(s.id, shafts.length > 1 ? `Motore su ${onShaft(s.id)}` : "Motore")),
        ...(p.kind === "ground" && !shafts.length ? [{ label: "Motore", checked: false, run: () => edit(() => { const s = addShaft(doc, id); putMotor(s.id); sel = new Set([s.id]); }) }] : []),
        ...shafts.map((s) => ({ label: `Apri albero ${s.name}`, run: () => openShaft(s.id) })),
        on?.type === "ground" && { label: "Attuatore lineare", checked: !!slide, run: () => toggleSlide(id) },
        p.kind === "ground" && { label: "Fisso: non si sposta sul foglio", checked: !!p.locked, run: () => edit(() => { const q = pointOf(doc, id)!; if (q.locked) delete q.locked; else q.locked = true; }, true) },
        p.kind !== "ground" && { label: "Mostra traiettoria e grafico", checked: p.trace, run: () => edit(() => { const q = pointOf(doc, id)!; q.trace = !q.trace; }) }],
      [shared && { label: taking("Separa gli elementi uniti qui", () => splitAll(doc, id), [id]), icon: ICON.split, run: () => { edit(() => splitAll(doc, id), true); toast(`Separati gli elementi uniti in ${p.name}. Restano dove sono finché non li trascini`); } },
        { label: taking(`Elimina ${pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, drop, [id, ...doc.guides.filter((g) => g.point === id).map((g) => g.id)]), icon: ICON.delete, danger: true, off: still || (!seenAll && "Serve anche a un elemento nascosto"), run: () => listed(`Eliminando ${pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, drop) }],
    ];
  }
  /** aste, cilindri, asole e camme: `under` sono le aste coperte da quello su cui si è fatto clic. Senza `w`, dalla gerarchia, mancano le voci legate a un posto del foglio */
  function itemMenu(h: Exclude<Hit, null | { type: "point" }>, id: string, w: Pt | null, e: MouseEvent): MenuGroups {
    const l = h.type === "link" ? h.l : null;
    const under = w ? hitLinks(w).filter((x) => x.id !== id).slice(0, 4) : [];
    const host = h.type === "slot" ? h.s.link : l?.id, full = !!host && isDefined(doc, host);
    return [
      [cmdItem("element", { label: "Apri nell'Editor" }), l && w && fromHere("link", h, w, e), l && w && fromHere("cylinder", h, w, e), l && w && fromHere("spring", h, w, e), l && w && fromHere("damper", h, w, e),
        l && w && { label: "Aggiungi un punto qui", icon: ADD.point, off: full && "L'elemento è vincolato del tutto: aggiungi il punto nell'Editor", run: () => edit(() => { sel = new Set([addOnLink(linkOf(doc, l.id)!, w, e).id]); }) }],
      [!!l?.shaft && motorItem(l.shaft), h.type === "cam" && !h.k.linear && motorItem(linkOf(doc, h.k.link)!.shaft!),
        h.type === "cam" && (h.k.base !== undefined || (camMotion(doc, h.k)?.base ?? 0) > 0) && { label: `Blocca ${h.k.linear ? "l'altezza" : "il raggio"} base`, checked: h.k.base !== undefined, run: () => lockBase(id, h.k.base === undefined) }, ...(l ? shaftItems(l.id) : h.type === "cam" && !h.k.linear ? shaftItems(h.k.link) : []),
        h.type === "spring" && { label: "Blocca tutti i dati", checked: SPRING_KEYS[h.r.type].every((k) => h.r.locks.includes(k)), run: () => edit(() => { const x = springOf(doc, id)!, keys = SPRING_KEYS[x.type]; x.locks = keys.every((k) => x.locks.includes(k)) ? [] : [...keys]; }) },
        h.type === "torsion" && { label: "Blocca tutti i dati", checked: TORSION_KEYS.every((k) => h.t.locks.includes(k)), run: () => edit(() => { const x = torsionOf(doc, id)!; x.locks = TORSION_KEYS.every((k) => x.locks.includes(k)) ? [] : [...TORSION_KEYS]; }) },
        h.type === "torsion" && { label: "Inverti il verso", run: () => edit(() => { const x = torsionOf(doc, id)!; x.dir = x.dir === 1 ? -1 : 1; }) },
        h.type === "cylinder" && { label: "Blocca tutte le misure", checked: cylinderLocked(cylinderOf(doc, id)!), run: () => edit(() => { const y = cylinderOf(doc, id)!; lockCylinder(y, !cylinderLocked(y)); }) },
        h.type === "cylinder" && { label: "Inverti attacchi", run: () => edit(() => { const g = cylinderOf(doc, id)!; [g.a, g.b] = [g.b, g.a]; }) }],
      under.map((x) => ({ label: `Scegli ${nameOf(x.id)}, che sta sotto`, run: () => { sel = new Set([x.id]); refresh(); } })),
      [h.type === "belt" && { label: h.b.module ? "Aggiungi una ruota" : "Aggiungi un centro", run: () => { const { b } = h; setTool(b.module ? "gear" : "belt"); growing = b.id; refresh(); } }],
      [h.type !== "slot" && h.type !== "belt" && h.type !== "spring" && h.type !== "torsion" && cmdItem("duplicate"),
        cmdItem("delete", { label: taking(`Elimina ${h.type === "slot" ? `asola ${h.s.name}` : nameOf(id)}`, () => removeItems(doc, new Set([id])), [id]), off: h.type === "slot" && full && "L'elemento è vincolato del tutto: togli l'asola nell'Editor" })],
    ];
  }
  /** albero, dalla sua riga nella gerarchia: con i suoi elementi non si elimina */
  function shaftMenu(s: MShaft): MenuGroups {
    const links = linksOn(doc, s.id), off = isRoller(doc, s.id) ? "Porta il rullo di una trasmissione: togli il suo centro dalla trasmissione" : links.length > 0 && `Porta ${onShaft(s.id)}: elimina prima questi elementi, o rendili folli`;
    return [[motorItem(s.id)], [cmdItem("delete", { label: off ? `Elimina albero ${s.name}` : taking(`Elimina albero ${s.name}`, () => removeItems(doc, new Set([s.id])), [s.id]), off })]];
  }
  function selectionMenu(): MenuGroups {
    // Canc procede un passo alla volta: la voce dice quale sarà il prossimo
    const next = heldPoints(doc, sel).length ? "Togli telai e guide dai punti scelti" : sharedPoints(doc, sel).length ? "Separa gli elementi uniti nei punti scelti" : "";
    const drop = () => removeItems(doc, sel);
    return [[cmdItem("join", { label: "Unisci in un corpo rigido" }), cmdItem("duplicate")], [cmdItem("rotate", { label: "Ruota di 90°" }), cmdItem("mirror-h"), cmdItem("mirror-v")],
      [{ label: "Sposta in un livello nuovo", run: moveToNewLayer }],
      [cmdItem("delete", { label: next ? taking(next, () => (heldPoints(doc, sel).length ? freePoints(doc, new Set(heldPoints(doc, sel).map((p) => p.id))) : sharedPoints(doc, sel).forEach((x) => splitAll(doc, x))), [...doc.guides.filter((g) => sel.has(g.point)).map((g) => g.id)]) : taking("Elimina la selezione", drop, sel) })]];
  }
  const viewItem: MenuItem = { label: "Adatta la vista", icon: ICON.fit, key: "F", run: fit };
  function sheetMenu(w: Pt, e: MouseEvent): MenuGroups {
    return [[fromHere("link", null, w, e), fromHere("cylinder", null, w, e), fromHere("spring", null, w, e), fromHere("damper", null, w, e),
      { label: "Supporto a telaio qui", icon: ADD.ground, run: () => edit(() => { const s = snapPt(w, e); sel = new Set([addPoint(doc, s.x, s.y, "ground").id]); }) },
      { label: "Corsoio su guida qui", icon: ADD.guide, run: () => edit(() => { const s = snapPt(w, e), p = addPoint(doc, s.x, s.y); setKind(p.id, "guide"); sel = new Set([p.id]); }) }],
    [cmdItem("undo"), cmdItem("redo")], [cmdItem("select-all"), viewItem], [{ label: "Simula", off: !cycle && "Il meccanismo non è ancora simulabile", run: () => setMode(true) }]];
  }
  const simMenu = (): MenuGroups => [[{ label: playing ? "Pausa" : "Avvia", key: "Spazio", run: () => runCommand("play") }, { label: "Riparti dall'inizio", run: () => runCommand("restart") }], [viewItem], [{ label: "Torna a Disegna", run: () => setMode(false) }]];

  /** dito fermo sul foglio: conto alla rovescia, dove è cominciato e quando ha aperto il menu */
  let press = 0, pressed = -Infinity, pressAt: PointerEvent | null = null;
  for (const t of ["pointerup", "pointercancel"] as const) canvas.addEventListener(t, () => { clearTimeout(press); pressAt = null; });
  // alzando il dito il clic finirebbe sul menu appena aperto
  canvas.addEventListener("touchend", (e) => { if (pressed > -Infinity) e.preventDefault(); }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (performance.now() - pressed > 1000) menuAt(e, (e as PointerEvent).pointerType === "touch");
  });
  function menuAt(e: MouseEvent, touch: boolean) {
    clearTimeout(press);
    // a metà di un trascinamento il menu non si apre; tenendo premuto col dito sì, se non si è mosso niente
    if (touch ? touches.size > 1 || (!sim && tool !== "select") || (drag?.kind === "move" && drag.moved) : held || drag) return;
    drag = null; marquee = null;
    // con il dito il riquadro del mouse non c'è: si apre dal menu
    const told = (id: string | null): MenuGroups => (touch && id ? [[{ label: "Informazioni", run: () => pinCard(e.clientX, e.clientY, () => about(id)) }]] : []);
    if (sim) { const id = hitId(hit(toWorld(e))); refresh(); openMenu(e.clientX, e.clientY, "Simulazione", [...told(id), ...simMenu()]); return; }
    // come Esc: prima si interrompe quello che si stava facendo
    if (pick) { pick = null; refresh(); return; }
    if (pending) { pending = null; caught = null; render(); return; }
    if (tool !== "select") setTool("select");
    const w = toWorld(e), h = hit(w), id = hitId(h) ?? "";
    const all = selPoints(), many = !!id && sel.size > 1 && (sel.has(id) || [...selPoints([id])].every((i) => all.has(i)));
    if (!many) sel = new Set(id ? [id] : []);
    refresh();
    const name = !h ? "Foglio" : many ? `${sel.size} elementi selezionati` : h.type === "point" ? pointTitle(h.p) : h.type === "slot" ? `Asola ${h.s.name}` : nameOf(id).replace(/^./, (c) => c.toUpperCase());
    openMenu(e.clientX, e.clientY, name, !h ? sheetMenu(w, e) : many ? selectionMenu() : [...told(id), ...(h.type === "point" ? pointMenu(h.p, w, e) : itemMenu(h, id, w, e))]);
  }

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
  /** colori del tema chiaro: file, relazione e video non dipendono da quello dello schermo */
  const LIGHT: Record<string, string> = { "--ink": "#1d2430", "--text": "#1d2430", "--muted": "#5a6577", "--sheet": "#ffffff", "--accent": "#2563eb", "--accent-soft": "#dbe6fd", "--body": "#e8edf6", "--spring": "#0f766e",
    "--sel": "#ea580c", "--given": "#b0179a", "--twin": "#96591a", "--error": "#d92d20", "--s1": "#257de0", "--s2": "#f47230", "--s3": "#00b894", "--s4": "#f2a600", "--s5": "#ee7fac", "--s6": "#008a17", "--s7": "#6a4ce2", "--s8": "#ec4647" };
  const lightOnly = (t: string) => t.replace(/var\((--[\w-]+)\)/g, (_, v: string) => LIGHT[v] ?? "#000000");
  /** il file non ha il foglio di stile: si scrivono le regole del disegno con i colori effettivi */
  const sheetCss = () => lightOnly([...document.styleSheets].flatMap((x) => { try { return [...x.cssRules]; } catch { return []; } }).map((r) => r.cssText).filter((t) => /^\.m-/.test(t)).join("\n"));
  const extent = (s: Sample | null): Pt[] => { const pos = posAt(s); return [...shown(doc.points), ...traces().flatMap((t) => t.points), ...beltExtent({ ...doc, belts: shown(doc.belts) }), ...camExtent({ ...doc, cams: shown(doc.cams) }), ...shown(doc.points).map((p) => pos(p.id)), ...(opts.outlines ? partExtent(doc, shown(doc.links), pos) : []), ...(doc.skeleton && !doc.skeletonOff ? skeletonExtent(doc.skeleton) : [])]; };
  const inkOf = (s: Sample | null) => imageTag() + lightOnly((doc.skeletonFront ? "" : importedTag(1 / view.k) + skeletonTag()) + mechanism(s, true));
  /** esegue `fn` con segni e scritte grandi come se il disegno fosse a `k` pixel per mm */
  function atScale<T>(k: number, fn: () => T): T { const was = view.k; view.k = k; try { return fn(); } finally { view.k = was; } }
  function drawingSvg(size: (w: number, h: number) => string): string | null {
    const b = bounds(extent(sample()));
    if (!b) return null;
    const m = 50 / view.k, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m;
    return `<svg xmlns="http://www.w3.org/2000/svg" ${size(w, h)} viewBox="${b.x0 - m} ${-b.y1 - m} ${w} ${h}"><style>${sheetCss()}</style>${inkOf(sample())}</svg>\n`;
  }
  function exportSvg() {
    const svg = drawingSvg((w, h) => `width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm"`);
    if (svg) send("svg", svg, "image/svg+xml");
  }
  // --- relazione
  const wants = { drawing: true, data: true, results: true };
  /** grandezze che in questo meccanismo hanno qualcosa da mostrare */
  const plotted = () => (cycle ? QUANTITIES.map((q) => ({ q, series: seriesFor(q.id) })).filter((x) => x.series.length) : []);
  function showReport() {
    if (!doc.points.length) { toast("Il foglio è vuoto: disegna prima un meccanismo"); return; }
    const all = plotted(), first = new Set<string>(["torque", "thrust", "lift", "v"]), picked = new Set(all.filter((x) => first.has(x.q.id)).map((x) => x.q.id));
    const text = el("textarea", { rows: 3, maxLength: 2000, placeholder: "Facoltative: cliente, macchina, condizioni di lavoro…" }), tick = (label: string, on: boolean, set: (v: boolean) => void) => check(label, on, set);
    text.setAttribute("aria-label", "Note");
    $("#report-body").replaceChildren(
      tick("Disegno, come si vede ora", wants.drawing, (v) => { wants.drawing = v; }), tick("Dati: misure, motori, molle e carichi", wants.data, (v) => { wants.data = v; }),
      ...(cycle ? [tick("Risultati della simulazione", wants.results, (v) => { wants.results = v; })] : [note("Il meccanismo non si muove ancora: la relazione avrà solo disegno e dati.")]),
      ...(all.length ? [h3("Grafici"), ...all.map((x) => tick(`${x.q.name} [${x.q.unit}]`, picked.has(x.q.id), (v) => { if (v) picked.add(x.q.id); else picked.delete(x.q.id); }))] : []),
      h3("Note"), text,
      el("div", { className: "actions" }, button("Stampa o salva in PDF…", () => {
        closeDialogs();
        printReport(makeReport(text.value, all.filter((x) => picked.has(x.q.id))));
      }, "primary")));
    $("#report-dialog").hidden = false;
  }
  function makeReport(text: string, graphs: { q: { id: Quantity }; series: Series[] }[]): HTMLElement {
    const b = bounds(extent(sample())), k = b ? Math.min(560 / Math.max(b.x1 - b.x0, 1), 300 / Math.max(b.y1 - b.y0, 1)) : 1;
    const loads = shown(doc.points).flatMap((p): [string, string][] => { const l = loadOf(doc, p.id); return l ? [[`Punto ${p.name}`, [(l.fx || l.fy) && `X ${show(l.fx)}, Y ${show(l.fy)} N`, l.resist && `resistenza ${show(l.resist)} N`, l.mass && `${show(l.mass)} kg`].filter(Boolean).join("; ")]] : []; });
    const mass = shown(doc.links).flatMap((l): [string, string][] => { const m = bodyMass(doc, l); return m ? [[linkTitle(l), `${show(m)} kg`]] : []; });
    // le leggi si scrivono qui: nel pannello del meccanismo ci sono solo i pulsanti per aprirle
    const law = (steps: { to: number; y?: number; profile: Profile }[], size: (i: number) => string, unit: string): [string, string][] => steps.map((s, i) => {
      const was = i ? steps[i - 1]! : { to: 0, y: 0 }, still = s.to === was.to && (s.y ?? 0) === (was.y ?? 0);
      return [`${i + 1}. ${size(i)}`, still ? "Sosta" : `a ${s.y === undefined ? show(s.to) : `X ${show(s.to)}, Y ${show(s.y)}`} ${unit}, ${PROFILES.find(([v]) => v === s.profile)![1].toLowerCase()}`];
    });
    const timed = (title: string, steps: MotionStep[], unit: string): Node[] => (steps.length ? [h3(`Legge di ${title}`), table(law(steps, (i) => `${show(steps[i]!.time)} s`, unit))] : []);
    const extra: Node[] = [
      ...shown(doc.motors).flatMap((m) => (m.law && !m.follow && !m.belt && !motionOf(doc, m.id) ? timed(driverName(doc, m.id), m.law, "°") : [])),
      ...shown(doc.cylinders).flatMap((c) => { if (motionOf(doc, c.id)) return []; if (c.axis) return timed(driverName(doc, c.id), c.axis.law, "mm"); const p = c.program;
        return [h3(`Legge di ${driverName(doc, c.id)}`), table([["Attesa", p.delay], ["Andata", p.out], ["Sosta", p.hold], ["Ritorno", p.back], ["Sosta finale", p.rest]].map(([a, v]): [string, string] => [String(a), `${show(Number(v))} s`])), table([["Legge di moto", PROFILES.find(([v]) => v === p.profile)![1]]])]; }),
      ...shown(doc.cams).flatMap((c) => (c.curve || motionOf(doc, c.id) ? [] : [h3(`Legge della camma ${c.name}`), table(law(c.law, (i) => `${show(c.law[i]!.deg)}${c.linear ? " mm" : "°"}`, camMotion(doc, c)?.type !== "slide" && !c.mm ? "°" : "mm"))])),
      ...shown(doc.belts).flatMap((b) => [h3(b.module ? `Ruote di ${b.name}, modulo ${show(b.module)} mm` : `Pulegge di ${b.name}`), table(b.wheels.map((w): [string, string] => [`In ${pointOf(doc, w.point)!.name}`, w.z ? `${w.z} denti${w.ring ? ", corona interna" : ""}` : `Ø ${show(w.d)} mm${w.idle ? ", folle" : ""}`]))]),
      ...shown(doc.springs).flatMap((r) => [h3(springTitle(r)), table([["Tipo", { push: "Compressione", pull: "Trazione", gas: "A gas", damp: "Smorzatore" }[r.type]], ...SPRING_KEYS[r.type].map((x): [string, string] => { const [sign, name, unit] = springData()[x]; return [`${sign} ${name}`, `${show(r[x] ?? 0)} ${unit}`]; })])]),
      ...shown(doc.torsions).flatMap((t) => [h3(`Molla ${t.name}`), table(TORSION_KEYS.map((x): [string, string] => { const [sign, name, unit] = torsionData[x]; return [`${sign} ${name}`, `${show(t[x])} ${unit}`]; }))]),
      ...(loads.length ? [h3("Carichi"), table(loads)] : []), ...(mass.length ? [h3("Masse delle aste"), table(mass)] : [])];
    return buildReport({ title: doc.name || "Meccanismo", note: text, version: __APP_VERSION__, doc, cycle,
      drawing: wants.drawing ? atScale(k, () => drawingSvg(() => "")) : null,
      data: wants.data ? flatten([...docPanel(), ...extra], () => false) : [],
      results: wants.results && cycle ? flatten(resultPanel(), (n) => !/^(Trascina un punto|Per coppie e forze)/.test(n), false) : [],
      graphs: graphs.map((x) => ({ q: x.q.id, series: x.series })) });
  }
  // --- video
  let filming: AbortController | null = null;
  async function exportVideo() {
    if (filming) { filming.abort(); return; }
    if (!cycle) { toast("Prima completa il meccanismo: il video viene dalla simulazione"); return; }
    const kind = videoKind();
    if (!kind) { toast("Questo browser non registra video: prova con Chrome o Edge aggiornati"); return; }
    const W = 1280, H = 720, c = cycle, pts: Pt[] = [];
    for (let i = 0; i < 60; i++) pts.push(...extent(sampleAt(c, (i / 60) * c.period)));
    const b = bounds(pts);
    if (!b) return;
    // cicli interi, da 4 secondi in su: un video più corto si guarda male
    const speed = Number($<HTMLSelectElement>("#sim-speed").value), one = c.period / speed, length = Math.min(60, one * Math.max(1, Math.ceil(4 / one))), k = Math.min((W - 120) / Math.max(b.x1 - b.x0, 1), (H - 130) / Math.max(b.y1 - b.y0, 1), 12);
    const w = W / k, h = H / k, x = (b.x0 + b.x1 - w) / 2, y = -(b.y0 + b.y1) / 2 - h / 2, css = sheetCss(), frozen = doc;
    const bar = $("#video-bar"), text = bar.querySelector("span")!;
    filming = new AbortController(); bar.hidden = false;
    try {
      const clip = await record(kind, { width: W, height: H, length, stop: filming.signal, progress: (f) => { text.textContent = `Registro il video: ${Math.round(f * 100)}% di ${fmt(length, 0)} s. Tieni aperta questa scheda.`; },
        frame: (t) => {
          // un foglio modificato durante la registrazione darebbe un video a metà
          if (doc !== frozen || cycle !== c) { filming!.abort(); return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"/>`; }
          const s = sampleAt(c, (t * speed) % c.period);
          return atScale(k, () => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}"><style>${css}</style>${inkOf(s)}</svg>`);
        } });
      if (clip) { await download(fileName(videoExt(kind)), clip, clip.type); toast(length === 60 && one > 60 ? "Video salvato: il ciclo è lungo, ci sono i primi 60 secondi. Con una velocità più alta entra tutto" : "Video salvato"); }
      else toast(doc !== frozen || cycle !== c ? "Video annullato: il meccanismo è cambiato durante la registrazione" : "Video annullato");
    } catch (e) { toast(`Video non riuscito: ${(e as Error).message}`); }
    finally { filming = null; bar.hidden = true; }
  }
  /** denti veri delle ruote nella posizione mostrata: il foglio li disegna schematici */
  function gearOutlines(): Pt[][] {
    const s = sample(), pos = posAt(s), turn = (id: string) => { const t = s && cycle!.turns.get(id); return t ? s.q[t.i]! / t.r : undefined; };
    return shown(doc.belts).flatMap((b) => {
      if (!b.module || typeof beltRun(doc, b) === "string") return [];
      const { phases } = wheelAngles(doc, b, pos, turn);
      // una corona accorcia i denti secondo le ruote che ci girano dentro
      return b.wheels.map((w, i) => { const o = pos(w.point); return gearOutline(b.module!, w, phases[i]!, w.ring ? [b.wheels[i - 1], b.wheels[i + 1]].flatMap((x) => (x ? [x.z!] : [])) : []).map((p) => ({ x: o.x + p.x, y: o.y + p.y })); });
    });
  }
  /** profili delle camme nella posizione mostrata */
  function camOutlines() {
    const pos = posAt(sample());
    return shown(doc.cams).flatMap((c) => {
      const m = camMotion(doc, c);
      if (!m || !(m.base > 0)) return [];
      const to = camPlace(doc, c, m, pos), f = followerShape(doc, c, m, pos);
      const placed = (x: { points: Pt[]; closed: boolean }) => ({ ...x, points: x.points.map(to) });
      return [{ cuts: camShape(c, m).cuts.map(placed), pitch: opts.pitch ? camPitch(c, m).map(placed) : [], rollers: f.rollers }];
    });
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
