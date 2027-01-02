/** Traiettorie scritte a tabella: il moto nel piano, gli spigoli presi in corsa, e il passaggio da e verso le posizioni in X e Y. */
import type { MMotion, MotionStep } from "../model/doc";
import { compile } from "../model/plan";
import { geoOf, lap, MAX_POINTS, reshape, type Route } from "../model/route";
import { type TablePlan } from "../model/table";
import { lawTime, runLaw, targetLaw } from "./drive";
import { endOf, roams } from "./law";
import { toTable } from "./totable";

/** spigoli vivi che si attraversano senza fermarsi, con la velocità più alta: lì la direzione cambia di colpo */
export function fastCorners(r: Route, law: MotionStep[]): { node: number; v: number }[] {
  const g = geoOf(r), N = 240, all = law.map((s, i) => { const b = endOf(law, i), a = b - s.time; return Array.from({ length: N + 1 }, (_, j) => runLaw(law, Math.min(b - 1e-9 * s.time, a + (s.time * j) / N + 1e-9 * s.time))); }), top = Math.max(...all.flat().map((m) => Math.abs(m.v)));
  return g.sharp.flatMap((node) => {
    const at = g.nodes[node]!;
    let v = 0;
    for (const part of all) for (let j = 0; j < N; j++) {
      const a = part[j]!, b = part[j + 1]!, lo = Math.min(a.s, b.s) - 1e-6, hi = Math.max(a.s, b.s) + 1e-6;
      for (let k = Math.ceil((lo - at) / g.L); at + k * g.L <= hi; k++) {
        if (r.open && k) continue;
        const S = at + k * g.L, f = Math.abs(b.s - a.s) < 1e-9 ? 0 : Math.max(0, Math.min(1, (S - a.s) / (b.s - a.s)));
        // vicino a una fermata la velocità va con la radice dello spazio: si conta solo se supera quella
        const w = Math.abs(f < 1e-3 ? a.v : f > 0.999 ? b.v : a.v + (b.v - a.v) * f);
        v = Math.max(v, w);
      }
    }
    return v > 0.01 * top ? [{ node, v }] : [];
  });
}
/** cambia il percorso e rifà la legge; torna perché non si può. `fn` può dire dove va ogni punto di prima */
export function editRoute(m: MMotion, fn: (r: Route) => (number | null)[] | void): string | null {
  try {
    const next = structuredClone(m.route!), keep = fn(next);
    reshape(m, next, keep ?? undefined);
    const law = compile(m.plan!, "mm");
    if (typeof law === "string") return law;
    m.law = law;
    return null;
  } catch (x) { if (typeof x === "string") return x; throw x; }
}
/** di quanto si va oltre la fine di un percorso aperto, mm */
export function overrun(r: Route, law: MotionStep[]): number {
  if (!r.open) return 0;
  const { L } = geoOf(r), T = lawTime(law);
  let most = 0;
  for (let i = 0; i < 400; i++) { const { s } = runLaw(law, (T * i) / 400); most = Math.max(most, -s, s - L); }
  return most > 1e-3 ? most : 0;
}
const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
/**
 * Traiettoria a posizioni scritta come percorso e tabella. Con i tratti dritti il moto resta quello, oppure torna perché non si può.
 * Una curva continua passa dagli stessi punti, ma a velocità costante: `changed` lo dice.
 */
export function toRoute(w: MMotion): { route: Route; plan: TablePlan; law: MotionStep[]; changed: boolean } | string {
  const no = "Questa traiettoria non ha una tabella equivalente: resta scritta com'è", at = w.law.map((s) => ({ x: s.to, y: s.y ?? 0 })), home = { x: 0, y: 0 };
  if (!same(at[at.length - 1]!, home)) return "La traiettoria non torna alla partenza: l'ultima posizione deve essere 0, 0";
  const points = at.filter((p, i) => !same(p, i ? at[i - 1]! : home));
  if (points.length < 2) return "La traiettoria sta ferma: scrivi prima una posizione diversa dalla partenza";
  points.pop();
  if (w.smooth) {
    if (points.length > MAX_POINTS) return no;
    const route: Route = { points, r: 0, curve: true }, { L } = geoOf(route), T = lawTime(w.law), plan: TablePlan = { type: "table", total: L, law: "cycloidal", rows: [{ k: "c", v: L / T, d: T, w: ["d", "v"] }] }, law = compile(plan);
    return typeof law === "string" ? law : { route, plan, law, changed: true };
  }
  if (w.law.some((_, i) => roams(w.law, i, "time"))) return no;
  // andata e ritorno per gli stessi punti: il percorso è aperto
  const n = points.length, back = n > 1 && n % 2 === 1 && points.every((p, i) => same(p, points[n - 1 - i]!)), open = back || n === 1, route: Route = open ? { points: points.slice(0, (n + 1) / 2), r: 0, open: true } : { points, r: 0 }, g = geoOf(route);
  if (route.points.length > MAX_POINTS) return no;
  let k = 0;
  const flat = w.law.map((s, i): MotionStep => { if (!same(at[i]!, i ? at[i - 1]! : home)) k++; const { y: _, ...rest } = s, m = route.points.length; return { ...rest, to: open ? g.nodes[k <= m ? k : 2 * m - k]! : g.nodes[k] ?? g.L }; }), plan = toTable(flat, "time");
  if (typeof plan === "string") return no;
  plan.total = lap(route);
  const law = compile(plan);
  if (typeof law === "string") return no;
  const a = targetLaw(w), b = targetLaw({ ...w, law, route, plan }), T = lawTime(w.law), size = Math.max(...points.map((p) => Math.hypot(p.x, p.y)));
  for (let i = 0; i < 500; i++) { const t = (T * (i + 0.5)) / 500; if (Math.hypot(a[0]!(t).s - b[0]!(t).s, a[1]!(t).s - b[1]!(t).s) > 1e-3 * size) return no; }
  return { route, plan, law, changed: false };
}
/** torna a posizioni in X e Y: dove finisce un tratto e dove si passa da un punto. In ogni posizione ci si ferma, quindi il moto cambia */
export function toPoints(w: MMotion): MotionStep[] | string {
  const r = w.route!, g = geoOf(r), T = lawTime(w.law), N = 4000, cuts = new Set<number>(w.law.map((_, i) => endOf(w.law, i)));
  let was = runLaw(w.law, 0).s;
  for (let i = 1; i <= N; i++) {
    const s = runLaw(w.law, ((T * i) / N) * (1 - 1e-12)).s;
    for (const q of g.nodes) for (const k of r.open ? [0] : [-1, 0, 1, 2]) { const S = q + k * g.L; if ((was - S) * (s - S) < 0 && ![...cuts].some((c) => Math.abs(c - (T * i) / N) < T / 200)) cuts.add((T * i) / N); }
    was = s;
  }
  const times = [...cuts].sort((a, b) => a - b), round = (v: number) => Math.round(v * 100) / 100 || 0;
  if (times.length > 36) return "A posizioni ce ne stanno 36: accorcia prima la tabella";
  return times.map((t, i) => { const p = g.at(runLaw(w.law, Math.min(t, T * (1 - 1e-12))).s), end = i === times.length - 1; return { time: t - (times[i - 1] ?? 0), to: end ? 0 : round(p.x), y: end ? 0 : round(p.y), profile: "cycloidal" }; });
}
