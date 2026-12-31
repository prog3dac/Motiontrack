/** Finestra sopra il foglio, da spostare per la barra e ridimensionare dai bordi. Ricorda posto e misura. */
export interface Box { x: number; y: number; w: number; h: number }
interface Options {
  /** elemento per cui si trascina la finestra */
  handle: HTMLElement;
  key: string;
  min: { w: number; h: number };
  /** posto e misura finché non li si cambia */
  start: () => Box;
  /** area che riempie quando è ingrandita */
  room: () => Box;
}
const EDGES = ["n", "s", "w", "e", "nw", "ne", "sw", "se"];

export class Pane {
  /** come l'ha messa chi la usa; null è il posto di partenza */
  private box: Box | null = null;
  big = false;
  constructor(private root: HTMLElement, private o: Options) {
    try { const b = JSON.parse(localStorage.getItem(o.key) ?? "null") as Box | null; if (b && [b.x, b.y, b.w, b.h].every(Number.isFinite)) this.box = b; } catch { /* nessuna memoria: resta il posto di partenza */ }
    for (const e of EDGES) {
      const d = document.createElement("div");
      d.className = "pane-edge"; d.dataset.edge = e;
      this.drag(d, (b, dx, dy) => {
        // si ferma al minimo senza trascinarsi dietro il bordo opposto
        if (e.includes("w")) { const w = Math.max(o.min.w, b.w - dx); b.x += b.w - w; b.w = w; }
        if (e.includes("e")) b.w = Math.max(o.min.w, b.w + dx);
        if (e.includes("n")) { const h = Math.max(o.min.h, b.h - dy); b.y += b.h - h; b.h = h; }
        if (e.includes("s")) b.h = Math.max(o.min.h, b.h + dy);
      });
      root.append(d);
    }
    this.drag(o.handle, (b, dx, dy) => { b.x += dx; b.y += dy; });
    o.handle.addEventListener("dblclick", (e) => { if (!this.busy(e)) this.fill(!this.big); });
    window.addEventListener("resize", () => this.place());
  }
  private busy = (e: Event) => !!(e.target as Element).closest("button, input, select, label");
  private drag(el: HTMLElement, fn: (b: Box, dx: number, dy: number) => void) {
    let from: { x: number; y: number; box: Box; on: boolean } | null = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.button || this.busy(e)) return;
      const r = this.root.getBoundingClientRect();
      from = { x: e.clientX, y: e.clientY, box: { x: r.left, y: r.top, w: r.width, h: r.height }, on: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.on && Math.hypot(dx, dy) < 3) return;
      from.on = true;
      this.big = false;
      this.box = { ...from.box };
      fn(this.box, dx, dy);
      this.place();
    });
    const end = () => {
      if (from?.on) { this.box = this.now(); try { localStorage.setItem(this.o.key, JSON.stringify(this.box)); } catch { /* nessuna memoria */ } }
      from = null;
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }
  private now(): Box { const r = this.root.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  fill(on: boolean) { this.big = on; this.place(); }
  /** la mette al suo posto, sempre dentro lo schermo */
  place() {
    if (this.root.hidden) return;
    const b = this.big ? this.o.room() : this.box ?? this.o.start(), W = innerWidth, H = innerHeight, w = Math.min(W - 8, Math.max(this.o.min.w, b.w)), h = Math.min(H - 8, Math.max(this.o.min.h, b.h)), s = this.root.style;
    s.width = `${w}px`; s.height = `${h}px`;
    s.left = `${Math.max(4, Math.min(b.x, W - w - 4))}px`; s.top = `${Math.max(4, Math.min(b.y, H - h - 4))}px`;
    this.root.classList.toggle("big", this.big);
  }
}
