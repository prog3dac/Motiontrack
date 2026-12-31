/** Relazione da stampare o salvare in PDF: pannelli, disegno e grafici diventano pagine statiche. Il PDF lo fa la stampa del browser. */
import type { MechDoc } from "../model/doc";
import type { Cycle } from "../sim/cycle";
import { Graph, type Quantity, type Series } from "./graph";
import { fmt } from "./render";

const make = (tag: string, cls = "", text = ""): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** un pannello senza comandi: i campi diventano righe di testo (o spariscono, senza `fields`), i pulsanti spariscono e con loro i titoli rimasti vuoti */
export function flatten(nodes: Node[], keep: (note: string) => boolean, fields = true): HTMLElement[] {
  const out: HTMLElement[] = [];
  let table: HTMLTableElement | null = null;
  const row = (a: string, b: string) => {
    if (!table) { table = make("table", "res") as HTMLTableElement; out.push(table); }
    const tr = make("tr"); tr.append(make("td", "", a), make("td", "", b)); table.append(tr);
  };
  for (const n of nodes) {
    if (!(n instanceof HTMLElement) || n.tagName === "BUTTON" || n.classList.contains("actions")) continue;
    if (!fields && n.matches(".field, .check, .lockable")) continue;
    if (n.classList.contains("lockable")) { for (const r of flatten([...n.childNodes], keep)) for (const tr of r.querySelectorAll("tr")) row(tr.children[0]!.textContent!, tr.children[1]!.textContent!); continue; }
    if (n.classList.contains("field")) {
      const label = n.querySelector("span")!.textContent!, select = n.querySelector("select"), value = select ? select.selectedOptions[0]?.textContent ?? "" : n.querySelector("input")?.value ?? n.querySelector("output")?.textContent ?? "";
      const unit = select ? "" : n.querySelector(".unit > span:last-child")?.textContent ?? "";
      if (label !== "Nome") row(label, `${value} ${unit}`.trim());
    } else if (n.classList.contains("check")) row(n.textContent!, n.querySelector("input")!.checked ? "sì" : "no");
    else {
      table = null;
      if (n.tagName === "H2" || (n.classList.contains("panel-note") && !keep(n.textContent!))) continue;
      const c = n.cloneNode(true) as HTMLElement;
      c.querySelectorAll("button, input, select").forEach((x) => x.remove());
      if (c.textContent!.trim()) out.push(c);
    }
  }
  return out.filter((e, i) => e.tagName !== "H3" || (out[i + 1] && out[i + 1]!.tagName !== "H3"));
}
/** ogni titolo con quello che lo segue: così un blocco non si spezza tra due colonne */
function blocks(nodes: HTMLElement[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const n of nodes) { if (n.tagName === "H3" || !out.length) out.push(make("div", "r-block")); out[out.length - 1]!.append(n); }
  return out;
}

export interface Report {
  title: string; note: string; version: string; drawing: string | null; data: HTMLElement[]; results: HTMLElement[];
  graphs: { q: Quantity; series: Series[] }[]; doc: MechDoc; cycle: Cycle | null;
}
export function buildReport(r: Report): HTMLElement {
  const root = make("div"), day = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  root.id = "report";
  const head = make("header"); head.append(make("h1", "", r.title), make("p", "r-sub", `${day} · Motiontrack ${r.version}`)); root.append(head);
  if (r.note.trim()) root.append(make("p", "r-note", r.note.trim()));
  const section = (title: string, ...body: HTMLElement[]) => { const s = make("section"); s.append(make("h2", "", title), ...body); root.append(s); return s; };
  if (r.drawing) { const d = make("div", "r-drawing"); d.innerHTML = r.drawing; section("Disegno", d); }
  const columns = (nodes: HTMLElement[]) => { const c = make("div", "r-columns"); c.append(...blocks(nodes)); return c; };
  if (r.data.length) section("Dati", columns(r.data));
  if (r.results.length) section("Risultati", columns(r.results));
  if (r.graphs.length && r.cycle) section("Grafici", ...r.graphs.map(({ q, series }, i) => {
    const box = make("div", "r-graph"), g = new Graph(box, () => {});
    g.draw(r.doc, r.cycle!, q, series, "");
    box.querySelector("#g-now")?.remove();
    // la stessa pagina ha già il grafico di Simula: i riferimenti devono essere diversi
    const svg = box.querySelector("svg")!; svg.innerHTML = svg.innerHTML.replaceAll("g-clip", `r-clip-${i}`);
    const legend = box.querySelector("#graph-legend")!; legend.removeAttribute("id"); legend.className = "r-legend";
    legend.querySelectorAll("b").forEach((b, j) => { const v = series[j]!.values, dec = Number(box.dataset.dec); b.textContent = `da ${fmt(Math.min(...v), dec)} a ${fmt(Math.max(...v), dec)}`; });
    return box;
  }));
  return root;
}
/** apre la stampa con la sola relazione. Il titolo della pagina è il nome proposto per il PDF */
export function printReport(root: HTMLElement): void {
  document.getElementById("report")?.remove();
  document.body.append(root);
  const was = document.title, done = () => { document.title = was; root.remove(); };
  document.title = `${root.querySelector("h1")!.textContent} - relazione`;
  window.addEventListener("afterprint", done, { once: true });
  window.print();
}
