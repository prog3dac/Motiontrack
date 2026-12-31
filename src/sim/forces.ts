/**
 * Forze nel ciclo (dinamica inversa): dati i carichi e il moto, le forze dei vincoli λ risolvono
 * Jᵀλ = M·q̈ − F. Da λ si ricavano coppia dei motori, spinta dei cilindri e reazioni nelle cerniere.
 */
import { bodyMass, contourMoments, frameOf, hull } from "../model/outline";
import { balance, rubs } from "./friction";
import { corePoints, damperForce, driverName, loadOf, springForce, type MechDoc, type MLink, type MTorsion, motorMates, pointOf } from "../model/doc";
import { linksOn } from "../model/shafts";
import { deflection, torsionTorque } from "../model/torsion";
import { type Cycle, unwrap } from "./cycle";
import { basePair, buildSystem, type DriverType, Factor, jacobian } from "./system";

export const G = 9.80665; // m/s²

export interface Forces {
  drivers: { id: string; name: string; type: DriverType; /** N·m per i motori, N per cilindri e attuatori (positivi quando spingono) */ effort: number[]; /** W */ power: number[] }[];
  /** coppia che ogni albero con una trasmissione dà ai suoi elementi, N·m */
  shafts: { id: string; torque: number[] }[];
  /** forza nella cerniera, N: a telaio è la risultante sul telaio, altrove la più grande tra quelle delle aste sul perno */
  joints: { point: string; force: number[] }[];
  /** forza delle molle, N: positiva se spinge, negativa se tira */
  springs: { id: string; length: number[]; force: number[] }[];
  /** molle di torsione: freccia angolare in gradi e coppia in N·mm */
  torsions: { id: string; bend: number[]; torque: number[] }[];
  /** spinta della camma sul cedente lungo la normale, N; negativa dove si staccherebbe, o dove lavora il contatto opposto */
  cams: { id: string; force: number[] }[];
  /** reazione della guida fissa, N */
  guides: { point: string; force: number[] }[];
  /** potenza persa, W: attrito e smorzatori. Manca se non ci sono */
  lost?: { rub: number[]; damp: number[] };
  /** posizioni in cui l'attrito impunta il meccanismo: lì i valori sono senza attrito */
  jam?: number[];
}

/** sforzi degli azionamenti con gli alberi che muovono: quello del motore e quelli che trascina con le trasmissioni. La coppia comprende quella che le trasmissioni chiedono al suo albero */
export function driverTotals(doc: MechDoc, F: Forces): (Forces["drivers"][number] & { shafts: string[] })[] {
  return F.drivers.map((d) => {
    const mates = d.type === "motor" ? motorMates(doc, d.id) : [];
    return { ...d, ...(mates.length ? { name: `Motore ${doc.motors.find((m) => m.id === d.id)!.name}` } : {}), shafts: [d.id, ...mates.map((m) => m.id)] };
  });
}

export const hasLoads = (doc: MechDoc) => doc.loads.length > 0 || doc.springs.length > 0 || doc.torsions.length > 0 || doc.links.some((l) => bodyMass(doc, l) > 0);

/**
 * Come è distribuita la massa di un corpo, nel riferimento della sua base a → b lunga 1: baricentro (x, y) e media r2 di x² + y².
 * Con un contorno chiuso conta quello. Altrimenti, punti allineati: asta uniforme tra i due estremi. Non allineati: piastra uniforme con il contorno dei punti esterni.
 */
export function massOf(doc: MechDoc, l: MLink): { a: string; b: string; x: number; y: number; r2: number } {
  const [a, b] = basePair(doc, l.id), A = pointOf(doc, a)!, B = pointOf(doc, b)!, ux = B.x - A.x, uy = B.y - A.y, L2 = ux * ux + uy * uy;
  const c = contourMoments(doc, l);
  if (c) {
    const { o, turn } = frameOf(doc, l), cs = Math.cos(turn), sn = Math.sin(turn), gx = cs * c.x - sn * c.y, gy = sn * c.x + cs * c.y, dx = A.x - o.x, dy = A.y - o.y, px = gx - dx, py = gy - dy;
    return { a, b, x: (px * ux + py * uy) / L2, y: (py * ux - px * uy) / L2, r2: (c.r2 - 2 * (dx * gx + dy * gy) + dx * dx + dy * dy) / L2 };
  }
  const pts = corePoints(doc, l).map((id) => pointOf(doc, id)!).map((p) => ({ x: ((p.x - A.x) * ux + (p.y - A.y) * uy) / L2, y: ((p.y - A.y) * ux - (p.x - A.x) * uy) / L2 }));
  const h = hull(pts);
  let S = 0, x = 0, y = 0, r2 = 0;
  h.forEach((p, i) => {
    const q = h[(i + 1) % h.length]!, k = p.x * q.y - q.x * p.y;
    S += k / 2; x += (k * (p.x + q.x)) / 6; y += (k * (p.y + q.y)) / 6;
    r2 += (k * (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y)) / 12;
  });
  if (Math.abs(S) > 1e-6) return { a, b, x: x / S, y: y / S, r2: r2 / S };
  let p = pts[0]!, q = pts[1]!;
  for (const i of pts) for (const j of pts) if (Math.hypot(i.x - j.x, i.y - j.y) > Math.hypot(p.x - q.x, p.y - q.y) + 1e-12) { p = i; q = j; }
  return { a, b, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, r2: (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y) / 3 };
}
/** vicino a un punto di cambio le forze si prendono dalle posizioni subito prima e subito dopo */
function bridge(c: Cycle, v: number[]) {
  const n = v.length - 1, weak = (i: number) => !!c.samples[i]!.weak, src = [...v];
  for (let i = 0; i <= n; i++) {
    if (!weak(i)) continue;
    let p = i, q = i, dp = 0, dq = 0;
    const back = (k: number) => (k > 0 ? k - 1 : c.closed ? n - 1 : -1), next = (k: number) => (k < n ? k + 1 : c.closed ? 1 : -1);
    while (p >= 0 && weak(p)) { p = back(p); dp++; }
    while (q >= 0 && weak(q)) { q = next(q); dq++; }
    v[i] = p < 0 ? src[q]! : q < 0 ? src[p]! : (src[p]! * dq + src[q]! * dp) / (dp + dq);
  }
}

/** freccia di una molla di torsione lungo il ciclo, gradi: segue anche i giri interi */
export const torsionBends = (doc: MechDoc, c: Cycle, t: MTorsion): number[] =>
  unwrap(c.samples.map((s) => deflection(doc, t, (id) => { const i = c.index.get(id)! * 2; return { x: s.q[i]!, y: s.q[i + 1]! }; })));

export function computeForces(doc: MechDoc, c: Cycle): Forces | null {
  if (!hasLoads(doc)) return null;
  const s = buildSystem(doc);
  // le forze le danno gli azionamenti, anche quando il moto è imposto a valle
  s.drivers.forEach((d, i) => { const r = s.rows[s.rows.length - s.motorRows + i]!; s.rows[s.rows.length - s.motorRows + i] = { ...r, owner: d.type === "motor" ? (r.shaft || s.turns.has(doc.motors.find((m) => m.id === d.id)!.shaft ?? "") ? null : doc.motors.find((m) => m.id === d.id)!.link) : d.type === "cylinder" ? d.id : null, jac: d.jac }; });
  const n = s.n, N = s.q0.length, first = s.rows.length - s.motorRows;
  const at = (id: string) => s.index.get(id)! * 2;
  const owners = [...doc.links.map((l) => l.id), ...doc.cylinders.map((y) => y.id), ...doc.springs.map((r) => r.id)];
  const springs = doc.springs.map((r) => ({ r, A: at(r.a), B: at(r.b), o: owners.indexOf(r.id) }));
  const torsions = doc.torsions.map((t) => ({ bend: torsionBends(doc, c, t), t, on: ([[t.b, t.dir], [t.a, -t.dir]] as [string | null, number][]).flatMap(([id, sign]) => { if (!id) return []; const [a, b] = basePair(doc, id); return [{ o: owners.indexOf(id), A: at(a), B: at(b), sign }]; }) }));
  const ownerIndex = new Map(owners.map((o, i) => [o, i]));
  const loads = doc.loads.map((l) => ({ ...l, i: at(l.point) }));
  const g = doc.gravity ? G : 0;
  const bodies = doc.links.flatMap((l, j) => { const m = bodyMass(doc, l); return m ? [{ F: j, m, ...massOf(doc, l) }] : []; }).map((b) => ({ ...b, A: at(b.a), B: at(b.b) }));
  let vmax = 0;
  for (const k of c.samples) for (let i = 0; i < 2 * doc.points.length; i++) vmax = Math.max(vmax, Math.abs(k.v[i]!));

  const guideRows: { point: string; row: number }[] = [];
  let gr = 0;
  s.rows.forEach((r, i) => { if (r.owner === null && !r.shaft && i < first) { guideRows.push({ point: doc.guides.filter((x) => x.on.type === "ground")[gr++]!.point, row: i }); } });
  const camRow = new Map(s.rows.flatMap((r, i) => (r.cam ? [[r.cam, i] as const] : [])));
  // le cerniere: punti a telaio, o con almeno due elementi collegati
  const pins = doc.points.filter((p) => {
    const k = doc.links.filter((l) => l.points.includes(p.id)).length + [...doc.cylinders, ...doc.springs].filter((y) => y.a === p.id || y.b === p.id).length;
    return p.kind === "ground" ? k > 0 : k > 1 || (k > 0 && doc.guides.some((g) => g.point === p.id && g.on.type === "slot")) || (k > 0 && doc.cams.some((c) => c.point === p.id));
  });
  // equazione che lega un albero in una trasmissione ai suoi elementi: la sua forza è la coppia che passa
  const turning = [...s.turns].flatMap(([id, t]) => { const l = linksOn(doc, id)[0], row = l ? s.rows.findIndex((r) => r.shaft && r.owner === l.id) : -1; return row < 0 ? [] : [{ id, row, ...t }]; });
  const out: Forces = {
    drivers: s.drivers.map((d) => ({
      id: d.id, type: d.type, effort: [], power: [],
      name: driverName(doc, d.id),
    })),
    shafts: turning.map((x) => ({ id: x.id, torque: [] })),
    joints: pins.map((p) => ({ point: p.id, force: [] })),
    springs: doc.springs.map((r) => ({ id: r.id, length: [], force: [] })),
    torsions: torsions.map(({ t, bend }) => ({ id: t.id, bend, torque: [] })),
    cams: doc.cams.map((x) => ({ id: x.id, force: [] })),
    guides: guideRows.map((x) => ({ point: x.point, force: [] })),
  };

  const rub = rubs(doc, s, c, (id) => ownerIndex.get(id)!), damps = doc.springs.some((r) => r.type === "damp");
  if (rub.length || damps) out.lost = { rub: [], damp: [] };
  if (rub.length) out.jam = [];
  let last = rub.map(() => 0);
  // forza che ogni elemento scarica su ogni punto
  const f = owners.map(() => new Float64Array(N));
  for (const k of c.samples) {
    const { q, v, a } = k;
    for (const x of f) x.fill(0);
    const ext = new Float64Array(N);
    let damped = 0;
    for (const l of loads) {
      const { i } = l, sp = Math.hypot(v[i]!, v[i + 1]!);
      // la resistenza cambia verso con continuità quando il punto si ferma
      const r = sp > 0 ? l.resist / (sp + 1e-3 * vmax) : 0;
      ext[i]! += l.fx - r * v[i]! - (l.mass * a[i]!) / 1000;
      ext[i + 1]! += l.fy - r * v[i + 1]! - (l.mass * a[i + 1]!) / 1000 - l.mass * g;
    }
    for (const { F: j, A, B, m, x, y, r2 } of bodies) {
      // matrice di massa del corpo rigido riportata ai punti A e B; il baricentro è A + (x + i·y)·(B − A)
      const F = f[j]!, aa = 1 - 2 * x + r2, ab = x - r2, ax = a[A]!, ay = a[A + 1]!, bx = a[B]!, by = a[B + 1]!;
      F[A]! -= (m * (aa * ax + ab * bx - y * by)) / 1000 - m * g * y;
      F[A + 1]! -= (m * (aa * ay + ab * by + y * bx)) / 1000 + m * g * (1 - x);
      F[B]! -= (m * (ab * ax + y * ay + r2 * bx)) / 1000 + m * g * y;
      F[B + 1]! -= (m * (ab * ay - y * ax + r2 * by)) / 1000 + m * g * x;
    }

    springs.forEach(({ r, A, B, o }, j) => {
      const dx = q[B]! - q[A]!, dy = q[B + 1]! - q[A + 1]!, L = Math.hypot(dx, dy), rate = L > 1e-9 ? (dx * (v[B]! - v[A]!) + dy * (v[B + 1]! - v[A + 1]!)) / L : 0, S = springForce(r, L) + damperForce(r, rate), F = f[o]!;
      damped -= (damperForce(r, rate) * rate) / 1000;
      if (L > 1e-9) { F[A]! -= (S * dx) / L; F[A + 1]! -= (S * dy) / L; F[B]! += (S * dx) / L; F[B + 1]! += (S * dy) / L; }
      out.springs[j]!.length.push(L); out.springs[j]!.force.push(S);
    });

    // la coppia su un elemento è data da due forze opposte sui suoi punti base
    torsions.forEach(({ t, bend, on }, j) => {
      const x = out.torsions[j]!, T = torsionTorque(t, bend[x.torque.length]!);
      for (const { o, A, B, sign } of on) { const dx = q[B]! - q[A]!, dy = q[B + 1]! - q[A + 1]!, w = (sign * T) / (dx * dx + dy * dy), F = f[o]!; F[A]! += w * dy; F[A + 1]! -= w * dx; F[B]! -= w * dy; F[B + 1]! += w * dx; }
      x.torque.push(T);
    });

    // le reazioni per un dato attrito `N` in ogni contatto. Senza attrito basta un calcolo
    const f0 = f.map((F) => F.slice()), ext0 = ext.slice(), J0 = jacobian(s, q, k.drive), whole = new Factor(J0, n);
    let lam: number[] = [], swap: number[] = [];
    const jac = (i: number) => (swap.includes(i) ? s.rows[i]!.mate! : s.rows[i]!.jac);
    const settle = (rubbing: number[] | null) => {
      f.forEach((F, i) => F.set(f0[i]!)); ext.set(ext0);
      rubbing?.forEach((N, i) => rub[i]!.apply(N, q, v, f, ext));
      const b = new Float64Array(n);
      for (let i = 0; i < N; i++) { const col = s.col[i]!; if (col >= 0) { let t = ext[i]!; for (const F of f) t += F[i]!; b[col] = -t; } }
      // λ di norma minima: con vincoli ridondanti la ripartizione tra gli appoggi non è unica, coppie e spinte sì
      const solve = (J: Float64Array[], by: Factor) => { const x = by.solveNormal(b); return J.map((r) => { let t = 0; for (let i = 0; i < n; i++) t += r[i]! * x[i]!; return t; }); };
      swap = []; lam = solve(J0, whole);
      // una spinta negativa la dà il contatto opposto, se c'è: agisce in un altro punto e con un'altra normale
      swap = s.rows.flatMap((r, i) => (r.mate && lam[i]! < 0 ? [i] : []));
      if (swap.length) {
        const J = J0.map((r) => r.slice());
        for (const i of swap) { const row = J[i]!; row.fill(0); jac(i)(q, k.drive, (co, val) => { const c = s.col[co]!; if (c >= 0) row[c]! += val; }); }
        lam = solve(J, new Factor(J, n));
      }

      s.rows.forEach((r, i) => {
        if (r.owner === null) return;
        if (r.parts) { for (const p of r.parts) { const F = f[ownerIndex.get(p.owner)!]!; p.jac(q, k.drive, (co, val) => { F[co]! += val * lam[i]!; }); } return; }
        const F = f[ownerIndex.get(r.owner)!]!;
        // sul perno del primo rullo la spinta arriva dalla camma; quella del secondo passa dal corpo del cedente
        // senza un corpo che porti i due rulli non c'è niente da ripartire
        const apart = swap.includes(i) && !!r.body, B = apart ? f[ownerIndex.get(r.body!)!]! : F;
        jac(i)(q, k.drive, (co, val) => { (apart && !r.side!(co) ? B : F)[co]! += val * lam[i]!; });
      });
      return rub.map((r) => r.size(f, lam));
    };
    if (!rub.length) settle(null);
    else {
      const x = balance(settle, last);
      if (x) { settle(x); last = x; } else { if (!k.weak) out.jam!.push(c.samples.indexOf(k)); settle(null); }
      out.lost!.rub.push(x ? x.reduce((t, N, i) => t + rub[i]!.loss(N, q, v), 0) : 0);
    }
    if (out.lost) { if (!rub.length) out.lost.rub.push(0); out.lost.damp.push(damped); }
    doc.cams.forEach((x, j) => { const i = camRow.get(x.id)!, l = lam[i] ?? 0; out.cams[j]!.force.push(swap.includes(i) ? -l : l); });
    turning.forEach((x, j) => { let arm = 0; s.rows[x.row]!.jac(q, k.drive, (co, val) => { if (co === x.i) arm -= val * x.r; }); out.shafts[j]!.torque.push((lam[x.row]! * arm) / 1000); });
    s.drivers.forEach((d, i) => {
      const l = lam[first + i]!, row = s.rows[first + i]!;
      out.drivers[i]!.effort.push(d.type === "motor" ? (l * d.arm(q)) / 1000 : l * d.arm(q));
      let p = 0;
      row.jac(q, k.drive, (co, val) => { p += val * v[co]!; });
      out.drivers[i]!.power.push((p * l) / 1000);
    });
    pins.forEach((p, j) => {
      const i = at(p.id);
      let sx = 0, sy = 0, big = 0;
      for (const F of f) { sx += F[i]!; sy += F[i + 1]!; big = Math.max(big, Math.hypot(F[i]!, F[i + 1]!)); }
      const l = loadOf(doc, p.id);
      out.joints[j]!.force.push(p.kind === "ground" ? Math.hypot(sx + (l?.fx ?? 0), sy + (l?.fy ?? 0) - (l?.mass ?? 0) * g) : big);
    });
    guideRows.forEach((x, j) => out.guides[j]!.force.push(Math.abs(lam[x.row]!)));
  }
  if (c.samples.some((k) => k.weak)) for (const v of [...out.drivers.flatMap((d) => [d.effort, d.power]), ...out.shafts.map((x) => x.torque), ...[...out.joints, ...out.cams, ...out.guides].map((x) => x.force), ...(out.lost ? [out.lost.rub] : [])]) bridge(c, v);
  return out;
}
