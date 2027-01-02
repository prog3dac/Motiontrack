/** Pannelli e creazione delle camme. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { type CamView, el, parseNum, PROFILES, show } from "./shared";
import { withSteps } from "../steps";
import { fmt, type Pt } from "../render";
import { listing, openMenu } from "../menu";
import { scaleStep, toPositions } from "../../model/plan";
import { scaleTable, tableCam } from "../../model/table";
import { toTable } from "../../sim/totable";
import { isBlend, setProfile } from "../../sim/law";
import { camPeriod } from "../../sim/lanes";
import { proposeBase } from "../../sim/inverse";
import { withBase, withRotation } from "../../sim/cycle";
import { camLaw } from "../../sim/camlaw";
import { camMotion, camReport, camTypes, followerOf, isPlate, pressLimit, ribRange } from "../../sim/cam";
import { addShaft, linksOn, motorAt, motorOn, shaftOf, shaftsAt } from "../../model/shafts";
import { whatIs } from "../../model/rules";
import { addCam, addCamBody, addCylinder, addGroundGuide, addLink, addPoint, camOf, type CamType, defaultLaw, dist, driverName, guideOf, isCamBody, linkOf, linksAt, loadOf, type MCam, type MCamStep, type MLink, type MMotion, type MMotor, motionDrivers, motionOf, type MPoint, pointOf, type Profile, prune, setLoad, targetId, targetName } from "../../model/doc";
import type { Ctx } from "./ctx";

export function camPanels(ctx: Ctx) {
  /** alzata massima: per una leva in gradi e in mm al rullo, prima l'unità scelta */
  const liftText = (c: MCam, m: CamView) => { const mm = `${fmt(m.law.top * m.unit, 2)} mm`, deg = `${fmt(m.law.top, 2)}°`; return m.type === "slide" ? mm : c.mm ? `${mm} · ${deg}` : `${deg} · ${mm}`; };
  /** alzate di una tabella in un'altra unità */
  function scaleCam(c: MCam, k: number) { const plan = scaleTable(c.plan!, k), law = tableCam(plan); if (typeof law !== "string") { c.plan = plan; c.law = law; } }
  /** scrive la legge come tabella dei tratti, o torna alle posizioni. Il moto resta quello */
  function setCamMethod(id: string, table: boolean): boolean {
    return camEdit(id, (c) => {
      if (table) {
        const plan = toTable(c.law, c.linear ? "line" : "loop"), law = typeof plan === "string" ? plan : tableCam(plan);
        if (typeof plan === "string" || typeof law === "string") { ctx.toast(String(typeof plan === "string" ? plan : law)); return false; }
        c.plan = plan; c.law = law; return;
      }
      const law = toPositions(c.law.map(({ deg, ...s }) => ({ ...s, time: deg })), c.plan).map(({ time, ...s }): MCamStep => ({ ...s, deg: time }));
      if (!c.linear) law[law.length - 1]!.deg += 360 - law.reduce((a, s) => a + s.deg, 0);
      c.law = law; delete c.plan;
      ctx.toast(`Restano ${c.linear ? "corse, alzate e pendenze" : "gradi, alzate e velocità"} a fine tratto. Ctrl+Z torna alla tabella`);
    });
  }
  /** cambia l'unità in cui si scrive l'alzata di una leva: il moto resta lo stesso */
  function setLiftUnit(id: string, mm: boolean) {
    const c = camOf(ctx.doc, id)!, m = camMotion(ctx.doc, c);
    if (!m || !!c.mm === mm) return;
    if (c.plan) scaleCam(c, mm ? m.unit : 1 / m.unit);
    else c.law = c.law.map((s) => { const x = scaleStep(s, mm ? m.unit : 1 / m.unit); return { ...x, to: Math.round(x.to * 1e9) / 1e9 }; });
    if (mm) c.mm = true; else delete c.mm;
  }
  const CAM_NAMES: Record<CamType, string> = { roller: "Rullo", groove: "Rullo in gola", rib: "A nervatura", twin: "Coniugate" };
  const PLATE_NAMES: Partial<Record<CamType, string>> = { roller: "Rullino singolo", groove: "Rullino in cava", rib: "Doppio rullino" };
  const CAM_NOTES: Partial<Record<CamType, string>> = {
    groove: "La gola guida il rullo nei due versi: non serve una molla. Nella realtà il rullo ha un piccolo gioco e cambia fianco quando la spinta si inverte.",
    rib: "Detta anche a verme: una nervatura chiusa sul disco, stretta tra due rulli dello stesso cedente. Quello esterno spinge all'andata, quello interno al ritorno: non serve una molla.",
    twin: "Due camme sullo stesso albero e due rulli sullo stesso cedente: una lo spinge all'andata, l'altra al ritorno. Il secondo profilo si ricava dal primo.",
  };
  /** cerca il raggio base più piccolo senza avvisi e lo applica, se non è bloccato */
  function proposeRadius(id: string) {
    const c = camOf(ctx.doc, id), m = c && camMotion(ctx.doc, c);
    if (!c || !m) return;
    const b = proposeBase(ctx.doc, id);
    if (b === null) ctx.toast("Nessun raggio base rispetta l'angolo di pressione: allunga i tratti o riduci la corsa");
    else if (Math.abs(b - m.base) < 1e-6) ctx.toast("È già il più piccolo che rispetta angolo di pressione e sottotaglio");
    else if (c.base !== undefined) ctx.toast(`Il più piccolo senza avvisi è ${show(b)} mm, ma il raggio base è bloccato a ${show(c.base)} mm: per usarlo togli il blocco`);
    else ctx.edit(() => { if (!camEdit(id, () => {}, b)) return false; ctx.toast(`Raggio base ${show(b)} mm: il più piccolo senza avvisi. Il cedente si è spostato`); });
  }
  /** cambia la camma tenendo il raggio base (o portandolo a `base`): si sposta il cedente, le aste restano uguali */
  function camEdit(id: string, fn: (c: MCam) => boolean | void, base?: number): boolean {
    const c = camOf(ctx.doc, id)!, was = camMotion(ctx.doc, c);
    if (fn(c) === false) return false;
    if (!was) return true;
    const want = base ?? was.base, now = camMotion(ctx.doc, c);
    if (now && Math.abs(now.base - want) < 1e-9) return true;
    // una legge ricavata cambia un po' con la posizione del cedente: si ripete finché il raggio è quello chiesto
    for (let i = 0; i < (motionOf(ctx.doc, id) ? 6 : 1); i++) {
      const q = withBase(ctx.doc, id, want);
      if (!q || !ctx.place(q, "questi valori")) { if (!q) ctx.toast("Con questi valori il cedente non arriva sulla camma: misura non cambiata"); return false; }
      const m = camMotion(ctx.doc, c);
      if (!m) { ctx.toast("Con questi valori la camma non si può costruire: misura non cambiata"); return false; }
      if (Math.abs(m.base - want) < 1e-6) break;
    }
    return true;
  }
  /** blocca il raggio base al valore di adesso, o lo libera */
  function lockBase(id: string, on: boolean) {
    ctx.edit(() => { const c = camOf(ctx.doc, id)!, m = camMotion(ctx.doc, c); if (!on) delete c.base; else if (m && m.base > 0) c.base = ctx.tidy(m.base); else return false; });
  }
  /** raggio base: bloccato si legge soltanto, come le coordinate di una cerniera con il vincolo Fisso */
  function baseField(c: MCam, m: CamView, name?: string) {
    const label = c.linear ? "Altezza base" : "Raggio base";
    return c.base !== undefined ? ctx.fixedField(label, c.base, "mm", "Bloccato: per cambiarlo togli il blocco dal pannello della camma") : ctx.field(label, m.base, "mm", (n) => camEdit(c.id, () => {}, n), (n) => n > 0, name);
  }
  /** cambia tipo lasciando il cedente dov'è */
  function setCamType(id: string, type: CamType): boolean {
    const c = camOf(ctx.doc, id)!, was = camMotion(ctx.doc, c);
    c.type = type;
    if (type === "twin") c.base2 ??= Math.max(1, Math.round((was?.base ?? 20) * 2) / 2);
    if (type === "rib") c.rib ??= Math.max(1, Math.round(c.linear ? c.roller * 2 : (was?.base ?? 50) * 0.24) / 2);
    if (was && !camMotion(ctx.doc, c)) { ctx.toast("Qui questo tipo non si può costruire: sposta prima il cedente"); return false; }
    return true;
  }
  /** scambia punteria e leva oscillante tenendo rullo, raggio base e corsa. Solo se il cedente non muove altro, per non togliere pezzi non nominati */
  function setFollower(id: string, lever: boolean): boolean {
    const c = camOf(ctx.doc, id)!, was = camMotion(ctx.doc, c), Q = pointOf(ctx.doc, c.point)!, O = pointOf(ctx.doc, c.pivot)!, old = linksAt(ctx.doc, Q.id).filter((l) => l.id !== c.link), l = old[0];
    if (!was) { ctx.toast("Prima sistema la camma: il motivo è negli avvisi in alto"); return false; }
    const end = l && pointOf(ctx.doc, l.points.find((p) => p !== Q.id)!), own = (p: string) => linksAt(ctx.doc, p).length === 1 && !ctx.doc.cylinders.some((y) => y.a === p || y.b === p) && !ctx.doc.cams.some((k) => k.id !== id && (k.pivot === p || k.point === p)) && !ctx.doc.motors.some((m) => m.pivot === p);
    if (old.length > 1 || (l && (l.points.length > 2 || l.sketch || !own(Q.id) || !own(end!.id) || ctx.doc.guides.some((g) => g.on.type === "link" && g.on.link === l.id)))) {
      ctx.toast("Il cedente muove altri elementi o ha quote: prima scollegali e togli le quote nell'Editor, poi cambialo"); return false;
    }
    // carico e massa passano al rullo e al cedente nuovo
    const load = end && loadOf(ctx.doc, end.id), at = loadOf(ctx.doc, Q.id);
    if (load) setLoad(ctx.doc, Q.id, { fx: load.fx + (at?.fx ?? 0), fy: load.fy + (at?.fy ?? 0), resist: load.resist + (at?.resist ?? 0), mass: load.mass + (at?.mass ?? 0) });
    ctx.doc.guides = ctx.doc.guides.filter((g) => g.point !== Q.id && g.point !== end?.id);
    if (l) { ctx.doc.links = ctx.doc.links.filter((x) => x !== l); ctx.doc.points = ctx.doc.points.filter((p) => p !== end); }
    const P = dist(O, Q), size = was.linear ? was.pitch : P, [ux, uy] = was.linear ? [was.up.x, was.up.y] : [(Q.x - O.x) / P, (Q.y - O.y) / P];
    addFollower(Q, ux, uy, size, lever);
    // il cedente nuovo sta nei livelli di quello che sostituisce, o in quelli della camma
    const next = linksAt(ctx.doc, Q.id).find((x) => x.id !== c.link)!, tags = (l ?? linkOf(ctx.doc, c.link)!).layers;
    if (l?.mass) next.mass = l.mass;
    if (tags) next.layers = [...tags];
    prune(ctx.doc);
    const now = camMotion(ctx.doc, c);
    if (!now) { ctx.toast("Qui questo cedente non si può costruire: sposta prima il rullo"); return false; }
    const from = c.mm ? 1 : was.unit;
    delete c.mm;
    if (c.plan) scaleCam(c, from / now.unit);
    else c.law = c.law.map((s) => { const x = scaleStep(s, from / now.unit); return { ...x, to: Math.round(x.to * 10) / 10 }; });
    const q = withBase(ctx.doc, id, was.base);
    if (!q || !ctx.place(q, "questo cedente")) return false;
    if (load) ctx.toast(`Il carico in ${end!.name} è passato al rullo ${Q.name}`);
    return true;
  }
  function lawChart(c: MCam): Node {
    const law = camLaw(ctx.doc, c);
    if (typeof law === "string") return ctx.note(law);
    const total = law.steps.reduce((a, s) => a + s, 0), now = law.phase, X = (v: number) => ((v * 360) / total).toFixed(2);
    const top = Math.max(1e-9, law.top) * 1.08, y = (v: number) => (78 - (v / top) * 74).toFixed(2), box = el("div");
    let at = 0, s = "";
    for (const t of law.steps) { at += t; if (at < total * 0.9999) s += `<line class="edge" x1="${X(at)}" x2="${X(at)}" y1="0" y2="80"/>`; }
    const curve = Array.from({ length: 361 }, (_, i) => `${i ? "L" : "M"}${i} ${y(law.at((Math.min(i, 359.9999) * total) / 360)[0])}`).join("");
    box.innerHTML = `<svg class="cam-chart" viewBox="0 0 360 80" preserveAspectRatio="none" role="img" aria-label="Legge di alzata della camma">${s}<line class="edge" x1="0" x2="360" y1="78" y2="78"/><path class="curve" d="${curve}"/><line class="now" x1="${X(now)}" x2="${X(now)}" y1="0" y2="80"/></svg>`;
    return box.firstElementChild!;
  }
  /** tratti della legge: gradi (o mm), alzata a fine tratto, legge di moto. In un giro, allungando un tratto si accorcia il successivo */
  function lawTable(c: MCam, unit: string): Node[] {
    const linear = !!c.linear, n = c.law.length, along = linear ? "Corsa mm" : "Gradi";
    const grid = el("div", { className: "cam-law" }, ...["", along, `Alzata ${unit}`, "Legge", ""].map((t) => el("span", { textContent: t })));
    const change = (fn: (law: MCamStep[]) => boolean | void) => ctx.edit(() => camEdit(c.id, (k) => fn(k.law)));
    const cell = (value: number, name: string, apply: (v: number, law: MCamStep[]) => boolean | void) => {
      const i = el("input", { type: "text", inputMode: "decimal", value: show(value) });
      i.setAttribute("aria-label", name);
      i.onchange = () => { const v = parseNum(i.value); if (!Number.isFinite(v) || v < 0) { i.classList.add("invalid"); ctx.toast("Valore non valido"); return; } change((law) => apply(v, law)); };
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
      return withSteps(i, { exact: value, test: (v) => v >= 0, limit: ctx.atLimit });
    };
    c.law.forEach((s, i) => {
      const before = i ? c.law[i - 1]!.to : linear ? 0 : c.law[c.law.length - 1]!.to, still = s.to === before, blend = isBlend(c.law, i, linear ? "line" : "loop");
      const kind = el("select", {}, ...(still || blend ? [el("option", { value: s.profile, textContent: still ? "Sosta" : "Raccordo" })] : PROFILES.map(([v, t]) => el("option", { value: v, textContent: t }))));
      kind.value = s.profile; kind.disabled = still || blend;
      kind.setAttribute("aria-label", `Legge del tratto ${i + 1}`);
      kind.onchange = () => change((law) => { setProfile(law[i]!, kind.value as Profile); });
      const rm = ctx.button("×", () => change((law) => { const [x] = law.splice(i, 1) as [MCamStep]; if (!linear) law[(i + n - 2) % (n - 1)]!.deg += x.deg; }));
      rm.title = linear ? "Togli il tratto" : "Togli il tratto: i suoi gradi passano al precedente"; rm.setAttribute("aria-label", `Togli il tratto ${i + 1}`); rm.disabled = n < 2;
      const deg = cell(s.deg, `${linear ? "Corsa" : "Gradi"} del tratto ${i + 1}`, (v, law) => {
        if (linear) { if (!(v > 0)) { ctx.toast("La corsa di un tratto deve essere maggiore di zero"); return false; } law[i]!.deg = v; return; }
        const next = law[(i + 1) % n]!, left = next.deg + s.deg - v;
        if (n < 2 || !(v > 0) || !(left > 1e-9)) { ctx.toast(n < 2 ? `Con un solo tratto i gradi sono 360` : `Al massimo ${show(next.deg + s.deg)}°: i gradi si prendono dal tratto successivo`); return false; }
        law[i]!.deg = v; next.deg = left;
      });
      grid.append(el("span", { textContent: String(i + 1) }), deg, cell(s.to, `Alzata a fine tratto ${i + 1}`, (v, law) => { law[i]!.to = v; }), kind, rm);
    });
    const add = ctx.button("Aggiungi tratto", () => change((law) => {
      // si divide a metà il tratto più lungo
      const i = law.reduce((b, s, j) => (s.deg > law[b]!.deg ? j : b), 0), s = law[i]!, from = i ? law[i - 1]!.to : linear ? 0 : law[law.length - 1]!.to;
      s.deg /= 2;
      law.splice(i, 0, { ...s, to: (from + s.to) / 2, ...(s.profile === "const" ? {} : { pass: "auto" }) });
    }));
    add.disabled = n >= 36;
    const T = camPeriod(ctx.doc, c), u = unit === "mm" ? "mm" : "°";
    return [ctx.lawsButton(c.id), grid, el("div", { className: "actions" }, add), ...ctx.constFields(c.law, linear ? "line" : "loop", { unit: u, rate: T ? 360 / T : 1, per: T ? "s" : linear ? "mm" : "°", keep: !linear, path: false, change: (fn) => ctx.changeLaw(c.id, fn, !linear) }), ctx.note(linear ? "L'alzata parte da zero e, finiti i tratti, resta all'ultimo valore. Un tratto che lascia uguale l'alzata è una sosta."
      : `I tratti fanno sempre 360°: allungandone uno si accorcia il successivo. Un tratto che lascia uguale l'alzata è una sosta.`)];
  }
  /** misure ricavate dal profilo, con in evidenza quelle fuori dai limiti consigliati */
  function camTable(c: MCam, m: NonNullable<ReturnType<typeof camMotion>>, first: [string, string][], press: string, last: [string, string, boolean?][] = []) {
    const r = camReport(c, m), rows: [string, string, boolean?][] = [...first];
    rows.push(["Angolo di pressione", press, r.press > pressLimit(m)], ["Raggio minimo profilo", r.radius === Infinity ? "–" : r.radius < 0 ? "sottotaglio" : `${fmt(r.radius, 1)} mm`, r.radius < 0]);
    if (m.mate) rows.push([c.type === "rib" || m.type === "slide" ? "Distanza tra i rulli" : "Angolo tra i bracci", `${show(m.mate.gap, 2)}${c.type === "twin" && m.type === "rocker" ? "°" : " mm"}`]);
    if (c.type === "rib") { const [lo, hi] = ribRange(c, m); rows.push(["Spessore reale", `da ${fmt(lo, 1)} a ${fmt(hi, 1)} mm`, lo < 0.5 * c.rib!]); }
    rows.push(...last);
    const t = ctx.table(rows.map(([a, b]): [string, string] => [a, b]));
    t.querySelectorAll("td:last-child").forEach((x, i) => x.classList.toggle("warn", !!rows[i]![2]));
    return t;
  }
  /** camma ricavata: che alzata serve, e la legge a tratti che le somiglia di più */
  function wantedCam(c: MCam, m: NonNullable<ReturnType<typeof camMotion>>, w: MMotion): Node[] {
    const name = targetName(ctx.doc, w.on), out: Node[] = [ctx.table([["Alzata", liftText(c, m)], ["Un giro", `${show(60 / Math.abs(motorAt(ctx.doc, c.link)!.rpm), 2)} s`]]),
      ctx.note(`Il profilo è quello esatto per il movimento voluto di ${name}. Si aggiorna quando cambi il movimento o le misure.`), ctx.button(`Movimento di ${name}…`, () => { ctx.sel = new Set([targetId(w.on)]); ctx.refresh(); }, "link")];
    const f = ctx.cycle && ctx.fixedOf(w), u = w.on.type === "turn" ? "°" : " mm";
    if (f && typeof f !== "string" && f.gap) out.push(ctx.note(`«Fissa» la trasforma in una legge a tratti modificabile: ${name} si scosta al massimo di ${fmt(f.gap.value, 2)}${u}.`),
      el("div", { className: "actions" }, ctx.button("Fissa come legge propria", () => { ctx.meant = true; ctx.edit(() => { ctx.doc = structuredClone(f.doc); }); ctx.toast(`${motionDrivers(w).map((x) => driverName(ctx.doc, x)).join(" e ")}: legge propria. Il movimento voluto di ${name} non c'è più`); })));
    return out;
  }
  function camPanel(c: MCam): Node[] {
    const wanted = c.linear ? undefined : motionOf(ctx.doc, c.id), m = camMotion(ctx.doc, c), f = followerOf(ctx.doc, c), roll = pointOf(ctx.doc, c.point)!.name, types = camTypes(c), at = c.linear ? "mm" : "°";
    const out: Node[] = [ctx.h2(`Camma ${c.name}`), ctx.nameField(ctx.doc.cams, c),
      ctx.choice("Tipo", c.type, (types.includes(c.type) ? types : [c.type, ...types]).map((t): [string, string] => [t, (c.linear && PLATE_NAMES[t]) || CAM_NAMES[t]]), (v) => setCamType(c.id, v as CamType))];
    if (f) out.push(ctx.choice("Cedente", f.type, [["slide", "Punteria"], ["rocker", "Leva oscillante"]], (v) => setFollower(c.id, v === "rocker")));
    if (c.linear && c.type === "rib") out.push(ctx.note("Una nervatura sulla piastra, stretta tra due rullini dello stesso cedente: uno lo spinge all'andata, l'altro al ritorno. Non serve una molla."));
    else if (CAM_NOTES[c.type]) out.push(ctx.note(CAM_NOTES[c.type]!));
    if (!m || !f) out.push(ctx.note(f ? "La camma così non si può costruire: il motivo è negli avvisi in alto." : `Il cedente ${roll} deve stare su una guida fissa, oppure su un'asta con una cerniera a telaio.`));
    else {
      const r = camReport(c, m);
      out.push(camTable(c, m, f.type === "rocker" ? [["Lunghezza della leva", `${show(m.unit * 180 / Math.PI, 2)} mm`], ...(wanted ? [] : [["Alzata massima", liftText(c, m)] as [string, string]])] : c.linear ? [] : [["Disassamento", `${show(m.offset, 2)} mm`]],
        `${fmt(r.press, 1)}° a ${fmt(r.pressAt, 0)}${c.linear ? " mm" : "°"}`),
        baseField(c, m), ...(m.base > 0 || c.base !== undefined ? [ctx.check(`Blocca ${c.linear ? "l'altezza" : "il raggio"} base`, c.base !== undefined, (v) => lockBase(c.id, v))] : []),
        ...(c.type === "twin" ? [ctx.field("Raggio base 2", c.base2 ?? m.base, "mm", (n) => camEdit(c.id, (k) => { k.base2 = n; }), (n) => n > 0)] : []),
        ...(c.type === "rib" ? [ctx.field("Spessore", c.rib!, "mm", (n) => { camOf(ctx.doc, c.id)!.rib = n; }, (n) => n > 0, "Spessore della nervatura")] : []),
        ctx.field("Raggio rullo", c.roller, "mm", (n) => camEdit(c.id, (k) => { k.roller = n; }), (n) => n >= 0),
        ...(c.linear ? [] : [ctx.button("Proponi il raggio base", () => proposeRadius(c.id), "link")]),
        ...(wanted ? [] : [ctx.field("Parte da", c.phase, at, (n) => {
          if (c.linear) return camEdit(c.id, (k) => { k.phase = n; });
          let d = (n - c.phase) % 360; if (d > 180) d -= 360; else if (d < -180) d += 360;
          return ctx.place(withRotation(ctx.doc, c.link, c.pivot, d * m.dir), `la camma a ${show(n)}°`) && void (camOf(ctx.doc, c.id)!.phase = ctx.tidyTurn(n));
        }, Number.isFinite, c.linear ? "Punto di partenza della camma" : "Angolo di partenza della camma")]),
        ...(c.linear ? [ctx.choice("Avanza verso", c.cw ? "cw" : "ccw", [["ccw", ctx.towards(m.along, !!c.cw)], ["cw", ctx.towards(m.along, !c.cw)]], (v) => { const k = camOf(ctx.doc, c.id)!; if (v === "cw") k.cw = true; else delete k.cw; })] : []),
        ctx.h3("Legge di alzata"), ...ctx.sourceField(c.id),
        ...(f.type === "rocker" ? [ctx.choice("Alzata in", c.mm ? "mm" : "deg", [["deg", "Gradi della leva"], ["mm", "Millimetri al rullo"]], (v) => setLiftUnit(c.id, v === "mm"))] : []),
        ...(c.plan && !wanted ? [] : [lawChart(c)]), ...(wanted ? wantedCam(c, m, wanted) : [ctx.choice("Metodo", c.plan ? "table" : "law", [["table", "Tabella dei tratti"], ["law", "A posizioni"]], (v) => ctx.openAfter(c.id, v, setCamMethod(c.id, v === "table"))), ...(c.plan ? ctx.camPlan(c, m) : lawTable(c, f.type === "slide" || c.mm ? "mm" : "°"))]));
    }
    if (!m && wanted) out.push(...ctx.sourceField(c.id));
    const motor = motorAt(ctx.doc, c.link);
    if (!c.linear) out.push(...ctx.shaftFields(c.link, c.id), ctx.h3("Motore"), ...ctx.motorCheck(linkOf(ctx.doc, c.link)?.shaft, motor), ...(motor ? ctx.motorFields(motor) : []));
    out.push(...ctx.jointList(c.id));
    out.push(el("div", { className: "actions" }, ctx.button("Elimina camma", () => ctx.runCommand("delete"), "danger")));
    return out;
  }
  /** cedente nuovo per il rullo Q, che si muove nella direzione (ux, uy): uno stelo in due guide, o una leva che oscilla attorno a una cerniera a telaio */
  function addFollower(Q: MPoint, ux: number, uy: number, size: number, lever: boolean) {
    if (lever) { Q.trace = true; addLink(ctx.doc, [addPoint(ctx.doc, Q.x + uy * size * 1.6, Q.y - ux * size * 1.6, "ground").id, Q.id]); return; }
    const T = addPoint(ctx.doc, Q.x + ux * size * 1.4, Q.y + uy * size * 1.4, "free", true), a = ctx.tidy((Math.atan2(uy, ux) * 180) / Math.PI);
    addLink(ctx.doc, [Q.id, T.id]); addGroundGuide(ctx.doc, Q.id, a); addGroundGuide(ctx.doc, T.id, a);
  }
  /**
   * Dalla camma al cedente: nel vuoto nasce il cedente scelto, su un'asta il contatto ne diventa un punto.
   * `shaft` è l'albero su cui calettarla, "" per uno nuovo: se manca e il supporto ne porta più di uno, lo sceglie chi disegna.
   */
  function finishCam(start: string | null, from: Pt, w: Pt, e: PointerEvent, shaft?: string) {
    const h = ctx.hit(w), p = h?.type === "point" ? h.p : null, to = p ?? ctx.snapPt(w, e), linear = ctx.camLinear || (!!start && guideOf(ctx.doc, start)?.on.type === "ground");
    if (p && p.id === start) { ctx.render(); return; }
    const g = p && guideOf(ctx.doc, p.id);
    if (p && (p.kind === "ground" || ctx.doc.cams.some((c) => c.point === p.id) || (g && g.on.type !== "ground") || (start && linksAt(ctx.doc, start).some((l) => l.points.includes(p.id))))) {
      const by = ctx.doc.cams.find((c) => c.point === p.id);
      ctx.toast(by ? `${p.name} è già mosso dalla camma ${by.name}. Un punto segue una camma sola: scegline un altro` : `${p.kind === "ground" || (g && g.on.type !== "ground") ? whatIs(ctx.doc, p.id) : `${p.name} sta su un elemento che gira sullo stesso supporto della camma`}. Il cedente deve potersi muovere rispetto alla camma: scegli un altro punto`); return;
    }
    if (start && !linear && shaft === undefined && dist(pointOf(ctx.doc, start)!, to) * ctx.view.k >= 12) {
      const follower = (l: MLink) => (p ? l.points.includes(p.id) : h?.type === "link" && h.l.id === l.id);
      const here = shaftsAt(ctx.doc, start).filter((s) => !linksOn(ctx.doc, s.id).some(follower));
      if (here.length > 1) {
        openMenu(e.clientX, e.clientY, `Su quale albero va la camma in ${pointOf(ctx.doc, start)!.name}?`, [here.map((s) => ctx.shaftItem(s, () => finishCam(start, from, w, e, s.id))), [{ label: "Un albero nuovo", run: () => finishCam(start, from, w, e, "") }]]);
        ctx.render();
        return;
      }
      shaft = here[0]?.id;
    }
    let made = "", motor: MMotor | undefined;
    ctx.edit(() => {
      const alone = !ctx.doc.motors.length && !ctx.doc.cylinders.length, O = start ? pointOf(ctx.doc, start)! : addPoint(ctx.doc, from.x, from.y, linear ? "free" : "ground");
      const Q = p ? pointOf(ctx.doc, p.id)! : h?.type === "link" && !h.l.points.includes(O.id) ? ctx.addOnLink(h.l, w, e) : addPoint(ctx.doc, to.x, to.y), P = dist(O, Q);
      if (P * ctx.view.k < 12) { ctx.toast("Il cedente è troppo vicino alla camma: trascina più lontano"); return false; }
      const round = (v: number) => Math.max(0.5, Math.round(v * 2) / 2);
      if (!linksAt(ctx.doc, Q.id).length && !guideOf(ctx.doc, Q.id)) {
        addFollower(Q, (Q.x - O.x) / P, (Q.y - O.y) / P, P, ctx.camLever);
      }
      const c = linear ? plateCam(O, Q, round(P * 2.4), round) : discCam(O, Q, shaft, round), m = camMotion(ctx.doc, c);
      const on = linear ? undefined : linkOf(ctx.doc, c.link)!.shaft;
      if (on && (!shaft || alone) && !motorOn(ctx.doc, on)) { ctx.putMotor(on); motor = motorOn(ctx.doc, on); }
      if (m && !linear) c.law = defaultLaw(round((P * 0.35) / m.unit));
      if (m && linear) for (const s of c.law) if (s.to) s.to = round((P * 0.22) / m.unit);
      if (!m) ctx.toast("Metti il cedente su una guida fissa o su un'asta con una cerniera a telaio");
      else if (ctx.camKind !== "roller" && !setCamType(c.id, ctx.camKind)) { c.type = "roller"; ctx.toast("Con questo cedente il tipo scelto non si può costruire: ho messo un rullo sul profilo"); }
      made = c.id;
    });
    if (!made) return;
    ctx.setTool("select"); ctx.sel = new Set([made]); ctx.refresh(); ctx.fit();
    // a che cosa si è legata, e il motore nato con lei: sul foglio non si nota
    const cam = camOf(ctx.doc, made)!, axle = shaftOf(ctx.doc, linkOf(ctx.doc, cam.link)!.shaft), mates = axle ? linksOn(ctx.doc, axle.id).filter((l) => l.id !== cam.link) : [];
    if (axle && ((start && mates.length) || motor)) ctx.toast(`Camma ${cam.name} sull'albero ${axle.name}${mates.length ? `, con ${listing(mates.map((l) => ctx.nameOf(l.id)))}` : ""}${motor ? `. Aggiunto il motore ${motor.name}` : ""}`);
  }
  /** camma a disco attorno a O, sull'albero scelto o su uno nuovo. Ha un corpo suo, così l'asta calettata con lei resta sul foglio; due camme sullo stesso albero lo condividono */
  function discCam(O: MPoint, Q: MPoint, shaft: string | undefined, round: (v: number) => number): MCam {
    const P = dist(O, Q);
    let body = shaft ? linksOn(ctx.doc, shaft).find((l) => isCamBody(ctx.doc, l) && !l.points.includes(Q.id)) : undefined;
    if (!body) { body = addCamBody(ctx.doc, O.id, round(P * 0.45)); body.shaft = shaft || addShaft(ctx.doc, O.id).id; }
    return addCam(ctx.doc, body.id, O.id, Q.id, round(P * 0.2), defaultLaw(1));
  }
  /** camma lineare su una piastra guidata che parte da O: se la piastra non c'è nasce qui, e nel vuoto anche il cilindro che la tira */
  function plateCam(O: MPoint, Q: MPoint, length: number, round: (v: number) => number): MCam {
    const on = guideOf(ctx.doc, O.id)?.on, P = dist(O, Q), law: MCamStep[] = [[0.35, 1], [0.15, 1], [0.35, 0], [0.15, 0]].map(([f, to]) => ({ deg: ctx.tidy(length * f!), to: to!, profile: "cycloidal" }));
    let angle = on?.type === "ground" ? on.angle : ctx.tidy((Math.atan2(Q.y - O.y, Q.x - O.x) * 180) / Math.PI - 90);
    if (!on) { if (Math.cos((angle * Math.PI) / 180) < -1e-9) angle += 180; addGroundGuide(ctx.doc, O.id, angle); }
    const ux = Math.cos((angle * Math.PI) / 180), uy = Math.sin((angle * Math.PI) / 180);
    const c = addCam(ctx.doc, "", O.id, Q.id, round(P * 0.15), law);
    c.linear = true;
    let body = linksAt(ctx.doc, O.id).find((l) => { c.link = l.id; return isPlate(ctx.doc, c); });
    if (!body) { const B = addPoint(ctx.doc, O.x - ux * length, O.y - uy * length); addGroundGuide(ctx.doc, B.id, angle); body = addLink(ctx.doc, [O.id, B.id]); }
    c.link = body.id;
    if (!on) { const G = addPoint(ctx.doc, O.x + ux * length * 1.7, O.y + uy * length * 1.7, "ground"); Object.assign(addCylinder(ctx.doc, G.id, O.id), { stroke: length, from: "out" }); }
    return c;
  }

  return { proposeRadius, liftText, baseField, camTable, camPanel, CAM_NAMES, PLATE_NAMES, finishCam, camEdit, lockBase };
}
