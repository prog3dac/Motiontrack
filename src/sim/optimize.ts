/**
 * Migliora un risultato cambiando le misure scelte, entro un limite, senza perdere quello che il meccanismo deve fare.
 * Ogni prova rifà il ciclo intero; la ricerca è una strategia evolutiva (CMA-ES), che non ha bisogno di derivate.
 */
import { corePoints, driverName, guideOf, hasOutline, holdCylinders, isCamBody, linkOf, type MechDoc, pointOf, tuneSprings } from "../model/doc";
import { tuneTorsions } from "../model/torsion";
import { analyse, family, transmission } from "./analysis";
import { holdBases, putPose } from "./apply";
import { computeCycle, type Cycle, withGrounds, withMeasure } from "./cycle";
import { computeForces, driverTotals, type Forces, hasLoads } from "./forces";
import { movingLinks, movingPoints, peak, swingOf, travelOf } from "./results";
import { basePair, localOf } from "./system";

/** misura che può cambiare. `size` è la lunghezza a cui si applica la variazione massima */
export interface Variable { id: string; name: string; value: number; size: number; kind: "length" | "place" | "ground"; link?: string; point?: string; axis?: "x" | "y" }
export interface Quantity { id: string; name: string; unit: string; dec: number; /** più basso è meglio, più alto è meglio, o un valore da raggiungere */ aim: "min" | "max" | "value" }
/** `min` vale come soglia, le altre grandezze restano al loro valore */
export interface Keep { id: string; name: string; unit: string; dec: number; value: number; atLeast?: boolean; /** spuntata in partenza */ on: boolean }

export interface Request { variables: string[]; goal: string; /** valore voluto, per `aim: "value"` */ target?: number; keeps: string[]; /** variazione massima e tolleranza, in frazione */ range: number; tolerance: number }
export interface Change { name: string; before: number; after: number; /** arrivata al limite concesso */ edge: boolean }
export interface Outcome { doc: MechDoc; goal: { before: number; after: number }; changes: Change[]; keeps: { id: string; before: number; after: number }[]; /** il risultato è migliore di prima, e tutto quello da mantenere è rimasto */ better: boolean; trials: number }

const nameOf = (d: MechDoc, id: string) => pointOf(d, id)!.name;
const bodyName = (d: MechDoc, link: string) => { const c = corePoints(d, linkOf(d, link)!); return `${c.length > 2 ? "Corpo" : "Asta"} ${c.map((p) => nameOf(d, p)).join("–")}`; };

/** misure libere: quelle quotate, bloccate o con un contorno restano come sono */
export function variables(d: MechDoc): Variable[] {
  const out: Variable[] = [], sizes: number[] = [];
  for (const l of d.links) {
    if (isCamBody(d, l) || l.sketch?.cons.length || hasOutline(l) || corePoints(d, l).length !== l.points.length) continue;
    const [a, b] = basePair(d, l.id), A = pointOf(d, a)!, B = pointOf(d, b)!, L = Math.hypot(A.x - B.x, A.y - B.y);
    if (L < 1e-6) continue;
    sizes.push(L);
    if (A.kind !== "ground" || B.kind !== "ground") out.push({ id: `L${l.id}`, name: l.points.length > 2 ? `${bodyName(d, l.id)}: ${A.name}–${B.name}` : bodyName(d, l.id), value: L, size: L, kind: "length", link: l.id });
    for (const p of l.points) if (p !== a && p !== b) {
      const at = localOf(d, l.id, p);
      (["x", "y"] as const).forEach((axis, i) => out.push({ id: `P${l.id}/${p}/${axis}`, name: `${nameOf(d, p)} ${axis === "x" ? `lungo ${A.name}–${B.name}` : `di lato a ${A.name}–${B.name}`}`, value: at[i]!, size: L, kind: "place", link: l.id, point: p, axis }));
    }
  }
  const wheels = new Set(d.belts.flatMap((b) => b.wheels.map((w) => w.point))), size = sizes.length ? sizes.reduce((s, x) => s + x, 0) / sizes.length : 0;
  const grounds = d.points.filter((p) => p.kind === "ground"), held = d.motors[0]?.pivot ?? grounds[0]?.id;
  // spostare tutto insieme non cambia niente: senza guide fisse il supporto del motore fa da riferimento
  const free = d.guides.some((g) => g.on.type === "ground") ? grounds : grounds.filter((p) => p.id !== held);
  if (size) for (const p of free) if (!p.locked && !wheels.has(p.id)) for (const axis of ["x", "y"] as const) out.push({ id: `G${p.id}/${axis}`, name: `Supporto ${p.name}, ${axis.toUpperCase()}`, value: p[axis], size, kind: "ground", point: p.id, axis });
  return out;
}

/** risultati che si possono migliorare */
export function goals(d: MechDoc, c: Cycle): Quantity[] {
  const F = hasLoads(d) ? computeForces(d, c) : null, out: Quantity[] = [];
  if (F) {
    for (const x of driverTotals(d, F)) out.push({ id: `drive/${x.id}`, name: `${x.type === "motor" ? "Coppia" : "Spinta"} massima: ${driverName(d, x.id)}`, unit: x.type === "motor" ? "N·m" : "N", dec: x.type === "motor" ? 3 : 1, aim: "min" });
    out.push({ id: "joint", name: "Reazione più alta nelle cerniere", unit: "N", dec: 1, aim: "min" });
  }
  const ends = d.points.filter((p) => movingPoints(d).includes(p) && (p.trace || guideOf(d, p.id)?.on.type === "ground"));
  for (const p of ends) out.push({ id: `acc/${p.id}`, name: `Accelerazione massima di ${p.name}`, unit: "m/s²", dec: 2, aim: "min" }, { id: `vel/${p.id}`, name: `Velocità massima di ${p.name}`, unit: "m/s", dec: 3, aim: "min" });
  if (family(d)) out.push({ id: "mu", name: "Angolo di trasmissione minimo", unit: "°", dec: 1, aim: "max" });
  for (const k of motions(d, c)) out.push({ id: k.id, name: `${k.name}: valore voluto`, unit: k.unit, dec: k.dec, aim: "value" });
  return out;
}
function motions(d: MechDoc, c: Cycle): Omit<Keep, "value" | "on">[] {
  const out: Omit<Keep, "value" | "on">[] = [];
  for (const g of d.guides) if (g.on.type === "ground") out.push({ id: `stroke/${g.point}`, name: `Corsa di ${nameOf(d, g.point)}`, unit: "mm", dec: 2 });
  for (const l of movingLinks(d)) if (!isCamBody(d, l) && swingOf(d, c, l.id) !== null) out.push({ id: `swing/${l.id}`, name: `Oscillazione: ${bodyName(d, l.id)}`, unit: "°", dec: 1 });
  return out;
}
/** quello che il meccanismo fa ora e può dover continuare a fare */
export function keeps(d: MechDoc, c: Cycle): Keep[] {
  const F = null, out: Keep[] = [];
  const add = (k: Omit<Keep, "value" | "on">, on: boolean) => { const v = measure(d, c, F, k.id); if (v !== null && Math.abs(v) > 1e-6) out.push({ ...k, value: v, on }); };
  // le aste che oscillano attorno a un supporto fanno il lavoro; quelle di mezzo si muovono come serve
  for (const k of motions(d, c)) add(k, k.id.startsWith("stroke/") || linkOf(d, k.id.slice(6))!.points.some((p) => pointOf(d, p)!.kind === "ground"));
  for (const p of movingPoints(d)) if (p.trace && guideOf(d, p.id)?.on.type !== "ground") for (const axis of ["x", "y"] as const) add({ id: `size/${p.id}/${axis}`, name: `Ingombro ${axis.toUpperCase()} di ${p.name}`, unit: "mm", dec: 1 }, true);
  const mu = family(d) ? measure(d, c, F, "mu") : null;
  if (mu !== null) out.push({ id: "mu", name: "Angolo di trasmissione, almeno", unit: "°", dec: 1, value: Math.min(40, mu), atLeast: true, on: true });
  return out;
}

const most = (v: number[]) => { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); return m; };
/** valore di una grandezza; null se in questo meccanismo non c'è */
export function measure(d: MechDoc, c: Cycle, F: Forces | null, id: string): number | null {
  const [what, x, axis] = id.split("/") as [string, string, string];
  switch (what) {
    case "drive": { const e = F && driverTotals(d, F).find((y) => y.id === x); return e ? most(e.effort) : null; }
    case "joint": return F ? Math.max(0, ...F.joints.map((j) => most(j.force))) : null;
    case "acc": return peak(c, x, "a").value;
    case "vel": return peak(c, x, "v").value;
    case "mu": { const f = family(d); return f && Math.min(...c.samples.map((s) => transmission(d, c, s, f))); }
    case "stroke": { const t = travelOf(d, c, x); return t && t.max - t.min; }
    case "swing": return swingOf(d, c, x);
    case "size": { const i = c.index.get(x)! * 2 + (axis === "x" ? 0 : 1); let lo = Infinity, hi = -Infinity; for (const s of c.samples) { lo = Math.min(lo, s.q[i]!); hi = Math.max(hi, s.q[i]!); } return hi - lo; }
  }
  return null;
}

/** il disegno con le misure nuove, comprese molle e blocchi; null se il meccanismo non si chiude */
export function withValues(base: MechDoc, vars: Variable[], values: number[]): MechDoc | null {
  const d = structuredClone(base), to = new Map<string, { x: number; y: number }>();
  vars.forEach((v, i) => { if (v.kind === "ground") { const p = to.get(v.point!) ?? { ...pointOf(d, v.point!)! }; p[v.axis!] = values[i]!; to.set(v.point!, { x: p.x, y: p.y }); } });
  const put = (q: Float64Array | null) => { if (!q) return false; putPose(d, q); return true; };
  if (to.size) { if (!put(withGrounds(d, to))) return null; for (const [id, p] of to) Object.assign(pointOf(d, id)!, p); }
  for (let i = 0; i < vars.length; i++) {
    const v = vars[i]!, n = values[i]!;
    if (v.kind === "length" && Math.abs(n - v.value) > 1e-9 && !put(withMeasure(d, { link: v.link!, length: n }))) return null;
    if (v.kind === "place" && v.axis === "x") {
      const j = vars.findIndex((w) => w.kind === "place" && w.link === v.link && w.point === v.point && w.axis === "y");
      if (!put(withMeasure(d, { link: v.link!, local: { point: v.point!, u: n, v: j < 0 ? localOf(base, v.link!, v.point!)[1] : values[j]! } }))) return null;
    } else if (v.kind === "place" && !vars.some((w) => w.kind === "place" && w.link === v.link && w.point === v.point && w.axis === "x") && !put(withMeasure(d, { link: v.link!, local: { point: v.point!, u: localOf(base, v.link!, v.point!)[0], v: n } }))) return null;
  }
  if (holdBases(base, d) || tuneSprings(d, base)) return null;
  tuneTorsions(d, base);
  return holdCylinders(d, base) ? null : d;
}

function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** autovalori e autovettori (colonne) di una matrice simmetrica, con le rotazioni di Jacobi */
function eigen(M: number[][]): { d: number[]; B: number[][] } {
  const n = M.length, A = M.map((r) => [...r]), B = A.map((_, i) => A.map((__, j): number => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const g = A[p]![q]!;
      off += g * g;
      if (Math.abs(g) < 1e-300) continue;
      const th = (A[q]![q]! - A[p]![p]!) / (2 * g), t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const x = A[k]![p]!, y = A[k]![q]!; A[k]![p] = c * x - s * y; A[k]![q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = A[p]![k]!, y = A[q]![k]!; A[p]![k] = c * x - s * y; A[q]![k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = B[k]![p]!, y = B[k]![q]!; B[k]![p] = c * x - s * y; B[k]![q] = s * x + c * y; }
    }
    if (off < 1e-24) break;
  }
  return { d: A.map((r, i) => Math.max(1e-20, r[i]!)), B };
}

/** minimo di `f` nel cubo [−1, 1]ⁿ partendo da `x0`; `tick` restituisce falso per interrompere */
export async function evolve(f: (z: number[]) => number, x0: number[], sigma: number, budget: number, seed: number, tick: (done: number) => Promise<boolean>): Promise<{ x: number[]; v: number }> {
  const n = x0.length, rnd = random(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const lam = 6 + Math.floor(3 * Math.log(n)), mu = Math.floor(lam / 2), raw = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)), sum = raw.reduce((a, b) => a + b, 0), w = raw.map((x) => x / sum), me = 1 / w.reduce((s, x) => s + x * x, 0);
  const cc = (4 + me / n) / (n + 4 + (2 * me) / n), cs = (me + 2) / (n + me + 5), c1 = 2 / ((n + 1.3) ** 2 + me), cm = Math.min(1 - c1, (2 * (me - 2 + 1 / me)) / ((n + 2) ** 2 + me)), damp = 1 + 2 * Math.max(0, Math.sqrt((me - 1) / (n + 1)) - 1) + cs, chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  let m = [...x0], C = m.map((_, i) => m.map((__, j): number => (i === j ? 1 : 0))), pc = m.map(() => 0), ps = m.map(() => 0), best = { x: [...x0], v: f(x0) }, used = 1;
  while (used < budget && sigma > 3e-4) {
    const { d, B } = eigen(C), pop: { y: number[]; v: number }[] = [];
    for (let k = 0; k < lam; k++) {
      const z = d.map((e) => Math.sqrt(e) * gauss()), y = B.map((r) => r.reduce((s, b, j) => s + b * z[j]!, 0));
      const x = m.map((a, i) => a + sigma * y[i]!), inside = x.map((a) => Math.max(-1, Math.min(1, a))), out = x.reduce((s, a, i) => s + (a - inside[i]!) ** 2, 0);
      const v = f(inside); used++;
      if (v < best.v) best = { x: inside, v };
      pop.push({ y, v: v + out });
      if (!(await tick(used))) return best;
    }
    pop.sort((a, b) => a.v - b.v);
    const step = m.map((_, i) => w.reduce((s, a, k) => s + a * pop[k]!.y[i]!, 0));
    m = m.map((a, i) => a + sigma * step[i]!);
    const bt = d.map((e, j) => B.reduce((s, r, i) => s + r[j]! * step[i]!, 0) / Math.sqrt(e)), white = B.map((r) => r.reduce((s, b, j) => s + b * bt[j]!, 0));
    ps = ps.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * me) * white[i]!);
    const len = Math.hypot(...ps), h = len / Math.sqrt(1 - (1 - cs) ** ((2 * used) / lam)) / chi < 1.4 + 2 / (n + 1) ? 1 : 0;
    pc = pc.map((p, i) => (1 - cc) * p + h * Math.sqrt(cc * (2 - cc) * me) * step[i]!);
    C = C.map((r, i) => r.map((x, j) => (1 - c1 - cm) * x + c1 * (pc[i]! * pc[j]! + (1 - h) * cc * (2 - cc) * x) + cm * w.reduce((s, a, k) => s + a * pop[k]!.y[i]! * pop[k]!.y[j]!, 0)));
    sigma *= Math.exp((cs / damp) * (len / chi - 1));
  }
  return best;
}

/** passo dei cicli di prova, in gradi: il risultato si ricalcola poi con quello normale */
const ROUGH = 5;
const smooth = (c: Cycle) => c.closed && !c.limits && c.stop === null;
/** perché non si può cercare; null se si può */
export function refusal(d: MechDoc, c: Cycle | null): string | null {
  if (!c) return "Prima il meccanismo deve muoversi.";
  if (!smooth(c)) return "Prima il meccanismo deve fare tutto il ciclo senza bloccarsi.";
  return variables(d).length ? null : "Non ci sono misure libere: sono tutte quotate, bloccate o con un contorno.";
}

/** cerca le misure migliori; null se interrotta. `tick` riceve l'avanzamento da 0 a 1 e restituisce falso per interrompere */
export async function optimize(base: MechDoc, req: Request, tick: (done: number) => Promise<boolean>): Promise<Outcome | null> {
  const vars = variables(base).filter((v) => req.variables.includes(v.id)), c0 = computeCycle(base)!, aim = goals(base, c0).find((g) => g.id === req.goal)!, held = keeps(base, c0).filter((k) => req.keeps.includes(k.id) && k.id !== req.goal);
  const needs = hasLoads(base), F0 = needs ? computeForces(base, c0) : null, g0 = measure(base, c0, F0, req.goal)!, weak = c0.samples.some((s) => s.weak), pull = F0?.cams.map((x) => Math.min(0, ...x.force)) ?? [];
  const value = (v: Variable, z: number) => v.value + z * req.range * v.size;
  /** di quanto una grandezza esce dalla sua tolleranza, in frazione */
  const miss = (k: Keep, x: number | null, tol: number) => (x === null ? 1 : Math.max(0, (k.atLeast ? k.value - x : Math.abs(x - k.value)) / Math.abs(k.value) - (k.atLeast ? 1e-6 : tol)));
  function test(d: MechDoc | null, step: number): { goal: number; keeps: (number | null)[]; c: Cycle } | null {
    if (!d || !analyse(d).ok) return null;
    const c = computeCycle(d, step);
    // un punto morto nuovo nasconderebbe i massimi, invece di abbassarli
    if (!c || !smooth(c) || (!weak && c.samples.some((s) => s.weak))) return null;
    const F = needs ? computeForces(d, c) : null, goal = measure(d, c, F, req.goal);
    if (goal === null || !Number.isFinite(goal) || F?.cams.some((x, i) => Math.min(0, ...x.force) < pull[i]! * 1.001 - 1e-6)) return null;
    return { goal, keeps: held.map((k) => measure(d, c, F, k.id)), c };
  }
  const score = (r: ReturnType<typeof test>, z: number[], tol: number) => {
    const far = z.reduce((s, x) => s + x * x, 0);
    if (!r) return 1e3 + far;
    const g = aim.aim === "value" ? (20 * Math.abs(r.goal - req.target!)) / Math.max(Math.abs(req.target!), 1e-9) : aim.aim === "max" ? -r.goal / Math.max(g0, 1e-9) : r.goal / Math.max(g0, 1e-9);
    // a parità di risultato si preferiscono le misure più vicine a quelle di partenza
    return g + 1e-3 * far + 25 * held.reduce((s, k, i) => s + miss(k, r.keeps[i]!, tol), 0);
  };
  let trials = 0, alive = true;
  const n = vars.length, runs = 3, budget = 140 + 90 * n, total = runs * budget;
  // il margine lascia spazio agli arrotondamenti e al passo più largo
  const at = (z: number[], step: number, tol: number) => { trials++; return score(test(withValues(base, vars, vars.map((v, i) => value(v, z[i]!))), step), z, tol); };
  const pulse = async (done: number) => { alive = alive && await tick(Math.min(1, done / total)); return alive; };
  let best = { x: vars.map(() => 0), v: Infinity };
  for (let k = 0; k < runs && alive; k++) {
    // la seconda parte più larga, la terza rifinisce il migliore con un passo più stretto
    const last = k === runs - 1, r = await evolve((z) => at(z, last ? 2 : ROUGH, req.tolerance * 0.7), last ? best.x : vars.map(() => 0), [0.3, 0.7, 0.08][k]!, budget, 11 + k, (u) => pulse(k * budget + u));
    if (last || r.v < best.v) best = r;
  }
  if (!alive) return null;
  // misure che si possono costruire: al decimo di millimetro, al centesimo se il decimo esce dalla tolleranza o se le aste sono piccole
  const tidy = (small: number) => vars.map((v, i) => { const x = value(v, best.x[i]!); return Math.abs(x - v.value) < 0.5 / small ? v.value : Math.round(x * small) / small; });
  const exact = vars.map((v, i) => value(v, best.x[i]!)), tries = [...(Math.min(...vars.map((v) => v.size)) < 10 ? [] : [tidy(10)]), tidy(100), exact];
  for (const values of tries) {
    const doc = withValues(base, vars, values), r = test(doc, 1);
    if (!doc || !r) continue;
    const kept = held.every((k, i) => miss(k, r.keeps[i]!, req.tolerance) < 1e-4), gain = aim.aim === "value" ? Math.abs(g0 - req.target!) - Math.abs(r.goal - req.target!) : aim.aim === "max" ? r.goal - g0 : g0 - r.goal;
    if (!kept && values !== exact) continue;
    return { doc, goal: { before: g0, after: r.goal }, better: kept && gain > 1e-3 * Math.abs(g0), trials,
      changes: vars.map((v, i) => ({ name: v.name, before: v.value, after: values[i]!, edge: Math.abs(best.x[i]!) > 0.98 })), keeps: held.map((k, i) => ({ id: k.id, before: measure(base, c0, F0, k.id)!, after: r.keeps[i]! })) };
  }
  return { doc: base, goal: { before: g0, after: g0 }, better: false, trials, changes: [], keeps: [] };
}
