/** Disegno del meccanismo in SVG. Coordinate in mm con Y verso il basso (−y del modello); i simboli hanno misura costante sullo schermo. */
import { routeWay } from "../model/route";
import { type MRef, type MLink, camMarks, corePoints, isDriving, linkOf, isCamBody, type MBelt, type MCam, type MechDoc, type MSketch, guideOf, linksAt, pointOf, slotEnds, slotOf, gasBody, hasRod, springForce, springState } from "../model/doc";
import type { MScrew } from "../model/screw";
import { arms, coil, deflection, torsionState, torsionTorque } from "../model/torsion";
import { beltRatio, beltRun } from "../model/belts";
import { leadOf } from "../model/motors";
import { isLoose } from "../model/chain";
import { isRoller, linksOn } from "../model/shafts";
import { lawTime, targetLaw } from "../sim/drive";
import { roams, stretch } from "../sim/law";
import { camAngle, type CamMotion, camMotion, camPitch, camPlace, camShape, turnOf } from "../sim/cam";
import { features, onArc } from "../model/skeleton";
import { contourOf } from "../model/outline";
import { boxes, outlineOf, refsPath } from "../model/refs";
import { isDefined } from "../sim/sketch";
import { type SlotPath, slotPath } from "../model/slots";

export interface Pt { x: number; y: number }
export interface RenderOptions {
  /** mm per pixel: 1 / zoom */
  k: number;
  /** id di quello che si disegna; senza, tutto */
  show?: ReadonlySet<string> | null;
  /** simbolo del telaio sui supporti; con `false` ne resta il perno */
  frames?: boolean;
  sel?: ReadonlySet<string>;
  bad?: ReadonlySet<string>;
  names?: boolean;
  /** sigle di motori, alberi, camme, trasmissioni, cilindri e attuatori; senza, valgono come i nomi */
  tags?: boolean;
  lengths?: boolean;
  /** traiettorie: punto, posizioni, colore */
  traces?: { points: Pt[]; color: string; closed: boolean; dashed?: boolean }[];
  vectors?: { at: Pt; v: Pt; color: string }[];
  /** tratto percorso sulle guide: a telaio dalla posizione disegnata, su un corpo dal primo punto della guida */
  travel?: ReadonlyMap<string, readonly [number, number]>;
  /** frecce dei carichi */
  loads?: boolean;
  /** lucchetto sugli elementi vincolati del tutto */
  locks?: boolean;
  /** percorso dell'asse dei rulli sulle camme */
  pitch?: boolean;
  /** con `false` le parti con un contorno si disegnano come aste schematiche */
  outlines?: boolean;
  /** posizioni dei movimenti voluti */
  motions?: boolean;
  colors?: ReadonlyMap<string, string>;
  /** rotazione di un albero con una trasmissione, rad: serve per le ruote di un albero vuoto */
  turn?(shaft: string): number | undefined;
  /** freccia di una molla di torsione in questo istante, gradi; senza, si ricava dalla posizione */
  bend?(id: string): number | undefined;
  /** disegno da mettere sopra gli elementi e sotto le traiettorie */
  over?: string;
  /** colori dei livelli di aste, cilindri, camme, trasmissioni e punti isolati: con più di uno si alternano */
  tints?: ReadonlyMap<string, string[]>;
}

const f = (n: number) => String(Math.round(n * 1000) / 1000);
export const fmt = (n: number, dec = 1) => {
  const s = n.toFixed(dec);
  return (Number(s) === 0 ? s.replace("-", "") : s).replace(".", ",").replace("-", "−");
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** inviluppo convesso, in senso antiorario; con punti allineati restano i due estremi */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const side = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const q of list) {
      while (h.length >= 2 && side(h[h.length - 2]!, h[h.length - 1]!, q) <= 1e-9) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

const pathOf = (pts: Pt[], close: boolean) => "M" + pts.map((p) => `${f(p.x)} ${f(-p.y)}`).join("L") + (close ? "Z" : "");

/** asse di un'asola, da percorrere con un tratto largo quanto l'asola */
export function slotLine(w: SlotPath): string {
  const a = w.at(0), b = w.at(w.length);
  return `M${f(a.x)} ${f(-a.y)}${w.arc ? `A${f(w.radius)} ${f(w.radius)} 0 0 ${w.arc.dir > 0 ? 0 : 1}` : "L"} ${f(b.x)} ${f(-b.y)}`;
}

/** terreno: linea con tratteggio obliquo sotto, da x0 a x1 (coordinate locali) */
function hatched(x0: number, x1: number, y: number, k: number): string {
  let h = "";
  for (let x = x0 + 5 * k; x <= x1 + 1e-9; x += 6 * k) h += `M${f(x)} ${f(y)}l${f(-5 * k)} ${f(6 * k)}`;
  return `<path class="m-hatch" stroke-width="${f(k)}" d="${h}"/><path class="m-thin" stroke-width="${f(1.4 * k)}" d="M${f(x0)} ${f(y)}H${f(x1)}"/>`;
}

interface Box { x: number; y: number; w: number; h: number }
/** centro della quota di un'asta: di fianco, dal lato che sta in alto */
function lengthSpot(doc: MechDoc, l: MechDoc["links"][number], pos: (id: string) => Pt, k: number): Pt {
  const [a, b] = corePoints(doc, l).map(pos) as [Pt, Pt], L = Math.hypot(a.x - b.x, a.y - b.y) || 1, up = b.x < a.x ? -1 : 1;
  const away = Math.max(0, ...doc.slots.filter((x) => x.link === l.id).map((x) => x.width / 2)) + 17 * k;
  return { x: (a.x + b.x) / 2 - ((b.y - a.y) / L) * up * away, y: (a.y + b.y) / 2 + ((b.x - a.x) / L) * up * away };
}

/** motore di un attuatore, in pixel: un blocco pieno con la M, che resta dritta comunque sia girato l'attuatore */
const MOTOR = { w: 18, h: 14 };
function driveBox(x: number, y: number, k: number, turn: number, room = Infinity): string {
  const w = Math.min(MOTOR.w * k, room), h = MOTOR.h * k;
  return `<rect class="m-drive" stroke-width="${f(1.4 * k)}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(1.5 * k)}"/>` +
    (w < 12 * k ? "" : `<text class="m-drive-name" transform="translate(${f(x + w / 2)} ${f(y + h / 2)}) rotate(${f(-turn)})" y="${f(3.9 * k)}" text-anchor="middle" font-size="${f(11 * k)}">M</text>`);
}

/** vite da x0 a x1 con l'asse in y: il profilo dei filetti, tondo a sfere e a spigoli trapezia. I filetti seguono la chiocciola in `at`, e l'inclinazione dice il verso */
function threads(s: MScrew, x0: number, x1: number, at: number, y: number, r: number, k: number): string {
  const P = 9 * k, low = r * 0.62, mod = (v: number) => ((v % P) + P) % P, lean = (s.left ? 1 : -1) * P / 2, tops: string[] = [];
  // raggio della sagoma lungo la vite: cresta e fondo in un passo
  const edge = (x: number) => { const u = mod(x) / P, d = Math.min(u, 1 - u) * 2; return low + (r - low) * (s.kind === "ball" ? Math.sqrt(Math.max(0, 1 - d * d)) : Math.max(0, Math.min(1, (0.7 - d) / 0.35))); };
  const N = Math.min(1200, Math.ceil((x1 - x0) / (P / 12))), side = (up: number, off: number) => Array.from({ length: N + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / N; return `${f(x)} ${f(y + up * edge(x - at - off))}`; });
  for (let x = x0 + mod(at - x0); x < x1; x += P) if (x + lean > x0 && x + lean < x1) tops.push(`M${f(x)} ${f(y + r)}L${f(x + lean)} ${f(y - r)}`);
  return `<path class="m-screw" stroke-width="${f(k)}" stroke-linejoin="round" d="M${side(-1, lean).join("L")}L${side(1, 0).reverse().join("L")}Z"/><path class="m-thread" stroke-width="${f((s.kind === "ball" ? 2.4 : 1.6) * k)}" d="${tops.join("")}"/>`;
}
/** chiocciola con la flangia: con le sfere in vista, o con il filetto in sezione */
function nutBox(s: MScrew, at: number, y: number, k: number): string {
  const inside = s.kind === "ball" ? [-5, 0, 5].map((x) => `<circle class="m-ball" cx="${f(at + x * k)}" cy="${f(y)}" r="${f(1.9 * k)}"/>`).join("") : `<path stroke-width="${f(k)}" d="${[-6, -2, 2].map((x) => `M${f(at + x * k)} ${f(y + 5 * k)}l${f(4 * k)} ${f(-10 * k)}`).join("")}"/>`;
  return `<rect class="m-carriage" stroke-width="${f(1.4 * k)}" x="${f(at - 9 * k)}" y="${f(y - 8 * k)}" width="${f(18 * k)}" height="${f(16 * k)}"/><rect class="m-bearing" x="${f(at - 12 * k)}" y="${f(y - 10 * k)}" width="${f(3 * k)}" height="${f(19 * k)}"/>${inside}`;
}
/** ruota dentata del riduttore a vite senza fine */
function wormWheel(x: number, y: number, k: number): string {
  return `<circle class="m-carriage" stroke-width="${f(1.4 * k)}" cx="${f(x)}" cy="${f(y)}" r="${f(6.5 * k)}"/><circle class="m-teeth" fill="none" stroke-width="${f(2.4 * k)}" stroke-dasharray="${f((Math.PI * 1.35) * k / 1.5)} ${f((Math.PI * 1.35) * k / 1.5)}" cx="${f(x)}" cy="${f(y)}" r="${f(7.6 * k)}"/><circle class="m-ball" cx="${f(x)}" cy="${f(y)}" r="${f(1.6 * k)}"/>`;
}

export function drawMechanism(doc: MechDoc, pos: (id: string) => Pt, o: RenderOptions): string {
  const { k } = o, sel = o.sel ?? new Set<string>();
  const out: string[] = [];
  /** in primo piano, sopra elementi e scritte: le traiettorie, poi i punti che le percorrono e le loro velocità */
  const front: string[] = [];
  for (const t of o.traces ?? []) front.push(`<path class="m-trace" stroke="${t.color}" stroke-width="${f(1.8 * k)}"${t.dashed ? ` stroke-dasharray="${f(5 * k)} ${f(4 * k)}"` : ""} d="${pathOf(t.points, t.closed)}"/>`);
  // un elemento scelto o con un errore tiene il colore che lo segnala
  const tintOf = (id: string) => (sel.has(id) || o.bad?.has(id) ? [] : o.tints?.get(id) ?? []);
  const striped = (c: string[], w: number, d: string, fill = false) => stripes(c, w, d, k, fill);
  const wash = (body: string) => (body ? `<g class="m-tint" opacity="0.4">${body}</g>` : "");
  const shown = <T extends { id: string }>(list: T[]) => (o.show ? list.filter((e) => o.show!.has(e.id)) : list);

  const tags: { text: string; cls: string; at: Pt[] }[] = [];
  /** sigla di un elemento; `at` sono i posti possibili, dal preferito */
  const tag = (text: string, cls: string, at: Pt[]) => { if (o.tags ?? o.names !== false) tags.push({ text, cls, at }); };
  // le camme stanno sotto a tutto: il profilo è un corpo rigido che gira con il suo segno
  const rollers = new Set(doc.cams.map((c) => c.point)), marks = camMarks(doc);
  for (const c of shown(doc.cams)) {
    const m = camMotion(doc, c), O = pos(c.pivot), hurt = o.bad?.has(c.id) ? " bad" : "", on = sel.has(c.id), tint = tintOf(c.id);
    if (!m || !(m.base > 0)) continue;
    // un pezzo può essere scavato: gola e nervatura sono comprese tra i suoi contorni
    const turn = m.linear ? 0 : turnOf(doc, c, m, pos), base = !m.linear ? `<circle class="m-base" stroke-width="${f(1.2 * k)}" stroke-dasharray="${f(6 * k)} ${f(4 * k)}" r="${f(m.base)}"/>` : "";
    out.push(`<g class="m-cam${on ? " sel" : ""}${hurt}" transform="translate(${f(O.x)} ${f(-O.y)}) rotate(${f((-turn * 180) / Math.PI)})">` +
      `${camShape(c, m, 1).solids.map((loops, i, all) => `<path class="m-disc${i < all.length - 1 ? " back" : ""}" fill-rule="evenodd" stroke-width="${f(1.8 * k)}"${paint(tint[0])} d="${loops.map((l) => pathOf(l, true)).join("")}"/>${tint.length ? `<path class="m-tint" opacity="0.4" fill="${tint[0]}" fill-rule="evenodd" d="${loops.map((l) => pathOf(l, true)).join("")}"/>${striped(tint, 2.4 * k, loops.map((l) => pathOf(l, true)).join(""))}` : ""}`).join("")}${on ? base : ""}</g>`);
  }
  // più camme sullo stesso albero si coprono: di quelle sotto si vede il contorno tratteggiato
  shown(doc.cams).forEach((c, i, all) => {
    const m = all.slice(i + 1).some((x) => x.pivot === c.pivot) ? camMotion(doc, c) : null;
    if (!m || m.linear || !(m.base > 0)) return;
    const place = camPlace(doc, c, m, pos);
    for (const cut of camShape(c, m, 1).cuts) out.push(`<path class="m-under" stroke-width="${f(1.2 * k)}" stroke-dasharray="${f(5 * k)} ${f(4 * k)}" d="${pathOf(cut.points.map(place), cut.closed)}"/>`);
  });
  // sopra tutti i dischi, così una camma non copre il percorso del rullo di un'altra
  if (o.pitch) for (const c of shown(doc.cams)) {
    const m = camMotion(doc, c);
    if (!m || !(m.base > 0)) continue;
    const place = camPlace(doc, c, m, pos);
    // il secondo rullo ha colore e tratto suoi: si riconoscono anche senza distinguere i colori
    camPitch(c, m, 1).forEach((p, i) => out.push(`<path class="m-pitch m-cam-pitch${i ? " second" : ""}${sel.has(c.id) ? " sel" : ""}" stroke-width="${f(1.3 * k)}" stroke-dasharray="${[10, 3, 2, 3, ...(i ? [2, 3] : [])].map((v) => f(v * k)).join(" ")}" d="${pathOf(p.points.map(place), p.closed)}"/>`));
  }
  for (const b of shown(doc.belts)) out.push(drawBelt(doc, b, pos, k, sel.has(b.id), !!o.bad?.has(b.id), o.turn, tintOf(b.id)));
  for (const g of shown(doc.guides)) if (g.on.type === "ground" && rollers.has(g.point)) {
    // la guida del rullo cade sulla camma: se ne segna solo l'asse
    const p = pointOf(doc, g.point)!, [lo, hi] = o.travel?.get(g.point) ?? [0, 0], th = (g.on.angle * Math.PI) / 180, on = (t: number): Pt => ({ x: p.x + t * Math.cos(th), y: p.y + t * Math.sin(th) });
    out.push(`<path class="m-hatch" stroke-width="${f(k)}" stroke-dasharray="${f(10 * k)} ${f(3 * k)} ${f(2 * k)} ${f(3 * k)}" d="${pathOf([on(lo - 30 * k), on(hi + 30 * k)], false)}"/>`);
  } else if (g.on.type === "ground") {
    const p0 = pointOf(doc, g.point)!, [t0, t1] = o.travel?.get(g.point) ?? [0, 0];
    // la guida arriva sempre almeno fino al corsoio
    const q = pos(g.point), th = (g.on.angle * Math.PI) / 180, at = (q.x - p0.x) * Math.cos(th) + (q.y - p0.y) * Math.sin(th), lo = Math.min(t0, at), hi = Math.max(t1, at);
    out.push(`<g transform="translate(${f(p0.x)} ${f(-p0.y)}) rotate(${f(-g.on.angle)})">${hatched(lo - 26 * k, hi + 26 * k, 9 * k, k)}</g>`);
  }

  const ends = slotEnds(doc);
  const pathIn = (s: MechDoc["slots"][number]) => slotPath(pos(s.a), pos(s.b), s.c ? pos(s.c) : undefined);
  // i corpi grandi sotto, le aste sopra
  // una parte con il contorno è larga e starebbe sopra a tutto: va per prima
  const contours = new Map(o.outlines === false ? [] : shown(doc.links).flatMap((l) => { const c = contourOf(doc, l); return c ? [[l.id, c] as const] : []; }));
  const part = (l: MLink) => (contours.has(l.id) ? 1 : 0);
  for (const l of [...shown(doc.links)].sort((a, b) => part(b) - part(a) || b.points.length - a.points.length)) {
    if (isCamBody(doc, l)) continue;
    const d = pathOf(hull(l.points.map(pos)), l.points.length > 2);
    const bad = o.bad?.has(l.id) ? " m-bad" : "", tint = tintOf(l.id);
    // attorno a un'asola il corpo si allarga: prima tutti i contorni, poi i pieni, poi i vuoti
    const cuts = doc.slots.filter((x) => x.link === l.id).map((x) => ({ x, d: slotLine(pathIn(x)) }));
    const stroke = (cls: string, w: number, path: string, color?: string) => `<path class="${cls}" stroke-width="${f(w)}"${paint(color)} d="${path}"/>`;
    // il contorno nel colore del livello, il pieno appena tinto
    const own = part(l) ? partSvg(l, contours.get(l.id)!, pos, k, bad, tint[0]) : null;
    let s = own ?? (stroke(`m-edge${bad}`, 13 * k, d, tint[0]) + striped(tint.slice(0, tint.length > 1 ? undefined : 0), 13 * k, d) + cuts.map((c) => stroke(`m-edge${bad}`, c.x.width + 13 * k, c.d, tint[0])).join("") +
      stroke("m-body", 10.6 * k, d) + cuts.map((c) => stroke("m-body", c.x.width + 10.6 * k, c.d)).join("") +
      wash(striped(tint, 10.6 * k, d, l.points.length > 2) + cuts.map((c) => striped(tint.slice(0, 1), c.x.width + 10.6 * k, c.d)).join("")));
    s +=
      cuts.map((c) => stroke(`m-edge m-cut${sel.has(c.x.id) ? " sel" : ""}${o.bad?.has(c.x.id) ? " m-bad" : ""}`, c.x.width + 1.2 * k, c.d) + stroke("m-slot", Math.max(0.1 * k, c.x.width - 1.2 * k), c.d)).join("");
    for (const g of shown(doc.guides)) if (g.on.type === "link" && g.on.link === l.id) {
      const [A, B, P] = [g.on.a, g.on.b, g.point].map(pos) as [Pt, Pt, Pt], L = Math.hypot(B.x - A.x, B.y - A.y) || 1, ux = (B.x - A.x) / L, uy = (B.y - A.y) / L;
      // la guida passa per il corsoio e copre la sua corsa: fuori dal corpo ha un contorno proprio
      const u = (P.x - A.x) * ux + (P.y - A.y) * uy, h = (P.y - A.y) * ux - (P.x - A.x) * uy, [t0, t1] = o.travel?.get(g.point) ?? [u, u];
      const lo = Math.min(0, u, t0), hi = Math.max(L, u, t1), on = (t: number): Pt => ({ x: A.x + t * ux - h * uy, y: A.y + t * uy + h * ux });
      const rail = pathOf([on(lo), on(hi)], false);
      if (lo < -0.01 * k || hi > L + 0.01 * k || Math.abs(h) > 0.01 * k) s += stroke(`m-edge${bad}`, 7.4 * k, rail, tint[0]);
      s += stroke("m-slot", 5 * k, rail);
    }
    out.push(`<g class="m-link${sel.has(l.id) ? " sel" : ""}">${s}</g>`);
  }

  for (const c of shown(doc.cylinders)) {
    const a = pos(c.a), b = pos(c.b), L = Math.hypot(b.x - a.x, b.y - a.y);
    const p = pointOf(doc, c.a)!, q = pointOf(doc, c.b)!, L0 = Math.hypot(q.x - p.x, q.y - p.y);
    const closed = c.from === "in" ? L0 : L0 - c.stroke, ear = Math.min(12 * k, closed * 0.1), end = Math.max(ear * 2, closed - ear * 1.6);
    // lo stantuffo percorre la camicia in proporzione alla corsa
    const x = ear + 3 * k + Math.max(0, Math.min(1, (L - closed) / (c.stroke || 1))) * Math.max(0, end - ear - 6 * k), h = 9 * k;
    const w = f(1.6 * k), tint = tintOf(c.id), ink = paint(tint[0]), turn = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
    out.push(`<g class="m-cyl${sel.has(c.id) ? " sel" : ""}${o.bad?.has(c.id) ? " bad" : ""}" transform="translate(${f(a.x)} ${f(-a.y)}) rotate(${f(turn)})">` +
      `<path class="m-edge" stroke-width="${f(4 * k)}"${ink} d="M0 0H${f(ear)}"/>` +
      `<rect class="m-barrel" stroke-width="${w}"${ink} x="${f(ear)}" y="${f(-h)}" width="${f(end - ear)}" height="${f(2 * h)}"/>` + wash(striped(tint, 2 * h - 1.6 * k, `M${f(ear + 0.8 * k)} 0H${f(end - 0.8 * k)}`).replace('stroke-linecap="round"', 'stroke-linecap="butt"')) +
      `<path class="m-edge" stroke-width="${f(5.6 * k)}"${ink} d="M${f(x)} 0H${f(L)}"/><path class="m-rod" stroke-width="${f(2.8 * k)}" d="M${f(x)} 0H${f(L)}"/>` +
      `<path class="m-edge" stroke-width="${f(4 * k)}" stroke-linecap="butt"${ink} d="M${f(x)} ${f(-h)}V${f(h)}"/>` +
      // un asse elettrico ha il motore di fianco alla camicia
      `${c.axis?.screw ? threads(c.axis.screw, ear + 2 * k, Math.max(ear + 2 * k, end - 2 * k), x, 0, 5 * k, k) : ""}${c.axis ? driveBox(ear, -h - MOTOR.h * k, k, turn, end - ear) : ""}</g>`);
    const m = (ear + end) / 2 / (L || 1), ux = -(b.y - a.y) / (L || 1), uy = (b.x - a.x) / (L || 1), up = uy < 0 ? -1 : 1, away = (c.axis ? 32 : 21) * k;
    tag(c.name, "elem", [{ x: a.x + (b.x - a.x) * m + ux * up * away, y: a.y + (b.y - a.y) * m + uy * up * away }]);
  }
  for (const r of shown(doc.springs)) {
    const a = pos(r.a), b = pos(r.b), L = Math.hypot(b.x - a.x, b.y - a.y) || 1, turn = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
    const h = 9 * k, ear = Math.min(15 * k, L * 0.18), S = springForce(r, L), state = springState(r, L), slack = state === "slack", past = state === "short" || state === "long", w = f(1.8 * k), tint = tintOf(r.id)[0];
    let d = "";
    if (r.type === "damp") {
      // cilindro aperto con lo stantuffo sullo stelo, come nei simboli dei freni
      const body = gasBody(r, L, ear), head = Math.max(ear * 0.9, Math.min(body - 2 * k, body - (r.l1 - L < r.c ? r.c - (r.l1 - L) : 0) * 0.9));
      d = `<path class="m-coil-back" stroke-width="${f(6 * k)}" d="M0 0H${f(L)}"/><path class="m-coil" stroke-width="${f(2.2 * k)}" d="M0 0H${f(ear * 0.6)}M${f(body)} ${f(-7 * k)}H${f(ear * 0.6)}V${f(7 * k)}H${f(body)}M${f(head)} 0H${f(L)}"/><path class="m-coil" stroke-width="${f(3 * k)}" d="M${f(head)} ${f(-5 * k)}V${f(5 * k)}"/>`;
    } else if (r.type === "gas") {
      // stelo dentro il corpo: il corpo resta lungo uguale
      const body = gasBody(r, L, ear);
      d = `<path class="m-coil" stroke-width="${f(3 * k)}" d="M${f(body)} 0H${f(L)}"/><rect class="m-barrel" stroke-width="${w}" x="${f(ear * 0.6)}" y="${f(-7 * k)}" width="${f(Math.max(1, body - ear * 0.6))}" height="${f(14 * k)}" rx="${f(3 * k)}"/><path class="m-coil" stroke-width="${w}" d="M0 0H${f(ear * 0.6)}"/>`;
    } else {
      const n = 8, s = (L - 2 * ear) / n;
      let p = `M0 0H${f(ear)}`;
      for (let i = 0; i < n; i++) p += `L${f(ear + (i + 0.25) * s)} ${f(-h)}L${f(ear + (i + 0.75) * s)} ${f(h)}`;
      p += `L${f(L - ear)} 0H${f(L)}`;
      d = `<path class="m-coil-back" stroke-width="${f(6 * k)}" d="${p}"/><path class="m-coil" stroke-width="${f(2.2 * k)}" d="${p}"/>` + (r.type === "push" ? `<path class="m-coil" stroke-width="${f(2.6 * k)}" d="M${f(ear * 0.8)} ${f(-h * 1.15)}V${f(h * 1.15)}M${f(L - ear * 0.8)} ${f(-h * 1.15)}V${f(h * 1.15)}"/>` : "");
    }
    out.push(`<g class="m-spring${sel.has(r.id) ? " sel" : ""}${past ? " bad" : slack ? " slack" : ""}"${tint ? ` style="--spring:${tint}"` : ""} transform="translate(${f(a.x)} ${f(-a.y)}) rotate(${f(turn)})">${d}</g>`);
    let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    if (nx < 0) { nx = -nx; ny = -ny; }
    if (o.names !== false) out.push(`<text class="m-name m-spring-name" x="${f((a.x + b.x) / 2 + nx * 17 * k)}" y="${f(-((a.y + b.y) / 2 + ny * 17 * k) + 4 * k)}" font-size="${f(12.5 * k)}" stroke-width="${f(3.5 * k)}">${esc(r.name)}${r.type === "damp" && state === "ok" ? "" : ` · ${state === "long" ? "oltre L1" : state === "short" ? (hasRod(r) ? "a fine corsa" : "a pacco") : slack ? "scarica" : `${fmt(Math.abs(S), Math.abs(S) < 100 ? 1 : 0)} N`}`}</text>`);
  }
  for (const t of shown(doc.torsions)) {
    const q = pos(t.at), bend = o.bend?.(t.id) ?? deflection(doc, t, pos), g = arms(doc, t, pos, bend), state = torsionState(t, bend), tint = tintOf(t.id)[0];
    const xy = (deg: number, r: number) => `${f(r * k * Math.cos((deg * Math.PI) / 180))} ${f(-r * k * Math.sin((deg * Math.PI) / 180))}`, turns = coil(t, g, 48, 26, 20), d = `M${turns.map((p) => xy(p.deg, p.r)).join("L")}`;
    const [cx, cy] = xy(g.a, 48).split(" ");
    out.push(`<g class="m-spring${sel.has(t.id) ? " sel" : ""}${state === "over" ? " bad" : state === "slack" ? " slack" : ""}"${tint ? ` style="--spring:${tint}"` : ""} transform="translate(${f(q.x)} ${f(-q.y)})"><path class="m-coil-back" stroke-width="${f(5.4 * k)}" d="${d}"/><path class="m-coil" stroke-width="${f(2 * k)}" d="${d}"/><circle class="m-coil m-peg" stroke-width="${f(2 * k)}" cx="${cx}" cy="${cy}" r="${f(3.2 * k)}"/></g>`);
    if (o.names === false) continue;
    // il nome sta dalla parte opposta ai bracci
    const a = (g.a * Math.PI) / 180, b = (g.b * Math.PI) / 180, x = Math.cos(a) + Math.cos(b), y = Math.sin(a) + Math.sin(b), n = Math.hypot(x, y), ux = n > 0.2 ? -x / n : -Math.sin(b), uy = n > 0.2 ? -y / n : Math.cos(b);
    out.push(`<text class="m-name m-spring-name" text-anchor="${ux > 0.35 ? "start" : ux < -0.35 ? "end" : "middle"}" x="${f(q.x + ux * 34 * k)}" y="${f(-(q.y + uy * 40 * k) + 4 * k)}" font-size="${f(12.5 * k)}" stroke-width="${f(3.5 * k)}">${esc(t.name)} · ${state === "slack" ? "scarica" : state === "over" ? "oltre αmax" : `${fmt(torsionTorque(t, bend), 0)} N·mm`}</text>`);
  }
  for (const c of shown(doc.cams)) {
    const m = camMotion(doc, c), on = sel.has(c.id) ? " sel" : "";
    if (!m) continue;
    const shape = followerShape(doc, c, m, pos), bar = (p: Pt[], w: number) => { const d = pathOf(p, false); return `<path class="m-edge" stroke-width="${f(w * k)}"${paint(tintOf(c.id)[0])} d="${d}"/><path class="m-body" stroke-width="${f((w - 2.4) * k)}" d="${d}"/>`; };
    if (shape.arms.length) out.push(`<g class="m-link m-follower${on}">${shape.arms.map((p) => bar(p, 6)).join("")}</g>`);
    shape.rollers.forEach((r, i) => { if (r.r > 0) out.push(`<circle class="m-roller${i ? " second" : ""}${on}" stroke-width="${f(1.6 * k)}" cx="${f(r.x)}" cy="${f(-r.y)}" r="${f(r.r)}"/>`); });
    if (shape.rollers[1]) out.push(`<circle class="m-pin" stroke-width="${f(1.4 * k)}" cx="${f(shape.rollers[1].x)}" cy="${f(-shape.rollers[1].y)}" r="${f(3 * k)}"/>`);
  }
  for (const g of shown(doc.guides)) {
    if (rollers.has(g.point)) continue;
    const p = pos(g.point);
    if (g.on.type === "slot") {
      out.push(`<circle class="m-block" stroke-width="${f(1.4 * k)}" cx="${f(p.x)}" cy="${f(-p.y)}" r="${f(Math.max(4.2 * k, slotOf(doc, g.on.slot)!.width / 2 - 1.4 * k))}"/>`);
      continue;
    }
    let deg = 0;
    if (g.on.type === "ground") deg = g.on.angle;
    else { const a = pos(g.on.a), b = pos(g.on.b); deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; }
    const h = g.on.type === "ground" ? 9 : 5.5, w = g.on.type === "ground" ? 15 : 9;
    out.push(`<rect class="m-block" stroke-width="${f(1.4 * k)}" x="${f(-w * k)}" y="${f(-h * k)}" width="${f(2 * w * k)}" height="${f(2 * h * k)}" rx="${f(1.5 * k)}" transform="translate(${f(p.x)} ${f(-p.y)}) rotate(${f(-deg)})"/>`);
  }
  for (const p of shown(doc.points)) {
    const q = pos(p.id);
    if (p.kind === "ground" && o.frames !== false) {
      out.push(`<g transform="translate(${f(q.x)} ${f(-q.y)})"><path class="m-block" stroke-linejoin="round" stroke-width="${f(1.4 * k)}" d="M0 0L${f(-9 * k)} ${f(15 * k)}H${f(9 * k)}Z"/>${hatched(-14 * k, 14 * k, 15 * k, k)}${p.locked ? `<path class="m-block" stroke-linejoin="round" stroke-width="${f(1.5 * k)}" d="M${f(18 * k)} ${f(5 * k)}h${f(10 * k)}M${f(20 * k)} ${f(5 * k)}v${f(-9 * k)}h${f(6 * k)}v${f(9 * k)}M${f(23 * k)} ${f(5 * k)}v${f(9 * k)}"/>` : ""}</g>`);
    }
  }
  // attuatore su guida: il motore a un capo, la vite lungo la corsa e il carrello
  for (const s of shown(doc.slides)) {
    const on = guideOf(doc, s.point)!.on, a = on.type === "ground" ? on.angle : 0, p0 = pointOf(doc, s.point)!, th = (a * Math.PI) / 180, q = pos(s.point), [t0, t1] = o.travel?.get(s.point) ?? [0, 0];
    const at = (q.x - p0.x) * Math.cos(th) + (q.y - p0.y) * Math.sin(th), lo = Math.min(t0, at) - 34 * k, hi = Math.max(t1, at) + 26 * k;
    const real = s.axis.screw, head = `<g class="m-axis${sel.has(s.point) ? " sel" : ""}" transform="translate(${f(p0.x)} ${f(-p0.y)}) rotate(${f(-a)})">`;
    if (real) {
      // il riduttore a vite senza fine sta tra il motore e la vite: una ruota dentata
      const gear = real.gear === "worm" ? 18 * k : 0;
      out.push(`${head}${threads(real, lo, hi, at, -17 * k, 5.5 * k, k)}${[lo, ...(real.ends === "free" ? [] : [hi])].map((x) => `<rect class="m-bearing" x="${f(x - 2.5 * k)}" y="${f(-26 * k)}" width="${f(5 * k)}" height="${f(17 * k)}"/>`).join("")}` +
        `${gear ? wormWheel(lo - 2.5 * k - gear / 2, -17 * k, k) : ""}${driveBox(lo - 2.5 * k - gear - MOTOR.w * k, (-17 - MOTOR.h / 2) * k, k, -a)}${nutBox(real, at, -17 * k, k)}</g>`);
    } else out.push(`${head}<path stroke-width="${f(k)}" d="M${f(lo)} ${f(-14.5 * k)}H${f(hi)}M${f(lo)} ${f(-19.5 * k)}H${f(hi)}"/>` +
      `${driveBox(lo - MOTOR.w * k, (-17 - MOTOR.h / 2) * k, k, -a)}<rect class="m-carriage" stroke-width="${f(1.4 * k)}" x="${f(at - 8 * k)}" y="${f(-22 * k)}" width="${f(16 * k)}" height="${f(13 * k)}"/></g>`);
    tag(s.name, "elem", [{ x: p0.x + (lo - 8 * k) * Math.cos(th) - 34 * k * Math.sin(th), y: p0.y + (lo - 8 * k) * Math.sin(th) + 34 * k * Math.cos(th) }]);
  }
  // movimenti voluti: le posizioni da raggiungere, unite dalla corsa
  if (o.motions) for (const m of shown(doc.motions)) {
    const stops = [0, ...m.law.map((s) => s.to)], lo = Math.min(...stops), hi = Math.max(...stops), cls = `m-want${isDriving(m) ? "" : " off"}`;
    if (m.on.type === "path") {
      const p = pointOf(doc, m.on.point)!, T = lawTime(m.law), law = targetLaw(m), at = (t: number): Pt => ({ x: p.x + law[0]!(t).s, y: p.y + law[1]!(t).s });
      const way = m.route ? routeWay(m.route).map((q) => ({ x: p.x + q.x, y: p.y + q.y })) : m.smooth ? Array.from({ length: 181 }, (_, i) => at((i / 180) * T)) : [p, ...m.law.flatMap((s, i): Pt[] => (roams(m.law, i, "time") ? Array.from({ length: 24 }, (_, k) => ({ x: p.x + stretch(m.law, i, (k + 1) / 24, "to", "time")[0], y: p.y + stretch(m.law, i, (k + 1) / 24, "y", "time")[0] })) : [{ x: p.x + s.to, y: p.y + (s.y ?? 0) }]))];
      out.push(`<g class="${cls}"><path stroke-width="${f(1.8 * k)}" stroke-dasharray="${f(6 * k)} ${f(4 * k)}" d="${pathOf(way, false)}"/>${(m.route ? m.route.points.map((q) => ({ to: q.x, y: q.y })) : m.law).map((s) => `<circle class="stop" cx="${f(p.x + s.to)}" cy="${f(-p.y - (s.y ?? 0))}" r="${f(3.5 * k)}" stroke-width="${f(1.8 * k)}"/>`).join("")}</g>`);
    } else if (m.on.type === "slide") {
      const p = pointOf(doc, m.on.point)!, on = guideOf(doc, m.on.point)!.on, a = on.type === "ground" ? on.angle : 0;
      out.push(`<g class="${cls}" transform="translate(${f(p.x)} ${f(-p.y)}) rotate(${f(-a)})"><path stroke-width="${f(1.8 * k)}" d="M${f(lo)} ${f(26 * k)}H${f(hi)}${stops.map((x) => `M${f(x)} ${f(21 * k)}V${f(31 * k)}`).join("")}"/></g>`);
    } else {
      const O = pointOf(doc, m.on.pivot)!, far = corePoints(doc, linkOf(doc, m.on.link)!).map((id) => pointOf(doc, id)!).reduce((a, b) => (Math.hypot(b.x - O.x, b.y - O.y) > Math.hypot(a.x - O.x, a.y - O.y) + 1e-9 ? b : a), O);
      const R = Math.hypot(far.x - O.x, far.y - O.y) + 14 * k, a0 = Math.atan2(far.y - O.y, far.x - O.x), span = Math.min(hi - lo, 360), on = (deg: number, r = R): Pt => ({ x: O.x + r * Math.cos(a0 + (deg * Math.PI) / 180), y: O.y + r * Math.sin(a0 + (deg * Math.PI) / 180) }), n = Math.max(2, Math.ceil(span / 4));
      out.push(`<g class="${cls}"><path stroke-width="${f(1.8 * k)}" d="${pathOf(Array.from({ length: n + 1 }, (_, i) => on(lo + (span * i) / n)), false)}${stops.map((x) => pathOf([on(x, R - 5 * k), on(x, R + 5 * k)], false)).join("")}"/></g>`);
    }
  }
  // motori e alberi trascinati: l'arco sta sopra la cerniera, così non copre il telaio
  const arcs = new Set<string>();
  for (const m of shown(doc.motors)) {
    const q = pos(m.pivot), first = m.law ? m.law.find((x) => x.to)?.to ?? 1 : m.swing ? m.swing.angle : m.rpm, ccw = first >= 0 ? 1 : -1, key = `${f(q.x)} ${f(q.y)} ${!!m.belt} ${ccw}`;
    if (arcs.has(key)) continue;
    arcs.add(key);
    const r = m.belt ? 19 : 21, x = Math.cos(0.18) * r, y = Math.sin(0.18) * r, tip = (s: number) => `<path class="m-motor-tip" d="M${f(s * (x + 5.2))} ${f(y - 3.4)}L${f(s * (x - 5.2))} ${f(y - 3.4)}L${f(s * x)} ${f(y + 5)}Z"/>`;
    // avanti e indietro: una freccia per capo; a posizioni: anche le tacche
    const ticks = m.law && !m.belt ? [-1, 0, 1].map((n) => { const t = -Math.PI / 2 + n * 0.6, c = Math.cos(t), s = Math.sin(t); return `M${f(c * (r - 4))} ${f(s * (r - 4))}L${f(c * (r + 4))} ${f(s * (r + 4))}`; }).join("") : "";
    out.push(`<g${m.belt ? ' class="m-driven"' : ""} transform="translate(${f(q.x)} ${f(-q.y)}) scale(${f(k * ccw)} ${f(k)})"><path class="m-motor" stroke-width="${m.belt ? 1.4 : 2.6}" d="M${f(x)} ${f(y)}A${r} ${r} 0 0 0 ${f(-x)} ${f(y)}${ticks}"/>${tip(-1)}${m.swing || m.law ? tip(1) : ""}</g>`);
  }
  // perno pieno per un albero con moto, bianco per uno folle: insieme sullo stesso centro fanno un anello bianco attorno al perno pieno.
  // Ha un nome e una tacca verso ogni elemento calettato l'albero che porta più di un'asta sola; il nome serve anche quando il supporto ne porta altri
  const stack = shown(doc.shafts).filter((s) => !isRoller(doc, s.id)).map((s) => { const on = linksOn(doc, s.id), live = !isLoose(doc, s.id); return { s, on, live, full: on.length !== 1 || live || doc.cams.some((c) => c.link === on[0]!.id) }; });
  const axles = stack.filter((a) => a.full || stack.some((b) => b !== a && b.s.at === a.s.at));
  const hubs = new Set(stack.filter((a) => a.live).map((a) => a.s.at)), ringed = new Set<string>(), chosen = new Set<string>();
  for (const { s, on, live, full } of axles) {
    const at = s.at, q = pos(at);
    if (!live && hubs.has(at) && !ringed.has(at)) { ringed.add(at); out.push(`<circle class="m-ring" cx="${f(q.x)}" cy="${f(-q.y)}" r="${f(9 * k)}" stroke-width="${f(1.4 * k)}"/>`); }
    if (sel.has(s.id)) chosen.add(at);
    if (full) for (const l of on) {
      const far = pos(l.points.find((p) => p !== at)!), L = Math.hypot(far.x - q.x, far.y - q.y) || 1;
      out.push(`<path class="m-key" stroke-width="${f(4.4 * k)}" d="M${f(q.x)} ${f(-q.y)}l${f(((far.x - q.x) / L) * 14 * k)} ${f((-(far.y - q.y) / L) * 14 * k)}"/>`);
    }
  }
  for (const p of shown(doc.points)) {
    const q = pos(p.id), color = o.colors?.get(p.id);
    if (hubs.has(p.id)) { out.push(`<circle class="m-shaft${sel.has(p.id) || chosen.has(p.id) ? " sel" : ""}${o.bad?.has(p.id) ? " m-bad" : ""}" cx="${f(q.x)}" cy="${f(-q.y)}" r="${f(5.4 * k)}" stroke-width="${f(1.4 * k)}"/>`); continue; }
    // la tacca dell'albero dice già com'è girata la camma
    if (marks.has(p.id) && !sel.has(p.id)) continue;
    if (marks.has(p.id) || (ends.has(p.id) && !color && linksAt(doc, p.id).length < 2)) {
      out.push(`<path class="m-mark${sel.has(p.id) ? " sel" : ""}" stroke-width="${f(1.4 * k)}" d="M${f(q.x - 4 * k)} ${f(-q.y)}h${f(8 * k)}M${f(q.x)} ${f(-q.y - 4 * k)}v${f(8 * k)}"/>`);
      continue;
    }
    const tracer = color && p.kind !== "ground" && !guideOf(doc, p.id) && linksAt(doc, p.id).length + doc.cylinders.filter((c) => c.a === p.id || c.b === p.id).length < 2;
    (color && p.kind !== "ground" ? front : out).push(`<circle class="m-pin${sel.has(p.id) || chosen.has(p.id) ? " sel" : ""}${o.bad?.has(p.id) ? " m-bad" : ""}" cx="${f(q.x)}" cy="${f(-q.y)}" r="${f(4.2 * k)}" stroke-width="${f(1.6 * k)}"${tracer && !sel.has(p.id) ? ` style="fill:${color}"` : paint(tintOf(p.id)[0])}/>`);
  }
  if (o.loads) for (const l of doc.loads) if (!o.show || o.show.has(l.point)) {
    const q = pos(l.point), F = Math.hypot(l.fx, l.fy);
    if (F) {
      // la punta tocca il punto: la forza «spinge» sul perno
      const ux = l.fx / F, uy = -l.fy / F, x = q.x - ux * 8 * k, y = -q.y - uy * 8 * k;
      out.push(`<path class="m-force" stroke-width="${f(2.4 * k)}" d="M${f(x - ux * 44 * k)} ${f(y - uy * 44 * k)}L${f(x - ux * 8 * k)} ${f(y - uy * 8 * k)}"/><path class="m-force-tip" d="M${f(x)} ${f(y)}L${f(x - ux * 10 * k - uy * 5 * k)} ${f(y - uy * 10 * k + ux * 5 * k)}L${f(x - ux * 10 * k + uy * 5 * k)} ${f(y - uy * 10 * k - ux * 5 * k)}Z"/>` +
        `<text class="m-load" x="${f(x - ux * 52 * k + 4 * k)}" y="${f(y - uy * 52 * k + 4 * k)}" font-size="${f(12 * k)}" stroke-width="${f(3 * k)}">${fmt(F, F % 1 ? 1 : 0)} N</text>`);
    }
    if (l.mass) out.push(`<text class="m-load" x="${f(q.x + 9 * k)}" y="${f(-q.y + 17 * k)}" font-size="${f(12 * k)}" stroke-width="${f(3 * k)}">${fmt(l.mass, l.mass % 1 ? 2 : 0)} kg</text>`);
  }
  for (const v of o.vectors ?? []) {
    const len = Math.hypot(v.v.x, v.v.y);
    if (len < 4 * k) continue;
    const ux = v.v.x / len, uy = -v.v.y / len, x = v.at.x + v.v.x, y = -v.at.y - v.v.y, s = 7 * k;
    front.push(`<path class="m-vec" stroke="${v.color}" stroke-width="${f(2 * k)}" d="M${f(v.at.x)} ${f(-v.at.y)}L${f(x)} ${f(y)}"/><path fill="${v.color}" d="M${f(x + ux * s)} ${f(y + uy * s)}L${f(x - uy * s * 0.5)} ${f(y + ux * s * 0.5)}L${f(x + uy * s * 0.5)} ${f(y - ux * s * 0.5)}Z"/>`);
  }
  if (o.lengths) for (const l of shown(doc.links)) if (!isCamBody(doc, l) && corePoints(doc, l).length === 2) {
    const [a, b] = corePoints(doc, l).map(pos) as [Pt, Pt], L = Math.hypot(a.x - b.x, a.y - b.y), { x, y } = lengthSpot(doc, l, pos, k);
    out.push(`<text class="m-len" x="${f(x)}" y="${f(-y + 4 * k)}" font-size="${f(11.5 * k)}" stroke-width="${f(3 * k)}">${fmt(L, 1)}</text>`);
  }
  const barred = [...shown(doc.links).filter((l) => isDefined(doc, l.id)).map((l) => ({ id: l.id, ends: corePoints(doc, l) })), ...shown(doc.cylinders).filter((c) => c.length !== undefined).map((c) => ({ id: c.id, ends: [c.a, c.b] }))];
  if (o.locks) for (const l of barred) {
    // sul lato opposto a quello della quota
    const [a, b] = l.ends.map(pos) as [Pt, Pt], L = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const wide = Math.max(0, ...doc.slots.filter((x) => x.link === l.id).map((x) => x.width / 2)), d = wide + 17 * k;
    out.push(`<g class="m-lock" transform="translate(${f((a.x + b.x) / 2 - nx * d)} ${f(-((a.y + b.y) / 2 - ny * d))}) scale(${f(k)})"><rect x="-4.5" y="-1.5" width="9" height="7" rx="1"/><path d="M-2.8 -1.5V-4A2.8 2.8 0 0 1 2.8 -4V-1.5"/></g>`);
  }
  // il nome di un attacco va a sinistra se a destra c'è il motore del suo attuatore. Si guarda il disegno fermo, come per le sigle
  const leftName = new Set(shown(doc.cylinders).filter((c) => {
    if (!c.axis) return false;
    const a = pointOf(doc, c.a)!, b = pointOf(doc, c.b)!, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, u = Math.min(12 * k, L * 0.1) + (MOTOR.w / 2) * k, v = (9 + MOTOR.h / 2) * k;
    return Math.abs(ux * u - uy * v - 14 * k) < 17 * k && Math.abs(uy * u + ux * v - 13 * k) < 16 * k;
  }).map((c) => c.a));
  const stacked = new Map<string, number>();
  if (o.names !== false) for (const p of shown(doc.points)) {
    if (marks.has(p.id) && !sel.has(p.id)) continue;
    if (ends.has(p.id) && !sel.has(p.id) && !doc.slots.some((s) => sel.has(s.id) && (s.a === p.id || s.b === p.id))) continue;
    // due punti scollegati ma ancora sovrapposti: i nomi vanno uno sopra l'altro
    const q = pos(p.id), key = `${f(q.x)} ${f(q.y)}`, over = stacked.get(key) ?? 0;
    stacked.set(key, over + 1);
    out.push(`<text class="m-name"${leftName.has(p.id) ? ' text-anchor="end"' : ""} x="${f(q.x + (leftName.has(p.id) ? -9 : 9) * k)}" y="${f(-q.y - (9 + 13 * over) * k)}" font-size="${f(12.5 * k)}" stroke-width="${f(3.5 * k)}">${esc(p.name)}</text>`);
  }
  if (o.tags ?? o.names !== false) {
    // i posti si scelgono sul disegno fermo: in simulazione le sigle non saltano da un lato all'altro
    const still = (id: string): Pt => pointOf(doc, id)!, spots = (c: Pt, ...d: [number, number][]) => d.map(([x, y]) => ({ x: c.x + x * k, y: c.y + y * k }));
    for (const m of shown(doc.motors)) if (!m.belt) { const lead = leadOf(doc, m); tag(`${m.name}${lead ? ` = ${m.rev ? "−" : ""}${lead.name}` : ""}`, lead ? "motor follows" : "motor", spots(still(m.pivot), [-37, 21], [37, 21], [0, 36], [-44, 0], [44, 0], [-52, 41], [52, 41], [0, 56], [-84, 21], [84, 21])); }
    for (const { s, live } of axles) tag(s.name, `${live ? "" : "loose"}${sel.has(s.id) ? " sel" : ""}`.trim(), spots(still(s.at), [0, -34], [-42, -14], [42, -14], [0, -54], [-42, 6], [42, 6]));
    for (const c of shown(doc.cams)) {
      const m = camMotion(doc, c), O = still(c.pivot);
      if (m && m.base > 0) tag(c.name, "elem", m.linear ? spots(O, [-30, -24], [30, -24]) : [[-0.62, -0.58], [0.62, -0.58], [-0.62, 0.58], [0.62, 0.58]].map(([x, y]) => ({ x: O.x + x! * Math.max(m.base, 50 * k), y: O.y + y! * Math.max(m.base, 50 * k) })));
    }
    for (const b of shown(doc.belts)) {
      const [v, w] = b.wheels as [MBelt["wheels"][number], MBelt["wheels"][number]], P = still(v.point), Q = still(w.point), run = b.module ? "" : beltRun(doc, b);
      if (typeof run === "string") {
        // accanto al punto di contatto degli ingranaggi, o a metà dell'interasse
        const t = b.module ? v.d / (v.d + w.d) : 0.5, c = { x: P.x + (Q.x - P.x) * t, y: P.y + (Q.y - P.y) * t }, L = Math.hypot(Q.x - P.x, Q.y - P.y) || 1, h = (b.module ? Math.min(v.d, w.d) / 2 : 0) + 14 * k, n = { x: (-(Q.y - P.y) / L) * h, y: ((Q.x - P.x) / L) * h }, up = n.y < 0 ? -1 : 1;
        tag(b.name, "elem", [up, -up].map((s) => ({ x: c.x + s * n.x, y: c.y + s * n.y })));
      } else tag(b.name, "elem", run.stops.flatMap((x, i, all) => { const y = all[(i + 1) % all.length]!; return [0.5, 0.35, 0.65].map((t) => ({ x: x.to.x + (y.from.x - x.to.x) * t, y: x.to.y + (y.from.y - x.to.y) * t })); }));
    }
    const taken: Box[] = [...shown(doc.points).filter((p) => p.kind === "ground").map((p) => ({ x: p.x, y: p.y - 6 * k, w: 30 * k, h: 26 * k })),
      ...(o.names === false ? [] : shown(doc.points).filter((p) => !marks.has(p.id) && !ends.has(p.id)).map((p) => ({ x: p.x + (leftName.has(p.id) ? -14 : 14) * k, y: p.y + 13 * k, w: 12 * k, h: 13 * k }))),
      ...shown(doc.links).filter((l) => !isCamBody(doc, l) && corePoints(doc, l).length === 2).map((l) => { const c = lengthSpot(doc, l, still, k); return { ...c, w: 34 * k, h: 13 * k }; })];
    for (const t of tags) {
      const w = 7.4 * t.text.length + 10, hits = (p: Pt) => taken.filter((b) => Math.abs(b.x - p.x) < (b.w + w * k) / 2 && Math.abs(b.y - p.y) < (b.h + 17 * k) / 2).length;
      const p = t.at.reduce((a, b) => (hits(b) < hits(a) ? b : a));
      taken.push({ x: p.x, y: p.y, w: w * k, h: 17 * k });
      out.push(`<g class="m-tag${t.cls ? ` ${t.cls}` : ""}" transform="translate(${f(p.x)} ${f(-p.y)}) scale(${f(k)})"><rect x="${f(-w / 2)}" y="-8.5" width="${f(w)}" height="17" rx="${t.cls === "elem" ? 3 : 8.5}"/><text y="4" text-anchor="middle" font-size="11.5">${esc(t.text)}</text></g>`);
    }
  }
  return out.join("") + (o.over ?? "") + front.join("");
}

/** scheletro di riferimento sul foglio: linee sottili sotto il meccanismo, assi a tratto e punto */
/** posizione sul foglio di una parte con il contorno */
export function partFrame(l: MLink, pos: (id: string) => Pt): { o: Pt; turn: number } {
  const o = pos(l.points[0]!), b = pos(l.points[1]!);
  return { o, turn: Math.atan2(b.y - o.y, b.x - o.x) - ((l.sketch?.turn ?? 0) * Math.PI) / 180 };
}
/** pieno e bordi di un elemento con il contorno; senza un contorno chiuso si vede anche l'asta schematica */
function partSvg(l: MLink, refs: readonly MRef[], pos: (id: string) => Pt, k: number, bad: string, tint?: string): string {
  const { o, turn } = partFrame(l, pos), { d } = outlineOf(refs), bar = pathOf(hull(l.points.map(pos)), l.points.length > 2);
  return (d ? "" : `<path class="m-edge${bad}" stroke-width="${f(13 * k)}" d="${bar}"/><path class="m-body" stroke-width="${f(10.6 * k)}" d="${bar}"/>`) +
    `<g transform="translate(${f(o.x)} ${f(-o.y)}) rotate(${((-turn * 180) / Math.PI).toFixed(5)})">${d ? `<path class="m-part" fill-rule="evenodd" d="${d}"/>` : ""}<path class="m-edge${bad}" stroke-width="${f(1.4 * k)}"${paint(tint)} d="${refsPath(refs)}"/></g>`;
}
/** ingombro delle parti con il contorno */
export const partExtent = (doc: MechDoc, links: MLink[], pos: (id: string) => Pt): Pt[] => links.flatMap((l) => {
  const refs = contourOf(doc, l);
  if (!refs) return [];
  const { o, turn } = partFrame(l, pos), cs = Math.cos(turn), sn = Math.sin(turn);
  return boxes(refs).flatMap((b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([x, y]) => ({ x: o.x + cs * x! - sn * y!, y: o.y + sn * x! + cs * y! })));
});
/** geometrie importate; senza `k` lo spessore è in pixel e non cambia con lo zoom */
export const drawRefs = (s: MSketch, k?: number) => (s.refs ? `<path class="m-skel m-skel-ref" ${k === undefined ? `vector-effect="non-scaling-stroke" stroke-width="1.2"` : `stroke-width="${f(1.2 * k)}"`} d="${refsPath(s.refs)}"/>` : "");
export function drawSkeleton(s: MSketch, k: number): string {
  const { lines, arcs } = features(s), attr = (aux: boolean) => `class="m-skel${aux ? " aux" : ""}" stroke-width="${f((aux ? 1 : 1.5) * k)}"${aux ? ` stroke-dasharray="${[12, 4, 2, 4].map((v) => f(v * k)).join(" ")}"` : ""}`;
  return lines.map((l) => `<path ${attr(l.aux)} d="${pathOf([l.a, l.b], false)}"/>`).join("") +
    arcs.map((a) => {
      if (a.sweep > 6.283) return `<circle ${attr(a.aux)} cx="${f(a.c.x)}" cy="${f(-a.c.y)}" r="${f(a.r)}"/>`;
      const p = onArc(a, a.from), q = onArc(a, a.from + a.sweep);
      return `<path ${attr(a.aux)} d="M${f(p.x)} ${f(-p.y)}A${f(a.r)} ${f(a.r)} 0 ${a.sweep > Math.PI ? 1 : 0} 0 ${f(q.x)} ${f(-q.y)}"/>`;
    }).join("") +
    s.nodes.map((n) => (n.mark ? `<path class="m-skel" stroke-width="${f(1.5 * k)}" d="M${f(n.x - 6 * k)} ${f(-n.y)}h${f(12 * k)}M${f(n.x)} ${f(-n.y - 6 * k)}v${f(12 * k)}"/>`
      : `<circle class="m-skel-dot" cx="${f(n.x)}" cy="${f(-n.y)}" r="${f(1.8 * k)}"/>`)).join("");
}

/** rulli del cedente, e il braccio che porta il secondo, se c'è */
export function followerShape(doc: MechDoc, c: MCam, m: CamMotion, pos: (id: string) => Pt): { rollers: (Pt & { r: number })[]; arms: Pt[][] } {
  // il contatto è riferito al foglio: una piastra trasla, quindi si parte da dov'è disegnata
  const Q = pos(c.point), O = pointOf(doc, c.pivot)!;
  if (!m.mate) return { rollers: [{ ...Q, r: c.roller }], arms: [] };
  const p = m.mate.at(camAngle(doc, c, m, pos)), B = { x: O.x + p.x, y: O.y + p.y };
  return { rollers: [{ ...Q, r: c.roller }, { ...B, r: c.roller }], arms: [[c.type === "twin" && m.type === "rocker" && m.body ? pos(m.body.point) : Q, B]] };
}
const paint = (c: string | undefined) => (c ? ` style="stroke:${c}"` : "");
/** la linea intera nel primo colore, poi un tratto per ognuno degli altri */
const stripes = (c: string[], w: number, d: string, k: number, fill = false) => c.map((x, i) => `<path fill="${fill && !i ? x : "none"}" stroke="${x}" stroke-width="${f(w)}" stroke-linejoin="round" stroke-linecap="${i ? "butt" : "round"}"${i ? ` stroke-dasharray="${f(14 * k)} ${f((c.length - 1) * 14 * k)}" stroke-dashoffset="${f(-i * 14 * k)}"` : ""} d="${d}"/>`).join("");
/** pieno appena tinto e contorno nei colori dei livelli */
const tinted = (c: string[], w: number, d: string, k: number) => (c.length ? `<path class="m-tint" opacity="0.25" fill="${c[0]}" fill-rule="evenodd" d="${d}"/>${stripes(c, w, d, k)}` : "");
/** rotazione di ogni ruota rispetto al disegno (null se niente la fa girare) e, per gli ingranaggi, angolo di un suo dente sul foglio */
export function wheelAngles(doc: MechDoc, b: MBelt, pos: (id: string) => Pt, spin?: RenderOptions["turn"]): { turns: (number | null)[]; phases: number[] } {
  const turnAt = (w: MBelt["wheels"][number]): number | null => {
    const far = w.link && linkOf(doc, w.link)?.points.find((p) => p !== w.point);
    if (!far) return w.shaft ? spin?.(w.shaft) ?? null : null;
    const p0 = pointOf(doc, far)!, c0 = pointOf(doc, w.point)!, q = pos(w.point), now = pos(far);
    return Math.atan2(now.y - q.y, now.x - q.x) - Math.atan2(p0.y - c0.y, p0.x - c0.x);
  };
  const turns = b.wheels.map(turnAt);
  return { turns, phases: b.module ? gearPhases(doc, b, turns) : [] };
}
/** pulegge e cinghia in scala. Una razza segue l'albero; un rinvio non ne ha */
export function drawBelt(doc: MechDoc, b: MBelt, pos: (id: string) => Pt, k: number, on: boolean, hurt: boolean, spin?: RenderOptions["turn"], tint: string[] = []): string {
  const run = beltRun(doc, b), m = b.module;
  const { turns, phases } = wheelAngles(doc, b, pos, spin);
  const wheels = b.wheels.map((w, i) => {
    const q = pos(w.point), r = w.d / 2, turn = turns[i]!, rim = `M${f(r)} 0A${f(r)} ${f(r)} 0 1 0 ${f(-r)} 0A${f(r)} ${f(r)} 0 1 0 ${f(r)} 0Z`, spokes = turn !== null ? [0, 1, 2].map((i) => { const t = turn + Math.PI / 2 + (i * 2 * Math.PI) / 3; return `M0 0L${f(r * Math.cos(t))} ${f(-r * Math.sin(t))}`; }).join("") : "";
    if (m) return drawGear(q, r, m, w.z!, !!w.ring, phases[i]!, turn, k, tint);
    return `<g transform="translate(${f(q.x)} ${f(-q.y)})"><circle class="m-pulley" stroke-width="${f(1.4 * k)}"${paint(tint[0])} r="${f(r)}"/>${tinted(tint, 1.8 * k, rim, k)}${spokes ? `<path class="m-spoke" stroke-width="${f(1.2 * k)}" d="${spokes}"/>` : ""}</g>`;
  });
  if (m) return `<g class="m-belt m-gears${on ? " sel" : ""}${hurt ? " bad" : ""}">${wheels.join("")}</g>`;
  let belt = "";
  if (typeof run !== "string") {
    const s = run.stops;
    s.forEach((x, i) => {
      const y = s[(i + 1) % s.length]!;
      // l'angolo SVG va in senso orario: una puleggia interna si percorre in senso antiorario
      belt += `${i ? "L" : "M"}${f(x.from.x)} ${f(-x.from.y)}A${f(x.r)} ${f(x.r)} 0 ${x.wrap > Math.PI ? 1 : 0} ${x.side > 0 ? 0 : 1} ${f(x.to.x)} ${f(-x.to.y)}`;
      if (i === s.length - 1) belt += `L${f(y.from.x)} ${f(-y.from.y)}Z`;
    });
  } else belt = pathOf(b.wheels.map((w) => pos(w.point)), b.wheels.length > 2);
  return `<g class="m-belt${on ? " sel" : ""}${hurt ? " bad" : ""}">${wheels.join("")}<path class="m-strap" stroke-width="${f(2.6 * k)}"${typeof run === "string" ? ` stroke-dasharray="${f(6 * k)} ${f(5 * k)}"` : ""}${paint(tint[0])} d="${belt}"/>${tint.length > 1 && typeof run !== "string" ? stripes(tint, 2.6 * k, belt, k) : ""}</g>`;
}
/** angolo di un dente di ogni ruota, perché i denti di due ruote vicine si alternino. Un rinvio gira come lo fanno girare le vicine */
function gearPhases(doc: MechDoc, b: MBelt, turns: (number | null)[]): number[] {
  const w = b.wheels, turn = [...turns], out = [0];
  for (let i = 1; i < w.length; i++) if (turn[i] === null && turn[i - 1] !== null) turn[i] = turn[i - 1]! * beltRatio(w[i - 1]!, w[i]!);
  for (let i = w.length - 2; i >= 0; i--) if (turn[i] === null && turn[i + 1] !== null) turn[i] = turn[i + 1]! * beltRatio(w[i + 1]!, w[i]!);
  for (let i = 1; i < w.length; i++) {
    const v = w[i - 1]!, x = w[i]!, p = pointOf(doc, v.point)!, q = pointOf(doc, x.point)!, line = Math.atan2(q.y - p.y, q.x - p.x), inner = v.ring || x.ring;
    // direzione del contatto vista da ciascun centro: con una corona è la stessa per tutti e due
    const from = x.ring ? line + Math.PI : line, to = inner ? from : line + Math.PI, u = ((from - out[i - 1]!) * v.z!) / (2 * Math.PI);
    out.push(to - ((inner ? u + 0.5 : 0.5 - u) * 2 * Math.PI) / x.z!);
  }
  return out.map((p, i) => p + (turn[i] ?? 0));
}
/** ruota dentata: denti schematici e primitiva a tratto e punto. Se i denti sono troppo fitti per vederli resta la circonferenza di testa. Le razze, o le tacche di una corona, seguono l'albero */
function drawGear(q: Pt, r: number, m: number, z: number, ring: boolean, phase: number, turn: number | null, k: number, tint: string[]): string {
  const tip = ring ? Math.max(r - m, r / 2) : r + m, root = ring ? r + 1.2 * m : Math.max(r - 1.2 * m, r / 2), rim = r + 3 * m, disc = (x: number) => `M${f(x)} 0A${f(x)} ${f(x)} 0 1 0 ${f(-x)} 0A${f(x)} ${f(x)} 0 1 0 ${f(x)} 0Z`;
  const at = (R: number, t: number) => `${f(R * Math.cos(t))} ${f(-R * Math.sin(t))}`, h = Math.PI / z, fine = Math.PI * m < 5 * k;
  const edge = fine ? disc(tip) : `M${Array.from({ length: z }, (_, i) => { const c = phase + 2 * h * i; return [at(root, c - 0.7 * h), at(tip, c - 0.27 * h), at(tip, c + 0.27 * h), at(root, c + 0.7 * h)].join("L"); }).join("L")}Z`;
  const spokes = turn === null ? "" : [0, 1, 2].map((i) => { const t = turn + Math.PI / 2 + (i * 2 * Math.PI) / 3; return `M${at(ring ? root : 0, t)}L${at(ring ? rim : root, t)}`; }).join("");
  const body = `${ring ? disc(rim) : ""}${edge}`;
  return `<g transform="translate(${f(q.x)} ${f(-q.y)})"><path class="m-pulley" fill-rule="evenodd" stroke-linejoin="round" stroke-width="${f(1.3 * k)}"${paint(tint[0])} d="${body}"/>${tinted(tint, 1.7 * k, body, k)}<circle class="m-pitch" stroke-width="${f(1.1 * k)}" stroke-dasharray="${f(9 * k)} ${f(3 * k)} ${f(1.5 * k)} ${f(3 * k)}" r="${f(r)}"/>${spokes ? `<path class="m-spoke" stroke-width="${f(1.2 * k)}" d="${spokes}"/>` : ""}</g>`;
}
/** ingombro delle pulegge */
export const beltExtent = (doc: MechDoc): Pt[] => doc.belts.flatMap((b) => b.wheels.flatMap((w) => { const p = pointOf(doc, w.point)!, r = w.d / 2 + (b.module ?? 0) * (w.ring ? 3 : 1); return [{ x: p.x - r, y: p.y - r }, { x: p.x + r, y: p.y + r }]; }));
/** ingombro delle camme, in qualunque posizione */
export function camExtent(doc: MechDoc): Pt[] {
  return doc.cams.flatMap((c) => {
    const m = camMotion(doc, c), O = pointOf(doc, c.pivot)!;
    if (!m || !(m.base > 0)) return [];
    const edge = [...camShape(c, m, 3).solids.flatMap((s) => s[0]!), ...camPitch(c, m, 3).flatMap((p) => p.points)], f = followerShape(doc, c, m, (id) => pointOf(doc, id)!);
    const more = [...f.rollers.flatMap((r) => [{ x: r.x - r.r, y: r.y - r.r }, { x: r.x + r.r, y: r.y + r.r }])];
    if (m.linear) return [...edge.map((p) => ({ x: O.x + p.x, y: O.y + p.y })), ...more];
    const r = Math.max(...edge.map((p) => Math.hypot(p.x, p.y)));
    return [{ x: O.x - r, y: O.y - r }, { x: O.x + r, y: O.y + r }, ...more];
  });
}

/** rettangolo che contiene i punti dati */
export function bounds(pts: Pt[]): { x0: number; y0: number; x1: number; y1: number } | null {
  if (!pts.length) return null;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of pts) { b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y); }
  return b;
}

/** miniatura per la palette, con lo stesso disegno del foglio */
export function thumbnail(doc: MechDoc, w = 88, h = 62, trace: Pt[] = []): string {
  const b = bounds([...doc.points, ...camExtent(doc), ...beltExtent(doc), ...trace])!, k = Math.max((b.x1 - b.x0) / (w - 14), (b.y1 - b.y0) / (h - 18), 0.1);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return `<svg class="mech-thumb" viewBox="${f(cx - (w * k) / 2)} ${f(-cy - (h * k) / 2)} ${f(w * k)} ${f(h * k)}" aria-hidden="true">${
    drawMechanism({ ...doc, motors: [], loads: [] }, (id) => pointOf(doc, id)!, { k: k * 0.45, names: false, traces: trace.length ? [{ points: trace, color: "var(--sel)", closed: true }] : [] })}</svg>`;
}
