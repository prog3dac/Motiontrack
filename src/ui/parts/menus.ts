/** Menu del tasto destro. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import type { Hit } from "./shared";
import type { Pt } from "../render";
import { listing, type MenuGroups, type MenuItem, openMenu } from "../menu";
import { pinCard } from "../hover";
import { canRun, ICON, keyLabel } from "../commands";
import { isDefined } from "../../sim/sketch";
import { camMotion } from "../../sim/cam";
import { TORSION_KEYS, torsionOf, torsionPairs } from "../../model/torsion";
import { addShaft, coaxialShafts, isRoller, joinShaft, linksOn, motorOn, shaftOf, shaftsAt } from "../../model/shafts";
import { ownersOf } from "../../model/layers";
import { sharedPoints, splitAll } from "../../model/joints";
import { addPoint, cylinderOf, freePoints, guideOf, heldPoints, isCamBody, linkOf, type MPoint, type MShaft, pointOf, removeItems, slideAt, slotOf, SPRING_KEYS, springNoun, springOf, targetName } from "../../model/doc";
import type { Ctx } from "./ctx";

export function contextMenus(ctx: Ctx) {
  // --- tasto destro ---------------------------------------------------------------------------
  /** che cos'altro sparirebbe con questa modifica, oltre a `named`: si prova su una copia */
  function losses(fn: () => void, named: Iterable<string> = []): string[] {
    const was = ctx.doc, skip = new Set(named);
    let next = was;
    ctx.doc = structuredClone(was);
    try { fn(); next = ctx.doc; } finally { ctx.doc = was; }
    const gone = <T extends { id: string }>(a: T[], b: T[], name: (x: T) => string) => a.filter((x) => !skip.has(x.id) && !b.some((y) => y.id === x.id)).map(name);
    return [...gone(was.links.filter((l) => !isCamBody(was, l)), next.links, (l) => ctx.nameOf(l.id)), ...gone(was.cylinders, next.cylinders, (c) => `${c.axis ? "attuatore" : "cilindro"} ${c.name}`),
      ...gone(was.springs, next.springs, (r) => `${springNoun(r)} ${r.name}`), ...gone(was.torsions, next.torsions, (t) => `molla ${t.name}`), ...gone(was.cams, next.cams, (c) => `camma ${c.name}`), ...gone(was.slots, next.slots, (k) => `asola ${k.name}`), ...gone(was.belts, next.belts, (b) => `trasmissione ${b.name}`), ...gone(was.motors.filter((m) => !m.belt), next.motors, (m) => `motore ${m.name ?? ""}`), ...gone(was.shafts.filter((s) => s.keep), next.shafts, (s) => `albero ${s.name}`),
      ...ctx.lostWheels(was, next).map(({ b, w }) => `centro ${pointOf(was, w.point)!.name} di ${b.name}`),
      ...gone(was.slides, next.slides, (s) => `attuatore ${s.name}`), ...gone(was.motions, next.motions, (m) => `movimento voluto di ${targetName(was, m.on)}`),
      ...gone(was.guides.filter((g) => !skip.has(g.point) && pointOf(next, g.point)), next.guides, (g) => `guida di ${pointOf(was, g.point)!.name}`)];
  }
  /** voce che porta via qualcosa: il nome lo dice prima */
  const taking = (label: string, fn: () => void, named: Iterable<string>) => { const l = losses(fn, named); return l.length ? `${label} (toglie ${listing(l)})` : label; };
  const cmdItem = (id: string, more: Partial<MenuItem> = {}): MenuItem | false => {
    const c = ctx.commands.find((x) => x.id === id)!;
    return canRun(c, undefined) && { label: c.label, icon: c.icon, ...(c.keys ? { key: keyLabel(c.keys[0]!) } : {}), ...(c.danger ? { danger: true } : {}), run: c.run, ...more };
  };
  /** icone 20×20 degli elementi che si aggiungono dal menu */
  const ADD = { link: `<path d="M5 15 L15 5"/><circle cx="3.8" cy="16.2" r="1.8"/><circle cx="16.2" cy="3.8" r="1.8"/>`, cylinder: `<path d="M2 18 L4 16M3 13 L9 7 L13 11 L7 17 Z M11 9 L17 3"/><circle cx="17.5" cy="2.5" r="1.3"/>`,
    spring: `<path d="M2 16 L5 13 L4 9 L10 13 L7 6 L13 10 L11 4 L15 6 L18 3"/>`,
    damper: `<path d="M2 17 L5 14M7.5 16.5 L3.5 12 L9 7 L13 11.5 Z M7 10 L10 13.3 M8.5 11.6 L18 3"/>`,
    torsion: `<path d="M17.5 14 H10 a4.5 4.5 0 1 1 4.5 -4.5 a3 3 0 1 1 -3 -3 L17.5 3"/>`,
    ground: `<circle cx="10" cy="5" r="2.2"/><path d="M9 7 L5.5 14 H14.5 L11 7M3.5 14 H16.5M6 14l-2 3M10 14l-2 3M14 14l-2 3"/>`, guide: `<rect x="5" y="5" width="10" height="6"/><circle cx="10" cy="8" r="1.4"/><path d="M2.5 13 H17.5M6 13l-2 3M10 13l-2 3M14 13l-2 3"/>`, point: `<circle cx="10" cy="10" r="2.5"/><path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3"/>` };
  /** «Asta da qui»: il primo estremo è dove si è aperto il menu, il secondo si sceglie con un clic */
  const fromHere = (t: "link" | "cylinder" | "spring" | "damper", h: Hit, w: Pt, e: MouseEvent): MenuItem => ({ label: `${t === "link" ? "Asta" : t === "cylinder" ? "Cilindro" : t === "damper" ? "Smorzatore" : "Molla"} da ${h?.type === "point" ? h.p.name : "qui"}`, icon: ADD[t], run: () => {
    ctx.setTool(t); if (ctx.rail !== "draw") { ctx.rail = "draw"; ctx.renderPalette(); }
    ctx.begin(h, w, e); ctx.refresh();
  } });
  /** un albero da scegliere in un menu: indicandolo si evidenzia sul foglio */
  const shaftItem = (s: MShaft, run: () => void, off?: string | false): MenuItem => ({ label: `${s.name}, ${linksOn(ctx.doc, s.id).length ? `con ${ctx.onShaft(s.id)}` : "vuoto"}`, off, run, show: (on) => { ctx.lit = on ? s.id : null; ctx.render(); } });
  const motorItem = (shaft: string, label = "Motore"): MenuItem => { const m = motorOn(ctx.doc, shaft); return m?.belt ? { label, checked: false, off: ctx.drivenWhy(m), run: () => {} } : { checked: !!m, run: () => ctx.edit(() => ctx.toggleMotor(shaft)), label: taking(label, () => ctx.toggleMotor(shaft), m ? [m.id] : []) }; };
  /** calettare su un altro albero con lo stesso centro, o rendere folle */
  const shaftItems = (link: string): MenuItem[] => {
    const s = shaftOf(ctx.doc, linkOf(ctx.doc, link)?.shaft);
    if (!s) return [];
    return [...coaxialShafts(ctx.doc, s.at).filter((x) => x !== s).slice(0, 4).map((x): MenuItem => ({ label: taking(`Caletta su ${x.name}, ${linksOn(ctx.doc, x.id).length ? `con ${ctx.onShaft(x.id)}` : "vuoto"}`, () => joinShaft(ctx.doc, link, x.id), []), run: () => ctx.edit(() => ctx.keyTo([link], x.id)) })),
      ...(linksOn(ctx.doc, s.id).length > 1 ? [{ label: `Rendi folle su ${s.name}`, run: () => ctx.edit(() => ctx.loosen(link)) }] : []), { label: `Apri albero ${s.name}`, run: () => ctx.openShaft(s.id) }];
  };

  function pointMenu(p: MPoint, w: Pt, e: MouseEvent): MenuGroups {
    const id = p.id, on = guideOf(ctx.doc, id)?.on, still = !!p.locked && "Prima togli «Fisso»";
    const kindNow = p.kind === "ground" ? "ground" : on ? "rail" : "free", rail0 = on ? "" : ctx.railUnder(p);
    const slotName = on?.type === "slot" ? on.slot : rail0.startsWith("slot:") ? rail0.slice(5) : "", [, a, b] = on?.type === "link" ? ["", on.a, on.b] : rail0.split("/");
    const railName = slotName ? `Perno nell'asola ${slotOf(ctx.doc, slotName)!.name}` : a && b ? `Corsoio lungo ${pointOf(ctx.doc, a)!.name}–${pointOf(ctx.doc, b)!.name}` : "Corsoio su guida fissa";
    const kind = (k: "free" | "ground" | "rail", label: string): MenuItem => {
      const set = () => ctx.setKind(id, k === "rail" ? rail0 : k), now = k === kindNow;
      return { label: now ? label : taking(label, set, [id, ...ctx.doc.guides.filter((g) => g.point === id).map((g) => g.id)]), radio: true, checked: now, off: !now && still, run: () => { if (!now) listed(`Togliendo il vincolo da ${p.name}`, set); } };
    };
    // la voce ne nomina solo alcuni: se sono di più si elencano tutti prima
    const listed = (title: string, fn: () => void) => { const lost = losses(fn, [id, ...ctx.doc.guides.filter((g) => g.point === id).map((g) => g.id)]); if (lost.length > 3) ctx.askLoss(title, lost, () => { ctx.meant = true; ctx.edit(fn); }); else ctx.edit(fn); };
    const shafts = p.kind === "ground" ? shaftsAt(ctx.doc, id) : [], shared = sharedPoints(ctx.doc, new Set([id])).length > 0, slide = slideAt(ctx.doc, id);
    const seenAll = !ctx.seen || ownersOf(ctx.doc, id).every((o) => ctx.sees(o.id)), drop = () => removeItems(ctx.doc, new Set([id]));
    return [
      [fromHere("link", { type: "point", p }, w, e), fromHere("cylinder", { type: "point", p }, w, e), fromHere("spring", { type: "point", p }, w, e), fromHere("damper", { type: "point", p }, w, e),
        torsionPairs(ctx.doc, id).length > 0 && { label: "Molla di torsione", icon: ADD.torsion, run: () => ctx.placeTorsion({ type: "point", p }, e) }],
      [kind("free", "Mobile"), kind("ground", "Cerniera a telaio"), kind("rail", railName)],
      [...shafts.map((s) => motorItem(s.id, shafts.length > 1 ? `Motore su ${ctx.onShaft(s.id)}` : "Motore")),
        ...(p.kind === "ground" && !shafts.length ? [{ label: "Motore", checked: false, run: () => ctx.edit(() => { const s = addShaft(ctx.doc, id); ctx.putMotor(s.id); ctx.sel = new Set([s.id]); }) }] : []),
        ...shafts.map((s) => ({ label: `Apri albero ${s.name}`, run: () => ctx.openShaft(s.id) })),
        on?.type === "ground" && { label: "Attuatore lineare", checked: !!slide, run: () => ctx.toggleSlide(id) },
        p.kind === "ground" && { label: "Fisso: non si sposta sul foglio", checked: !!p.locked, run: () => ctx.edit(() => { const q = pointOf(ctx.doc, id)!; if (q.locked) delete q.locked; else q.locked = true; }, true) },
        p.kind !== "ground" && { label: "Mostra traiettoria e grafico", checked: p.trace, run: () => ctx.edit(() => { const q = pointOf(ctx.doc, id)!; q.trace = !q.trace; }) }],
      [shared && { label: taking("Separa gli elementi uniti qui", () => splitAll(ctx.doc, id), [id]), icon: ICON.split, run: () => { ctx.edit(() => splitAll(ctx.doc, id), true); ctx.toast(`Separati gli elementi uniti in ${p.name}. Restano dove sono finché non li trascini`); } },
        { label: taking(`Elimina ${ctx.pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, drop, [id, ...ctx.doc.guides.filter((g) => g.point === id).map((g) => g.id)]), icon: ICON.delete, danger: true, off: still || (!seenAll && "Serve anche a un elemento nascosto"), run: () => listed(`Eliminando ${ctx.pointTitle(p).replace(/^./, (c) => c.toLowerCase())}`, drop) }],
    ];
  }
  /** aste, cilindri, asole e camme: `under` sono le aste coperte da quello su cui si è fatto clic. Senza `w`, dalla gerarchia, mancano le voci legate a un posto del foglio */
  function itemMenu(h: Exclude<Hit, null | { type: "point" }>, id: string, w: Pt | null, e: MouseEvent): MenuGroups {
    const l = h.type === "link" ? h.l : null;
    const under = w ? ctx.hitLinks(w).filter((x) => x.id !== id).slice(0, 4) : [];
    const host = h.type === "slot" ? h.s.link : l?.id, full = !!host && isDefined(ctx.doc, host);
    return [
      [cmdItem("element", { label: "Apri nell'Editor" }), l && w && fromHere("link", h, w, e), l && w && fromHere("cylinder", h, w, e), l && w && fromHere("spring", h, w, e), l && w && fromHere("damper", h, w, e),
        l && w && { label: "Aggiungi un punto qui", icon: ADD.point, off: full && "L'elemento è vincolato del tutto: aggiungi il punto nell'Editor", run: () => ctx.edit(() => { ctx.sel = new Set([ctx.addOnLink(linkOf(ctx.doc, l.id)!, w, e).id]); }) }],
      [!!l?.shaft && motorItem(l.shaft), h.type === "cam" && !h.k.linear && motorItem(linkOf(ctx.doc, h.k.link)!.shaft!),
        h.type === "cam" && (h.k.base !== undefined || (camMotion(ctx.doc, h.k)?.base ?? 0) > 0) && { label: `Blocca ${h.k.linear ? "l'altezza" : "il raggio"} base`, checked: h.k.base !== undefined, run: () => ctx.lockBase(id, h.k.base === undefined) }, ...(l ? shaftItems(l.id) : h.type === "cam" && !h.k.linear ? shaftItems(h.k.link) : []),
        h.type === "spring" && { label: "Blocca tutti i dati", checked: SPRING_KEYS[h.r.type].every((k) => h.r.locks.includes(k)), run: () => ctx.edit(() => { const x = springOf(ctx.doc, id)!, keys = SPRING_KEYS[x.type]; x.locks = keys.every((k) => x.locks.includes(k)) ? [] : [...keys]; }) },
        h.type === "torsion" && { label: "Blocca tutti i dati", checked: TORSION_KEYS.every((k) => h.t.locks.includes(k)), run: () => ctx.edit(() => { const x = torsionOf(ctx.doc, id)!; x.locks = TORSION_KEYS.every((k) => x.locks.includes(k)) ? [] : [...TORSION_KEYS]; }) },
        h.type === "torsion" && { label: "Inverti il verso", run: () => ctx.edit(() => { const x = torsionOf(ctx.doc, id)!; x.dir = x.dir === 1 ? -1 : 1; }) },
        h.type === "cylinder" && { label: "Blocca tutte le misure", checked: ctx.cylinderLocked(cylinderOf(ctx.doc, id)!), run: () => ctx.edit(() => { const y = cylinderOf(ctx.doc, id)!; ctx.lockCylinder(y, !ctx.cylinderLocked(y)); }) },
        h.type === "cylinder" && { label: "Inverti attacchi", run: () => ctx.edit(() => { const g = cylinderOf(ctx.doc, id)!; [g.a, g.b] = [g.b, g.a]; }) }],
      under.map((x) => ({ label: `Scegli ${ctx.nameOf(x.id)}, che sta sotto`, run: () => { ctx.sel = new Set([x.id]); ctx.refresh(); } })),
      [h.type === "belt" && { label: h.b.module ? "Aggiungi una ruota" : "Aggiungi un centro", run: () => { const { b } = h; ctx.setTool(b.module ? "gear" : "belt"); ctx.growing = b.id; ctx.refresh(); } }],
      [h.type !== "slot" && h.type !== "belt" && h.type !== "spring" && h.type !== "torsion" && cmdItem("duplicate"),
        cmdItem("delete", { label: taking(`Elimina ${h.type === "slot" ? `asola ${h.s.name}` : ctx.nameOf(id)}`, () => removeItems(ctx.doc, new Set([id])), [id]), off: h.type === "slot" && full && "L'elemento è vincolato del tutto: togli l'asola nell'Editor" })],
    ];
  }
  /** albero, dalla sua riga nella gerarchia: con i suoi elementi non si elimina */
  function shaftMenu(s: MShaft): MenuGroups {
    const links = linksOn(ctx.doc, s.id), off = isRoller(ctx.doc, s.id) ? "Porta il rullo di una trasmissione: togli il suo centro dalla trasmissione" : links.length > 0 && `Porta ${ctx.onShaft(s.id)}: elimina prima questi elementi, o rendili folli`;
    return [[motorItem(s.id)], [cmdItem("delete", { label: off ? `Elimina albero ${s.name}` : taking(`Elimina albero ${s.name}`, () => removeItems(ctx.doc, new Set([s.id])), [s.id]), off })]];
  }
  function selectionMenu(): MenuGroups {
    // Canc procede un passo alla volta: la voce dice quale sarà il prossimo
    const next = heldPoints(ctx.doc, ctx.sel).length ? "Togli telai e guide dai punti scelti" : sharedPoints(ctx.doc, ctx.sel).length ? "Separa gli elementi uniti nei punti scelti" : "";
    const drop = () => removeItems(ctx.doc, ctx.sel);
    return [[cmdItem("join", { label: "Unisci in un corpo rigido" }), cmdItem("duplicate")], [cmdItem("rotate", { label: "Ruota di 90°" }), cmdItem("mirror-h"), cmdItem("mirror-v")],
      [{ label: "Sposta in un livello nuovo", run: ctx.moveToNewLayer }],
      [cmdItem("delete", { label: next ? taking(next, () => (heldPoints(ctx.doc, ctx.sel).length ? freePoints(ctx.doc, new Set(heldPoints(ctx.doc, ctx.sel).map((p) => p.id))) : sharedPoints(ctx.doc, ctx.sel).forEach((x) => splitAll(ctx.doc, x))), [...ctx.doc.guides.filter((g) => ctx.sel.has(g.point)).map((g) => g.id)]) : taking("Elimina la selezione", drop, ctx.sel) })]];
  }
  const viewItem: MenuItem = { label: "Adatta la vista", icon: ICON.fit, key: "F", run: ctx.fit };
  function sheetMenu(w: Pt, e: MouseEvent): MenuGroups {
    return [[fromHere("link", null, w, e), fromHere("cylinder", null, w, e), fromHere("spring", null, w, e), fromHere("damper", null, w, e),
      { label: "Supporto a telaio qui", icon: ADD.ground, run: () => ctx.edit(() => { const s = ctx.snapPt(w, e); ctx.sel = new Set([addPoint(ctx.doc, s.x, s.y, "ground").id]); }) },
      { label: "Corsoio su guida qui", icon: ADD.guide, run: () => ctx.edit(() => { const s = ctx.snapPt(w, e), p = addPoint(ctx.doc, s.x, s.y); ctx.setKind(p.id, "guide"); ctx.sel = new Set([p.id]); }) }],
    [cmdItem("undo"), cmdItem("redo")], [cmdItem("select-all"), viewItem], [{ label: "Simula", off: !ctx.cycle && "Il meccanismo non è ancora simulabile", run: () => ctx.setMode(true) }]];
  }
  const simMenu = (): MenuGroups => [[{ label: ctx.playing ? "Pausa" : "Avvia", key: "Spazio", run: () => ctx.runCommand("play") }, { label: "Riparti dall'inizio", run: () => ctx.runCommand("restart") }], [viewItem], [{ label: "Torna a Disegna", run: () => ctx.setMode(false) }]];
  function menuAt(e: MouseEvent, touch: boolean) {
    clearTimeout(ctx.press);
    // a metà di un trascinamento il menu non si apre; tenendo premuto col dito sì, se non si è mosso niente
    if (touch ? ctx.touches.size > 1 || (!ctx.sim && ctx.tool !== "select") || (ctx.drag?.kind === "move" && ctx.drag.moved) : ctx.held || ctx.drag) return;
    ctx.drag = null; ctx.marquee = null;
    // con il dito il riquadro del mouse non c'è: si apre dal menu
    const told = (id: string | null): MenuGroups => (touch && id ? [[{ label: "Informazioni", run: () => pinCard(e.clientX, e.clientY, () => ctx.about(id)) }]] : []);
    if (ctx.sim) { const id = ctx.hitId(ctx.hit(ctx.toWorld(e))); ctx.refresh(); openMenu(e.clientX, e.clientY, "Simulazione", [...told(id), ...simMenu()]); return; }
    // come Esc: prima si interrompe quello che si stava facendo
    if (ctx.pick) { ctx.pick = null; ctx.refresh(); return; }
    if (ctx.pending) { ctx.pending = null; ctx.caught = null; ctx.render(); return; }
    if (ctx.tool !== "select") ctx.setTool("select");
    const w = ctx.toWorld(e), h = ctx.hit(w), id = ctx.hitId(h) ?? "";
    const all = ctx.selPoints(), many = !!id && ctx.sel.size > 1 && (ctx.sel.has(id) || [...ctx.selPoints([id])].every((i) => all.has(i)));
    if (!many) ctx.sel = new Set(id ? [id] : []);
    ctx.refresh();
    const name = !h ? "Foglio" : many ? `${ctx.sel.size} elementi selezionati` : h.type === "point" ? ctx.pointTitle(h.p) : h.type === "slot" ? `Asola ${h.s.name}` : ctx.nameOf(id).replace(/^./, (c) => c.toUpperCase());
    openMenu(e.clientX, e.clientY, name, !h ? sheetMenu(w, e) : many ? selectionMenu() : [...told(id), ...(h.type === "point" ? pointMenu(h.p, w, e) : itemMenu(h, id, w, e))]);
  }

  return { taking, losses, selectionMenu, shaftMenu, pointMenu, itemMenu, shaftItem, menuAt };
}
