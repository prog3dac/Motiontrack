/** Pannelli di motori e alberi. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, PROFILES, show } from "./shared";
import { METHODS, methodText, unitsOf } from "./plans";
import { listing } from "../menu";
import { programTime } from "../../sim/drive";
import { linkAngle, withPose } from "../../sim/cycle";
import { camDir } from "../../sim/cam";
import { torsionOf } from "../../model/torsion";
import { coaxialShafts, isRoller, joinShaft, linksOn, motorAt, motorOn, renameShaft, shaftOf, splitShaft } from "../../model/shafts";
import { flipShaft, followers, joinMotor, leadOf, linkBar, motorGroups, motorNamed, sameCommand, splitMotor } from "../../model/motors";
import { jointsOf } from "../../model/joints";
import { camOf, cylinderOf, defaultProgram, dist, driverName, isCamBody, linkOf, type MBelt, type MLink, type MMotor, motionOf, motorMates, type MPoint, type MShaft, pointOf, type Profile, type Program, removeItems, springNoun, springOf } from "../../model/doc";
import { type ChainStep, chainTo, isLoose, isMoved, shaftInfos } from "../../model/chain";
import { beltOf, rootMotor } from "../../model/belts";
import type { Ctx } from "./ctx";

export function motorPanels(ctx: Ctx) {
  function programFields(p: Program, get: () => Program): Node[] {
    const time = (label: string, k: Exclude<keyof Program, "profile">, min: boolean) => ctx.field(label, p[k], "s", (n) => { get()[k] = n; }, (n) => (min ? n > 0 : n >= 0) && n <= 3600);
    return [time("Attesa", "delay", false), time("Andata", "out", true), time("Sosta", "hold", false), time("Ritorno", "back", true), time("Sosta finale", "rest", false),
      ctx.choice("Legge di moto", p.profile, PROFILES, (v) => { get().profile = v as Profile; }), ctx.note(`Ciclo di ${show(programTime(p))} s. Con l'attesa si mettono in sequenza più movimenti.`)];
  }
  /** un elemento che gira: le camme che porta, o l'asta */
  function bodyName(link: string, d = ctx.doc): string {
    const cams = d.cams.filter((c) => c.link === link).map((c) => c.name);
    return !cams.length ? nameOf(link, d) : isCamBody(d, linkOf(d, link)!) ? cams.join(", ") : `${nameOf(link, d)} con ${cams.join(", ")}`;
  }
  const bodies = (g: MLink[], d = ctx.doc) => g.map((l) => bodyName(l.id, d)).join(", ");
  /** elementi di un albero, da mettere in una frase */
  const onShaft = (id: string | undefined, d = ctx.doc): string => (id && linksOn(d, id).length ? bodies(linksOn(d, id), d) : `albero ${shaftOf(d, id)?.name ?? ""} vuoto`);
  /** che cosa muove un motore: tutti gli elementi calettati sul suo albero */
  const shaftName = (m: MMotor, d = ctx.doc): string => onShaft(m.shaft, d);
  const shaftList = (g: MMotor[]) => g.map((m) => shaftName(m) + (m.belt ? ` (con ${beltOf(ctx.doc, m.belt)?.name ?? "la trasmissione"})` : "")).join(", ");
  const turnText = (rpm: number) => `${show(Math.abs(rpm))} g/min ${rpm < 0 ? "orario" : "antiorario"}`;
  const motorText = (m: MMotor) => `${m.name}: ${m.law ? methodText(m) : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : turnText(m.rpm)}, muove ${shaftList([m, ...motorMates(ctx.doc, m.id)])}`;
  /** dà ai motori il comando di `to` e dice che cosa è cambiato; false se non si può */
  function toMotor(ids: string[], to: string): boolean {
    const was = structuredClone(ctx.doc), find = (id: string, d = ctx.doc) => d.motors.find((x) => x.id === id)!;
    for (const id of ids) { const no = joinMotor(ctx.doc, id, to); if (no) { ctx.toast(no); return false; } }
    const moved = ctx.doc.motors.filter((m) => !m.belt && m.follow !== find(m.id, was).follow);
    if (!moved.length) return false;
    // con il verso opposto la legge resta quella scritta e il profilo si specchia
    const turned = ctx.doc.cams.filter((c, i) => moved.some((m) => c.link && linkOf(ctx.doc, c.link)!.shaft === m.shaft) && camDir(ctx.doc, c) !== camDir(was, was.cams[i]!)).map((c) => c.name);
    const other = moved.filter((m) => !sameCommand(find(m.id, was), m)), lead = leadOf(ctx.doc, moved[0]!)!;
    ctx.toast(`${listing(moved.map((m) => m.name!))} ${moved.length > 1 ? "seguono" : "segue"} ${lead.name}${other.length ? `. ${other.length > 1 ? "Cambiano" : "Cambia"} comando: ${other.map((m) => shaftName(m)).join(", ")}` : ""}${turned.length ? `. Verso invertito per ${turned.join(", ")}: il profilo si specchia, la legge resta` : ""}`);
    return true;
  }
  /** un comando solo per più motori: l'elenco dice il comando di ognuno, così si vede quale resta */
  function commonMotor(ms: MMotor[], text: string): Node[] {
    // un albero trascinato segue il motore della sua trasmissione
    const leads = [...new Set(ms.map((m) => { const r = rootMotor(ctx.doc, m); return leadOf(ctx.doc, r) ?? r; }))];
    if (leads.length < 2 || leads.some((m) => linkBar(ctx.doc, m))) return [];
    return [ctx.note(text), ctx.choice("Un solo comando", "", [["", "Scegli quale seguire"], ...leads.map((m): [string, string] => [m.id, motorText(m)])], (v) => v !== "" && toMotor(leads.map((m) => m.id).filter((id) => id !== v), v))];
  }
  /** motori sullo stesso asse di questo, anche se i centri sono solo sovrapposti */
  const coaxial = (m: MMotor, d = ctx.doc) => d.motors.filter((x) => dist(pointOf(d, x.pivot)!, pointOf(d, m.pivot)!) < 1e-6);
  /** un albero in un elenco: nome, elementi e motore, così si vede che cosa resta */
  const shaftText = (s: MShaft) => { const m = motorOn(ctx.doc, s.id), g = linksOn(ctx.doc, s.id); return `${s.name}, ${g.length ? `con ${bodies(g)}` : "vuoto"}${m ? ` e il motore ${m.name}` : ""}`; };
  /** caletta gli elementi sull'albero `to` e dice che cosa è cambiato; false se non si può */
  function keyTo(ids: string[], to: string): boolean {
    const was = structuredClone(ctx.doc);
    for (const id of ids) { const no = joinShaft(ctx.doc, id, to); if (no) { ctx.toast(no); return false; } }
    const g = linksOn(ctx.doc, to), motor = motorOn(ctx.doc, to), lost = was.motors.filter((m) => !ctx.doc.motors.some((x) => x.id === m.id));
    const turned = ctx.doc.cams.filter((c) => { const o = was.cams.find((x) => x.id === c.id); return o && motorAt(was, c.link) && camDir(ctx.doc, c) !== camDir(was, o); }).map((c) => c.name);
    ctx.toast(`Albero ${shaftOf(ctx.doc, to)!.name}: ${bodies(g)} ${g.length > 1 ? "girano insieme" : "gira con lui"}${motor ? `, con il motore ${motor.name}` : ""}${lost.length ? `. ${lost.length > 1 ? "Tolti i motori" : "Tolto il motore"} ${listing(lost.map((m) => m.name!))}: un albero ne ha uno solo` : ""}${turned.length ? `. Verso invertito per ${turned.join(", ")}: il profilo si specchia, la legge resta` : ""}`);
    return true;
  }
  function loosen(link: string) {
    const motor = motorAt(ctx.doc, link);
    splitShaft(ctx.doc, link);
    ctx.toast(`${bodyName(link).replace(/^./, (c) => c.toUpperCase())} ora è folle, sull'albero ${shaftOf(ctx.doc, linkOf(ctx.doc, link)!.shaft)!.name}${motor ? `: non lo muove più il motore ${motor.name}` : ""}`);
  }
  /** scelta di un albero solo per più elementi con lo stesso centro */
  function commonShaft(ids: Iterable<string>, text: string): Node[] {
    const all = [...new Set([...ids].flatMap((id) => shaftOf(ctx.doc, linkOf(ctx.doc, id)?.shaft ?? id) ?? []))], links = all.flatMap((s) => linksOn(ctx.doc, s.id));
    if (all.length < 2 || !links.length || !all.every((s) => coaxialShafts(ctx.doc, all[0]!.at).includes(s))) return [];
    return [ctx.note(text), ctx.choice("Un solo albero", "", [["", "Scegli quale resta"], ...all.map((s): [string, string] => [s.id, shaftText(s)])], (v) => v !== "" && keyTo(links.filter((l) => l.shaft !== v).map((l) => l.id), v))];
  }
  /** nome di un albero: uno già usato non caletta niente */
  const shaftNameField = (s: MShaft) => ctx.textField("Nome dell'albero", s.name, (v) => {
    if (renameShaft(ctx.doc, s.id, v)) return;
    ctx.toast(`L'albero ${v} c'è già. ${coaxialShafts(ctx.doc, s.at).some((x) => x.name.toLowerCase() === v.trim().toLowerCase()) ? "Per far girare insieme gli elementi sceglilo in «Calettato su»" : "Ha un altro centro: per lo stesso comando usa «Comando» nel pannello del motore"}`);
    return false;
  });
  function openShaft(id: string) { ctx.offKinds.delete("shaft"); ctx.look(); ctx.reveal([id]); ctx.setTool("select"); ctx.sel = new Set([id]); ctx.refresh(); }
  /** albero di un elemento che gira: nome, e su che cosa è calettato */
  function shaftFields(link: string, cam = ""): Node[] {
    const l = linkOf(ctx.doc, link)!, s = shaftOf(ctx.doc, l.shaft);
    if (!s) return [];
    const mates = linksOn(ctx.doc, s.id).filter((x) => x !== l), others = coaxialShafts(ctx.doc, s.at).filter((x) => x !== s);
    // una camma e la sua asta, o più camme, possono essere lo stesso corpo: girano insieme senza essere calettate a parte
    const same = [...(cam && !isCamBody(ctx.doc, l) ? [nameOf(link)] : []), ...ctx.doc.cams.filter((c) => c.link === link && c.id !== cam).map((c) => `camma ${c.name}`)];
    return [ctx.h3("Albero"), shaftNameField(s), ...(mates.length || others.length ? [ctx.choice("Calettato su", "", [["", mates.length ? `${s.name}, con ${bodies(mates)}` : same.length ? `Nessun altro: gira con ${listing(same)}` : "Niente: gira da solo"], ...others.map((x): [string, string] => [x.id, shaftText(x)]), ...(mates.length ? [["\n", "Niente: rendi folle"] as [string, string]] : [])], (v) => {
      if (v !== "\n") return v !== "" && keyTo([link], v);
      loosen(link);
    })] : []),
    ...(same.length ? [ctx.note(`Nello stesso corpo c'è ${listing(same)}: girano sempre insieme.`)] : []),
    ...(mates.length ? [ctx.note(`Calettato con ${bodies(mates)}: girano insieme e l'angolo tra loro è bloccato. Si cambia nel pannello dell'albero.`), ctx.button(`Apri l'albero ${s.name}…`, () => openShaft(s.id), "link")] : [])];
  }
  /** pannello di un albero: dove gira, che cosa porta e chi lo muove */
  function shaftPanel(s: MShaft): Node[] {
    const links = linksOn(ctx.doc, s.id), m = motorOn(ctx.doc, s.id), i = shaftInfos(ctx.doc).find((x) => x.id === s.id)!, p = pointOf(ctx.doc, s.at)!;
    const row = (text: string, open: string, more?: HTMLElement) => { const b = ctx.button("Apri", () => { ctx.reveal([open]); ctx.sel = new Set([open]); ctx.refresh(); }); b.setAttribute("aria-label", `Apri: ${text}`); return el("li", {}, el("span", { textContent: text }), ...(more ? [more] : []), b); };
    const free = coaxialShafts(ctx.doc, s.at).filter((x) => x !== s).flatMap((x) => linksOn(ctx.doc, x.id));
    return [ctx.h2(`Albero ${s.name}`), shaftNameField(s), ctx.table([["Moto", isLoose(ctx.doc, s.id) ? (isMoved(ctx.doc, s.id) ? "Folle: lo muove il meccanismo" : "Folle") : motionText(s.id)]]),
      ctx.h3("Collegamenti"), el("ul", { className: "joints" }, row(`Gira sul supporto ${p.name}`, p.id), ...links.map((l) => {
        const loose = links.length > 1 ? ctx.button("Rendi folle", () => ctx.edit(() => loosen(l.id))) : undefined;
        loose?.setAttribute("aria-label", `Rendi folle: ${bodyName(l.id)}`);
        return row(`Porta ${bodyName(l.id)}`, isCamBody(ctx.doc, l) ? ctx.doc.cams.find((c) => c.link === l.id)!.id : l.id, loose);
      }), ...i.belts.map((b) => row(`Porta una ruota di ${b.name}`, b.id)), ...i.rollers.map((b) => row(`Porta un rullo folle di ${b.name}`, b.id))),
      ...(isRoller(ctx.doc, s.id) ? [ctx.note(`È l'albero del rullo, e la trasmissione non lo muove. Se disegni un'asta o una camma dal supporto ${p.name}, o gli dai un motore, il rullo gira con lui. Per eliminarlo togli il centro ${p.name} dalla trasmissione.`)] : []),
      ...keyAngles(s),
      ...(links.length || i.rollers.length ? [] : [ctx.note(`Non porta niente. Un'asta o una camma disegnata dal supporto ${p.name} si caletta qui da sola.`)]),
      ...(free.length ? [ctx.choice("Caletta qui", "", [["", "Scegli un elemento"], ...free.map((l): [string, string] => [l.id, bodyName(l.id)])], (v) => v !== "" && keyTo([v], s.id))] : []),
      ctx.h3("Motore"), ...motorCheck(s.id, m, "Mosso da un motore"), ...(m ? motorFields(m) : []),
      // un albero con i suoi elementi se ne va con loro: qui si toglie solo quello vuoto
      ...(links.length || isRoller(ctx.doc, s.id) ? [] : [el("div", { className: "actions" }, ctx.button(ctx.taking(`Elimina albero ${s.name}`, () => removeItems(ctx.doc, new Set([s.id])), [s.id]), () => ctx.runCommand("delete"), "danger"))])];
  }
  /** nome del motore, e il motore di cui segue il comando */
  function motorLinks(m: MMotor): Node[] {
    const get = () => ctx.doc.motors.find((x) => x.id === m.id)!, lead = leadOf(ctx.doc, m), crew = followers(ctx.doc, m.id), belts = motorMates(ctx.doc, m.id);
    const leads = ctx.doc.motors.filter((x) => !x.belt && !x.follow && x !== m && !linkBar(ctx.doc, x));
    return [ctx.textField("Nome del motore", m.name!, (v) => {
      const used = motorNamed(ctx.doc, v);
      if (used && used.id !== m.id) { ctx.toast(`Il motore ${used.name} c'è già. Per dargli lo stesso comando scegli «Segue ${used.name}» in «Comando»`); return false; }
      get().name = v;
    }), ...(linkBar(ctx.doc, m) || !leads.length ? [] : [ctx.choice("Comando", lead?.id ?? "", [["", "Suo"], ...leads.map((x): [string, string] => [x.id, `Segue ${motorText(x)}`])], (v) => {
      if (v) return toMotor([m.id], v);
      splitMotor(ctx.doc, m.id);
      ctx.toast(`${m.name} non segue più ${lead!.name}: tiene il comando che aveva`);
    })]),
    ...(lead ? [ctx.check(`Gira al contrario di ${lead.name}`, !!m.rev, (v) => ctx.edit(() => { if (!!get().rev !== v) flipShaft(ctx.doc, get()); })), ctx.note(`Ha lo stesso comando di ${lead.name}, ma è un motore a parte con la sua coppia. Se cambi il comando qui, cambia anche ${lead.name}.`)] : []),
    ...(crew.length ? [ctx.note(`${crew.length > 1 ? "Lo seguono" : "Lo segue"} ${listing(crew.map((x) => x.name!))}: il comando vale anche per ${crew.length > 1 ? "loro" : "lui"}.`)] : []),
    ...(belts.length ? [ctx.note(`Trascina ${shaftList(belts)}.`)] : [])];
  }
  /** campi di un motore. Con `whole` si parla solo del comando, senza nome e collegamenti */
  function motorFields(m: MMotor, whole = false): Node[] {
    const get = () => ctx.doc.motors.find((x) => x.id === m.id)!;
    if (m.belt) return whole ? motorFields(rootMotor(ctx.doc, m), true) : drivenFields(m);
    if (motionOf(ctx.doc, m.id)) return ctx.derivedFields(m.id);
    if (!whole) return [...motorLinks(m), ...commandFields(m, get)];
    const g = [m, ...motorMates(ctx.doc, m.id)];
    return [...(g.length > 1 ? [ctx.note(`Muove ${shaftList(g)}.`)] : []), ...commandFields(m, get)];
  }
  /** motori del foglio: quelli che ne seguono un altro in una riga, perché il comando è scritto lì */
  const motorSections = (whole: boolean): Node[] => motorGroups(ctx.doc).flatMap((g) => {
    const m = g.find((x) => ctx.sees(x.id)), lead = m && leadOf(ctx.doc, m);
    if (!m || (whole && motionOf(ctx.doc, m.id))) return [];
    return [ctx.h3(driverName(ctx.doc, g[0]!.id)), ...(lead ? [ctx.note(`Segue ${lead.name}${m.rev ? ", al contrario" : ""}. Muove ${shaftList(g)}.`), ...(ctx.sim ? [] : [ctx.button(`Apri l'albero ${shaftOf(ctx.doc, m.shaft)!.name}…`, () => openShaft(m.shaft!), "link")])] : motorFields(m, whole || g.length > 1))];
  });
  /** moto di un albero mosso da una trasmissione: si cambia dal motore o dai diametri */
  function drivenFields(m: MMotor): Node[] {
    const b = beltOf(ctx.doc, m.belt!)!, r = rootMotor(ctx.doc, m), how = m.law ? `${methodText(m)}, ${show(Math.abs(m.ratio!))} volte il moto del motore` : m.swing ? `avanti e indietro, ${show(m.swing.angle)}°` : turnText(m.rpm);
    return [ctx.note(`Mosso dalla trasmissione ${b.name} con il motore ${r.name}, che è su ${shaftName(r)}: ${how}.`), ctx.button(`Apri la trasmissione ${b.name}…`, () => { ctx.sel = new Set([b.id]); ctx.refresh(); }, "link")];
  }
  /** casella «Mossa da un motore»: un albero trascinato non ne può avere uno suo */
  const motorCheck = (shaft: string | undefined, m: MMotor | undefined, label = "Mossa da un motore"): Node[] => (m?.belt || !shaft ? [] : [ctx.check(label, !!m, (v) => ctx.edit(() => { if (v) ctx.putMotor(shaft); else ctx.dropMotor(shaft); }))]);
  function commandFields(m: MMotor, get: () => MMotor): Node[] {
    const kind = ctx.choice("Moto", m.law ? m.plan?.type ?? "law" : m.swing ? "swing" : "turn", [["turn", "Rotazione continua"], ["swing", "Avanti e indietro"], ...METHODS], (v) => {
      const g = get();
      if (METHODS.some(([k]) => k === v)) return ctx.openAfter(g.id, v, ctx.setMethod(g, v, g.rpm || 30));
      delete g.law; delete g.plan;
      if (v === "swing") g.swing = { angle: 60 * (Math.sign(g.rpm) || 1), program: defaultProgram() }; else { delete g.swing; g.rpm ||= 30; }
    });
    if (m.law && m.plan) return [...ctx.sourceField(m.id), kind, ...ctx.planFields(m.id, get, unitsOf("°", true), `motore ${m.name ?? ""}`)];
    if (m.law) return [...ctx.sourceField(m.id), kind, ...ctx.stepTable(m.id, m.law, "°", () => get().law!, `motore in ${pointOf(ctx.doc, m.pivot)!.name}`)];
    if (m.swing) return [...ctx.sourceField(m.id), kind, ctx.field("Corsa", m.swing.angle, "°", (n) => { get().swing!.angle = n; }, (n) => n !== 0 && Math.abs(n) <= 3600), ...programFields(m.swing.program, () => get().swing!.program)];
    return [...ctx.sourceField(m.id), kind,
      ctx.field("Velocità", Math.abs(m.rpm), "g/min", (n) => { get().rpm = n * (Math.sign(m.rpm) || 1); }, (n) => n > 0 && n <= 100000),
      ctx.choice("Verso", m.rpm < 0 ? "cw" : "ccw", [["ccw", "Antiorario"], ["cw", "Orario"]], (v) => { get().rpm = Math.abs(m.rpm) * (v === "cw" ? -1 : 1); }),
    ];
  }
  const nameOf = (id: string, d = ctx.doc): string => { const l = linkOf(d, id); return l && isCamBody(d, l) ? nameOf(d.cams.find((c) => c.link === id)!.id, d) : l ? ctx.linkTitle(l, d).replace(/^./, (c) => c.toLowerCase()) : cylinderOf(d, id) ? `cilindro ${cylinderOf(d, id)!.name}` : springOf(d, id) ? `${springNoun(springOf(d, id)!)} ${springOf(d, id)!.name}` : torsionOf(d, id) ? `molla ${torsionOf(d, id)!.name}` : beltOf(d, id) ? `trasmissione ${beltOf(d, id)!.name}` : `camma ${camOf(d, id)!.name}`; };
  /** catena del moto in una riga. I giri sono quelli dati per ogni giro ricevuto, con il meno se il verso si inverte */
  const chainText = (steps: ChainStep[]) => steps.map((s) => (s.type === "belt" ? `${s.name} (×${show(s.ratio)})` : s.name)).join(" → ");
  /** chi muove un albero, in una riga */
  const motionText = (shaft: string) => { const s = chainTo(ctx.doc, shaft); return s.length === 1 ? "Senza motore" : s.length === 2 && s[0]!.type === "mech" ? "Lo muove il meccanismo" : chainText(s); };
  /** albero e trasmissioni legati a un elemento: qui si leggono, si cambiano dal loro pannello */
  function linkedShafts(id: string): { text: string; open?: string; label?: string }[] {
    const l = linkOf(ctx.doc, id) ?? (camOf(ctx.doc, id) && !camOf(ctx.doc, id)!.linear ? linkOf(ctx.doc, camOf(ctx.doc, id)!.link) : undefined);
    const kind = (b: MBelt) => (b.module ? "ingranaggi" : "trasmissione");
    return shaftInfos(ctx.doc).filter((s) => l && s.links.includes(l)).flatMap((s) => [{ open: s.id, label: `albero ${s.name}`, text: `Albero ${s.name}${isLoose(ctx.doc, s.id) ? ", folle" : ""}${s.links.length > 1 ? `, con ${bodies(s.links.filter((x) => x !== l))}` : ""}${chainTo(ctx.doc, s.id).length > 2 || s.motor ? `. Moto: ${motionText(s.id)}` : ""}` },
      ...s.belts.map((b) => ({ text: `Albero ${s.name} in ${kind(b)} ${b.name}, con ${listing(b.wheels.filter((w) => w.point !== s.at).map((w) => pointOf(ctx.doc, w.point)!.name))}`, open: b.id, label: `${kind(b)} ${b.name}` }))]);
  }
  /** angolo di un elemento calettato rispetto al primo del suo albero. Una camma lo ha nella fase */
  function keyAngles(s: MShaft): Node[] {
    const [a, ...rest] = linksOn(ctx.doc, s.id).filter((l) => !isCamBody(ctx.doc, l));
    if (!a || !rest.length) return [];
    return [...rest.map((l) => ctx.field(`Angolo di ${bodyName(l.id)}`, linkAngle(ctx.doc, a.id, l.id), "°", (n) => ctx.place(withPose(ctx.doc, { type: "angle", a: a.id, b: l.id }, n), `l'angolo ${show(n)}°`), (n) => Math.abs(n) <= 360, `Angolo di ${bodyName(l.id)}`)),
      ctx.note(`Misurato da ${bodyName(a.id)}, in senso antiorario. È bloccato: trascinando un elemento gira tutto l'albero, e qui se ne cambia uno solo.`)];
  }
  /** alberi di un supporto, ognuno con quello che porta: motore, elementi calettati, ruote */
  function shaftCards(p: MPoint): Node[] {
    const infos = shaftInfos(ctx.doc).filter((s) => s.at === p.id);
    const open = (id: string, label: string) => { const b = ctx.button("Apri", () => (shaftOf(ctx.doc, id) ? openShaft(id) : (ctx.reveal([id]), ctx.sel = new Set([id]), ctx.refresh()))); b.setAttribute("aria-label", `Apri: ${label}`); return b; };
    return infos.flatMap((s) => {
      const item = (text: string, ...more: Node[]) => el("li", {}, el("span", { textContent: text }), ...more);
      const own = s.motor && !s.motor.belt ? s.motor : undefined;
      const drive = own && jointsOf(ctx.doc, p.id).find((x) => x.type === "motor" && x.motor === own.id);
      const rows = [...(own ? [item(`Motore ${motorText(own).split(",")[0]}`, ...(drive ? [ctx.unhook(drive, `motore ${own.name}`)] : []))] : []),
        ...s.links.map((l) => {
          const cam = isCamBody(ctx.doc, l) ? ctx.doc.cams.find((c) => c.link === l.id) : undefined, name = nameOf(l.id).replace(/^./, (c) => c.toUpperCase()), j = jointsOf(ctx.doc, p.id).find((x) => x.type === "hinge" && x.element === l.id);
          const also = j && !cam ? ctx.jointLoss(j) : [];
          return item(also.length ? `${name} (scollegarlo toglie ${listing(also)})` : name, open(cam?.id ?? l.id, bodyName(l.id)), ...(j && !cam ? [ctx.unhook(j, name)] : []));
        }),
        ...[...s.belts, ...s.rollers].map((b) => { const w = b.wheels.find((x) => x.point === p.id && x.shaft === s.id), t = `${w?.idle ? "Rullo folle" : "Ruota"} di ${b.name}${w ? `, Ø ${show(w.d)}` : ""}`; return item(t, open(b.id, `trasmissione ${b.name}`)); })];
      const head = el("h3", { className: "shaft-head" }, el("span", {}, `Albero ${s.name}`, " ", el("i", { textContent: ctx.shaftMotion(s.id) })), open(s.id, `albero ${s.name}`));
      return [head, ...(rows.length ? [el("ul", { className: "joints" }, ...rows)] : [ctx.note("Vuoto: un'asta o una camma disegnata da qui ci va da sola.")])];
    });
  }

  return { nameOf, shaftCards, commonShaft, shaftName, motorFields, linkedShafts, openShaft, onShaft, programFields, shaftFields, motorCheck, shaftText, turnText, commonMotor, motorSections, bodies, motionText, shaftPanel, loosen, keyTo, motorText, coaxial };
}
