/** Percorso di una traiettoria a tabella, nella finestra Tratti: i punti si trascinano, due clic ne aggiungono uno. */
import { dropPoint, geoOf, insertPoint, spotName, type Route, routeWay } from "../model/route";
import type { MotionStep } from "../model/doc";
import { fastCorners } from "../sim/route";
import type { Lane } from "../sim/lanes";

type Change = (r: Route) => (number | null)[] | void;
export interface RouteHost { begin: () => void; live: (l: Lane, fn: Change) => void; apply: (l: Lane, fn: Change) => void; end: (keep: boolean) => void; draw: () => void; snap: () => boolean; toast: (t: string) => void }
interface Pull { i: number; x: number; y: number; from: [number, number]; on: boolean; tip: string; lines: [number | null, number | null] }

const dec = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",").replace("-", "−");
export class RouteView {
  private lane: Lane | null = null;
  private sel = 0;
  private pull: Pull | null = null;
  private fit = { k: 1, ox: 0, oy: 0 };
  private tap: { t: number; x: number; y: number } | null = null;
  constructor(private readonly svg: SVGSVGElement, private readonly host: RouteHost) {
    svg.addEventListener("pointerdown", (e) => this.down(e));
    svg.addEventListener("pointermove", (e) => this.move(e));
    svg.addEventListener("pointerup", () => this.up(true));
    svg.addEventListener("pointercancel", () => this.up(false));
    svg.addEventListener("keydown", (e) => this.key(e));
  }
  get busy() { return !!this.pull?.on; }
  hide() { this.svg.toggleAttribute("hidden", true); this.lane = null; }
  /** `part` è il pezzo di percorso fatto nel tratto scelto, `s` il punto in cui si è adesso */
  draw(l: Lane, color: string, part: [number, number], s: number) {
    if (this.lane?.id !== l.id) this.sel = 0;
    this.lane = l;
    this.svg.toggleAttribute("hidden", false);
    const r = l.route!, g = geoOf(r), W = this.svg.clientWidth || 400, H = this.svg.clientHeight || 200, way = routeWay(r), pts = [{ x: 0, y: 0 }, ...r.points];
    this.sel = Math.min(this.sel, r.points.length);
    // la scala resta ferma mentre si trascina
    if (!this.pull?.on) {
      const all = [...way, ...pts], xs = all.map((p) => p.x), ys = all.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((W - 90) / Math.max(1, x1 - x0), (H - 64) / Math.max(1, y1 - y0));
      this.fit = { k, ox: W / 2 - ((x0 + x1) / 2) * k, oy: H / 2 + 8 + ((y0 + y1) / 2) * k };
    }
    const { k, ox, oy } = this.fit, P = (p: { x: number; y: number }) => `${(ox + p.x * k).toFixed(1)} ${(oy - p.y * k).toFixed(1)}`, path = (q: { x: number; y: number }[]) => `M${q.map(P).join("L")}`;
    let o = `<text class="tl-name" x="12" y="20" style="fill:${color}">Percorso</text><text class="g-text" x="${W - 10}" y="20" text-anchor="end">X, Y in mm · due clic aggiungono un punto</text>`;
    if (this.pull?.on) { const [gx, gy] = this.pull.lines; if (gx !== null) o += `<line class="tl-guide" x1="${ox + gx * k}" x2="${ox + gx * k}" y1="26" y2="${H}"/>`; if (gy !== null) o += `<line class="tl-guide" x1="0" x2="${W}" y1="${oy - gy * k}" y2="${oy - gy * k}"/>`; }
    o += `<path class="tl-curve" stroke="${color}" d="${path(way)}"/>`;
    if (Math.abs(part[1] - part[0]) > 1e-6) o += `<path class="tl-on" stroke-width="5" d="${path(Array.from({ length: 121 }, (_, i) => g.at(part[0] + (part[1] - part[0]) * Math.min(1 - 1e-9, i / 120))))}"/>`;
    o += `<path class="tl-hit" data-way="1" d="${path(way)}"/>`;
    const bad = new Set(fastCorners(r, l.law as MotionStep[]).map((x) => x.node)), seen = new Map<string, string[]>();
    pts.forEach((p, i) => { const key = P(p); seen.set(key, [...(seen.get(key) ?? []), spotName(i)]); });
    for (const i of [...pts.keys()].filter((j) => j !== this.sel).concat(this.sel)) {
      const [x, y] = P(pts[i]!).split(" ");
      if (bad.has(i)) o += `<circle class="tl-corner" cx="${x}" cy="${y}" r="10"/>`;
      o += `<g class="tl-node${i && i === this.sel ? " on" : ""}${i ? "" : " locked"}" data-node="${i}" style="--c:${color}"><circle class="area" cx="${x}" cy="${y}" r="14"/><circle cx="${x}" cy="${y}" r="${i && i === this.sel ? 6.5 : 4.5}"/></g>`;
    }
    for (const [key, n] of seen) { const [x, y] = key.split(" ").map(Number) as [number, number]; o += `<text class="tl-val" x="${x + 9}" y="${y - 9}">${n.join(", ")}</text>`; }
    const [mx, my] = P(g.at(s)).split(" ");
    o += `<circle class="tl-dot" style="fill:${color}" cx="${mx}" cy="${my}" r="4"/>`;
    if (this.pull?.on) { const [x, y] = P(pts[this.pull.i]!).split(" ").map(Number) as [number, number], w = this.pull.tip.length * 6.8 + 16, tx = Math.min(W - w - 4, Math.max(4, x - w / 2)), ty = Math.max(2, y - 44); o += `<g pointer-events="none"><rect class="tl-tip" x="${tx}" y="${ty}" width="${w}" height="23" rx="6"/><text class="tl-tip-text" x="${tx + w / 2}" y="${ty + 16}" text-anchor="middle">${this.pull.tip}</text></g>`; }
    this.svg.innerHTML = o;
  }
  private down(e: PointerEvent) {
    const t = (e.target as Element).closest<SVGElement>("[data-node], [data-way]"), l = this.lane;
    if (e.button || !l || !t || this.pull) return;
    e.preventDefault();
    this.svg.focus({ preventScroll: true });
    const b = this.svg.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (t.dataset.node === undefined) {
      const now = performance.now(), twice = !!this.tap && now - this.tap.t < 450 && Math.hypot(x - this.tap.x, y - this.tap.y) < 8;
      this.tap = twice ? null : { t: now, x, y };
      if (!twice) return;
      const g = geoOf(l.route!), { k, ox, oy } = this.fit;
      let s = 0, best = Infinity;
      for (let i = 1; i < 600; i++) { const q = g.at((g.L * i) / 600), d = Math.hypot(ox + q.x * k - x, oy - q.y * k - y); if (d < best) { best = d; s = (g.L * i) / 600; } }
      this.host.apply(l, (r) => { const o = insertPoint(r, s); this.sel = o.at; return o.keep; });
      this.host.draw();
      return;
    }
    const i = Number(t.dataset.node);
    this.sel = i;
    if (!i) { this.host.toast("P0 è la partenza: sta nella posizione disegnata e non si sposta"); this.host.draw(); return; }
    const p = l.route!.points[i - 1]!;
    this.svg.setPointerCapture(e.pointerId);
    this.pull = { i, x, y, from: [p.x, p.y], on: false, tip: "", lines: [null, null] };
    this.host.draw();
  }
  /** un passo tondo vicino a un pixel */
  private step() { const mm = 1 / this.fit.k, d = 10 ** Math.floor(Math.log10(mm)); return Math.max(0.1, [1, 2, 5, 10].find((q) => q * d >= mm * 0.999)! * d); }
  private move(e: PointerEvent) {
    const p = this.pull, l = this.lane;
    if (!p || !l) return;
    const b = this.svg.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, q = e.altKey ? 0.1 : Math.max(0.5, this.step()), { k } = this.fit;
    if (!p.on) { if (Math.hypot(x - p.x, y - p.y) < 4) return; p.on = true; this.host.begin(); }
    const want = [p.from[0] + (x - p.x) / k, p.from[1] - (y - p.y) / k], others = [[0, 0], ...l.route!.points.filter((_, j) => j !== p.i - 1).map((z) => [z.x, z.y])];
    const to = ([0, 1] as const).map((c) => {
      let v = Math.round(Math.round(want[c]! / q) * q * 1e6) / 1e6, near = 7 / k;
      p.lines[c] = null;
      if (this.host.snap() && !e.altKey) for (const z of others) { const d = Math.abs(z[c]! - want[c]!); if (d < near) { near = d; v = p.lines[c] = z[c]!; } }
      return v || 0;
    });
    p.tip = `${spotName(p.i)}: X ${dec(to[0]!)} · Y ${dec(to[1]!)} mm`;
    this.host.live(l, (r) => { r.points[p.i - 1] = { x: to[0]!, y: to[1]! }; });
    this.host.draw();
  }
  private up(keep: boolean) { const p = this.pull; this.pull = null; if (p?.on) this.host.end(keep); }
  private key(e: KeyboardEvent) {
    const l = this.lane, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key], del = e.key === "Delete" || e.key === "Backspace";
    if (e.key === "Escape" && this.pull) { e.stopPropagation(); this.up(false); return; }
    if (!l || e.ctrlKey || e.metaKey || !(way || del)) return;
    e.preventDefault(); e.stopPropagation();
    if (this.pull) return;
    const i = this.sel, f = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    if (!i) { this.host.toast("Scegli prima un punto: la partenza P0 non si sposta e non si toglie"); return; }
    if (del) this.host.apply(l, (r) => { const keep = dropPoint(r, i); this.sel = i - 1; return keep; });
    else this.host.apply(l, (r) => { const p = r.points[i - 1]!; p.x = Math.round((p.x + way![0] * f) * 1e6) / 1e6; p.y = Math.round((p.y + way![1] * f) * 1e6) / 1e6; });
    this.host.draw();
  }
}
