/** Che cosa c'è sotto il puntatore. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { type Hit, HIT } from "./shared";
import { hull, partFrame, type Pt } from "../render";
import { camMotion, camPlace, camShape } from "../../sim/cam";
import { arms } from "../../model/torsion";
import { nearestInSlot, slotPath } from "../../model/slots";
import { isInside, outlineOf } from "../../model/refs";
import { contourOf } from "../../model/outline";
import { dist, isCamBody, linkOf, type MBelt, type MCam, type MCylinder, type MLink, type MPoint, type MSlot, type MSpring, type MTorsion, pointOf } from "../../model/doc";
import { beltRun } from "../../model/belts";
import type { Ctx } from "./ctx";

export function hitTools(ctx: Ctx) {
  // --- ricerca sotto il puntatore -------------------------------------------------------------
  function hitPoint(w: Pt, except?: ReadonlySet<string>): MPoint | null {
    const pos = ctx.posAt(ctx.sample());
    let best: MPoint | null = null, d = HIT / ctx.view.k;
    // tra punti sovrapposti si prende quello dell'elemento scelto
    const mine = ctx.selPoints();
    for (const p of ctx.shown(ctx.doc.points)) { if (except?.has(p.id)) continue; const e = dist(pos(p.id), w); if (e < d - 1e-9 || (best && Math.abs(e - d) <= 1e-9 && mine.has(p.id) && !mine.has(best.id))) { d = e; best = p; } }
    return best;
  }
  function hitLinks(w: Pt): MLink[] {
    const pos = ctx.posAt(ctx.sample()), found: { l: MLink; d: number }[] = [];
    for (const l of ctx.shown(ctx.doc.links)) {
      if (isCamBody(ctx.doc, l)) continue;
      const h = hull(l.points.map(pos));
      let d = Infinity, inside = h.length > 2;
      h.forEach((a, i) => {
        const b = h[(i + 1) % h.length]!, L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
        d = Math.min(d, Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)));
        if ((b.x - a.x) * (w.y - a.y) - (b.y - a.y) * (w.x - a.x) < 0) inside = false;
      });
      const c = !inside && ctx.opts.outlines ? contourOf(ctx.doc, l) : null;
      if (c) { const { o, turn } = partFrame(l, pos), x = w.x - o.x, y = w.y - o.y, cs = Math.cos(turn), sn = Math.sin(turn); inside = d > 5 / ctx.view.k && isInside(outlineOf(c).polys, { x: x * cs + y * sn, y: y * cs - x * sn }); }
      if (inside || d < 9 / ctx.view.k) found.push({ l, d: inside ? 5 / ctx.view.k : d });
    }
    return found.sort((a, b) => a.d - b.d).map((f) => f.l);
  }
  const hit = (w: Pt): Hit => { const p = hitPoint(w); if (p) return { type: "point", p }; const c = hitCylinder(w); if (c) return { type: "cylinder", c }; const r = hitSpring(w); if (r) return { type: "spring", r, at: w }; const o = hitTorsion(w); if (o) return { type: "torsion", t: o, at: w }; const s = hitSlot(w); if (s) return { type: "slot", s }; const l = hitLinks(w)[0]; if (l) return { type: "link", l }; const t = hitBelt(w, true); if (t) return { type: "belt", b: t }; const k = hitCam(w); if (k) return { type: "cam", k }; const b = hitBelt(w); return b ? { type: "belt", b } : null; };
  const hitId = (h: Hit) => (!h ? null : h.type === "point" ? h.p.id : h.type === "link" ? h.l.id : h.type === "cylinder" ? h.c.id : h.type === "spring" ? h.r.id : h.type === "torsion" ? h.t.id : h.type === "slot" ? h.s.id : h.type === "belt" ? h.b.id : h.k.id);
  /** trasmissione sotto il puntatore: una puleggia o la cinghia. Con `edge` solo il bordo delle pulegge e la cinghia, che si scelgono anche sopra una camma */
  function hitBelt(w: Pt, edge = false): MBelt | undefined {
    return ctx.shown(ctx.doc.belts).find((b) => {
      const run = beltRun(ctx.doc, b), near = 7 / ctx.view.k;
      return b.wheels.some((x) => { const r = dist(pointOf(ctx.doc, x.point)!, w) - x.d / 2; return r < near && (!edge || r > -near); }) || (typeof run !== "string" && run.stops.some((x, i, all) => dist(nearestInSlot(slotPath(x.to, all[(i + 1) % all.length]!.from), w), w) < near));
    });
  }
  const pathOfSlot = (k: MSlot, pos: (id: string) => Pt = (id) => pointOf(ctx.doc, id)!) => slotPath(pos(k.a), pos(k.b), k.c ? pos(k.c) : undefined);
  /** camma sotto il puntatore: dentro il suo profilo */
  function hitCam(w: Pt): MCam | undefined {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.cams).find((c) => {
      const m = camMotion(ctx.doc, c);
      if (!m || !(m.base > 0)) return false;
      const to = camPlace(ctx.doc, c, m, pos);
      return camShape(c, m, 3).solids.some(([edge]) => {
        const p = edge!.map(to);
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a.y > w.y !== b.y > w.y && w.x < ((b.x - a.x) * (w.y - a.y)) / (b.y - a.y) + a.x) inside = !inside; }
        return inside;
      });
    });
  }
  /** asola sotto il puntatore, escluse quelle dei corpi che contengono il punto `not` */
  function hitSlot(w: Pt, not?: string): MSlot | undefined {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.slots).find((k) => !(not && linkOf(ctx.doc, k.link)!.points.includes(not)) && dist(nearestInSlot(pathOfSlot(k, pos), w), w) < Math.max(k.width / 2, 6 / ctx.view.k));
  }
  /** la spira attorno alla cerniera, o il braccio fisso */
  function hitTorsion(w: Pt): MTorsion | undefined {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.torsions).find((t) => {
      const q = pos(t.at), r = Math.hypot(w.x - q.x, w.y - q.y) * ctx.view.k, th = (arms(ctx.doc, t, pos).a * Math.PI) / 180;
      return (r > HIT && r < 31) || (r >= 31 && r < 53 && Math.abs((w.x - q.x) * Math.sin(th) - (w.y - q.y) * Math.cos(th)) * ctx.view.k < 7 && (w.x - q.x) * Math.cos(th) + (w.y - q.y) * Math.sin(th) > 0);
    });
  }
  function hitSpring(w: Pt): MSpring | undefined {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.springs).find((r) => {
      const a = pos(r.a), b = pos(r.b), L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)) < 10 / ctx.view.k;
    });
  }
  function hitCylinder(w: Pt): MCylinder | undefined {
    const pos = ctx.posAt(ctx.sample());
    return ctx.shown(ctx.doc.cylinders).find((c) => {
      const a = pos(c.a), b = pos(c.b), L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((w.x - a.x) * (b.x - a.x) + (w.y - a.y) * (b.y - a.y)) / L2));
      return Math.hypot(w.x - a.x - t * (b.x - a.x), w.y - a.y - t * (b.y - a.y)) < 10 / ctx.view.k;
    });
  }

  return { pathOfSlot, hit, hitSlot, hitLinks, hitPoint, hitId };
}
