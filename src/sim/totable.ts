/** Riscrive come tabella dei tratti una legge a posizioni, o fatta con un altro metodo. Si usa solo se il moto resta quello. */
import { envOf, hold, readTable, rest, type Row, type RowLaw, settleTable, at as tableAt, type TablePlan } from "../model/table";
import { endOf, isBlend, isConst, isStill, type LawMode, lawSpan, type LawStep, lawValue, spanOf, startOf } from "./law";

interface Bit { k: "c" | "r"; T: number; law: RowLaw; q: number; v0: number; v1: number; h: number }
const nil = (v: number) => Math.abs(v) < 1e-6;
const runOf = (s?: LawStep) => (s && "run" in s ? s.run : undefined);
/** la legge come tratti costanti e raccordi, con le velocità che ha nei nodi */
function bits(law: LawStep[], mode: LawMode): Bit[] {
  const out: Bit[] = [], c = (T: number, v: number) => out.push({ k: "c", T, law: "cycloidal", q: 0, v0: v, v1: v, h: v * T }), r = (T: number, p: RowLaw, v0: number, v1: number, h: number, q = 0) => out.push({ k: "r", T, law: p, q, v0, v1, h });
  for (let i = 0; i < law.length; i++) {
    const s = law[i]!, T = spanOf(s), t1 = endOf(law, i), t0 = t1 - T, a = startOf(law, i, "to", mode), v = (u: number) => lawValue(law, u, "to", mode)[1], R = runOf(s), h = s.to - a, own: RowLaw = s.profile === "const" ? "ramp" : s.profile;
    if (R) {
      // raccordo, rampa e raccordo dell'accelerazione sono una rampa dolce
      const [v0, v1, a0, a1] = R, u = runOf(law[i + 1]), w = runOf(law[i + 2]), z = law[i + 2];
      if (!a0 && a1 && s.profile === "cycloidal" && u && law[i + 1]!.profile === "const" && u[0] !== u[1] && w && z!.profile === "cycloidal" && Math.abs(w[2] - a1) < 1e-6 * Math.abs(a1) && !w[3] && Math.abs(spanOf(z!) - T) < 1e-9) {
        const all = 2 * T + spanOf(law[i + 1]!);
        r(all, "ramp", v0, w[1], z!.to - a, T / all); i += 2;
      } else if (s.profile === "const" && v0 === v1 && !a0 && !a1) c(T, v0); else r(T, own, v0, v1, h);
    } else if (isStill(law, i, mode)) c(T, 0);
    else if (isConst(law, i, mode)) {
      let V = 0;
      for (let k = 0; k < 99; k++) V = Math.max(V, Math.abs(v(t0 + (T * (k + 0.5)) / 99)));
      V *= Math.sign(h);
      const e = (s.ease ?? 0) * T, ea = Math.abs(v(t0 + T * 1e-9)) < Math.abs(V) / 2 ? e : 0, eb = Math.abs(v(t1 - T * 1e-9)) < Math.abs(V) / 2 ? e : 0;
      if (ea) r(ea, "harmonic", 0, V, (V * ea) / 2);
      c(T - ea - eb, V);
      if (eb) r(eb, "harmonic", V, 0, (V * eb) / 2);
    } else r(T, isBlend(law, i, mode) ? "poly5" : own, v(t0 + T * 1e-9), v(t1 - T * 1e-9), h);
  }
  return out;
}
/** tabella con lo stesso moto, o perché non si può. Lo scarto ammesso è un millesimo della corsa */
export function toTable(law: LawStep[], mode: LawMode): TablePlan | string {
  const B = bits(law, mode), total = law[law.length - 1]!.to, T = lawSpan(law);
  let last = B.length - 1, s = mode === "loop" ? total : 0;
  while (last > 0 && B[last]!.k === "c" && nil(B[last]!.v0)) last--;
  const rows = B.map((g, i): Row => {
    s += g.h;
    if (g.k === "c") return nil(g.v0) ? rest(g.T) : hold(g.v0, g.T, mode === "line" ? ["d", "v"] : undefined);
    const clean = Math.abs(g.h - ((g.v0 + g.v1) / 2) * g.T) < 1e-6 * (1 + Math.abs(g.h));
    return { k: "r", law: g.law, d: g.T, ...(g.law === "ramp" ? { q: g.q } : {}), ...(B[i + 1]?.k === "r" && !nil(g.v1) ? { ve: g.v1 } : {}), ...(i !== last && !clean ? { s: s } : {}) };
  });
  const main = B.find((g) => g.k === "r")?.law ?? "cycloidal", d = readTable({ type: "table", rows, total, law: main, ...(mode === "loop" ? { deg: true } : mode === "line" ? { line: true, ends: true } : {}) }), no = "Questa legge non ha una tabella equivalente: resta scritta com'è";
  if (!d) return no;
  const m = settleTable(d, envOf(d));
  let lo = Infinity, hi = -Infinity, gap = 0;
  for (let i = 0; i < 2000; i++) { const t = (T * (i + 0.5)) / 2000, x = lawValue(law, t, "to", mode)[0]; lo = Math.min(lo, x); hi = Math.max(hi, x); gap = Math.max(gap, Math.abs(tableAt(m, t)[0] - x)); }
  return Math.abs(m.T - T) > 1e-6 * T || gap > 1e-3 * (hi - lo) + 1e-9 ? no : d;
}
