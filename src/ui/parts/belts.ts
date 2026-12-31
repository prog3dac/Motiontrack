/** Trasmissioni e ingranaggi: pannelli e comandi. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { type Center, el, parseNum, show } from "./shared";
import { MODULE_STEP } from "../steps";
import { fmt, type Pt } from "../render";
import { listing, openMenu } from "../menu";
import { type AskField, openAsk } from "../ask";
import { applyGears, applyMount, type Moved } from "../../sim/apply";
import { addShaft, isRoller, leaveShafts, motorOn, setWheel, shaftOf, shaftsAt } from "../../model/shafts";
import { refuse, type Rule } from "../../model/rules";
import { followers, leadOf } from "../../model/motors";
import { MAX_TEETH, meshSpan, MIN_TEETH, NEW_MODULE, NEW_TEETH } from "../../model/gears";
import { dist, type MBelt, type MBeltWheel, type MMotor, motionOf, type MShaft, pointOf } from "../../model/doc";
import { leadWheel, netSource } from "../../model/chain";
import { addBelt, addWheel, beltBar, beltOf, beltRatio, beltRun, leadFrom, wheelShaft } from "../../model/belts";
import type { Ctx } from "./ctx";

export function beltTools(ctx: Ctx) {
  /** chi si sposta quando cambiano i denti: si dice prima */
  function gearNote(b: MBelt, lead?: MBeltWheel): Node {
    const name = (w: MBeltWheel) => pointOf(ctx.doc, w.point)!.name, still = lead ?? b.wheels[0]!, idle = b.wheels.filter((w) => !w.link), locked = b.wheels.filter((w) => pointOf(ctx.doc, w.point)!.locked);
    return ctx.note(`L'interasse dipende da modulo e denti. Se li cambi ${idle.length && idle.length < b.wheels.length - 1 ? `si sposta prima il rinvio ${listing(idle.map(name))}, e se non basta anche le altre ruote. ${name(still)} resta` : `si sposta ${listing(b.wheels.filter((w) => w !== still).map(name))} con quello che c'è montato, e ${name(still)} resta`} al suo posto. ${locked.length ? `Con il vincolo Fisso non si ${locked.length > 1 ? "muovono" : "muove"} ${listing(locked.map(name))}.` : "Per tenere fermo un altro centro dagli il vincolo Fisso."}`);
  }
  /** denti e dentatura di una ruota */
  function gearFields(b: MBelt, w: MBeltWheel): Node[] {
    const i = b.wheels.indexOf(w), p = pointOf(ctx.doc, w.point)!;
    return [ctx.field("Denti", w.z!, "", (n) => { gearEdit(b.id, (g) => { g.wheels[i]!.z = n; }); }, isTeeth, `Denti in ${p.name}`, now, { whole: true }),
      ctx.choice(`Dentatura in ${p.name}`, w.ring ? "ring" : "", [["", "Esterna"], ["ring", "Interna (corona)"]], (v) => { gearEdit(b.id, (g) => { const x = g.wheels[i]!; if (v) x.ring = true; else delete x.ring; }); }, now),
      ...(!w.ring && w.z! < 17 ? [ctx.note("Con meno di 17 denti il profilo normale a 20° è indebolito alla base (sottotaglio).")] : [])];
  }
  function gearRows(b: MBelt, w: MBeltWheel): [string, string][] {
    const i = b.wheels.indexOf(w), next = b.wheels[i + 1];
    return b.module ? [["Diametro primitivo", `${show(w.d)} mm`], ...(next ? [[`Interasse ${pointOf(ctx.doc, w.point)!.name}–${pointOf(ctx.doc, next.point)!.name}`, `${show(meshSpan(w, next))} mm`] as [string, string]] : [])] : [];
  }
  /** albero su cui è montata una ruota: si può scegliere ogni albero del disegno, e i supporti ancora vuoti */
  function mountField(b: MBelt, w: MBeltWheel): Node {
    const p = pointOf(ctx.doc, w.point)!, taken = new Set(b.wheels.filter((x) => x !== w).map((x) => x.point)), free = ctx.doc.points.filter((q) => q.kind === "ground" && !taken.has(q.id));
    const text = (s: MShaft) => { const [name, ...more] = ctx.shaftText(s).split(", "); return `${name} in ${pointOf(ctx.doc, s.at)!.name}, ${isRoller(ctx.doc, s.id) ? "folle" : more.join(", ")}`; };
    const on = [p, ...free.filter((q) => q !== p)].flatMap((q) => shaftsAt(ctx.doc, q.id)), bare = free.filter((q) => q !== p && !shaftsAt(ctx.doc, q.id).length);
    const f = ctx.choice(`Montata su, in ${p.name}`, w.shaft ?? "", [...on.map((s): [string, string] => [s.id, text(s)]), ...(w.idle ? [] : [["", `Un albero folle suo in ${p.name}`] as [string, string]]), ...bare.map((q): [string, string] => [q.id, `Supporto ${q.name}, senza alberi`])], (v) => {
      if (v) mount(b, w.point, v, f); else ctx.edit(() => { setWheel(ctx.doc, beltOf(ctx.doc, b.id)!.wheels.find((x) => x.point === w.point)!, null); });
    }, now);
    f.querySelector("span")!.textContent = "Montata su";
    return f;
  }
  /** pannello di una trasmissione: centri, diametri, lato della cinghia e rapporti */
  function beltPanel(b: MBelt): Node[] {
    const get = () => beltOf(ctx.doc, b.id)!, run = beltRun(ctx.doc, b), motorOf = (w: MBeltWheel) => { const s = wheelShaft(ctx.doc, w); return s ? motorOn(ctx.doc, s) : undefined; };
    const lead = leadWheel(ctx.doc, b), by = lead && netSource(ctx.doc, wheelShaft(ctx.doc, lead)!)?.motor, out: Node[] = [ctx.h2(`${b.module ? "Ingranaggi" : "Trasmissione"} ${b.name}`), ctx.nameField(ctx.doc.belts, b)];
    const shafts = b.wheels.filter((w) => wheelShaft(ctx.doc, w)), nameAt = (w: MBeltWheel) => pointOf(ctx.doc, w.point)!.name;
    if (lead && by && motionOf(ctx.doc, by.id)) out.push(ctx.note(`Il moto arriva dal motore ${by.name}, che segue un movimento voluto.`));
    else if (lead && by) {
      const m = motorOf(lead)!;
      out.push(ctx.choice("Motrice", lead.point, shafts.map((w): [string, string] => [w.point, `${nameAt(w)}, ${ctx.shaftText(shaftOf(ctx.doc, wheelShaft(ctx.doc, w)!)!)}`]), (v) => {
        const w = get().wheels.find((x) => x.point === v)!;
        const crew = [leadOf(ctx.doc, m)?.name ?? "", ...followers(ctx.doc, m.id).map((x) => x.name!)].filter(Boolean);
        leadFrom(ctx.doc, wheelShaft(ctx.doc, w)!);
        ctx.toast(`Il motore ${m.name} ora è in ${nameAt(w)}: le velocità restano quelle di prima${crew.length ? `, ma non è più legato a ${listing(crew)}` : ""}`);
      }));
    } else if (lead) out.push(ctx.note(`Il moto arriva dal meccanismo, attraverso ${shaftOf(ctx.doc, wheelShaft(ctx.doc, lead)!)!.name} in ${nameAt(lead)}. Non serve un motore.`));
    else if (shafts.length) out.push(el("div", { className: "actions" }, ctx.button(`Metti un motore in ${nameAt(shafts[0]!)}`, () => ctx.edit(() => ctx.putMotor(wheelShaft(ctx.doc, shafts[0]!)!)))));
    out.push(typeof run === "string" ? ctx.note(run.replace(/^./, (c) => c.toUpperCase()) + ".") : b.module ? gearNote(b, lead) : ctx.table([["Lunghezza della cinghia", `${fmt(run.length, 1)} mm`]]));
    if (b.module) out.push(ctx.field("Modulo", b.module, "mm", (n) => { gearEdit(b.id, (g) => { g.module = n; }); }, isModule, "Modulo", now, { step: MODULE_STEP }),
      ctx.button("Cambia modulo e denti insieme…", (e) => {
        const box = (e.currentTarget as HTMLElement).getBoundingClientRect(), change = (m: number, z: number[]) => applyGears(ctx.doc, b.id, (g) => { g.module = m; g.wheels.forEach((w, i) => { w.z = z[i]!; }); });
        askGears({ x: box.left - 340, y: box.top }, `Dati delle ruote di ${b.name}`, "Applica", b.module!, b.wheels.map((w): [string, number] => [`Denti in ${nameAt(w)}`, w.z!]), (m, z) => ({ id: b.id, r: change(m, z) }), (m, z) => { gearApply(() => change(m, z)); });
      }, "link"));
    for (const w of b.wheels) {
      const at = () => get().wheels.find((x) => x.point === w.point)!, p = pointOf(ctx.doc, w.point)!, m = motorOf(w), stop = typeof run === "string" ? null : run.stops.find((s) => s.point === w.point)!;
      const shaft = wheelShaft(ctx.doc, w), r = lead && shaft && w !== lead ? beltRatio(lead, w) : null;
      out.push(ctx.h3(`Centro ${p.name}${w === lead ? ", motrice" : shaft ? "" : ", folle"}`),
        ...(b.module ? gearFields(b, w) : [ctx.field("Diametro", w.d, "mm", (n) => { at().d = n; }, (n) => n > 0 && n <= 1e5, `Diametro in ${p.name}`),
          ctx.choice(`Cinghia in ${p.name}`, w.out ? "out" : "", [["", "Dentro"], ["out", "Fuori, al contrario"]], (v) => { if (v) at().out = true; else delete at().out; })]),
        mountField(b, w),
        ctx.table([...gearRows(b, w), ...(m && !m.law && !m.swing ? [["Velocità", ctx.turnText(m.rpm)] as [string, string]] : []), ...(r ? [["Giri per ogni giro della motrice", `${show(Math.abs(r))}${r < 0 ? ", al contrario" : ""}`] as [string, string]] : []), ...(stop ? [["Avvolgimento", `${fmt((stop.wrap * 180) / Math.PI, 0)}°`] as [string, string]] : [])]),
        ...(canDropWheel(b, w) ? [ctx.button(`Togli il centro ${p.name}`, () => dropWheel(b.id, w.point), "link")] : []));
    }
    out.push(ctx.note(b.module ? "I denti disegnati sono schematici, la primitiva è a tratto e punto. Gioco, rendimento e spinta dei denti sui perni non sono calcolati." : "Per una catena il diametro è quello primitivo. La cinghia non slitta e il suo tiro sui perni non è calcolato."),
      el("div", { className: "actions" }, ctx.button(b.module ? "Aggiungi una ruota" : "Aggiungi un centro", () => { ctx.setTool(b.module ? "gear" : "belt"); ctx.growing = b.id; if (ctx.rail !== "draw") { ctx.rail = "draw"; } ctx.renderPalette(); ctx.refresh(); }), ctx.button("Apri Editor", () => ctx.editBelt(b.id), "primary"), ctx.button("Elimina", () => ctx.runCommand("delete"), "danger")));
    return out;
  }
  /** di un treno di ingranaggi si toglie solo una ruota in fondo; due centri servono sempre */
  const canDropWheel = (b: MBelt, w: MBeltWheel) => b.wheels.length > 2 && (!b.module || w === b.wheels[0] || w === b.wheels[b.wheels.length - 1]);
  function dropWheel(belt: string, point: string) {
    const { name } = pointOf(ctx.doc, point)!;
    ctx.edit(() => { const g = beltOf(ctx.doc, belt)!; leaveShafts(ctx.doc, g.wheels.filter((x) => x.point === point)); g.wheels = g.wheels.filter((x) => x.point !== point); });
    ctx.toast(`${name} non è più nella trasmissione. Supporto e albero restano sul foglio`);
  }
  /** centro sotto il puntatore: un supporto, o quello di un elemento che gira. Testo se non va bene: una ruota non porta con sé il suo supporto */
  function centerAt(w: Pt): Center | string {
    const h = ctx.asLink(ctx.hit(w)), rule: Rule = ctx.tool === "gear" ? "gear" : "pulley";
    if (h?.type === "point") return h.p.kind === "ground" ? { point: h.p.id, at: { x: h.p.x, y: h.p.y } } : refuse(ctx.doc, rule, h.p.id);
    if (h?.type === "link") {
      const p = shaftOf(ctx.doc, h.l.shaft)?.at;
      return p ? { point: p, link: h.l.id, at: { x: pointOf(ctx.doc, p)!.x, y: pointOf(ctx.doc, p)!.y } } : refuse(ctx.doc, rule, h.l.id);
    }
    return refuse(ctx.doc, rule);
  }
  /** su quale albero va la ruota, se il supporto ne porta più di uno: true se lo sta chiedendo, e poi riparte da `go` */
  function askWheel(c: Center, go: (c: Center) => void): boolean {
    const here = !c.link && c.shaft === undefined ? shaftsAt(ctx.doc, c.point).filter((s) => !isRoller(ctx.doc, s.id)) : [];
    if (here.length < 2) return false;
    const box = ctx.canvas.getBoundingClientRect();
    openMenu(box.left + ctx.view.x + c.at.x * ctx.view.k + 16, box.top + ctx.view.y - c.at.y * ctx.view.k + 16, `Su quale albero va la ruota in ${pointOf(ctx.doc, c.point)!.name}?`,
      [here.map((s) => ctx.shaftItem(s, () => go({ ...c, shaft: s.id }))), [{ label: "Un albero nuovo", run: () => go({ ...c, shaft: "" }) }]]);
    ctx.render();
    return true;
  }
  /** centro da controllare con `beltBar` */
  const barOf = (c: Center) => ({ point: c.point, ...(c.link ? { link: c.link } : {}), ...(c.shaft !== undefined ? { shaft: c.shaft } : {}) });
  /** un albero nuovo nasce prima della sua ruota: `keep` lo tiene finché la ruota non c'è */
  const settled = () => { for (const b of ctx.doc.belts) for (const w of b.wheels) { const s = shaftOf(ctx.doc, w.shaft); if (s && newShafts.has(s.id)) delete s.keep; } newShafts.clear(); };
  const newShafts = new Set<string>();
  const shaftFor = (c: Center) => { if (c.shaft !== "") return c.shaft; const s = addShaft(ctx.doc, c.point, true); newShafts.add(s.id); return s.id; };
  const wheelOf = (c: Center, d: number, out = false, z?: number): MBeltWheel => ({ point: c.point, ...(c.link ? { link: c.link } : {}), ...(c.shaft !== undefined ? { shaft: shaftFor(c)! } : {}), d, ...(out ? { out: true } : {}), ...(z ? { z } : {}) });
  /** il motore che il condotto aveva non serve più: va detto */
  const yielded = (lost: MMotor[]) => (lost.length ? `. ${lost.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(lost.map((m) => m.name!))}: ora il moto arriva dalla trasmissione` : "");
  const tidyD = (n: number) => { const s = n >= 20 ? 5 : n >= 4 ? 1 : 0.1; return Math.max(0.1, Math.round((Math.floor(n / s + 1e-9) * s) * 10) / 10); };
  /** cerniere spostate da un cambio di denti: va detto */
  const movedText = (m: Moved["moved"]) => (m.length ? `${m.slice(0, 3).map((x) => `${x.name} di ${fmt(x.by, x.by < 1 ? 2 : 1)} mm`).join(", ")}${m.length > 3 ? "…" : ""}` : "");
  /** per i campi che fanno da sé la loro modifica annullabile */
  const now = (fn: () => boolean | void) => { fn(); };
  /** cambia un treno di ingranaggi spostando i supporti all'interasse che ne risulta; senza riuscirci non cambia niente e dice perché */
  const gearEdit = (id: string, change: (b: MBelt) => string | void) => gearApply(() => applyGears(ctx.doc, id, change));
  /** modifica già calcolata: `said` è quello che c'è da dire oltre ai supporti spostati */
  function gearApply(make: () => Moved | string, said: (r: Moved) => string = () => ""): boolean {
    let done = false;
    ctx.edit(() => {
      const r = make();
      if (typeof r === "string") { ctx.toast(r); return false; }
      const m = movedText(r.moved), text = [said(r), m && `Si ${r.moved.length > 1 ? "spostano" : "sposta"} ${m}`].filter(Boolean).join(". ");
      ctx.doc = r.doc; done = true;
      if (text) ctx.toast(`${text}${yielded(r.lost)}`);
    }, true);
    return done;
  }
  /** prova una costruzione su una copia del meccanismo */
  function onCopy<T>(fn: () => T): T {
    const now = ctx.doc;
    ctx.doc = structuredClone(now);
    try { return fn(); } finally { ctx.doc = now; newShafts.clear(); }
  }
  /** interassi del treno, supporti che si spostano e motori che vanno via, da dire prima */
  function gearPreview(r: Moved | string, id: string): { text: string; ok: boolean } {
    if (typeof r === "string") return { text: `${r}.`, ok: false };
    const b = beltOf(r.doc, id)!, m = movedText(r.moved), name = (w: MBeltWheel) => pointOf(r.doc, w.point)!.name;
    const spans = b.module ? b.wheels.slice(1).map((w, i) => `Interasse ${name(b.wheels[i]!)}–${name(w)} ${show(meshSpan(b.wheels[i]!, w))} mm.`) : [];
    return { ok: true, text: [...spans, m ? `Si ${r.moved.length > 1 ? "spostano" : "sposta"} ${m}, con quello che c'è montato.` : b.module ? "Nessun supporto si sposta." : "",
      r.lost.length ? `${r.lost.length > 1 ? "Vanno via i motori" : "Va via il motore"} ${listing(r.lost.map((x) => x.name!))}: il moto arriva dalla trasmissione.` : ""].filter(Boolean).join(" ") };
  }
  const isTeeth = (n: number) => Number.isInteger(n) && n >= MIN_TEETH && n <= MAX_TEETH, isModule = (n: number) => n > 0 && n <= 1000;
  /** chiede modulo e denti, o solo i denti, dicendo l'interasse che danno; `make` costruisce il risultato sul meccanismo di adesso */
  function askGears(at: { x: number; y: number }, title: string, verb: string, module: number | null, teeth: [string, number][], make: (module: number, z: number[]) => { r: Moved | string; id: string }, run: (module: number, z: number[]) => void, cancel = () => {}) {
    const fields: AskField[] = [...(module === null ? [] : [{ label: "Modulo", value: show(module), unit: "mm", steps: { step: MODULE_STEP, test: isModule } }]), ...teeth.map(([label, z]) => ({ label, value: String(z), steps: { whole: true, test: isTeeth } }))];
    const read = (v: string[]) => { const n = v.map(parseNum); return module === null ? { m: 0, z: n } : { m: n[0]!, z: n.slice(1) }; };
    openAsk(at.x, at.y, title, fields, verb, (v) => {
      const { m, z } = read(v);
      if (module !== null && !isModule(m)) return { text: "Il modulo deve essere maggiore di zero.", ok: false };
      if (!z.every(isTeeth)) return { text: `I denti sono un numero intero, almeno ${MIN_TEETH}.`, ok: false };
      return onCopy(() => { const { r, id } = make(m, z); return gearPreview(r, id); });
    }, (v) => { const { m, z } = read(v); run(m, z); }, cancel);
  }
  const besides = (p: Pt) => { const box = ctx.canvas.getBoundingClientRect(); return { x: box.left + ctx.view.x + p.x * ctx.view.k + 24, y: box.top + ctx.view.y - p.y * ctx.view.k + 24 }; };
  /** due ruote nuove: modulo e denti si scrivono prima, perché sono loro a dare l'interasse e non il posto dei supporti */
  function finishGears(from: Center, to: Center) {
    let made = "";
    const build = (module: number, z: number[]) => {
      const { belt, lost } = addBelt(ctx.doc, [wheelOf(from, module * z[0]!, false, z[0]), wheelOf(to, module * z[1]!, false, z[1])], module);
      settled();
      const r = applyGears(ctx.doc, belt.id, () => {}, [[from.point]]);
      made = belt.id;
      return { id: belt.id, r: typeof r === "string" ? r : { ...r, lost } };
    };
    const name = (c: Center) => pointOf(ctx.doc, c.point)!.name, last = [...ctx.doc.belts].reverse().find((b) => b.module);
    ctx.render();
    askGears(besides(to.at), `Ingranaggi tra ${name(from)} e ${name(to)}`, "Crea", last?.module ?? NEW_MODULE, [[`Denti in ${name(from)}`, NEW_TEETH], [`Denti in ${name(to)}`, NEW_TEETH]], build, (m, z) => {
      if (gearApply(() => build(m, z).r, (r) => `Ingranaggi ${beltOf(r.doc, made)!.name}`)) { ctx.setTool("select"); ctx.sel = new Set([made]); ctx.refresh(); }
    });
  }
  function finishBelt(from: Center, to: Center) {
    if (askWheel(from, (c) => finishBelt(c, to)) || askWheel(to, (c) => finishBelt(from, c))) return;
    const no = beltBar(ctx.doc, [from, to].map(barOf));
    if (no) { ctx.toast(no); ctx.render(); return; }
    if (ctx.tool === "gear") { finishGears(from, to); return; }
    let made = "";
    ctx.edit(() => {
      const d = tidyD(dist(from.at, to.at) * 0.36), { belt, lost } = addBelt(ctx.doc, [wheelOf(from, d), wheelOf(to, d)]);
      settled();
      made = belt.id; ctx.sel = new Set([made]);
      ctx.toast(`Trasmissione ${belt.name}: i diametri nel pannello danno il rapporto${yielded(lost)}`);
    });
    if (made) { ctx.setTool("select"); ctx.sel = new Set([made]); ctx.refresh(); }
  }
  /** aggiunge un centro alla trasmissione, con il primo diametro e il primo lato con cui la cinghia passa */
  function growBelt(id: string, c: Center) {
    const b = beltOf(ctx.doc, id)!;
    if (!b.wheels.some((w) => w.point === c.point) && askWheel(c, (x) => growBelt(id, x))) return;
    const no = beltBar(ctx.doc, [barOf(c)], b);
    if (no) { ctx.toast(no); return; }
    if (b.module) { growGears(b, c); return; }
    ctx.edit(() => {
      const w = wheelOf(c, b.wheels[b.wheels.length - 1]!.d), fits = [1, 0.7, 0.5, 0.35].flatMap((k) => [false, true].map((out) => ({ d: tidyD(w.d * k), out }))).find((x) => typeof beltRun(ctx.doc, { ...b, wheels: [...b.wheels, { point: w.point, d: x.d, ...(x.out ? { out: true } : {}) }] }) !== "string");
      if (fits) { w.d = fits.d; if (fits.out) w.out = true; }
      const lost = addWheel(ctx.doc, id, w);
      settled();
      ctx.toast(`${pointOf(ctx.doc, w.point)!.name} è nella trasmissione ${b.name}${w.out ? ", con la cinghia che passa all'esterno: gira al contrario" : ""}${yielded(lost)}`);
    });
    ctx.setTool("select"); ctx.sel = new Set([id]); ctx.refresh();
  }

  /** aggiunge in fondo al treno una ruota: i suoi denti dicono dove va il suo supporto */
  function growGears(b: MBelt, c: Center) {
    const last = b.wheels[b.wheels.length - 1]!, name = pointOf(ctx.doc, c.point)!.name, stay = b.wheels.map((w) => w.point);
    const build = (z: number) => {
      const lost = addWheel(ctx.doc, b.id, wheelOf(c, b.module! * z, false, z));
      settled();
      const r = applyGears(ctx.doc, b.id, () => {}, [stay]);
      return typeof r === "string" ? r : { ...r, lost };
    };
    askGears(besides(c.at), `Ruota in ${name}, che ingrana con ${pointOf(ctx.doc, last.point)!.name}`, "Aggiungi", null, [[`Denti in ${name}`, NEW_TEETH]], (_, z) => ({ id: b.id, r: build(z[0]!) }), (_, z) => {
      if (gearApply(() => build(z[0]!), () => `${name} ingrana con ${pointOf(ctx.doc, last.point)!.name}, con ${z[0]} denti`)) { ctx.setTool("select"); ctx.sel = new Set([b.id]); ctx.refresh(); }
    });
  }
  /** monta la ruota di `point` su un altro albero o su un supporto vuoto. Se per il contatto si spostano dei supporti lo dice prima */
  function mount(b: MBelt, point: string, to: string, near: HTMLElement) {
    const r = applyMount(ctx.doc, b.id, point, to), s = shaftOf(ctx.doc, to), where = `${s ? `${s.name} in ` : ""}${pointOf(ctx.doc, s?.at ?? to)!.name}`;
    if (typeof r === "string") { ctx.toast(r); ctx.refresh(); return; }
    const go = () => {
      if (b.module) gearApply(() => applyMount(ctx.doc, b.id, point, to), () => `La ruota ora è su ${where}`);
      else ctx.edit(() => { ctx.doc = r.doc; ctx.toast(`La puleggia ora è su ${where}${yielded(r.lost)}`); });
    };
    if (!r.moved.length && !r.lost.length) { go(); return; }
    const box = near.getBoundingClientRect();
    openAsk(box.left - 340, box.top, `Monta la ruota di ${b.name} su ${where}`, [], "Monta", () => gearPreview(r, b.id), go, ctx.refresh);
  }

  return { yielded, beltPanel, canDropWheel, dropWheel, centerAt, finishBelt, growBelt };
}
