/** Gerarchia: chi è collegato a chi. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { methodText } from "./plans";
import { $, el, show } from "./shared";
import type { Pt } from "../render";
import { type MenuGroups, type MenuItem, openMenu } from "../menu";
import { ICON } from "../commands";
import { branch, buildTree, carried, type TreeKind, type TreeNode } from "../../model/tree";
import { torsionOf } from "../../model/torsion";
import { shaftOf } from "../../model/shafts";
import { leadOf } from "../../model/motors";
import { addLayer, layerIds, layersOf, ownersOf, putInLayer } from "../../model/layers";
import { camOf, cylinderOf, linkOf, pointOf, prune, springOf } from "../../model/doc";
import { chainTo, isLoose } from "../../model/chain";
import { beltOf } from "../../model/belts";
import type { Ctx } from "./ctx";

export function treeView(ctx: Ctx) {
  // --- gerarchia: chi è collegato a chi ---------------------------------------------------------
  /** rami chiusi, testo cercato e ultima selezione mostrata */
  const shut = new Set<string>();
  let wanted = "", shownSel = "";
  const flat = (n: TreeNode[]): TreeNode[] => n.flatMap((x) => [x, ...flat(x.kids)]);
  const treeKeys = () => new Set(flat(buildTree(ctx.doc)).filter((n) => !n.ref).map((n) => n.key));
  const TREE_ICONS: Record<TreeKind | "loose", string> = {
    support: `<path d="M10 5 L5 14 H15 Z M3 14 H17 M5 14 l-2 3 M10 14 l-2 3 M15 14 l-2 3"/><circle cx="10" cy="5" r="2"/>`,
    slider: `<rect x="5" y="5" width="10" height="7"/><path d="M2 14.5 H18"/>`, slide: `<path d="M3 10 H17 M13 6 L17 10 L13 14"/>`,
    shaft: `<circle cx="10" cy="10" r="5" fill="currentColor"/>`, loose: `<circle cx="10" cy="10" r="5.5"/><circle cx="10" cy="10" r="1"/>`,
    motor: `<path d="M4 12 A6.5 6.5 0 1 1 15 14 M1.5 9.5 L4 12.5 L7 10"/>`, wheel: `<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="1.5"/>`,
    link: `<path d="M5 15 L15 5" stroke-width="5"/><path d="M5 15 L15 5" stroke="var(--panel)" stroke-width="2.4"/>`,
    cam: `<path d="M10 3 C15 3 17 7 15 11 C14 14 12 17 9 16 C5 15 3 12 4 8 C5 5 7 3 10 3 Z"/><circle cx="9.5" cy="10" r="1.5"/>`,
    cylinder: `<rect x="2.5" y="7" width="9" height="6"/><path d="M8 7 V13 M8 10 H17.5"/>`, point: `<circle cx="10" cy="10" r="2.5"/>`,
    spring: `<path d="M2 16 L5 13 L4 9 L10 13 L7 6 L13 10 L11 4 L15 6 L18 3"/>`,
  };
  const REF_ICON = `<path d="M5 4 V11 H14 M11 8 L14 11 L11 14"/>`, ISO_ICON = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3"/><path d="M3 7 V3 H7 M13 3 H17 V7 M17 13 V17 H13 M7 17 H3 V13"/></svg>`;
  /** che moto ha un albero, in due parole */
  function shaftMotion(id: string): string {
    if (isLoose(ctx.doc, id)) return "folle";
    const steps = chainTo(ctx.doc, id), last = steps[steps.length - 2];
    return last?.type === "belt" ? `con moto, da ${last.name}` : last?.type === "motor" ? "con moto" : last?.type === "mech" ? "mosso dal meccanismo" : "senza motore";
  }
  function rowText(n: TreeNode): [string, string] {
    const upper = (t: string) => t.replace(/^./, (c) => c.toUpperCase()), at = n.at ? pointOf(ctx.doc, n.at)!.name : "", joint = at && (n.how === "roller" ? `rullo in ${at}` : n.how === "slides" ? `scorre in ${at}` : `in ${at}`);
    if (n.kind === "support" || n.kind === "point") return [ctx.pointTitle(pointOf(ctx.doc, n.id)!), ""];
    if (n.kind === "slider") return [ctx.pointTitle(pointOf(ctx.doc, n.id)!), n.ref ? "" : "guida fissa"];
    if (n.kind === "shaft") return [shaftOf(ctx.doc, n.id)!.name, shaftMotion(n.id)];
    if (n.kind === "motor") { const m = ctx.doc.motors.find((x) => x.id === n.id)!, lead = leadOf(ctx.doc, m); return [`Motore ${m.name}`, lead ? `segue ${lead.name}` : m.law ? methodText(m) : m.swing ? "avanti e indietro" : `${show(Math.abs(m.rpm))} g/min`]; }
    if (n.kind === "slide") return [`Attuatore ${ctx.doc.slides.find((s) => s.id === n.id)!.name}`, ""];
    if (n.kind === "wheel") { const b = beltOf(ctx.doc, n.id)!, w = b.wheels.find((x) => x.point === n.at)!; return [`${w.idle ? (b.module ? "Ruota folle" : "Tenditore") : b.module ? "Ruota" : "Puleggia"} di ${b.name}`, b.module ? `${w.z} denti` : `Ø ${show(w.d)}`]; }
    return [upper(ctx.nameOf(n.id)), joint];
  }
  /** che cosa si sceglie sul foglio con una riga: il motore si legge nel pannello del suo albero */
  const rowPick = (n: TreeNode, parent?: TreeNode) => ((n.kind === "motor" || n.kind === "slide") && parent ? parent.id : n.id);
  function treePalette(): Node[] {
    const find = el("input", { type: "search", placeholder: "Cerca un elemento", value: wanted, className: "tree-find" });
    find.setAttribute("aria-label", "Cerca nella gerarchia");
    find.oninput = () => { wanted = find.value; renderTree(); };
    const every = ctx.button("Mostra tutto", () => { ctx.showRows(); ctx.look(); ctx.refresh(); }, "primary");
    every.id = "tree-all";
    shownSel = "";
    return [el("div", { className: "tree-head" }, ctx.title("Gerarchia"), every), find, el("div", { id: "tree" })];
  }
  function renderTree() {
    const box = document.querySelector<HTMLElement>("#tree");
    if (!box) return;
    const roots = buildTree(ctx.doc), every = flat(roots), q = wanted.trim().toLowerCase(), picked = [...ctx.sel].join(), jump = picked !== shownSel && picked !== "";
    shownSel = picked;
    $("#tree-all").hidden = !ctx.offRows.size;
    const holds = (n: TreeNode, test: (x: TreeNode) => boolean): boolean => test(n) || n.kids.some((k) => holds(k, test));
    const chosen = (n: TreeNode) => !n.ref && n.kind !== "motor" && n.kind !== "slide" && ctx.sel.has(n.id), matches = (n: TreeNode) => rowText(n).join(" ").toLowerCase().includes(q);
    // scelto sul foglio, l'elemento deve vedersi anche qui
    if (jump) for (const n of every) if (n.kids.some((k) => holds(k, chosen))) shut.delete(n.key);
    const focus = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const icon = (key: string, html: string, label: string, run: (e: MouseEvent) => void, cls = "") => { const b = el("button", { className: `icon ${cls}`, title: label }); b.innerHTML = html; b.dataset.key = key; b.setAttribute("aria-label", label); b.onclick = run; return b; };
    const row = (n: TreeNode, deep: number, parent?: TreeNode): HTMLElement[] => {
      if (q && !holds(n, matches)) return [];
      const [name, more] = rowText(n), full = `${name}${n.kind === "wheel" ? ` in ${pointOf(ctx.doc, n.at!)!.name}` : ""}`, open = !!q || !shut.has(n.key), keys = branch(n).map((x) => x.key), on = chosen(n), off = !n.ref && ctx.offRows.has(n.key), dim = off || (!n.ref && !ctx.sees(n.id));
      const fold = n.kids.length ? icon(`fold-${n.key}`, open ? "▾" : "▸", `${open ? "Chiudi" : "Apri"} il ramo ${full}`, () => { if (shut.has(n.key)) shut.delete(n.key); else shut.add(n.key); renderTree(); }, "tree-fold") : el("span");
      if (n.kids.length) fold.setAttribute("aria-expanded", String(open));
      const main = el("button", { className: "tree-name", title: `${name}${more ? `, ${more}` : ""}${n.ref ? ": è già in un altro ramo, un clic ci va" : ""}` });
      main.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${n.ref ? REF_ICON : TREE_ICONS[n.kind === "shaft" && isLoose(ctx.doc, n.id) ? "loose" : n.kind]}</svg>`;
      main.append(el("span", {}, name, ...(more ? [" ", el("i", { textContent: more })] : [])));
      main.dataset.key = `row-${n.key}`;
      main.dataset.about = n.id;
      if (on) main.setAttribute("aria-current", "true");
      main.onclick = (e) => {
        const id = rowPick(n, parent);
        if (dim) { ctx.toast(`${full} è nascosto: per sceglierlo mostralo con l'occhio`); return; }
        if (!ctx.sees(id)) { ctx.toast(`${full} ora è nascosto`); return; }
        const next = e.shiftKey ? new Set(ctx.sel) : new Set<string>();
        if (e.shiftKey && next.has(id)) next.delete(id); else next.add(id);
        ctx.setTool("select"); ctx.sel = next; ctx.refresh();
      };
      const tools: Node[] = [], view: MenuItem[] = [];
      let menuAt: Pt = { x: 0, y: 0 };
      if (!n.ref) {
        const single = n.kind === "motor" || n.kind === "wheel" || n.kind === "slide", held = ctx.iso?.key === n.key;
        if (!single) {
          const b = icon(`iso-${n.key}`, ISO_ICON, held ? `Mostra di nuovo il resto` : `Isola ${full}`, () => isolate(n, roots), `tree-late${held ? " held" : ""}`); b.setAttribute("aria-pressed", String(held)); tools.push(b);
          view.push({ label: held ? "Mostra di nuovo il resto" : `Isola ${n.kids.length ? "il ramo" : "sul foglio"}`, run: () => isolate(n, roots) });
        }
        const items = carried(n, parent), dots = [...new Set(items.flatMap((id) => ownersOf(ctx.doc, id)).flatMap((o) => layerIds(ctx.doc, o)))].map((id) => layersOf(ctx.doc).find((y) => y.id === id)!);
        if (items.length) {
          const what = n.kind === "wheel" ? ctx.nameOf(n.id) : full, apart = n.kind === "wheel" ? [] : [...new Set(branch(n).filter((x) => x.kind === "wheel").map((x) => x.id))];
          const layers = (at: Pt) => layerMenu(at, items, what, dots.map((y) => y.id), apart);
          const b = icon(`layer-${n.key}`, "", `Livello di ${what}: ${dots.map((y) => y.name).join(", ")}`, (e) => { const at = (e.currentTarget as HTMLElement).getBoundingClientRect(); layers({ x: at.left, y: at.bottom + 2 }); });
          b.append(...dots.slice(0, 2).map(ctx.swatch)); tools.push(b);
          view.push({ label: n.kind === "wheel" ? "Livello della trasmissione…" : n.kind === "motor" ? "Livello di tutto l'albero…" : n.kids.length ? "Livello di tutto il ramo…" : "Livello…", run: () => layers(menuAt) });
        }
        const eye = () => {
          ctx.iso = null;
          if (dim) { for (const k of keys) ctx.offRows.delete(k); ctx.look(); ctx.reveal([rowPick(n, parent)]); } else for (const k of keys) ctx.offRows.add(k);
          ctx.look(); ctx.refresh();
        };
        tools.push(icon(`eye-${n.key}`, ctx.eyeIcon(!dim), `${dim ? "Mostra" : "Nascondi"} ${full}`, eye, dim ? "" : "tree-late"));
        view.push({ label: `${dim ? "Mostra" : "Nascondi"}${n.kids.length ? " il ramo" : n.kind === "wheel" ? " questa ruota" : ""}`, run: eye });
      } else if (!ctx.sees(n.id)) view.push({ label: "Mostra", run: () => { ctx.reveal([n.id]); ctx.refresh(); } });
      if (!n.ref && n.kids.length && n.kind !== "motor" && n.kind !== "wheel") view.unshift({ label: "Seleziona tutto il ramo", run: () => pickBranch(n, full) });
      const line = el("div", { className: `tree-row${on ? " on" : ""}${dim ? " dim" : ""}${n.ref ? " ref" : ""}` }, fold, main, el("span", { className: "tree-tools" }, ...tools));
      line.style.setProperty("--n", String(deep));
      line.oncontextmenu = (e) => { e.preventDefault(); menuAt = { x: e.clientX, y: e.clientY }; rowMenu(e, n, parent, full, view, dim); };
      return [line, ...(open ? n.kids.flatMap((k) => row(k, deep + 1, n)) : [])];
    };
    const rows = roots.flatMap((n) => row(n, 0));
    box.replaceChildren(...(rows.length ? rows : [ctx.note(q ? "Nessun elemento con questo nome." : "Il foglio è vuoto. Quello che disegni compare qui, a partire dai supporti.")]));
    if (focus) [...box.querySelectorAll<HTMLElement>("[data-key]")].find((x) => x.dataset.key === focus)?.focus({ preventScroll: true });
    if (jump) box.querySelector(".tree-row.on")?.scrollIntoView({ block: "nearest" });
  }
  /** sceglie gli elementi del ramo che si vedono. Supporti e trasmissioni restano fuori: servono anche ad altri rami */
  function pickBranch(n: TreeNode, full: string) {
    const items = carried(n), seen = items.filter(ctx.sees), left = items.length - seen.length;
    if (!seen.length) { ctx.toast(items.length ? "Gli elementi di questo ramo ora sono nascosti" : `${full} non porta elementi`); return; }
    ctx.setTool("select"); ctx.sel = new Set(seen); ctx.refresh();
    ctx.toast(`${seen.length === 1 ? "Scelto 1 elemento" : `Scelti ${seen.length} elementi`}${left ? `. ${left === 1 ? "Uno nascosto resta fuori" : `${left} nascosti restano fuori`}` : ""}`);
  }
  /** tasto destro su una riga: gli stessi comandi del foglio, più quelli della riga. Di una riga nascosta si cambia solo la vista */
  function rowMenu(e: MouseEvent, n: TreeNode, parent: TreeNode | undefined, full: string, view: MenuItem[], dim: boolean) {
    const id = rowPick(n, parent), open = (title: string, groups: MenuGroups) => openMenu(e.clientX, e.clientY, title, groups);
    if (dim || !ctx.sees(id) || !ctx.sees(n.id)) { open(`${full}, nascosto`, [view]); return; }
    // il motore non si evidenzia con il suo albero: la sua riga non fa parte della selezione
    const many = ctx.sel.size > 1 && ctx.sel.has(n.id);
    ctx.setTool("select");
    if (!many) ctx.sel = new Set([id]);
    ctx.refresh();
    if (many) { open(`${ctx.sel.size} elementi selezionati`, ctx.selectionMenu()); return; }
    const p = pointOf(ctx.doc, id), name = n.kind === "wheel" ? ctx.nameOf(n.id).replace(/^./, (c) => c.toUpperCase()) : n.kind === "shaft" ? `Albero ${full}` : full;
    const own = (): MenuGroups => {
      if (n.kind === "motor") return [[{ label: ctx.taking(`Togli motore ${ctx.doc.motors.find((m) => m.id === n.id)!.name}`, () => ctx.toggleMotor(id), [n.id]), icon: ICON.delete, danger: true, run: () => ctx.edit(() => ctx.toggleMotor(id)) }]];
      if (n.kind === "slide") return [[{ label: ctx.taking(`Togli attuatore ${ctx.doc.slides.find((s) => s.id === n.id)!.name}`, () => { ctx.doc.slides = ctx.doc.slides.filter((s) => s.id !== n.id); prune(ctx.doc); }, [n.id]), icon: ICON.delete, danger: true, run: () => ctx.toggleSlide(id) }]];
      if (n.kind === "shaft") return ctx.shaftMenu(shaftOf(ctx.doc, id)!);
      if (p) return ctx.pointMenu(p, { x: p.x, y: p.y }, e);
      const l = linkOf(ctx.doc, id), c = cylinderOf(ctx.doc, id), r = springOf(ctx.doc, id), t = torsionOf(ctx.doc, id), k = camOf(ctx.doc, id), b = beltOf(ctx.doc, id);
      if (b) { const w = b.wheels.find((x) => x.point === n.at)!; return [...ctx.itemMenu({ type: "belt", b }, id, null, e), [ctx.canDropWheel(b, w) && { label: `Togli il centro ${pointOf(ctx.doc, w.point)!.name}`, run: () => ctx.dropWheel(b.id, w.point) }]]; }
      return ctx.itemMenu(l ? { type: "link", l } : c ? { type: "cylinder", c } : r ? { type: "spring", r, at: { x: 0, y: 0 } } : t ? { type: "torsion", t, at: { x: 0, y: 0 } } : { type: "cam", k: k! }, id, null, e);
    };
    open(name, [...own(), view]);
  }
  /** resta visibile solo il ramo, con l'albero e il supporto che lo portano; di nuovo, torna la vista di prima */
  function isolate(n: TreeNode, roots: TreeNode[]) {
    if (ctx.iso?.key === n.key) { const { was } = ctx.iso; ctx.showRows(); for (const k of was) ctx.offRows.add(k); }
    else {
      const was = ctx.iso?.was ?? [...ctx.offRows], keep = new Set(branch(n).map((x) => x.key));
      const above = (list: TreeNode[], up: TreeNode[]): TreeNode[] | null => { for (const x of list) { if (x === n) return up; const r = above(x.kids, [...up, x]); if (r) return r; } return null; };
      for (const x of above(roots, []) ?? []) if (x.kind === "support" || x.kind === "shaft") keep.add(x.key);
      // supporti e guide su cui il ramo poggia altrove
      for (const x of flat([n])) if (x.ref && (x.kind === "slider" || x.kind === "support")) keep.add(x.id);
      ctx.offRows.clear();
      for (const x of flat(roots)) if (!x.ref && !keep.has(x.key)) ctx.offRows.add(x.key);
      ctx.iso = { key: n.key, was };
    }
    ctx.look(); ctx.refresh();
  }
  /** sposta gli elementi del ramo in un livello solo. `apart`: le sue trasmissioni, che uniscono anche altri rami e restano dove sono */
  function layerMenu(at: Pt, items: string[], what: string, now: string[], apart: string[]) {
    const move = (name: string, to: () => string) => ctx.edit(() => {
      const id = to();
      putInLayer(ctx.doc, items, id, true);
      for (const o of layersOf(ctx.doc)) if (o.id !== id) putInLayer(ctx.doc, items, o.id, false);
      const y = layersOf(ctx.doc).find((x) => x.id === id)!, left = apart.filter((b) => layerIds(ctx.doc, beltOf(ctx.doc, b)!).join() !== id).map((b) => ctx.nameOf(b));
      ctx.toast(`${what.replace(/^./, (c) => c.toUpperCase())}: ${items.length === 1 ? "spostato" : `spostati ${items.length} elementi`} in «${name || y.name}»${y.hidden ? ", che ora è nascosto" : ""}${left.length ? `. Non cambia livello: ${left.join(", ")}` : ""}`);
    }, true);
    openMenu(at.x, at.y, `Livello di ${what}`, [layersOf(ctx.doc).map((y): MenuItem => ({ label: `${y.name}${now.length > 1 && now.includes(y.id) ? " (una parte)" : ""}`, radio: true, checked: now.length === 1 && now[0] === y.id, run: () => { if (now.length > 1 || now[0] !== y.id) move(y.name, () => y.id); } })),
      [{ label: "Livello nuovo…", run: () => move("", () => addLayer(ctx.doc).id) }]]);
  }

  return { treeKeys, shut, renderTree, shaftMotion, treePalette };
}
