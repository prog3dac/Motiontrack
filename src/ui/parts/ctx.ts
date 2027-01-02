/** Quello che le parti dell'app vedono l'una dell'altra. Una parte che non è qui non può usare niente di app.ts. */
import type { Center, Drag, Hit, Rail, Tool } from "./shared";
import type { PlanUnits } from "./plans";
import type { Planned } from "../../model/plan";
import type { TablePlan } from "../../model/table";
import type { StepOptions } from "../steps";
import type { Pt } from "../render";
import type { MenuGroups, MenuItem } from "../menu";
import type { Card } from "../hover";
import type { Graph, Quantity, Series } from "../graph";
import type { Command } from "../commands";
import type { Solution } from "../../sim/synthesis";
import type { Shape } from "../../sim/sketch";
import type { GuideRail } from "../../sim/rails";
import type { Draft, LawMode, LawStep, SpeedBy } from "../../sim/law";
import type { DriveSeries, Fixed } from "../../sim/inverse";
import type { Forces } from "../../sim/forces";
import type { Collisions } from "../../sim/collisions";
import type { Cycle, Sample } from "../../sim/cycle";
import type { CamMotion } from "../../sim/cam";
import type { Lane } from "../../sim/lanes";
import type { SlotPath } from "../../model/slots";
import type { Analysis } from "../../sim/analysis";
import type { Snap } from "../../model/skeleton";
import type { Kind } from "../../model/kinds";
import type { Joint } from "../../model/joints";
import type { Rubbing } from "../../model/friction";
import type { CamType, MAxis, MBelt, MBeltWheel, MCam, MCylinder, MechDoc, MLayer, MLink, MMotion, MMotor, MotionStep, MPoint, MShaft, MSlot, MSpring, MTorsion, Program, SpringKey, TorsionKey } from "../../model/doc";

/** stato e funzioni che stanno in app.ts */
export interface Own {
  // --- stato: `readonly` se le parti lo leggono soltanto
  readonly view: { x: number; y: number; k: number; };
  doc: MechDoc;
  readonly opts: { grid: boolean; snap: boolean; traces: boolean; names: boolean; lengths: boolean; vectors: boolean; loads: boolean; pitch: boolean; outlines: boolean; image: boolean; ghost: boolean; tints: boolean; tags: boolean; info: boolean; };
  readonly cycle: Cycle | null;
  railCache: { c: Cycle | null; r: Map<string, GuideRail> };
  readonly info: Analysis;
  readonly seen: Set<string> | null;
  iso: { key: string; was: string[] } | null;
  readonly tints: Map<string, string[]>;
  readonly offKinds: Set<Kind>;
  lit: string | null;
  spot: Joint | null;
  sel: Set<string>;
  pending: { from: Pt; id: string | null; link: string | null; slot?: string; to: Pt; downAt: Pt } | null;
  rail: Rail;
  readonly sim: boolean;
  readonly goal: { pts: Pt[]; free: boolean; closed: boolean; busy: boolean; done: number; found: Solution[] | null; run: number; placed: Set<string>; };
  calib: Pt[];
  marquee: { a: Pt; b: Pt } | null;
  caught: Snap | null;
  readonly hoverSnap: boolean;
  drag: Drag;
  readonly viewport: SVGGElement;
  readonly playing: boolean;
  readonly graph: Graph;
  readonly imported: SVGGElement;
  readonly backdrop: SVGGElement;
  readonly canvas: SVGSVGElement;
  meant: boolean;
  asked: string;
  pick: { motion: string; step: number } | null;
  speedBy: SpeedBy;
  readonly syncView: () => void;
  growing: string | null;
  readonly stage: HTMLElement;
  current: string;
  readonly offRows: Set<string>;
  compare: string | null;
  readonly tool: Tool;
  offer: { link: string; fresh: boolean } | null;
  readonly camLinear: boolean;
  readonly camLever: boolean;
  readonly camKind: CamType;
  readonly commands: Command<undefined>[];
  readonly press: number;
  readonly touches: Map<number, Pt>;
  readonly held: boolean;
  // --- funzioni
  posAt: (s: Sample | null) => (id: string) => Pt;
  sample: () => Sample | null;
  selPoints: (of?: Iterable<string>) => Set<string>;
  shown: <T extends { id: string; }>(list: T[]) => T[];
  sees: (id: string) => boolean;
  colorOf: (id: string) => string;
  reference: () => { doc: MechDoc; c: Cycle; name: string; } | null;
  forces: () => Forces | null;
  clashes: () => Collisions | null;
  goTo: (i: number) => void;
  gridStep: () => number;
  toast: (t: string) => void;
  edit: (fn: () => boolean | void, free?: boolean, swap?: boolean) => void;
  look: () => void;
  reveal: (ids: string[]) => void;
  setTool: (t: Tool) => void;
  refresh: () => void;
  runCommand: (id: string) => void;
  lawsButton: (id: string) => HTMLButtonElement;
  /** apre la finestra Tratti sulla legge di quell'elemento */
  openLaws: (id: string) => void;
  /** sceglie nella finestra Tratti la riga `n` della tabella */
  markRow: (id: string, n: number, draw: boolean) => void;
  changeLaw: (id: string, fn: (d: Draft) => unknown, keep?: boolean) => boolean;
  setMode: (on: boolean) => void;
  showSkeleton: (on: boolean) => void;
  renderPalette: () => void;
  fit: () => void;
  springTitle: (r: MSpring) => string;
  activeLayer: () => MLayer;
  showLayers: (on: (id: string) => boolean) => void;
  isOff: (id: string) => boolean;
  toggleLayer: (id: string) => void;
  onlyLayer: (id: string) => void;
  showKinds: (on: (k: Kind) => boolean) => void;
  showRows: () => void;
  title: (t: string) => HTMLDivElement;
  raiseSkeleton: (on: boolean) => void;
  open: (d: MechDoc, id: string | null, dirty?: boolean) => void;
  snapPt: (p: Pt, e?: { altKey: boolean; }) => Pt;
  snapV: (v: number, e?: { altKey: boolean; }) => number;
  toWorld: (e: { clientX: number; clientY: number; }) => Pt;
  baseName: (c: MCam) => "altezza base" | "raggio base";
  lostWheels: (was: MechDoc, now: MechDoc) => { b: MBelt; w: MBeltWheel; }[];
  begin: (on: Hit, w: Pt, e: MouseEvent) => void;
  send: (ext: string, text: string, type: string) => void;
  closeDialogs: () => void;
  fileName: (ext: string) => string;
}
/** funzioni che una parte offre alle altre */
export interface Parts {
  // --- hit.ts
  pathOfSlot: (k: MSlot, pos?: (id: string) => Pt) => SlotPath;
  hit: (w: Pt) => Hit;
  hitSlot: (w: Pt, not?: string) => MSlot | undefined;
  hitLinks: (w: Pt) => MLink[];
  hitId: (h: Hit) => string | null;
  // --- fields.ts
  field: (label: string, value: number, unit: string, apply: (n: number) => boolean | void, test?: (n: number) => boolean, name?: string, run?: (fn: () => boolean | void) => void, steps?: StepOptions | null) => HTMLLabelElement;
  choice: (label: string, value: string, options: [string, string][], apply: (v: string) => boolean | void, run?: (fn: () => boolean | void) => void) => HTMLLabelElement;
  note: (t: string) => HTMLParagraphElement;
  textField: (label: string, value: string, apply: (s: string) => boolean | void) => HTMLLabelElement;
  h3: (t: string) => HTMLHeadingElement;
  button: (text: string, run: (e: MouseEvent) => void, cls?: string) => HTMLButtonElement;
  h2: (t: string) => HTMLHeadingElement;
  table: (rows: [string, string][]) => HTMLTableElement;
  check: (label: string, on: boolean, apply: (v: boolean) => void) => HTMLLabelElement;
  linkTitle: (l: MLink, d?: MechDoc) => string;
  place: (q: Float64Array | null, what: string) => boolean;
  atLimit: () => void;
  tidy: (a: number) => number;
  fixedField: (label: string, value: number, unit?: string, title?: string) => HTMLDivElement;
  tidyTurn: (a: number) => number;
  measureFields: (l: MLink, short?: boolean) => Node[];
  sketchNote: (l: MLink) => HTMLParagraphElement;
  putShape: (id: string, shape: Shape) => string | null;
  // --- motors.ts
  shaftCards: (p: MPoint) => Node[];
  commonShaft: (ids: Iterable<string>, text: string) => Node[];
  shaftName: (m: MMotor, d?: MechDoc) => string;
  motorFields: (m: MMotor, whole?: boolean) => Node[];
  nameOf: (id: string, d?: MechDoc) => string;
  linkedShafts: (id: string) => { text: string; open?: string; label?: string; }[];
  openShaft: (id: string) => void;
  onShaft: (id: string | undefined, d?: MechDoc) => string;
  programFields: (p: Program, get: () => Program) => Node[];
  shaftFields: (link: string, cam?: string) => Node[];
  motorCheck: (shaft: string | undefined, m: MMotor | undefined, label?: string) => Node[];
  shaftText: (s: MShaft) => string;
  turnText: (rpm: number) => string;
  commonMotor: (ms: MMotor[], text: string) => Node[];
  motorSections: (whole: boolean) => Node[];
  bodies: (g: MLink[], d?: MechDoc) => string;
  motionText: (shaft: string) => string;
  loosen: (link: string) => void;
  keyTo: (ids: string[], to: string) => boolean;
  motorText: (m: MMotor) => string;
  // --- points.ts
  unhook: (j: Joint, text: string, off?: string, here?: boolean) => HTMLButtonElement;
  jointLoss: (j: Joint) => string[];
  nameField: <T extends { id: string; name: string; }>(list: T[], x: T) => HTMLLabelElement;
  jointList: (id: string) => Node[];
  hingeName: (id: string) => string;
  pointTitle: (p: MPoint) => string;
  setKind: (id: string, v: string) => void;
  askLoss: (title: string, lost: string[], go: () => void, key?: string) => void;
  // --- motions.ts
  derivedFields: (id: string) => Node[];
  sourceField: (id: string) => Node[];
  stepTable: (id: string, law: MotionStep[], unit: "mm" | "°", get: () => MotionStep[], what: string, choose?: (i: number) => void, cam?: boolean, path?: MMotion) => Node[];
  slideFields: (id: string) => Node[];
  motionFields: (on: MMotion["on"]) => Node[];
  limitFields: (a: MAxis, get: () => MAxis) => Node[];
  // --- screw.ts
  screwFields: (id: string, get: () => MAxis) => Node[];
  screwRows: (id: string) => [string, string][];
  screwTorque: (id: string) => number[] | null;
  constFields: (law: LawStep[], mode: LawMode, o: { unit: "mm" | "°"; rate: number; per: string; keep: boolean; path: boolean; change: (fn: (d: Draft) => unknown) => boolean; }) => Node[];
  fixedOf: (m: MMotion) => Fixed | string;
  driveRows: (d: DriveSeries) => [string, string][];
  // --- plans.ts
  planFields: (id: string, get: () => Planned, u: PlanUnits, what: string, cam?: number) => Node[];
  methodFields: (id: string, get: () => Planned, unit: "mm" | "°", what: string, table: () => Node[], cam?: number) => Node[];
  setMethod: (x: Planned, v: string, rpm?: number) => boolean | void;
  openAfter: (id: string, v: string, done: boolean | void) => boolean | void;
  // --- table.ts
  tableFields: (id: string, get: () => Planned, u: PlanUnits, what: string) => Node[];
  camPlan: (c: MCam, m: CamMotion) => Node[];
  laneTable: (l: Lane) => Node[] | null;
  before: (id: string) => ((t: number) => [number, number, number]) | null;
  firstTable: (v: number) => TablePlan;
  chooseRow: (id: string, n: number) => void;
  // --- springs.ts
  ownFriction: (id: string) => Node[];
  lockRow: (held: boolean, sign: string, toggle: () => void, row: HTMLElement) => Node;
  rubFields: (x: Rubbing, get: () => Rubbing, pins?: boolean, rails?: boolean) => Node[];
  hasSprings: () => boolean;
  springGain: () => Node[];
  damperRows: (r: MSpring) => Node[];
  springRows: (r: MSpring) => Node[];
  torsionRows: (t: MTorsion) => Node[];
  lossCard: () => Node[];
  placeTorsion: (h: Hit, e: { clientX: number; clientY: number; }) => void;
  cycleLengths: (c: Cycle | null, r: MSpring) => [number, number] | null;
  springData: () => Record<SpringKey, [sign: string, name: string, unit: string]>;
  between: (p: { a: string | null; b: string; }) => string;
  readonly torsionData: Record<TorsionKey, [sign: string, name: string, unit: string]>;
  springless: () => MechDoc;
  // --- cams.ts
  liftText: (c: MCam, m: CamMotion) => string;
  baseField: (c: MCam, m: CamMotion, name?: string) => HTMLLabelElement | HTMLDivElement;
  camTable: (c: MCam, m: CamMotion, first: [string, string][], press: string, last?: [string, string, boolean?][]) => HTMLTableElement;
  finishCam: (start: string | null, from: Pt, w: Pt, e: PointerEvent, shaft?: string) => void;
  readonly PLATE_NAMES: Partial<Record<CamType, string>>;
  readonly CAM_NAMES: Record<CamType, string>;
  lockBase: (id: string, on: boolean) => void;
  camEdit: (id: string, fn: (c: MCam) => boolean | void, base?: number) => boolean;
  // --- links.ts
  towards: (a: Pt, back: boolean) => string;
  editBelt: (id: string) => void;
  editSkeleton: (load?: boolean) => void;
  cylinderLocked: (c: MCylinder) => boolean;
  lockCylinder: (c: MCylinder, on: boolean) => void;
  // --- belts.ts
  yielded: (lost: MMotor[]) => string;
  canDropWheel: (b: MBelt, w: MBeltWheel) => boolean;
  dropWheel: (belt: string, point: string) => void;
  centerAt: (w: Pt) => Center | string;
  finishBelt: (from: Center, to: Center) => void;
  // --- results.ts
  when: (d: MechDoc, c: Cycle, i: number) => string;
  seriesFor: (q: Quantity) => Series[];
  docPanel: () => Node[];
  resultPanel: () => Node[];
  // --- layers.ts
  swatch: (y: MLayer) => HTMLSpanElement;
  eyeIcon: (on: boolean) => string;
  moveToNewLayer: () => void;
  // --- poses.ts
  poseTag: () => string;
  // --- tree.ts
  shaftMotion: (id: string) => string;
  // --- palettes.ts
  goalCurve: () => Pt[];
  // --- about.ts
  about: (id: string) => Card | null;
  // --- menus.ts
  taking: (label: string, fn: () => void, named: Iterable<string>) => string;
  losses: (fn: () => void, named?: Iterable<string>) => string[];
  selectionMenu: () => MenuGroups;
  shaftMenu: (s: MShaft) => MenuGroups;
  pointMenu: (p: MPoint, w: Pt, e: MouseEvent) => MenuGroups;
  itemMenu: (h: Exclude<Hit, null | { type: "point"; }>, id: string, w: Pt | null, e: MouseEvent) => MenuGroups;
  shaftItem: (s: MShaft, run: () => void, off?: string | false) => MenuItem;
  // --- create.ts
  placeOffer: () => void;
  putMotor: (shaft: string) => void;
  dropMotor: (shaft: string) => void;
  toggleMotor: (shaft: string) => void;
  toggleSlide: (id: string) => void;
  asLink: (h: Hit) => Exclude<Hit, { type: "cam" | "belt" | "spring" | "torsion"; }>;
  addOnLink: (l: MLink, w: Pt, e: { altKey: boolean; }) => MPoint;
  drivenWhy: (m: MMotor) => string;
  railUnder: (p: MPoint) => string;
  // --- sheet.ts
  render: () => void;
  imageTag: () => string;
  bendAt: (t: MTorsion, s: Sample) => number;
  traces: () => { dashed: boolean; color: string; closed: boolean; points: { x: number; y: number; }[]; }[];
  importedTag: (k?: number) => string;
  skeletonTag: () => string;
  mechanism: (s: Sample | null, forFile?: boolean) => string;
}
export type Ctx = Own & Parts;
