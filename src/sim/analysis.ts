/** Gradi di libertà e controllo del meccanismo. */
import { type MechDoc, dist, guideOf, linkOf, pointOf } from "../model/doc";
import { buildSystem, jacobian, rank } from "./system";

export interface Issue { level: "error" | "warning"; text: string; ids: string[] }
export interface Analysis {
  /** gradi di libertà senza i motori */
  dof: number;
  motors: number;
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
  const used = new Set(doc.links.flatMap((l) => l.points));
  for (const p of doc.points) if (!used.has(p.id)) warn(`Il punto ${p.name} non è collegato a nessuna asta.`, [p.id]);
  for (const g of doc.guides) {
    const p = pointOf(doc, g.point)!;
    if (p.kind === "ground") err(`Il punto ${p.name} è a telaio e non può scorrere su una guida.`, [p.id]);
    if (g.on.type === "link" && dist(pointOf(doc, g.on.a)!, pointOf(doc, g.on.b)!) < 1e-6) err(`La guida di ${p.name} non ha direzione: i suoi due punti coincidono.`, [p.id]);
  }
  for (const m of doc.motors) if (!m.rpm) err(`Il motore in ${pointOf(doc, m.pivot)!.name} ha velocità zero.`, [m.pivot]);

  if (!doc.links.length) {
    return { dof: 0, motors: doc.motors.length, issues: [...issues, { level: "warning", text: "Il foglio non ha aste: disegnane una o parti da un meccanismo pronto.", ids: [] }], ok: false };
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
    else if (!doc.motors.length) err("Manca il motore: mettilo su una cerniera a telaio.");
    else if (rAll - r < s.motorRows) err("C'è un motore di troppo, oppure la posizione disegnata è un punto morto per il motore.", doc.motors.map((m) => m.pivot));
    else if (rAll < s.n) err(`I gradi di libertà sono ${dof} ma i motori ${doc.motors.length}: ${dof - doc.motors.length === 1 ? "manca un vincolo o un motore" : `mancano ${dof - doc.motors.length} vincoli o motori`}.`);
  }
  return { dof, motors: doc.motors.length, issues, ok: !issues.some((i) => i.level === "error") };
}

/** nomi delle famiglie più comuni: quadrilatero (regola di Grashof) e manovellismo di spinta */
export function describe(doc: MechDoc): string | null {
  if (doc.motors.length !== 1) return null;
  const len = (id: string) => { const l = linkOf(doc, id)!; return dist(pointOf(doc, l.points[0]!)!, pointOf(doc, l.points[1]!)!); };
  const crank = linkOf(doc, doc.motors[0]!.link)!, o = pointOf(doc, doc.motors[0]!.pivot)!;
  // si guarda la catena manovella → biella → bilanciere (o corsoio), qualunque cosa ci sia attaccata dopo
  for (const b of crank.points.filter((p) => p !== o.id)) for (const rod of doc.links) {
    if (rod === crank || !rod.points.includes(b)) continue;
    for (const c of rod.points.filter((p) => p !== b)) {
      const B = pointOf(doc, b)!, C = pointOf(doc, c)!, g = guideOf(doc, c);
      if (doc.links.length !== 2 && doc.links.length !== 3) continue;
      if (g?.on.type === "ground" && doc.links.length === 2) {
        const th = (g.on.angle * Math.PI) / 180;
        const e = Math.abs(-Math.sin(th) * (o.x - C.x) + Math.cos(th) * (o.y - C.y));
        return e < 1e-6 ? "Manovellismo di spinta centrato" : "Manovellismo di spinta eccentrico (deviato)";
      }
      const rocker = doc.links.find((l) => l !== rod && l !== crank && l.points.includes(c) && l.points.some((p) => p !== c && pointOf(doc, p)!.kind === "ground"));
      if (!rocker || crank.points.length !== 2 || rocker.points.length !== 2) continue;
      const D = pointOf(doc, rocker.points.find((p) => p !== c)!)!;
      const f = dist(o, D), a = len(crank.id), r = dist(B, C), k = len(rocker.id);
      const all = [f, a, r, k].sort((x, y) => x - y) as [number, number, number, number];
      const d = all[0] + all[3] - all[1] - all[2], eps = 1e-6 * all[3];
      if (d > eps) return "Quadrilatero a doppio bilanciere (non di Grashof)";
      if (Math.abs(d) <= eps) return Math.abs(a - k) <= eps && Math.abs(f - r) <= eps ? "Parallelogramma articolato" : "Quadrilatero al limite di Grashof";
      if (all[0] >= f - eps) return "Quadrilatero a doppia manovella";
      if (all[0] >= r - eps) return "Quadrilatero a doppio bilanciere (di Grashof)";
      return a <= all[0] + eps ? "Quadrilatero manovella-bilanciere" : "Quadrilatero bilanciere-manovella";
    }
  }
  return null;
}
