/** Che cosa fanno gli strumenti sul foglio: motori, supporti, corsoi, aste, asole. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, type Hit } from "./shared";
import type { Pt } from "../render";
import { openMenu } from "../menu";
import { basePair } from "../../sim/system";
import { computeCycle } from "../../sim/cycle";
import { analyse } from "../../sim/analysis";
import { nearestInSlot } from "../../model/slots";
import { addShaft, coaxialShafts, isRoller, linksOn, motorOn, shaftOf, shaftsAt } from "../../model/shafts";
import { refuse } from "../../model/rules";
import { nextMotorName } from "../../model/motors";
import { addCylinder, addLink, addPoint, addSlide, addSlot, addSpring, corePoints, cylinderOf, defaultSteps, dist, fitSpring, guideOf, linkOf, linksAt, type MLink, type MMotor, type MPoint, type MShaft, newId, pointOf, prune, putInSlot, retagCylinder, slideAt, slotOf, tuneSprings } from "../../model/doc";
import { beltOf } from "../../model/belts";
import type { Ctx } from "./ctx";

export function createTools(ctx: Ctx) {
  // --- azioni degli strumenti --------------------------------------------------------------
  const drivenWhy = (m: MMotor) => `L'albero è mosso dalla trasmissione ${beltOf(ctx.doc, m.belt!)!.name}: per dargli il motore scegli la motrice nel suo pannello`;
  function dropMotor(shaft: string) { ctx.doc.motors = ctx.doc.motors.filter((m) => m.shaft !== shaft); }
  function putMotor(shaft: string) {
    dropMotor(shaft);
    const l = linksOn(ctx.doc, shaft)[0];
    ctx.doc.motors.push({ id: newId(ctx.doc, "m"), name: nextMotorName(ctx.doc), shaft, pivot: shaftOf(ctx.doc, shaft)!.at, link: l?.id ?? "", rpm: 30 });
  }
  function toggleMotor(shaft: string) {
    const m = motorOn(ctx.doc, shaft);
    if (m?.belt) { ctx.toast(drivenWhy(m)); return; }
    if (m) dropMotor(shaft); else putMotor(shaft);
  }
  /** su che cosa scorrerebbe il punto dov'è adesso, come valore per `setKind`: l'asola o l'asta che ha sotto, altrimenti una guida fissa */
  function railUnder(p: MPoint): string {
    const slot = ctx.hitSlot({ x: p.x, y: p.y }, p.id), under = ctx.hitLinks({ x: p.x, y: p.y }).find((l) => !l.points.includes(p.id));
    if (slot) return `slot:${slot.id}`;
    return under ? `${under.id}/${basePair(ctx.doc, under.id).join("/")}` : "guide";
  }
  /** per gli strumenti che lavorano sulle aste, una camma vale come il corpo su cui è calettata */
  const asLink = (h: Hit): Exclude<Hit, { type: "cam" | "belt" | "spring" | "torsion" }> => (h?.type === "belt" ? null : h?.type === "spring" || h?.type === "torsion" ? (ctx.hitLinks(h.at)[0] ? { type: "link", l: ctx.hitLinks(h.at)[0]! } : null) : h?.type === "cam" ? { type: "link", l: linkOf(ctx.doc, h.k.link)! } : h);
  function clickTool(w: Pt, e: PointerEvent) {
    const h = asLink(ctx.hit(w));
    if (ctx.tool === "torsion") ctx.placeTorsion(ctx.hit(w), e);
    else if (ctx.tool === "ground") {
      // un supporto che c'è già si seleziona soltanto: toglierlo porterebbe via anche motori, camme e trasmissioni
      if (h?.type === "point" && h.p.kind === "ground") { ctx.sel = new Set([h.p.id]); ctx.refresh(); ctx.toast(`${h.p.name} è già un supporto. Per toglierlo usa «Vincolo» nel suo pannello`); return; }
      ctx.edit(() => {
        if (h?.type === "point") { ctx.setKind(h.p.id, "ground"); ctx.sel = new Set([h.p.id]); }
        else if (h?.type === "link") { const p = addOnLink(h.l, w, e); p.kind = "ground"; ctx.sel = new Set([p.id]); }
        else { const s = ctx.snapPt(w, e); ctx.sel = new Set([addPoint(ctx.doc, s.x, s.y, "ground").id]); }
      });
    } else if (ctx.tool === "guide") {
      // nel vuoto nasce un corsoio da solo, come fa il supporto: gli elementi si collegano dopo
      if (!h) { ctx.edit(() => { const s = ctx.snapPt(w, e), p = addPoint(ctx.doc, s.x, s.y); ctx.setKind(p.id, "guide"); ctx.sel = new Set([p.id]); }); return; }
      if (h.type !== "point") { ctx.toast("Fai clic su un punto da far scorrere, o nel vuoto per un corsoio nuovo"); return; }
      const p = h.p;
      if (guideOf(ctx.doc, p.id)) { ctx.sel = new Set([p.id]); ctx.refresh(); ctx.toast(`${p.name} è già un corsoio. Per liberarlo usa «Vincolo» nel suo pannello`); return; }
      ctx.edit(() => {
        ctx.setKind(p.id, railUnder(p));
        ctx.sel = new Set([p.id]);
      });
    } else if (ctx.tool === "motor") {
      const at = h?.type === "point" && h.p.kind === "ground" ? h.p : null, l = h?.type === "link" ? h.l : h?.type === "point" && !at ? (linksAt(ctx.doc, h.p.id).length > 1 ? undefined : linksAt(ctx.doc, h.p.id).find((x) => x.shaft)) : undefined;
      const here = at ? shaftsAt(ctx.doc, at.id) : l?.shaft ? [shaftOf(ctx.doc, l.shaft)!] : [];
      if (!at && !here.length) { ctx.toast(refuse(ctx.doc, "motor", h?.type === "point" ? h.p.id : h?.type === "link" ? h.l.id : undefined)); return; }
      if (here.length > 1) {
        // più alberi sullo stesso centro: quale muovere lo sceglie chi disegna
        openMenu(e.clientX + 30, e.clientY, `Quale albero muove il motore in ${at!.name}?`, [here.map((s) => { const m = motorOn(ctx.doc, s.id); return ctx.shaftItem(s, () => ctx.edit(() => { putMotor(s.id); ctx.sel = new Set([linksOn(ctx.doc, s.id)[0]?.id ?? s.id]); }), m && (m.belt ? drivenWhy(m) : `Ha già il motore ${m.name}`)); })]);
        return;
      }
      // come per il supporto: lo strumento non toglie quello che c'è già
      const has = here[0] && motorOn(ctx.doc, here[0].id);
      if (has) { ctx.sel = new Set([l?.id ?? linksOn(ctx.doc, here[0]!.id)[0]?.id ?? here[0]!.id]); ctx.refresh(); ctx.toast(has.belt ? drivenWhy(has) : `L'albero ${here[0]!.name} ha già il motore ${has.name}: un albero ne porta uno solo. Per toglierlo usa il suo pannello`); return; }
      // su un supporto ancora vuoto nascono l'albero e il suo motore
      ctx.edit(() => { const s = here[0] ?? addShaft(ctx.doc, at!.id); putMotor(s.id); ctx.sel = new Set([l?.id ?? linksOn(ctx.doc, s.id)[0]?.id ?? s.id]); });
    } else if (ctx.tool === "trace") {
      if (!h || h.type === "cylinder" || h.type === "slot") { ctx.toast("Fai clic su un'asta o su un punto"); return; }
      ctx.edit(() => {
        if (h.type === "point") { const p = pointOf(ctx.doc, h.p.id)!; p.trace = !p.trace; ctx.sel = new Set([p.id]); }
        else { const p = addOnLink(h.l, w, e); p.trace = true; ctx.sel = new Set([p.id]); }
      });
    }
  }
  /** mette o toglie l'attuatore su guida da un corsoio */
  function toggleSlide(id: string) {
    const s = slideAt(ctx.doc, id);
    if (guideOf(ctx.doc, id)?.on.type !== "ground") { ctx.toast(refuse(ctx.doc, "slide", id)); return; }
    ctx.meant = !!s;
    ctx.edit(() => { if (s) { ctx.doc.slides = ctx.doc.slides.filter((x) => x !== s); prune(ctx.doc); } else addSlide(ctx.doc, id); ctx.sel = new Set([id]); });
  }
  /** nuovo punto del corpo, sull'asse se si tratta di un'asta semplice */
  function addOnLink(l: MLink, w: Pt, e: { altKey: boolean }): MPoint {
    let q = ctx.snapPt(w, e);
    if (corePoints(ctx.doc, l).length === 2) {
      const [a, b] = corePoints(ctx.doc, l).map((id) => pointOf(ctx.doc, id)!) as MPoint[] as [MPoint, MPoint], L = dist(a, b) || 1;
      const t = Math.min(L, Math.max(0, ctx.snapV(((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L, e)));
      q = { x: a.x + (t * (b.x - a.x)) / L, y: a.y + (t * (b.y - a.y)) / L };
    }
    const p = addPoint(ctx.doc, q.x, q.y);
    linkOf(ctx.doc, l.id)!.points.push(p.id);
    return p;
  }
  function finishLink(e: PointerEvent) {
    const s = ctx.pending!, w = ctx.toWorld(e);
    if (ctx.tool === "belt" || ctx.tool === "gear") {
      const to = ctx.centerAt(w);
      if (typeof to === "string") { ctx.toast(to); return; }
      if (dist(s.from, to.at) * ctx.view.k < 6) return;
      ctx.pending = null;
      ctx.finishBelt({ at: s.from, point: s.id!, ...(s.link ? { link: s.link } : {}) }, to);
      return;
    }
    ctx.pending = null;
    if (ctx.tool === "slot") { finishSlot(s.link!, s.from, w, e); return; }
    if (ctx.tool === "cam") { ctx.finishCam(s.id, s.from, w, e); return; }
    const end = asLink(ctx.hit(w)), to = end?.type === "point" ? end.p : end?.type === "slot" ? nearestInSlot(ctx.pathOfSlot(end.s), w) : ctx.snapPt(w, e);
    if (dist(s.from, to) < 1e-6 || (end?.type === "point" && end.p.id === s.id)) { ctx.render(); return; }
    let made = "", fresh = false;
    const shafts = new Set(ctx.doc.shafts.map((x) => x.id));
    ctx.edit(() => {
      const endLink = end?.type === "link" && end.l.id !== s.link && !(s.id && end.l.points.includes(s.id)) ? end.l : null;
      const inSlot = (id: string, at: Pt) => { const k = slotOf(ctx.doc, id)!, q = nearestInSlot(ctx.pathOfSlot(k), at), p = addPoint(ctx.doc, q.x, q.y); putInSlot(ctx.doc, p.id, k.id); return p; };
      const a = s.id ? pointOf(ctx.doc, s.id)! : s.slot ? inSlot(s.slot, s.from) : s.link ? addOnLink(linkOf(ctx.doc, s.link)!, s.from, e) : addPoint(ctx.doc, s.from.x, s.from.y);
      const b = end?.type === "point" ? pointOf(ctx.doc, end.p.id)! : end?.type === "slot" && !(s.id && linkOf(ctx.doc, end.s.link)!.points.includes(s.id)) ? inSlot(end.s.id, w) : endLink ? addOnLink(linkOf(ctx.doc, endLink.id)!, w, e) : addPoint(ctx.doc, to.x, to.y);
      if (ctx.tool === "spring" || ctx.tool === "damper") {
        const one = ctx.tool === "damper" ? "lo smorzatore" : "la molla";
        // un attacco nel vuoto è a telaio: una molla non può reggere un punto libero
        if (!s.id && !s.slot && !s.link) a.kind = "ground";
        if (!end) b.kind = "ground";
        if (ctx.doc.springs.some((c) => (c.a === a.id && c.b === b.id) || (c.a === b.id && c.b === a.id))) { ctx.toast("Tra questi due punti c'è già una molla o uno smorzatore: usa un attacco vicino"); return false; }
        if (ctx.doc.links.some((l) => l.points.includes(a.id) && l.points.includes(b.id))) { ctx.toast(`I due attacchi sono sullo stesso elemento: ${one} non lavorerebbe`); return false; }
        if (a.kind === "ground" && b.kind === "ground") { ctx.toast("Un attacco deve stare su un elemento che si muove"); return false; }
        const made = addSpring(ctx.doc, a.id, b.id, ctx.tool === "damper" ? "damp" : "push"), span = analyse(ctx.doc).ok ? ctx.cycleLengths(computeCycle(ctx.doc, 3), made) : null;
        tuneSprings(ctx.doc);
        if (span) fitSpring(made, span[0], dist(a, b));
        ctx.sel = new Set([made.id]);
        fresh = true;
        return;
      }
      const piston = ctx.tool === "cylinder" || ctx.tool === "actuator";
      if (piston && ctx.doc.cylinders.some((c) => (c.a === a.id && c.b === b.id) || (c.a === b.id && c.b === a.id))) { ctx.toast("Tra questi due punti c'è già un cilindro o un attuatore"); return false; }
      const had = new Set(ctx.doc.links.map((x) => x.id)), l = piston ? addCylinder(ctx.doc, a.id, b.id) : addLink(ctx.doc, [a.id, b.id]);
      if (ctx.tool === "actuator") cylinderOf(ctx.doc, l.id)!.axis = { law: defaultSteps(cylinderOf(ctx.doc, l.id)!.stroke) };
      if (ctx.tool === "actuator") retagCylinder(ctx.doc, cylinderOf(ctx.doc, l.id)!);
      if (had.has(l.id) && !ctx.sees(l.id)) { ctx.toast(`Tra questi due punti c'è già ${ctx.nameOf(l.id)}, ma ora è nascosto`); return false; }
      ctx.sel = new Set([l.id]);
      if (!piston && !had.has(l.id)) made = l.id;
    });
    if (fresh) { const id = [...ctx.sel][0]!; ctx.setTool("select"); ctx.sel = new Set([id]); ctx.refresh(); }
    // l'albero nuovo o quello vuoto trovato sul supporto è già una risposta: la scelta si può ignorare
    const own = made && shaftOf(ctx.doc, linkOf(ctx.doc, made)?.shaft);
    if (own && (shafts.has(own.id) || otherShafts(own).length)) { ctx.offer = { link: made, fresh: !shafts.has(own.id) }; ctx.render(); }
  }
  const otherShafts = (s: MShaft) => coaxialShafts(ctx.doc, s.at).filter((x) => x !== s && !isRoller(ctx.doc, x.id));
  /** scelta dell'albero accanto all'asta appena disegnata. Segue la vista e sparisce appena si fa altro */
  function placeOffer() {
    const l = ctx.offer && !ctx.sim ? linkOf(ctx.doc, ctx.offer.link) : undefined, own = shaftOf(ctx.doc, l?.shaft);
    let box = document.querySelector<HTMLElement>("#shaft-offer");
    if (!ctx.offer || !l || !own || ctx.pending) { box?.remove(); return; }
    if (box?.dataset.link !== l.id) {
      box?.remove();
      const { fresh } = ctx.offer, item = (label: string, on: boolean, run: () => void, shaft?: string) => {
        const b = ctx.button(label, () => { if (on) { ctx.offer = null; ctx.render(); } else ctx.edit(run); });
        b.setAttribute("aria-pressed", String(on));
        const light = (x: boolean) => () => { ctx.lit = x && shaft ? shaft : null; if (ctx.offer) ctx.render(); };
        b.onpointerenter = light(true); b.onpointerleave = light(false); b.onfocus = light(true); b.onblur = light(false);
        return b;
      };
      const keyed = (s: MShaft) => `Calettata su ${s.name}`;
      box = el("div", { id: "shaft-offer" }, item("Albero nuovo", fresh, () => ctx.loosen(l.id)), ...(fresh ? [] : [item(keyed(own), true, () => {}, own.id)]), ...otherShafts(own).slice(0, 4).map((s) => item(keyed(s), false, () => ctx.keyTo([l.id], s.id), s.id)));
      box.dataset.link = l.id;
      box.setAttribute("role", "group"); box.setAttribute("aria-label", `Albero di ${ctx.nameOf(l.id)}`);
      ctx.stage.append(box);
    }
    // accanto alla metà dell'asta, dal lato che resta libero sotto
    const [a, b] = corePoints(ctx.doc, l).map((id) => pointOf(ctx.doc, id)!) as [MPoint, MPoint], L = dist(a, b) || 1, side = a.x <= b.x ? 1 : -1;
    const x = ctx.view.x + ((a.x + b.x) / 2 + (side * (b.y - a.y) * 22) / L / ctx.view.k) * ctx.view.k, y = ctx.view.y - ((a.y + b.y) / 2 - (side * (b.x - a.x) * 22) / L / ctx.view.k) * ctx.view.k;
    box.style.left = `${Math.max(8, Math.min(b.y - a.y > 0 === a.x <= b.x ? x : x - box.offsetWidth, ctx.canvas.clientWidth - box.offsetWidth - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(y, ctx.canvas.clientHeight - box.offsetHeight - 8))}px`;
  }
  function finishSlot(link: string, from: Pt, to: Pt, e: { altKey: boolean }) {
    const l = linkOf(ctx.doc, link)!, core = corePoints(ctx.doc, l).map((id) => pointOf(ctx.doc, id)!);
    ctx.edit(() => {
      let a = ctx.snapPt(from, e), b = ctx.snapPt(to, e);
      if (core.length === 2 && !e.altKey) {
        // in un'asta semplice l'asola sta sull'asse
        const [A, B] = core as [MPoint, MPoint], L = dist(A, B) || 1, on = (p: Pt): Pt => { const t = ctx.snapV(((p.x - A.x) * (B.x - A.x) + (p.y - A.y) * (B.y - A.y)) / L); return { x: A.x + (t * (B.x - A.x)) / L, y: A.y + (t * (B.y - A.y)) / L }; };
        a = on(from); b = on(to);
      }
      if (dist(a, b) * ctx.view.k < 6) { ctx.toast("L'asola è troppo corta: trascina più lontano"); return false; }
      const size = Math.max(...core.map((p) => dist(p, core[0]!)));
      ctx.sel = new Set([addSlot(ctx.doc, link, a, b, Math.max(2, Math.round(size * 0.05))).id]);
    });
  }

  return { placeOffer, putMotor, dropMotor, toggleMotor, toggleSlide, asLink, addOnLink, clickTool, finishLink, drivenWhy, railUnder };
}
