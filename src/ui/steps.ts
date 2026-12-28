/** Frecce aumenta e diminuisci accanto a un valore. Valgono anche i tasti ↑ e ↓; Maiusc fa passi dieci volte più lunghi, Alt dieci volte più corti. */

/** passo secondo l'unità: 1 per mm, gradi e giri; secondi e kg sono spesso sotto l'unità */
export const stepOf = (unit: string) => (unit === "s" || unit === "kg" ? 0.1 : 1);
/** il modulo degli ingranaggi va a mezzi millimetri, come la serie normale */
export const MODULE_STEP = 0.5;

export interface StepOptions {
  step?: number;
  /** solo numeri interi, come i denti */
  whole?: boolean;
  /** valore di partenza con tutte le cifre: nel campo si legge arrotondato */
  exact?: number;
  test?: (n: number) => boolean;
  /** il passo porterebbe a un valore che il campo non accetta */
  limit?: () => void;
  /** cambia solo il testo: si conferma dopo, con Invio o con un pulsante */
  draft?: boolean;
}
interface Keys { shiftKey: boolean; altKey: boolean }

const parse = (s: string) => { const t = s.trim().replace("−", "-").replace(",", "."); return t === "" ? 0 : Number(t); };

/** valore dopo un passo; toglie il rumore di calcolo */
export function stepped(from: number, dir: 1 | -1, e: Keys, step = 1, whole = false): number {
  const size = step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
  return Math.round((from + dir * (whole ? Math.max(1, size) : size)) * 1e6) / 1e6;
}

const PAUSE = 1000, HOLD = 400, EVERY = 90;
let series = 0, active = false, lastKey = "", lastTime = -Infinity;
/** nome della serie di passi in corso, o null se la modifica non viene dalle frecce: una serie si annulla in una volta sola */
export const stepSeries = () => (active ? `passi ${series}` : null);

const runs = new WeakMap<HTMLInputElement, (dir: 1 | -1, e: Keys) => boolean>();
/** ogni modifica rifà il pannello: il campo si ritrova dal nome e dal posto tra quelli con lo stesso nome */
function finder(input: HTMLInputElement): () => HTMLInputElement | undefined {
  const name = input.getAttribute("aria-label"), all = () => [...document.querySelectorAll<HTMLInputElement>(".step > input")].filter((i) => i.getAttribute("aria-label") === name), n = all().indexOf(input);
  return () => all()[n];
}

/** un passo; false se il valore non è cambiato */
function take(find: () => HTMLInputElement | undefined, dir: 1 | -1, e: Keys): boolean {
  const input = find();
  if (!input) return false;
  const was = input.value, focus = document.activeElement === input;
  if (!runs.get(input)!(dir, e)) return false;
  const now = find();
  if (focus && now) { now.focus(); now.select(); }
  return !!now && now.value !== was;
}

/** tenendo premuto il passo si ripete */
function press(input: HTMLInputElement, dir: 1 | -1, e: PointerEvent) {
  const find = finder(input), other = document.activeElement, keys = { shiftKey: e.shiftKey, altKey: e.altKey };
  // un valore appena scritto in un altro campo si applica prima
  if (other instanceof HTMLInputElement && other !== input) other.blur();
  if (!take(find, dir, keys)) return;
  const stop = new AbortController(), { signal } = stop;
  let timer = window.setTimeout(function again() { if (take(find, dir, keys)) timer = window.setTimeout(again, EVERY); else stop.abort(); }, HOLD);
  signal.addEventListener("abort", () => clearTimeout(timer));
  for (const t of ["pointerup", "pointercancel", "blur"]) window.addEventListener(t, (x) => { if (t !== "blur" || x.target === window) stop.abort(); }, { capture: true, signal });
}

/** mette le frecce su un campo che ha già il suo `aria-label` */
export function withSteps(input: HTMLInputElement, o: StepOptions = {}): HTMLElement {
  const box = document.createElement("span"), first = input.value;
  box.className = "step";
  runs.set(input, (dir, e) => {
    const from = o.exact !== undefined && input.value === first ? o.exact : parse(input.value);
    if (!Number.isFinite(from)) return false;
    const to = stepped(from, dir, e, o.step, o.whole);
    if (o.test && !o.test(to)) { o.limit?.(); return false; }
    const key = input.getAttribute("aria-label") ?? "";
    if (key !== lastKey || performance.now() - lastTime > PAUSE) series++;
    // la modifica rifà il pannello: togliendo il campo attivo con un testo appena scritto il browser manderebbe un secondo «change» a metà del ridisegno
    if (!o.draft && document.activeElement === input) {
      const hush = (x: Event) => x.stopImmediatePropagation();
      window.addEventListener("change", hush, true);
      try { input.blur(); } finally { window.removeEventListener("change", hush, true); }
    }
    input.value = String(to).replace(".", ",").replace("-", "−");
    active = true;
    try { input.dispatchEvent(new Event(o.draft ? "input" : "change", { bubbles: true })); } finally { active = false; lastKey = key; lastTime = performance.now(); }
    return true;
  });
  input.addEventListener("keydown", (e) => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    take(finder(input), e.key === "ArrowUp" ? 1 : -1, e);
  });
  const arrow = (dir: 1 | -1) => {
    const b = document.createElement("button");
    // da tastiera ci sono ↑ e ↓: le frecce non entrano nel giro di Tab
    b.type = "button"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true");
    b.className = dir > 0 ? "step-up" : "step-down"; b.title = `${dir > 0 ? "Aumenta" : "Diminuisci"} (${dir > 0 ? "↑" : "↓"}). Maiusc ×10${o.whole ? "" : ", Alt ×0,1"}`;
    b.innerHTML = `<svg viewBox="0 0 10 6"><path d="${dir > 0 ? "M1.5 5 5 1.5 8.5 5" : "M1.5 1 5 4.5 8.5 1"}"/></svg>`;
    b.onmousedown = (e) => e.preventDefault(); // il fuoco resta dov'è
    b.oncontextmenu = (e) => e.preventDefault();
    b.onclick = (e) => e.preventDefault();
    b.onpointerdown = (e) => { if (e.button === 0) press(input, dir, e); };
    return b;
  };
  box.append(input, arrow(1), arrow(-1));
  return box;
}
