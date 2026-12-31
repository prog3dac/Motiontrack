/** Molle, smorzatori, molle di torsione e attrito. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, type Hit, type Knob, show } from "./shared";
import { fmt } from "../render";
import { openMenu } from "../menu";
import { cylinderLength, extremes } from "../../sim/results";
import { computeForces, driverTotals, hasLoads, torsionBends } from "../../sim/forces";
import { computeCycle, type Cycle } from "../../sim/cycle";
import { isPositive } from "../../sim/cam";
import { analyse } from "../../sim/analysis";
import { addTorsion, arms, fitTorsion, TORSION_KEYS, torsionOf, torsionPairs, torsionsAt, torsionState, torsionTorque } from "../../model/torsion";
import { refuse } from "../../model/rules";
import { MAX_MU, type Rubbing } from "../../model/friction";
import { dist, fitSpring, guideOf, type MechDoc, type MSpring, type MTorsion, placeSpring, pointOf, removeItems, SPRING_KEYS, springForce, type SpringKey, springLength, springOf, springState, type TorsionKey, tuneSprings } from "../../model/doc";
import type { Ctx } from "./ctx";

export function springPanels(ctx: Ctx) {
  /** il massimo sforzo degli azionamenti e la spinta minima delle camme aperte con le molle `d` */
  function effects(d: MechDoc): { effort: number; unit: string; contact: number | null } | null {
    if (!ctx.cycle || ctx.cycle.limits || ctx.cycle.stop !== null) return null;
    const F = computeForces(d, ctx.cycle);
    if (!F) return { effort: 0, unit: "N·m", contact: null };
    const T = driverTotals(d, F), cams = d.cams.flatMap((k, i) => (isPositive(k) ? [] : [Math.min(...F.cams[i]!.force)]));
    return { effort: Math.max(0, ...T.flatMap((x) => x.effort.map(Math.abs))), unit: T.some((x) => x.type === "motor") ? "N·m" : "N", contact: cams.length ? Math.min(...cams) : null };
  }
  /** nomi e unità dei dati di una molla */
  const springData = (): Record<SpringKey, [sign: string, name: string, unit: string]> => ({ f1: ["f1", "freccia", "mm"], l1: ["L1", "lungh. libera", "mm"], lo: ["Lo", "lungh. libera", "mm"], lb: ["Lb", "lungh. minima", "mm"], k: ["K", "rigidezza", "N/mm"], p: ["P", "precarico", "N"], c: ["C", "corsa", "mm"], f: ["F", "forza", "N"], i: ["I", "incremento", "%"], cc: ["Cc", "smorz. in chiusura", "N·s/m"], co: ["Ca", "smorz. in apertura", "N·s/m"] });
  /** dato che le proposte possono cambiare: il primo non bloccato. Con f1 bloccata Lo non cambia senza spostare gli attacchi */
  const springFreeKey = (r: MSpring): SpringKey | undefined => ({ push: ["lo", "k"], pull: ["p", "lo", "k"], gas: ["f"], damp: [] } as Record<string, SpringKey[]>)[r.type]!.find((k) => !r.locks.includes(k) && !(k === "lo" && r.locks.includes("f1")));
  const cycleLengths = (c: Cycle | null, r: MSpring): [number, number] | null => { if (!c) return null; const e = extremes(c.samples.map((s) => cylinderLength(c, s, r))); return [e.min, e.max]; };
  /** cambia un solo dato della molla, dal valore più debole al più forte, per tenere il rullo appoggiato o ridurre lo sforzo */
  function propose(id: string, what: "contact" | "effort") {
    const r = springOf(ctx.doc, id)!, key = springFreeKey(r);
    if (!key || !ctx.cycle) return;
    const [sign, , unit] = springData()[key], L = dist(pointOf(ctx.doc, r.a)!, pointOf(ctx.doc, r.b)!);
    const [weak, strong, log] = ({ lo: r.type === "push" ? [L, L * 3, false] : [L, L * 0.3, false], k: [0.01, 1000, true], p: [0, 1000, false], f: [1, 20000, true] } as Record<string, [number, number, boolean]>)[key]!;
    seek({ sign, unit, weak, strong, log, wrong: "cambia il tipo o gli attacchi", set: (d, v) => { springOf(d, id)![key] = v; tuneSprings(d); }, drop: (d) => { d.springs = d.springs.filter((x) => x.id !== id); } }, what);
  }
  function seek({ sign, unit, weak, strong, log, wrong, ...knob }: Knob, what: "contact" | "effort") {
    const at = (t: number) => (log ? weak * (strong / weak) ** t : weak + (strong - weak) * t);
    const test = (v: number) => { const d = structuredClone(ctx.doc); knob.set(d, v); return effects(d)!; };
    // si arrotonda dalla parte più forte
    const round = (v: number) => { const p = 10 ** (Math.floor(Math.log10(Math.max(v, 1e-3))) - 1); return Number(((strong > weak ? Math.ceil(v / p - 1e-6) : Math.floor(v / p + 1e-6)) * p).toPrecision(4)); };
    const set = (v: number, say: string) => { ctx.edit(() => knob.set(ctx.doc, v)); ctx.toast(`${sign} = ${show(v)}${unit === "°" ? "" : " "}${unit}: ${say}`); };
    if (what === "contact") {
      const bare = structuredClone(ctx.doc); knob.drop(bare);
      const none = effects(bare)!.contact!, goal = Math.max(0, -none) * 0.1;
      if (test(strong).contact! <= goal) { ctx.toast(test(strong).contact! < none + 1e-6 ? `Questa molla lavora nel verso sbagliato: ${wrong}` : `Cambiando solo ${sign} non basta: sblocca un altro dato o sposta un attacco`); return; }
      let a = 0, b = 1;
      for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (test(at(m)).contact! > goal) b = m; else a = m; }
      const v = round(at(b));
      set(v, `il rullo resta appoggiato, contatto minimo ${fmt(test(v).contact!, 1)} N`);
      return;
    }
    let t = 0, val = Infinity;
    const take = (x: number) => { if (x < 0 || x > 1) return; const v = test(at(x)).effort; if (v < val - 1e-12) { val = v; t = x; } };
    for (let i = 0; i <= 24; i++) take(i / 24);
    for (let i = 0, h = 1 / 48; i < 9; i++, h /= 2) { const c = t; take(c - h); take(c + h); }
    const now = effects(ctx.doc)!, v = round(at(t)), next = test(v).effort, dec = now.unit === "N" ? 1 : 3, noun = now.unit === "N" ? "spinta" : "coppia";
    if (next > now.effort * 0.999) { ctx.toast(`Cambiando solo ${sign} la ${noun} massima non scende sotto ${fmt(now.effort, dec)} ${now.unit}`); return; }
    set(v, `la ${noun} massima scende da ${fmt(now.effort, dec)} a ${fmt(next, dec)} ${now.unit}`);
  }
  /** cosa fa la molla nel ciclo, uguale in Disegno e in Simula */
  function springRows(r: MSpring): Node[] {
    const F = ctx.forces(), x = F?.springs.find((s) => s.id === r.id), out: Node[] = [];
    if (!x || !ctx.cycle) return [ctx.note("Quando il meccanismo si muove qui leggi corsa e forza della molla nel ciclo.")];
    const L = extremes(x.length), S = extremes(x.force.map(Math.abs)), verb = r.type === "pull" ? "Tiro" : "Spinta";
    out.push(ctx.table([["Lunghezza", `${fmt(L.min, 1)} … ${fmt(L.max, 1)} mm`], ["Corsa", `${fmt(L.max - L.min, 1)} mm`], [`${verb} minima`.replace("Tiro minima", "Tiro minimo"), `${fmt(S.min, 1)} N`], [`${verb} massima`.replace("Tiro massima", "Tiro massimo"), `${fmt(S.max, 1)} N ${ctx.when(ctx.doc, ctx.cycle, S.iMax)}`]]));
    if (L.max - L.min < 1e-6) out.push(ctx.note("Gli attacchi restano sempre alla stessa distanza: la molla non lavora."));
    if (r.type === "push") out.push(ctx.table([["Margine su Lb", `${fmt(L.min - r.lb, 1)} mm`]]));
    if (r.type === "gas") out.push(ctx.table([["Corsa usata", `${fmt(r.l1 - L.min, 1)} di ${show(r.c)} mm`]]));
    if (springState(r, L.min) === "short") out.push(ctx.note(r.type === "gas" ? `La molla arriva a ${fmt(L.min, 1)} mm, ma chiusa del tutto è lunga ${show(r.l1 - r.c)} mm (L1 − C): il meccanismo vero si bloccherebbe.` : `La molla arriva a ${fmt(L.min, 1)} mm, sotto Lb: il meccanismo vero si bloccherebbe o la molla si rovinerebbe.`));
    if (r.type === "gas" && L.max > r.l1 + 1e-3) out.push(ctx.note(`Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre L1 (${ctx.when(ctx.doc, ctx.cycle, L.iMax)}): lo stelo è già tutto fuori e il meccanismo vero si fermerebbe. Disegna il meccanismo nella posizione in cui la molla è più lunga.`));
    if (r.type === "push" ? L.max > r.lo + 1e-3 : r.type === "pull" && L.min < r.lo - 1e-3) out.push(ctx.note(r.type === "push" ? `Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre Lo (${ctx.when(ctx.doc, ctx.cycle, L.iMax)}): lì la molla è scarica e balla. ${r.locks.includes("lo") ? "Lo è bloccata: sposta un attacco." : "Allunga Lo o sposta un attacco."}` : `Gli attacchi si avvicinano fino a ${fmt(L.min, 1)} mm, meno di Lo (${ctx.when(ctx.doc, ctx.cycle, L.iMin)}): lì la molla non tira. ${r.locks.includes("lo") ? "Lo è bloccata: sposta un attacco." : "Accorcia Lo o sposta un attacco."}`));
    return out;
  }
  const hasSprings = () => ctx.doc.torsions.length > 0 || ctx.doc.springs.some((r) => r.type !== "damp");
  /** lo stesso meccanismo senza molle: gli smorzatori restano */
  const springless = (): MechDoc => { const d = structuredClone(ctx.doc); d.springs = d.springs.filter((r) => r.type === "damp"); d.torsions = []; return d; };
  /** cosa costano attrito e smorzatori nel ciclo */
  function lossCard(): Node[] {
    const F = ctx.forces();
    if (!F?.lost || !ctx.cycle) return [];
    const plain = structuredClone(ctx.doc); delete plain.friction; plain.springs = plain.springs.filter((r) => r.type !== "damp");
    const now = effects(ctx.doc), was = effects(plain), dec = now?.unit === "N" ? 1 : 3, out: Node[] = [ctx.h3(ctx.doc.friction ? "Attrito e smorzatori" : "Effetto degli smorzatori")], t = ctx.cycle.samples.map((s) => s.t);
    const work = (w: number[]) => w.reduce((e, x, i) => (i ? e + ((x + w[i - 1]!) / 2) * (t[i]! - t[i - 1]!) : 0), 0), a = work(F.lost.rub), b = work(F.lost.damp), all = a + b, T = t[t.length - 1]! - t[0]!;
    if (now && was) out.push(el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Senza" }), el("th", { textContent: "Con" })), el("tr", {}, ...[now.unit === "N" ? "Spinta massima" : "Coppia massima", `${fmt(was.effort, dec)} ${now.unit}`, `${fmt(now.effort, dec)} ${now.unit}`].map((x) => el("td", { textContent: x })))));
    out.push(ctx.table([["Energia persa in un ciclo", `${fmt(all, 3)} J`], ...(ctx.doc.friction && b > 0 ? [["Negli attriti", `${fmt(a, 3)} J`], ["Negli smorzatori", `${fmt(b, 3)} J`]] as [string, string][] : []), ["Potenza persa media", `${fmt(T > 0 ? all / T : 0, 2)} W`]]));
    if (F.jam?.length) out.push(ctx.note(`Con questo attrito il meccanismo si impunta ${ctx.when(ctx.doc, ctx.cycle, F.jam[0]!)}${F.jam.length > 1 ? ` e in altre ${F.jam.length - 1} posizioni` : ""}: nessuna spinta lo muove. Lì i valori sono calcolati senza attrito. Riduci l'attrito, o cambia le misure perché la spinta sia meno inclinata.`));
    return out;
  }
  function damperRows(r: MSpring): Node[] {
    const x = ctx.forces()?.springs.find((s) => s.id === r.id), out: Node[] = [];
    if (!x || !ctx.cycle) return [ctx.note("Quando il meccanismo si muove qui leggi corsa, velocità e forza dello smorzatore.")];
    const L = extremes(x.length), S = extremes(x.force), a = ctx.cycle.index.get(r.a)! * 2, b = ctx.cycle.index.get(r.b)! * 2, V = extremes(ctx.cycle.samples.map((s, i) => Math.abs((s.q[b]! - s.q[a]!) * (s.v[b]! - s.v[a]!) + (s.q[b + 1]! - s.q[a + 1]!) * (s.v[b + 1]! - s.v[a + 1]!)) / (x.length[i]! || 1)));
    out.push(ctx.table([["Lunghezza", `${fmt(L.min, 1)} … ${fmt(L.max, 1)} mm`], ["Corsa usata", `${fmt(L.max - L.min, 1)} di ${show(r.c)} mm`], ["Velocità massima", `${fmt(V.max, 0)} mm/s ${ctx.when(ctx.doc, ctx.cycle, V.iMax)}`],
      ["Forza massima in chiusura", `${fmt(Math.max(0, S.max), 1)} N`], ["Forza massima in apertura", `${fmt(Math.max(0, -S.min), 1)} N`]]));
    if (L.max - L.min < 1e-6) out.push(ctx.note("Gli attacchi restano sempre alla stessa distanza: lo smorzatore non lavora."));
    if (springState(r, L.min) === "short") out.push(ctx.note(`Lo smorzatore arriva a ${fmt(L.min, 1)} mm, ma chiuso del tutto è lungo ${show(r.l1 - r.c)} mm (L1 − C): il meccanismo vero si bloccherebbe.`));
    if (L.max > r.l1 + 1e-3) out.push(ctx.note(`Gli attacchi si allontanano fino a ${fmt(L.max, 1)} mm, oltre L1 (${ctx.when(ctx.doc, ctx.cycle, L.iMax)}): lo stelo è già tutto fuori e il meccanismo vero si fermerebbe. Disegna il meccanismo nella posizione in cui lo smorzatore è più lungo.`));
    return out;
  }
  function damperPanel(r: MSpring): Node[] {
    const get = () => springOf(ctx.doc, r.id)!, A = pointOf(ctx.doc, r.a)!, B = pointOf(ctx.doc, r.b)!, keys = SPRING_KEYS.damp, all = keys.every((k) => r.locks.includes(k)), span = cycleLengths(ctx.cycle, r);
    const out: Node[] = [ctx.h2(`Smorzatore ${A.name}–${B.name}`), ctx.nameField(ctx.doc.springs, r), ctx.h3("Dati dello smorzatore"), ...keys.map((k) => springField(r, k)),
      ctx.button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => ctx.edit(() => { get().locks = all ? [] : [...keys]; }), "link"),
      ctx.note(r.locks.includes("l1") ? "L1 è bloccata: lo smorzatore resta lungo uguale e il suo supporto lo segue." : "Se sposti gli attacchi cambia L1."),
      ctx.note("La forza è Cc o Ca per la velocità dello stelo, sempre contro il moto. Con 0 in quel verso non frena.")];
    if (r.l1 < 2 * r.c) out.push(ctx.note("L1 è meno del doppio della corsa: lo stelo non starebbe nel corpo. Controlla i dati."));
    if (A.kind === "ground" && B.kind === "ground") out.push(ctx.note("I due attacchi sono a telaio: lo smorzatore non può lavorare. Trascinane uno su un punto mobile."));
    if (span && !r.locks.includes("c")) out.push(ctx.button("Adatta C alla corsa", () => ctx.edit(() => { fitSpring(get(), span[0], r.l1); }), "link"));
    out.push(ctx.h3("Nel ciclo"), ...damperRows(r), ...lossCard(), el("div", { className: "actions" }, ctx.button("Elimina smorzatore", () => ctx.edit(() => removeItems(ctx.doc, new Set([r.id]))), "danger")));
    return out;
  }
  // --- attrito
  const muField = (label: string, v: number, set: (n: number) => void) => ctx.field(label, v, "", set, (n) => n >= 0 && n <= MAX_MU);
  const rubFields = (x: Rubbing, get: () => Rubbing, pins = true, rails = true): Node[] => [
    ...(pins ? [muField("Attrito nei perni μ", x.mu, (n) => { get().mu = n; }), ctx.field("Diametro dei perni", x.d, "mm", (n) => { get().d = n; }, (n) => n >= 0)] : []), ...(rails ? [muField("Attrito nelle guide μ", x.guide, (n) => { get().guide = n; })] : [])];
  /** attrito di un solo punto, al posto di quello del meccanismo */
  function ownFriction(id: string): Node[] {
    if (!ctx.doc.friction || !hasLoads(ctx.doc)) return [];
    const x = ctx.doc.friction.own.find((o) => o.point === id);
    return [ctx.h3("Attrito"), ctx.check("Valori diversi in questo punto", !!x, (v) => ctx.edit(() => { const f = ctx.doc.friction!; if (v) f.own.push({ point: id, mu: f.mu, d: f.d, guide: f.guide }); else f.own = f.own.filter((o) => o.point !== id); })),
      ...(x ? rubFields(x, () => ctx.doc.friction!.own.find((o) => o.point === id)!, true, !!guideOf(ctx.doc, id)) : [])];
  }
  /** confronto con lo stesso meccanismo senza molle */
  function springGain(): Node[] {
    const now = effects(ctx.doc), was = effects(springless());
    if (!now || !was) return [];
    const dec = now.unit === "N" ? 1 : 3, rows: [string, string, string][] = [[now.unit === "N" ? "Spinta massima" : "Coppia massima", `${fmt(was.effort, dec)} ${now.unit}`, `${fmt(now.effort, dec)} ${now.unit}`]];
    if (now.contact !== null) rows.push(["Contatto minimo camma", `${fmt(was.contact ?? 0, 1)} N`, `${fmt(now.contact, 1)} N`]);
    const out: Node[] = [ctx.h3("Effetto delle molle"), el("table", { className: "res wide" }, el("tr", {}, el("td"), el("th", { textContent: "Senza" }), el("th", { textContent: "Con" })), ...rows.map((r) => el("tr", {}, ...r.map((x) => el("td", { textContent: x })))))];
    if (now.contact !== null) out.push(ctx.note(now.contact > 0 ? "Il rullo resta sempre appoggiato alla camma." : "Il rullo si stacca ancora dalla camma: serve una molla più forte."));
    return out;
  }
  /** un dato della molla con il suo lucchetto */
  function springField(r: MSpring, key: SpringKey): Node {
    const get = () => springOf(ctx.doc, r.id)!, [sign, name, unit] = springData()[key], label = `${sign} ${name}`;
    const ok = (n: number) => (key === "f1" || key === "cc" || key === "co" || key === "p" || key === "i" || key === "lb" ? n >= 0 : n > 0) && (key === "lb" ? n < r.lo : key === "c" ? n < r.l1 : key === "lo" ? n > (r.type === "push" ? Math.max(r.lb, r.locks.includes("f1") ? r.f1 : 0) : 0) : key === "f1" && r.type === "push" ? n < r.lo : true);
    return withLock(() => springOf(ctx.doc, r.id)!, key, sign, ctx.field(label, r[key] ?? 0, unit, (n) => {
      const x = get();
      // la freccia scritta sposta il supporto e Lo resta; se il supporto non può muoversi cambia Lo, e si dice
      if (key === "f1" || key === "l1" || (key === "lo" && x.locks.includes("f1"))) {
        const was = { lo: x.lo, f1: x.f1, l1: x.l1 };
        x[key] = n;
        if (placeSpring(ctx.doc, x, springLength(x))) return;
        const L = dist(pointOf(ctx.doc, x.a)!, pointOf(ctx.doc, x.b)!);
        if (key === "f1" && !x.locks.includes("lo") && (x.type === "push" || L - n > 0)) { x.lo = x.type === "push" ? L + n : L - n; ctx.toast(`Gli attacchi non si possono spostare: per avere f1 = ${show(n)} mm cambia Lo, ora ${show(x.lo)} mm`); }
        else { Object.assign(x, was); ctx.toast(key === "l1" ? "Gli attacchi non si possono spostare da qui: per cambiare L1 trascinane uno" : `Gli attacchi non si possono spostare: sblocca ${key === "f1" ? "Lo" : "f1"} per cambiare ${sign}`); }
        return;
      }
      x[key] = n;
    }, ok));
  }
  /** un campo con il suo lucchetto */
  function withLock<K extends string>(get: () => { locks: K[] }, key: K, sign: string, row: HTMLElement): Node {
    const held = get().locks.includes(key);
    return lockRow(held, sign, () => { const x = get(); x.locks = held ? x.locks.filter((k) => k !== key) : [...x.locks, key]; }, row);
  }
  function lockRow(held: boolean, sign: string, toggle: () => void, row: HTMLElement): Node {
    const lock = el("button", { type: "button", className: `lock${held ? " held" : ""}`, title: held ? `Sblocca ${sign}` : `Blocca ${sign}: resta questo valore` });
    lock.setAttribute("aria-label", `Blocca ${sign}`); lock.setAttribute("aria-pressed", String(held));
    lock.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="1.5"/><path d="${held ? "M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" : "M6.5 9V6.5a3.5 3.5 0 0 1 6.6 -1.6"}"/></svg>`;
    lock.onclick = () => ctx.edit(toggle);
    if (held) row.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button").forEach((x) => { x.disabled = true; });
    return el("div", { className: "lockable" }, row, lock);
  }
  let ideasOpen = false;
  /** forza e lunghezza della molla: la retta dei dati, il tratto usato nel ciclo, la posizione disegnata e i limiti */
  function springChart(r: MSpring, L: number, span: [number, number] | null): Node {
    const W = 260, H = 128, x0 = 34, x1 = W - 10, y0 = H - 30, y1 = 14, lo = r.type === "gas" ? r.l1 : r.lo, end = r.type === "push" ? r.lb : r.type === "gas" ? r.l1 - r.c : lo;
    const seen = [L, ...(span ?? []), lo, end], a = Math.min(...seen), b = Math.max(...seen), pad = Math.max(1, (b - a) * 0.06), from = a - pad, to = b + pad;
    const F = (v: number) => Math.abs(springForce(r, v)), top = Math.max(F(a), F(b), F(L), F(lo), 1e-6) * 1.08;
    const X = (v: number) => (x0 + ((v - from) / (to - from)) * (x1 - x0)).toFixed(1), Y = (v: number) => (y0 - (v / top) * (y0 - y1)).toFixed(1);
    const line = (p: number, q: number) => `M${X(p)} ${Y(F(p))}L${X(q)} ${Y(F(q))}`, clip = (v: number) => (r.type === "pull" ? Math.max(v, lo) : Math.min(v, lo));
    const whole = r.type === "pull" ? line(lo, b) : line(a, lo), used = span && clip(span[1]) > clip(span[0]) ? line(clip(span[0]), clip(span[1])) : "";
    const marks = ([[end, r.type === "push" ? "Lb" : "L1−C"], [lo, r.type === "gas" ? "L1" : "Lo"]] as [number, string][]).slice(r.type === "pull" ? 1 : 0);
    const box = el("div", { className: "spring-chart" });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Forza della molla secondo la lunghezza">
      <path class="axis" d="M${x0} ${y1 - 6}V${y0}H${x1}"/><text x="${x0 - 4}" y="${Number(Y(top / 1.08)) + 4}" text-anchor="end">${fmt(top / 1.08, 0)}</text><text x="${x0 - 4}" y="${y0 + 1}" text-anchor="end">0</text><text x="4" y="${y1 - 4}">N</text>
      ${marks.map(([v, t]) => `<path class="limit" d="M${X(v)} ${y1}V${y0}"/><text x="${X(v)}" y="${y0 + 12}" text-anchor="middle">${t}</text>`).join("")}
      <path class="whole" d="${whole}"/><path class="used" d="${used}"/><circle cx="${X(L)}" cy="${Y(F(L))}" r="4.5"/></svg>`;
    box.append(el("p", {}, el("i", { className: "k-dot" }), "disegno", el("i", { className: "k-used" }), "usata nel ciclo"));
    return box;
  }
  function springPanel(r: MSpring): Node[] {
    const get = () => springOf(ctx.doc, r.id)!, A = pointOf(ctx.doc, r.a)!, B = pointOf(ctx.doc, r.b)!, keys = SPRING_KEYS[r.type], all = keys.every((k) => r.locks.includes(k)), span = cycleLengths(ctx.cycle, r), L = dist(A, B), at = springState(r, L);
    const out: Node[] = [ctx.h2(`Molla ${A.name}–${B.name}`), ctx.nameField(ctx.doc.springs, r),
      ctx.choice("Tipo", r.type, [["push", "Compressione"], ["pull", "Trazione"], ["gas", "A gas"]], (v) => { const x = get(); x.type = v as MSpring["type"]; x.locks = []; tuneSprings(ctx.doc); if (span) fitSpring(x, span[0], L); }),
      ctx.h3("Dati della molla"), ...keys.map((k) => springField(r, k)),
      ctx.button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => ctx.edit(() => { get().locks = all ? [] : [...keys]; }), "link"),
      ctx.note(r.type === "gas" ? (r.locks.includes("l1") ? "L1 è bloccata: la molla resta lunga uguale e il suo supporto la segue." : "Se sposti gli attacchi cambia L1.") : !r.locks.includes("f1") ? "Se sposti gli attacchi cambia f1, Lo resta." : r.locks.includes("lo") ? "Lo e f1 sono bloccate: la molla resta lunga uguale e il suo supporto la segue." : "f1 è bloccata: se sposti gli attacchi cambia Lo."),
      ...(r.lo <= 0 ? [] : [springChart(r, L, span)]), ctx.h3("Nella posizione disegnata"), ctx.table([["Lunghezza", `${fmt(L, 1)} mm`], ["Forza", `${fmt(Math.abs(springForce(r, L)), 1)} N`]])];
    if (r.type === "gas") {
      out.push(ctx.table([["Forza a fine corsa", `${fmt(r.f * (1 + r.i / 100), 1)} N`]]));
      if (r.l1 < 2 * r.c) out.push(ctx.note("L1 è meno del doppio della corsa: lo stelo non starebbe nel corpo. Una molla a gas vera è più lunga, controlla i dati."));
    }
    if (at === "slack") out.push(ctx.note(`Gli attacchi sono ${r.type === "push" ? "più lontani" : "più vicini"} di Lo: qui la molla è scarica.`));
    if (r.type === "pull" && r.lo <= 0) out.push(ctx.note("Con questi dati Lo verrebbe negativa: la molla non esiste. Riduci f1 o allontana gli attacchi."));
    if (A.kind === "ground" && B.kind === "ground") out.push(ctx.note("I due attacchi sono a telaio: la molla non può lavorare. Trascinane uno su un punto mobile."));
    out.push(ctx.h3("Nel ciclo"), ...springRows(r));
    const e = effects(ctx.doc);
    if (e) {
      const key = springFreeKey(r), sign = key && springData()[key][0];
      out.push(...springGain());
      const fit = r.type === "push" ? "lb" : r.type === "gas" ? "c" : null, ideas = el("details", { className: "ideas", open: ideasOpen }, el("summary", { textContent: "Proposte" }));
      ideas.ontoggle = () => { ideasOpen = ideas.open; };
      if (span && fit && !r.locks.includes(fit)) ideas.append(ctx.button(`Adatta ${springData()[fit][0]} alla corsa`, () => ctx.edit(() => { fitSpring(get(), span[0], L); }), "link"));
      if (sign && e.contact !== null) ideas.append(ctx.button(`Trova ${sign} che tiene il contatto`, () => propose(r.id, "contact"), "link"));
      if (sign) ideas.append(ctx.button(`Trova ${sign} che riduce la ${e.unit === "N" ? "spinta" : "coppia"}`, () => propose(r.id, "effort"), "link"));
      else ideas.append(ctx.note("I dati che contano sono bloccati: l'app non propone valori. Puoi ancora spostare gli attacchi."));
      out.push(ideas);
    }
    out.push(el("div", { className: "actions" }, ctx.button("Elimina molla", () => ctx.edit(() => removeItems(ctx.doc, new Set([r.id]))), "danger")));
    return out;
  }
  // --- molle di torsione
  const torsionData: Record<TorsionKey, [sign: string, name: string, unit: string]> = { a0: ["αo", "angolo libero", "°"], am: ["αmax", "freccia massima", "°"], k: ["K", "rigidezza angolare", "N·mm/°"], a1: ["α1", "freccia angolare", "°"] };
  const torsionKey = (t: MTorsion): TorsionKey | undefined => (["a1", "k"] as const).find((k) => !t.locks.includes(k));
  const between = (p: { a: string | null; b: string }) => `${p.a === null ? "Telaio" : ctx.nameOf(p.a).replace(/^./, (c) => c.toUpperCase())} e ${ctx.nameOf(p.b)}`;
  const torsionSpan = (c: Cycle | null, t: MTorsion): [number, number] | null => { if (!c) return null; const e = extremes(torsionBends(ctx.doc, c, t)); return [e.min, e.max]; };
  function proposeTorsion(id: string, what: "contact" | "effort") {
    const t = torsionOf(ctx.doc, id)!, key = torsionKey(t), span = torsionSpan(ctx.cycle, t);
    if (!key || !span) return;
    const [sign, , unit] = torsionData[key];
    // la freccia si ferma dove la molla resterebbe comunque entro αmax
    seek({ sign, unit, weak: key === "a1" ? 0 : 0.1, strong: key === "a1" ? Math.max(1, t.am - (span[1] - t.a1)) : 1e6, log: key === "k", wrong: "cambia «Spinge»", set: (d, v) => { torsionOf(d, id)![key] = v; }, drop: (d) => { d.torsions = d.torsions.filter((x) => x.id !== id); } }, what);
  }
  function torsionRows(t: MTorsion): Node[] {
    const x = ctx.forces()?.torsions.find((s) => s.id === t.id), out: Node[] = [];
    if (!x || !ctx.cycle) return [ctx.note("Quando il meccanismo si muove qui leggi freccia e coppia della molla nel ciclo.")];
    const B = extremes(x.bend), T = extremes(x.torque);
    out.push(ctx.table([["Freccia nel ciclo", `${fmt(B.min, 1)} … ${fmt(B.max, 1)}°`], ["Coppia minima molla", `${fmt(T.min, 0)} N·mm`], ["Coppia massima molla", `${fmt(T.max, 0)} N·mm ${ctx.when(ctx.doc, ctx.cycle, T.iMax)}`], ["Margine su αmax", `${fmt(t.am - B.max, 1)}°`]]));
    if (ctx.cycle.closed && Math.abs(x.bend[x.bend.length - 1]! - x.bend[0]!) > 180) out.push(ctx.note("In un ciclo l'elemento fa giri interi: una molla di torsione vera si avvolgerebbe fino a rompersi. Mettila dove l'elemento oscilla."));
    else {
      if (B.max - B.min < 1e-6) out.push(ctx.note("L'angolo non cambia mai: la molla dà sempre la stessa coppia."));
      if (torsionState(t, B.max) === "over") out.push(ctx.note(`La molla arriva a ${fmt(B.max, 1)}°, oltre αmax (${ctx.when(ctx.doc, ctx.cycle, B.iMax)}): si rovinerebbe.`));
      if (torsionState(t, B.min) === "slack") out.push(ctx.note(`La molla si apre oltre l'angolo libero (${ctx.when(ctx.doc, ctx.cycle, B.iMin)}): lì è scarica e non spinge. ${t.locks.includes("a1") ? "α1 è bloccata." : "Aumenta α1."}`));
    }
    return out;
  }
  function torsionChart(t: MTorsion, span: [number, number] | null): Node {
    const W = 260, H = 128, x0 = 44, x1 = W - 10, y0 = H - 30, y1 = 14, seen = [0, t.am, t.a1, ...(span && span[1] - span[0] < 720 ? span : [])], a = Math.min(...seen), b = Math.max(...seen), pad = (b - a) * 0.05, from = a - pad, to = b + pad, top = Math.max(torsionTorque(t, b), 1e-6) * 1.08;
    const X = (v: number) => (x0 + ((v - from) / (to - from)) * (x1 - x0)).toFixed(1), Y = (v: number) => (y0 - (torsionTorque(t, v) / top) * (y0 - y1)).toFixed(1), line = (p: number, q: number) => `M${X(p)} ${Y(p)}L${X(q)} ${Y(q)}`;
    const used = span && span[1] - span[0] < 720 && span[1] > 0 ? line(Math.max(0, span[0]), span[1]) : "", box = el("div", { className: "spring-chart" });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Coppia della molla secondo la freccia angolare">
      <path class="axis" d="M${x0} ${y1 - 6}V${y0}H${x1}"/><text x="${x0 - 4}" y="${y1 + 10}" text-anchor="end">${fmt(top / 1.08, 0)}</text><text x="${x0 - 4}" y="${y0 + 1}" text-anchor="end">0</text><text x="4" y="${y1 - 4}">N·mm</text>
      ${([[0, "0°"], [t.am, "αmax"]] as [number, string][]).map(([v, n]) => `<path class="limit" d="M${X(v)} ${y1}V${y0}"/><text x="${X(v)}" y="${y0 + 12}" text-anchor="middle">${n}</text>`).join("")}
      <path class="whole" d="${line(0, b)}"/><path class="used" d="${used}"/><circle cx="${X(t.a1)}" cy="${Y(t.a1)}" r="4.5"/></svg>`;
    box.append(el("p", {}, el("i", { className: "k-dot" }), "disegno", el("i", { className: "k-used" }), "usata nel ciclo"));
    return box;
  }
  function torsionPanel(t: MTorsion): Node[] {
    const get = () => torsionOf(ctx.doc, t.id)!, pairs = torsionPairs(ctx.doc, t.at), same = (p: { a: string | null; b: string }) => p.a === t.a && p.b === t.b, all = TORSION_KEYS.every((k) => t.locks.includes(k)), span = torsionSpan(ctx.cycle, t), state = torsionState(t, t.a1);
    if (!pairs.some(same)) pairs.unshift({ a: t.a, b: t.b });
    const out: Node[] = [ctx.h2(`Molla di torsione in ${pointOf(ctx.doc, t.at)!.name}`), ctx.nameField(ctx.doc.torsions, t),
      ctx.choice("Lavora tra", String(pairs.findIndex(same)), pairs.map((p, i) => [String(i), between(p)]), (v) => { const p = pairs[Number(v)]!; Object.assign(get(), p); }),
      ctx.choice("Spinge", String(t.dir), [["1", "In senso antiorario"], ["-1", "In senso orario"]], (v) => { get().dir = v === "1" ? 1 : -1; }),
      ctx.note(`Il verso è quello in cui gira ${ctx.nameOf(t.b)}${t.a === null ? "" : ` rispetto a ${ctx.nameOf(t.a)}`}.`),
      ctx.h3("Dati della molla"), ...TORSION_KEYS.map((k) => { const [sign, name, unit] = torsionData[k], label = `${sign} ${name}`; return withLock(get, k, sign, ctx.field(label, t[k], unit, (n) => { get()[k] = n; }, (n) => (k === "a1" || k === "a0" ? n >= 0 : n > 0))); }),
      ctx.button(all ? "Sblocca tutti i dati" : "Blocca tutti i dati", () => ctx.edit(() => { get().locks = all ? [] : [...TORSION_KEYS]; }), "link"),
      ctx.note(t.locks.includes("a1") ? "α1 è bloccata: se giri l'elemento il braccio fisso lo segue." : "Se giri l'elemento cambia α1, il braccio fisso resta dov'è."),
      torsionChart(t, span), ctx.h3("Nella posizione disegnata"),
      ctx.table([["Angolo tra i bracci", `${fmt(t.a0 - t.a1, 1)}°`], ["Direzione braccio fisso", `${fmt(((arms(ctx.doc, t, (id) => pointOf(ctx.doc, id)!, t.a1).a % 360) + 360) % 360, 1)}°`], ["Coppia della molla", `${fmt(torsionTorque(t, t.a1), 0)} N·mm`]])];
    if (state === "slack") out.push(ctx.note("Qui la molla è oltre il suo angolo libero: è scarica e non spinge."));
    out.push(ctx.h3("Nel ciclo"), ...torsionRows(t));
    const e = effects(ctx.doc), key = torsionKey(t);
    if (e) {
      out.push(...springGain());
      const ideas = el("details", { className: "ideas", open: ideasOpen }, el("summary", { textContent: "Proposte" }));
      ideas.ontoggle = () => { ideasOpen = ideas.open; };
      if (span && span[1] - span[0] < 350 && !t.locks.includes("am")) ideas.append(ctx.button("Adatta αmax alla corsa", () => ctx.edit(() => fitTorsion(get(), ...span)), "link"));
      if (key && e.contact !== null) ideas.append(ctx.button(`Trova ${torsionData[key][0]} che tiene il contatto`, () => proposeTorsion(t.id, "contact"), "link"));
      if (key) ideas.append(ctx.button(`Trova ${torsionData[key][0]} che riduce la ${e.unit === "N" ? "spinta" : "coppia"}`, () => proposeTorsion(t.id, "effort"), "link"));
      else ideas.append(ctx.note("I dati che contano sono bloccati: l'app non propone valori."));
      out.push(ideas);
    }
    out.push(el("div", { className: "actions" }, ctx.button("Elimina molla", () => ctx.edit(() => removeItems(ctx.doc, new Set([t.id]))), "danger")));
    return out;
  }
  /** molla nuova su una cerniera: se può stare tra elementi diversi si sceglie prima tra quali */
  function placeTorsion(h: Hit, e: { clientX: number; clientY: number }) {
    if (h?.type === "torsion") { ctx.sel = new Set([h.t.id]); ctx.refresh(); return; }
    const p = h?.type === "point" ? h.p : null, pairs = p ? torsionPairs(ctx.doc, p.id) : [], free = pairs.filter((x) => !torsionsAt(ctx.doc, p!.id).some((t) => (t.a === x.a && t.b === x.b) || (t.a === x.b && t.b === x.a)));
    if (!p || !pairs.length) { ctx.toast(refuse(ctx.doc, "torsion", p?.id)); return; }
    if (!free.length) { ctx.sel = new Set([torsionsAt(ctx.doc, p.id)[0]!.id]); ctx.refresh(); ctx.toast(`In ${p.name} c'è già una molla di torsione`); return; }
    const put = (x: { a: string | null; b: string }) => ctx.edit(() => {
      const t = addTorsion(ctx.doc, p.id, x.a, x.b), span = analyse(ctx.doc).ok ? torsionSpan(computeCycle(ctx.doc, 3), t) : null;
      if (span) fitTorsion(t, ...span, true);
      ctx.sel = new Set([t.id]);
    });
    if (free.length === 1) put(free[0]!);
    else openMenu(e.clientX + 30, e.clientY, `Tra quali elementi lavora la molla in ${p.name}?`, [free.map((x) => ({ label: between(x), run: () => put(x) }))]);
  }

  return { ownFriction, lockRow, rubFields, hasSprings, springGain, damperRows, springRows, torsionRows, lossCard, damperPanel, springPanel, torsionPanel, placeTorsion, cycleLengths, springData, between, torsionData, springless };
}
