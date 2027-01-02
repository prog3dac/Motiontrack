/** Pannelli di aste, asole e contorni, e apertura dell'Editor. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { $, el, MATERIALS, show } from "./shared";
import { bounds, drawMechanism, partExtent, type Pt } from "../render";
import { openBelt, openElement, openPart, openSkeleton } from "../element";
import { pickDxf } from "../dxfdialog";
import { basePair, localOf } from "../../sim/system";
import { follow, isDefined, shapeOf } from "../../sim/sketch";
import { linkAngle, withGround, withMeasure, withPose, withRotation } from "../../sim/cycle";
import { applyBelt } from "../../sim/apply";
import { motorAt } from "../../model/shafts";
import { computedMass, contourMoments, contourOf, STEEL } from "../../model/outline";
import { MAX_PART, withIds } from "../../model/dxfread";
import { isCamBody, corePoints, cylinderFoot, cylinderOf, degrees, dist, emptyDoc, hasOutline, isEmptySketch, linkOf, type MCylinder, type MechDoc, mergeDoc, type MLink, motionOf, type MSlot, pointOf, retagCylinder, slotOf, slotsOf } from "../../model/doc";
import { beltOf } from "../../model/belts";
import type { Ctx } from "./ctx";

export function linkPanels(ctx: Ctx) {
  /** le misure bloccabili: la lunghezza, e la corsa se c'è */
  const cylinderLocked = (c: MCylinder) => c.length !== undefined && (c.axis ? c.axis.stroke === undefined || !!c.axis.hold : !!c.hold);
  const holdLength = (c: MCylinder, on: boolean) => { if (on) c.length = ctx.tidy(dist(pointOf(ctx.doc, c.a)!, pointOf(ctx.doc, c.b)!)); else delete c.length; };
  function lockCylinder(c: MCylinder, on: boolean) {
    holdLength(c, on);
    const x = c.axis ?? c;
    if (on && x.stroke !== undefined) x.hold = true; else delete x.hold;
  }
  function cylinderPanel(c: MCylinder): Node[] {
    const get = () => cylinderOf(ctx.doc, c.id)!, A = pointOf(ctx.doc, c.a)!, B = pointOf(ctx.doc, c.b)!, out: Node[] = [ctx.h2(`${c.axis ? "Attuatore" : "Cilindro"} ${A.name}–${B.name}`)], name = c.axis ? "l'attuatore" : "il cilindro";
    out.push(ctx.nameField(ctx.doc.cylinders, c));
    if (A.kind === "ground" && B.kind === "ground") out.push(ctx.note(`I due attacchi sono a telaio: ${name} non può muoversi.`));
    if (A.kind !== "ground" || B.kind !== "ground" || c.length !== undefined) out.push(ctx.lockRow(c.length !== undefined, "la lunghezza", () => holdLength(get(), c.length === undefined), ctx.field(c.axis ? "Lungh. alla partenza" : c.from === "in" ? "Lungh. chiuso" : "Lungh. aperto", dist(A, B), "mm", (n) => ctx.place(withMeasure(ctx.doc, { link: c.id, length: n }), `${show(n)} mm`), (n) => n > 0)));
    const derived = !!motionOf(ctx.doc, c.id), full = cylinderLocked(c);
    out.push(ctx.choice("Tipo", c.axis ? "axis" : "air", [["air", "Cilindro pneumatico"], ["axis", "Attuatore lineare"]], (v) => {
      const y = get(), to = y.from === "in" ? y.stroke : -y.stroke, p = y.program;
      if (v === "air") { delete y.axis; retagCylinder(ctx.doc, y); return; }
      // il ciclo del cilindro diventa una tabella di posizioni
      y.axis = { law: ([[p.delay, 0], [p.out, to], [p.hold, to], [p.back, 0], [p.rest, 0]] as const).filter(([time]) => time > 0).map(([time, x]) => ({ time, to: x, profile: p.profile })) };
      retagCylinder(ctx.doc, y);
    }));
    if (!derived && !c.axis) out.push(ctx.lockRow(!!c.hold, "la corsa", () => { const y = get(); if (y.hold) delete y.hold; else y.hold = true; }, ctx.field("Corsa", c.stroke, "mm", (n) => { get().stroke = n; }, (n) => n > 0)),
      ctx.choice("Disegnato con", c.from, [["in", "Stelo dentro"], ["out", "Stelo fuori"]], (v) => {
        const y = get();
        if (y.length !== undefined) {
          // il cilindro bloccato è sempre lo stesso: con lo stelo dall'altra parte la sua lunghezza cambia della corsa
          const L = ctx.tidy(y.length + (v === "out" ? y.stroke : -y.stroke));
          if (!(L > 0)) { ctx.toast(`La corsa è più lunga del cilindro: sblocca la lunghezza per cambiare`); return false; }
          if (!ctx.place(withMeasure(ctx.doc, { link: y.id, length: L }), `il cilindro lungo ${show(L)} mm`)) return false;
          y.length = L;
        }
        y.from = v === "out" ? "out" : "in";
      }));
    out.push(ctx.button(full ? "Sblocca tutte le misure" : "Blocca tutte le misure", () => ctx.edit(() => lockCylinder(get(), !full)), "link"),
      ctx.note(c.length === undefined ? "Se sposti gli attacchi cambia la lunghezza." : cylinderFoot(ctx.doc, c) ? `La lunghezza è bloccata: trascinando ${name} gira, e il suo attacco lo segue.` : "La lunghezza è bloccata: se sposti un attacco si adattano le aste collegate, per quanto possono."));
    out.push(...ctx.jointList(c.id), ctx.h3(derived || c.axis ? "Movimento" : "Ciclo"), ...(derived ? ctx.derivedFields(c.id) : [...ctx.sourceField(c.id), ...(c.axis ? ctx.methodFields(c.id, () => get().axis!, "mm", c.name, () => ctx.stepTable(c.id, c.axis!.law, "mm", () => get().axis!.law, c.name)) : ctx.programFields(c.program, () => get().program))]),
      ...(c.axis ? [ctx.h3("Attuatore"), ...ctx.screwFields(c.id, () => get().axis!), ...ctx.limitFields(c.axis, () => get().axis!)] : []),
      el("div", { className: "actions" }, ctx.button("Inverti attacchi", () => ctx.edit(() => { const g = get(); [g.a, g.b] = [g.b, g.a]; })), ctx.button("Elimina", () => ctx.runCommand("delete"), "danger")));
    return out;
  }
  /** nome della direzione sul foglio, o della sua opposta */
  function towards(a: Pt, back: boolean): string {
    const x = back ? -a.x : a.x, y = back ? -a.y : a.y;
    return Math.abs(x) >= Math.abs(y) ? (x > 0 ? "Destra" : "Sinistra") : y > 0 ? "Alto" : "Basso";
  }
  /** piano su cui controllare gli urti, per uno o più elementi; 0 toglie dal controllo */
  function planeFields(ls = ctx.doc.links.filter((l) => ctx.sel.has(l.id) && !isCamBody(ctx.doc, l))): Node[] {
    if (!ls.length) return [];
    const now = new Set(ls.map((l) => l.plane ?? 0)), n = now.size === 1 ? [...now][0]! : 0;
    return [ctx.h3("Urti"), ctx.field("Piano", n, "", (v) => { for (const l of ls) { const x = linkOf(ctx.doc, l.id)!; if (v) x.plane = v; else delete x.plane; } }, (v) => Number.isInteger(v) && v >= 0 && v < 100),
      ...(now.size > 1 ? [ctx.note(`Ora sono su piani diversi: ${[...now].sort((a, b) => a - b).map((v) => v || "nessuno").join(", ")}.`)] : n ? [] : [ctx.note("Con lo stesso numero di piano gli elementi si controllano tra loro. Con 0 non si controllano.")])];
  }
  /** larghezza del contorno automatico e, con un contorno chiuso, spessore e materiale per la massa */
  function contourFields(l: MLink): Node[] {
    const own = hasOutline(l), c = contourOf(ctx.doc, l), full = contourMoments(ctx.doc, l), out: Node[] = [ctx.h3("Contorno")];
    const put = (k: "width" | "thick" | "density", n: number) => { const x = linkOf(ctx.doc, l.id)!; if (n) x[k] = n; else delete x[k]; };
    if (!own) out.push(ctx.field("Larghezza", l.width ?? 0, "mm", (n) => put("width", n), (n) => n >= 0 && n <= 1e4));
    if (!c) return [...out, ctx.note("Con una larghezza l'elemento si disegna in misura, con le estremità tonde. Per un contorno a piacere aprilo nell'Editor.")];
    const wide = own ? [] : slotsOf(ctx.doc, l.id).filter((s) => s.width >= l.width!);
    if (wide.length) out.push(ctx.note(`${wide.length > 1 ? "Le asole" : "L'asola"} ${wide.map((s) => s.name).join(", ")} ${wide.length > 1 ? "sono larghe" : "è larga"} quanto il contorno o di più: aumenta la larghezza.`));
    if (!full) return [...out, ctx.note("Il contorno non è chiuso: la massa resta quella scritta, distribuita tra i punti.")];
    out.push(ctx.field("Spessore", l.thick ?? 0, "mm", (n) => put("thick", n), (n) => n >= 0 && n <= 1e4));
    if (!l.thick) return [...out, ctx.note("Con lo spessore la massa si calcola da sola.")];
    const kind = MATERIALS.find(([, d]) => d === (l.density ?? STEEL));
    return [...out, ctx.choice("Materiale", kind ? String(kind[1]) : "", [...MATERIALS.map(([t, d]): [string, string] => [String(d), t]), ...(kind ? [] : [["", "Altro"] as [string, string]])], (v) => (v ? put("density", +v === STEEL ? 0 : +v) : false)),
      ctx.field("Densità", l.density ?? STEEL, "kg/m³", (n) => put("density", n === STEEL ? 0 : n), (n) => n > 0 && n <= 3e4)];
  }
  function linkPanel(l: MLink): Node[] {
    const out: Node[] = [ctx.h2(ctx.linkTitle(l)), ctx.nameField(ctx.doc.links, l),
      ...ctx.measureFields(l), ctx.sketchNote(l), el("div", { className: "actions" }, ctx.button("Apri Editor", () => editElement(l.id), "primary"))];
    for (const k of slotsOf(ctx.doc, l.id)) out.push(ctx.h3(`Asola ${k.name}`), ...slotFields(k));
    const pivot = l.points.find((id) => pointOf(ctx.doc, id)!.kind === "ground"), [a, b] = basePair(ctx.doc, l.id);
    const A = pointOf(ctx.doc, pivot === b ? b : a)!, B = pointOf(ctx.doc, pivot === b ? a : b)!;
    const deg = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI;
    const grounds = l.points.filter((id) => pointOf(ctx.doc, id)!.kind === "ground").length;
    if (pivot && grounds === 1) {
      out.push(ctx.field("Angolo", deg, "°", (n) => {
        let d = (n - deg) % 360;
        if (d > 180) d -= 360; else if (d < -180) d += 360;
        return ctx.place(withRotation(ctx.doc, l.id, pivot, d), `l'angolo ${show(n)}°`);
      }));
      const m = motorAt(ctx.doc, l.id);
      out.push(...ctx.shaftFields(l.id), ...ctx.motorCheck(l.shaft, m));
      if (m) out.push(...ctx.motorFields(m));
      out.push(...ctx.motionFields({ type: "turn", link: l.id, pivot }));
    } else out.push(ctx.table([["Angolo", `${show(deg, 2)}°`]]));
    out.push(...ctx.jointList(l.id));
    out.push(...contourFields(l), ...(isCamBody(ctx.doc, l) ? [] : planeFields([l])));
    const kg = computedMass(ctx.doc, l);
    if (grounds < l.points.length) out.push(ctx.h3("Carichi"), kg !== null ? ctx.fixedField("Massa", kg, "kg", "Calcolata da contorno, spessore e densità. Per scriverla togli lo spessore") : ctx.field("Massa", l.mass ?? 0, "kg", (n) => { const x = linkOf(ctx.doc, l.id)!; if (n) x.mass = n; else delete x.mass; }, (n) => n >= 0));
    out.push(el("div", { className: "actions" }, ctx.button("Elimina", () => ctx.runCommand("delete"), "danger")));
    return out;
  }
  /** misure di un'asola: larghezza, posizione lungo la base del corpo, lunghezza (o raggio e apertura) */
  function slotFields(k: MSlot): Node[] {
    const l = linkOf(ctx.doc, k.link)!, [a, b] = basePair(ctx.doc, l.id), w = ctx.pathOfSlot(k), name = `${pointOf(ctx.doc, a)!.name}–${pointOf(ctx.doc, b)!.name}`;
    const L = (id: string): Pt => { const [x, y] = localOf(ctx.doc, l.id, id); return { x, y }; }, A = L(k.a), B = L(k.b);
    const deg = w.arc ? ((w.length / w.radius) * 180) / Math.PI : 0;
    if (isDefined(ctx.doc, l.id)) return [ctx.table([["Larghezza", `${show(k.width)} mm`], w.arc ? ["Raggio", `${show(w.radius)} mm`] : ["Interasse", `${show(w.length)} mm`], ...(w.arc ? [["Apertura", `${show(deg)}°`] as [string, string]] : [])])];
    const reshape = (to: Record<string, Pt>) => ctx.place(withMeasure(ctx.doc, { link: l.id, shape: new Map(l.points.map((id) => [id, to[id] ?? L(id)])) }), "questa asola") && sketchFits();
    /** la costruzione segue l'asola; se le quote dell'elemento non lo permettono la modifica non vale */
    const sketchFits = () => {
      const x = linkOf(ctx.doc, l.id)!, s = x.sketch?.cons.length ? follow(shapeOf(ctx.doc, l.id)) : null;
      if (s) x.sketch = s.sketch; else if (x.sketch?.cons.length) { ctx.toast("Le quote e i vincoli dell'elemento non permettono questa misura"); return false; }
      return true;
    };
    const out: Node[] = [ctx.field("Larghezza", k.width, "mm", (n) => { slotOf(ctx.doc, k.id)!.width = n; }, (n) => n > 0, `Larghezza ${k.name}`)];
    if (w.arc) {
      const c = L(k.c!), t = Math.atan2(A.y - c.y, A.x - c.x), on = (r: number, ang: number): Pt => ({ x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang) }), sweep = (w.arc.dir * w.length) / w.radius;
      out.push(ctx.field("Raggio", w.radius, "mm", (r) => reshape({ [k.a]: on(r, t), [k.b]: on(r, t + sweep) }), (n) => n > 0, `Raggio ${k.name}`),
        ctx.field("Apertura", deg, "°", (n) => reshape({ [k.b]: on(w.radius, t + (w.arc!.dir * n * Math.PI) / 180) }), (n) => n > 0 && n < 180, `Apertura ${k.name}`));
    } else {
      const ux = (B.x - A.x) / (w.length || 1), uy = (B.y - A.y) / (w.length || 1);
      const shift = (dx: number, dy: number) => reshape({ [k.a]: { x: A.x + dx, y: A.y + dy }, [k.b]: { x: B.x + dx, y: B.y + dy } });
      out.push(ctx.field("Interasse", w.length, "mm", (n) => reshape({ [k.b]: { x: A.x + ux * n, y: A.y + uy * n } }), (n) => n > 0, `Interasse ${k.name}`),
        ctx.field(`Inizio lungo ${name}`, A.x, "mm", (n) => shift(n - A.x, 0), Number.isFinite, `Inizio ${k.name}`), ctx.field("Inizio di lato", A.y, "mm", (n) => shift(0, n - A.y), Number.isFinite, `Lato ${k.name}`));
    }
    const centers = corePoints(ctx.doc, l).filter((id) => dist(pointOf(ctx.doc, id)!, pointOf(ctx.doc, k.a)!) > 1e-6 && dist(pointOf(ctx.doc, id)!, pointOf(ctx.doc, k.b)!) > 1e-6);
    out.push(ctx.choice("Forma", k.c ?? "", [["", "Diritta"], ...centers.map((id): [string, string] => [id, `Arco con centro ${pointOf(ctx.doc, id)!.name}`])], (v) => {
      const s = slotOf(ctx.doc, k.id)!, P = pointOf(ctx.doc, s.b)!;
      if (!v) { delete s.c; return; }
      s.c = v;
      const c = pointOf(ctx.doc, v)!, r = dist(pointOf(ctx.doc, s.a)!, c), q = dist(P, c);
      P.x = c.x + ((P.x - c.x) * r) / q; P.y = c.y + ((P.y - c.y) * r) / q;
    }));
    return out;
  }
  function slotPanel(k: MSlot): Node[] {
    const l = linkOf(ctx.doc, k.link)!, joints = ctx.jointList(k.id), pins = ctx.doc.guides.filter((g) => g.on.type === "slot" && g.on.slot === k.id).map((g) => pointOf(ctx.doc, g.point)!.name);
    return [ctx.h2(`Asola ${k.name}`), ctx.table([["Elemento", ctx.linkTitle(l)], ["Perni", pins.join(", ") || "nessuno"]]), ...slotFields(k),
      ...(pins.length ? [] : [ctx.note("Trascina un punto di un'altra asta sull'asola per farcelo scorrere.")]), ctx.sketchNote(l), ...joints,
      el("div", { className: "actions" }, ctx.button("Apri Editor", () => editElement(l.id), "primary"), ...(isDefined(ctx.doc, l.id) ? [] : [ctx.button("Elimina asola", () => ctx.runCommand("delete"), "danger")]))];
  }
  /** misure tra due elementi scelti insieme */
  function pairFields(): Node[] {
    const ids = [...ctx.sel];
    if (ids.length !== 2) return [];
    const [a, b] = ids as [string, string], la = linkOf(ctx.doc, a), lb = linkOf(ctx.doc, b), pa = pointOf(ctx.doc, a), pb = pointOf(ctx.doc, b);
    if (la && lb) {
      const v = linkAngle(ctx.doc, a, b), dir = (l: MLink) => basePair(ctx.doc, l.id).map((id) => pointOf(ctx.doc, id)!.name).join("→");
      return [ctx.h3("Angolo tra i due elementi"), ctx.field(`Da ${dir(la)} a ${dir(lb)}`, v, "°", (n) => ctx.place(withPose(ctx.doc, { type: "angle", a, b }, n), `l'angolo ${show(n)}°`), (n) => Math.abs(n) <= 360, "Angolo tra i due elementi"), ctx.note("Le aste restano uguali: cambia solo la posizione del meccanismo.")];
    }
    if (pa && pb) {
      const both = pa.kind === "ground" && pb.kind === "ground";
      return [ctx.h3(`Distanza ${pa.name}–${pb.name}`), ctx.field("Distanza", dist(pa, pb), "mm", (n) => {
        if (!both) return ctx.place(withPose(ctx.doc, { type: "distance", a, b }, n), `la distanza ${show(n)} mm`);
        // due cerniere a telaio: si sposta la seconda, le aste restano uguali
        const A = pointOf(ctx.doc, a)!, B = pointOf(ctx.doc, b)!, k = n / dist(A, B), to = { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k };
        if (B.locked) { ctx.toast(`La cerniera ${B.name} ha il vincolo Fisso: toglilo dal suo pannello per spostarla`); return false; }
        return ctx.place(withGround(ctx.doc, b, to), `la distanza ${show(n)} mm`) && void Object.assign(pointOf(ctx.doc, b)!, to);
      }, (n) => n > 0, "Distanza tra i due punti"), ctx.table([["Orizzontale", `${show(Math.abs(pa.x - pb.x))} mm`], ["Verticale", `${show(Math.abs(pa.y - pb.y))} mm`]])];
    }
    return [];
  }
  /** ambiente dello scheletro: il meccanismo resta in trasparenza e non si può toccare */
  function editSkeleton(load = false) {
    if (ctx.sim) ctx.setMode(false);
    ctx.setTool("select"); ctx.caught = null;
    $("#toast").classList.remove("show");
    const still = { ...ctx.doc, loads: [] }, show = ctx.seen;
    openSkeleton({ ...ctx.doc, points: ctx.shown(ctx.doc.points) }, (k) => ctx.imageTag() + drawMechanism(still, (id) => pointOf(still, id)!, { k, show, names: true }), (shape) => {
      ctx.edit(() => { if (isEmptySketch(shape.sketch)) delete ctx.doc.skeleton; else ctx.doc.skeleton = shape.sketch; }, true);
      ctx.showSkeleton(true);
      ctx.syncView(); ctx.renderPalette(); ctx.refresh(); ctx.fit();
      return null;
    }, load);
  }
  /** editor di una trasmissione: posizione, diametro e lato di ogni centro, con il meccanismo in trasparenza */
  function editBelt(id: string) {
    if (ctx.sim) ctx.setMode(false);
    $("#toast").classList.remove("show");
    const b = beltOf(ctx.doc, id)!, o = pointOf(ctx.doc, b.wheels[0]!.point)!, still: MechDoc = { ...ctx.doc, loads: [], belts: ctx.doc.belts.filter((x) => x !== b) }, show = ctx.seen;
    openBelt(ctx.doc, b, (k) => drawMechanism(still, (p) => { const q = pointOf(still, p)!; return { x: q.x - o.x, y: q.y - o.y }; }, { k, show, names: true }), (shape) => {
      let no: string | null = null;
      ctx.edit(() => {
        const r = applyBelt(ctx.doc, id, shape);
        if (typeof r === "string") { no = r; return false; }
        ctx.doc = r.doc; ctx.sel = new Set([id]);
        if (r.lost.length) ctx.toast(ctx.yielded(r.lost).slice(2));
      }, true);
      if (!no) ctx.fit();
      return no;
    });
  }
  /** editor: quote e vincoli di un solo elemento */
  function editElement(id: string) {
    if (ctx.sim) ctx.setMode(false);
    $("#toast").classList.remove("show");
    openElement(ctx.doc, id, (shape) => {
      let no: string | null = null;
      ctx.edit(() => { no = ctx.putShape(id, shape); if (no) return false; ctx.sel = new Set([id]); }, true);
      if (!no) ctx.fit();
      return no;
    });
  }
  /** parte nuova da un DXF: nell'Editor si mettono i fori, poi arriva sul foglio accanto a quello che c'è */
  function importPart() {
    if (ctx.sim) ctx.setMode(false);
    pickDxf(MAX_PART, (list) => {
      $("#toast").classList.remove("show");
      openPart(ctx.doc, withIds(list), (s) => {
        const src = emptyDoc(), id = "l1", turn = degrees(Math.atan2(s.points[1]!.y, s.points[1]!.x));
        src.points = s.points.map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, kind: "free", trace: false }));
        src.links = [{ id, name: "1", points: s.points.map((p) => p.id), sketch: { ...s.sketch, turn } }];
        src.slots = s.slots.map((k) => ({ ...k, link: id }));
        ctx.edit(() => {
          const pos = (p: string) => pointOf(ctx.doc, p)!, a = bounds([...ctx.doc.points, ...partExtent(ctx.doc, ctx.doc.links, pos)]), b = bounds([...src.points, ...partExtent(src, src.links, (p) => pointOf(src, p)!)])!;
          mergeDoc(ctx.doc, src, a ? Math.ceil((a.x1 - b.x0 + 30) / 10) * 10 : 0, 0);
          ctx.sel = new Set([ctx.doc.links[ctx.doc.links.length - 1]!.id]);
        });
        ctx.setTool("select"); ctx.refresh(); ctx.fit();
        return null;
      });
    }, ctx.toast);
  }

  return { towards, editBelt, linkPanel, cylinderPanel, slotPanel, pairFields, planeFields, importPart, editSkeleton, editElement, cylinderLocked, lockCylinder };
}
