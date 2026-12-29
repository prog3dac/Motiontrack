/** Finestra di importazione di un DXF: layer, unità e posizione, con le dimensioni che ne risultano. */
import { type DxfFile, dxfExtent, dxfRefs, dxfText, MAX_REFS, readDxf, UNITS } from "../model/dxfread";
import { refPath, type RefShape } from "../model/refs";
import { fmt } from "./render";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: (Node | string)[]) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const count = (n: number) => n.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
export const geometries = (n: number) => (n === 1 ? "1 geometria" : `${count(n)} geometrie`);

/** fa scegliere un file e poi che cosa prenderne. `room`: quante geometrie ci stanno ancora */
export function pickDxf(room: number, take: (list: RefShape[]) => void, fail: (why: string) => void): void {
  const input = el("input", { type: "file", accept: ".dxf" });
  input.id = "dxf-input"; input.hidden = true;
  document.querySelector("#dxf-input")?.remove();
  document.body.append(input);
  input.oncancel = () => input.remove();
  input.onchange = async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    try {
      const file = readDxf(dxfText(new Uint8Array(await f.arrayBuffer())));
      if (!file.items.length) throw new Error(`non contiene geometrie${file.skipped.length ? `, solo ${lost(file)}` : ""}`);
      ask(f.name, file, room, take);
    } catch (e) { fail(`DXF non importato: ${(e as Error).message}`); }
  };
  input.click();
}
const lost = (f: DxfFile) => f.skipped.map(([k, n]) => `${k} (${n})`).join(", ");

function ask(name: string, file: DxfFile, room: number, take: (list: RefShape[]) => void): void {
  const on = new Set(file.layers.filter((l) => l.on).map((l) => l.name));
  if (!on.size) for (const l of file.layers) on.add(l.name);
  const unit = el("select", {}, ...UNITS.map(([t, v]) => el("option", { value: String(v), textContent: t }))), place = el("select", {}, el("option", { value: "", textContent: "Come nel file" }), el("option", { value: "1", textContent: "Centrato nell'origine" }));
  unit.value = String(file.unit ?? 1);
  // un disegno preso dall'angolo di una tavola può stare a metri dal meccanismo
  const b0 = dxfExtent(file, on), far = !!b0 && Math.hypot((b0.x0 + b0.x1) / 2, (b0.y0 + b0.y1) / 2) > 5 * Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0);
  if (far) place.value = "1";
  const size = el("p", { className: "dxf-size" }), go = el("button", { type: "button", className: "primary" }), pic = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  pic.setAttribute("class", "dxf-view"); pic.setAttribute("aria-label", "Anteprima");
  size.setAttribute("role", "status");
  let list: RefShape[] = [];
  function update() {
    const b = dxfExtent(file, on), k = Number(unit.value);
    list = b ? dxfRefs(file, { layers: on, unit: k, center: !!place.value }) : [];
    const over = list.length > room;
    size.textContent = !b ? "Scegli almeno un layer." : over ? `${geometries(list.length)}: sono troppe, ${room < MAX_REFS ? "qui ne stanno ancora" : "il massimo è"} ${count(room)}. Togli qualche layer.` : `Dimensioni ${fmt((b.x1 - b.x0) * k, 1)} × ${fmt((b.y1 - b.y0) * k, 1)} mm`;
    size.classList.toggle("bad", over);
    go.textContent = list.length ? `Importa ${geometries(list.length)}` : "Importa"; go.disabled = !list.length || over;
    if (!b) { pic.replaceChildren(); return; }
    const w = b.x1 - b.x0 || 1, h = b.y1 - b.y0 || 1, m = 0.05 * Math.max(w, h);
    pic.setAttribute("viewBox", `${b.x0 - m} ${-b.y1 - m} ${w + 2 * m} ${h + 2 * m}`);
    pic.innerHTML = `<path vector-effect="non-scaling-stroke" d="${file.items.filter((x) => on.has(x.layer)).map((x) => refPath(x.ref)).join("")}"/>`;
  }
  const boxes = file.layers.map((l) => {
    const c = el("input", { type: "checkbox", checked: on.has(l.name) });
    c.onchange = () => { if (c.checked) on.add(l.name); else on.delete(l.name); update(); };
    return { l, c, row: el("label", { className: "check" }, c, el("span", { className: "dxf-layer", textContent: l.name }), el("small", { textContent: `${count(l.count)}${l.on ? "" : " · nascosto nel file"}` })) };
  });
  const every = (v: boolean) => { for (const { l, c } of boxes) { c.checked = v; if (v) on.add(l.name); else on.delete(l.name); } update(); };
  const all = el("button", { type: "button", textContent: "Tutti" }), none = el("button", { type: "button", textContent: "Nessuno" }), quit = el("button", { type: "button", textContent: "Annulla" });
  all.onclick = () => every(true); none.onclick = () => every(false);
  unit.onchange = update; place.onchange = update;
  const note = (t: string) => el("p", { className: "panel-note", textContent: t });
  const box = el("dialog", { className: "dialog wide dxf" }, el("header", {}, el("h2", { textContent: `Importa ${name}` })),
    el("div", { className: "dxf-body" }, pic, el("div", { className: "dxf-side" },
      el("label", { className: "field" }, el("span", { textContent: "Unità" }), unit),
      ...(file.unit ? [] : [note("Il file non dice in che unità è: controlla che le dimensioni siano giuste.")]), size,
      el("label", { className: "field" }, el("span", { textContent: "Posizione" }), place),
      ...(far ? [note("Nel file il disegno è lontano dall'origine.")] : []),
      el("div", { className: "dxf-head" }, el("h3", { textContent: "Layer" }), ...(boxes.length > 1 ? [all, none] : [])), el("div", { className: "dxf-layers" }, ...boxes.map((x) => x.row)),
      ...(file.skipped.length ? [note(`Non importati: ${lost(file)}.`)] : []))),
    el("footer", {}, quit, go));
  box.setAttribute("aria-label", "Importa DXF");
  // i tasti restano qui: sotto c'è un ambiente con le sue scorciatoie
  for (const t of ["keydown", "keyup"]) box.addEventListener(t, (e) => e.stopPropagation());
  box.onclose = () => box.remove();
  quit.onclick = () => box.close();
  go.onclick = () => { box.close(); take(list); };
  document.body.append(box);
  update();
  box.showModal();
  go.focus();
}
