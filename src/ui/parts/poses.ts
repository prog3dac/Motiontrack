/** Ricerca da 3 posizioni: si disegnano sul foglio tre posizioni di un pezzo e si cercano i quadrilateri che lo portano. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { $, el, HIT, keepOpen } from "./shared";
import { fmt, type Pt, thumbnail } from "../render";
import { fitPoses, GOOD_MU, place, type Pose, type PoseSolution, type Zone } from "../../sim/poses";
import { dist, mergeDoc, pointOf, removeItems } from "../../model/doc";
import type { Ctx } from "./ctx";

export function poseTools(ctx: Ctx) {
  /** `wide`: distanza degli attacchi scritta a mano; finché non lo è, segue la lunghezza */
  let poses: Pose[] = [], length = 0, reach = 0, wide = false, zone: Zone | null = null;
  let busy = false, run = 0, found: PoseSolution[] | null = null, why = "", placed = new Set<string>(), open = false;
  /** che cosa si sta trascinando: una posizione nuova, una che c'è già (tutta o solo la direzione), o la zona dei supporti */
  let grab: { what: "new" | "move" | "turn" | "zone"; i: number; from: Pt; was: Pose | null } | null = null;
  const half = () => Number((length / 2).toPrecision(2));
  const end = (p: Pose): Pt => place(p, length, 0);
  const stale = () => { found = null; why = ""; busy = false; run++; placed = new Set(); };
  function poseChanged() { stale(); ctx.renderPalette(); ctx.render(); }
  /** foglio nuovo: posizioni e risultati erano dell'altro */
  function poseReset() { poses = []; length = reach = 0; wide = false; zone = null; grab = null; stale(); }
  const posePoints = (): Pt[] => [...poses.flatMap((p) => [{ x: p.x, y: p.y }, end(p)]), ...(zone ? [{ x: zone.x0, y: zone.y0 }, { x: zone.x1, y: zone.y1 }] : [])];

  // --- puntatore
  function poseDown(w: Pt, e: { altKey: boolean }): boolean {
    if (ctx.tool === "zone") { grab = { what: "zone", i: 0, from: w, was: null }; return true; }
    const near = HIT / ctx.view.k, by = (f: (p: Pose) => Pt) => poses.findIndex((p) => dist(f(p), w) < near), a = by((p) => p), b = by(end);
    if (a >= 0 || b >= 0) { const i = a >= 0 ? a : b; grab = { what: a >= 0 ? "move" : "turn", i, from: w, was: { ...poses[i]! } }; return true; }
    if (poses.length === 3) { ctx.toast("Le tre posizioni ci sono già: trascina i loro estremi per correggerle"); return false; }
    grab = { what: "new", i: poses.length, from: ctx.snapPt(w, e), was: null };
    return true;
  }
  function poseMove(w: Pt, e: { altKey: boolean }) {
    if (!grab) return;
    const { from, was, i, what } = grab, to = ctx.snapPt(w, e);
    if (what === "zone") zone = { x0: Math.min(from.x, w.x), y0: Math.min(from.y, w.y), x1: Math.max(from.x, w.x), y1: Math.max(from.y, w.y) };
    else if (what === "move") poses[i] = { ...was!, x: to.x, y: to.y };
    else {
      const o = was ?? from, d = dist(o, to);
      if (d * ctx.view.k < 6) return;
      // la lunghezza la dà la prima posizione: dopo, il pezzo è sempre quello
      if (what === "new" && !i) length = d;
      poses[i] = { x: o.x, y: o.y, a: Math.atan2(to.y - o.y, to.x - o.x) };
    }
    if (found) stale();
    ctx.render();
  }
  function poseUp(cancel: boolean) {
    const g = grab;
    grab = null;
    if (!g) return;
    if (cancel) { if (g.what === "new") poses.length = g.i; else if (g.was) poses[g.i] = g.was; }
    else if (g.what === "zone") { if (zone && Math.min(zone.x1 - zone.x0, zone.y1 - zone.y0) * ctx.view.k < 6) zone = null; ctx.setTool("select"); }
    else if (g.what === "new") {
      // un clic senza trascinare mette il pezzo parallelo a quello di prima
      if (!poses[g.i] && g.i) poses[g.i] = { x: g.from.x, y: g.from.y, a: poses[g.i - 1]!.a };
      if (!poses.length) ctx.toast("Trascina da un estremo all'altro del pezzo");
      if (g.i === 0 && poses.length && !wide) reach = half();
      if (poses.length === 3) ctx.setTool("select");
    }
    poseChanged(); ctx.refresh();
  }
  function poseTag(): string {
    const k = 1 / ctx.view.k;
    let s = zone ? `<rect class="m-zone" x="${zone.x0}" y="${-zone.y1}" width="${zone.x1 - zone.x0}" height="${zone.y1 - zone.y0}"/>` : "";
    poses.forEach((p, i) => {
      const b = end(p), m = place(p, length / 2, 0);
      s += `<path class="m-pose" d="M${p.x} ${-p.y}L${b.x} ${-b.y}"/><circle class="m-vertex" cx="${p.x}" cy="${-p.y}" r="${4.5 * k}"/><circle class="m-pose-end" stroke-width="${2 * k}" cx="${b.x}" cy="${-b.y}" r="${4 * k}"/>`
        + `<circle class="m-pose-end" stroke-width="${1.4 * k}" cx="${m.x}" cy="${-m.y}" r="${9 * k}"/><text class="m-pose-n" x="${m.x}" y="${-m.y + 4.2 * k}" font-size="${12 * k}">${i + 1}</text>`;
    });
    return s;
  }

  // --- palette
  function posePalette(): Node[] {
    const n = poses.length, stack = el("div", { className: "stack" });
    const out: Node[] = [ctx.title("Ricerca da 3 posizioni"), ctx.note("Per sportelli e ribaltatori: disegna il pezzo in tre posizioni e Motiontrack cerca i quadrilateri che ce lo portano, nell'ordine 1, 2, 3."), stack];
    const draw = ctx.button(!n ? "Disegna le posizioni" : n < 3 ? `Disegna la posizione ${n + 1}` : "Ridisegna le posizioni", () => { if (n === 3) { poses = []; poseChanged(); } ctx.setTool("pose"); ctx.refresh(); });
    stack.append(draw);
    if (n) {
      if (n === 3) stack.append(ctx.button("Correggi trascinando", () => { ctx.setTool("pose"); ctx.refresh(); }));
      const now = <T>(fn: (v: T) => void) => (v: T) => { fn(v); stale(); queueMicrotask(() => { ctx.renderPalette(); ctx.render(); }); };
      const free = (fn: () => boolean | void) => { fn(); };
      const more = el("details", { open }, el("summary", { textContent: "Misure delle posizioni" }),
        ctx.field("Lunghezza del pezzo", length, "mm", now((v) => { length = v; if (!wide) reach = half(); }), (v) => v > 0, "Lunghezza del pezzo", free),
        ...poses.flatMap((p, i) => [ctx.h3(`Posizione ${i + 1}`),
          ctx.field("X", p.x, "mm", now((v) => { p.x = v; }), Number.isFinite, `X posizione ${i + 1}`, free), ctx.field("Y", p.y, "mm", now((v) => { p.y = v; }), Number.isFinite, `Y posizione ${i + 1}`, free),
          ctx.field("Angolo", (p.a * 180) / Math.PI, "°", now((v) => { p.a = (v * Math.PI) / 180; }), Number.isFinite, `Angolo posizione ${i + 1}`, free)]));
      keepOpen(more, (on) => { open = on; });
      stack.append(more);
    }
    if (n === 3) {
      stack.append(ctx.field("Attacchi entro", reach, "mm", (v) => { reach = v; wide = true; stale(); queueMicrotask(ctx.renderPalette); }, (v) => v > 0, "Attacchi entro", (fn) => { fn(); }),
        ctx.button(zone ? "Ridisegna la zona dei supporti" : "Limita la zona dei supporti", () => { ctx.setTool("zone"); ctx.refresh(); }));
      if (zone) stack.append(ctx.button("Togli la zona", () => { zone = null; poseChanged(); }));
      stack.append(ctx.button(busy ? "Interrompi" : "Cerca quadrilateri", () => { if (busy) poseChanged(); else void search(); }, "primary"));
    }
    if (found) {
      if (!found.length) out.push(ctx.note(`Nessun risultato: ${why}.`));
      else {
        const grid = el("div", { className: "palette-grid" });
        found.forEach((r, i) => {
          const b = el("button", { className: "palette-item", title: "Metti questo meccanismo nel foglio al posto dell'ultimo provato" });
          b.innerHTML = `${thumbnail(r.doc, 88, 62)}<b></b><small></small>`;
          b.querySelector("b")!.textContent = `${i + 1}. ${r.kind === "hinge" ? "Cerniera semplice" : "Quadrilatero"}`;
          b.querySelector("small")!.textContent = `${r.kind === "hinge" ? "" : `trasmissione minima ${fmt(r.mu, 0)}°${r.mu < GOOD_MU ? ", spinge male" : ""}, `}motore ${fmt(Math.abs(r.turn), 0)}°`;
          b.onclick = () => put(r);
          grid.append(b);
        });
        out.push(ctx.title("Quadrilateri trovati"), grid,
          ...(found[0]!.kind === "hinge" ? [ctx.note("Le tre posizioni sono una rotazione attorno a un punto fisso: basta una cerniera, il quadrilatero è di troppo.")] : []),
          ctx.note("Fai clic per provarli uno alla volta sul foglio, poi premi Simula. Il meccanismo è disegnato nella posizione 1 e il motore lo porta alla 3 e indietro. Più la trasmissione è vicina a 90°, meglio spinge."));
      }
    }
    return out;
  }
  async function search() {
    const mine = ++run;
    busy = true; found = null; why = ""; placed = new Set();
    ctx.setTool("select"); ctx.refresh(); ctx.renderPalette();
    const r = await fitPoses(poses.map((p) => ({ ...p })) as [Pose, Pose, Pose], length, { reach, ...(zone ? { zone } : {}) }, async () => { await new Promise((ok) => setTimeout(ok)); return run === mine; });
    if (run !== mine) return;
    busy = false; found = r.found; why = r.why ?? "";
    ctx.renderPalette();
    $("#palette .palette-grid:last-of-type")?.scrollIntoView({ block: "nearest" });
  }
  function put(r: PoseSolution) {
    ctx.edit(() => {
      const old = new Set([...placed].filter((id) => pointOf(ctx.doc, id)));
      if (old.size) removeItems(ctx.doc, old);
      placed = new Set(mergeDoc(ctx.doc, r.doc, 0, 0));
      ctx.sel.clear();
    });
    ctx.fit();
  }

  return { poseDown, poseMove, poseUp, poseTag, posePalette, poseReset, posePoints };
}
