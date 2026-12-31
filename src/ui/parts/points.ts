/** Pannello di un punto, collegamenti e scollegamenti. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, show } from "./shared";
import type { Pt } from "../render";
import { listing, openMenu } from "../menu";
import { ICON } from "../commands";
import { turnKeyed } from "../../sim/settle";
import { torsionsAt } from "../../model/torsion";
import { nearestInSlot } from "../../model/slots";
import { lineAngleAt } from "../../model/skeleton";
import { addShaft, isRoller, linksOn, shaftOf, shaftsAt } from "../../model/shafts";
import { ownersOf } from "../../model/layers";
import { disconnect, type Joint, jointsOf, sharedPoints, splitAll } from "../../model/joints";
import { addGroundGuide, addSlide, corePoints, cylindersAt, freePoints, guideOf, heldPoints, isCamBody, linkOf, linksAt, loadOf, type MPoint, newId, pointOf, prune, putInSlot, removeItems, setLoad, slideAt, slotOf, sourceIds, springNoun, springsAt, usedPoints } from "../../model/doc";
import type { Ctx } from "./ctx";

export function pointPanels(ctx: Ctx) {
  /** un punto a telaio è un supporto, uno su guida fissa un corsoio */
  const pointTitle = (p: MPoint) => `${p.kind === "ground" ? "Supporto" : guideOf(ctx.doc, p.id)?.on.type === "ground" ? "Corsoio" : "Punto"} ${p.name}`;
  /** dove si legge una reazione: su un supporto, o in una cerniera tra elementi */
  const hingeName = (id: string) => { const p = pointOf(ctx.doc, id)!; return `${p.kind === "ground" ? "Supporto" : "Cerniera"} ${p.name}`; };
  /** nome di un elemento, diverso da quello degli altri dello stesso tipo. Un nome doppio non collega niente e confonde gli elenchi */
  const nameField = <T extends { id: string; name: string }>(list: T[], x: T) => ctx.textField("Nome", x.name, (v) => {
    const used = list.find((y) => y.id !== x.id && y.name.trim().toLowerCase() === v.trim().toLowerCase());
    if (used) { ctx.toast(`Il nome ${used.name} è già usato: scegline un altro`); return false; }
    list.find((y) => y.id === x.id)!.name = v;
  });
  function pointPanel(p: MPoint): Node[] {
    const get = () => pointOf(ctx.doc, p.id)!, g = guideOf(ctx.doc, p.id);
    // con gli elementi calettati gira tutto l'albero, come trascinando
    const shift = (to: Partial<Pt>) => { const was = structuredClone(ctx.doc); Object.assign(get(), to); turnKeyed(was, ctx.doc, new Set([p.id])); };
    const out: Node[] = [ctx.h2(pointTitle(p)), nameField(ctx.doc.points, p),
      ...(p.locked ? [ctx.table([["X", `${show(p.x)} mm`], ["Y", `${show(p.y)} mm`]])] : [ctx.field("X", p.x, "mm", (n) => shift({ x: n })), ctx.field("Y", p.y, "mm", (n) => shift({ y: n }))])];
    if (p.kind === "ground") out.push(ctx.check("Fisso: non si sposta sul foglio", !!p.locked, (v) => ctx.edit(() => { if (v) get().locked = true; else delete get().locked; }, true)));
    const away = (v: string, label: string): [string, string] => [v, p.kind === "ground" ? ctx.taking(label, () => setKind(p.id, v), [p.id]) : label];
    const kinds: [string, string][] = [away("free", "Mobile"), ["ground", "Cerniera a telaio"], away("guide", "Corsoio su guida fissa")];
    // guide possibili: ogni coppia di punti dei corpi che non contengono questo punto
    const slots: [string, string][] = ctx.doc.links.filter((l) => !l.points.includes(p.id)).flatMap((l) => corePoints(ctx.doc, l).flatMap((a, i, core) => core.slice(i + 1).map((b): [string, string] => [`${l.id}/${a}/${b}`, `Corsoio lungo ${pointOf(ctx.doc, a)!.name}–${pointOf(ctx.doc, b)!.name}`])));
    slots.unshift(...ctx.doc.slots.filter((k) => !linkOf(ctx.doc, k.link)!.points.includes(p.id)).map((k): [string, string] => [`slot:${k.id}`, `Perno nell'asola ${k.name}`]));
    const now = p.kind === "ground" ? "ground" : !g ? "free" : g.on.type === "ground" ? "guide" : g.on.type === "slot" ? `slot:${g.on.slot}` : `${g.on.link}/${g.on.a}/${g.on.b}`;
    if (g?.on.type === "link" && !slots.some(([v]) => v === now)) slots.push([now, `Corsoio lungo ${pointOf(ctx.doc, g.on.a)!.name}–${pointOf(ctx.doc, g.on.b)!.name}`]);
    out.push(ctx.choice("Vincolo", now, [...kinds, ...slots], (v) => {
      // la voce ne nomina solo alcuni: se sono di più si elencano tutti prima
      const lost = p.kind === "ground" && v !== now ? ctx.losses(() => setKind(p.id, v), [p.id]) : [];
      if (lost.length > 3) { askLoss(`Togliendo il supporto ${p.name}`, lost, () => { ctx.meant = true; ctx.edit(() => setKind(p.id, v)); }); return false; }
      setKind(p.id, v);
    }));
    if (g?.on.type === "ground") {
      const on = g.on;
      if (!linksAt(ctx.doc, p.id).length && !ctx.doc.cylinders.some((c) => c.a === p.id || c.b === p.id)) out.push(ctx.note("La guida c'è, ma il corsoio è vuoto: disegna un'asta o un cilindro fino a qui."));
      out.push(ctx.field("Direzione guida", on.angle, "°", (n) => { const x = guideOf(ctx.doc, p.id)!; if (x.on.type === "ground") x.on.angle = n; }));
    }
    if (p.kind !== "ground") out.push(ctx.check("Mostra traiettoria e grafico", p.trace, (v) => ctx.edit(() => { get().trace = v; })));
    out.push(...(p.kind === "ground" ? ctx.shaftCards(p) : []), ...jointList(p.id));
    const own = ctx.doc.motors.filter((x) => x.pivot === p.id);
    if (p.kind === "ground") out.push(ctx.button(shaftsAt(ctx.doc, p.id).length ? "Aggiungi un altro albero" : "Aggiungi un albero", () => ctx.edit(() => { ctx.sel = new Set([addShaft(ctx.doc, p.id, true).id]); ctx.offKinds.delete("shaft"); }), "link"), ...ctx.commonShaft(shaftsAt(ctx.doc, p.id).filter((s) => linksOn(ctx.doc, s.id).length).map((s) => s.id), "Gli elementi incernierati qui girano ognuno per conto suo. Per calettarli scegli un albero solo."));
    // con più alberi i campi del motore stanno nel pannello del suo albero
    if (shaftsAt(ctx.doc, p.id).length === 1) for (const m of own) out.push(ctx.h3(`${m.belt ? "Moto" : "Motore"} di ${ctx.shaftName(m)}`), ...ctx.motorFields(m));
    if (g?.on.type === "ground") {
      const s = slideAt(ctx.doc, p.id);
      out.push(...(s ? [ctx.h3(`Attuatore ${s.name}`), ...ctx.slideFields(s.id)] : []), ...ctx.motionFields({ type: "slide", point: p.id }));
      if (!s) out.splice(-1, 0, ctx.button("Muovi con un attuatore lineare", () => ctx.edit(() => { addSlide(ctx.doc, p.id); }), "link"));
    }
    if (p.kind === "free" && !g && (sourceIds(ctx.doc).length > 1 || ctx.doc.motions.some((m) => m.on.type === "path" && m.on.point === p.id))) out.push(...ctx.motionFields({ type: "path", point: p.id }));
    const l = loadOf(ctx.doc, p.id) ?? { fx: 0, fy: 0, resist: 0, mass: 0 };
    if (p.kind !== "ground") out.push(ctx.h3("Carichi"),
      ctx.field("Forza X", l.fx, "N", (n) => setLoad(ctx.doc, p.id, { fx: n })), ctx.field("Forza Y", l.fy, "N", (n) => setLoad(ctx.doc, p.id, { fy: n })),
      ctx.field("Resistenza", l.resist, "N", (n) => setLoad(ctx.doc, p.id, { resist: n }), (n) => n >= 0), ctx.field("Massa", l.mass, "kg", (n) => setLoad(ctx.doc, p.id, { mass: n }), (n) => n >= 0),
      ctx.note("La resistenza si oppone sempre al moto del punto."));
    if (linksAt(ctx.doc, p.id).length || cylindersAt(ctx.doc, p.id).length) out.push(...ctx.ownFriction(p.id));
    // tolto il punto, un'asta con due soli punti e un cilindro non esistono più: il pulsante lo dice
    const lost = [...ctx.doc.links.filter((x) => x.points.includes(p.id) && x.points.length < 3 && !isCamBody(ctx.doc, x)).map((x) => ctx.linkTitle(x).replace(/^./, (c) => c.toLowerCase())), ...ctx.doc.cylinders.filter((c) => c.a === p.id || c.b === p.id).map((c) => `cilindro ${c.name}`), ...springsAt(ctx.doc, p.id).map((r) => `${springNoun(r)} ${r.name}`), ...torsionsAt(ctx.doc, p.id).map((t) => `molla ${t.name}`), ...ctx.doc.cams.filter((c) => c.point === p.id || c.pivot === p.id).map((c) => `camma ${c.name}`), ...ctx.doc.motors.filter((m) => m.pivot === p.id && !m.belt).map((m) => `motore ${m.name}`)];
    out.push(el("div", { className: "actions" },
      ctx.button(`Elimina ${pointTitle(p).split(" ")[0]!.toLowerCase()}${lost.length === 1 ? ` e ${lost[0]}` : lost.length ? ` e ${lost.length} elementi collegati` : ""}`, () => {
        const drop = () => removeItems(ctx.doc, new Set([p.id])), all = ctx.losses(drop, [p.id, ...ctx.doc.guides.filter((x) => x.point === p.id).map((x) => x.id)]), go = () => { ctx.meant = true; ctx.edit(drop); };
        if (lost.length > 1) askLoss(`Eliminando ${pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, all, go); else ctx.edit(drop);
      }, "danger")));
    return out;
  }
  /** collegamenti dell'elemento scelto, ognuno con il pulsante per toglierlo. Le misure non cambiano, quindi vale anche per gli elementi vincolati */
  function jointList(id: string): Node[] {
    const list = jointsOf(ctx.doc, id), hold = (at: string) => {
      const g = guideOf(ctx.doc, at), on = g?.on;
      return pointOf(ctx.doc, at)!.kind === "ground" ? "a telaio" : !on ? "" : on.type === "ground" ? "su guida fissa" : on.type === "slot" ? `nell'asola ${slotOf(ctx.doc, on.slot)!.name}` : `lungo ${ctx.nameOf(on.link)}`;
    };
    const cams = ctx.doc.cams.filter((c) => c.pivot === id || c.point === id || c.link === id || (linkOf(ctx.doc, id)?.points.includes(c.point) && !isCamBody(ctx.doc, linkOf(ctx.doc, id)!)));
    // su un supporto alberi ed elementi sono già divisi negli elenchi degli alberi
    const onFrame = pointOf(ctx.doc, id)?.kind === "ground", links = ctx.linkedShafts(id), gone = new Set(onFrame ? linksOnPoint(id) : []);
    if (!list.length && !cams.length && !links.length) return [];
    const rows = list.filter((j) => !(onFrame && (j.type === "motor" || (j.type === "hinge" && gone.has(j.element))))).map((j) => {
      const name = pointOf(ctx.doc, j.at)!.name, here = j.at === id;
      const text = j.type === "motor" ? `Motore ${ctx.doc.motors.find((m) => m.id === j.motor)!.name} su ${ctx.shaftName(ctx.doc.motors.find((m) => m.id === j.motor)!)}` : j.type === "hold" ? (here ? hold(j.at).replace(/^./, (c) => c.toUpperCase()) : `${name} scorre ${hold(j.at)}`)
        : here ? ctx.nameOf(j.element).replace(/^./, (c) => c.toUpperCase()) : `${name}: ${[hold(j.at), j.others.length ? `con ${j.others.map((x) => ctx.nameOf(x)).join(", ")}` : ""].filter(Boolean).join(", ")}`;
      const also = jointLoss(j), b = unhook(j, text, `${name} non è più ${hold(j.at)}`, here);
      const row = el("li", {}, el("span", { textContent: also.length ? `${text} (toglie ${listing(also)})` : text }), b), show = (on: boolean) => () => { ctx.spot = on ? j : null; ctx.render(); };
      row.onmouseenter = show(true); row.onmouseleave = show(false);
      b.onfocus = show(true); b.onblur = show(false);
      return row;
    });
    // la camma non si scollega da qui: la riga la apre
    for (const c of cams) if (!(onFrame && gone.has(c.link))) {
      const text = `Camma ${c.name}: ${c.link === id || c.pivot === id ? "muove" : "mosso in"} ${pointOf(ctx.doc, c.point)!.name}`, b = ctx.button("Apri", () => { ctx.sel = new Set([c.id]); ctx.refresh(); });
      b.setAttribute("aria-label", `Apri: camma ${c.name}`);
      rows.push(el("li", {}, el("span", { textContent: text }), b));
    }
    for (const { text, open, label } of links) {
      const b = open ? ctx.button("Apri", () => { if (shaftOf(ctx.doc, open)) ctx.openShaft(open); else { ctx.sel = new Set([open]); ctx.refresh(); } }) : null;
      b?.setAttribute("aria-label", `Apri: ${label}`);
      rows.push(el("li", {}, el("span", { textContent: text }), ...(b ? [b] : [])));
    }
    return rows.length ? [ctx.h3("Collegamenti"), el("ul", { className: "joints" }, ...rows)] : [];
  }
  const linksOnPoint = (p: string) => ctx.doc.links.filter((l) => shaftOf(ctx.doc, l.shaft)?.at === p).map((l) => l.id);
  const jointLoss = (j: Joint) => ctx.losses(() => { disconnect(ctx.doc, j); }, j.type === "motor" ? [j.motor] : [j.at, ...ctx.doc.guides.filter((g) => g.point === j.at).map((g) => g.id)]);
  /** pulsante che toglie un collegamento e dice che cosa è successo */
  function unhook(j: Joint, text: string, off = "", here = true): HTMLButtonElement {
    const b = ctx.button(j.type === "hinge" ? "Scollega" : "Togli", () => {
      const what = j.type === "motor" ? "Motore tolto" : j.type === "hold" ? off : `${ctx.nameOf(j.element).replace(/^./, (c) => c.toUpperCase())}: scollegato il punto ${pointOf(ctx.doc, j.at)!.name}`;
      const had = ctx.doc.cams.map((c) => c.name);
      ctx.edit(() => { const free = disconnect(ctx.doc, j); if (here && free) ctx.sel = new Set([free]); }, true);
      ctx.toast(`${j.type === "hinge" ? `${what}. Resta dov'è finché non lo trascini` : what}${lostCams(had)}`);
    });
    b.setAttribute("aria-label", `${b.textContent}: ${text}`);
    return b;
  }
  /** quali delle camme di prima non ci sono più, da aggiungere a un messaggio */
  function lostCams(had: string[]): string {
    const gone = had.filter((n) => !ctx.doc.cams.some((c) => c.name === n));
    return !gone.length ? "" : gone.length > 1 ? `. Eliminate anche le camme ${gone.join(", ")}` : `. Eliminata anche la camma ${gone[0]}`;
  }
  /** Canc: da un punto toglie prima la cerniera a telaio o la guida, poi separa le aste che unisce; alla fine elimina */
  function removeSelection() {
    const axles = [...ctx.sel].flatMap((id) => shaftOf(ctx.doc, id) ?? []), full = axles.find((s) => linksOn(ctx.doc, s.id).length);
    const roller = axles.find((s) => isRoller(ctx.doc, s.id));
    if (roller && axles.length === ctx.sel.size) { ctx.toast(`L'albero ${roller.name} porta il rullo di una trasmissione: togli il centro ${pointOf(ctx.doc, roller.at)!.name} dalla trasmissione`); return; }
    if (full && axles.length === ctx.sel.size) { ctx.toast(`L'albero ${full.name} porta ${ctx.onShaft(full.id)}: elimina prima questi elementi, o rendili folli`); return; }
    const held = heldPoints(ctx.doc, ctx.sel);
    if (!held.length) {
      // un punto che serve anche a un elemento nascosto resta: eliminarlo toglierebbe pure quello
      const used = usedPoints(ctx.doc);
      if (ctx.seen && [...ctx.sel].some((id) => !used.has(id))) { const ids = new Set([...ctx.sel].filter((id) => !used.has(id) || ownersOf(ctx.doc, id).every((e) => ctx.sees(e.id)))); ctx.edit(() => removeItems(ctx.doc, ids)); return; }
      const shared = sharedPoints(ctx.doc, ctx.sel), many = shared.length > 1;
      if (!shared.length) { ctx.edit(() => removeItems(ctx.doc, ctx.sel)); return; }
      ctx.edit(() => { for (const id of shared) splitAll(ctx.doc, id); }, true);
      ctx.toast(`${many ? "Separati gli elementi uniti nei punti scelti" : `Separati gli elementi uniti in ${pointOf(ctx.doc, shared[0]!)!.name}`}. Premi ancora Canc per eliminare ${many ? "i punti" : "il punto"}`);
      return;
    }
    const still = held.find((p) => p.locked);
    if (still) { ctx.toast(`La cerniera ${still.name} ha il vincolo Fisso: toglilo prima dal suo pannello`); return; }
    const [p] = held;
    // quello che va via si elenca prima: un secondo Canc conferma
    const free = () => freePoints(ctx.doc, new Set(held.map((x) => x.id))), lost = ctx.losses(free, [...ctx.sel, ...ctx.doc.guides.filter((g) => ctx.sel.has(g.point)).map((g) => g.id)]), key = [...ctx.sel].join();
    if (lost.length && ctx.asked !== key) {
      askLoss(held.length > 1 ? "Togliendo i vincoli dai punti scelti" : p!.kind === "ground" ? `Togliendo il supporto ${p!.name}` : `Togliendo la guida di ${p!.name}`, lost, removeSelection, "Canc");
      ctx.asked = key;
      return;
    }
    const what = held.length > 1 ? "Tolti i vincoli dai punti scelti" : p!.kind === "ground" ? `Tolta la cerniera a telaio da ${p!.name}` : `${p!.name} non scorre più sulla guida`;
    const cams = ctx.doc.cams.map((c) => c.name);
    ctx.meant = lost.length > 0;
    ctx.edit(free);
    const also = lost.length ? "" : lostCams(cams);
    if (!held.some((x) => pointOf(ctx.doc, x.id))) { ctx.toast(what + also); return; }
    ctx.toast(`${what}${also}. Premi ancora Canc per eliminare ${held.length > 1 ? "i punti" : "il punto"}`);
  }
  /** elenca tutto quello che va via, accanto al punto scelto; `go` lo toglie */
  function askLoss(title: string, lost: string[], go: () => void, key?: string) {
    const p = ctx.doc.points.find((x) => ctx.sel.has(x.id)), box = ctx.canvas.getBoundingClientRect(), at = p ? { x: box.left + ctx.view.x + p.x * ctx.view.k, y: box.top + ctx.view.y - p.y * ctx.view.k } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    openMenu(at.x + 16, at.y + 16, `${title} ${lost.length > 1 ? "vanno" : "va"} via anche: ${lost.join(", ")}`, [[{ label: "Togli tutto", icon: ICON.delete, ...(key ? { key } : {}), danger: true, run: () => { ctx.asked = [...ctx.sel].join(); go(); } }, { label: "Lascia com'è", run: () => { ctx.asked = ""; } }]]);
  }
  function setKind(id: string, v: string) {
    const p = pointOf(ctx.doc, id)!;
    ctx.doc.guides = ctx.doc.guides.filter((g) => g.point !== id);
    p.kind = v === "ground" ? "ground" : "free";
    if (p.kind !== "ground") delete p.locked;
    if (v.startsWith("slot:")) {
      const k = slotOf(ctx.doc, v.slice(5))!;
      putInSlot(ctx.doc, id, k.id);
      Object.assign(p, nearestInSlot(ctx.pathOfSlot(k), p));
    }
    // su una linea dello scheletro la guida ne prende la direzione
    if (v === "guide") addGroundGuide(ctx.doc, id, (ctx.doc.skeleton && !ctx.doc.skeletonOff && lineAngleAt(ctx.doc.skeleton, pointOf(ctx.doc, id)!)) || 0);
    if (v.includes("/")) { const [link, a, b] = v.split("/") as [string, string, string]; ctx.doc.guides.push({ id: newId(ctx.doc, "g"), point: id, on: { type: "link", link, a, b } }); }
    prune(ctx.doc);
  }

  return { unhook, jointLoss, nameField, jointList, hingeName, pointPanel, pointTitle, setKind, removeSelection, askLoss };
}
