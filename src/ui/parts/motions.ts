/** Movimenti voluti, attuatori e tabelle dei tratti. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { editRoute, toPoints, toRoute } from "../../sim/route";
import { unitsOf } from "./plans";
import { el, parseNum, PROFILES, show } from "./shared";
import { stepOf, withSteps } from "../steps";
import { fmt, type Pt } from "../render";
import { extremes } from "../../sim/results";
import { canFit, canPass, passSpeed, constSpeed, detach, type Draft, fitBlends, innerSides, isBlend, isConst, isLocked, type LawMode, type LawStep, liftGroup, setProfile, setSpeed, type SpeedBy, speedRange, troubles } from "../../sim/law";
import { camPeriod } from "../../sim/lanes";
import { driveSeries, type DriveSeries, fixDrive, type Fixed } from "../../sim/inverse";
import { lawTime, runLaw, targetLaw } from "../../sim/drive";
import type { Cycle } from "../../sim/cycle";
import { camMotion, camReport } from "../../sim/cam";
import { addMotion, AXIS_LIMITS, camOf, corePoints, cylinderOf, dist, driverName, guideOf, isDriving, isTied, linkOf, type MAxis, type MMotion, motionDrivers, motionOf, type MotionStep, pointOf, type Profile, prune, releaseDriver, sameTarget, sourceIds, targetName } from "../../model/doc";
import type { Ctx } from "./ctx";

export function motionPanels(ctx: Ctx) {
  // --- movimenti voluti e attuatori ---------------------------------------------------------
  /** tratti di un movimento a posizioni: secondi, posizione a fine tratto, legge di moto. `choose` prende la posizione dal foglio */
  function stepTable(id: string, law: MotionStep[], unit: "mm" | "°", get: () => MotionStep[], what: string, choose?: (i: number) => void, cam = false, path?: MMotion): Node[] {
    const T = lawTime(law), rules = path ? targetLaw(path) : [(t: number) => runLaw(law, t)], curves = rules.map((f) => Array.from({ length: 241 }, (_, i) => f((i / 240) * T * 0.999999).s)), pts = curves.flat(), hi = Math.max(1e-9, ...pts), lo = Math.min(0, ...pts), y = (v: number) => (76 - ((v - lo) / (hi - lo)) * 72).toFixed(2);
    let sum = 0;
    const edges = law.slice(0, -1).map((s) => { sum += s.time; const x = ((sum / T) * 360).toFixed(2); return `<line class="edge" x1="${x}" x2="${x}" y1="0" y2="80"/>`; }).join(""), chart = el("div");
    chart.innerHTML = `<svg class="cam-chart" viewBox="0 0 360 80" preserveAspectRatio="none" role="img" aria-label="Posizione nel tempo">${edges}<line class="edge" x1="0" x2="360" y1="${y(0)}" y2="${y(0)}"/>${curves.map((c, k) => `<path class="curve${k ? " second" : ""}" d="${c.map((v, i) => `${i ? "L" : "M"}${i * 1.5} ${y(v)}`).join("")}"/>`).join("")}</svg>`;
    const grid = el("div", { className: `cam-law${path ? ` path${path.smooth ? " smooth" : ""}` : choose ? " steps" : ""}` }, ...["", cam ? "Gradi" : "Tempo s", ...(path ? ["X mm", "Y mm"] : [`Fino a ${unit}`]), ...(path?.smooth ? [] : ["Legge"]), ...(choose ? [""] : []), ""].map((t) => el("span", { textContent: t, className: t === "X mm" ? "first" : t === "Y mm" ? "second" : "" })));
    const cell = (value: number, name: string, test: (v: number) => boolean, apply: (v: number) => void, step = 1) => {
      const i = el("input", { type: "text", inputMode: "decimal", value: show(value) });
      i.setAttribute("aria-label", name);
      i.onchange = () => { const v = parseNum(i.value); if (!Number.isFinite(v) || !test(v)) { i.classList.add("invalid"); ctx.toast("Valore non valido"); return; } ctx.edit(() => apply(v)); };
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
      return withSteps(i, { step, exact: value, test, limit: ctx.atLimit });
    };
    law.forEach((s, i) => {
      const still = s.to === (i ? law[i - 1]!.to : 0) && (s.y ?? 0) === (i ? law[i - 1]!.y ?? 0 : 0), blend = !path?.smooth && isBlend(law, i, "time"), kind = el("select", {}, ...(still || blend ? [el("option", { value: s.profile, textContent: still ? "Sosta" : "Raccordo" })] : PROFILES.map(([v, t]) => el("option", { value: v, textContent: t }))));
      kind.value = s.profile; kind.disabled = still || blend;
      kind.setAttribute("aria-label", `Legge del tratto ${i + 1}: ${what}`);
      kind.onchange = () => ctx.edit(() => { setProfile(get()[i]!, kind.value as Profile, !!path); });
      const rm = ctx.button("×", () => ctx.edit(() => { const l = get(), [x] = l.splice(i, 1) as [MotionStep]; if (cam) l[Math.max(0, i - 1)]!.time += x.time; })), aim = choose && ctx.button("⌖", () => choose(i), ctx.pick?.step === i ? "on" : "");
      rm.title = "Togli il tratto"; rm.setAttribute("aria-label", `Togli il tratto ${i + 1}: ${what}`); rm.disabled = law.length < 2;
      if (aim) { aim.title = "Prendi la posizione dal foglio"; aim.setAttribute("aria-label", `Prendi dal foglio la posizione del tratto ${i + 1}`); }
      grid.append(el("span", { textContent: String(i + 1) }), cam ? cell((s.time / T) * 360, `Gradi del tratto ${i + 1}: ${what}`, (v) => v > 0 && v < ((s.time + law[(i + 1) % law.length]!.time) / T) * 360 - 1e-6, (v) => {
          // il giro resta di 360°: i gradi si prendono dal tratto successivo
          const l = get(), next = l[(i + 1) % l.length]!, t = (v * T) / 360;
          next.time += s.time - t; l[i]!.time = t;
        }) : cell(s.time, `Tempo del tratto ${i + 1}: ${what}`, (v) => v > 0 && v <= 3600, (v) => { get()[i]!.time = v; }, stepOf("s")),
        cell(s.to, `${path ? "X" : "Posizione"} a fine tratto ${i + 1}: ${what}`, () => true, (v) => { get()[i]!.to = v; }),
        ...(path ? [cell(s.y ?? 0, `Y a fine tratto ${i + 1}: ${what}`, () => true, (v) => { get()[i]!.y = v; })] : []), ...(path?.smooth ? [] : [kind]), ...(aim ? [aim] : []), rm);
    });
    const add = ctx.button("Aggiungi tratto", () => ctx.edit(() => {
      // a metà strada del movimento più lungo
      const l = get(), from = (i: number) => (i ? l[i - 1]!.to : 0), up = (i: number) => (i ? l[i - 1]!.y ?? 0 : 0), run = (j: number) => Math.hypot(l[j]!.to - from(j), (l[j]!.y ?? 0) - up(j)), i = l.reduce((b, _s, j) => (run(j) > run(b) ? j : b), 0), s = l[i]!;
      s.time /= 2;
      l.splice(i, 0, { ...s, to: ctx.tidy((from(i) + s.to) / 2), ...(path ? { y: ctx.tidy((up(i) + (s.y ?? 0)) / 2) } : {}), ...(s.profile === "const" ? {} : { pass: "auto" }) });
    }));
    add.disabled = law.length >= 36;
    return [chart.firstElementChild!, ctx.lawsButton(id), grid, el("div", { className: "actions" }, add), ...(path?.smooth ? [] : constFields(law, "time", { unit, rate: cam ? wantedRate(id, T) : 1, per: "s", keep: cam, path: !!path, change: (fn) => ctx.changeLaw(id, fn, cam) })), ctx.note(`${cam ? "Un giro della camma, 360°: allungando un tratto si accorcia il successivo. La durata la dà il motore" : `Ciclo di ${show(T)} s`}. Le posizioni si misurano da quella disegnata, che è la partenza: l'ultima deve essere ${path ? "0, 0" : "0"}${unit === "°" ? " o un numero intero di giri" : ""}. ${path?.smooth ? "Il punto passa per le posizioni senza fermarsi, quindi non ci sono soste." : "Un tratto che lascia uguale la posizione è una sosta."}`)];
  }
  /** quanti secondi di legge passano in un secondo vero: un movimento ricavato da una camma dura un giro */
  function wantedRate(id: string, T: number): number {
    const c = camOf(ctx.doc, ctx.doc.motions.find((m) => m.id === id)?.driver ?? ""), t = c && camPeriod(ctx.doc, c);
    return t ? T / t : 1;
  }
  /** velocità e raccordi dei tratti a velocità costante, e avvisi della legge */
  function constFields(law: LawStep[], mode: LawMode, o: { unit: "mm" | "°"; rate: number; per: string; keep: boolean; path: boolean; change: (fn: (d: Draft) => unknown) => boolean }): Node[] {
    const out: Node[] = [], unit = `${o.unit}/${o.per}`, v = (x: number) => `${show(x * o.rate, 2)} ${unit}`, near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 0.002;
    law.forEach((s, i) => {
      if (!isConst(law, i, mode)) return;
      const inside = innerSides(law, i, mode), ways: [SpeedBy, string][] = [["span", "La durata del tratto"], ...(inside.length ? [["ease", "I raccordi interni"] as [SpeedBy, string]] : []), ["to", o.path ? "La posizione di arrivo" : "L'arrivo del tratto"]], by = ways.some(([w]) => w === ctx.speedBy) ? ctx.speedBy : "span";
      out.push(el("h3", { textContent: `Tratto ${i + 1}, velocità costante` }), ctx.field("Velocità costante", constSpeed(law, i, mode) * o.rate, unit, (n) => {
        const V = n / o.rate, [lo, hi] = speedRange(law, i, mode);
        if (by === "ease" && (V < lo * 0.998 || V > hi * 1.002)) { ctx.toast(`Con questa durata e questa corsa si può andare da ${v(lo)} a ${v(hi)}. Per un altro valore cambia la durata o l'arrivo`); return false; }
        if (by === "to" && liftGroup(law, i, mode).some((j) => j < 0 || isLocked(law, j, mode))) { ctx.toast("L'arrivo di questo tratto è la partenza del ciclo e non si sposta: cambia la durata"); return false; }
        let got = V;
        if (!o.change((d) => { got = setSpeed(d, i, V, by); })) return false;
        if (!near(got, V)) ctx.toast(by === "to" ? `L'alzata non può scendere sotto zero: si arriva a ${v(got)}` : `Il tratto accanto non ha abbastanza spazio: si arriva a ${v(got)}`);
      }, (n) => n > 0, `Velocità costante del tratto ${i + 1}`));
      out.push(ctx.choice("Per ottenerla cambia", by, ways, (w) => { ctx.speedBy = w as SpeedBy; ctx.refresh(); }, (fn) => { fn(); }));
      out.push(ctx.choice("Raccordi", s.join ? "join" : "own", [["join", "Nei tratti accanto"], ["own", "Dentro il tratto"]], (w) => o.change((d) => {
        // la velocità scritta resta quella: cambia la durata
        const V = constSpeed(d.law, i, d.mode), x = d.law[i]!;
        if (w === "join") x.join = true; else { delete x.join; x.ease ??= 0.15; }
        setSpeed(d, i, V, "span");
      })));
      if (inside.length) out.push(ctx.field("Raccordo interno", (s.ease ?? 0) * 100, "%", (n) => o.change((d) => { d.law[i]!.ease = n / 100; }), (n) => n >= 0 && n <= 50, `Raccordo interno del tratto ${i + 1}`));
      if (s.join && inside.length) out.push(ctx.note(`${inside.length > 1 ? "Prima e dopo" : inside[0]! < 0 ? "Prima" : "Dopo"} non c'è un tratto che possa fare da raccordo: una sosta deve restare ferma. Lì il raccordo sta dentro il tratto.`));
      if (inside.length && !s.ease) out.push(el("p", { className: "limit-note", textContent: "Senza raccordo la velocità cambia di colpo: c'è un urto." }));
      const more = [...(canFit(law, i, mode) ? [ctx.button("Adatta i tratti accanto", () => ctx.edit(() => o.change((d) => fitBlends(d, i))))] : []), ...(inside.length ? [ctx.button("Separa i raccordi in tratti", () => ctx.edit(() => o.change((d) => detach(d, i))))] : [])];
      if (more.length) out.push(el("div", { className: "actions" }, ...more));
    });
    const nodes = law.flatMap((_, i) => (canPass(law, i, mode) ? [i] : []));
    if (nodes.length) out.push(el("h3", { textContent: "Velocità nei nodi" }));
    for (const i of nodes) {
      const p = law[i]!.pass, auto = passSpeed(law, i, mode, "auto"), set = (x: "auto" | number | undefined) => o.change((d) => { if (x === undefined) delete d.law[i]!.pass; else d.law[i]!.pass = x; });
      out.push(ctx.choice(`Nodo ${i + 1}`, typeof p === "number" ? "own" : p ?? "", [["", "Ferma"], ["auto", `Automatica, ${v(auto)}`], ...(o.path ? [] : [["own", "Scritta"] as [string, string]])], (w) => set(w === "own" ? Math.round(auto * o.rate * 100) / 100 / o.rate : w === "auto" ? "auto" : undefined)));
      if (typeof p === "number") out.push(ctx.field(`Velocità nel nodo ${i + 1}`, p * o.rate, unit, (n) => set(n / o.rate), (n) => n > 0));
    }
    if (nodes.some((i) => !law[i]!.pass)) out.push(el("div", { className: "actions" }, ctx.button("Raccorda tutti i nodi", () => ctx.edit(() => o.change((d) => { for (const i of nodes) d.law[i]!.pass ??= "auto"; })))));
    for (const t of troubles(law, mode, o.path)) out.push(el("p", { className: "limit-note", textContent: t.kind === "jump" ? `Tra i tratti ${t.step + 1} e ${t.next + 1} la velocità salta di ${v(t.by)}: metti un tratto in mezzo.`
      : t.kind === "bend" ? `Il tratto ${t.step + 1} fa da raccordo: il percorso si piega e si scosta dalla retta di ${fmt(t.by, 1)} mm.` : t.kind === "fast" ? `Nel tratto ${t.step + 1} la velocità nei nodi è troppo alta per la sua corsa: va oltre le posizioni scritte di ${fmt(t.by, 2)} ${o.unit}. Abbassala o scegli «Automatica».` : `Il tratto ${t.step + 1} fa da raccordo e va oltre le posizioni scritte di ${fmt(t.by, 2)} ${o.unit}. Accorcialo o dagli più corsa.` }));
    return out;
  }
  /** da che cosa dipende un azionamento: dalla sua legge o da un movimento voluto. La scelta compare quando c'è un movimento */
  function sourceField(id: string): Node[] {
    // un motore che ne segue un altro, o è seguito, non si ricava da un movimento
    if (!ctx.doc.motions.length || isTied(ctx.doc, id)) return [];
    return [ctx.choice("Comandato da", motionOf(ctx.doc, id)?.id ?? "", [["", "Legge propria"], ...ctx.doc.motions.map((m): [string, string] => [m.id, `Movimento voluto di ${targetName(ctx.doc, m.on)}`])], (v) => {
      releaseDriver(ctx.doc, id);
      const m = ctx.doc.motions.find((x) => x.id === v);
      // una traiettoria ne vuole due: si riempie il posto libero
      if (m) { if (m.on.type === "path" && m.driver) m.second = id; else m.driver = id; }
    })];
  }
  let fixCache: { c: Cycle | null; r: Map<string, Fixed | string> } = { c: null, r: new Map() };
  /** legge propria più vicina a quella ricavata: si calcola una volta per ciclo */
  function fixedOf(m: MMotion): Fixed | string {
    if (fixCache.c !== ctx.cycle) fixCache = { c: ctx.cycle, r: new Map() };
    if (!fixCache.r.has(m.id)) fixCache.r.set(m.id, fixDrive(ctx.doc, ctx.cycle!, m.id));
    return fixCache.r.get(m.id)!;
  }
  /** corsa e massimi di un azionamento nel ciclo */
  function driveRows(d: DriveSeries): [string, string][] {
    const c = ctx.cycle!, u = d.type === "motor" ? "°" : " mm", p = extremes(d.pos), v = extremes(d.vel.map(Math.abs)), a = extremes(d.acc.map(Math.abs)), wild = c.limits || c.stop !== null;
    return [["Corsa", `${fmt(p.max - p.min, 2)}${u}`], ["Posizioni", `${fmt(p.min, 2)} … ${fmt(p.max, 2)}${u}`], ...(wild ? [] : [
      ["Velocità massima", `${d.type === "motor" ? `${fmt(v.max / 6, 1)} g/min` : `${fmt(v.max, 1)} mm/s`} ${ctx.when(ctx.doc, c, v.iMax)}`],
      ["Accelerazione massima", `${d.type === "motor" ? `${fmt((a.max * Math.PI) / 180, 1)} rad/s²` : `${fmt(a.max / 1000, 2)} m/s²`} ${ctx.when(ctx.doc, c, a.iMax)}`]] as [string, string][])];
  }
  /** pannello di un azionamento ricavato: che cosa deve fare, e la legge semplice che gli somiglia di più */
  function derivedFields(id: string): Node[] {
    const k = camOf(ctx.doc, id);
    if (k) {
      const m = camMotion(ctx.doc, k), r = m && camReport(k, m);
      return [...sourceField(id), ...(m && r ? [ctx.table([["Raggio base", `${show(m.base, 2)} mm`], ["Alzata", ctx.liftText(k, m)], ["Angolo di pressione", `${fmt(r.press, 1)}°`]])] : [ctx.note("La camma non si può ricavare: il motivo è negli avvisi in alto.")]), ctx.button("Apri la camma…", () => { ctx.sel = new Set([id]); ctx.refresh(); }, "link")];
    }
    const m = motionOf(ctx.doc, id)!, y = cylinderOf(ctx.doc, id), air = !!y && !y.axis, out: Node[] = sourceField(id), name = targetName(ctx.doc, m.on), unit = m.on.type === "turn" ? "°" : " mm";
    if (!ctx.cycle) return [...out, ctx.note("Il comando si ricava quando il meccanismo è calcolabile: guarda gli avvisi in alto.")];
    const d = driveSeries(ctx.doc, ctx.cycle, id), f = fixedOf(m);
    out.push(ctx.table(driveRows(d)));
    if (m.on.type === "path") return [...out, ...fixFields(m)];
    if (typeof f === "string") return [...out, ctx.note(f)];
    const gap = f.gap && `${fmt(f.gap.value, 2)}${unit} ${`dopo ${fmt(f.gap.t, 2)} s`}`;
    if (air) out.push(ctx.note(gap ? `Un cilindro pneumatico non segue questa curva: ha solo corsa e tempi. Con corsa ${fmt(Math.max(...d.pos) - Math.min(...d.pos), 1)} mm e gli stessi tempi, ${name} si scosta al massimo di ${gap}.` : "Con sola corsa e tempi il meccanismo si blocca: usa un attuatore lineare."));
    else out.push(ctx.note(gap ? `Per seguirlo serve un asse controllato. La curva completa è nel CSV. «Fissa» tiene solo le posizioni a fine tratto: ${name} si scosta al massimo di ${gap}.` : "Tenendo solo le posizioni a fine tratto il meccanismo si blocca."));
    if (f.gap) out.push(el("div", { className: "actions" }, ctx.button(air ? "Fissa corsa e tempi" : "Fissa come legge propria", () => { ctx.meant = true; ctx.edit(() => { ctx.doc = structuredClone(f.doc); }); ctx.toast(`${motionDrivers(m).map((x) => driverName(ctx.doc, x)).join(" e ")}: legge propria. Il movimento voluto di ${name} non c'è più`); })));
    return out;
  }
  /** i due comandi di una traiettoria, ridotti a leggi proprie insieme */
  function fixFields(m: MMotion): Node[] {
    const f = fixedOf(m), name = targetName(ctx.doc, m.on), names = motionDrivers(m).map((x) => driverName(ctx.doc, x)).join(" e ");
    if (typeof f === "string") return [ctx.note(f)];
    if (!f.gap) return [ctx.note("Tenendo solo le posizioni a fine tratto il meccanismo si blocca.")];
    return [ctx.note(`«Fissa» tiene solo le posizioni a fine tratto dei due comandi: ${name} si scosta al massimo di ${fmt(f.gap.value, 2)} mm. La curva completa è nel CSV.`),
      el("div", { className: "actions" }, ctx.button("Fissa come leggi proprie", () => { ctx.meant = true; ctx.edit(() => { ctx.doc = structuredClone(f.doc); }); ctx.toast(`${names}: legge propria. La traiettoria voluta di ${name} non c'è più`); }))];
  }
  /** una traiettoria passa dalle posizioni alla tabella e viceversa */
  function pathMethod(m: MMotion, v: string): boolean | void {
    if (v === "table") {
      const r = toRoute(m);
      if (typeof r === "string") { ctx.toast(r); return false; }
      m.route = r.route; m.plan = r.plan; m.law = r.law; delete m.smooth;
      if (r.changed) ctx.toast("La curva passa dagli stessi punti, adesso a velocità costante. Ctrl+Z torna a prima");
      return;
    }
    const law = toPoints(m);
    if (typeof law === "string") { ctx.toast(law); return false; }
    m.law = law; delete m.route; delete m.plan;
    ctx.toast("Restano le posizioni e i tempi, ma in ogni posizione ci si ferma. Ctrl+Z torna alla tabella");
  }
  /** movimento voluto di un corsoio, di un'asta a telaio o di un punto libero */
  function motionFields(on: MMotion["on"]): Node[] {
    const m = ctx.doc.motions.find((x) => sameTarget(x.on, on)), name = targetName(ctx.doc, on);
    if (!m) return [ctx.button(on.type === "path" ? "Imponi traiettoria" : "Imponi movimento", () => {
      ctx.edit(() => { addMotion(ctx.doc, on); });
      if (!ctx.doc.motions.some((x) => sameTarget(x.on, on) && isDriving(x))) ctx.toast(on.type === "path" ? "Servono due azionamenti, o due camme: aggiungili e sceglili qui" : "Aggiungi un motore, un cilindro, un attuatore o una camma: si ricaverà da questo movimento");
    }, "link")];
    const get = () => ctx.doc.motions.find((x) => x.id === m.id)!, d = m.driver, aim = (i: number) => { ctx.pick = ctx.pick?.motion === m.id && ctx.pick.step === i ? null : { motion: m.id, step: i }; ctx.refresh(); };
    const remove = (text: string) => el("div", { className: "actions" }, ctx.button(text, () => { ctx.meant = true; ctx.edit(() => { ctx.doc.motions = ctx.doc.motions.filter((x) => x.id !== m.id); }); }));
    if (on.type === "path") {
      const list: [string, string][] = [["", "Da scegliere"], ...sourceIds(ctx.doc).map((x): [string, string] => [x, driverName(ctx.doc, x)])];
      return [ctx.h3("Traiettoria voluta"), ctx.choice("Primo azionamento", d, list, (v) => { releaseDriver(ctx.doc, v); get().driver = v; }),
        ctx.choice("Secondo azionamento", m.second ?? "", list, (v) => { releaseDriver(ctx.doc, v); if (v) get().second = v; else delete get().second; }),
        ctx.choice("Metodo", m.route ? "table" : "law", [["table", "Tabella dei tratti"], ["law", "A posizioni"]], (v) => ctx.openAfter(m.id, v, pathMethod(get(), v))),
        ...(m.route ? ctx.tableFields(m.id, get, unitsOf("mm"), name) : [ctx.choice("Percorso", m.smooth ? "smooth" : "", [["", "Tratti dritti"], ["smooth", "Curva continua"]], (v) => { if (v) get().smooth = true; else delete get().smooth; }),
        ...stepTable(m.id, m.law, "mm", () => get().law, name, aim, !!d && !!camOf(ctx.doc, d), m)]),
        ...(isDriving(m) ? motionDrivers(m).flatMap((x) => [ctx.h3(driverName(ctx.doc, x)), ...(camOf(ctx.doc, x) || !ctx.cycle ? derivedFields(x).slice(1) : [ctx.table(driveRows(driveSeries(ctx.doc, ctx.cycle, x)))])]) : []),
        ...(isDriving(m) && ctx.cycle ? fixFields(m) : []), remove("Togli traiettoria voluta")];
    }
    return [ctx.h3("Movimento voluto"), ctx.choice("Azionamento da ricavare", d, [["", "Nessuno (sospeso)"], ...sourceIds(ctx.doc).map((x): [string, string] => [x, driverName(ctx.doc, x)])], (v) => { releaseDriver(ctx.doc, v); get().driver = v; }),
      ...ctx.methodFields(m.id, get, on.type === "slide" ? "mm" : "°", name, () => stepTable(m.id, m.law, on.type === "slide" ? "mm" : "°", () => get().law, name, aim, !!d && !!camOf(ctx.doc, d)), d && camOf(ctx.doc, d) ? camPeriod(ctx.doc, camOf(ctx.doc, d)!) ?? 0 : 0),
      ...(d ? [ctx.h3(driverName(ctx.doc, d)), ...derivedFields(d).slice(1)] : []),
      remove("Togli movimento voluto")];
  }
  const LIMIT_NAMES: Record<(typeof AXIS_LIMITS)[number], [string, string]> = { stroke: ["Corsa utile", "mm"], speed: ["Velocità", "mm/s"], accel: ["Accelerazione", "m/s²"], force: ["Spinta", "N"] };
  /** limiti dell'asse: vuoti non si controllano */
  function limitFields(a: MAxis, get: () => MAxis): Node[] {
    return [ctx.h3("Limiti dell'asse"), ...AXIS_LIMITS.map((k) => {
      const [label, unit] = LIMIT_NAMES[k];
      if (k === "stroke" && a.hold) return ctx.lockRow(true, label, () => { delete get().hold; }, ctx.field(label, a.stroke!, unit, () => {}));
      const row = ctx.field(label, a[k] ?? 0, unit, () => {}, (n) => n > 0, `${label} massima`), i = row.querySelector("input")!;
      if (a[k] === undefined) i.value = "";
      i.placeholder = "–";
      i.onchange = () => {
        const t = i.value.trim(), n = parseNum(t);
        if (t && !(n > 0)) { row.classList.add("invalid"); ctx.toast("Valore non valido"); return; }
        ctx.edit(() => { if (t) get()[k] = n; else delete get()[k]; });
      };
      return k === "stroke" && a.stroke !== undefined ? ctx.lockRow(false, label, () => { get().hold = true; }, row) : row;
    }), ctx.note("Facoltativi: se il movimento li supera, un avviso dice quale e quando. La spinta si controlla solo con dei carichi.")];
  }
  function slideFields(id: string): Node[] {
    const get = () => ctx.doc.slides.find((x) => x.id === id)!, s = get(), derived = !!motionOf(ctx.doc, id);
    return [...ctx.screwFields(id, () => get().axis), ...(derived ? derivedFields(id) : [...sourceField(id), ...ctx.methodFields(s.id, () => get().axis, "mm", s.name, () => stepTable(s.id, s.axis.law, "mm", () => get().axis.law, s.name))]), ...limitFields(s.axis, () => get().axis),
      el("div", { className: "actions" }, ctx.button("Togli attuatore", () => { ctx.meant = true; ctx.edit(() => { ctx.doc.slides = ctx.doc.slides.filter((x) => x.id !== id); prune(ctx.doc); }); }))];
  }
  /** posizione voluta scelta con un clic sul foglio */
  function pickAt(w: Pt) {
    const { motion, step } = ctx.pick!, m = ctx.doc.motions.find((x) => x.id === motion)!, { on } = m;
    let v: number, up: number | undefined;
    if (on.type === "path") {
      const p = pointOf(ctx.doc, on.point)!;
      v = w.x - p.x; up = w.y - p.y;
    } else if (on.type === "slide") {
      const p = pointOf(ctx.doc, on.point)!, g = guideOf(ctx.doc, on.point)!.on, th = g.type === "ground" ? (g.angle * Math.PI) / 180 : 0;
      v = (w.x - p.x) * Math.cos(th) + (w.y - p.y) * Math.sin(th);
    } else {
      const o = pointOf(ctx.doc, on.pivot)!, far = corePoints(ctx.doc, linkOf(ctx.doc, on.link)!).map((id) => pointOf(ctx.doc, id)!).reduce((a, b) => (dist(b, o) > dist(a, o) + 1e-9 ? b : a), o);
      v = ((Math.atan2(w.y - o.y, w.x - o.x) - Math.atan2(far.y - o.y, far.x - o.x)) * 180) / Math.PI;
      if (v > 180) v -= 360; else if (v <= -180) v += 360;
    }
    ctx.pick = null;
    if (m.route) { ctx.edit(() => { const why = editRoute(ctx.doc.motions.find((x) => x.id === motion)!, (r) => { r.points[step] = { x: Math.round(v * 10) / 10 || 0, y: Math.round(up! * 10) / 10 || 0 }; }); if (why) { ctx.toast(why); return false; } }); return; }
    ctx.edit(() => { const s = ctx.doc.motions.find((x) => x.id === motion)!.law[step]!; s.to = Math.round(v * 10) / 10 || 0; if (up !== undefined) s.y = Math.round(up * 10) / 10 || 0; });
  }

  return { derivedFields, sourceField, stepTable, slideFields, motionFields, limitFields, constFields, fixedOf, driveRows, pickAt };
}
