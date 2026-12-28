/** Gradi di libertà e controllo del meccanismo. */
import { isMoved } from "../model/chain";
import { activeMotions, corePoints, type MechDoc, dist, driverIds, driverName, guideOf, isDriving, linkOf, type MMotor, type MotionStep, motionOf, pointOf, slotOf, targetId, targetName, usedPoints, working, isIdle, motorMates } from "../model/doc";
import { beltLoops, beltNet, beltRun, beltsAt, wheelShaft } from "../model/belts";
import { motorOn, shaftGroups, shaftOf } from "../model/shafts";
import { motorGroups } from "../model/motors";
import { slotPath } from "../model/slots";
import { camMotion, camReport, camTypes, followerOf, isPlate, pressLimit, ribRange } from "./cam";
import { camLaw } from "./camlaw";
import { beltTurns, type Cycle, type Sample } from "./cycle";
import { buildSystem, jacobian, rank } from "./system";

export interface Issue { level: "error" | "warning"; text: string; ids: string[] }
export interface Analysis {
  /** gradi di libertà senza i motori; gli alberi trascinati da un motore con le trasmissioni contano come uno */
  dof: number;
  /** azionamenti: motori e cilindri */
  drivers: number;
  issues: Issue[];
  /** si può simulare */
  ok: boolean;
}

export function analyse(whole: MechDoc): Analysis {
  const doc = working(whole);
  const issues: Issue[] = [];
  const err = (text: string, ids: string[] = []) => issues.push({ level: "error", text, ids });
  const warn = (text: string, ids: string[] = []) => issues.push({ level: "warning", text, ids });

  for (const l of doc.links) {
    const pts = l.points.map((id) => pointOf(doc, id)!);
    if (pts.length === 2 && dist(pts[0]!, pts[1]!) < 1e-6) err(`L'asta ${l.name} ha lunghezza nulla.`, [l.id]);
    else if (pts.every((p) => pts.every((o) => dist(p, o) < 1e-6))) err(`I punti del corpo ${l.name} coincidono.`, [l.id]);
  }
  const used = usedPoints(doc);
  for (const p of doc.points) if (!used.has(p.id) && !beltsAt(doc, p.id).length) warn(`${p.kind === "ground" ? "Il supporto" : guideOf(doc, p.id) ? "Il corsoio" : "Il punto"} ${p.name} non è collegato a nessuna asta e a nessun cilindro.`, [p.id]);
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
  /** una legge a posizioni deve tornare dove è partita, o fare giri interi */
  const closes = (law: MotionStep[], what: string, ids: string[], turns: boolean) => {
    const end = law[law.length - 1]!.to;
    // con più azionamenti uno può restare fermo
    if (law.every((s) => !s.to)) { if (driverIds(doc).length < 2) err(`${what} non ha nessuna posizione diversa da zero.`, ids); }
    else if (Math.abs(turns ? end - 360 * Math.round(end / 360) : end) > 1e-6) err(`${what} non torna alla partenza: l'ultima posizione deve essere 0${turns ? " o un numero intero di giri (360°)" : ""}.`, ids);
  };
  for (const w of doc.motions) {
    const ids = [targetId(w.on)], name = targetName(doc, w.on);
    // senza azionamento il movimento è sospeso: il meccanismo segue le leggi proprie
    if (!isDriving(w)) warn(w.on.type === "path" ? `La traiettoria voluta di ${name} è sospesa: scegli nel suo pannello due azionamenti da ricavare.` :`Il movimento voluto di ${name} è sospeso: scegli nel suo pannello quale azionamento ricavare.`, ids);
    else if (w.on.type === "path") {
      const end = w.law[w.law.length - 1]!;
      if (w.law.every((s) => !s.to && !s.y)) err(`La traiettoria voluta di ${name} non ha nessuna posizione diversa dalla partenza.`, ids);
      else if (Math.hypot(end.to, end.y ?? 0) > 1e-6) err(`La traiettoria voluta di ${name} non torna alla partenza: l'ultima posizione deve essere 0, 0.`, ids);
    } else closes(w.law, `Il movimento voluto di ${name}`, ids, w.on.type === "turn");
  }
  for (const s of doc.slides) if (!motionOf(doc, s.id)) closes(s.axis.law, `L'attuatore ${s.name}`, [s.point], false);
  for (const m of whole.motors) if (!m.belt && isIdle(whole, m) && !motorMates(whole, m.id).length) warn(`Il motore ${m.name ?? ""} è sull'albero ${shaftOf(whole, m.shaft)?.name ?? ""}, che non porta niente: caletta un'asta o una camma.`, [m.pivot]);
  for (const s of whole.slides) if (isIdle(whole, s)) warn(`L'attuatore ${s.name} muove un corsoio vuoto: collegagli un'asta o un cilindro.`, [s.point]);
  // il comando di un albero trascinato è quello del suo motore, e si controlla una volta sola
  for (const [m] of motorGroups(whole) as [MMotor][]) {
    const name = pointOf(doc, m.pivot)!.name;
    if (motionOf(doc, m.id)) continue;
    if (m.law) closes(m.law, `Il motore in ${name}`, [m.pivot], true);
    else if (m.swing) {
      if (!m.swing.angle) err(`Il motore in ${name} ha corsa zero.`, [m.pivot]);
      if (!(m.swing.program.out > 0 && m.swing.program.back > 0)) err(`Il motore in ${name} ha un tempo di andata o di ritorno nullo.`, [m.pivot]);
    } else if (!m.rpm) err(`Il motore in ${name} ha velocità zero.`, [m.pivot]);
  }
  const loops = new Set(beltLoops(doc));
  for (const b of doc.belts) {
    const run = beltRun(doc, b), shafts = b.wheels.flatMap((w) => { const s = wheelShaft(whole, w); return s ? [s] : []; }), ids = [b.id];
    if (typeof run === "string") { err(`Trasmissione ${b.name}: ${run}.`, ids); continue; }
    if (loops.has(b)) err(`La trasmissione ${b.name} collega alberi già collegati tra loro: chiude un anello. Toglila, o usa un rinvio.`, ids);
    else if (shafts.length < 2) warn(`La trasmissione ${b.name} muove meno di due alberi: attacca un'asta o una camma ai suoi centri.`, ids);
    else if (!shafts.every((s) => motorOn(whole, s))) {
      const led = whole.motors.find((m) => shafts.some((s) => beltNet(whole, s).has(m.shaft!)));
      // un motore in più su un albero che si muove già bloccherebbe il meccanismo
      const moved = shafts.map((s) => shaftOf(whole, s)!).find((s) => isMoved(whole, s.id));
      err(led ? `La trasmissione ${b.name} non gira: il motore ${led.name ?? ""} segue un movimento voluto. Fissalo come legge propria.`
        : moved ? `La trasmissione ${b.name} non gira: l'albero ${moved.name} in ${pointOf(doc, moved.at)!.name} lo muove già il meccanismo, ma una trasmissione prende il moto solo da un albero con il motore. Falla partire da quello.`
        : `La trasmissione ${b.name} non ha un motore: mettilo su uno dei suoi alberi.`, ids);
    }
  }
  if (doc.belts.length) {
    const t = beltTurns(whole), ids = doc.belts.map((b) => b.id);
    if (!t) warn("Con questi rapporti gli alberi non tornano insieme alla partenza in un numero ragionevole di giri: la simulazione ne mostra una parte, e alla ripetizione c'è un salto. Prova diametri, o denti, con un rapporto più semplice.", ids);
    else if (t.turns > 16) warn(`Con questi rapporti il ciclo completo dura ${t.turns} ${t.law ? "ripetizioni del moto" : "giri"} del motore: il calcolo è meno fitto. Un rapporto più semplice lo accorcia.`, ids);
  }
  for (const c of doc.cylinders) {
    const L = dist(pointOf(doc, c.a)!, pointOf(doc, c.b)!);
    if (L < 1e-6) err(`${driverName(doc, c.id)} ha lunghezza nulla.`, [c.id]);
    if (motionOf(doc, c.id)) continue;
    if (c.axis) {
      closes(c.axis.law, `L'attuatore ${c.name}`, [c.id], false);
      if (L >= 1e-6 && c.axis.law.some((s) => L + s.to <= 0)) err(`L'attuatore ${c.name} dovrebbe accorciarsi più della sua lunghezza.`, [c.id]);
      continue;
    }
    if (!(c.stroke > 0)) err(`Il cilindro ${c.name} ha corsa zero.`, [c.id]);
    else if (c.from === "out" && c.stroke >= L) err(`La corsa del cilindro ${c.name} è più lunga del cilindro disegnato con lo stelo fuori.`, [c.id]);
    if (!(c.program.out > 0 && c.program.back > 0)) err(`Il cilindro ${c.name} ha un tempo di andata o di ritorno nullo.`, [c.id]);
  }

  for (const c of doc.cams) {
    const roll = pointOf(doc, c.point)!.name, m = camMotion(doc, c), sum = c.law.reduce((a, s) => a + s.deg, 0), f = followerOf(doc, c);
    if (!f) { err(`Il rullo ${roll} della camma ${c.name} deve stare su una guida fissa o su un'asta con una cerniera a telaio.`, [c.point]); continue; }
    const rule = camLaw(doc, c);
    if (typeof rule === "string") { err(rule, [c.id]); continue; }
    if (!camTypes(c).includes(c.type)) { err(`La camma ${c.name} non può essere di questo tipo perché trasla: scegline un altro.`, [c.id]); continue; }
    if (!m) {
      err(c.linear && !isPlate(doc, c) ? `La camma lineare ${c.name} può girare: il suo corpo deve avere due punti su guide fisse parallele.`
        : c.type === "twin" ? `Il secondo rullo della camma ${c.name} non arriva sulla sua camma: cambia il raggio base 2.`
        : `La camma ${c.name} non può spingere il rullo ${roll}: nella posizione disegnata si muove di lato rispetto alla camma.`, [c.id, c.point]);
      continue;
    }
    if (!c.linear && Math.abs(sum - 360) > 1e-6) err(`I tratti della camma ${c.name} fanno ${Math.round(sum * 100) / 100}° invece di 360°.`, [c.id]);
    if (!(m.base > 0)) { err(`${c.linear ? "L'altezza" : "Il raggio"} base della camma ${c.name} è null${c.linear ? "a o negativa" : "o o negativo"}: allontana il rullo dalla camma.`, [c.id]); continue; }
    const r = camReport(c, m), n = (v: number) => v.toFixed(1).replace(".", ","), at = `${n(r.radiusAt)}${c.linear ? " mm" : "°"}`;
    if (c.type === "rib") {
      if (!c.linear && !(m.base - c.rib! - 2 * c.roller > 0)) { err(`Il rullo interno della camma a nervatura ${c.name} non sta tra la nervatura e il centro: aumenta il raggio base.`, [c.id]); continue; }
      const thin = ribRange(c, m)[0];
      if (r.radius >= 0 && thin < 0.5 * c.rib!) warn(`La nervatura della camma ${c.name} si assottiglia fino a ${n(thin)} mm. Aumenta il raggio base o lo spessore, o allunga il tratto.`, [c.id]);
    }
    if (r.radius < 0) warn(`La camma ${c.name} ha un sottotaglio a ${at}: il rullo non può seguire la legge. Aumenta il raggio base, riduci il rullo o allunga il tratto.`, [c.id]);
    if (r.press > pressLimit(m)) warn(`L'angolo di pressione della camma ${c.name} arriva a ${n(r.press)}° (consigliato fino a ${pressLimit(m)}°): il cedente può impuntarsi. Aumenta il raggio base o allunga il tratto.`, [c.id]);
  }

  const drivers = driverIds(doc).length;
  if (!doc.links.length) {
    return { dof: 0, drivers, issues: [...issues, { level: "warning", text: "Il foglio non ha aste: disegnane una o parti da un meccanismo pronto.", ids: [] }], ok: false };
  }
  const s = buildSystem(doc);
  const J = jacobian(s, s.q0, 0);
  const free = J.slice(0, J.length - s.motorRows);
  const r = rank(free), rAll = rank(J);
  const dof = s.n - r, shared = doc.motors.length - motorGroups(doc).length;

  if (!issues.some((i) => i.level === "error")) {
    if (!doc.points.some((p) => p.kind === "ground") && !doc.guides.some((g) => g.on.type === "ground")) {
      err("Manca il telaio: fissa almeno una cerniera.");
    } else if (dof === 0) err("Il meccanismo è bloccato: ha 0 gradi di libertà. Togli un'asta, una cerniera a telaio o una guida" + (shaftGroups(doc).some((g) => g.length > 1) ? ", oppure rendi folle un elemento calettato." : "."));
    else if (!drivers) err("Manca il motore: mettilo su una cerniera a telaio, oppure usa un cilindro o un attuatore lineare.");
    else if (rAll - r < s.motorRows) err(activeMotions(doc).length ? "Il movimento voluto non si può imporre: è già determinato dal resto del meccanismo, oppure la posizione disegnata è un punto morto." : "C'è un azionamento di troppo, oppure la posizione disegnata è un punto morto.",
      [...doc.motions.map((w) => targetId(w.on)), ...doc.motors.map((m) => m.pivot), ...doc.cylinders.map((c) => c.id), ...doc.slides.map((s) => s.point)]);
    else if (rAll < s.n) err(`I gradi di libertà sono ${dof - shared} ma gli azionamenti sono ${drivers - shared}: ${dof - drivers === 1 ? "manca un vincolo o un motore" : `mancano ${dof - drivers} vincoli o motori`}.`);
  }
  return { dof: dof - Math.min(shared, Math.max(0, dof - 1)), drivers: drivers - shared, issues, ok: !issues.some((i) => i.level === "error") };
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
  if (doc.motors.length !== 1 || doc.cylinders.length || doc.cams.length || doc.guides.some((g) => g.on.type === "slot")) return null;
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
