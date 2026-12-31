/** Pannello «Migliora le misure», nella sezione Ricerca: che cosa migliorare, che cosa può cambiare e che cosa deve restare. */
import type { MechDoc } from "../model/doc";
import type { Cycle } from "../sim/cycle";
import { goals, keeps, measure, optimize, type Outcome, refusal, type Variable, variables } from "../sim/optimize";

type Run = (fn: () => boolean | void) => void;
export interface OptimizeHost {
  doc(): MechDoc;
  cycle(): Cycle | null;
  fmt(n: number, dec: number): string;
  title(t: string): Node;
  note(t: string): Node;
  button(text: string, run: () => void, cls?: string): HTMLElement;
  check(label: string, on: boolean, apply: (v: boolean) => void): HTMLElement;
  choice(label: string, value: string, options: [string, string][], apply: (v: string) => void, run: Run): HTMLElement;
  field(label: string, value: number, unit: string, apply: (n: number) => void, test: (n: number) => boolean, name: string, run: Run): HTMLElement;
  /** mette sul foglio le misure trovate; con `compare` tiene quelle di prima come variante di confronto */
  apply(d: MechDoc, compare: boolean): void;
  toast(t: string): void;
}
const MOST = 10;
const now: Run = (fn) => { fn(); };

export function createOptimizer(host: OptimizeHost) {
  const { title, note, button, check, choice, field, fmt } = host;
  const box = document.createElement("div");
  box.className = "optimize";
  let goal = "", target: number | null = null, range = 20, tolerance = 1, busy = false, done = 0, run = 0, found: Outcome | null = null, from = "";
  /** scelte fatte a mano: le altre seguono la proposta */
  const free = new Map<string, boolean>(), hold = new Map<string, boolean>();
  const started = (v: Variable, i: number) => free.get(v.id) ?? (v.kind !== "ground" && i < 8);

  function reset() { run++; busy = false; found = null; }
  const redo = () => { reset(); draw(); };
  const stamp = () => JSON.stringify({ ...host.doc(), name: "", layers: null, variants: null, background: null });

  function table(head: string[], rows: string[][]): HTMLElement {
    const t = document.createElement("table");
    t.className = "res wide";
    for (const [i, r] of [head, ...rows].entries()) { const tr = document.createElement("tr"); for (const x of r) { const c = document.createElement(i ? "td" : "th"); c.textContent = x; tr.append(c); } t.append(tr); }
    return t;
  }
  function draw() {
    const d = host.doc(), c = host.cycle(), out: Node[] = [title("Migliora le misure")];
    const no = refusal(d, c);
    if (no) { out.push(note(`Cerca le misure che migliorano un risultato, per esempio la coppia del motore. ${no}`)); box.replaceChildren(...out); return; }
    out.push(note("Prova tante misure vicine a quelle di oggi e propone le migliori. Il foglio cambia solo se le applichi."));
    const list = goals(d, c!), aim = list.find((g) => g.id === goal) ?? list[0]!, vars = variables(d), kept = keeps(d, c!).filter((k) => k.id !== aim.id);
    goal = aim.id;
    out.push(choice("Risultato da migliorare", goal, list.map((g) => [g.id, g.name]), (v) => { goal = v; target = null; redo(); }, now));
    if (aim.aim === "value") { target ??= Number(measure(d, c!, null, goal)!.toFixed(aim.dec)); out.push(field("Valore voluto", target, aim.unit, (n) => { target = n; redo(); }, (n) => n > 0, "Valore voluto", now)); }
    if (!list.some((g) => /^(drive|joint)/.test(g.id))) out.push(note("Per coppie, spinte e reazioni aggiungi prima un carico o una massa."));
    out.push(title("Possono cambiare"));
    vars.forEach((v, i) => { const label = `${v.name}: ${fmt(v.value, 1)} mm`; out.push(check(label, started(v, i), (on) => { free.set(v.id, on); redo(); })); });
    out.push(field("Variazione massima", range, "%", (n) => { range = n; redo(); }, (n) => n >= 1 && n <= 60, "Variazione massima", now));
    out.push(note("Le misure quotate o bloccate e i supporti con il vincolo Fisso non cambiano."));
    if (kept.length) {
      out.push(title("Deve restare"));
      for (const k of kept) { const label = `${k.name}: ${fmt(k.value, k.dec)}${k.unit === "°" ? "" : " "}${k.unit}`; out.push(check(label, hold.get(k.id) ?? k.on, (on) => { hold.set(k.id, on); redo(); })); }
      out.push(field("Tolleranza", tolerance, "%", (n) => { tolerance = n; redo(); }, (n) => n >= 0.1 && n <= 20, "Tolleranza", now));
    }
    const picked = vars.filter((v, i) => started(v, i)), held = kept.filter((k) => hold.get(k.id) ?? k.on);
    if (busy) { const p = document.createElement("progress"); p.max = 1; p.value = done; p.setAttribute("aria-label", "Avanzamento della ricerca delle misure"); out.push(button("Interrompi", redo, "primary"), p); }
    else if (!picked.length) out.push(note("Scegli almeno una misura che può cambiare."));
    else if (picked.length > MOST) out.push(note(`Scegli al massimo ${MOST} misure: con di più la ricerca diventa lenta e poco affidabile.`));
    else out.push(button("Cerca le misure", () => void search(picked, held.map((k) => k.id)), "primary"));
    if (found) out.push(...results(found, aim, kept));
    box.replaceChildren(...out);
  }
  function results(r: Outcome, aim: ReturnType<typeof goals>[number], kept: ReturnType<typeof keeps>): Node[] {
    const out: Node[] = [title("Risultato")];
    if (!r.better) return [...out, note("Nessuna combinazione fa meglio di quella di oggi rispettando tutto. Allarga la variazione massima, lascia cambiare altre misure o togli qualcosa da «Deve restare».")];
    const { before, after } = r.goal, gain = Math.abs(after - before) / Math.abs(before) * 100;
    out.push(table(["", "Oggi", "Proposta"], [[`${aim.name.replace(/: valore voluto$/, "")} [${aim.unit}]`, fmt(before, aim.dec), fmt(after, aim.dec)], ...r.keeps.map((k) => { const q = kept.find((x) => x.id === k.id)!; return [`${q.name.replace(/, almeno$/, "")} [${q.unit}]`, fmt(k.before, q.dec), fmt(k.after, q.dec)]; })]));
    if (aim.aim === "value") { if (Math.abs(after - target!) > Math.max(0.005 * target!, 0.6 * 10 ** -aim.dec)) out.push(note(`Il valore voluto, ${fmt(target!, aim.dec)} ${aim.unit}, non si raggiunge entro questi limiti: questo è il più vicino.`)); }
    else out.push(note(gain < 3 ? `Cambia solo del ${fmt(gain, 1)}%: in parte viene dalla tolleranza. Con questi limiti le misure di oggi sono già quasi le migliori.` : `${aim.aim === "max" ? "Aumenta" : "Diminuisce"} del ${fmt(gain, 0)}%.`));
    // tante cifre quante ne hanno le misure proposte
    const dec = [1, 2].find((n) => r.changes.every((x) => Math.abs(x.after - x.before) < 1e-9 || Math.abs(x.after * 10 ** n - Math.round(x.after * 10 ** n)) < 1e-6)) ?? 3;
    out.push(table(["Misura [mm]", "Oggi", "Proposta"], r.changes.filter((x) => Math.abs(x.after - x.before) > 1e-9).map((x) => [x.name + (x.edge ? " *" : ""), fmt(x.before, dec), fmt(x.after, dec)])));
    if (r.changes.some((x) => x.edge)) out.push(note("* Arrivata alla variazione massima: allargandola il risultato può migliorare ancora."));
    const use = (compare: boolean) => { if (stamp() !== from) { host.toast("Il disegno è cambiato: ripeti la ricerca"); redo(); return; } const d = r.doc; reset(); host.apply(d, compare); };
    out.push(button("Applica", () => use(false), "primary"), button("Applica e confronta con oggi", () => use(true)));
    return out;
  }
  async function search(picked: Variable[], held: string[]) {
    const mine = ++run;
    busy = true; done = 0; found = null; from = stamp();
    draw();
    let last = performance.now();
    const r = await optimize(structuredClone(host.doc()), { variables: picked.map((v) => v.id), goal, ...(target === null ? {} : { target }), keeps: held, range: range / 100, tolerance: tolerance / 100 }, async (f) => {
      // si cede il passo all'app ogni pochi centesimi di secondo
      if (performance.now() - last > 30) { done = f; const p = box.querySelector("progress"); if (p) p.value = f; await new Promise((ok) => setTimeout(ok)); last = performance.now(); }
      return run === mine;
    });
    if (run !== mine) return;
    busy = false; found = r;
    draw();
    box.querySelector(".optimize > .palette-title:last-of-type")?.scrollIntoView({ block: "nearest" });
  }
  return {
    /** contenuto aggiornato da mettere nella palette */
    view(): Node { draw(); return box; },
    /** il disegno è cambiato: una ricerca in corso o un risultato non valgono più */
    changed() { if ((busy || found) && stamp() !== from) reset(); if (box.isConnected) draw(); },
    /** altro progetto: anche le scelte ripartono */
    clear() { reset(); goal = ""; target = null; free.clear(); hold.clear(); },
  };
}
