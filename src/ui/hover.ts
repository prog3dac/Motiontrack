/**
 * Informazioni al passaggio del mouse: un riquadro accanto a quello che è indicato, sui pannelli e sul foglio.
 * Con il dito si apre tenendo premuto, e resta finché non si tocca altrove.
 * Non si può toccare e non copre il valore a cui si riferisce. Sparisce appena si preme, si scrive o si scorre.
 */
import { type AskKind, infoFor, type InfoAsk, optionInfo } from "./infos";

export interface Card {
  title: string;
  value?: string;
  text?: string;
  rows?: [string, string][];
  /** voci di un elenco con la loro spiegazione; `on` è quella scelta */
  options?: { name: string; text: string; on: boolean }[];
  /** problema del meccanismo che riguarda l'elemento */
  bad?: string;
  note?: string;
}

const DELAY = 450, AGAIN = 120, LIVE = 150;
/** tutto quello che nei pannelli può avere una spiegazione */
const TARGETS = "[data-info], [data-about], .field, label.check, .cam-law input, .cam-law select, .res tr, .el-list li, #sim-bar label.speed, #examples, #graph-legend, #properties button, #palette .stack button, #layers-window .layers-foot button, .el-side button";
/** colonne accanto a cui si mette il riquadro, per non coprirne i valori */
const COLUMNS = "#side, #palette, .el-side, .el-tools, #layers-window, .menu-body, #ask-box";

const clean = (t: string | null | undefined) => (t ?? "").trim().replace(/\s+/g, " ");
/** testo dell'elemento senza quello dei campi che contiene */
const ownText = (e: Element) => clean([...e.childNodes].filter((n) => !(n instanceof HTMLSelectElement)).map((n) => n.textContent).join(" "));

/** titolo di sezione che precede l'elemento nel suo pannello */
function sectionOf(e: Element, root: Element): string {
  for (let x: Element | null = e; x && x !== root; x = x.parentElement)
    for (let y = x.previousElementSibling; y; y = y.previousElementSibling) if (y.tagName === "H3") return clean(y.textContent);
  return "";
}
function whereOf(e: Element): Pick<InfoAsk, "panel" | "section"> {
  const root = e.closest("#properties, .el-side, #palette, .el-tools, [id]") ?? document.body;
  return { panel: `${root.id} ${clean(root.querySelector("h2, .palette-title")?.textContent)}`, section: sectionOf(e, root) };
}
function selectCard(s: HTMLSelectElement, title: string, text: string | null): Card | null {
  const now = s.selectedOptions[0], every = [...s.options].filter((o) => o.value !== "" || o === now || !/^Scegli/.test(o.text)).map((o) => ({ name: o.text, text: optionInfo(o.text) ?? "", on: o === now }));
  // solo le voci che hanno una spiegazione; se sono tante, quella scelta. Voci con la stessa spiegazione si dicono una volta
  const known = every.filter((o, i) => o.text && (o.on || !every.some((x, j) => x.text === o.text && (x.on || j < i)))), options = known.length > 7 ? known.filter((o) => o.on) : known;
  return text || options.length ? { title, value: now?.text ?? "", ...(text ? { text } : {}), options } : null;
}
const valueCard = (kind: AskKind, title: string, value: string, unit: string, e: Element): Card | null => {
  const text = infoFor({ kind, label: title, unit, ...whereOf(e) });
  return text ? { title, value: clean(`${value} ${unit}`), text } : null;
};

/** riquadro di un valore o di una scelta dei pannelli, o null se non c'è niente da spiegare */
export function cardOf(e: HTMLElement, about: (id: string) => Card | null = () => null): Card | null {
  if (e.dataset.about) return about(e.dataset.about);
  if (e.dataset.info) return { title: e.dataset.infoTitle ?? (e.title || clean(e.textContent)), text: e.dataset.info };
  if (e instanceof HTMLButtonElement) { const title = clean(e.textContent), text = infoFor({ kind: "button", label: title }); return text ? { title, text } : null; }
  if (e.id === "graph-legend") { const s = document.querySelector<HTMLSelectElement>("#graph-q")!, now = s.selectedOptions[0]?.text ?? "", text = optionInfo(now); return text ? { title: now, text: text.replace(/^./, (c) => c.toUpperCase()) + "." } : null; }
  if (e.matches("tr")) {
    const [a, ...rest] = [...e.children].map((x) => clean(x.textContent));
    return a ? valueCard("value", a.replace(/ \[.*\]$/, ""), rest.join(" · "), "", e) : null;
  }
  if (e.matches(".check")) { const title = ownText(e), text = infoFor({ kind: "check", label: title, ...whereOf(e) }), box = e.querySelector("input"); return text ? { title, value: box?.indeterminate ? "in parte" : box?.checked ? "sì" : "no", text } : null; }
  const input = e.matches("input, select") ? (e as HTMLInputElement | HTMLSelectElement) : e.querySelector<HTMLInputElement | HTMLSelectElement>("input, select");
  const cell = !!e.closest(".cam-law"), name = cell || e.matches(".speed, #examples") ? clean(input?.getAttribute("aria-label")) : clean((e.querySelector(":scope > span, :scope > .link") ?? e).textContent);
  if (input instanceof HTMLSelectElement) return selectCard(input, name, infoFor({ kind: "choice", label: name, ...whereOf(e) }));
  const unit = clean(e.querySelector(".unit > span:last-child")?.textContent), slider = input?.type === "range";
  const card = valueCard("field", name, input ? `${input.value}${slider ? "%" : ""}` : clean(e.querySelector("output")?.textContent), unit, e);
  // una misura che qui si legge soltanto porta con sé il motivo
  const why = e.matches(".set") ? e.title || kept.get(e) : "";
  return card && why ? { ...card, note: why } : card;
}

/** suggerimenti del browser messi da parte finché al loro posto c'è il riquadro */
const kept = new WeakMap<Element, string>();
let box: HTMLElement | null = null, timer = 0, live = 0, closedAt = -Infinity, enabled = true;
/** che cosa è indicato: un elemento della pagina, o la chiave di uno del foglio */
let target: Element | string | null = null, quiet: Element | string | null = null;

function fill(b: HTMLElement, c: Card) {
  const make = (tag: string, cls: string, text = "") => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const head = make("div", "info-head");
  head.append(make("b", "", c.title), ...(c.value ? [make("span", "", c.value)] : []));
  const out: Node[] = [head];
  if (c.bad) out.push(make("p", "info-bad", c.bad));
  if (c.text) out.push(make("p", "", c.text));
  if (c.rows?.length) { const t = make("dl", ""); for (const [k, v] of c.rows) t.append(make("dt", "", k), make("dd", "", v)); out.push(t); }
  if (c.options?.length) { const l = make("ul", ""); for (const o of c.options) { const li = make("li", o.on ? "on" : ""); li.append(make("b", "", o.name), `: ${o.text}`); l.append(li); } out.push(l); }
  if (c.note) out.push(make("p", "info-note", c.note));
  b.replaceChildren(...out);
}
function restore() { if (target instanceof Element) { const t = kept.get(target); if (t !== undefined) { if (!target.getAttribute("title")) target.setAttribute("title", t); kept.delete(target); } } }
/** toglie il riquadro; con `mute` quello che è indicato non lo riapre finché il mouse non se ne va */
export function hideInfo(mute = false) {
  clearTimeout(timer); clearInterval(live);
  if (mute && target) quiet = target;
  restore();
  target = null;
  if (box) { box.remove(); box = null; closedAt = performance.now(); }
}
function show(card: Card, place: (w: number, h: number) => [number, number]) {
  box = document.createElement("div");
  box.id = "info-card"; box.setAttribute("role", "tooltip");
  fill(box, card);
  document.body.append(box);
  const [x, y] = place(box.offsetWidth, box.offsetHeight);
  box.style.left = `${Math.max(4, Math.min(x, innerWidth - box.offsetWidth - 4))}px`;
  box.style.top = `${Math.max(4, Math.min(y, innerHeight - box.offsetHeight - 4))}px`;
}
const wait = (run: () => void) => { clearTimeout(timer); timer = window.setTimeout(run, performance.now() - closedAt < 300 ? AGAIN : DELAY); };

/** accanto alla colonna, all'altezza della riga; se di lato non c'è posto, sotto o sopra */
function beside(e: Element) {
  return (w: number, h: number): [number, number] => {
    const r = e.getBoundingClientRect(), c = e.closest(COLUMNS)?.getBoundingClientRect();
    if (c && c.left - w - 8 >= 4 && c.left > innerWidth / 2) return [c.left - w - 8, r.top];
    if (c && c.right + w + 8 <= innerWidth - 4) return [c.right + 8, r.top];
    return [r.left, r.bottom + h + 8 <= innerHeight ? r.bottom + 6 : r.top - h - 6];
  };
}

/** il mouse è su un elemento del foglio (`key` null: su niente). Il riquadro aspetta che si fermi, e finché resta si aggiorna */
export function hoverSheet(at: { clientX: number; clientY: number; pointerType: string; buttons: number }, key: string | null, make: () => Card | null) {
  if (key !== quiet) quiet = null;
  if (!enabled || !key || at.pointerType === "touch" || at.buttons || key === quiet) { if (typeof target === "string" || !key) hideInfo(); return; }
  if (key === target && box) return;
  if (key !== target) { hideInfo(); target = key; }
  const { clientX, clientY } = at;
  wait(() => {
    // con un menu o una domanda aperti il foglio aspetta
    const card = document.querySelector("#context-menu, #ask-box") ? null : make();
    if (!card) return;
    show(card, (w, h) => [clientX + 16 + w > innerWidth - 4 ? clientX - w - 12 : clientX + 16, clientY + 18 + h > innerHeight - 4 ? clientY - h - 12 : clientY + 18]);
    live = window.setInterval(() => { const c = make(); if (c && box) fill(box, c); else hideInfo(); }, LIVE);
  });
}

/** riquadro chiesto dal menu, dove manca il mouse: resta finché non si tocca altrove */
export function pinCard(x: number, y: number, make: () => Card | null) {
  hideInfo();
  const card = make();
  if (!card) return;
  show(card, (w, h) => [x + 16 + w > innerWidth - 4 ? x - w - 12 : x + 16, y + 18 + h > innerHeight - 4 ? y - h - 12 : y + 18]);
  live = window.setInterval(() => { const c = make(); if (c && box) fill(box, c); else hideInfo(); }, LIVE);
}

export function setInfo(on: boolean) { enabled = on; if (!on) hideInfo(); }

/** `about` descrive un elemento del meccanismo dal suo id */
export function initInfo(about: (id: string) => Card | null) {
  const enter = (e: Element | null) => {
    const t = e?.closest<HTMLElement>(TARGETS) ?? null, titled = e?.closest("[title]:not([title=''])");
    // un pulsante dentro la riga, come le frecce di un campo, ha già il suo suggerimento
    const hit = t && titled && titled !== t && t.contains(titled) ? null : t;
    if (hit === target) return;
    if (hit !== quiet) quiet = null;
    hideInfo();
    if (!enabled || !hit || hit === quiet || !cardOf(hit, about)) return;
    target = hit;
    const { title } = hit;
    if (title) { kept.set(hit, title); hit.removeAttribute("title"); }
    wait(() => {
      const card = hit.isConnected ? cardOf(hit, about) : null;
      if (!card) { hideInfo(); return; }
      show(card, beside(hit));
      live = window.setInterval(() => { if (!hit.isConnected || !hit.getClientRects().length) hideInfo(); }, LIVE);
    });
  };
  // un pannello che si rifà sotto il mouse fermo non riapre il riquadro: serve un movimento vero
  let last = [NaN, NaN];
  document.addEventListener("pointermove", (e) => {
    if (e.clientX === last[0] && e.clientY === last[1]) return;
    last = [e.clientX, e.clientY];
    // sul foglio decide `hoverSheet`
    if (e.pointerType === "touch" || (e.target as Element).closest("#canvas, .el-canvas")) { if (target instanceof Element) hideInfo(); return; }
    if (!e.buttons) enter(e.target as Element);
  });
  // alzando il dito il browser dice che il puntatore è uscito: lì il riquadro resta
  document.documentElement.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") hideInfo(); });
  let tab = false;
  document.addEventListener("keydown", (e) => { tab = e.key === "Tab"; if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) hideInfo(true); }, true);
  // da tastiera il riquadro segue il fuoco
  document.addEventListener("focusin", (e) => { if (tab) enter(e.target as Element); });
  document.addEventListener("pointerdown", (e) => { tab = false; hideInfo(true); held = null; if (e.pointerType === "touch" && enabled && e.isPrimary) hold(e); }, true);
  /** dito fermo su una riga dei pannelli, o su un pulsante che ha solo un'icona */
  let held: { x: number; y: number; open: boolean } | null = null;
  const hold = (e: PointerEvent) => {
    const from = e.target as Element, icon = from.closest<HTMLElement>("button[title]:not([title=''])"), row = from.closest<HTMLElement>(TARGETS);
    // nei campi il dito fermo sceglie il testo, e le frecce si ripetono
    if (from.closest("input, select, textarea, .step, #canvas, .el-canvas")) return;
    const hit = icon && (!row || row.contains(icon)) ? icon : row, make = () => (!hit ? null : cardOf(hit, about) ?? (hit === icon ? { title: hit.title } : null));
    if (!hit || !make()) return;
    const at = { x: e.clientX, y: e.clientY, open: false };
    held = at;
    timer = window.setTimeout(() => {
      const card = hit.isConnected && held === at ? make() : null;
      if (!card) return;
      at.open = true;
      show(card, beside(hit));
      live = window.setInterval(() => { if (!hit.isConnected || !hit.getClientRects().length) hideInfo(); }, LIVE);
    }, 500);
  };
  document.addEventListener("pointermove", (e) => { if (held && !held.open && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 8) { clearTimeout(timer); held = null; } }, true);
  for (const t of ["pointerup", "pointercancel"] as const) document.addEventListener(t, () => { if (held && !held.open) { clearTimeout(timer); held = null; } }, true);
  // il tocco che ha aperto il riquadro non deve anche premere il pulsante o aprire il menu del browser
  document.addEventListener("click", (e) => { if (held?.open) { held = null; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("contextmenu", (e) => { if (held) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("wheel", () => hideInfo(), { capture: true, passive: true });
  document.addEventListener("scroll", () => hideInfo(), true);
  window.addEventListener("blur", () => hideInfo());
}
