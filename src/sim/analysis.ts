/** Gradi di libertà e controllo del meccanismo. */
import { corePoints, type MechDoc, dist, guideOf, linkOf, pointOf, slotOf, usedPoints } from "../model/doc";
import { slotPath } from "../model/slots";
import { camMotion, camReport, camTypes, followerOf, isPlate, pressLimit } from "./cam";
import type { Cycle, Sample } from "./cycle";
import { buildSystem, jacobian, rank } from "./system";

export interface Issue { level: "error" | "warning"; text: string; ids: string[] }
export interface Analysis {
  /** gradi di libertà senza i motori */
  dof: number;
  /** azionamenti: motori e cilindri */
  drivers: number;
  issues: Issue[];
  /** si può simulare */
  ok: boolean;
}

export function analyse(doc: MechDoc): Analysis {
  const issues: Issue[] = [];
  const err = (text: string, ids: string[] = []) => issues.push({ level: "error", text, ids });
  const warn = (text: string, ids: string[] = []) => issues.push({ level: "warning", text, ids });

  for (const l of doc.links) {
    const pts = l.points.map((id) => pointOf(doc, id)!);
    if (pts.length === 2 && dist(pts[0]!, pts[1]!) < 1e-6) err(`L'asta ${l.name} ha lunghezza nulla.`, [l.id]);
    else if (pts.every((p) => pts.every((o) => dist(p, o) < 1e-6))) err(`I punti del corpo ${l.name} coincidono.`, [l.id]);
  }
  const used = usedPoints(doc);
  for (const p of doc.points) if (!used.has(p.id)) warn(`Il punto ${p.name} non è collegato a nessuna asta e a nessun cilindro.`, [p.id]);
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
  for (const m of doc.motors) {
    const name = pointOf(doc, m.pivot)!.name;
    if (m.swing) {
      if (!m.swing.angle) err(`Il motore in ${name} ha corsa zero.`, [m.pivot]);
      if (!(m.swing.program.out > 0 && m.swing.program.back > 0)) err(`Il motore in ${name} ha un tempo di andata o di ritorno nullo.`, [m.pivot]);
    } else if (!m.rpm) err(`Il motore in ${name} ha velocità zero.`, [m.pivot]);
  }
  for (const c of doc.cylinders) {
    const L = dist(pointOf(doc, c.a)!, pointOf(doc, c.b)!);
    if (L < 1e-6) err(`Il cilindro ${c.name} ha lunghezza nulla.`, [c.id]);
    else if (!(c.stroke > 0)) err(`Il cilindro ${c.name} ha corsa zero.`, [c.id]);
    else if (c.from === "out" && c.stroke >= L) err(`La corsa del cilindro ${c.name} è più lunga del cilindro disegnato con lo stelo fuori.`, [c.id]);
    if (!(c.program.out > 0 && c.program.back > 0)) err(`Il cilindro ${c.name} ha un tempo di andata o di ritorno nullo.`, [c.id]);
  }

  for (const c of doc.cams) {
    const roll = pointOf(doc, c.point)!.name, m = camMotion(doc, c), sum = c.law.reduce((a, s) => a + s.deg, 0), f = followerOf(doc, c);
    if (!f) { err(`Il rullo ${roll} della camma ${c.name} deve stare su una guida fissa o su un'asta con una cerniera a telaio.`, [c.point]); continue; }
    if (!camTypes(doc, c).includes(c.type)) { err(`La camma ${c.name} non può essere di questo tipo ${c.linear ? "perché trasla: scegline un altro" : "se al suo centro sono fissati altri pezzi: il tamburo gira fuori dal piano"}.`, [c.id]); continue; }
    if (!m) {
      err(c.linear && !isPlate(doc, c) ? `La camma lineare ${c.name} può girare: il suo corpo deve avere due punti su guide fisse parallele.`
        : c.type === "twin" ? `Il secondo rullo della camma ${c.name} non arriva sulla sua camma: cambia il raggio base 2.`
        : `La camma ${c.name} non può spingere il rullo ${roll}: nella posizione disegnata si muove di lato rispetto alla camma.`, [c.id, c.point]);
      continue;
    }
    if (!c.linear && Math.abs(sum - 360) > 1e-6) err(`I tratti della camma ${c.name} fanno ${Math.round(sum * 100) / 100}° invece di 360°.`, [c.id]);
    if (!(m.base > 0)) { err(`${c.linear ? "L'altezza" : "Il raggio"} base della camma ${c.name} è null${c.linear ? "a o negativa" : "o o negativo"}: allontana il rullo dalla camma.`, [c.id]); continue; }
    const r = camReport(c, m), n = (v: number) => v.toFixed(1).replace(".", ","), at = `${n(r.radiusAt)}${c.linear ? " mm" : "°"}`;
    if (c.type === "ring" && r.lift * m.unit >= m.pitch) { err(`L'alzata della camma interna ${c.name} porta il rullo oltre il centro: riducila o aumenta il raggio base.`, [c.id]); continue; }
    if (m.axis && r.aside > 0.4 * c.drum!) { const text = `Il rullo della camma a verme ${c.name} si scosta di ${n(r.aside)} mm dall'asse del tamburo`; if (r.aside >= c.drum!) { err(`${text}: ne esce. Allinealo al centro o allunga la leva.`, [c.id]); continue; } warn(`${text}: la gola calcolata è approssimata. Allinealo al centro o allunga la leva.`, [c.id]); }
    if (r.radius < 0) warn(`La camma ${c.name} ha un sottotaglio a ${at}: il rullo non può seguire la legge. Aumenta il raggio ${m.axis ? "del tamburo" : "base"}, riduci il rullo o allunga il tratto.`, [c.id]);
    if (r.press > pressLimit(m)) warn(`L'angolo di pressione della camma ${c.name} arriva a ${n(r.press)}° (consigliato fino a ${pressLimit(m)}°): il cedente può impuntarsi. Aumenta il raggio ${m.axis ? "del tamburo" : "base"} o allunga il tratto.`, [c.id]);
  }

  const drivers = doc.motors.length + doc.cylinders.length;
  if (!doc.links.length) {
    return { dof: 0, drivers, issues: [...issues, { level: "warning", text: "Il foglio non ha aste: disegnane una o parti da un meccanismo pronto.", ids: [] }], ok: false };
  }
  const s = buildSystem(doc);
  const J = jacobian(s, s.q0, 0);
  const free = J.slice(0, J.length - s.motorRows);
  const r = rank(free), rAll = rank(J);
  const dof = s.n - r;

  if (!issues.some((i) => i.level === "error")) {
    if (!doc.points.some((p) => p.kind === "ground") && !doc.guides.some((g) => g.on.type === "ground")) {
      err("Manca il telaio: fissa almeno una cerniera.");
    } else if (dof === 0) err("Il meccanismo è bloccato: ha 0 gradi di libertà. Togli un'asta, una cerniera a telaio o una guida.");
    else if (!drivers) err("Manca il motore: mettilo su una cerniera a telaio, oppure usa un cilindro.");
    else if (rAll - r < s.motorRows) err("C'è un motore o un cilindro di troppo, oppure la posizione disegnata è un punto morto.", [...doc.motors.map((m) => m.pivot), ...doc.cylinders.map((c) => c.id)]);
    else if (rAll < s.n) err(`I gradi di libertà sono ${dof} ma motori e cilindri sono ${drivers}: ${dof - drivers === 1 ? "manca un vincolo o un motore" : `mancano ${dof - drivers} vincoli o motori`}.`);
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
