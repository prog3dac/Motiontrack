/**
 * Modello del meccanismo piano. Lunghezze in millimetri, asse Y verso l'alto, angoli in gradi antiorari.
 * La posizione disegnata è anche la posizione iniziale della simulazione: le lunghezze delle aste
 * sono quelle che si ricavano dalle coordinate dei punti.
 */

import { compile, type Plan, readPlan } from "./plan";
import { readTable, tableCam, type TablePlan } from "./table";
import { lap, readRoute, type Route } from "./route";
import { type MFriction, readFriction } from "./friction";
import { type MScrew, readScrew } from "./screw";
import { addTorsion, torsionStands } from "./torsion";
import { nextColor, seatBelts, settleLayers } from "./layers";
import { alignBelts, beltNet } from "./belts";
import { mirroredRef, movedRef } from "./refs";
import { longestTrain, MIN_TEETH } from "./gears";
import { motorsFromNames, nameMotors } from "./motors";
import { alignShafts, leaveShafts, nextShaftName, removeShaft, shaftNamed, shaftsFromNames } from "./shafts";

export type PointKind = "free" | "ground";

export interface MPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  /** `ground`: supporto, cioè una cerniera a telaio. Non si muove e porta gli alberi */
  kind: PointKind;
  /** disegna la traiettoria del punto */
  trace: boolean;
  /** vincolo Fisso: la cerniera a telaio non si sposta sul foglio */
  locked?: boolean;
  /** livelli di un punto isolato; gli altri seguono gli elementi che uniscono */
  layers?: string[];
}

/** livello del foglio: raggruppa gli elementi da mostrare insieme. Non entra nel calcolo */
export interface MLayer { id: string; name: string; /** #rrggbb */ color?: string; hidden?: boolean }

/** corpo rigido: un'asta (due punti) o un corpo con più punti */
export interface MLink {
  id: string;
  name: string;
  points: string[];
  /** massa in kg, per il calcolo delle forze */
  mass?: number;
  /** larghezza in mm del contorno automatico, con le estremità tonde: segue la lunghezza dell'elemento (vedi `outline.ts`) */
  width?: number;
  /** spessore in mm: con un contorno chiuso la massa si calcola, e `mass` non conta */
  thick?: number;
  /** densità in kg/m³ per la massa calcolata; se manca è acciaio */
  density?: number;
  /** piano in cui lavora, da 1 a 99: gli elementi sullo stesso piano si controllano tra loro (vedi `collisions.ts`) */
  plane?: number;
  /** id dell'albero, per chi gira su un supporto: stesso albero, calettati insieme (vedi `shafts.ts`) */
  shaft?: string;
  /** solo nei file fino alla 0.7: elemento bloccato. All'apertura diventa quote (vedi `upgradeSketches`) */
  locked?: boolean;
  /** quote e geometrie di costruzione dell'elemento */
  sketch?: MSketch;
  /** livelli in cui sta l'elemento: si vede se almeno uno è visibile */
  layers?: string[];
}

/** albero sul supporto `at`: porta elementi calettati, un motore, ruote di trasmissioni. Può essere vuoto (vedi `shafts.ts`) */
export interface MShaft { id: string; name: string; at: string; /** messo o nominato a mano: resta anche se non porta niente */ keep?: boolean }

/** asola in un corpo: `a` e `b` sono i centri dei due estremi. Con `c` è un arco centrato in `c` (al massimo mezzo giro) */
export interface MSlot {
  id: string;
  name: string;
  link: string;
  a: string;
  b: string;
  c?: string;
  width: number;
}

/**
 * Schizzo di un elemento, nel suo riferimento: origine nel primo punto del corpo, che non si muove; il secondo sta nella direzione `turn`.
 * I riferimenti sono id di punti del corpo (p…), nodi di costruzione (n…), linee (r…), circonferenze (k…),
 * archi (a…), asole diritte (s…) o gli assi «X» e «Y».
 * Lo scheletro di riferimento del foglio è uno schizzo senza corpo, nelle coordinate del foglio.
 */
/**
 * Geometria importata, che fa solo da riferimento: ci si aggancia, ma non entra nelle equazioni di quote e vincoli.
 * Una linea [x1,y1,x2,y2], un arco antiorario [x,y,r,inizio,ampiezza] in radianti (una circonferenza ha ampiezza 2π),
 * una curva per punti [x1,y1,x2,y2,…] o un punto [x,y].
 */
export type MRef = { id: string } & ({ l: number[] } | { a: number[] } | { p: number[] } | { x: number[] });
export interface MSketch {
  /** inclinazione dal primo al secondo punto del corpo, in gradi. Manca nei file fino alla 0.22, dove valeva sempre 0 */
  turn?: number;
  /** `mark`: punto disegnato per sé, che resta anche se nessuna geometria lo usa */
  nodes: { id: string; x: number; y: number; mark?: boolean }[];
  /** `aux`: asse o geometria di costruzione, disegnata a tratto e punto. `edge`: in un elemento, fa parte del suo contorno */
  lines: { id: string; a: string; b: string; aux?: boolean; edge?: boolean }[];
  circles: { id: string; c: string; r: number; aux?: boolean; edge?: boolean }[];
  /** arco antiorario da `a` a `b`, centrato in `c` */
  arcs: { id: string; c: string; a: string; b: string; aux?: boolean; edge?: boolean }[];
  /** geometrie importate da un DXF: riferimenti nello scheletro, contorno della parte in un elemento */
  refs?: MRef[];
  cons: MConstraint[];
}
export type ConstraintType = "distance" | "angle" | "radius" | "horizontal" | "vertical" | "parallel" | "perpendicular" | "coincident" | "tangent" | "equal" | "midpoint" | "symmetric" | "fix";
export interface MConstraint {
  id: string;
  type: ConstraintType;
  a: string;
  b?: string;
  /** simmetria: la linea rispetto a cui `a` e `b` sono simmetrici */
  c?: string;
  /** quota: mm per distanze e raggi, gradi per gli angoli */
  value?: number;
  /** raggio scritto e letto come diametro; `value` resta il raggio */
  dia?: boolean;
  /** punto fisso: la sua posizione */
  at?: [number, number];
  /** distanza misurata solo lungo un asse */
  axis?: "x" | "y";
  /** da che parte sta il secondo elemento: +1 o −1 */
  sign?: 1 | -1;
  /** angolo: la direzione della prima o della seconda linea va presa al contrario */
  flipA?: boolean;
  flipB?: boolean;
  /** posizione del testo rispetto alla quota, mm */
  off?: [number, number];
}

/** il punto scorre su una retta del telaio (`angle`), su una retta di un corpo (passa per i suoi punti `a` e `b`) o in un'asola */
export interface MGuide {
  id: string;
  point: string;
  on: { type: "ground"; angle: number } | { type: "link"; link: string; a: string; b: string } | { type: "slot"; slot: string };
}

/** legge di moto di una corsa: come cambia la velocità tra partenza e arrivo */
export type Profile = "const" | "harmonic" | "cycloidal" | "trapezoid" | "poly5" | "modtrap" | "modsine";
export const PROFILE_IDS: readonly Profile[] = ["cycloidal", "poly5", "harmonic", "trapezoid", "modtrap", "modsine", "const"];

/** corsa di andata e ritorno che si ripete: attesa, andata, sosta, ritorno, sosta. Tempi in secondi */
export interface Program {
  delay: number;
  out: number;
  hold: number;
  back: number;
  rest: number;
  profile: Profile;
}

/** raccordi di un tratto a velocità costante */
export interface Ramps {
  /** parte del tratto usata da ogni raccordo interno, da 0 a 0,5. Senza, la velocità cambia di colpo */
  ease?: number;
  /** dove può, il raccordo lo fa il tratto accanto, che parte o arriva già a quella velocità */
  join?: true;
}
/** velocità nel nodo a fine tratto: senza, lì ci si ferma. `auto` viene dai due tratti, un numero è la velocità senza segno per unità di durata della legge. Conta solo tra due tratti che proseguono nello stesso verso */
export interface Passing { pass?: "auto" | number }
export const passOf = (s: { pass?: unknown }, plane = false): Passing => s.pass === "auto" ? { pass: "auto" } : !plane && typeof s.pass === "number" && Number.isFinite(s.pass) && s.pass > 0 ? { pass: s.pass } : {};
/** solo i raccordi di un tratto, per copiarli in una legge nuova */
export const rampsOf = (s: { ease?: unknown; join?: unknown; profile?: unknown }): Ramps => s.profile !== "const" ? {} : ({ ...(typeof s.ease === "number" && s.ease > 0 ? { ease: Math.min(0.5, s.ease) } : {}), ...(s.join === true ? { join: true as const } : {}) });

/** tratto di un movimento a posizioni: in `time` secondi si arriva a `to`, misurato dalla posizione disegnata. Se ci si era già è una sosta */
export interface MotionStep extends Ramps, Passing { time: number; to: number; profile: Profile; /** tratto ricavato da un metodo (vedi `plan.ts`): velocità all'inizio e alla fine, accelerazione all'inizio e alla fine, al secondo */ run?: [number, number, number, number]; /** solo nelle traiettorie: `to` è lo spostamento in X e questo quello in Y, mm */ y?: number }

/** asse elettrico: va in qualsiasi posizione. I limiti sono facoltativi e servono solo per gli avvisi */
export interface MAxis {
  /** posizioni in mm */
  law: MotionStep[];
  /** metodo da cui si ricava la legge, se non è scritta a posizioni */
  plan?: Plan;
  /** corsa utile, mm */
  stroke?: number;
  /** corsa utile bloccata: si legge soltanto */
  hold?: true;
  /** mm/s */
  speed?: number;
  /** m/s² */
  accel?: number;
  /** N */
  force?: number;
  /** attuatore a vite: senza, il tipo non è indicato e si controllano solo i limiti */
  screw?: MScrew;
}
export const AXIS_LIMITS = ["stroke", "speed", "accel", "force"] as const;

/** attuatore lineare che muove il corsoio `point` lungo la sua guida a telaio */
export interface MSlide { id: string; name: string; point: string; axis: MAxis }

/**
 * Movimento voluto di un corsoio (mm lungo la guida), di un corpo incernierato a telaio (gradi) o di un punto libero nel piano.
 * L'azionamento `driver` non segue più la sua legge: si ricava da qui. Vuoto se è ancora da scegliere.
 * Una traiettoria ne ricava due insieme, `driver` e `second`: finché non ci sono entrambi il movimento è sospeso.
 */
export interface MMotion {
  id: string;
  driver: string;
  second?: string;
  on: { type: "slide"; point: string } | { type: "turn"; link: string; pivot: string } | { type: "path"; point: string };
  /** traiettoria: curva continua per le posizioni, senza fermarsi; altrimenti tratti dritti, ognuno con la sua legge */
  smooth?: boolean;
  law: MotionStep[];
  /** metodo da cui si ricava la legge. Una traiettoria ha solo la tabella, insieme al percorso */
  plan?: Plan;
  /** traiettoria a tabella: la forma. Le posizioni della legge sono allora i millimetri percorsi */
  route?: Route;
}

/** motore dell'albero `shaft`. Supporto (`pivot`) ed elemento trascinato (`link`, vuoto se l'albero non ne ha) si ricavano da lì */
export interface MMotor {
  id: string;
  name?: string;
  shaft?: string;
  /** motore di cui ha lo stesso comando, restando un motore a parte (vedi `motors.ts`). Con `belt`, il motore da cui arriva il moto */
  follow?: string;
  /** gira al contrario di quello che segue. Il comando scritto qui è già quello di questo motore */
  rev?: boolean;
  /** albero trascinato da questa trasmissione: il comando si ricava da quello del motore, con `ratio` giri per ogni suo giro (vedi `belts.ts`) */
  belt?: string;
  ratio?: number;
  pivot: string;
  link: string;
  /** giri al minuto, positivi in senso antiorario (senza `swing`) */
  rpm: number;
  /** moto alternato di `angle` gradi invece della rotazione continua */
  swing?: { angle: number; program: Program };
  /** posizioni in gradi, al posto della rotazione continua e di `swing` */
  law?: MotionStep[];
  /** metodo da cui si ricava la legge, se non è scritta a posizioni */
  plan?: Plan;
}

/** puleggia di una trasmissione, sulla cerniera a telaio `point` */
export interface MBeltWheel {
  point: string;
  /** albero su cui sta: ce l'ha anche un rullo folle */
  shaft?: string;
  /** un elemento di quell'albero, se ne ha: si ricava */
  link?: string;
  /** diametro su cui si calcola il rapporto, mm: per una catena quello primitivo */
  d: number;
  /** la cinghia ci passa dal lato esterno: gira al contrario delle altre */
  out?: boolean;
  /** rullo folle: il suo albero non porta altro, e la trasmissione non lo muove. Finisce appena l'albero porta qualcosa */
  idle?: boolean;
  /** ingranaggi: numero di denti. `d` e `out` si ricavano (vedi `gears.ts`) */
  z?: number;
  /** ingranaggi: corona a dentatura interna */
  ring?: boolean;
}
/** trasmissione tra due o più alberi: flessibile, o a ingranaggi se ha un modulo */
export interface MBelt {
  id: string;
  name: string;
  wheels: MBeltWheel[];
  /** ingranaggi: modulo in mm. Ogni ruota ingrana con la successiva */
  module?: number;
  /** quote e vincoli tra i centri: origine nel primo, assi del foglio */
  sketch?: MSketch;
  layers?: string[];
}

export type SpringKey = "f1" | "l1" | "lo" | "lb" | "k" | "p" | "c" | "f" | "i" | "cc" | "co";
/** molla o smorzatore tra due punti: non muove niente, aggiunge una forza che dipende dalla distanza, o dalla velocità con cui cambia */
export interface MSpring {
  id: string; name: string; a: string; b: string;
  /** compressione (spinge), trazione (tira), a gas (spinge), smorzatore (si oppone al moto) */
  type: "push" | "pull" | "gas" | "damp";
  /** a elica: freccia nella posizione disegnata, mm: di quanto la molla è schiacciata o allungata rispetto a Lo */
  f1: number;
  /** a elica: lunghezza libera, mm */
  lo: number;
  /** a gas e smorzatore: lunghezza con lo stelo tutto fuori, mm. È la distanza tra gli attacchi nel disegno */
  l1: number;
  /** compressione: lunghezza a pacco o minima di lavoro, mm */
  lb: number;
  /** compressione e trazione: rigidezza, N/mm */
  k: number;
  /** trazione: precarico, N. È la forza che serve per cominciare ad allungarla */
  p: number;
  /** a gas e smorzatore: corsa, mm */
  c: number;
  /** a gas: forza con lo stelo tutto fuori, N */
  f: number;
  /** a gas: aumento della forza a fine corsa, % di `f` */
  i: number;
  /** smorzatore: smorzamento in chiusura e in apertura, N·s/m */
  cc?: number;
  co?: number;
  /** dati bloccati: non cambiano né a mano né con le proposte */
  locks: SpringKey[];
  layers?: string[];
}

/** cilindro tra due punti: la distanza segue il programma. La posizione disegnata è quella di partenza */
export interface MCylinder {
  id: string;
  name: string;
  /** attacco della camicia */
  a: string;
  /** attacco dello stelo */
  b: string;
  stroke: number;
  /** disegnato con lo stelo tutto dentro o tutto fuori */
  from: "in" | "out";
  program: Program;
  /** attuatore lineare (elettrocilindro) invece di un cilindro pneumatico: `stroke`, `from` e `program` non contano */
  axis?: MAxis;
  /** lunghezza bloccata, mm: la distanza tra gli attacchi nel disegno resta questa. Se manca, si legge dal disegno */
  length?: number;
  /** corsa bloccata: si legge soltanto */
  hold?: true;
  layers?: string[];
}

/** tratto della legge di una camma: in `deg` gradi (mm per una camma lineare) l'alzata arriva a `to`. Se era già a quel valore è una sosta */
/** alzata per punti: gradi di camma, alzata (mm o gradi) e sue derivate rispetto alla rotazione in radianti */
export interface CamCurve { u: number[]; s: number[]; v: number[]; a: number[]; /** gradi di ogni tratto */ steps: number[]; kinks: boolean }
export interface MCamStep extends Ramps, Passing { deg: number; to: number; profile: Profile; /** velocità e accelerazioni agli estremi, per grado: solo nei tratti ricavati da una tabella */ run?: [number, number, number, number] }

/**
 * Come la camma tocca il cedente: rullo sul profilo esterno, rullo in una gola, nervatura chiusa
 * stretta tra due rulli (detta anche camma a verme), due camme coniugate con un rullo ciascuna.
 */
export type CamType = "roller" | "groove" | "rib" | "twin";
export const CAM_TYPES: CamType[] = ["roller", "groove", "rib", "twin"];
/**
 * Camma calettata sul corpo `link`, che ruota attorno alla cerniera a telaio `pivot`; se è `linear` il corpo trasla sulla guida di `pivot`.
 * Muove il punto `point`, che sta su una guida fissa (alzata in mm) o su un'asta incernierata a telaio (alzata in gradi): è il centro
 * del rullo. Il profilo non si salva: si ricava dalla legge e dalla posizione disegnata, che è quella
 * con la camma nel punto `phase` della legge.
 */
export interface MCam {
  id: string;
  name: string;
  type: CamType;
  /** la camma trasla: i tratti della legge sono in mm di corsa, l'alzata parte da zero */
  linear?: boolean;
  link: string;
  pivot: string;
  point: string;
  /** raggio del rullo, mm; 0 per una punta */
  roller: number;
  /** punto della legge nella posizione disegnata, gradi */
  phase: number;
  /** tratti nell'ordine in cui passano sotto il rullo; insieme fanno 360° e l'alzata riparte da dove finisce l'ultimo */
  law: MCamStep[];
  /** tabella da cui si ricavano i tratti */
  plan?: TablePlan;
  /** senza un motore sul corpo: la legge si legge ruotando in senso orario; in una lineare, muovendosi contro la direzione della guida */
  cw?: boolean;
  /** raggio base bloccato (altezza base di una lineare), mm: a ogni modifica il cedente si sposta per rispettarlo. Se manca, il raggio si legge dal disegno */
  base?: number;
  /** raggio base della seconda camma coniugata, mm */
  base2?: number;
  /** con una leva l'alzata della legge è scritta in mm di arco al rullo invece che in gradi */
  mm?: boolean;
  /** legge ricavata da un movimento voluto, già calcolata. Non si salva */
  curve?: CamCurve;
  /** spessore della nervatura, mm: è lo spazio tra i due rulli nella direzione in cui si muove il cedente */
  rib?: number;
}

/** carico su un punto: forza costante (N), resistenza opposta al moto (N), massa concentrata (kg) */
export interface MLoad {
  point: string;
  fx: number;
  fy: number;
  resist: number;
  mass: number;
}

/** immagine sotto il disegno: angolo in alto a sinistra e larghezza in mm */
export interface MBackground {
  /** chiave dell'immagine, oppure l'immagine stessa (data:) nei file */
  image: string;
  x: number;
  y: number;
  width: number;
  /** altezza / larghezza */
  ratio: number;
  opacity: number;
}

export interface MVariant { id: string; name: string; doc: MechDoc }

export interface MechDoc {
  format: "motiontrack";
  /** 1 fino alla 0.28, con alberi e motori in comune indicati dal nome */
  version: 2;
  name: string;
  points: MPoint[];
  shafts: MShaft[];
  links: MLink[];
  guides: MGuide[];
  slots: MSlot[];
  motors: MMotor[];
  cylinders: MCylinder[];
  springs: MSpring[];
  torsions: MTorsion[];
  slides: MSlide[];
  motions: MMotion[];
  cams: MCam[];
  belts: MBelt[];
  loads: MLoad[];
  /** attrito nei perni e nelle guide; se manca non si calcola */
  friction?: MFriction;
  /** il peso agisce verso il basso del foglio */
  gravity: boolean;
  variants: MVariant[];
  background?: MBackground;
  /** scheletro di riferimento: guida il disegno e non entra nel calcolo */
  skeleton?: MSketch;
  /** scheletro nascosto sul foglio: è solo vista, come per i livelli */
  skeletonOff?: boolean;
  /** scheletro davanti agli elementi, sotto le traiettorie */
  skeletonFront?: boolean;
  /** lo scheletro è un ostacolo per gli elementi che hanno un piano */
  walls?: boolean;
  /** livelli del foglio, validi anche per le varianti. Senza elenco c'è un livello solo */
  layers?: MLayer[];
}

export const emptySketch = (): MSketch => ({ nodes: [], lines: [], circles: [], arcs: [], cons: [] });
/** geometrie dell'elemento segnate come contorno */
export const edgesOf = (k: MSketch) => [...k.lines, ...k.circles, ...k.arcs].filter((x) => x.edge);
/** l'elemento porta un contorno importato o disegnato: la sua forma cambia solo nell'Editor. Quello automatico (`width`) invece segue la forma */
export const hasOutline = (l: MLink) => !!l.sketch && (!!l.sketch.refs?.length || edgesOf(l.sketch).length > 0);
export const isEmptySketch = (k: MSketch) => !(k.nodes.length || k.lines.length || k.circles.length || k.arcs.length || k.cons.length || k.refs?.length || k.turn);
/** andata, sosta, ritorno, sosta */
export type TorsionKey = "a0" | "am" | "k" | "a1";
/** molla di torsione sulla cerniera `at`: spinge l'elemento `b` a girare rispetto ad `a`, o al telaio se `a` è null */
export interface MTorsion {
  id: string; name: string; at: string; a: string | null; b: string;
  /** verso in cui spinge `b`: 1 antiorario, −1 orario */
  dir: 1 | -1;
  /** angolo tra i due bracci a molla scarica, gradi */
  a0: number;
  /** freccia angolare massima, gradi */
  am: number;
  /** rigidezza, N·mm per grado */
  k: number;
  /** freccia angolare nella posizione disegnata, gradi. Sotto zero la molla è scarica */
  a1: number;
  locks: TorsionKey[];
  layers?: string[];
}
export const defaultSteps = (to: number): MotionStep[] => [[1, to], [0.5, to], [1, 0], [0.5, 0]].map(([time, x]) => ({ time: time!, to: x!, profile: "cycloidal" }));
export const defaultProgram = (): Program => ({ delay: 0, out: 1, hold: 0.5, back: 1, rest: 0.5, profile: "cycloidal" });

export const emptyDoc = (name = "Meccanismo senza nome"): MechDoc =>
  ({ format: "motiontrack", version: 2, name, points: [], shafts: [], links: [], guides: [], slots: [], motors: [], cylinders: [], springs: [], torsions: [], slides: [], motions: [], cams: [], belts: [], loads: [], gravity: true, variants: [] });

export const pointOf = (d: MechDoc, id: string) => d.points.find((p) => p.id === id);
export const linkOf = (d: MechDoc, id: string) => d.links.find((l) => l.id === id);
export const guideOf = (d: MechDoc, pointId: string) => d.guides.find((g) => g.point === pointId);
export const slotOf = (d: MechDoc, id: string) => d.slots.find((s) => s.id === id);
export const slotsOf = (d: MechDoc, link: string) => d.slots.filter((s) => s.link === link);
/** corpo su cui scorre una guida, null se è a telaio */
export const guideLink = (d: MechDoc, g: MGuide): string | null => (g.on.type === "ground" ? null : g.on.type === "link" ? g.on.link : slotOf(d, g.on.slot)?.link ?? null);
/** centri degli estremi delle asole: punti che servono solo a disegnarle */
export const slotEnds = (d: MechDoc) => new Set(d.slots.flatMap((s) => [s.a, s.b]));
/** punti di un corpo senza gli estremi delle asole */
export function corePoints(d: MechDoc, l: MLink): string[] {
  const ends = new Set(slotsOf(d, l.id).flatMap((s) => [s.a, s.b])), core = l.points.filter((p) => !ends.has(p));
  return core.length >= 2 ? core : l.points;
}
export const linksAt = (d: MechDoc, pointId: string) => d.links.filter((l) => l.points.includes(pointId));
export const springsAt = (d: MechDoc, pointId: string) => d.springs.filter((r) => r.a === pointId || r.b === pointId);
export const springOf = (d: MechDoc, id: string) => d.springs.find((c) => c.id === id);
export const cylinderOf = (d: MechDoc, id: string) => d.cylinders.find((c) => c.id === id);
export const camOf = (d: MechDoc, id: string) => d.cams.find((c) => c.id === id);
/** corpo fatto solo dal centro di una camma e dal suo segno di riferimento: si disegna come camma, non come asta */
export function isCamBody(d: MechDoc, l: MLink): boolean {
  const c = d.cams.find((x) => x.link === l.id);
  // un'asta quotata è un elemento vero, anche se porta una camma: si deve vedere e poter aprire nell'Editor
  if (!c || l.points.length !== 2 || l.sketch?.cons.length || hasOutline(l)) return false;
  const mark = l.points.find((p) => p !== c.pivot)!;
  return pointOf(d, mark)?.kind === "free" && linksAt(d, mark).length === 1 && !cylindersAt(d, mark).length && !guideOf(d, mark) && !loadOf(d, mark) && !pointOf(d, mark)!.trace;
}
/** punti che servono solo a segnare l'angolo di una camma */
export const camMarks = (d: MechDoc) => new Set(d.links.filter((l) => isCamBody(d, l)).flatMap((l) => l.points.filter((p) => pointOf(d, p)!.kind !== "ground")));
export const loadOf = (d: MechDoc, pointId: string) => d.loads.find((l) => l.point === pointId);
export const cylindersAt = (d: MechDoc, pointId: string) => d.cylinders.filter((c) => c.a === pointId || c.b === pointId);
/** punti collegati a un'asta, a un cilindro o a una camma */
export const usedPoints = (d: MechDoc) => new Set([...d.links.flatMap((l) => l.points), ...d.cylinders.flatMap((c) => [c.a, c.b]), ...d.cams.flatMap((c) => [c.pivot, c.point])]);
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** primo id libero con il prefisso dato: p1, p2… */
export function newId(d: MechDoc, prefix: string): string {
  const used = new Set([...d.points, ...d.links, ...d.shafts, ...d.guides, ...d.slots, ...d.motors, ...d.cylinders, ...d.springs, ...d.torsions, ...d.slides, ...d.motions, ...d.cams, ...d.belts, ...d.variants, ...(d.layers ?? [])].map((e) => e.id));
  let n = 1;
  while (used.has(prefix + n)) n++;
  return prefix + n;
}

/** nome del punto numero `n`: A … Z, poi A1 … Z1 */
export const letter = (n: number): string => (n >= 26 ? letter(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));

export function nextPointName(d: MechDoc): string {
  const used = new Set(d.points.map((p) => p.name));
  let n = 0;
  while (used.has(letter(n))) n++;
  return letter(n);
}
export function nextLinkName(d: MechDoc): string {
  const used = new Set(d.links.map((l) => l.name));
  let n = 1;
  while (used.has(String(n))) n++;
  return String(n);
}

export function addPoint(d: MechDoc, x: number, y: number, kind: PointKind = "free", trace = false): MPoint {
  const p: MPoint = { id: newId(d, "p"), name: nextPointName(d), x, y, kind, trace };
  d.points.push(p);
  return p;
}

/** unisce i punti in un corpo; se un corpo li contiene già tutti restituisce quello */
export function addLink(d: MechDoc, points: string[]): MLink {
  const same = d.links.find((l) => points.every((p) => l.points.includes(p)));
  if (same) return same;
  const l: MLink = { id: newId(d, "l"), name: nextLinkName(d), points: [...points] };
  d.links.push(l);
  return l;
}

export function addGroundGuide(d: MechDoc, point: string, angle = 0): MGuide {
  d.guides = d.guides.filter((g) => g.point !== point);
  const g: MGuide = { id: newId(d, "g"), point, on: { type: "ground", angle } };
  d.guides.push(g);
  pointOf(d, point)!.kind = "free";
  return g;
}

/** asola tra due posizioni di un corpo; i due estremi diventano suoi punti */
export function addSlot(d: MechDoc, link: string, a: { x: number; y: number }, b: { x: number; y: number }, width: number, center?: string): MSlot {
  let n = 1;
  while (d.slots.some((s) => s.name === `S${n}`)) n++;
  const l = linkOf(d, link)!, end = (q: { x: number; y: number }, k: string) => {
    const p = addPoint(d, q.x, q.y);
    p.name = `S${n}${k}`;
    l.points.push(p.id);
    return p.id;
  };
  const s: MSlot = { id: newId(d, "s"), name: `S${n}`, link, a: end(a, "a"), b: end(b, "b"), ...(center ? { c: center } : {}), width };
  d.slots.push(s);
  return s;
}
/** mette il perno `point` nell'asola */
export function putInSlot(d: MechDoc, point: string, slot: string): void {
  d.guides = d.guides.filter((g) => g.point !== point);
  d.guides.push({ id: newId(d, "g"), point, on: { type: "slot", slot } });
  pointOf(d, point)!.kind = "free";
}

export function addSpring(d: MechDoc, a: string, b: string, type: MSpring["type"] = "push"): MSpring {
  let n = 1;
  const sign = type === "damp" ? "SM" : "ML";
  while (d.springs.some((c) => c.name === sign + n)) n++;
  const L = dist(pointOf(d, a)!, pointOf(d, b)!), lo = Math.ceil(L * 1.1), r: MSpring = { id: newId(d, "r"), name: sign + n, a, b, type, f1: lo - L, lo, l1: L, lb: Math.round(L * 0.4), k: 1, p: 5, c: Math.round(L * 0.4), f: 100, i: 25, ...(type === "damp" ? { cc: 100, co: 100 } : {}), locks: [] };
  d.springs.push(r);
  return r;
}
/** dati che ogni tipo di molla usa, nell'ordine del pannello */
export const SPRING_KEYS: Record<MSpring["type"], SpringKey[]> = { push: ["lo", "lb", "k", "f1"], pull: ["lo", "p", "k", "f1"], gas: ["l1", "c", "f", "i"], damp: ["l1", "c", "cc", "co"] };
/** molle a gas e smorzatori: un corpo con lo stelo, lungo L1 tutto aperto e con una corsa */
export const hasRod = (r: MSpring): boolean => r.type === "gas" || r.type === "damp";
export const springNoun = (r: MSpring): string => (r.type === "damp" ? "smorzatore" : "molla");
/** forza di uno smorzatore mentre la lunghezza cambia di `rate` mm/s, N: positiva se spinge */
export const damperForce = (r: MSpring, rate: number): number => (r.type === "damp" ? (-(rate < 0 ? r.cc ?? 0 : r.co ?? 0) * rate) / 1000 : 0);
const HAIR = 1e-6;
/** forza alla lunghezza `L`, N: positiva se spinge i due attacchi, negativa se li tira */
export function springForce(r: MSpring, L: number): number {
  if (r.type === "damp") return 0;
  if (r.type === "push") return Math.max(0, r.k * (r.lo - L));
  // sotto la lunghezza libera le spire si toccano e la molla non tira
  if (r.type === "pull") return L >= r.lo - HAIR ? -(r.p + r.k * Math.max(0, L - r.lo)) : 0;
  return L > r.l1 + HAIR ? 0 : r.f * (1 + (r.i / 100) * Math.min(1, Math.max(0, (r.l1 - L) / r.c)));
}
/** dove finisce il corpo di una molla a gas lunga `L`: resta lungo uguale e lo stelo ci entra */
export const gasBody = (r: MSpring, L: number, ear: number): number => Math.min(Math.max(r.l1 - r.c * 1.15, r.l1 * 0.3), Math.max(ear * 2, L - ear * 0.5));
/** la molla vera a questa lunghezza: lavora, è scarica, o non ci può arrivare */
export function springState(r: MSpring, L: number): "ok" | "slack" | "short" | "long" {
  if (hasRod(r)) return L > r.l1 + HAIR ? "long" : L < r.l1 - r.c - HAIR ? "short" : "ok";
  if (r.type === "push") return L < r.lb - HAIR ? "short" : L > r.lo + HAIR ? "slack" : "ok";
  return L < r.lo - HAIR ? "slack" : "ok";
}
/** attacco a telaio che regge solo molle e si può spostare: è quello che segue quando la lunghezza è bloccata */
export function springFoot(d: MechDoc, r: MSpring): MPoint | undefined {
  const used = usedPoints(d);
  return [r.a, r.b].map((id) => pointOf(d, id)!).find((p) => p.kind === "ground" && !p.locked && !used.has(p.id) && !d.shafts.some((s) => s.at === p.id) && !d.belts.some((b) => b.wheels.some((w) => w.point === p.id)));
}
/** porta il supporto della molla a `L` dall'altro attacco, nella direzione in cui si trova */
export const placeSpring = (d: MechDoc, r: MSpring, L: number, before: MechDoc = d): boolean => placeFoot(d, r, springFoot(d, r), L, before);
/** porta `foot`, un attacco di `r`, a `L` dall'altro */
function placeFoot(d: MechDoc, r: { a: string; b: string }, foot: MPoint | undefined, L: number, before: MechDoc): boolean {
  if (!foot) return false;
  const o = pointOf(d, foot.id === r.a ? r.b : r.a)!, was = pointOf(before, foot.id), wasO = pointOf(before, o.id);
  let x = foot.x - o.x, y = foot.y - o.y;
  if (Math.hypot(x, y) < 1e-6) { x = was && wasO ? was.x - wasO.x : 0; y = was && wasO ? was.y - wasO.y : 0; }
  const n = Math.hypot(x, y);
  if (n < 1e-6) return false;
  const tidy = (v: number) => Math.round(v * 1e8) / 1e8;
  foot.x = tidy(o.x + (x / n) * L); foot.y = tidy(o.y + (y / n) * L);
  return true;
}
/** distanza tra gli attacchi che i dati chiedono: Lo meno la freccia a compressione, più la freccia a trazione, L1 a gas */
export const springLength = (r: MSpring): number => (hasRod(r) ? r.l1 : r.type === "push" ? r.lo - r.f1 : r.lo + r.f1);
/** i dati che insieme fissano la lunghezza sul foglio sono bloccati */
export const springHeld = (r: MSpring): boolean => (hasRod(r) ? r.locks.includes("l1") : r.locks.includes("lo") && r.locks.includes("f1"));
/** accorda le molle al disegno: spostando gli attacchi cambia la freccia e Lo resta. Se è bloccata solo f1 cambia Lo; se sono bloccate tutte e due la molla resta lunga uguale e il suo supporto segue. A gas L1 è la distanza disegnata, e bloccata la tiene ferma. Restituisce la molla che non può restare bloccata */
export function tuneSprings(d: MechDoc, before: MechDoc = d): MSpring | null {
  const tidy = (v: number) => Math.round(v * 1e8) / 1e8, len = (r: MSpring) => dist(pointOf(d, r.a)!, pointOf(d, r.b)!);
  const off = (r: MSpring) => springHeld(r) && Math.abs(len(r) - springLength(r)) > 1e-6;
  for (const r of d.springs) if (off(r) && !placeSpring(d, r, springLength(r), before)) return r;
  for (const r of d.springs) {
    const L = len(r), side = r.type === "push" ? 1 : -1;
    if (hasRod(r)) { if (!r.locks.includes("l1")) r.l1 = tidy(L); }
    else if (!r.locks.includes("f1")) r.f1 = tidy(Math.max(0, side * (r.lo - L)));
    else if (!r.locks.includes("lo")) r.lo = tidy(L + side * r.f1);
  }
  return d.springs.find(off) ?? null;
}
/** adatta alla lunghezza più corta del ciclo la minima (compressione) o la corsa (a gas), se non sono bloccate */
export function fitSpring(r: MSpring, min: number, drawn: number): void {
  if (r.type === "push" && !r.locks.includes("lb")) r.lb = Math.max(1, Math.floor(min * 0.8));
  // cambiando tipo Lo passa dall'altra parte della lunghezza disegnata: una compressa è più corta di Lo, una tirata più lunga
  if (r.type === "push" && !r.locks.includes("lo") && r.lo <= drawn) r.lo = Math.ceil(drawn * 1.1);
  if (r.type === "pull" && !r.locks.includes("lo") && r.lo >= drawn) r.lo = Math.max(1, Math.floor(drawn * 0.9));
  if (hasRod(r) && !r.locks.includes("c")) r.c = Math.max(1, Math.ceil(r.l1 - min + 5));
}

/** attacco che regge solo questo cilindro e si può spostare: con la lunghezza bloccata è quello che segue. Se lo sono tutti e due, segue quello non spostato apposta */
export function cylinderFoot(d: MechDoc, c: MCylinder, before: MechDoc = d): MPoint | undefined {
  const free = (p: MPoint) => !p.locked && !guideOf(d, p.id) && cylindersAt(d, p.id).length === 1 && !linksAt(d, p.id).length && !springsAt(d, p.id).length &&
    !d.shafts.some((s) => s.at === p.id) && !d.belts.some((b) => b.wheels.some((w) => w.point === p.id));
  const all = [c.a, c.b].map((id) => pointOf(d, id)!).filter(free);
  return all.find((p) => { const o = pointOf(before, p.id); return o && dist(o, p) < 1e-9; }) ?? all[0];
}
/** la lunghezza sul foglio non è quella bloccata */
const lengthOff = (d: MechDoc, c: MCylinder) => c.length !== undefined && Math.abs(dist(pointOf(d, c.a)!, pointOf(d, c.b)!) - c.length) > 1e-6;
/** riporta alla loro lunghezza i cilindri e gli attuatori bloccati spostando l'attacco che regge solo loro. Restituisce quello che non può restare bloccato */
export function holdCylinders(d: MechDoc, before: MechDoc = d): MCylinder | null {
  for (const c of d.cylinders) if (lengthOff(d, c) && !placeFoot(d, c, cylinderFoot(d, c, before), c.length!, before)) return c;
  return d.cylinders.find((c) => lengthOff(d, c)) ?? null;
}

export function addCylinder(d: MechDoc, a: string, b: string): MCylinder {
  const L = dist(pointOf(d, a)!, pointOf(d, b)!);
  let n = 1;
  while (d.cylinders.some((c) => c.name === `C${n}`)) n++;
  const c: MCylinder = { id: newId(d, "c"), name: `C${n}`, a, b, stroke: Math.max(1, Math.round(L * 0.4)), from: "in", program: defaultProgram() };
  d.cylinders.push(c);
  return c;
}

/** nome di un attuatore elettrico, su guida o tra due punti: A e un numero */
export function nextActuatorName(d: MechDoc): string {
  let n = 1;
  while ([...d.slides, ...d.cylinders, ...d.points].some((x) => x.name === `A${n}`)) n++;
  return `A${n}`;
}
/** la sigla segue il tipo, C pneumatico e A elettrico, finché è una di quelle date dal programma */
export function retagCylinder(d: MechDoc, c: MCylinder): void {
  if (!(c.axis ? /^C\d+$/ : /^A\d+$/).test(c.name)) return;
  let n = 1;
  while (d.cylinders.some((x) => x.name === `C${n}`)) n++;
  c.name = c.axis ? nextActuatorName(d) : `C${n}`;
}

export const slideAt = (d: MechDoc, point: string) => d.slides.find((s) => s.point === point);
export function addSlide(d: MechDoc, point: string): MSlide {
  const s: MSlide = { id: newId(d, "x"), name: nextActuatorName(d), point, axis: { law: defaultSteps(40) } };
  d.slides.push(s);
  return s;
}
/** il motore è su un albero senza elementi, o l'attuatore su un corsoio vuoto: per ora non muove niente */
export const isIdle = (d: MechDoc, x: MMotor | MSlide) => ("pivot" in x ? !linkOf(d, x.link) && (!!x.belt || !d.links.some((l) => l.shaft && beltNet(d, x.shaft!).has(l.shaft))) : !usedPoints(d).has(x.point));
/** il meccanismo che si calcola: senza gli azionamenti che non muovono niente */
export function working(d: MechDoc): MechDoc {
  const idle = [...d.motors, ...d.slides].filter((x) => isIdle(d, x));
  return idle.length ? { ...d, motors: d.motors.filter((x) => !idle.includes(x)), slides: d.slides.filter((x) => !idle.includes(x)) } : d;
}
/** id di tutto quello che può comandare il meccanismo. Un albero trascinato da una trasmissione è un vincolo, non un azionamento */
export function driverIds(d: MechDoc): string[] { const w = working(d); return [...w.motors.filter((m) => !m.belt), ...w.cylinders, ...w.slides].map((x) => x.id); }
export function driverName(d: MechDoc, id: string): string {
  const m = d.motors.find((x) => x.id === id), c = cylinderOf(d, id), s = d.slides.find((x) => x.id === id);
  const k = d.cams.find((x) => x.id === id);
  return k ? `Camma ${k.name}` : m ? `Motore ${m.name ? `${m.name} ` : ""}in ${pointOf(d, m.pivot)!.name}` : c ? `${c.axis ? "Attuatore" : "Cilindro"} ${c.name}` : `Attuatore ${s?.name ?? ""}`;
}
/** elemento di un movimento voluto, da mettere in una frase */
export function targetName(d: MechDoc, on: MMotion["on"]): string {
  return on.type !== "turn" ? pointOf(d, on.point)!.name : corePoints(d, linkOf(d, on.link)!).map((p) => pointOf(d, p)!.name).join("–");
}
/** azionamenti e camme che si possono ricavare da un movimento voluto; prima le camme, che stanno più vicine all'uscita */
export const sourceIds = (d: MechDoc) => [...d.cams.filter((c) => !c.linear).map((c) => c.id), ...driverIds(d).filter((id) => !isTied(d, id))];
/** altri alberi mossi dallo stesso motore con le trasmissioni */
export function motorMates(d: MechDoc, id: string): MMotor[] {
  const m = d.motors.find((x) => x.id === id), root = m?.belt ? m.follow : id;
  return m ? d.motors.filter((x) => x !== m && (x.id === root || (!!x.belt && x.follow === root))) : [];
}
/** il motore ne segue un altro o è seguito: non si ricava da un movimento voluto, ne servirebbe uno per tutti */
export const isTied = (d: MechDoc, id: string) => d.motors.some((m) => !m.belt && (m.id === id ? !!m.follow : m.follow === id));
/** movimenti che comandano: una camma ricavata ha già il movimento nel suo profilo */
export const activeMotions = (d: MechDoc) => d.motions.filter((m) => isDriving(m) && !d.cams.some((c) => motionDrivers(m).includes(c.id)));
/** azionamenti di un movimento: due per una traiettoria. Una voce vuota è ancora da scegliere */
export const motionDrivers = (m: MMotion) => (m.on.type === "path" ? [m.driver, m.second ?? ""] : [m.driver]);
export const isDriving = (m: MMotion) => motionDrivers(m).every(Boolean);
/** elemento a cui è imposto un movimento */
export const targetId = (on: MMotion["on"]) => (on.type === "turn" ? on.link : on.point);
/** toglie un azionamento dal movimento che lo comanda */
export function releaseDriver(d: MechDoc, id: string): void {
  for (const m of d.motions) { if (m.driver === id) m.driver = ""; if (m.second === id) delete m.second; }
}
/** movimento voluto da cui si ricava l'azionamento */
export const motionOf = (d: MechDoc, driver: string) => d.motions.find((m) => isDriving(m) && motionDrivers(m).includes(driver));
export const sameTarget = (a: MMotion["on"], b: MMotion["on"]) => a.type === b.type && targetId(a) === targetId(b);
/** il primo azionamento ancora libero diventa quello da ricavare */
export function addMotion(d: MechDoc, on: MMotion["on"]): MMotion {
  const free = sourceIds(d).filter((x) => !d.motions.some((m) => motionDrivers(m).includes(x)));
  if (on.type === "path") {
    // due camme o due azionamenti: insieme non si ricavano
    const cams = free.filter((x) => d.cams.some((c) => c.id === x)), pair = cams.length > 1 ? cams : free.filter((x) => !cams.includes(x)), [a, b] = pair.length > 1 ? pair : [];
    const w: MMotion = { id: newId(d, "w"), driver: a ?? "", ...(b ? { second: b } : {}), on, law: [[20, 0], [20, 20], [0, 20], [0, 0]].map(([x, y]) => ({ time: 0.5, to: x!, y: y!, profile: "cycloidal" })) };
    d.motions.push(w);
    return w;
  }
  const m: MMotion = { id: newId(d, "w"), driver: free[0] ?? "", on, law: defaultSteps(20) };
  d.motions.push(m);
  return m;
}

/** salita, sosta, discesa, sosta */
export const defaultLaw = (lift: number): MCamStep[] => [[120, lift], [60, lift], [120, 0], [60, 0]].map(([deg, to]) => ({ deg: deg!, to: to!, profile: "cycloidal" }));
export function addCam(d: MechDoc, link: string, pivot: string, point: string, roller: number, law: MCamStep[]): MCam {
  let n = 1;
  while (d.cams.some((c) => c.name === `K${n}`)) n++;
  const c: MCam = { id: newId(d, "e"), name: `K${n}`, type: "roller", link, pivot, point, roller, phase: 0, law };
  d.cams.push(c);
  return c;
}
/** corpo di una camma nuova: il centro e un segno a destra, così l'angolo letto è quello di rotazione */
export function addCamBody(d: MechDoc, pivot: string, radius: number): MLink {
  const o = pointOf(d, pivot)!, mark = addPoint(d, o.x + radius, o.y);
  return addLink(d, [pivot, mark.id]);
}

/** aggiorna il carico di un punto; un carico tutto a zero sparisce */
export function setLoad(d: MechDoc, point: string, patch: Partial<MLoad>): void {
  const l = { ...(loadOf(d, point) ?? { point, fx: 0, fy: 0, resist: 0, mass: 0 }), ...patch };
  d.loads = d.loads.filter((x) => x.point !== point);
  if (l.fx || l.fy || l.resist || l.mass) d.loads.push(l);
}

/** punti da liberare prima di eliminarli: se si scelgono solo punti di aste o cilindri, quelli con una cerniera a telaio o una guida */
export function heldPoints(d: MechDoc, ids: ReadonlySet<string>): MPoint[] {
  const used = usedPoints(d);
  return [...ids].every((id) => used.has(id)) ? d.points.filter((p) => ids.has(p.id) && (p.kind === "ground" || guideOf(d, p.id))) : [];
}
/** toglie cerniere a telaio e guide dai punti, che restano mobili sulle loro aste. Con la cerniera va via il motore */
export function freePoints(d: MechDoc, ids: ReadonlySet<string>): void {
  // una camma senza il suo centro non esiste più, e nemmeno il corpo che serviva solo a lei
  const cams = d.cams.filter((c) => ids.has(c.pivot) && !c.linear);
  if (cams.length) removeItems(d, new Set(cams.map((c) => c.id)));
  for (const p of d.points) if (ids.has(p.id)) { p.kind = "free"; delete p.locked; }
  d.guides = d.guides.filter((g) => !ids.has(g.point));
  prune(d);
}

/** toglie gli elementi e quello che senza di loro non ha più senso */
export function removeItems(d: MechDoc, ids: ReadonlySet<string>): void {
  const linked = usedPoints(d);
  // tolta la camma, il corpo che serviva solo a lei non ha più senso
  const bodies = d.cams.filter((c) => (ids.has(c.id) || ids.has(c.point)) && isCamBody(d, linkOf(d, c.link)!) && d.cams.every((o) => o.link !== c.link || ids.has(o.id) || ids.has(o.point)));
  if (bodies.length) ids = new Set([...ids, ...bodies.map((c) => c.link)]);
  // un'asola sparisce con i suoi due estremi, e con uno solo di essi non esiste più
  const gone = d.slots.filter((s) => ids.has(s.id) || ids.has(s.a) || ids.has(s.b));
  if (gone.length) ids = new Set([...ids, ...gone.flatMap((s) => [s.id, s.a, s.b])]);
  const wasLink = new Set([...d.links.filter((l) => ids.has(l.id)).flatMap((l) => l.points),
    ...d.cylinders.filter((c) => ids.has(c.id)).flatMap((c) => [c.a, c.b]), ...d.cams.filter((c) => ids.has(c.id)).map((c) => c.point)]);
  const frames = new Map(d.links.filter((l) => l.sketch).map((l) => [l.id, l.points.slice(0, 2).map((p) => ({ ...pointOf(d, p)! })) as [MPoint, MPoint]]));
  leaveShafts(d, d.belts.filter((b) => ids.has(b.id)).flatMap((b) => b.wheels.filter((w) => !w.shaft || !ids.has(w.shaft))));
  d.belts = d.belts.filter((b) => !ids.has(b.id));
  d.points = d.points.filter((p) => !ids.has(p.id));
  const has = new Set(d.points.map((p) => p.id));
  d.links = d.links
    .filter((l) => !ids.has(l.id))
    .map((l) => ({ ...l, points: l.points.filter((p) => has.has(p)) }))
    .filter((l) => l.points.length >= 2);
  for (const l of d.links) { const f = frames.get(l.id); if (f && (f[0].id !== l.points[0] || f[1].id !== l.points[1])) reframeSketch(l, f, [pointOf(d, l.points[0]!)!, pointOf(d, l.points[1]!)!]); }
  // il supporto nato con la molla se ne va con lei, se non regge altro
  const alone = new Set(d.springs.filter((c) => ids.has(c.id)).flatMap((c) => [c.a, c.b]).filter((p) => pointOf(d, p)?.kind === "ground" && !linked.has(p) && !d.shafts.some((s) => s.at === p) && !d.belts.some((b) => b.wheels.some((w) => w.point === p)) && !d.springs.some((o) => !ids.has(o.id) && (o.a === p || o.b === p))));
  d.springs = d.springs.filter((c) => !ids.has(c.id));
  d.torsions = d.torsions.filter((c) => !ids.has(c.id));
  d.points = d.points.filter((p) => !alone.has(p.id));
  d.cylinders = d.cylinders.filter((c) => !ids.has(c.id) && has.has(c.a) && has.has(c.b));
  d.cams = d.cams.filter((c) => !ids.has(c.id) && has.has(c.pivot) && has.has(c.point) && d.links.some((l) => l.id === c.link));
  // i punti mobili rimasti senza aste spariscono con l'asta (non quelli che erano già soli). Supporti e corsoi su guida fissa restano
  const still = usedPoints(d);
  for (const id of ids) removeShaft(d, id);
  d.points = d.points.filter((p) => still.has(p.id) || p.kind === "ground" || guideOf(d, p.id)?.on.type === "ground" || !linked.has(p.id) || !wasLink.has(p.id));
  prune(d);
}

/** punto in cui `id` è confluito unendo due cerniere, o undefined se è stato eliminato: un punto che adesso porta un'asta o un albero che prima stava su `id` */
export function mergedInto(before: MechDoc, now: MechDoc, id: string): MPoint | undefined {
  if (pointOf(now, id)) return undefined;
  const at = [...before.shafts.filter((s) => s.at === id).map((s) => now.shafts.find((x) => x.id === s.id)?.at),
    ...before.links.filter((l) => l.points.includes(id)).flatMap((l) => linkOf(now, l.id)?.points.filter((p) => !l.points.includes(p)) ?? [])];
  const old = pointOf(before, id)!;
  return at.map((p) => p && pointOf(now, p)).find((p): p is MPoint => !!p && Math.hypot(p.x - old.x, p.y - old.y) < 1e-6);
}
/** due punti sovrapposti diventano uno solo, `into`. Se non si può non cambia nulla e restituisce il motivo */
export function mergePoints(d: MechDoc, from: string, into: string): string | null {
  const both = (ids: (string | undefined)[]) => ids.includes(from) && ids.includes(into), ends = slotEnds(d);
  if (ends.has(from) || ends.has(into)) return "L'estremo di un'asola non si unisce ad altri punti";
  if (d.links.some((l) => both(l.points)) || d.cylinders.some((c) => both([c.a, c.b]))) return "Due punti della stessa asta non si possono unire";
  if (d.belts.some((b) => both(b.wheels.map((w) => w.point)))) return "Due centri della stessa trasmissione non si possono unire";
  const a = pointOf(d, from)!, b = pointOf(d, into)!, ga = guideOf(d, from), gb = guideOf(d, into);
  // un punto ha una sola guida, e a telaio nessuna
  if ((ga && (gb || b.kind === "ground")) || (gb && a.kind === "ground")) return "Un corsoio non si unisce a una cerniera a telaio né a un altro corsoio: perderebbe la guida";
  if (a.kind === "ground") b.kind = "ground";
  if (a.locked) b.locked = true;
  b.trace ||= a.trace;
  const r = (id: string) => (id === from ? into : id);
  for (const l of d.links) { l.points = l.points.map(r); if (l.sketch) l.sketch = mapSketch(l.sketch, r); }
  for (const k of d.slots) if (k.c) k.c = r(k.c);
  for (const g of d.guides) { g.point = r(g.point); if (g.on.type === "link") { g.on.a = r(g.on.a); g.on.b = r(g.on.b); } }
  for (const h of d.shafts) h.at = r(h.at);
  for (const m of d.motors) m.pivot = r(m.pivot);
  for (const c of [...d.cylinders, ...d.springs]) { c.a = r(c.a); c.b = r(c.b); }
  for (const t of d.torsions) t.at = r(t.at);
  for (const s of d.slides) s.point = r(s.point);
  for (const { on } of d.motions) if (on.type !== "turn") on.point = r(on.point); else on.pivot = r(on.pivot);
  for (const c of d.cams) { c.pivot = r(c.pivot); c.point = r(c.point); }
  for (const t of d.belts) { for (const w of t.wheels) w.point = r(w.point); if (t.sketch) t.sketch = mapSketch(t.sketch, r); }
  const la = loadOf(d, from), lb = loadOf(d, into);
  if (la) setLoad(d, into, { fx: la.fx + (lb?.fx ?? 0), fy: la.fy + (lb?.fy ?? 0), resist: la.resist + (lb?.resist ?? 0), mass: la.mass + (lb?.mass ?? 0) });
  d.points = d.points.filter((p) => p.id !== from);
  prune(d);
  return null;
}

/** elimina guide e motori che puntano a elementi inesistenti */
export function prune(d: MechDoc): void {
  const has = new Set(d.points.map((p) => p.id));
  d.slots = d.slots.filter((s) => {
    const l = linkOf(d, s.link);
    return !!l && s.a !== s.b && l.points.includes(s.a) && l.points.includes(s.b);
  });
  for (const s of d.slots) if (s.c && (!linkOf(d, s.link)!.points.includes(s.c) || s.c === s.a || s.c === s.b)) delete s.c;
  for (const l of d.links) if (l.sketch) { pruneSketch(l.sketch, new Set([...l.points, ...slotsOf(d, l.id).filter((s) => !s.c).map((s) => s.id)])); if (isEmptySketch(l.sketch)) delete l.sketch; }
  if (d.skeleton) { pruneSketch(d.skeleton, new Set()); if (isEmptySketch(d.skeleton)) delete d.skeleton; }
  if (!d.skeleton) { delete d.skeletonOff; delete d.skeletonFront; delete d.walls; }
  d.guides = d.guides.filter((g) => {
    if (!has.has(g.point)) return false;
    if (g.on.type === "ground") return true;
    if (g.on.type === "slot") { const s = slotOf(d, g.on.slot); return !!s && !linkOf(d, s.link)!.points.includes(g.point); }
    const l = linkOf(d, g.on.link);
    return !!l && l.points.includes(g.on.a) && l.points.includes(g.on.b) && !l.points.includes(g.point);
  });
  d.springs = d.springs.filter((c) => c.a !== c.b && has.has(c.a) && has.has(c.b));
  d.torsions = d.torsions.filter((t) => torsionStands(d, t));
  d.cylinders = d.cylinders.filter((c) => c.a !== c.b && has.has(c.a) && has.has(c.b));
  d.loads = d.loads.filter((l) => has.has(l.point));
  if (d.friction) d.friction.own = d.friction.own.filter((o) => has.has(o.point));
  const rollers = new Set<string>();
  d.cams = d.cams.filter((c) => {
    const l = linkOf(d, c.link);
    return (c.linear ? guideOf(d, c.pivot)?.on.type === "ground" : pointOf(d, c.pivot)?.kind === "ground") && !!l?.points.includes(c.pivot) && !l.points.includes(c.point) && pointOf(d, c.point)?.kind === "free" && !rollers.has(c.point) && !!rollers.add(c.point);
  });
  for (const b of d.belts) {
    const at = new Set<string>();
    const fits = (w: MBeltWheel) => pointOf(d, w.point)?.kind === "ground" && !at.has(w.point) && !!at.add(w.point);
    b.wheels = b.module ? longestTrain(b, fits) : b.wheels.filter(fits);
    if (b.module) { at.clear(); for (const w of b.wheels) at.add(w.point); }
    if (b.sketch) { pruneSketch(b.sketch, at); if (isEmptySketch(b.sketch)) delete b.sketch; }
  }
  d.belts = d.belts.filter((b) => b.wheels.length > 1);
  // senza elementi un albero tiene il suo motore; senza supporto se ne vanno tutti e due
  alignShafts(d);
  nameMotors(d);
  const rail = (p: string) => guideOf(d, p)?.on.type === "ground", busy = new Set<string>();
  d.slides = d.slides.filter((s) => rail(s.point) && !busy.has(s.point) && !!busy.add(s.point));
  // un movimento senza più il suo azionamento resta: ne aspetta un altro
  const drivers = new Set(sourceIds(d));
  d.motions = d.motions.filter((m, i) => (m.on.type === "slide" ? rail(m.on.point) : m.on.type === "path" ? pointOf(d, m.on.point)?.kind === "free" && !guideOf(d, m.on.point) : pointOf(d, m.on.pivot)?.kind === "ground" && !!linkOf(d, m.on.link)?.points.includes(m.on.pivot)) && !d.motions.slice(0, i).some((o) => sameTarget(o.on, m.on)));
  for (const m of d.motions) {
    if (!drivers.delete(m.driver)) m.driver = "";
    if (m.second !== undefined && !(m.on.type === "path" && drivers.delete(m.second))) delete m.second;
  }
}

/** toglie dallo schizzo quello che si riferisce a elementi spariti; `outer` sono i punti e le asole del corpo */
export function pruneSketch(k: MSketch, outer: ReadonlySet<string>): void {
  const pts = new Set([...outer].filter((x) => x.startsWith("p")).concat(k.nodes.map((n) => n.id)));
  k.lines = k.lines.filter((l) => l.a !== l.b && pts.has(l.a) && pts.has(l.b));
  k.circles = k.circles.filter((c) => pts.has(c.c));
  k.arcs = k.arcs.filter((c) => new Set([c.a, c.b, c.c]).size === 3 && [c.a, c.b, c.c].every((x) => pts.has(x)));
  const used = new Set([...k.lines.flatMap((l) => [l.a, l.b]), ...k.circles.map((c) => c.c), ...k.arcs.flatMap((c) => [c.a, c.b, c.c])]);
  k.nodes = k.nodes.filter((n) => n.mark || used.has(n.id));
  const all = new Set([...outer, ...[...k.nodes, ...k.lines, ...k.circles, ...k.arcs].map((x) => x.id), "X", "Y"]);
  k.cons = k.cons.filter((c) => [c.a, c.b, c.c].every((x) => x === undefined || all.has(x)));
}
/** copia dello schizzo con altri id per punti e asole del corpo */
export function mapSketch(k: MSketch, m: (id: string) => string): MSketch {
  return { ...(k.turn === undefined ? {} : { turn: k.turn }), ...(k.refs ? { refs: k.refs } : {}), nodes: structuredClone(k.nodes), lines: k.lines.map((l) => ({ ...l, a: m(l.a), b: m(l.b) })), circles: k.circles.map((c) => ({ ...c, c: m(c.c) })),
    arcs: k.arcs.map((c) => ({ ...c, a: m(c.a), b: m(c.b), c: m(c.c) })), cons: k.cons.map((c) => ({ ...c, a: m(c.a), ...(c.b === undefined ? {} : { b: m(c.b) }), ...(c.c === undefined ? {} : { c: m(c.c) }) })) };
}

/** se cambiano i due punti di riferimento di un corpo, porta lo schizzo nel nuovo riferimento: gli assi restano orientati come prima */
export function reframeSketch(l: MLink, from: [XY, XY], to: [XY, XY]): void {
  const k = l.sketch;
  if (!k) return;
  const dir = ([a, b]: [XY, XY]) => Math.atan2(b.y - a.y, b.x - a.x), th = dir(from) - ((k.turn ?? 0) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
  k.turn = degrees(dir(to) - th);
  const dx = to[0].x - from[0].x, dy = to[0].y - from[0].y, ox = dx * cs + dy * sn, oy = dy * cs - dx * sn;
  if (Math.hypot(ox, oy) < 1e-9) return;
  for (const n of k.nodes) { n.x -= ox; n.y -= oy; }
  if (k.refs) k.refs = k.refs.map((r) => movedRef(r, -ox, -oy));
  // spostata l'origine, quello che era riferito alla posizione degli assi non vale più
  k.cons = k.cons.filter((c) => c.type !== "fix" && ![c.a, c.b, c.c].some((r) => r === "X" || r === "Y"));
}
interface XY { x: number; y: number }
/** angolo in gradi tra −180 e 180, senza le code del calcolo attorno a zero */
export function degrees(t: number): number { const d = (Math.atan2(Math.sin(t), Math.cos(t)) * 180) / Math.PI; return Math.abs(d) < 1e-9 ? 0 : d; }

/** schizzo di un elemento visto allo specchio: cambia lato tutto quello che sta sopra o sotto l'asse X */
export function mirrorSketch(k: MSketch): void {
  if (k.turn) k.turn = -k.turn;
  for (const n of k.nodes) n.y = -n.y || 0;
  if (k.refs) k.refs = k.refs.map(mirroredRef);
  for (const c of k.arcs) [c.a, c.b] = [c.b, c.a];
  for (const c of k.cons) {
    if (c.at) c.at[1] = -c.at[1] || 0;
    if (c.off) c.off[1] = -c.off[1] || 0;
    if (c.sign && c.axis !== "x" && !(c.type === "tangent" && c.a.startsWith("k"))) c.sign = c.sign > 0 ? -1 : 1;
  }
}

/** aggiunge `src` a `d` con id e nomi nuovi; restituisce gli id dei punti aggiunti. Con `follow` i motori aggiunti seguono quelli di `d` con lo stesso id, da cui sono copiati */
export function mergeDoc(d: MechDoc, src: MechDoc, dx: number, dy: number, follow = false): string[] {
  const map = new Map<string, string>();
  for (const p of src.points) {
    const n = addPoint(d, p.x + dx, p.y + dy, p.kind, p.trace);
    if (p.locked) n.locked = true;
    if (p.layers) n.layers = [...p.layers];
    map.set(p.id, n.id);
  }
  const lm = new Map<string, string>(), hm = new Map<string, string>();
  const m = (id: string) => map.get(id)!;
  for (const h of src.shafts) if (map.has(h.at)) { const n: MShaft = { ...h, id: newId(d, "h"), name: shaftNamed(d, h.name) ? nextShaftName(d) : h.name, at: m(h.at) }; d.shafts.push(n); hm.set(h.id, n.id); }
  for (const l of src.links) {
    const n: MLink = { id: newId(d, "l"), name: nextLinkName(d), points: l.points.map(m), ...bulk(l), ...(l.layers ? { layers: [...l.layers] } : {}) };
    d.links.push(n);
    // gli elementi calettati restano calettati tra loro
    if (l.shaft && hm.has(l.shaft)) n.shaft = hm.get(l.shaft)!;
    lm.set(l.id, n.id);
  }
  const sm = new Map<string, string>();
  for (const s of src.slots) {
    let k = 1;
    while (d.slots.some((x) => x.name === `S${k}`)) k++;
    const n: MSlot = { id: newId(d, "s"), name: `S${k}`, link: lm.get(s.link)!, a: m(s.a), b: m(s.b), ...(s.c ? { c: m(s.c) } : {}), width: s.width };
    d.slots.push(n);
    pointOf(d, n.a)!.name = `S${k}a`; pointOf(d, n.b)!.name = `S${k}b`;
    sm.set(s.id, n.id);
  }
  for (const l of src.links) if (l.sketch) linkOf(d, lm.get(l.id)!)!.sketch = mapSketch(l.sketch, (id) => map.get(id) ?? sm.get(id) ?? id);
  for (const g of src.guides) {
    d.guides.push({ id: newId(d, "g"), point: m(g.point),
      on: g.on.type === "ground" ? { ...g.on } : g.on.type === "slot" ? { type: "slot", slot: sm.get(g.on.slot)! } : { type: "link", link: lm.get(g.on.link)!, a: m(g.on.a), b: m(g.on.b) } });
  }
  const dm = new Map<string, string>();
  // gli alberi trascinati si ricavano dalla copia della loro trasmissione; senza, tengono un motore con la velocità che avevano
  for (const o of src.motors) if (!o.belt || !src.belts.some((b) => b.id === o.belt)) dm.set(o.id, newId({ ...d, motors: [...d.motors, ...[...dm.values()].map((id) => ({ id }) as MMotor)] }, "m"));
  for (const o of src.motors) {
    const id = dm.get(o.id);
    if (!id) continue;
    const { pivot, link, shaft, belt, ratio: _, follow: lead, name: _n, ...rest } = structuredClone(o), to = belt ? undefined : follow && d.motors.some((x) => x.id === o.id && !x.belt && !motionOf(d, x.id)) ? lead ?? o.id : lead && dm.get(lead);
    if (!to) delete rest.rev;
    d.motors.push({ ...rest, id, pivot: map.get(pivot) ?? "", link: lm.get(link) ?? "", ...(shaft && hm.has(shaft) ? { shaft: hm.get(shaft)! } : {}), ...(to ? { follow: to } : {}) });
  }
  for (const c of src.cylinders) { const n = addCylinder(d, m(c.a), m(c.b)); dm.set(c.id, n.id); Object.assign(n, structuredClone({ stroke: c.stroke, from: c.from, program: c.program, ...(c.axis ? { axis: c.axis } : {}), ...(c.length !== undefined ? { length: c.length } : {}), ...(c.hold ? { hold: true } : {}), ...(c.layers ? { layers: c.layers } : {}) })); retagCylinder(d, n); }
  for (const r of src.springs) { const { id: _i, name: _n, a, b, ...rest } = r; Object.assign(addSpring(d, m(a), m(b), r.type), structuredClone(rest)); }
  for (const t of src.torsions) { const { id: _i, name: _n, at, a, b, ...rest } = t; Object.assign(addTorsion(d, m(at), a && lm.get(a)!, lm.get(b)!), structuredClone(rest)); }
  for (const s of src.slides) { const n = addSlide(d, m(s.point)); n.axis = structuredClone(s.axis); dm.set(s.id, n.id); }
  for (const c of src.cams) dm.set(c.id, Object.assign(addCam(d, lm.get(c.link)!, m(c.pivot), m(c.point), c.roller, structuredClone(c.law)), { type: c.type, phase: c.phase, ...(c.plan ? { plan: structuredClone(c.plan) } : {}), ...(c.cw ? { cw: true } : {}), ...(c.linear ? { linear: true } : {}), ...(c.base !== undefined ? { base: c.base } : {}), ...(c.base2 !== undefined ? { base2: c.base2 } : {}), ...(c.rib !== undefined ? { rib: c.rib } : {}), ...(c.mm ? { mm: true } : {}) }).id);
  for (const o of src.motions) d.motions.push({ id: newId(d, "w"), driver: dm.get(o.driver) ?? "", ...(o.second && dm.has(o.second) ? { second: dm.get(o.second)! } : {}), ...(o.smooth ? { smooth: true } : {}), ...(o.route ? { route: structuredClone(o.route) } : {}), on: o.on.type !== "turn" ? { type: o.on.type, point: m(o.on.point) } : { type: "turn", link: lm.get(o.on.link)!, pivot: m(o.on.pivot) }, law: structuredClone(o.law), ...(o.plan ? { plan: structuredClone(o.plan) } : {}) });
  for (const b of src.belts) {
    let k = 1;
    while (d.belts.some((x) => x.name === `T${k}`)) k++;
    d.belts.push({ id: newId(d, "t"), name: `T${k}`, ...(b.module ? { module: b.module } : {}), ...(b.layers ? { layers: [...b.layers] } : {}), wheels: b.wheels.map((w) => ({ ...w, point: m(w.point), ...(w.link ? { link: lm.get(w.link) ?? "" } : {}), ...(w.shaft ? { shaft: hm.get(w.shaft) ?? "" } : {}) })), ...(b.sketch ? { sketch: mapSketch(b.sketch, (id) => map.get(id) ?? id) } : {}) });
  }
  alignShafts(d); nameMotors(d); alignBelts(d);
  for (const l of src.loads) setLoad(d, m(l.point), { ...l, point: m(l.point) });
  // l'attrito del foglio resta quello che è; i valori propri dei punti arrivano con loro
  if (src.friction) { d.friction ??= { ...src.friction, own: [] }; for (const o of src.friction.own) if (!d.friction.own.some((x) => x.point === m(o.point))) d.friction.own.push({ ...o, point: m(o.point) }); }
  return [...map.values()];
}

/** legge un file: controlla la forma dei dati e scarta i riferimenti rotti */
export function parseDoc(text: string): MechDoc {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error("il file non è un JSON valido"); }
  return readDoc(raw, true);
}
function readDoc(raw: unknown, top: boolean): MechDoc {
  const r = raw as Partial<MechDoc> | null;
  if (!r || r.format !== "motiontrack") throw new Error("non è un file di Motiontrack");
  const old = (r as { version?: unknown }).version === 1;
  if (!old && r.version !== 2) throw new Error(`versione del formato non riconosciuta: ${String(r.version)}`);
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as T[] : []);
  const idOk = (v: unknown): v is string => typeof v === "string" && /^[a-z]+\d+$/.test(v);
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const seen = new Set<string>();
  const fresh = (id: unknown) => idOk(id) && !seen.has(id) && !!seen.add(id);
  /** livelli di un elemento: quelli che non esistono si scartano dopo */
  const tags = (v: unknown) => { const y = Array.isArray(v) ? [...new Set(v.filter(idOk))] : []; return y.length ? { layers: y } : {}; };
  const d = emptyDoc(typeof r.name === "string" && r.name ? r.name.slice(0, 200) : undefined);
  d.points = arr<MPoint>(r.points).filter((p) => num(p.x) && num(p.y) && fresh(p.id))
    .map((p) => ({ id: p.id, name: String(p.name ?? p.id), x: p.x, y: p.y, kind: p.kind === "ground" ? "ground" : "free", trace: !!p.trace, ...(p.locked && p.kind === "ground" ? { locked: true } : {}), ...tags(p.layers) }));
  const has = new Set(d.points.map((p) => p.id));
  d.links = arr<MLink>(r.links).filter((l) => Array.isArray(l.points) && fresh(l.id))
    .map((l) => ({ id: l.id, name: String(l.name ?? l.id), points: [...new Set(l.points)].filter((p) => has.has(p)), ...bulk(l), ...(typeof l.shaft === "string" && l.shaft.trim() ? { shaft: l.shaft.trim().slice(0, 60) } : {}),
      ...(l.locked === true ? { locked: true } : {}), ...(l.sketch ? { sketch: readSketch(l.sketch) } : {}), ...tags(l.layers) }))
    .filter((l) => l.points.length >= 2);
  d.shafts = old ? [] : arr<MShaft>(r.shafts).filter((h) => has.has(h.at) && fresh(h.id)).map((h) => ({ id: h.id, name: String(h.name ?? "").trim().slice(0, 60), at: h.at, ...(h.keep === true ? { keep: true } : {}) }));
  for (const h of d.shafts) if (!h.name || shaftNamed(d, h.name) !== h) { h.name = ""; h.name = nextShaftName(d); }
  d.slots = arr<MSlot>(r.slots).filter((x) => num(x.width) && x.width > 0 && fresh(x.id))
    .map((x) => ({ id: x.id, name: String(x.name ?? x.id), link: x.link, a: x.a, b: x.b, ...(typeof x.c === "string" ? { c: x.c } : {}), width: x.width }));
  const program = (v: unknown): Program => {
    const q = (v ?? {}) as Partial<Program>, t = (x: unknown, def: number) => (num(x) && x >= 0 ? x : def), z = defaultProgram();
    return { delay: t(q.delay, 0), out: t(q.out, z.out), hold: t(q.hold, 0), back: t(q.back, z.back), rest: t(q.rest, 0),
      profile: PROFILE_IDS.find((x) => x === q.profile) ?? z.profile };
  };
  const steps = (v: unknown, to: number, plane = false): MotionStep[] => {
    const l = arr<MotionStep>(v).filter((s) => num(s.time) && s.time > 0 && num(s.to)).slice(0, 36).map((s) => ({ time: s.time, to: s.to, ...(plane ? { y: num(s.y) ? s.y : 0 } : {}), profile: PROFILE_IDS.find((x) => x === s.profile) ?? "cycloidal", ...rampsOf(s), ...passOf(s, plane) }));
    return l.length ? l : defaultSteps(to);
  };
  /** la legge si rifà dal suo metodo: se non è valido restano i tratti */
  const planned = (x: { law?: unknown; plan?: unknown }, to: number): { law: MotionStep[]; plan?: Plan } => {
    const plan = readPlan(x.plan), law = plan && compile(plan);
    return plan && law && typeof law !== "string" ? { law, plan } : { law: steps(x.law, to) };
  };
  /** traiettoria: percorso e tabella insieme, oppure posizioni in X e Y */
  const routed = (m: MMotion): Pick<MMotion, "law" | "plan" | "route"> => {
    const route = readRoute(m.route), plan = route && readTable(m.plan);
    if (!route || !plan || plan.deg) return { law: m.route ? steps(null, 20) : steps(m.law, 20, true) };
    plan.total = lap(route);
    const law = compile(plan);
    return typeof law === "string" ? { law: steps(null, 20) } : { law, plan, route };
  };
  const tabled = (c: MCam, law: MCamStep[]): Pick<MCam, "law" | "plan"> => {
    const plan = readTable(c.plan), own = plan && (c.linear === true ? plan.line : plan.deg) && tableCam(plan);
    return plan && own && typeof own !== "string" ? { law: own, plan } : { law };
  };
  const axis = (v: unknown): MAxis => {
    const a = (v ?? {}) as Partial<MAxis>, out: MAxis = planned(a, 40);
    for (const k of AXIS_LIMITS) { const x = a[k]; if (num(x) && x > 0) out[k] = x; }
    if (a.hold === true && out.stroke !== undefined) out.hold = true;
    const screw = readScrew(a.screw);
    if (screw) out.screw = screw;
    return out;
  };
  d.guides = arr<MGuide>(r.guides).filter((g) => g.on && fresh(g.id) &&
      ((g.on.type === "ground" && num(g.on.angle)) || g.on.type === "link" || g.on.type === "slot"))
    .map((g) => ({ id: g.id, point: g.point, on: g.on.type === "ground"
      ? { type: "ground", angle: g.on.angle } : g.on.type === "slot" ? { type: "slot", slot: g.on.slot } : { type: "link", link: g.on.link, a: g.on.a, b: g.on.b } }));
  d.motors = arr<MMotor>(r.motors).filter((m) => num(m.rpm) && fresh(m.id))
    .map((m) => ({ id: m.id, ...(typeof m.name === "string" && m.name.trim() ? { name: m.name.trim().slice(0, 60) } : {}), ...(m.rev === true ? { rev: true } : {}), ...(typeof m.shaft === "string" ? { shaft: m.shaft } : {}), ...(typeof m.follow === "string" ? { follow: m.follow } : {}), ...(typeof m.belt === "string" && num(m.ratio) && m.ratio ? { belt: m.belt, ratio: m.ratio } : {}), pivot: m.pivot, link: m.link, rpm: m.rpm,
      ...(m.swing && num(m.swing.angle) ? { swing: { angle: m.swing.angle, program: program(m.swing.program) } } : {}), ...(m.law ? planned(m, 60) : {}) }));
  d.cylinders = arr<MCylinder>(r.cylinders).filter((c) => num(c.stroke) && fresh(c.id))
    .map((c) => ({ id: c.id, name: String(c.name ?? c.id), a: c.a, b: c.b, stroke: c.stroke, from: c.from === "out" ? "out" : "in", program: program(c.program), ...(c.axis ? { axis: axis(c.axis) } : {}), ...(num(c.length) && c.length > 0 ? { length: c.length } : {}), ...(c.hold === true ? { hold: true as const } : {}), ...tags(c.layers) }));
  d.springs = arr<MSpring>(r.springs).filter((c) => fresh(c.id)).map((c) => {
    const pos = (x: unknown, or: number) => (num(x) && x > 0 ? x : or), zero = (x: unknown, or: number) => (num(x) && x >= 0 ? x : or);
    const type = c.type === "pull" || c.type === "gas" || c.type === "damp" ? c.type : "push", lo = pos(c.lo, 100);
    return { id: c.id, name: String(c.name ?? c.id), a: c.a, b: c.b, type, f1: zero(c.f1, 0), lo, l1: pos(c.l1, lo), lb: zero(c.lb, lo * 0.4), k: pos(c.k, 1), p: zero(c.p, 0), c: pos(c.c, lo * 0.4), f: pos(c.f, 100), i: zero(c.i, 25), ...(type === "damp" ? { cc: zero(c.cc, 100), co: zero(c.co, 100) } : {}), locks: (Array.isArray(c.locks) ? c.locks : []).filter((x) => ["f1", "l1", "lo", "lb", "k", "p", "c", "f", "i", "cc", "co"].includes(x)), ...tags(c.layers) };
  });
  d.torsions = arr<MTorsion>(r.torsions).filter((t) => fresh(t.id)).map((t) => {
    const pos = (x: unknown, or: number) => (num(x) && x > 0 ? x : or);
    return { id: t.id, name: String(t.name ?? t.id), at: t.at, a: typeof t.a === "string" ? t.a : null, b: t.b, dir: t.dir === -1 ? -1 : 1, a0: num(t.a0) && t.a0 >= 0 ? t.a0 : 180, am: pos(t.am, 120), k: pos(t.k, 100), a1: num(t.a1) ? t.a1 : 0, locks: (Array.isArray(t.locks) ? t.locks : []).filter((x) => ["a0", "am", "k", "a1"].includes(x)), ...tags(t.layers) };
  });
  d.slides = arr<MSlide>(r.slides).filter((s) => fresh(s.id)).map((s) => ({ id: s.id, name: String(s.name ?? s.id), point: s.point, axis: axis(s.axis) }));
  d.motions = arr<MMotion>(r.motions).filter((m) => (m.on?.type === "slide" || m.on?.type === "turn" || m.on?.type === "path") && fresh(m.id)).map((m) => ({ id: m.id, driver: String(m.driver ?? ""), ...(typeof m.second === "string" && m.second ? { second: m.second } : {}), ...(m.on.type === "path" && m.smooth === true && !m.route ? { smooth: true } : {}),
    on: m.on.type !== "turn" ? { type: m.on.type, point: m.on.point } : { type: "turn", link: m.on.link, pivot: m.on.pivot }, ...(m.on.type === "path" ? routed(m) : planned(m, 20)) }));
  d.cams = arr<MCam>(r.cams).filter((c) => typeof c.link === "string" && fresh(c.id)).map((c) => {
    const steps = arr<MCamStep>(c.law).filter((s) => num(s.deg) && s.deg > 0 && num(s.to) && s.to >= 0).slice(0, 36), sum = steps.reduce((a, s) => a + s.deg, 0);
    const law = steps.map((s): MCamStep => ({ deg: c.linear === true || Math.abs(sum - 360) < 1e-6 ? s.deg : (s.deg * 360) / sum, to: s.to, profile: PROFILE_IDS.find((x) => x === s.profile) ?? "cycloidal", ...rampsOf(s), ...passOf(s) }));
    return { id: c.id, name: String(c.name ?? c.id), type: CAM_TYPES.find((x) => x === c.type) ?? "roller", ...(c.linear === true ? { linear: true } : {}),
      link: c.link, pivot: c.pivot, point: c.point, roller: num(c.roller) && c.roller >= 0 ? c.roller : 0, phase: num(c.phase) ? c.linear === true ? c.phase : ((c.phase % 360) + 360) % 360 : 0,
      ...tabled(c, law.length ? law : defaultLaw(10)), ...(c.cw === true ? { cw: true } : {}), ...(num(c.base) && c.base > 0 ? { base: c.base } : {}), ...(num(c.base2) && c.base2 > 0 ? { base2: c.base2 } : {}), ...(num(c.rib) && c.rib > 0 ? { rib: c.rib } : {}), ...(c.mm === true ? { mm: true } : {}) };
  });
  d.belts = arr<MBelt>(r.belts).filter((b) => Array.isArray(b.wheels) && fresh(b.id)).map((b) => {
    const module = num(b.module) && b.module > 0 ? b.module : 0, teeth = (w: MBeltWheel) => Math.max(MIN_TEETH, Math.round(num(w.z) ? w.z : w.d / module));
    return { id: b.id, name: String(b.name ?? b.id).slice(0, 60), ...(module ? { module } : {}),
      wheels: arr<MBeltWheel>(b.wheels).filter((w) => typeof w.point === "string" && num(w.d) && w.d > 0).map((w) => ({ point: w.point, ...(typeof w.link === "string" && w.idle !== true ? { link: w.link } : {}), ...(typeof w.shaft === "string" ? { shaft: w.shaft } : {}), d: w.d, ...(w.out === true ? { out: true } : {}), ...(w.idle === true ? { idle: true } : {}), ...(module ? { z: teeth(w), ...(w.ring === true ? { ring: true } : {}) } : {}) })), ...(b.sketch ? { sketch: readSketch(b.sketch) } : {}), ...tags(b.layers) };
  });
  const n0 = (v: unknown) => (num(v) ? v : 0);
  for (const l of arr<MLoad>(r.loads)) if (has.has(l.point)) setLoad(d, l.point, { fx: n0(l.fx), fy: n0(l.fy), resist: Math.max(0, n0(l.resist)), mass: Math.max(0, n0(l.mass)) });
  const rub = readFriction(r.friction, (p) => has.has(p));
  if (rub) d.friction = rub;
  d.gravity = r.gravity !== false;
  const b = r.background;
  if (b && typeof b.image === "string" && /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|img\d+)$/.test(b.image) && [b.x, b.y, b.width, b.ratio].every(num) && b.width > 0 && b.ratio > 0) {
    d.background = { image: b.image, x: b.x, y: b.y, width: b.width, ratio: b.ratio, opacity: num(b.opacity) ? Math.min(1, Math.max(0.05, b.opacity)) : 0.5 };
  }
  if (top && r.skeleton) { d.skeleton = readSketch(r.skeleton); if (r.skeletonOff === true) d.skeletonOff = true; if (r.skeletonFront === true) d.skeletonFront = true; if (r.walls === true) d.walls = true; }
  if (top) {
    const y = arr<MLayer>(r.layers).filter((x) => fresh(x.id)).map((x): MLayer => ({ id: x.id, name: String(x.name ?? x.id).slice(0, 60), ...(typeof x.color === "string" && /^#[0-9a-f]{6}$/i.test(x.color) ? { color: x.color.toLowerCase() } : {}), ...(x.hidden === true ? { hidden: true } : {}) }));
    if (y.length && y.every((x) => x.hidden)) delete y[0]!.hidden;
    // i file di prima dei colori li ricevono all'apertura
    for (const x of y) x.color ??= nextColor(y);
    if (y.length) d.layers = y;
  }
  if (top) d.variants = arr<MVariant>(r.variants).filter((v) => fresh(v.id)).flatMap((v) => {
    try { return [{ id: v.id, name: String(v.name ?? v.id), doc: readDoc(v.doc, false) }]; } catch { return []; }
  });
  if (old) { shaftsFromNames(d); motorsFromNames(d); }
  prune(d);
  // un file con dati bloccati che non tornano con il disegno: vale il disegno
  for (const r of d.springs) if (springHeld(r) && Math.abs(dist(pointOf(d, r.a)!, pointOf(d, r.b)!) - springLength(r)) > 1e-6) r.locks = r.locks.filter((k) => k !== "f1" && k !== "l1");
  for (const c of d.cylinders) if (lengthOff(d, c)) delete c.length;
  tuneSprings(d);
  alignBelts(d);
  seatBelts(d);
  // nei file un elemento senza livello, o con uno che non c'è più, sta nel primo
  if (d.layers) settleLayers(d, d, d.layers[0]!.id);
  return d;
}
const CONSTRAINTS: ConstraintType[] = ["distance", "angle", "radius", "horizontal", "vertical", "parallel", "perpendicular", "coincident", "tangent", "equal", "midpoint", "symmetric", "fix"];
function readRefs(raw: unknown): MRef[] {
  const list = (raw as { refs?: unknown } | null)?.refs, seen = new Set<string>();
  if (!Array.isArray(list)) return [];
  const nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  return (list as Record<string, unknown>[]).flatMap((r): MRef[] => {
    if (!r || typeof r.id !== "string" || !/^d\d+$/.test(r.id) || seen.has(r.id)) return [];
    const id = r.id, p = r.p as number[];
    const ref = nums(r.l, 4) ? { id, l: r.l as number[] } : nums(r.a, 5) && (r.a as number[])[2]! > 0 && (r.a as number[])[4]! > 0 ? { id, a: r.a as number[] } : nums(r.x, 2) ? { id, x: r.x as number[] }
      : Array.isArray(p) && p.length >= 4 && p.length % 2 === 0 && p.every(Number.isFinite) ? { id, p } : null;
    if (ref) seen.add(id);
    return ref ? [ref] : [];
  });
}
/** massa, misure del contorno e piano di un elemento, solo se validi */
function bulk(l: MLink): Pick<MLink, "mass" | "width" | "thick" | "density" | "plane"> {
  const out: Pick<MLink, "mass" | "width" | "thick" | "density" | "plane"> = {};
  if (Number.isInteger(l.plane) && l.plane! > 0 && l.plane! < 100) out.plane = l.plane!;
  for (const k of ["mass", "width", "thick", "density"] as const) { const v = l[k]; if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v; }
  return out;
}
function readSketch(raw: unknown): MSketch {
  const r = (raw ?? {}) as Partial<MSketch>, num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as T[] : []);
  const seen = new Set<string>(), fresh = (id: unknown, k: string) => typeof id === "string" && new RegExp(`^${k}\\d+$`).test(id) && !seen.has(id) && !!seen.add(id);
  const refs = readRefs(raw), aux = (x: { aux?: boolean; edge?: boolean }) => ({ ...(x.aux ? { aux: true } : {}), ...(x.edge ? { edge: true } : {}) }), pair = (v: unknown): v is [number, number] => Array.isArray(v) && num(v[0]) && num(v[1]);
  return {
    ...(num(r.turn) ? { turn: r.turn } : {}), ...(refs.length ? { refs } : {}),
    nodes: arr<MSketch["nodes"][number]>(r.nodes).filter((n) => num(n.x) && num(n.y) && fresh(n.id, "n")).map((n) => ({ id: n.id, x: n.x, y: n.y, ...(n.mark ? { mark: true } : {}) })),
    lines: arr<MSketch["lines"][number]>(r.lines).filter((l) => fresh(l.id, "r")).map((l) => ({ id: l.id, a: String(l.a), b: String(l.b), ...aux(l) })),
    circles: arr<MSketch["circles"][number]>(r.circles).filter((c) => num(c.r) && c.r > 0 && fresh(c.id, "k")).map((c) => ({ id: c.id, c: String(c.c), r: c.r, ...aux(c) })),
    arcs: arr<MSketch["arcs"][number]>(r.arcs).filter((c) => fresh(c.id, "a")).map((c) => ({ id: c.id, c: String(c.c), a: String(c.a), b: String(c.b), ...aux(c) })),
    cons: arr<MConstraint>(r.cons).filter((c) => CONSTRAINTS.includes(c.type) && (!["distance", "angle", "radius"].includes(c.type) || num(c.value)) && (c.type !== "fix" || pair(c.at)) && (c.type !== "symmetric" || (c.b !== undefined && c.c !== undefined)) && fresh(c.id, "q")).map((c) => ({
      id: c.id, type: c.type, a: String(c.a), ...(c.b === undefined ? {} : { b: String(c.b) }), ...(c.c === undefined ? {} : { c: String(c.c) }), ...(c.dia ? { dia: true } : {}), ...(pair(c.at) ? { at: [c.at[0], c.at[1]] as [number, number] } : {}), ...(num(c.value) ? { value: c.value } : {}),
      ...(c.axis === "x" || c.axis === "y" ? { axis: c.axis } : {}), ...(c.sign === 1 || c.sign === -1 ? { sign: c.sign } : {}), ...(c.flipA ? { flipA: true } : {}), ...(c.flipB ? { flipB: true } : {}),
      ...(pair(c.off) ? { off: [c.off[0], c.off[1]] as [number, number] } : {}) })),
  };
}
