/** Metodi per scrivere una legge di moto: a posizioni o con un profilo di velocità. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, parseNum, PROFILES, show } from "./shared";
import { stepOf, withSteps } from "../steps";
import { lawTime, runLaw } from "../../sim/drive";
import { defaultSteps, type MAxis, type MotionStep, type Profile } from "../../model/doc";
import { closed, compile, defaultMove, defaultSpeed, type HoldStep, MAX_MOVES, MAX_PLAN, moveParts, type MovePlan, type Plan, type Planned, type PlanStep, type SpeedPlan, toPositions } from "../../model/plan";
import { dropPart, setSpeed } from "../../model/planedit";
import { toTable } from "../../sim/totable";
import type { Ctx } from "./ctx";

/** unità in cui si scrivono velocità e accelerazioni: `k` è quanto vale una in unità al secondo */
export interface PlanUnits { unit: "mm" | "°"; speed: [string, number]; acc: [string, number] }
export const unitsOf = (unit: "mm" | "°", motor = false): PlanUnits => ({ unit, speed: motor ? ["g/min", 6] : [`${unit}/s`, 1], acc: unit === "mm" ? ["m/s²", 1000] : ["°/s²", 1] });
export const METHODS: [string, string][] = [["table", "Tabella dei tratti"], ["law", "A posizioni"], ["speed", "Profilo di velocità"], ["move", "Posizionamento"]];

/** come è scritta una legge, in una riga */
export const methodText = (x: Planned) => (x.plan ? METHODS.find(([k]) => k === x.plan!.type)![1].toLowerCase() : "a posizioni");

const deg = (u: PlanUnits) => (u.unit === "°" ? "°" : " mm");

export function planPanels(ctx: Ctx) {
  /** passa a un altro metodo. Quello nuovo parte da una proposta con la stessa ampiezza; a posizioni restano i nodi che ci sono */
  function setMethod(x: Planned, v: string, rpm?: number) {
    const was = x.law, most = was?.reduce((a, s) => (Math.abs(s.to) > Math.abs(a) ? s.to : a), 0) || 40;
    if (v === "law") {
      if (x.plan?.type === "speed" && was && was.length > MAX_PLAN) { ctx.toast(`Questa legge ha ${was.length} tratti e a posizioni ce ne stanno ${MAX_PLAN}: accorciala prima di cambiare metodo`); return false; }
      const from = x.plan;
      delete x.plan;
      x.law = from && was ? toPositions(was, from) : defaultSteps(60 * (Math.sign(rpm ?? 1) || 1));
      if (from) ctx.toast("Restano tempi, posizioni e velocità a fine tratto; dove c'era una rampa il moto cambia un po'. Ctrl+Z torna al metodo di prima");
      return;
    }
    if (v === "table") {
      // il moto resta quello di prima, scritto in un altro modo
      const plan = was ? toTable(was, "time") : ctx.firstTable(6 * (rpm ?? 30)), law = typeof plan === "string" ? plan : compile(plan);
      if (typeof plan === "string" || typeof law === "string") { ctx.toast(String(typeof plan === "string" ? plan : law)); return false; }
      x.plan = plan; x.law = law; return;
    }
    // un attuatore con i limiti di catalogo parte da quelli
    const axis = x as Partial<MAxis>, turn = rpm === undefined ? undefined : 6 * rpm;
    x.plan = v === "move" ? defaultMove(most, turn, axis.speed, axis.accel && axis.accel * 1000) : defaultSpeed(most, turn);
    x.law = compile(x.plan) as MotionStep[];
    if (was) ctx.toast("Il nuovo metodo parte da una legge proposta. Ctrl+Z torna a quella di prima");
  }
  /** la tabella sta nella finestra Tratti: scegliendola si apre, a modifica fatta */
  const openAfter = (id: string, v: string, done: boolean | void) => { if (v === "table" && done !== false) queueMicrotask(() => ctx.openLaws(id)); return done; };
  /** modifica il metodo e rifà la legge; se non torna dice perché e non cambia niente */
  const change = (get: () => Planned, u: PlanUnits, fn: (p: Plan) => boolean | void) => ctx.edit(() => {
    const x = get(), p = x.plan!;
    if (fn(p) === false) return false;
    const law = compile(p, u.unit, (v) => `${show(v / u.speed[1], 2)} ${u.speed[0]}`);
    if (typeof law === "string") { ctx.toast(law); return false; }
    x.law = law;
  });
  /** posizione e velocità lungo il ciclo, ognuna con la sua scala */
  function planChart(law: MotionStep[], u: PlanUnits): Element {
    const T = lawTime(law), n = 360, all = Array.from({ length: n + 1 }, (_, i) => runLaw(law, (i / n) * T * 0.999999));
    const line = (f: (i: number) => number, cls: string) => { const v = all.map((_, i) => f(i)), hi = Math.max(1e-9, ...v), lo = Math.min(0, ...v), y = (x: number) => (76 - ((x - lo) / (hi - lo)) * 72).toFixed(2); return { d: `<path class="curve ${cls}" d="${v.map((x, i) => `${i ? "L" : "M"}${i} ${y(x)}`).join("")}"/>`, zero: y(0) }; };
    const pos = line((i) => all[i]!.s, ""), vel = line((i) => all[i]!.v, "second"), box = el("div");
    let sum = 0;
    const edges = law.slice(0, -1).map((s) => { sum += s.time; const x = ((sum / T) * 360).toFixed(2); return `<line class="edge" x1="${x}" x2="${x}" y1="0" y2="80"/>`; }).join("");
    box.innerHTML = `<svg class="cam-chart" viewBox="0 0 360 80" preserveAspectRatio="none" role="img" aria-label="Posizione e velocità nel tempo">${edges}<line class="edge" x1="0" x2="360" y1="${vel.zero}" y2="${vel.zero}"/>${pos.d}${vel.d}</svg>`;
    box.append(el("p", { className: "plan-key" }, el("span", { className: "first", textContent: `posizione, ${u.unit}` }), el("span", { className: "second", textContent: `velocità, ${u.speed[0]}` })));
    return box;
  }
  const cell = (value: number, name: string, unit: string, test: (v: number) => boolean, apply: (v: number) => void) => {
    const i = el("input", { type: "text", inputMode: "decimal", value: show(value) });
    i.setAttribute("aria-label", name);
    i.onchange = () => { const v = parseNum(i.value); if (!Number.isFinite(v) || !test(v)) { i.classList.add("invalid"); ctx.toast("Valore non valido"); return; } apply(v); };
    i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
    return el("span", { className: "plan-cell" }, withSteps(i, { step: stepOf(unit), exact: value, test, limit: ctx.atLimit }), el("span", { textContent: unit }));
  };
  const pick = (name: string, value: string, options: [string, string][], apply: (v: string) => void) => {
    const s = el("select", {}, ...options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = value; s.setAttribute("aria-label", name); s.onchange = () => apply(s.value);
    return s;
  };
  const isTime = (v: number) => v > 0 && v <= 3600, other = (v: number) => Number.isFinite(v) && v !== 0;

  /** pannello di una legge scritta con un metodo diverso dalle posizioni */
  function planFields(id: string, get: () => Planned, u: PlanUnits, what: string, cam = 0): Node[] {
    if (get().plan!.type === "table") return ctx.tableFields(id, get, u, what);
    const { plan, law } = get() as { plan: MovePlan | SpeedPlan; law: MotionStep[] }, edit = (fn: (p: Plan) => boolean | void) => change(get, u, fn), T = lawTime(law), end = law[law.length - 1]!.to;
    const top = Math.max(...law.flatMap((s) => [Math.abs(s.run![0]), Math.abs(s.run![1])])), acc = Math.max(...Array.from({ length: 2001 }, (_, i) => Math.abs(runLaw(law, (T * i) / 2001).a)));
    return [planChart(law, u), ctx.lawsButton(id), ...(plan.type === "move" ? moveTable(plan, edit as (fn: (p: MovePlan) => boolean | void) => void, u, what) : speedTable(plan, law, edit as (fn: (p: SpeedPlan) => boolean | void) => void, u, what)),
      ctx.table([["Durata del ciclo", `${show(T)} s`], ["Posizione finale", `${show(end, 2)}${deg(u)}`], ["Velocità massima del profilo", `${show(top / u.speed[1], 1)} ${u.speed[0]}`], ["Accelerazione massima del profilo", `${show(acc / u.acc[1], 2)} ${u.acc[0]}`]]),
      ...(cam && Math.abs(cam / T - 1) > 1e-6 ? [ctx.note(`Il ciclo dura un giro della camma, ${show(cam)} s invece di ${show(T)}: velocità × ${show(T / cam, 2)}.`)] : [])];
  }
  function moveTable(plan: MovePlan, edit: (fn: (p: MovePlan) => boolean | void) => void, u: PlanUnits, what: string): Node[] {
    const [su, sk] = u.speed, [au, ak] = u.acc, parts = moveParts(plan), name = (t: string, i: number) => `${t} ${i + 1}: ${what}`;
    const limit = (label: string, value: number, unit: string, apply: (p: MovePlan, n: number) => void, test = (n: number) => n > 0) => ctx.field(label, value, unit, (n) => { edit((p) => apply(p, n)); return false; }, test, label, (fn) => { fn(); });
    const rows = plan.moves.map((m, i) => {
      const from = i ? plan.moves[i - 1]!.to : 0, part = parts[i]!, top = Math.max(0, ...part.map((s) => Math.max(Math.abs(s.run![0]), Math.abs(s.run![1])))), time = part.reduce((a, s) => a + s.time, 0) - m.hold;
      const rm = ctx.button("×", () => edit((p) => { p.moves.splice(i, 1); }));
      rm.title = "Togli lo spostamento"; rm.setAttribute("aria-label", name("Togli lo spostamento", i)); rm.disabled = plan.moves.length < 2;
      return el("div", { className: "plan-step hold" }, el("span", { className: "plan-n", textContent: String(i + 1) }), el("div", { className: "plan-body" },
        el("div", { className: "plan-row" }, el("span", { textContent: "a" }), cell(m.to, name("Arrivo dello spostamento", i), u.unit, Number.isFinite, (n) => edit((p) => { p.moves[i]!.to = n; })), el("span", { textContent: "sosta" }), cell(m.hold, name("Sosta dopo lo spostamento", i), "s", (n) => n >= 0 && n <= 3600, (n) => edit((p) => { p.moves[i]!.hold = n; })), rm),
        el("p", { textContent: m.to === from ? "resta fermo" : `in ${show(time)} s · ${top < plan.speed * (1 - 1e-6) ? `arriva solo a ${show(top / sk, 1)} ${su}: lo spazio è poco` : `raggiunge ${show(top / sk, 1)} ${su}`}` })));
    });
    const add = ctx.button("Aggiungi spostamento", () => edit((p) => { const n = p.moves.length, last = p.moves[n - 1]!, before = n > 1 ? p.moves[n - 2]!.to : 0; p.moves.splice(n - 1, 0, { to: ctx.tidy((before + last.to) / 2), hold: last.hold }); }));
    add.disabled = plan.moves.length >= MAX_MOVES;
    return [limit("Velocità limite", plan.speed / sk, su, (p, n) => { p.speed = n * sk; }), limit("Accelerazione limite", plan.acc / ak, au, (p, n) => { p.acc = n * ak; }),
      limit("Raccordo dell'accelerazione", plan.blend, "s", (p, n) => { p.blend = n; }, (n) => n >= 0 && n <= 10), ctx.choice("Legge del raccordo", plan.profile, PROFILES.filter(([k]) => k !== "const"), (k) => { edit((p) => { p.profile = k as Profile; }); return false; }, (fn) => { fn(); }),
      el("div", { className: "plan" }, ...rows), el("div", { className: "actions" }, add),
      ctx.note(`Ogni spostamento parte e arriva fermo, nel tempo più breve che i limiti permettono con quel raccordo. ${plan.blend ? "" : "Senza raccordo l'accelerazione cambia di colpo. "}L'ultimo arrivo deve essere 0${u.unit === "°" ? " o un numero intero di giri" : ""}, perché il ciclo si ripeta.`)];
  }
  function speedTable(plan: SpeedPlan, law: MotionStep[], edit: (fn: (p: SpeedPlan) => boolean | void) => void, u: PlanUnits, what: string): Node[] {
    const [su, sk] = u.speed, [au, ak] = u.acc, full = plan.steps.length >= MAX_PLAN, out: Node[] = [];
    const v = (x: number) => `${show(x / sk, 1)} ${su}`, name = (t: string, i: number) => `${t} ${i + 1}: ${what}`;
    /** aggiunge un tratto e tiene il segno su quello che chiude il ciclo */
    const insert = (p: SpeedPlan, at: number, ...s: PlanStep[]) => { p.steps.splice(at, 0, ...s); if (p.close !== undefined && p.close >= at) p.close += s.length; };
    plan.steps.forEach((s, i) => {
      const l = law[i]!, r = l.run!, own = (p: SpeedPlan) => p.steps[i]!;
      const rm = ctx.button("×", () => edit((p) => { const why = dropPart(p, i); if (why) { ctx.toast(why); return false; } }));
      rm.title = s.kind === "hold" ? "Togli il tratto e quello che lo unisce a uno accanto" : "Togli il tratto"; rm.setAttribute("aria-label", name("Togli il tratto", i)); rm.disabled = plan.steps.length < 2;
      const kind = pick(name("Tipo del tratto", i), s.kind, s.kind === "hold" ? [["hold", s.v ? "Velocità costante" : "Sosta"]] : [["ramp", "Rampa"], ["blend", "Raccordo"]], (k) => edit((p) => { p.steps[i] = k === "ramp" ? { kind: "ramp", time: l.time } : { kind: "blend", time: l.time, profile: "cycloidal" }; }));
      kind.disabled = s.kind === "hold";
      const cells: Node[] = [], facts: string[] = [];
      if (s.kind === "hold") {
        cells.push(cell(s.v / sk, name("Velocità del tratto", i), su, Number.isFinite, (n) => edit((p) => { setSpeed(p, law, i, n * sk); })));
        if (i === plan.close) facts.push(`chiude il ciclo in ${show(l.time)} s`);
        else {
          const far = s.dist !== undefined;
          cells.push(far ? cell(s.dist!, name("Spazio del tratto", i), u.unit, other, (n) => edit((p) => { (own(p) as HoldStep).dist = n; })) : cell(s.time!, name("Durata del tratto", i), "s", isTime, (n) => edit((p) => { (own(p) as HoldStep).time = n; })));
          if (s.v) { cells.push(pick(name("Si scrive nel tratto", i), far ? "dist" : "time", [["time", "durata"], ["dist", "spazio"]], (k) => edit((p) => { const h = own(p) as HoldStep; delete h.time; delete h.dist; if (k === "dist") h.dist = Math.round(s.v * l.time * 1e6) / 1e6; else h.time = Math.round(l.time * 1e6) / 1e6; }))); facts.push(far ? `dura ${show(l.time)} s` : `percorre ${show(s.v * l.time, 2)}${deg(u)}`); }
        }
      } else if (s.kind === "ramp") {
        const by = s.acc !== undefined;
        cells.push(by ? cell(s.acc! / ak, name("Accelerazione della rampa", i), au, (n) => n > 0, (n) => edit((p) => { p.steps[i] = { kind: "ramp", acc: n * ak }; })) : cell(s.time!, name("Durata della rampa", i), "s", isTime, (n) => edit((p) => { p.steps[i] = { kind: "ramp", time: n }; })),
          pick(name("Si scrive nella rampa", i), by ? "acc" : "time", [["acc", "acceleraz."], ["time", "durata"]], (k) => edit((p) => { p.steps[i] = k === "acc" ? { kind: "ramp", acc: Math.abs(r[1] - r[0]) / l.time } : { kind: "ramp", time: Math.round(l.time * 1e6) / 1e6 }; })));
        facts.push(by ? `dura ${show(l.time)} s` : `accelera a ${show(Math.abs(r[1] - r[0]) / l.time / ak, 2)} ${au}`, `da ${v(r[0])} a ${v(r[1])}`);
      } else {
        cells.push(cell(s.time, name("Durata del raccordo", i), "s", isTime, (n) => edit((p) => { p.steps[i] = { ...s, time: n }; })), pick(name("Legge del raccordo", i), s.profile, PROFILES.filter(([k]) => k !== "const"), (k) => edit((p) => { p.steps[i] = { ...s, profile: k as Profile }; })));
        facts.push(`da ${v(r[0])} a ${v(r[1])}`);
      }
      facts.push(`fino a ${show(l.to, 2)}${deg(u)}`);
      const add: Node[] = [];
      if (s.kind === "ramp") for (const d of [0, 1] as const) {
        const near = plan.steps[(i + (d ? 1 : -1) + plan.steps.length) % plan.steps.length]!;
        if (near.kind === "blend") continue;
        const b = ctx.button(d ? "+ raccordo dopo" : "+ raccordo prima", () => edit((p) => insert(p, i + d, { kind: "blend", time: Math.round(Math.min(0.1, l.time / 2) * 1e4) / 1e4, profile: "cycloidal" })), "link");
        b.disabled = full; b.title = "Porta l'accelerazione da zero a quella della rampa, senza scatti"; add.push(b);
      }
      out.push(el("div", { className: `plan-step ${s.kind}` }, el("span", { className: "plan-n", textContent: String(i + 1) }), el("div", { className: "plan-body" }, el("div", { className: "plan-row" }, kind, ...(s.kind === "hold" ? [] : cells.slice(1)), rm), el("div", { className: "plan-row" }, ...(s.kind === "hold" ? cells : cells.slice(0, 1))), el("p", { textContent: facts.join(" · ") }), ...(add.length ? [el("div", { className: "plan-row" }, ...add)] : []))));
    });
    const more = ctx.button("Aggiungi tratto costante", () => edit((p) => {
      const n = p.steps.length, last = p.steps[n - 1]!, blend: PlanStep = { kind: "blend", time: 0.1, profile: "cycloidal" };
      // in fondo c'è già l'unione con il primo tratto costante: il nuovo prende la sua velocità, così tutto torna
      const speed = (last.kind === "hold" ? last : p.steps.find((x): x is HoldStep => x.kind === "hold")!).v, hold: PlanStep = { kind: "hold", v: speed, time: 0.5 };
      p.steps.push(...(last.kind === "hold" ? [blend, hold] : [hold, blend]));
    }));
    more.disabled = plan.steps.length + 2 > MAX_PLAN;
    const movers = plan.steps.flatMap((s, i): [string, string][] => (s.kind === "hold" && s.v ? [[String(i), `Tratto ${i + 1}, ${v(s.v)}`]] : []));
    return [el("div", { className: "plan" }, ...out), el("div", { className: "actions" }, more),
      ctx.choice("Chiude il ciclo", plan.close === undefined ? "" : String(plan.close), [["", "Nessuno: la corsa si ricava"], ...movers], (k) => {
        edit((p) => {
          // il tratto che chiudeva tiene la durata che aveva
          if (p.close !== undefined) { const h = p.steps[p.close] as HoldStep; delete h.dist; h.time = law[p.close]!.time; }
          if (!k) { delete p.close; return; }
          p.close = Number(k);
          if (plan.close === undefined) { const end = law[law.length - 1]!.to, c = closed(p, u.unit === "°" ? 360 * Math.round(end / 360) : 0); p.total = c ? c.total : end; }
        });
        return false;
      }, (fn) => { fn(); }),
      ...(plan.close === undefined ? [] : [ctx.field("Corsa totale", plan.total, u.unit, (n) => { edit((p) => { p.total = n; }); return false; }, Number.isFinite, "Corsa totale", (fn) => { fn(); }, { step: u.unit === "°" ? 360 : 1 })]),
      ctx.note(`Ogni tratto parte alla velocità con cui finisce quello prima. Una rampa arriva alla velocità del tratto costante che segue; un raccordo accanto a una rampa porta l'accelerazione a regime senza scatti. ${u.unit === "°" ? "Perché il ciclo si ripeta la corsa totale deve essere 0 o un numero intero di giri, 360°." : "Perché il ciclo si ripeta la corsa totale deve essere 0."}`)];
  }
  /** scelta del metodo, poi la sua tabella. `table` è quella a posizioni */
  const methodFields = (id: string, get: () => Planned, unit: "mm" | "°", what: string, table: () => Node[], cam = 0): Node[] => [
    ctx.choice("Metodo", get().plan?.type ?? "law", METHODS, (v) => openAfter(id, v, setMethod(get(), v))), ...(get().plan ? planFields(id, get, unitsOf(unit), what, cam) : table())];
  return { planFields, methodFields, setMethod, openAfter };
}
