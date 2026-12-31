/** Campi dei pannelli: numeri, testi, scelte, caselle, tabelle. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, parseNum, show } from "./shared";
import { stepOf, type StepOptions, withSteps } from "../steps";
import { geometries } from "../dxfdialog";
import { basePair, localOf } from "../../sim/system";
import { isDefined, isSet, missing, resize, type Shape, shapeOf } from "../../sim/sketch";
import { withMeasure } from "../../sim/cycle";
import { applyShape, putPose } from "../../sim/apply";
import { contourOf } from "../../model/outline";
import { corePoints, dist, hasOutline, linkOf, type MLink, pointOf, prune } from "../../model/doc";
import type { Ctx } from "./ctx";

export function fieldTools(ctx: Ctx) {
  // --- pannello di destra ----------------------------------------------------------------
  const atLimit = () => ctx.toast("Il campo non accetta valori oltre questo");
  function field(label: string, value: number, unit: string, apply: (n: number) => boolean | void, test: (n: number) => boolean = Number.isFinite, name = label, run: (fn: () => boolean | void) => void = ctx.edit, steps: StepOptions | null = {}) {
    const input = el("input", { type: "text", inputMode: "decimal", value: show(value) });
    input.setAttribute("aria-label", name);
    const row = el("label", { className: "field" }, el("span", { textContent: label }), el("span", { className: "unit" }, steps ? withSteps(input, { step: stepOf(unit), exact: value, test, limit: atLimit, ...steps }) : input, el("span", { textContent: unit })));
    input.onchange = () => {
      const n = parseNum(input.value);
      if (!Number.isFinite(n) || !test(n)) { row.classList.add("invalid"); ctx.toast("Valore non valido"); return; }
      run(() => apply(n));
    };
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return row;
  }
  function textField(label: string, value: string, apply: (s: string) => boolean | void) {
    const input = el("input", { type: "text", value, maxLength: 60 });
    input.onchange = () => ctx.edit(() => { const v = input.value.trim(); if (!v) return false; return apply(v); });
    input.onkeydown = (e) => { if (e.key === "Enter") input.blur(); };
    return el("label", { className: "field" }, el("span", { textContent: label }), input);
  }
  function choice(label: string, value: string, options: [string, string][], apply: (v: string) => boolean | void, run: (fn: () => boolean | void) => void = ctx.edit) {
    const s = el("select", {}, ...options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = value;
    s.setAttribute("aria-label", label);
    s.onchange = () => run(() => apply(s.value));
    return el("label", { className: "field" }, el("span", { textContent: label }), s);
  }
  function check(label: string, on: boolean, apply: (v: boolean) => void) {
    const c = el("input", { type: "checkbox", checked: on });
    c.onchange = () => apply(c.checked);
    return el("label", { className: "check" }, c, label);
  }
  const h2 = (t: string) => el("h2", { textContent: t }), h3 = (t: string) => el("h3", { textContent: t });
  const note = (t: string) => el("p", { className: "panel-note", textContent: t });
  function table(rows: [string, string][]) {
    return el("table", { className: "res" }, ...rows.map(([a, b]) => el("tr", {}, el("td", { textContent: a }), el("td", { textContent: b }))));
  }
  function button(text: string, run: (e: MouseEvent) => void, cls = "") { const b = el("button", { textContent: text, className: cls }); b.onclick = run; return b; }

  /** toglie il rumore di calcolo */
  const tidy = (a: number) => Math.round(a * 1e6) / 1e6;
  const tidyTurn = (a: number) => { const r = tidy(((a % 360) + 360) % 360); return r >= 360 ? 0 : r; };
  const place = (q: Float64Array | null, what: string) => {
    if (!q) { ctx.toast(`Con ${what} il meccanismo non si chiude: misura non cambiata`); return false; }
    putPose(ctx.doc, q);
    return true;
  };
  function linkTitle(l: MLink, d = ctx.doc) { const c = corePoints(d, l); return `${c.length > 2 ? "Corpo" : "Asta"} ${c.map((p) => pointOf(d, p)!.name).join("–")}`; }
  const lengthOf = (l: MLink) => { const [a, b] = basePair(ctx.doc, l.id); return dist(pointOf(ctx.doc, a)!, pointOf(ctx.doc, b)!); };

  /** misura determinata da quote e vincoli: qui si legge soltanto */
  function fixedField(label: string, value: number, unit = "mm", title = "Determinata da quote e vincoli: si cambia nell'Editor") {
    return el("div", { className: "field set", title }, el("span", { textContent: label }), el("span", { className: "unit" }, el("output", { textContent: show(value) }), el("span", { textContent: unit })));
  }
  /** rimette nel meccanismo la forma nuova di un elemento; dice quali altre aste si sono adattate */
  function putShape(id: string, shape: Shape): string | null {
    const r = applyShape(ctx.doc, id, shape);
    if (!r) return "Con questa forma il meccanismo non si chiude, e le quote degli altri elementi non permettono di adattarli.";
    ctx.doc = r.doc; prune(ctx.doc);
    if (r.adapted.length) ctx.toast(`Per chiudere il meccanismo è cambiata la misura di: ${r.adapted.map((x) => linkTitle(linkOf(ctx.doc, x)!)).join(", ")}`);
    return null;
  }
  /** misure di un corpo: lunghezza della base e posizione degli altri punti. Quelle libere si scrivono, senza diventare quote */
  function measureFields(l: MLink, short = false): Node[] {
    const [a, b] = basePair(ctx.doc, l.id), A = pointOf(ctx.doc, a)!, B = pointOf(ctx.doc, b)!, out: Node[] = [];
    const name = `${A.name}–${B.name}`, others = corePoints(ctx.doc, l).filter((id) => id !== a && id !== b);
    const s = l.sketch?.cons.length || hasOutline(l) ? shapeOf(ctx.doc, l.id) : null, full = !!s && isDefined(ctx.doc, l.id), framed = a === l.points[0] && b === l.points[1];
    const change = (to: Shape | null) => { const no = to ? putShape(l.id, to) : "Le quote e i vincoli dell'elemento non permettono questa misura"; if (no) ctx.toast(no); return !no; };
    const title = short ? linkTitle(l) : `Lunghezza ${name}`;
    if (s && (full || isSet(s, a, b))) out.push(fixedField(title, lengthOf(l)));
    else if (A.kind === "ground" && B.kind === "ground") out.push(note(`${name}: ${show(lengthOf(l))} mm, tra due cerniere a telaio. Si cambia spostando le cerniere.`));
    else out.push(field(title, lengthOf(l), "mm", (n) => (s ? change(resize(s, a, b, n)) : place(withMeasure(ctx.doc, { link: l.id, length: n }), `${name} = ${show(n)} mm`)), (n) => n > 0));
    if (short && full) return out;
    for (const id of others) {
      const p = pointOf(ctx.doc, id)!, [u, v] = localOf(ctx.doc, l.id, id);
      const set = (nu: number, nv: number) => place(withMeasure(ctx.doc, { link: l.id, local: { point: id, u: nu, v: nv } }), "questa posizione");
      const one = (label: string, value: number, axis: "x" | "y", free: (n: number) => boolean) => out.push(s && (full || !framed || isSet(s, a, id, axis)) ? fixedField(label, value) : field(label, value, "mm", (n) => (s ? change(resize(s, a, id, n, axis)) : free(n))));
      one(`${p.name} lungo ${name}`, u, "x", (n) => set(n, v)); one(`${p.name} di lato`, v, "y", (n) => set(u, n));
    }
    return out;
  }
  /** quanto è vincolato un elemento, in una riga */
  function sketchNote(l: MLink) {
    if (hasOutline(l)) return note(`Ha ${l.sketch!.refs?.length ? "il contorno di una parte" : "un contorno disegnato"} (${geometries(contourOf(ctx.doc, l)!.length)}): la forma si cambia solo nell'Editor.`);
    const n = l.sketch?.cons.length ? missing(shapeOf(ctx.doc, l.id)) : -1;
    return note(n < 0 ? "Senza quote né vincoli: si ridimensiona trascinandone i punti." : n ? `Vincolato in parte: ${n === 1 ? "manca 1 quota" : `mancano ${n} quote`}. Si può cambiare solo quello che è libero.` : "Vincolato del tutto: per modificarlo cambia o togli una quota nell'Editor.");
  }

  return { button, field, choice, note, textField, h3, h2, table, check, linkTitle, place, atLimit, tidy, fixedField, tidyTurn, measureFields, sketchNote, putShape };
}
