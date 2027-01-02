/** Costanti, tipi e piccole funzioni usate da app.ts e dalle sue parti. Non sanno niente dello stato dell'app. */
import { fmt, type Pt } from "../render";
import { camMotion } from "../../sim/cam";
import { STEEL } from "../../model/outline";
import type { MBelt, MCam, MCylinder, MechDoc, MLink, MPoint, MSlot, MSpring, MTorsion, Profile } from "../../model/doc";

/** materiali più comuni, con la densità in kg/m³ */
export const MATERIALS: [string, number][] = [["Acciaio", STEEL], ["Acciaio inox", 7900], ["Alluminio", 2700], ["Ottone", 8500], ["POM", 1410], ["Nylon", 1140]];
export const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
/** tiene a mente se un riquadro è aperto. Il browser avvisa in ritardo: se intanto il pannello si rifà si richiuderebbe, quindi vale già il clic */
export function keepOpen(box: HTMLDetailsElement, set: (open: boolean) => void): void {
  box.querySelector("summary")!.addEventListener("click", () => set(!box.open));
  box.ontoggle = () => { if (box.isConnected) set(box.open); };
}
/** le quote scritte dall'utente accettano sia la virgola sia il punto */
export const parseNum = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? NaN : Number(t); };
export const show = (n: number, dec = 3) => !dec ? fmt(n, 0) : fmt(n, dec).replace(/,?0+$/, (m) => (m.startsWith(",") ? "" : m.replace(/0+$/, ""))).replace(/^$/, "0");

export type Tool = "select" | "link" | "slot" | "cylinder" | "spring" | "damper" | "torsion" | "actuator" | "cam" | "ground" | "guide" | "motor" | "belt" | "gear" | "trace" | "curve" | "image" | "calibrate" | "pose" | "zone";
export type Rail = "draw" | "tree" | "skeleton" | "ready" | "synth" | "variants" | "image";
export type Hit = { type: "point"; p: MPoint } | { type: "link"; l: MLink } | { type: "cylinder"; c: MCylinder } | { type: "spring"; r: MSpring; at: Pt } | { type: "torsion"; t: MTorsion; at: Pt } | { type: "slot"; s: MSlot } | { type: "cam"; k: MCam } | { type: "belt"; b: MBelt } | null;

export const TOOLS: { id: Tool; name: string; key: string; icon: string; hint: string }[] = [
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
export const HINTS: Partial<Record<Tool, string>> = {
  curve: "Traiettoria: disegnala a mano libera, oppure fai clic sui punti per cui deve passare.",
  pose: "Posizioni: trascina da un estremo all'altro del pezzo. Le posizioni che ci sono già si correggono trascinando gli estremi.",
  zone: "Zona dei supporti: trascina un riquadro dove possono stare le cerniere a telaio.",
  image: "Sfondo: trascina l'immagine dove serve.",
  calibrate: "Scala: fai clic su due punti dell'immagine di cui conosci la distanza.",
};
export const PROFILES: [Profile, string][] = [["cycloidal", "Cicloidale (dolce)"], ["poly5", "Polinomiale 3-4-5"], ["harmonic", "Armonica"], ["trapezoid", "Trapezia"], ["modtrap", "Trapezia modificata"], ["modsine", "Seno modificato"], ["const", "Velocità costante"]];
/** distanza entro cui un clic prende un elemento, in pixel */
export const HIT = 13;
export type Drag = { kind: "pan"; x: number; y: number } | { kind: "move"; ids: string[]; grab: string | null; start: Pt; before: string; orig: Map<string, Pt>; was: MechDoc; moved: boolean; /** perché non si può spostare */ no?: string; /** quote di una trasmissione, o raggio base bloccato, che hanno fermato lo spostamento */ tied?: string; /** elemento da scegliere da solo se era un semplice clic */ only?: string }
  | { kind: "marquee"; keep: Set<string> } | { kind: "curve"; pts: Pt[] } | { kind: "image"; from: Pt; x: number; y: number; before: string } | { kind: "scrub"; id: string } | { kind: "pose" } | null;
/** un dato che le proposte fanno variare tra il valore più debole e il più forte */
export interface Knob { sign: string; unit: string; weak: number; strong: number; log: boolean; wrong: string; set(d: MechDoc, v: number): void; drop(d: MechDoc): void }
export type CamView = NonNullable<ReturnType<typeof camMotion>>;
/** `shaft` è l'albero scelto quando il supporto ne porta più di uno, "" per uno nuovo */
export type Center = { point: string; link?: string; shaft?: string; at: Pt };
