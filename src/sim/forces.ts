/**
 * Forze nel ciclo (dinamica inversa): dati i carichi e il moto, le forze dei vincoli λ risolvono
 * Jᵀλ = M·q̈ − F. Da λ si ricavano coppia dei motori, spinta dei cilindri e reazioni nelle cerniere.
 */
import { corePoints, loadOf, type MechDoc, pointOf } from "../model/doc";
import type { Cycle } from "./cycle";
import { buildSystem, Factor, jacobian } from "./system";

export const G = 9.80665; // m/s²

export interface Forces {
  drivers: { id: string; name: string; type: "motor" | "cylinder"; /** N·m per i motori, N per i cilindri (positivi quando spingono) */ effort: number[]; /** W */ power: number[] }[];
  /** forza nella cerniera, N: a telaio è la risultante sul telaio, altrove la più grande tra quelle delle aste sul perno */
  joints: { point: string; force: number[] }[];
  /** spinta della camma sul rullo lungo la normale, N; negativa dove il rullo si staccherebbe */
  cams: { id: string; force: number[] }[];
  /** reazione della guida fissa, N */
  guides: { point: string; force: number[] }[];
}

export const hasLoads = (doc: MechDoc) => doc.loads.length > 0 || doc.links.some((l) => !!l.mass);

export function computeForces(doc: MechDoc, c: Cycle): Forces | null {
  if (!hasLoads(doc)) return null;
  const s = buildSystem(doc), n = s.n, N = s.q0.length, first = s.rows.length - s.motorRows;
  const at = (id: string) => s.index.get(id)! * 2;
  const owners = [...doc.links.map((l) => l.id), ...doc.cylinders.map((y) => y.id)];
  const ownerIndex = new Map(owners.map((o, i) => [o, i]));
  const loads = doc.loads.map((l) => ({ ...l, i: at(l.point) }));
  const g = doc.gravity ? G : 0;
  let vmax = 0;
  for (const k of c.samples) for (const v of k.v) vmax = Math.max(vmax, Math.abs(v));

  const guideRows: { point: string; row: number }[] = [];
  let gr = 0;
  s.rows.forEach((r, i) => { if (r.owner === null) { guideRows.push({ point: doc.guides.filter((x) => x.on.type === "ground")[gr++]!.point, row: i }); } });
  const camRow = new Map(s.rows.flatMap((r, i) => (r.cam ? [[r.cam, i] as const] : [])));
  // le cerniere: punti a telaio, o con almeno due elementi collegati
  const pins = doc.points.filter((p) => {
    const k = doc.links.filter((l) => l.points.includes(p.id)).length + doc.cylinders.filter((y) => y.a === p.id || y.b === p.id).length;
    return p.kind === "ground" ? k > 0 : k > 1 || (k > 0 && doc.guides.some((g) => g.point === p.id && g.on.type === "slot")) || (k > 0 && doc.cams.some((c) => c.point === p.id));
  });
  const out: Forces = {
    drivers: s.drivers.map((d) => ({
      id: d.id, type: d.type, effort: [], power: [],
      name: d.type === "motor" ? `Motore in ${pointOf(doc, doc.motors.find((m) => m.id === d.id)!.pivot)!.name}` : `Cilindro ${doc.cylinders.find((y) => y.id === d.id)!.name}`,
    })),
    joints: pins.map((p) => ({ point: p.id, force: [] })),
    cams: doc.cams.map((x) => ({ id: x.id, force: [] })),
    guides: guideRows.map((x) => ({ point: x.point, force: [] })),
  };

  // forza che ogni elemento scarica su ogni punto
  const f = owners.map(() => new Float64Array(N));
  for (const k of c.samples) {
    const { q, v, a } = k;
    for (const x of f) x.fill(0);
    const ext = new Float64Array(N);
    for (const l of loads) {
      const { i } = l, sp = Math.hypot(v[i]!, v[i + 1]!);
      // la resistenza cambia verso con continuità quando il punto si ferma
      const r = sp > 0 ? l.resist / (sp + 1e-3 * vmax) : 0;
      ext[i]! += l.fx - r * v[i]! - (l.mass * a[i]!) / 1000;
      ext[i + 1]! += l.fy - r * v[i + 1]! - (l.mass * a[i + 1]!) / 1000 - l.mass * g;
    }
    doc.links.forEach((l, j) => {
      if (!l.mass) return;
      const F = f[j]!, m = l.mass, idx = corePoints(doc, l).map(at);
      if (idx.length === 2) {
        // asta uniforme: matrice di massa m/6·[2 1; 1 2]
        const [A, B] = idx as [number, number];
        for (const d of [0, 1]) {
          F[A + d]! -= (m * (2 * a[A + d]! + a[B + d]!)) / 6000;
          F[B + d]! -= (m * (a[A + d]! + 2 * a[B + d]!)) / 6000;
        }
      } else for (const i of idx) for (const d of [0, 1]) F[i + d]! -= (m * a[i + d]!) / 1000 / idx.length;
      for (const i of idx) F[i + 1]! -= (m * g) / idx.length;
    });

    const b = new Float64Array(n);
    for (let i = 0; i < N; i++) { const col = s.col[i]!; if (col >= 0) { let t = ext[i]!; for (const F of f) t += F[i]!; b[col] = -t; } }
    // λ di norma minima: con vincoli ridondanti la ripartizione tra gli appoggi non è unica, coppie e spinte sì
    const J = jacobian(s, q, k.drive);
    const x = new Factor(J, n).solveNormal(b);
    const lam = J.map((r) => { let t = 0; for (let i = 0; i < n; i++) t += r[i]! * x[i]!; return t; });

    s.rows.forEach((r, i) => {
      if (r.owner === null) return;
      const F = f[ownerIndex.get(r.owner)!]!;
      r.jac(q, k.drive, (co, val) => { F[co]! += val * lam[i]!; });
    });
    doc.cams.forEach((x, j) => out.cams[j]!.force.push(lam[camRow.get(x.id)!] ?? 0));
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
  return out;
}
