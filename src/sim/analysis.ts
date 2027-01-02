/** Gradi di libertà e controllo del meccanismo. */
import { spotName } from "../model/route";
import { fastCorners, overrun } from "./route";
import { netSource } from "../model/chain";
import { activeMotions, corePoints, type MechDoc, dist, driverIds, driverName, guideOf, isDriving, linkOf, type MLink, type MMotor, type MotionStep, motionOf, newId, prune, removeItems, pointOf, slotOf, targetId, targetName, usedPoints, working, isIdle, motorMates } from "../model/doc";
import { beltLoops, beltRun, beltsAt, wheelShaft } from "../model/belts";
import { linksOn, shaftGroups, shaftOf } from "../model/shafts";
import { motorGroups, nextMotorName } from "../model/motors";
import { slotPath } from "../model/slots";
import { camMotion, camReport, camTypes, followerOf, isPlate, pressLimit, ribRange } from "./cam";
import { camLaw } from "./camlaw";
import { isStill, type LawMode, lawRange, type LawStep, troubles } from "./law";
import { closed, type Planned, relaw } from "../model/plan";
import { beltTurns, type Cycle, type Sample } from "./cycle";
import { buildSystem, jacobian, rank } from "./system";

/** rimedio che si può applicare con un clic: `label` dice per intero che cosa cambia. `base` è una camma di cui cercare il raggio base, e lo fa l'interfaccia */
export type Remedy = { label: string } & ({ apply: (d: MechDoc) => void } | { base: string });
export interface Issue { level: "error" | "warning"; text: string; ids: string[]; /** solo se c'è un rimedio ragionevole, non una scelta tra tanti */ fix?: Remedy }
export interface Analysis {
  /** gradi di libertà senza i motori; gli alberi collegati da trasmissioni contano come uno */
  dof: number;
  /** azionamenti: motori e cilindri */
  drivers: number;
  issues: Issue[];
  /** si può simulare */
  ok: boolean;
}

export const linkCall = (d: MechDoc, l: MLink) => { const c = corePoints(d, l); return `${c.length > 2 ? "corpo" : "asta"} ${c.map((p) => pointOf(d, p)!.name).join("–")}`; };
/** motore sull'asta più corta tra quelle che girano su un supporto: è quella che più facilmente fa il giro intero */
function crank(d: MechDoc): Remedy | null {
  const best = d.shafts.flatMap((s) => linksOn(d, s.id).map((l) => ({ s, l, size: Math.min(...corePoints(d, l).filter((p) => p !== s.at).map((p) => dist(pointOf(d, p)!, pointOf(d, s.at)!))) }))).filter((x) => x.size > 1e-6 && Number.isFinite(x.size)).sort((a, b) => a.size - b.size)[0];
  if (!best) return null;
  const { s, l } = best;
  return { label: `Metti un motore in ${pointOf(d, s.at)!.name}, ${linkCall(d, l)}`, apply: (x) => { x.motors.push({ id: newId(x, "m"), name: nextMotorName(x), shaft: s.id, pivot: s.at, link: l.id, rpm: 30 }); } };
}

export function analyse(whole: MechDoc): Analysis {
  const doc = working(whole);
  const issues: Issue[] = [];
  const err = (text: string, ids: string[] = [], fix?: Remedy | null) => issues.push({ level: "error", text, ids, ...(fix ? { fix } : {}) });
  const warn = (text: string, ids: string[] = [], fix?: Remedy | null) => issues.push({ level: "warning", text, ids, ...(fix ? { fix } : {}) });

  for (const l of doc.links) {
    const pts = l.points.map((id) => pointOf(doc, id)!);
    if (pts.length === 2 && dist(pts[0]!, pts[1]!) < 1e-6) err(`L'asta ${l.name} ha lunghezza nulla.`, [l.id], { label: `Elimina l'${linkCall(doc, l)}`, apply: (d) => removeItems(d, new Set([l.id])) });
    else if (pts.every((p) => pts.every((o) => dist(p, o) < 1e-6))) err(`I punti del corpo ${l.name} coincidono.`, [l.id]);
  }
  const used = usedPoints(doc);
  for (const p of doc.points) if (!used.has(p.id) && !beltsAt(doc, p.id).length && !doc.springs.some((r) => p.kind === "ground" && (r.a === p.id || r.b === p.id))) warn(`${p.kind === "ground" ? "Il supporto" : guideOf(doc, p.id) ? "Il corsoio" : "Il punto"} ${p.name} non è collegato a nessuna asta e a nessun cilindro.`, [p.id],
    // con un attuatore, una camma o un carico toglierlo porterebbe via anche altro
    [...whole.slides, ...whole.cams, ...whole.loads].some((x) => x.point === p.id) || whole.motions.some((w) => targetId(w.on) === p.id) || whole.cams.some((c) => c.pivot === p.id) || whole.shafts.some((s) => s.at === p.id) ? null : { label: `Elimina ${p.name}`, apply: (d) => removeItems(d, new Set([p.id])) });
  for (const g of doc.guides) {
    const p = pointOf(doc, g.point)!;
    if (p.kind === "ground") err(`Il punto ${p.name} è a telaio e non può scorrere su una guida.`, [p.id]);
    if (g.on.type === "link" && dist(pointOf(doc, g.on.a)!, pointOf(doc, g.on.b)!) < 1e-6) err(`La guida di ${p.name} non ha direzione: i suoi due punti coincidono.`, [p.id]);
  }
  for (const s of doc.slots) {
    const [a, b, c] = [s.a, s.b, s.c].map((id) => (id ? pointOf(doc, id) : undefined));
    if (dist(a!, b!) < 1e-6) err(`L'asola ${s.name} ha lunghezza nulla.`, [s.id]);
    else if (c && Math.abs(dist(a!, c) - dist(b!, c)) > 1e-5 * Math.max(1, dist(a!, c))) err(`Gli estremi dell'asola ${s.name} non sono alla stessa distanza dal centro dell'arco.`, [s.id]);
  }
  for (const g of doc.guides) if (g.on.type === "slot") {
    const s = slotOf(doc, g.on.slot)!, p = pointOf(doc, g.point)!, w = slotPath(pointOf(doc, s.a)!, pointOf(doc, s.b)!, s.c ? pointOf(doc, s.c) : undefined), t = w.along(p), eps = 1e-5 * Math.max(1, w.length);
    if (dist(w.at(t), p) > eps || t < -eps || t > w.length + eps) err(`Il perno ${p.name} è fuori dall'asola ${s.name}.`, [p.id]);
  }
  /** un tratto in più che chiude la legge, lungo quanto l'ultimo */
  const back = (own: (d: MechDoc) => Planned | undefined, to: { to: number; y?: number }, text: string): Remedy => ({ label: `Aggiungi un tratto che torna a ${text}`, apply: (d) => {
    const law = own(d)?.law, last = law?.[law.length - 1];
    if (law && last) law.push({ time: last.time, profile: last.profile === "const" ? "cycloidal" : last.profile, ...to });
  } });
  /** una legge a posizioni deve tornare dove è partita, o fare giri interi */
  const closes = (law: MotionStep[], what: string, ids: string[], turns: boolean, own: (d: MechDoc) => Planned | undefined) => {
    const end = law[law.length - 1]!.to, home = turns ? 360 * Math.round(end / 360) || 0 : 0;
    // con più azionamenti uno può restare fermo
    const plan = own(doc)?.plan, off = Math.abs(end - home) > 1e-6, fix = plan && off ? closed(plan, home) : null;
    if (plan && law.every((_, i) => isStill(law, i, "time"))) { if (driverIds(doc).length < 2) err(`${what} resta sempre fermo: dai una velocità a un tratto costante.`, ids); }
    else if (plan) { if (off) err(`${what} non torna alla partenza: il profilo finisce a ${String(Math.round(end * 100) / 100).replace(".", ",")}${turns ? "°, e servono 0 o giri interi (360°)" : " mm invece che a 0"}. ${plan.type === "move" ? "Aggiungi uno spostamento che ci torna" : plan.type === "table" ? "Cambia la corsa del ciclo" : "Scegli quale tratto chiude il ciclo"}.`, ids, fix && { label: fix.type === "table" ? `Porta la corsa del ciclo a ${home}${turns ? "°" : " mm"}` : fix.type === "move" ? `Aggiungi uno spostamento a ${home}${turns ? "°" : " mm"}` : `Chiudi il ciclo a ${home}${turns ? "°" : " mm"} con il tratto ${fix.close! + 1}`, apply: (d) => { const x = own(d); if (x) { x.plan = structuredClone(fix); relaw(x); } } }); }
    else if (law.every((s) => !s.to)) { if (driverIds(doc).length < 2) err(`${what} non ha nessuna posizione diversa da zero.`, ids); }
    else if (Math.abs(turns ? end - 360 * Math.round(end / 360) : end) > 1e-6) err(`${what} non torna alla partenza: l'ultima posizione deve essere 0${turns ? " o un numero intero di giri (360°)" : ""}.`, ids, back(own, { to: home }, `${home}${turns ? "°" : " mm"}`));
  };
  const listed = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0]!);
  for (const w of doc.motions) {
    const ids = [targetId(w.on)], name = targetName(doc, w.on);
    // senza azionamento il movimento è sospeso: il meccanismo segue le leggi proprie
    if (!isDriving(w)) warn(w.on.type === "path" ? `La traiettoria voluta di ${name} è sospesa: scegli nel suo pannello due azionamenti da ricavare.` :`Il movimento voluto di ${name} è sospeso: scegli nel suo pannello quale azionamento ricavare.`, ids);
    else if (w.route) {
      if (w.law.every((_, i) => isStill(w.law, i, "time"))) err(`La traiettoria voluta di ${name} resta sempre ferma: aggiungi un tratto.`, ids);
      const fast = fastCorners(w.route, w.law), far = overrun(w.route, w.law);
      if (fast.length) warn(`La traiettoria voluta di ${name} passa ${fast.length > 1 ? "dagli spigoli" : "dallo spigolo"} ${listed(fast.map((x) => spotName(x.node)))} senza fermarsi: lì la direzione cambia di colpo e c'è un urto.`, ids);
      if (far) warn(`La traiettoria voluta di ${name} va ${String(Math.round(far * 10) / 10).replace(".", ",")} mm oltre la fine del percorso.`, ids);
    } else if (w.on.type === "path") {
      const end = w.law[w.law.length - 1]!;
      if (w.law.every((s) => !s.to && !s.y)) err(`La traiettoria voluta di ${name} non ha nessuna posizione diversa dalla partenza.`, ids);
      else if (Math.hypot(end.to, end.y ?? 0) > 1e-6) err(`La traiettoria voluta di ${name} non torna alla partenza: l'ultima posizione deve essere 0, 0.`, ids, back((d) => d.motions.find((x) => x.id === w.id), { to: 0, y: 0 }, "0, 0"));
    } else closes(w.law, `Il movimento voluto di ${name}`, ids, w.on.type === "turn", (d) => d.motions.find((x) => x.id === w.id));
  }
  for (const s of doc.slides) if (!motionOf(doc, s.id)) closes(s.axis.law, `L'attuatore ${s.name}`, [s.point], false, (d) => d.slides.find((x) => x.id === s.id)?.axis);
  for (const m of whole.motors) if (!m.belt && isIdle(whole, m) && !motorMates(whole, m.id).length) warn(`Il motore ${m.name ?? ""} è sull'albero ${shaftOf(whole, m.shaft)?.name ?? ""}, che non porta niente: caletta un'asta o una camma.`, [m.pivot], { label: `Togli il motore ${m.name ?? ""}`.trim(), apply: (d) => { d.motors = d.motors.filter((x) => x.id !== m.id); prune(d); } });
  for (const s of whole.slides) if (isIdle(whole, s)) warn(`L'attuatore ${s.name} muove un corsoio vuoto: collegagli un'asta o un cilindro.`, [s.point], { label: `Togli l'attuatore ${s.name}`, apply: (d) => { d.slides = d.slides.filter((x) => x.id !== s.id); prune(d); } });
  // il comando di un albero trascinato è quello del suo motore, e si controlla una volta sola
  for (const [m] of motorGroups(whole) as [MMotor][]) {
    const name = pointOf(doc, m.pivot)!.name;
    if (motionOf(doc, m.id)) continue;
    if (m.law) closes(m.law, `Il motore in ${name}`, [m.pivot], true, (d) => d.motors.find((x) => x.id === m.id));
    else if (m.swing) {
      if (!m.swing.angle) err(`Il motore in ${name} ha corsa zero.`, [m.pivot]);
      if (!(m.swing.program.out > 0 && m.swing.program.back > 0)) err(`Il motore in ${name} ha un tempo di andata o di ritorno nullo.`, [m.pivot]);
    } else if (!m.rpm) err(`Il motore in ${name} ha velocità zero.`, [m.pivot], { label: "Metti 30 g/min", apply: (d) => { const x = d.motors.find((y) => y.id === m.id); if (x) x.rpm = 30; } });
  }
  const loops = new Set(beltLoops(doc));
  for (const b of doc.belts) {
    const run = beltRun(doc, b), shafts = b.wheels.flatMap((w) => { const s = wheelShaft(whole, w); return s ? [s] : []; }), ids = [b.id];
    if (typeof run === "string") { err(`Trasmissione ${b.name}: ${run}.`, ids); continue; }
    if (loops.has(b)) err(`La trasmissione ${b.name} collega alberi già collegati tra loro: chiude un anello. Toglila, o usa un rinvio.`, ids);
    else if (shafts.length < 2) warn(`La trasmissione ${b.name} muove meno di due alberi: attacca un'asta o una camma ai suoi centri.`, ids);
    else if (!netSource(whole, shafts[0]!)) err(`La trasmissione ${b.name} non ha niente che la muova: metti un motore su uno dei suoi alberi, o collegane uno al resto del meccanismo.`, ids);
  }
  if (doc.belts.length) {
    const t = beltTurns(whole), ids = doc.belts.map((b) => b.id);
    if (!t) warn("Con questi rapporti gli alberi non tornano insieme alla partenza in un numero ragionevole di giri: la simulazione ne mostra una parte, e alla ripetizione c'è un salto. Prova diametri, o denti, con un rapporto più semplice.", ids);
    else if (t.turns > 16) warn(`Con questi rapporti il ciclo completo dura ${t.turns} ${t.law ? "ripetizioni del moto" : "giri"} del motore: il calcolo è meno fitto. Un rapporto più semplice lo accorcia.`, ids);
  }
  for (const c of doc.cylinders) {
    const A = pointOf(doc, c.a)!, B = pointOf(doc, c.b)!, L = dist(A, B);
    if (A.kind === "ground" && B.kind === "ground") { err(`${c.axis ? "L'attuatore" : "Il cilindro"} ${c.name} non può muoversi: i suoi attacchi ${A.name} e ${B.name} sono tutti e due a telaio. Metti uno dei due su un corsoio a guida fissa, o uniscilo a un'asta che si muove.`, [c.id]); continue; }
    if (L < 1e-6) err(`${driverName(doc, c.id)} ha lunghezza nulla.`, [c.id]);
    if (motionOf(doc, c.id)) continue;
    if (c.axis) {
      closes(c.axis.law, `L'attuatore ${c.name}`, [c.id], false, (d) => d.cylinders.find((x) => x.id === c.id)?.axis);
      if (L >= 1e-6 && L + lawRange(c.axis.law, "time")[0] <= 0) err(`L'attuatore ${c.name} dovrebbe accorciarsi più della sua lunghezza.`, [c.id]);
      continue;
    }
    if (!(c.stroke > 0)) err(`Il cilindro ${c.name} ha corsa zero.`, [c.id]);
    else if (c.from === "out" && c.stroke >= L) err(`La corsa del cilindro ${c.name} è più lunga del cilindro disegnato con lo stelo fuori.`, [c.id],
      // da chiuso il cilindro contiene tutto lo stelo: la corsa è al massimo metà della lunghezza tutto fuori
      c.hold || L < 2 ? null : { label: `Riduci la corsa a ${Math.floor(L / 2)} mm`, apply: (d) => { const x = d.cylinders.find((y) => y.id === c.id); if (x) x.stroke = Math.floor(L / 2); } });
    if (!(c.program.out > 0 && c.program.back > 0)) err(`Il cilindro ${c.name} ha un tempo di andata o di ritorno nullo.`, [c.id]);
  }

  /** raccordi che portano oltre le posizioni scritte, e velocità che saltano */
  const blends = (law: LawStep[], mode: LawMode, what: string, unit: string, ids: string[]) => {
    for (const t of troubles(law, mode)) warn(t.kind === "jump" ? `I tratti ${t.step + 1} e ${t.next + 1} ${what} sono tutti e due a velocità costante, ma diversa: tra uno e l'altro c'è un urto. Metti un tratto in mezzo.`
      : t.kind === "fast" ? `Nel tratto ${t.step + 1} ${what} la velocità nei nodi è troppo alta per la sua corsa: va oltre le posizioni scritte di ${t.by.toFixed(2).replace(".", ",")}${unit}. Abbassala o scegli «Automatica».`
      : `Il tratto ${t.step + 1} ${what} fa da raccordo e va oltre le posizioni scritte di ${t.by.toFixed(2).replace(".", ",")}${unit}. Accorcialo o dagli più corsa.`, ids);
  };
  for (const s of doc.slides) if (!motionOf(doc, s.id)) blends(s.axis.law, "time", `dell'attuatore ${s.name}`, " mm", [s.point]);
  for (const c of doc.cylinders) if (c.axis && !motionOf(doc, c.id)) blends(c.axis.law, "time", `dell'attuatore ${c.name}`, " mm", [c.id]);
  for (const m of doc.motors) if (m.law && !m.belt && !motionOf(doc, m.id)) blends(m.law, "time", `del motore ${m.name ?? ""}`, "°", [m.pivot]);
  for (const w of activeMotions(doc)) if (w.on.type !== "path") blends(w.law, "time", `del movimento voluto di ${targetName(doc, w.on)}`, w.on.type === "turn" ? "°" : " mm", [targetId(w.on)]);

  /** i gradi che mancano o avanzano vanno alla sosta più lunga, o all'ultimo tratto se non ce ne sono */
  const round = (id: string, law: { deg: number; to: number }[], miss: number): Remedy | null => {
    const rest = law.map((s, i) => ({ i, deg: s.deg, still: Math.abs(s.to - law[(i || law.length) - 1]!.to) < 1e-9 })).filter((x) => x.still).sort((a, b) => b.deg - a.deg)[0]?.i ?? law.length - 1;
    const deg = Math.round((law[rest]!.deg + miss) * 1e6) / 1e6;
    return deg > 0 ? { label: `Porta il tratto ${rest + 1} a ${String(Math.round(deg * 100) / 100).replace(".", ",")}°`, apply: (d) => { const s = d.cams.find((x) => x.id === id)?.law[rest]; if (s) s.deg = deg; } } : null;
  };
  for (const c of doc.cams) {
    if (!motionOf(doc, c.id)) blends(c.law, c.linear ? "line" : "loop", `della camma ${c.name}`, followerOf(doc, c)?.type === "rocker" && !c.mm ? "°" : " mm", [c.id]);
    const roll = pointOf(doc, c.point)!.name, m = camMotion(doc, c), sum = c.law.reduce((a, s) => a + s.deg, 0), f = followerOf(doc, c);
    if (!f) { err(`Il rullo ${roll} della camma ${c.name} deve stare su una guida fissa o su un'asta con una cerniera a telaio.`, [c.point]); continue; }
    const rule = camLaw(doc, c), base: Remedy | null = c.linear ? null : { label: "Proponi il raggio base", base: c.id };
    if (typeof rule === "string") { err(rule, [c.id]); continue; }
    if (!camTypes(c).includes(c.type)) { err(`La camma ${c.name} non può essere di questo tipo perché trasla: scegline un altro.`, [c.id]); continue; }
    if (!m) {
      err(c.linear && !isPlate(doc, c) ? `La camma lineare ${c.name} può girare: il suo corpo deve avere due punti su guide fisse parallele.`
        : c.type === "twin" ? `Il secondo rullo della camma ${c.name} non arriva sulla sua camma: cambia il raggio base 2.`
        : `La camma ${c.name} non può spingere il rullo ${roll}: nella posizione disegnata si muove di lato rispetto alla camma.`, [c.id, c.point]);
      continue;
    }
    if (!c.linear && Math.abs(sum - 360) > 1e-6) err(`I tratti della camma ${c.name} fanno ${Math.round(sum * 100) / 100}° invece di 360°.`, [c.id], round(c.id, c.law, 360 - sum));
    if (!(m.base > 0)) { err(`${c.linear ? "L'altezza" : "Il raggio"} base della camma ${c.name} è null${c.linear ? "a o negativa" : "o o negativo"}: allontana il rullo dalla camma.`, [c.id]); continue; }
    const r = camReport(c, m), n = (v: number) => v.toFixed(1).replace(".", ","), at = `${n(r.radiusAt)}${c.linear ? " mm" : "°"}`;
    if (c.type === "rib") {
      if (!c.linear && !(m.base - c.rib! - 2 * c.roller > 0)) { err(`Il rullo interno della camma a nervatura ${c.name} non sta tra la nervatura e il centro: aumenta il raggio base.`, [c.id], base); continue; }
      const thin = ribRange(c, m)[0];
      if (r.radius >= 0 && thin < 0.5 * c.rib!) warn(`La nervatura della camma ${c.name} si assottiglia fino a ${n(thin)} mm. Aumenta il raggio base o lo spessore, o allunga il tratto.`, [c.id], base);
    }
    if (r.radius < 0) warn(`La camma ${c.name} ha un sottotaglio a ${at}: il rullo non può seguire la legge. Aumenta il raggio base, riduci il rullo o allunga il tratto.`, [c.id], base);
    if (r.press > pressLimit(m)) warn(`L'angolo di pressione della camma ${c.name} arriva a ${n(r.press)}° (consigliato fino a ${pressLimit(m)}°): il cedente può impuntarsi. Aumenta il raggio base o allunga il tratto.`, [c.id], base);
  }

  const drivers = driverIds(doc).length;
  if (!doc.links.length) {
    return { dof: 0, drivers, issues: [...issues, { level: "warning", text: "Il foglio non ha aste: disegnane una o parti da un meccanismo pronto.", ids: [] }], ok: false };
  }
  const s = buildSystem(doc);
  const J = jacobian(s, s.q0, 0);
  const free = J.slice(0, J.length - s.motorRows);
  const r = rank(free), rAll = rank(J);
  const dof = s.n - r, tied = s.turns.size > 0;

  if (!issues.some((i) => i.level === "error")) {
    if (!doc.points.some((p) => p.kind === "ground") && !doc.guides.some((g) => g.on.type === "ground")) {
      err("Manca il telaio: fissa almeno una cerniera.");
    } else if (dof === 0) err("Il meccanismo è bloccato: ha 0 gradi di libertà. Togli un'asta, una cerniera a telaio o una guida" + (shaftGroups(doc).some((g) => g.length > 1) ? ", oppure rendi folle un elemento calettato" : "") + (tied ? `, oppure togli una trasmissione: collega alberi che il meccanismo fa già muovere in un altro modo` : "") + ".");
    else if (!drivers) err("Manca il motore: mettilo su una cerniera a telaio, oppure usa un cilindro o un attuatore lineare.", [], dof === 1 ? crank(whole) : null);
    else if (rAll - r < s.motorRows) err(activeMotions(doc).length ? "Il movimento voluto non si può imporre: è già determinato dal resto del meccanismo, oppure la posizione disegnata è un punto morto." : `C'è un azionamento di troppo, oppure la posizione disegnata è un punto morto.${tied ? " Un albero in una trasmissione prende il moto da un motore o dal meccanismo, non da tutti e due." : ""}`,
      [...doc.motions.map((w) => targetId(w.on)), ...doc.motors.map((m) => m.pivot), ...doc.cylinders.map((c) => c.id), ...doc.slides.map((s) => s.point)]);
    else if (rAll < s.n) err(`I gradi di libertà sono ${dof} ma gli azionamenti sono ${drivers}: ${dof - drivers === 1 ? "manca un vincolo o un motore" : `mancano ${dof - drivers} vincoli o motori`}.`);
  }
  return { dof, drivers, issues, ok: !issues.some((i) => i.level === "error") };
}

/** nomi delle famiglie più comuni: quadrilatero (regola di Grashof) e manovellismo di spinta */
export interface Family {
  name: string;
  /** cerniera tra biella e cedente, dove si misura l'angolo di trasmissione; `d` manca se il cedente è un corsoio */
  b: string; c: string; d?: string;
}
export const describe = (doc: MechDoc) => family(doc)?.name ?? null;

export function family(doc: MechDoc): Family | null {
  doc = working(doc);
  if (doc.motors.length !== 1 || !linkOf(doc, doc.motors[0]!.link) || doc.cylinders.length || doc.cams.length || doc.guides.some((g) => g.on.type === "slot")) return null;
  const len = (id: string) => { const l = corePoints(doc, linkOf(doc, id)!); return dist(pointOf(doc, l[0]!)!, pointOf(doc, l[1]!)!); };
  const crank = linkOf(doc, doc.motors[0]!.link)!, o = pointOf(doc, doc.motors[0]!.pivot)!;
  // si guarda la catena manovella → biella → bilanciere (o corsoio), qualunque cosa ci sia attaccata dopo
  const core = (l: { id: string }) => corePoints(doc, linkOf(doc, l.id)!);
  for (const b of core(crank).filter((p) => p !== o.id)) for (const rod of doc.links) {
    if (rod === crank || !core(rod).includes(b)) continue;
    for (const c of core(rod).filter((p) => p !== b)) {
      const B = pointOf(doc, b)!, C = pointOf(doc, c)!, g = guideOf(doc, c);
      if (doc.links.length !== 2 && doc.links.length !== 3) continue;
      if (g?.on.type === "ground" && doc.links.length === 2) {
        const th = (g.on.angle * Math.PI) / 180;
        const e = Math.abs(-Math.sin(th) * (o.x - C.x) + Math.cos(th) * (o.y - C.y));
        return { name: e < 1e-6 ? "Manovellismo di spinta centrato" : "Manovellismo di spinta eccentrico (deviato)", b, c };
      }
      const rocker = doc.links.find((l) => l !== rod && l !== crank && l.points.includes(c) && l.points.some((p) => p !== c && pointOf(doc, p)!.kind === "ground"));
      if (!rocker || core(crank).length !== 2 || core(rocker).length !== 2) continue;
      const D = pointOf(doc, core(rocker).find((p) => p !== c)!)!;
      const f = dist(o, D), a = len(crank.id), r = dist(B, C), k = len(rocker.id);
      const all = [f, a, r, k].sort((x, y) => x - y) as [number, number, number, number];
      const is = (name: string): Family => ({ name, b, c, d: D.id });
      const d = all[0] + all[3] - all[1] - all[2], eps = 1e-6 * all[3];
      if (d > eps) return is("Quadrilatero a doppio bilanciere (non di Grashof)");
      if (Math.abs(d) <= eps) return is(Math.abs(a - k) <= eps && Math.abs(f - r) <= eps ? "Parallelogramma articolato" : "Quadrilatero al limite di Grashof");
      if (all[0] >= f - eps) return is("Quadrilatero a doppia manovella");
      if (all[0] >= r - eps) return is("Quadrilatero a doppio bilanciere (di Grashof)");
      return is(a <= all[0] + eps ? "Quadrilatero manovella-bilanciere" : "Quadrilatero bilanciere-manovella");
    }
  }
  return null;
}

/** angolo di trasmissione tra 0° e 90°: tra biella e bilanciere, o tra biella e perpendicolare alla guida */
export function transmission(doc: MechDoc, c: Cycle, s: Sample, f: Family): number {
  const at = (id: string): [number, number] => { const i = c.index.get(id)! * 2; return [s.q[i]!, s.q[i + 1]!]; };
  const C = at(f.c), B = at(f.b), g = guideOf(doc, f.c);
  let ux: number, uy: number;
  if (f.d) { const D = at(f.d); ux = D[0] - C[0]; uy = D[1] - C[1]; }
  else { const th = ((g?.on.type === "ground" ? g.on.angle : 0) * Math.PI) / 180; ux = -Math.sin(th); uy = Math.cos(th); }
  const k = Math.abs((B[0] - C[0]) * ux + (B[1] - C[1]) * uy) / (Math.hypot(B[0] - C[0], B[1] - C[1]) * Math.hypot(ux, uy));
  return (Math.acos(Math.min(1, k)) * 180) / Math.PI;
}
