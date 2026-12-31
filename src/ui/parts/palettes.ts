/** Sezioni della palette: ricerca, varianti, scheletro e immagine. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { $, el } from "./shared";
import { bounds, fmt, type Pt, thumbnail } from "../render";
import { type Solution, solutionCurve, synthesize } from "../../sim/synthesis";
import { freedom } from "../../sim/sketch";
import { dist, type MechDoc, mergeDoc, newId, pointOf, removeItems } from "../../model/doc";
import type { Ctx } from "./ctx";

export function paletteSections(ctx: Ctx) {
  // --- ricerca da traiettoria ---------------------------------------------------------------
  /** curva voluta: a mano libera com'è, a punti con una curva morbida che ci passa (Catmull–Rom) */
  function goalCurve(): Pt[] {
    const p = ctx.goal.pts, n = p.length;
    if (ctx.goal.free || n < 3) return p;
    const at = (i: number) => (ctx.goal.closed ? p[(i + n) % n]! : p[Math.max(0, Math.min(n - 1, i))]!), out: Pt[] = [];
    for (let i = 0; i < (ctx.goal.closed ? n : n - 1); i++) for (let j = 0; j < 12; j++) {
      const t = j / 12, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const f = (k: "x" | "y") => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push({ x: f("x"), y: f("y") });
    }
    if (!ctx.goal.closed) out.push(p[n - 1]!);
    return out;
  }
  function goalChanged() { ctx.goal.found = null; ctx.goal.run++; ctx.goal.busy = false; ctx.goal.placed.clear(); ctx.renderPalette(); ctx.render(); }
  function synthPalette(): Node[] {
    const draw = ctx.button(ctx.goal.pts.length ? "Ridisegna la traiettoria" : "Disegna la traiettoria", () => { ctx.goal.pts = []; goalChanged(); ctx.setTool("curve"); ctx.refresh(); });
    const out: Node[] = [ctx.title("Ricerca da traiettoria"), ctx.note("Disegna il percorso che un punto deve fare: Motiontrack cerca quadrilateri e biella-manovella che lo seguono.")];
    const stack = el("div", { className: "stack" }, draw);
    if (ctx.goal.pts.length > 1) {
      stack.append(ctx.check("Traiettoria chiusa", ctx.goal.closed, (v) => { ctx.goal.closed = v; goalChanged(); }));
      const go = ctx.button(ctx.goal.busy ? "Interrompi" : "Cerca meccanismi", () => { if (ctx.goal.busy) goalChanged(); else void search(); }, "primary");
      stack.append(go);
    }
    if (ctx.goal.busy) { const p = el("progress", { max: 1, value: ctx.goal.done }); p.setAttribute("aria-label", "Avanzamento della ricerca"); stack.append(p); }
    out.push(stack);
    if (ctx.goal.found) {
      if (!ctx.goal.found.length) out.push(ctx.note("Nessun meccanismo trovato: prova con una traiettoria più semplice."));
      else {
        const grid = el("div", { className: "palette-grid" });
        ctx.goal.found.forEach((r, i) => {
          const b = el("button", { className: "palette-item", title: "Metti questo meccanismo nel foglio al posto dell'ultimo provato" });
          b.innerHTML = `${thumbnail(r.doc, 88, 62, solutionCurve(r.doc))}<b></b><small></small>`;
          b.querySelector("b")!.textContent = `${i + 1}. ${r.kind === "fourbar" ? "Quadrilatero" : "Biella-manovella"}`;
          b.querySelector("small")!.textContent = `scarto medio ${fmt(r.mean, 2)} mm, massimo ${fmt(r.max, 2)} mm`;
          b.onclick = () => placeSolution(r);
          grid.append(b);
        });
        out.push(ctx.title("Risultati"), grid, ctx.note("Fai clic per provarli uno alla volta sul foglio. Lo scarto è la distanza tra la traiettoria disegnata e quella ottenuta."));
      }
    }
    return out;
  }
  async function search() {
    const run = ++ctx.goal.run;
    ctx.goal.busy = true; ctx.goal.done = 0; ctx.goal.found = null;
    ctx.setTool("select"); ctx.refresh(); ctx.renderPalette();
    const found = await synthesize(goalCurve(), ctx.goal.closed, async (f) => {
      ctx.goal.done = f;
      const p = $<HTMLProgressElement>("#palette progress");
      if (p) p.value = f;
      await new Promise((r) => setTimeout(r));
      return ctx.goal.run === run;
    });
    if (ctx.goal.run !== run) return;
    ctx.goal.busy = false; ctx.goal.found = found; ctx.goal.placed.clear();
    ctx.renderPalette();
  }
  function placeSolution(r: Solution) {
    ctx.edit(() => {
      const old = new Set([...ctx.goal.placed].filter((id) => pointOf(ctx.doc, id)));
      if (old.size) removeItems(ctx.doc, old);
      ctx.goal.placed = new Set(mergeDoc(ctx.doc, r.doc, 0, 0));
      ctx.sel.clear();
    });
    ctx.fit();
  }

  // --- varianti --------------------------------------------------------------------------
  /** sfondo, scheletro ed elenco dei livelli appartengono al foglio, non alla variante */
  const plain = (d: MechDoc): MechDoc => { const { background: _, skeleton: __, skeletonOff: ____, skeletonFront: _____, walls: ______, layers: ___, ...rest } = structuredClone(d); return { ...rest, variants: [] }; };
  function variantPalette(): Node[] {
    const add = ctx.button("Salva come variante", () => {
      ctx.edit(() => { let n = 1; while (ctx.doc.variants.some((v) => v.name === `Variante ${n}`)) n++; ctx.doc.variants.push({ id: newId(ctx.doc, "v"), name: `Variante ${n}`, doc: plain(ctx.doc) }); });
      ctx.renderPalette();
    }, "primary");
    const list = ctx.doc.variants.map((v) => {
      const name = el("input", { type: "text", value: v.name, maxLength: 60 });
      name.setAttribute("aria-label", "Nome della variante");
      name.onchange = () => { ctx.edit(() => { const t = name.value.trim(); if (!t) return false; ctx.doc.variants.find((x) => x.id === v.id)!.name = t; }); ctx.renderPalette(); };
      const on = ctx.compare === v.id;
      return el("div", { className: `variant${on ? " on" : ""}` }, name, el("div", { className: "row" },
        ctx.button(on ? "Togli confronto" : "Confronta", () => { ctx.compare = on ? null : v.id; if (ctx.compare && !ctx.reference()) { ctx.compare = null; ctx.toast("Questa variante non si muove: non si può confrontare"); } ctx.renderPalette(); ctx.refresh(); }),
        ctx.button("Apri", () => { ctx.edit(() => { const { variants, background, skeleton, skeletonOff, skeletonFront, walls, layers } = ctx.doc; ctx.doc = { ...structuredClone(v.doc), name: ctx.doc.name, variants, ...(background ? { background } : {}), ...(skeleton ? { skeleton } : {}), ...(skeletonOff ? { skeletonOff } : {}), ...(skeletonFront ? { skeletonFront } : {}), ...(walls ? { walls } : {}), ...(layers ? { layers } : {}) }; ctx.sel.clear(); }, false, true); ctx.renderPalette(); ctx.fit(); }),
        ctx.button("Elimina", () => { ctx.edit(() => { ctx.doc.variants = ctx.doc.variants.filter((x) => x.id !== v.id); }); ctx.renderPalette(); }, "danger")));
    });
    return [ctx.title("Varianti"), el("div", { className: "stack" }, add, ...list),
      ctx.note("Salva il meccanismo, cambialo e premi Confronta: la variante compare tratteggiata nel disegno e nei grafici, con i valori affiancati nei Risultati."), ...(list.length ? [ctx.note("Apri sostituisce il meccanismo sul foglio. Ctrl+Z torna indietro.")] : [])];
  }

  // --- scheletro di riferimento --------------------------------------------------------------
  function skeletonPalette(): Node[] {
    const k = ctx.doc.skeleton, out: Node[] = [ctx.title("Scheletro di riferimento"),
      ctx.note("Linee, circonferenze, archi, rettangoli e poligoni quotati, su cui posizionare gli elementi. Non entra nel calcolo del moto.")];
    const stack = el("div", { className: "stack" }, ctx.button(k ? "Modifica scheletro" : "Disegna scheletro", () => ctx.editSkeleton(), "primary"), ctx.button("Importa DXF…", () => ctx.editSkeleton(true)));
    out.push(stack);
    if (!k) return out;
    const n = freedom({ points: [], slots: [], sketch: k, world: true }).dof, count = (v: number, one: string, many: string): string[] => (v ? [`${v} ${v === 1 ? one : many}`] : []);
    stack.append(ctx.check("Mostra sul foglio", !ctx.doc.skeletonOff, ctx.showSkeleton), ctx.check("In primo piano", !!ctx.doc.skeletonFront, ctx.raiseSkeleton));
    const rm = ctx.button("Elimina scheletro", () => { ctx.edit(() => { delete ctx.doc.skeleton; }); ctx.renderPalette(); }, "danger");
    stack.append(rm);
    out.push(ctx.note(`${[...count(k.lines.length, "linea", "linee"), ...count(k.circles.length, "circonferenza", "circonferenze"), ...count(k.arcs.length, "arco", "archi"), ...count(k.nodes.filter((x) => x.mark).length, "punto", "punti"), ...count(k.refs?.length ?? 0, "geometria importata", "geometrie importate")].join(", ")}. ${!k.nodes.length ? "" : n ? `${n === 1 ? "Manca 1 quota" : `Mancano ${n} quote`} per definirlo del tutto.` : "Definito del tutto."}`),
      ctx.note("Sul foglio non si può selezionare né spostare. Aste, cerniere, corsoi e punti si agganciano a estremi, centri, punti medi, quadranti e incroci, poi alle linee. Alt sospende l'aggancio."));
    return out;
  }

  // --- immagine di sfondo ------------------------------------------------------------------
  function imagePalette(): Node[] {
    const g = ctx.doc.background, pick = ctx.button(g ? "Cambia immagine…" : "Scegli immagine…", () => $<HTMLInputElement>("#image-input").click(), g ? "" : "primary");
    const out: Node[] = [ctx.title("Immagine di sfondo"), ctx.note("Una foto o un disegno da ricalcare. Resta nel progetto e nel file.")];
    const stack = el("div", { className: "stack" }, pick);
    out.push(stack);
    if (!g) return out;
    const get = () => ctx.doc.background!, again = <T>(fn: (n: number) => T) => (n: number) => { fn(n); queueMicrotask(ctx.renderPalette); };
    const op = el("input", { type: "range", min: 5, max: 100, value: Math.round(g.opacity * 100) });
    op.oninput = () => { ctx.backdrop.querySelector("image")?.setAttribute("opacity", String(Number(op.value) / 100)); };
    op.onchange = () => ctx.edit(() => { get().opacity = Number(op.value) / 100; });
    stack.append(ctx.button("Sposta trascinando", () => { ctx.setTool("image"); ctx.refresh(); }), ctx.button("Imposta la scala…", () => { ctx.calib = []; ctx.setTool("calibrate"); ctx.refresh(); ctx.renderPalette(); }));
    if (ctx.calib.length === 2) stack.append(ctx.field("Distanza", dist(ctx.calib[0]!, ctx.calib[1]!), "mm", (n) => {
      const b = get(), [a, c] = ctx.calib as [Pt, Pt], k = n / dist(a, c);
      b.x = a.x + (b.x - a.x) * k; b.y = a.y + (b.y - a.y) * k; b.width *= k;
      ctx.calib = []; ctx.setTool("select"); queueMicrotask(() => { ctx.renderPalette(); ctx.fit(); });
    }, (n) => n > 0, "Distanza reale", ctx.edit, null), ctx.note("Scrivi la distanza reale tra i due punti e premi Invio."));
    stack.append(ctx.field("X", g.x, "mm", again((n) => { get().x = n; }), Number.isFinite, "X dello sfondo"), ctx.field("Y", g.y, "mm", again((n) => { get().y = n; }), Number.isFinite, "Y dello sfondo"),
      ctx.field("Larghezza", g.width, "mm", again((n) => { get().width = n; }), (n) => n > 0, "Larghezza dello sfondo"),
      el("label", { className: "field" }, el("span", { textContent: "Opacità" }), op),
      ctx.button("Togli immagine", () => { ctx.edit(() => { delete ctx.doc.background; }); ctx.calib = []; ctx.renderPalette(); }, "danger"));
    return out;
  }

  function insert(src: MechDoc) {
    if (!ctx.doc.points.length && !ctx.doc.skeleton && !ctx.doc.background && !ctx.doc.layers) { src = { ...src }; ctx.open(src, null, true); return; }
    ctx.edit(() => {
      const a = bounds(ctx.doc.points), b = bounds(src.points)!;
      ctx.sel = new Set(mergeDoc(ctx.doc, src, a ? Math.ceil((a.x1 - b.x0 + 60) / 10) * 10 : 0, 0));
    });
    ctx.fit();
  }

  return { goalCurve, skeletonPalette, synthPalette, variantPalette, imagePalette, insert, goalChanged };
}
