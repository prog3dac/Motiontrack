/**
 * Equazioni di vincolo del meccanismo in coordinate dei punti, Φ(q, t) = 0, con lo jacobiano
 * e i termini che servono per velocità e accelerazioni. Tutte le equazioni sono in millimetri
 * e hanno derivate dell'ordine di 1, così una sola tolleranza vale per tutte.
 *
 * Le stesse formule sono spiegate in docs/manuale/calcoli.md.
 */
import { corePoints, guideOf, type MechDoc, linkOf, type MMotion, motionDrivers, motionOf, slotOf, usedPoints } from "../model/doc";
import { beltRatio, wheelShaft } from "../model/belts";
import { linksOn, shaftGroups } from "../model/shafts";
import { slotPath } from "../model/slots";
import { type CamContact, camMotion } from "./cam";
import { looseMotions } from "./camlaw";
import { cylinderDrive, type Motion, motorDrive, runLaw, targetLaw } from "./drive";

export type Vec = Float64Array;

/** riga dello jacobiano: coppie (coordinata, derivata) */
export interface Row {
  /** corpo o cilindro che esercita la forza del vincolo; null per le guide a telaio */
  owner: string | null;
  /** equazione di un albero in una trasmissione: agisce sul suo angolo, e non è una guida */
  shaft?: true;
  /** riga di una guida o di un'asola: il punto che scorre */
  guide?: string;
  /** riga del contatto di una camma */
  cam?: string;
  /** contatto opposto, per le camme che ne hanno due: prende il posto di `jac` quando la spinta cambia lato */
  mate?: Row["jac"];
  /** corpo del cedente a cui va la spinta del contatto opposto; `side` riconosce le coordinate della camma */
  body?: string;
  side?(coord: number): boolean;
  phi(q: Vec, t: number): number;
  jac(q: Vec, t: number, add: (coord: number, v: number) => void): void;
  /** −∂Φ/∂t: termine noto delle velocità (0 se il vincolo non dipende dal tempo) */
  nu?(q: Vec, t: number): number;
  /** termine noto delle accelerazioni: J·q̈ = γ(q, q̇, t) */
  gamma?(q: Vec, v: Vec, t: number): number;
  /** vincolo tra due corpi calettati: la parte di `jac` che spetta a ciascuno */
  parts?: { owner: string; jac: Row["jac"] }[];
}

export type DriverType = "motor" | "cylinder" | "slide";

export interface System {
  /** coordinate di tutti i punti nella posizione disegnata: x0, y0, x1, y1… Dopo i punti, la rotazione degli alberi con una trasmissione (`turns`) */
  q0: Vec;
  /** per ogni coordinata, la sua colonna tra le incognite; −1 se il punto è fermo */
  col: Int32Array;
  /** numero di incognite */
  n: number;
  rows: Row[];
  /**
   * quante delle righe (le ultime) sono degli azionamenti: motori, cilindri, attuatori su guida. Al posto di un azionamento
   * ricavato da un movimento voluto c'è l'equazione del movimento
   */
  motorRows: number;
  /** dimensione caratteristica in mm, per le tolleranze */
  size: number;
  index: Map<string, number>;
  turns: Turns;
  /** elemento di ogni riga di azionamento e braccio che trasforma la forza del vincolo in coppia (mm) o in spinta (1) */
  drivers: { id: string; type: DriverType; arm(q: Vec): number;
    /** derivate della sua equazione, anche se il moto lo dà un movimento voluto: servono per le forze */
    jac: Row["jac"];
    /** movimento voluto da cui si ricava */
    motion?: string }[];
  /** perni nelle asole: quanto manca all'estremo più vicino, mm (negativo se è uscito) */
  stops: { point: string; slot: string; margin(q: Vec): number }[];
  /** una camma ha tratti a velocità costante: agli estremi la velocità del cedente cambia di colpo */
  kinks: boolean;
}

/** per ogni albero con una trasmissione, la sua coordinata: rotazione in radianti dalla posizione disegnata per `r`, così è in mm come le altre e conta anche i giri */
export type Turns = Map<string, { i: number; r: number }>;

/** gruppi di alberi collegati da trasmissioni che muovono almeno un elemento. Un albero da solo gira libero, e non serve al calcolo */
function shaftNets(doc: MechDoc): string[][] {
  const nets: string[][] = [];
  for (const b of doc.belts) {
    const on = b.wheels.flatMap((w) => wheelShaft(doc, w) ?? []), near = nets.filter((n) => n.some((s) => on.includes(s)));
    for (const n of near) nets.splice(nets.indexOf(n), 1);
    nets.push([...new Set([...near.flat(), ...on])]);
  }
  return nets.filter((n) => n.length > 1 && n.some((s) => linksOn(doc, s).length));
}

/** base del riferimento di un corpo: i suoi primi due punti, oppure i due più lontani se i primi sono troppo vicini */
export function basePair(doc: MechDoc, linkId: string): [string, string] {
  const l = linkOf(doc, linkId)!;
  const pts = l.points.map((id) => doc.points.find((p) => p.id === id)!);
  let best: [string, string] = [l.points[0]!, l.points[1]!], d = -1;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const e = Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y);
    if (e > d + 1e-9) { d = e; best = [pts[i]!.id, pts[j]!.id]; }
  }
  const first = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
  return first > 0.05 * d ? [l.points[0]!, l.points[1]!] : best;
}

/** coordinate di un punto nel riferimento del corpo, in mm: lungo la base e perpendicolare (a sinistra) */
export function localOf(doc: MechDoc, linkId: string, pointId: string, shape?: ReadonlyMap<string, XY>): [number, number] {
  const [a, b, p] = [...basePair(doc, linkId), pointId].map((id) => shape?.get(id) ?? doc.points.find((q) => q.id === id)! as XY) as [XY, XY, XY];
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, rx = p.x - a.x, ry = p.y - a.y;
  return [(rx * dx + ry * dy) / L, (dx * ry - dy * rx) / L];
}
export interface XY { x: number; y: number }

/** misure diverse da quelle disegnate: distanza tra i punti base di un corpo, o posizione di un altro suo punto */
export interface Override { link: string; length?: number; local?: { point: string; u: number; v: number };
  /** tutta la forma: posizioni dei punti del corpo in un riferimento qualsiasi */
  shape?: ReadonlyMap<string, XY> }

export function buildSystem(doc: MechDoc, change?: Override): System {
  const N = doc.points.length;
  const index = new Map(doc.points.map((p, i) => [p.id, i]));
  const netted = shaftNets(doc).flat(), M = 2 * N + netted.length, q0 = new Float64Array(M);
  doc.points.forEach((p, i) => { q0[2 * i] = p.x; q0[2 * i + 1] = p.y; });

  // un punto mobile senza aste né guide resta dov'è: non è un grado di libertà del meccanismo
  const used = usedPoints(doc);
  const col = new Int32Array(M).fill(-1);
  let n = 0;
  doc.points.forEach((p, i) => {
    if (p.kind === "ground" || !used.has(p.id)) return;
    col[2 * i] = n++; col[2 * i + 1] = n++;
  });

  for (let i = 2 * N; i < M; i++) col[i] = n++;

  const rows: Row[] = [];
  const at = (id: string) => index.get(id)! * 2;
  let size = 1;

  for (const l of doc.links) {
    const [ida, idb] = basePair(doc, l.id);
    const a = at(ida), b = at(idb);
    const dx = q0[b]! - q0[a]!, dy = q0[b + 1]! - q0[a + 1]!;
    const drawn = Math.hypot(dx, dy);
    const ov = change?.link === l.id ? change : undefined;
    const sh = ov?.shape, L = ov?.length ?? (sh ? Math.hypot(sh.get(idb)!.x - sh.get(ida)!.x, sh.get(idb)!.y - sh.get(ida)!.y) : drawn);
    if (!(L > 1e-9) || !(drawn > 1e-9)) continue; // asta di lunghezza nulla: la segnala la validazione
    size = Math.max(size, L);
    // distanza costante: (|d|² − L²) / 2L = 0
    rows.push({
      owner: l.id,
      phi: (q) => ((q[b]! - q[a]!) ** 2 + (q[b + 1]! - q[a + 1]!) ** 2 - L * L) / (2 * L),
      jac: (q, _t, add) => {
        const ex = (q[b]! - q[a]!) / L, ey = (q[b + 1]! - q[a + 1]!) / L;
        add(b, ex); add(b + 1, ey); add(a, -ex); add(a + 1, -ey);
      },
      gamma: (_q, v) => -((v[b]! - v[a]!) ** 2 + (v[b + 1]! - v[a + 1]!) ** 2) / L,
    });
    // gli altri punti hanno coordinate costanti nel riferimento del corpo: P = A + α·d + β·d⊥
    for (const id of l.points) {
      if (id === ida || id === idb) continue;
      const p = at(id);
      const [u, v] = ov?.local?.point === id ? [ov.local.u, ov.local.v] : localOf(doc, l.id, id, sh);
      const al = u / L, be = v / L;
      rows.push({
        owner: l.id,
        phi: (q) => q[p]! - q[a]! - al * (q[b]! - q[a]!) + be * (q[b + 1]! - q[a + 1]!),
        jac: (_q, _t, add) => { add(p, 1); add(a, al - 1); add(b, -al); add(b + 1, be); add(a + 1, -be); },
      }, {
        owner: l.id,
        phi: (q) => q[p + 1]! - q[a + 1]! - al * (q[b + 1]! - q[a + 1]!) - be * (q[b]! - q[a]!),
        jac: (_q, _t, add) => { add(p + 1, 1); add(a + 1, al - 1); add(b + 1, -al); add(b, -be); add(a, be); },
      });
    }
  }

  // --- alberi: gli elementi calettati tengono tra loro l'angolo disegnato ---
  for (const g of shaftGroups(doc)) for (const l of g.slice(1)) {
    const [a, b] = basePair(doc, g[0]!.id).map(at) as [number, number], [c, d] = basePair(doc, l.id).map(at) as [number, number];
    const ux = q0[b]! - q0[a]!, uy = q0[b + 1]! - q0[a + 1]!, wx = q0[d]! - q0[c]!, wy = q0[d + 1]! - q0[c + 1]!, U = Math.hypot(ux, uy), W = Math.hypot(wx, wy);
    if (!(U > 1e-9) || !(W > 1e-9)) continue;
    const cs = (ux * wx + uy * wy) / (U * W), sn = (ux * wy - uy * wx) / (U * W), S = Math.max(U, W);
    // (u × w)·cos θ − (u · w)·sin θ = 0, con u e w direzioni dei due corpi e θ angolo di calettamento
    const f = (p: Vec, r: Vec) => { const x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, X = r[d]! - r[c]!, Y = r[d + 1]! - r[c + 1]!; return ((x * Y - y * X) * cs - (x * X + y * Y) * sn) / S; };
    const first: Row["jac"] = (q, _t, add) => { const X = (q[d]! - q[c]!) / S, Y = (q[d + 1]! - q[c + 1]!) / S, gx = Y * cs - X * sn, gy = -X * cs - Y * sn; add(b, gx); add(b + 1, gy); add(a, -gx); add(a + 1, -gy); };
    const second: Row["jac"] = (q, _t, add) => { const x = (q[b]! - q[a]!) / S, y = (q[b + 1]! - q[a + 1]!) / S, hx = -y * cs - x * sn, hy = x * cs - y * sn; add(d, hx); add(d + 1, hy); add(c, -hx); add(c + 1, -hy); };
    rows.push({ owner: l.id, phi: (q) => f(q, q), jac: (q, t, add) => { first(q, t, add); second(q, t, add); }, gamma: (_q, v) => -2 * f(v, v), parts: [{ owner: g[0]!.id, jac: first }, { owner: l.id, jac: second }] });
  }

  // --- trasmissioni: ogni albero ha il suo angolo, e tra due alberi gli angoli stanno in un rapporto costante ---
  const R = size, turns: Turns = new Map(netted.map((s, i) => [s, { i: 2 * N + i, r: R }]));
  for (const [id, { i }] of turns) {
    const l = linksOn(doc, id)[0], p = l && at(doc.shafts.find((s) => s.id === id)!.at), k = l && farthest(l.id, p!);
    if (l && k !== null) rows.push(turned(l.id, p!, k!, i));
  }
  for (const b of doc.belts) {
    const [a, ...rest] = b.wheels.flatMap((w) => { const t = turns.get(wheelShaft(doc, w) ?? ""); return t ? [{ w, i: t.i }] : []; });
    for (const o of rest) {
      const k = beltRatio(a!.w, o.w), c = 1 / Math.max(1, Math.abs(k));
      rows.push({ owner: null, shaft: true, phi: (q) => c * (q[o.i]! - k * q[a!.i]!), jac: (_q, _t, add) => { add(o.i, c); add(a!.i, -c * k); } });
    }
  }
  /** punto del corpo più lontano dal centro `p`, che ne segue la rotazione */
  function farthest(link: string, p: number): number | null {
    let far: number | null = null, d = 0;
    for (const id of corePoints(doc, linkOf(doc, link)!)) {
      const e = Math.hypot(q0[at(id)]! - q0[p]!, q0[at(id) + 1]! - q0[p + 1]!);
      if (e > d) { d = e; far = at(id); }
    }
    return far;
  }
  /** la direzione da `p` a `k` ha girato quanto dice la coordinata `i` del suo albero */
  function turned(link: string, p: number, k: number, i: number): Row {
    const th0 = Math.atan2(q0[k + 1]! - q0[p + 1]!, q0[k]! - q0[p]!), cs = (q: Vec) => { const th = th0 + q[i]! / R; return [Math.cos(th), Math.sin(th)] as const; };
    return {
      owner: link, shaft: true,
      phi: (q) => { const [c, s] = cs(q); return c * (q[k + 1]! - q[p + 1]!) - s * (q[k]! - q[p]!); },
      jac: (q, _t, add) => { const [c, s] = cs(q); add(k + 1, c); add(p + 1, -c); add(k, -s); add(p, s); add(i, -(s * (q[k + 1]! - q[p + 1]!) + c * (q[k]! - q[p]!)) / R); },
      gamma: (q, v) => {
        const [c, s] = cs(q), w = v[i]! / R;
        return w * w * (c * (q[k + 1]! - q[p + 1]!) - s * (q[k]! - q[p]!)) + 2 * w * (s * (v[k + 1]! - v[p + 1]!) + c * (v[k]! - v[p]!));
      },
    };
  }

  const stops: System["stops"] = [];
  for (const g of doc.guides) {
    const p = at(g.point);
    if (g.on.type === "slot") {
      const sl = slotOf(doc, g.on.slot)!, sh = change?.link === sl.link ? change.shape : undefined;
      const a = at(sl.a), b = at(sl.b), c = sl.c ? at(sl.c) : -1, xy = (q: Vec, i: number) => ({ x: q[i]!, y: q[i + 1]! });
      const pt = (id: string) => sh?.get(id) ?? xy(q0, at(id));
      stops.push({ point: g.point, slot: sl.id, margin: (q) => { const w = slotPath(xy(q, a), xy(q, b), c < 0 ? undefined : xy(q, c)), t = w.along(xy(q, p)); return Math.min(t, w.length - t); } });
      if (c >= 0) {
        // asola ad arco: distanza costante dal centro
        const R = Math.hypot(pt(sl.a).x - pt(sl.c!).x, pt(sl.a).y - pt(sl.c!).y);
        if (!(R > 1e-9)) continue;
        rows.push({
          guide: g.point, owner: sl.link,
          phi: (q) => ((q[p]! - q[c]!) ** 2 + (q[p + 1]! - q[c + 1]!) ** 2 - R * R) / (2 * R),
          jac: (q, _t, add) => { const ex = (q[p]! - q[c]!) / R, ey = (q[p + 1]! - q[c + 1]!) / R; add(p, ex); add(p + 1, ey); add(c, -ex); add(c + 1, -ey); },
          gamma: (_q, v) => -((v[p]! - v[c]!) ** 2 + (v[p + 1]! - v[c + 1]!) ** 2) / R,
        });
        continue;
      }
    }
    if (g.on.type === "ground") {
      const th = (g.on.angle * Math.PI) / 180, nx = -Math.sin(th), ny = Math.cos(th);
      const x0 = q0[p]!, y0 = q0[p + 1]!;
      rows.push({
        guide: g.point, owner: null,
        phi: (q) => nx * (q[p]! - x0) + ny * (q[p + 1]! - y0),
        jac: (_q, _t, add) => { add(p, nx); add(p + 1, ny); },
      });
    } else {
      // retta di un corpo, o asse di un'asola diritta: il perno di un'asola sta sempre sull'asse
      const sl = g.on.type === "slot" ? slotOf(doc, g.on.slot)! : null, on = g.on.type === "link" ? g.on : { link: sl!.link, a: sl!.a, b: sl!.b };
      const a = at(on.a), b = at(on.b);
      const dx0 = q0[b]! - q0[a]!, dy0 = q0[b + 1]! - q0[a + 1]!;
      const L = Math.hypot(dx0, dy0);
      if (!(L > 1e-9)) continue;
      // distanza dalla retta a–b uguale a quella disegnata (0 se il punto è sulla retta)
      const h = sl ? 0 : (dx0 * (q0[p + 1]! - q0[a + 1]!) - dy0 * (q0[p]! - q0[a]!)) / L;
      rows.push({
        guide: g.point, owner: on.link,
        phi: (q) => ((q[b]! - q[a]!) * (q[p + 1]! - q[a + 1]!) - (q[b + 1]! - q[a + 1]!) * (q[p]! - q[a]!)) / L - h,
        jac: (q, _t, add) => {
          const dx = q[b]! - q[a]!, dy = q[b + 1]! - q[a + 1]!, rx = q[p]! - q[a]!, ry = q[p + 1]! - q[a + 1]!;
          add(b, ry / L); add(b + 1, -rx / L); add(p, -dy / L); add(p + 1, dx / L);
          add(a, (dy - ry) / L); add(a + 1, (rx - dx) / L);
        },
        gamma: (_q, v) => -2 * ((v[b]! - v[a]!) * (v[p + 1]! - v[a + 1]!) - (v[b + 1]! - v[a + 1]!) * (v[p]! - v[a]!)) / L,
      });
    }
  }

  // --- camme: il punto di contatto del cedente segue la legge, misurato lungo la normale ---
  let kinks = false;
  for (const c of doc.cams) {
    const m = camMotion(doc, c);
    if (!m) continue; // la segnala la validazione
    const o = at(c.pivot), p = at(c.point), w = at(m.mark), b = m.body ? at(m.body.point) : p, { dir, phase, along } = m;
    const ox = q0[o]!, oy = q0[o + 1]!, ux = q0[w]! - ox, uy = q0[w + 1]! - oy, U2 = ux * ux + uy * uy;
    size = Math.max(size, m.pitch);
    kinks ||= m.law.kinks;
    /** quanto è avanzata la camma, e il contatto corrispondente */
    const place = (q: Vec, k: CamContact) => {
      const dx = q[w]! - q[o]!, dy = q[w + 1]! - q[o + 1]!, turn = m.linear ? (q[o]! - ox) * along.x + (q[o + 1]! - oy) * along.y : dir * Math.atan2(ux * dy - uy * dx, ux * dx + uy * dy);
      return { dx, dy, L2: dx * dx + dy * dy, turn, k: k.at(phase + turn) };
    };
    // il punto di contatto K è fissato al corpo del cedente (al, be); passando dalla normale la forza del vincolo è quella di contatto
    const push = (k: CamContact): Row["jac"] => (q, _t, add) => {
      const { dx, dy, L2, turn, k: c1 } = place(q, k), { nx, ny, al, be } = c1, gx = al * nx + be * ny, gy = al * ny - be * nx;
      add(p, nx - gx); add(p + 1, ny - gy); add(b, gx); add(b + 1, gy);
      if (m.linear) {
        // la reazione sulla camma agisce nello stesso punto, riportata ai suoi due punti guidati
        const kx = c1.x - turn * along.x, ky = c1.y - turn * along.y, a2 = (kx * ux + ky * uy) / U2, b2 = (ky * ux - kx * uy) / U2, hx = a2 * nx + b2 * ny, hy = a2 * ny - b2 * nx;
        add(o, hx - nx); add(o + 1, hy - ny); add(w, -hx); add(w + 1, -hy);
      } else {
        const g = (-dir * (nx * c1.dx + ny * c1.dy)) / L2;
        add(o, -nx + g * dy); add(o + 1, -ny - g * dx); add(w, -g * dy); add(w + 1, g * dx);
      }
    };
    const cam = new Set([o, o + 1, w, w + 1]);
    rows.push({
      owner: c.link, cam: c.id,
      ...(m.mate ? { mate: push(m.mate) } : {}), ...(m.body && m.mate ? { body: m.body.link, side: (i: number) => cam.has(i) } : {}),
      phi: (q) => {
        const { k, turn } = place(q, m), rx = q[b]! - q[p]!, ry = q[b + 1]! - q[p + 1]!;
        // origine del profilo: il centro della camma, o il punto da cui una lineare è partita
        const cx = q[o]! - (m.linear ? turn * along.x : 0), cy = q[o + 1]! - (m.linear ? turn * along.y : 0);
        return (q[p]! + k.al * rx - k.be * ry - cx - k.x) * k.nx + (q[p + 1]! + k.al * ry + k.be * rx - cy - k.y) * k.ny;
      },
      jac: push(m),
      gamma: (q, v) => {
        const { dx, dy, L2, k } = place(q, m), om = m.linear ? v[o]! * along.x + v[o + 1]! * along.y : (dx * (v[w + 1]! - v[o + 1]!) - dy * (v[w]! - v[o]!)) / L2;
        return om * om * (k.nx * k.ddx + k.ny * k.ddy);
      },
    });
  }

  // --- azionamenti: gli unici vincoli che dipendono dal tempo ---
  const drivers: System["drivers"] = [];
  /** un azionamento entra con la sua equazione, oppure con quella del movimento da cui si ricava */
  const drive = (id: string, type: DriverType, arm: (q: Vec) => number, own: Row, free: Row["jac"] = own.jac) => {
    const w = motionOf(doc, id), row = w && motionRow(w, motionDrivers(w).indexOf(id));
    drivers.push({ id, type, arm, jac: row ? free : own.jac, ...(row ? { motion: w.id } : {}) });
    rows.push(row ?? own);
  };
  /** spostamento lungo la guida a telaio di un corsoio */
  const along = (point: string, owner: string | null, law: (t: number) => Motion): Row => {
    const on = guideOf(doc, point)!.on, th = on.type === "ground" ? (on.angle * Math.PI) / 180 : 0;
    return shift(point, Math.cos(th), Math.sin(th), owner, law);
  };
  /** spostamento di un punto dalla posizione disegnata, nella direzione (ux, uy) */
  const shift = (point: string, ux: number, uy: number, owner: string | null, law: (t: number) => Motion): Row => {
    const p = at(point), x0 = q0[p]!, y0 = q0[p + 1]!;
    return { owner, phi: (q, t) => ux * (q[p]! - x0) + uy * (q[p + 1]! - y0) - law(t).s, jac: (_q, _t, add) => { add(p, ux); add(p + 1, uy); }, nu: (_q, t) => law(t).v, gamma: (_q, _v, t) => law(t).a };
  };
  /** rotazione di un corpo attorno alla sua cerniera a telaio */
  const turning = (link: string, pivot: string, law: (t: number) => Motion): { row: Row; far: number; p: number } | null => {
    // il punto del corpo più lontano dalla cerniera segue la direzione u(t)
    const p = at(pivot), far = farthest(link, p);
    if (far === null) return null;
    const k = far, th0 = Math.atan2(q0[k + 1]! - q0[p + 1]!, q0[k]! - q0[p]!);
    const cs = (t: number): [number, number] => { const th = th0 + law(t).s; return [Math.cos(th), Math.sin(th)]; };
    return { far, p, row: {
      owner: link,
      phi: (q, t) => { const [c, s] = cs(t); return c * (q[k + 1]! - q[p + 1]!) - s * (q[k]! - q[p]!); },
      jac: (_q, t, add) => { const [c, s] = cs(t); add(k + 1, c); add(p + 1, -c); add(k, -s); add(p, s); },
      nu: (q, t) => { const [c, s] = cs(t); return law(t).v * (s * (q[k + 1]! - q[p + 1]!) + c * (q[k]! - q[p]!)); },
      gamma: (q, v, t) => {
        const [c, s] = cs(t), { v: w, a: al } = law(t);
        const dx = q[k]! - q[p]!, dy = q[k + 1]! - q[p + 1]!, vx = v[k]! - v[p]!, vy = v[k + 1]! - v[p + 1]!;
        return w * w * (c * dy - s * dx) + 2 * w * (s * vy + c * vx) + al * (s * dy + c * dx);
      },
    } };
  };
  const RAD = Math.PI / 180;
  /** equazione di un movimento voluto; una traiettoria ne ha due, `part` 0 per X e 1 per Y */
  function motionRow(w: MMotion, part = 0): Row | null {
    const law = targetLaw(w)[part]!;
    if (w.on.type === "path") return shift(w.on.point, part ? 0 : 1, part, null, law);
    if (w.on.type === "slide") return along(w.on.point, null, law);
    return turning(w.on.link, w.on.pivot, (t) => { const m = law(t); return { s: m.s * RAD, v: m.v * RAD, a: m.a * RAD }; })?.row ?? null;
  }
  for (const m of doc.motors) {
    // un albero trascinato lo muove il vincolo della trasmissione
    if (m.belt) continue;
    const net = m.shaft && turns.get(m.shaft), run = motorDrive(m);
    if (net) {
      const { i } = net, jac: Row["jac"] = (_q, _t, add) => add(i, 1);
      drive(m.id, "motor", () => R, { owner: null, shaft: true, phi: (q, t) => q[i]! - R * run(t).s, jac, nu: (_q, t) => R * run(t).v, gamma: (_q, _v, t) => R * run(t).a });
      continue;
    }
    if (!linkOf(doc, m.link)) continue;
    const r = turning(m.link, m.pivot, run);
    if (!r) continue;
    const { far: k, p } = r, arm = (q: Vec) => Math.hypot(q[k]! - q[p]!, q[k + 1]! - q[p + 1]!);
    // se il moto viene da valle la direzione si legge dalla posizione, non dalla legge del motore
    drive(m.id, "motor", arm, r.row, (q, _t, add) => { const L = arm(q), c = (q[k]! - q[p]!) / L, s = (q[k + 1]! - q[p + 1]!) / L; add(k + 1, c); add(p + 1, -c); add(k, -s); add(p, s); });
  }
  for (const y of doc.cylinders) {
    const a = at(y.a), b = at(y.b), drawn = Math.hypot(q0[b]! - q0[a]!, q0[b + 1]! - q0[a + 1]!);
    const L0 = change?.link === y.id && change.length !== undefined ? change.length : drawn;
    if (!(drawn > 1e-9) || !(L0 > 1e-9)) continue;
    size = Math.max(size, L0);
    const law = cylinderDrive(y);
    drive(y.id, "cylinder", (q) => Math.hypot(q[b]! - q[a]!, q[b + 1]! - q[a + 1]!) / L0, {
      owner: y.id,
      phi: (q, t) => ((q[b]! - q[a]!) ** 2 + (q[b + 1]! - q[a + 1]!) ** 2 - (L0 + law(t).s) ** 2) / (2 * L0),
      jac: (q, _t, add) => {
        const ex = (q[b]! - q[a]!) / L0, ey = (q[b + 1]! - q[a + 1]!) / L0;
        add(b, ex); add(b + 1, ey); add(a, -ex); add(a + 1, -ey);
      },
      nu: (_q, t) => { const d = law(t); return ((L0 + d.s) * d.v) / L0; },
      gamma: (_q, v, t) => {
        const d = law(t);
        return (d.v * d.v + (L0 + d.s) * d.a - (v[b]! - v[a]!) ** 2 - (v[b + 1]! - v[a + 1]!) ** 2) / L0;
      },
    });
  }
  for (const y of doc.slides) if (used.has(y.point)) drive(y.id, "slide", () => 1, along(y.point, null, (t) => runLaw(y.axis.law, t)));
  // una camma da ricavare non c'è ancora: al suo posto comanda direttamente il movimento
  for (const [w, part] of looseMotions(doc)) {
    const row = motionRow(w, part);
    if (row) { drivers.push({ id: motionDrivers(w)[part]!, type: w.on.type === "turn" ? "motor" : "slide", arm: () => 1, jac: row.jac, motion: w.id }); rows.push(row); }
  }
  return { q0, col, n, rows, motorRows: drivers.length, size, index, turns, drivers, stops, kinks };
}

/** jacobiano denso, una riga per vincolo */
export function jacobian(s: System, q: Vec, t: number, rows = s.rows): Float64Array[] {
  return rows.map((r) => {
    const out = new Float64Array(s.n);
    r.jac(q, t, (c, v) => { const k = s.col[c]!; if (k >= 0) out[k]! += v; });
    return out;
  });
}

/** righe riutilizzate dai calcoli che non le conservano: in un ciclo se ne chiedono decine di migliaia */
const scratch = new WeakMap<Row[], Float64Array[]>();
function fastJacobian(s: System, q: Vec, t: number): Float64Array[] {
  let J = scratch.get(s.rows);
  if (!J || J.length !== s.rows.length || (J[0] && J[0].length !== s.n)) scratch.set(s.rows, J = s.rows.map(() => new Float64Array(s.n)));
  let out = J[0]!;
  const add = (c: number, v: number) => { const k = s.col[c]!; if (k >= 0) out[k]! += v; };
  for (let i = 0; i < J.length; i++) { out = J[i]!; out.fill(0); s.rows[i]!.jac(q, t, add); }
  return J;
}

/** rango numerico: ortogonalizzazione delle righe con scelta della riga più grande */
export function rank(rowsIn: Float64Array[], tol = 1e-7): number {
  const rows = rowsIn.map((r) => Float64Array.from(r));
  let r = 0;
  for (;;) {
    let best = -1, bn = tol * tol;
    rows.forEach((v, i) => { let s = 0; for (const x of v) s += x * x; if (s > bn) { bn = s; best = i; } });
    if (best < 0) return r;
    r++;
    const u = rows.splice(best, 1)[0]!, inv = 1 / Math.sqrt(bn);
    for (let i = 0; i < u.length; i++) u[i]! *= inv;
    for (const v of rows) {
      let d = 0;
      for (let i = 0; i < u.length; i++) d += u[i]! * v[i]!;
      for (let i = 0; i < u.length; i++) v[i]! -= d * u[i]!;
    }
  }
}

/** fattorizzazione di JᵀJ + λI; regge vincoli sovrabbondanti ma compatibili (per esempio tre manovelle parallele) */
export class Factor {
  /** triangolo inferiore, riga per riga in un solo blocco */
  private L: Float64Array;
  /** vero se JᵀJ è (quasi) singolare: punto di cambio o meccanismo non determinato */
  singular = false;
  /** quanto è lontana dall'essere singolare: a un punto di cambio arriva a zero in proporzione alla distanza */
  readonly pivot: number;
  /** prima colonna non nulla di ogni riga di L: a sinistra non c'è niente da calcolare */
  private from: Int32Array;
  constructor(private J: Float64Array[], private n: number) {
    const A = new Float64Array(n * n), from = Int32Array.from({ length: n }, (_, i) => i), used: number[] = [];
    let least = Infinity;
    // ogni vincolo tocca poche coordinate: si sommano solo quelle
    for (const r of J) {
      used.length = 0;
      for (let i = 0; i < n; i++) if (r[i] !== 0) used.push(i);
      for (const i of used) {
        const ri = r[i]!, I = i * n;
        if (used[0]! < from[i]!) from[i] = used[0]!;
        for (const j of used) { if (j > i) break; A[I + j]! += ri * r[j]!; }
      }
    }
    for (let i = 0; i < n; i++) A[i * n + i]! += 1e-13;
    for (let i = 0; i < n; i++) {
      const I = i * n, fi = from[i]!;
      for (let j = fi; j <= i; j++) {
        const Jj = j * n;
        let s = A[I + j]!;
        for (let k = Math.max(fi, from[j]!); k < j; k++) s -= A[I + k]! * A[Jj + k]!;
        if (i === j) {
          if (s < 1e-9) this.singular = true;
          if (s < least) least = s;
          A[I + i] = Math.sqrt(Math.max(s, 1e-14));
        } else A[I + j] = s / A[Jj + j]!;
      }
    }
    this.L = A;
    this.from = from;
    this.pivot = Math.sqrt(Math.max(0, least));
  }
  /** soluzione ai minimi quadrati di J·x = b */
  solve(b: ArrayLike<number>): Float64Array {
    const { n, J } = this, x = new Float64Array(n);
    J.forEach((r, k) => { const bk = b[k]!; if (bk !== 0) for (let i = 0; i < n; i++) x[i]! += r[i]! * bk; });
    return this.solveNormal(x);
  }
  /** soluzione di JᵀJ·x = b */
  solveNormal(b: Float64Array): Float64Array {
    const { n, L, from } = this, x = Float64Array.from(b);
    for (let i = 0; i < n; i++) {
      let s = x[i]!;
      for (let k = from[i]!; k < i; k++) s -= L[i * n + k]! * x[k]!;
      x[i] = s / L[i * n + i]!;
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = x[i]!;
      for (let k = i + 1; k < n; k++) s -= L[k * n + i]! * x[k]!;
      x[i] = s / L[i * n + i]!;
    }
    return x;
  }
}

/** Newton–Raphson da `guess`; null se non converge (il meccanismo non si chiude in quella posizione) */
export function solvePosition(s: System, guess: Vec, t: number, maxIter = 25): Vec | null {
  const q = Float64Array.from(guess);
  const tol = 1e-9 * s.size;
  for (let it = 0; it < maxIter; it++) {
    const phi = s.rows.map((r) => -r.phi(q, t));
    let e = 0;
    for (const f of phi) e = Math.max(e, Math.abs(f));
    if (!Number.isFinite(e)) return null;
    if (e < tol) return q;
    const dx = new Factor(fastJacobian(s, q, t), s.n).solve(phi);
    // passo limitato: lontano dalla soluzione Newton può saltare su un'altra configurazione
    let m = 0;
    for (const v of dx) m = Math.max(m, Math.abs(v));
    const f = Math.min(1, (0.5 * s.size) / (m || 1));
    for (let c = 0; c < q.length; c++) { const k = s.col[c]!; if (k >= 0) q[c]! += f * dx[k]!; }
  }
  return null;
}

/** previsione al primo ordine della posizione al tempo t, partendo da una posizione esatta q */
export function tangent(s: System, q: Vec, t: number): Vec {
  const dx = new Factor(fastJacobian(s, q, t), s.n).solve(s.rows.map((r) => -r.phi(q, t)));
  return q.map((x, c) => (s.col[c]! >= 0 ? x + dx[s.col[c]!]! : x));
}

/** velocità e accelerazioni di tutte le coordinate nella posizione q */
export function solveMotion(s: System, q: Vec, t: number): { v: Vec; a: Vec; singular: boolean; pivot: number } {
  const f = new Factor(fastJacobian(s, q, t), s.n);
  const spread = (x: Float64Array) => { const out = new Float64Array(q.length); s.col.forEach((k, c) => { if (k >= 0) out[c] = x[k]!; }); return out; };
  const v = spread(f.solve(s.rows.map((r) => r.nu?.(q, t) ?? 0)));
  const a = spread(f.solve(s.rows.map((r) => r.gamma?.(q, v, t) ?? 0)));
  return { v, a, singular: f.singular, pivot: f.pivot };
}
