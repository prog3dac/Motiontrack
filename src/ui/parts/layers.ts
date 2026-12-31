/** Livelli: pannello, finestra sul foglio e filtri per tipo. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { $, el } from "./shared";
import { addLayer, carriers, LAYER_COLORS, layerIds, layersOf, ownersOf, putInLayer, removeLayer, splitLayer, taggedOf, visibleIds } from "../../model/layers";
import { byKind, KINDS } from "../../model/kinds";
import { linkOf, type MLayer } from "../../model/doc";
import type { Ctx } from "./ctx";

export function layerWindow(ctx: Ctx) {
  /** livelli della selezione: una spunta per ognuno, incerta se vale solo per una parte */
  function layerFields(): Node[] {
    const all = layersOf(ctx.doc), items = taggedOf(ctx.doc, ctx.sel);
    if (all.length < 2) return ctx.sel.size > 1 && items.length ? [ctx.h3("Livelli"), ctx.button("Sposta in un livello nuovo", moveToNewLayer)] : [];
    if (!items.length) {
      const names = all.filter((y) => [...ctx.sel].some((id) => ownersOf(ctx.doc, id).some((e) => layerIds(ctx.doc, e).includes(y.id)))).map((y) => y.name);
      return names.length ? [ctx.h3("Livelli"), ctx.note(`${names.join(", ")}. Un punto segue gli elementi che unisce.`)] : [];
    }
    const rows = all.map((y) => {
      const n = items.filter((e) => layerIds(ctx.doc, e).includes(y.id)).length, row = ctx.check(y.name + (y.hidden ? " (nascosto)" : ""), n === items.length, (v) => {
        let kept = 0;
        ctx.edit(() => { kept = putInLayer(ctx.doc, ctx.sel, y.id, v); }, true);
        if (kept) ctx.toast("Un elemento sta sempre in almeno un livello: prima spunta quello in cui metterlo");
        else if (!ctx.sel.size) ctx.toast(`${items.length === 1 ? "L'elemento ora è" : "Gli elementi ora sono"} solo in livelli nascosti`);
      });
      row.querySelector("input")!.indeterminate = n > 0 && n < items.length;
      row.querySelector("input")!.after(swatch(y));
      return row;
    });
    return [ctx.h3("Livelli"), ...rows, ctx.button("Sposta in un livello nuovo", moveToNewLayer)];
  }
  function moveToNewLayer() {
    const ids = new Set(ctx.sel);
    let name = "";
    ctx.edit(() => {
      const y = addLayer(ctx.doc);
      name = y.name;
      putInLayer(ctx.doc, ids, y.id, true);
      for (const o of layersOf(ctx.doc)) if (o.id !== y.id) putInLayer(ctx.doc, ids, o.id, false);
    }, true);
    showLayerWindow(true);
    ctx.toast(`Spostati in «${name}»`);
  }
  // --- finestra dei livelli: resta sul foglio, che intanto si può usare --------------------------
  const swatch = (y: MLayer) => { const c = el("span", { className: "layer-dot" }); c.style.background = y.color ?? "var(--muted)"; return c; };
  /** livello di cui si sta scegliendo il colore */
  let picking: string | null = null;
  /** mentre si conferma un nome la finestra non si rifà, o il clic che ha chiuso il campo andrebbe perso */
  let naming = false;
  function showLayerWindow(on: boolean) {
    const box = $("#layers-window");
    box.hidden = !on;
    picking = null;
    ctx.refresh();
    if (on) placeLayerWindow(box.offsetLeft, box.offsetTop);
  }
  /** la tiene dentro il foglio */
  function placeLayerWindow(x: number, y: number) {
    const box = $("#layers-window");
    box.style.left = `${Math.max(4, Math.min(x, ctx.stage.clientWidth - box.offsetWidth - 4))}px`;
    box.style.top = `${Math.max(4, Math.min(y, ctx.stage.clientHeight - 48))}px`;
  }
  function renderLayerWindow() {
    const open = !$("#layers-window").hidden, body = $("#layers-body");
    $("#rail-layers").classList.toggle("on", open);
    $("#rail-layers").setAttribute("aria-expanded", String(open));
    if (!open || naming) return;
    const all = layersOf(ctx.doc), act = ctx.activeLayer().id, many = all.length > 1, bodies = new Set(ctx.doc.cams.map((c) => c.link));
    /** aste, cilindri, camme, trasmissioni e punti isolati di un livello */
    const inside = (id: string) => carriers(ctx.doc).filter((e) => !bodies.has(e.id) && layerIds(ctx.doc, e).includes(id)).map((e) => e.id)
      .concat(ctx.doc.cams.filter((c) => layerIds(ctx.doc, linkOf(ctx.doc, c.link)!).includes(id)).map((c) => c.id));
    const own = (id: string) => { ctx.doc.layers ??= layersOf(ctx.doc); return ctx.doc.layers.find((x) => x.id === id)!; };
    const again = (fn: () => boolean | void) => { ctx.edit(fn, true); if (ctx.rail === "draw") ctx.renderPalette(); };
    /** pulsante che ritrova il fuoco quando la finestra si rifà */
    const tap = (key: string, text: string, label: string, run: () => void, cls = "") => { const b = ctx.button(text, run, cls); b.dataset.key = key; b.title = label; b.setAttribute("aria-label", label); return b; };
    const focus = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;

    const rows = all.flatMap((y) => {
      const ids = inside(y.id), here = y.id === act && many;
      const draw = tap(`draw-${y.id}`, "", `${y.name}: disegna qui i nuovi elementi`, () => { ctx.current = y.id; ctx.showLayers((x) => x === y.id || !ctx.isOff(x)); }, "icon eye");
      draw.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 L5 12.5 L13.5 4 L16 6.5 L7.5 15 Z"/></svg>`;
      draw.setAttribute("aria-pressed", String(here || !many));
      const eye = tap(`eye-${y.id}`, "", `${y.name}: visibile`, () => ctx.toggleLayer(y.id), "icon eye");
      eye.innerHTML = eyeIcon(!y.hidden);
      eye.title = y.hidden ? "Mostra il livello" : "Nascondi il livello";
      eye.setAttribute("aria-pressed", String(!y.hidden));
      draw.disabled = eye.disabled = !many;
      const color = tap(`color-${y.id}`, "", `${y.name}: colore`, () => { picking = picking === y.id ? null : y.id; renderLayerWindow(); }, "icon eye");
      color.append(swatch(y));
      color.setAttribute("aria-expanded", String(picking === y.id));
      const name = el("input", { type: "text", value: y.name, maxLength: 60 });
      name.setAttribute("aria-label", "Nome del livello");
      name.dataset.key = `name-${y.id}`;
      name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };
      name.onchange = () => {
        const t = name.value.trim();
        if (!t) { name.value = own(y.id).name; return; }
        naming = true;
        try { again(() => { own(y.id).name = t; }); } finally { naming = false; }
      };
      const count = tap(`count-${y.id}`, String(ids.length), `${y.name}: seleziona i suoi elementi (${ids.length})`, () => { ctx.setTool("select"); ctx.sel = new Set(ids); ctx.refresh(); }, "link");
      count.disabled = ctx.sim || !!y.hidden || !ids.length;
      const only = tap(`only-${y.id}`, "Solo", `Solo ${y.name}`, () => ctx.onlyLayer(y.id));
      const into = here ? all.find((x) => x.id !== y.id && !x.hidden) ?? all.find((x) => x.id !== y.id)! : ctx.activeLayer();
      const drop = tap(`drop-${y.id}`, "✕", many ? `Elimina ${y.name}. Gli elementi restano: quelli che stanno solo qui passano a ${into.name}` : "L'ultimo livello non si elimina", () => {
        let moved = 0;
        again(() => { moved = removeLayer(ctx.doc, y.id, into.id); });
        ctx.toast(`Livello «${y.name}» tolto${moved ? `: ${moved === 1 ? "un elemento passa" : `${moved} elementi passano`} a «${into.name}»` : ""}`);
      }, "icon danger");
      only.disabled = drop.disabled = !many;
      const row = el("div", { className: `layer${here ? " on" : ""}${y.hidden ? " off" : ""}` }, draw, eye, color, name, count, only, drop);
      return picking === y.id ? [row, colorRow(y, (c) => { picking = null; again(() => { own(y.id).color = c; }); })] : [row];
    });
    const foot = el("div", { className: "layers-foot" }, ctx.button("Nuovo livello", () => again(() => { ctx.current = addLayer(ctx.doc).id; }), "primary"),
      ctx.button("Un livello per meccanismo", () => {
        const y = ctx.activeLayer();
        let made = 0;
        again(() => { made = splitLayer(ctx.doc, y.id).length; if (!made) return false; });
        ctx.toast(made ? `«${y.name}» diviso in ${made + 1} livelli` : `In «${y.name}» c'è un solo meccanismo: per dividerlo seleziona gli elementi e usa il pannello a destra`);
      }));
    if (many) foot.append(ctx.button("Mostra tutti", () => ctx.showLayers(() => true)));
    const views = many ? [ctx.check("Colori dei livelli sul foglio", ctx.opts.tints, (v) => { ctx.opts.tints = v; ctx.syncView(); ctx.render(); }), ctx.check("Elementi nascosti in trasparenza", ctx.opts.ghost, (v) => { ctx.opts.ghost = v; ctx.syncView(); ctx.render(); })] : [];
    body.replaceChildren(el("div", { className: "layer layers-names" }, ...["Disegna", "Vedi", "Colore", "Nome", "Elementi"].map((t) => el("span", { textContent: t }))), ...rows, foot, ...views,
      ctx.note(many ? "Per assegnare gli elementi, selezionali e usa le spunte nel pannello a destra. Chi sta in più livelli visibili ne alterna i colori." : "Con un livello solo il disegno resta com'è: i colori compaiono dal secondo livello."));
    if (focus) body.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }
  function colorRow(y: MLayer, set: (c: string) => void): Node {
    const box = el("div", { className: "layer-colors" }), others = layersOf(ctx.doc).filter((x) => x.id !== y.id);
    for (const [c, name] of LAYER_COLORS) {
      const b = ctx.button("", () => set(c), "icon"), by = others.find((x) => x.color === c);
      b.append(swatch({ ...y, color: c }));
      b.title = name + (by ? `, già di «${by.name}»` : "");
      b.setAttribute("aria-label", b.title);
      b.setAttribute("aria-pressed", String(y.color === c));
      box.append(b);
    }
    const free = el("input", { type: "color", value: y.color ?? LAYER_COLORS[0]![0] });
    free.onchange = () => set(free.value);
    box.append(el("label", { className: "layer-free" }, free, "Altro"));
    return box;
  }
  const eyeIcon = (on: boolean) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10 C5 5 15 5 18 10 C15 15 5 15 2 10 Z"/><circle cx="10" cy="10" r="2.4"/>${on ? "" : `<path d="M4 17 L16 3"/>`}</svg>`;
  /** menu dei livelli in basso, che resta anche in Simula */
  function syncLayers() {
    const all = layersOf(ctx.doc), box = $("#layer-menu"), on = all.filter((y) => !y.hidden).length;
    box.hidden = all.length < 2;
    box.classList.toggle("partial", on < all.length);
    box.querySelector("summary")!.textContent = `${on < all.length ? `Livelli ${on} di ${all.length}` : "Livelli"} ▾`;
    renderLayerWindow();
    $("#layer-menu-body").replaceChildren(...all.map((y) => {
      const b = ctx.button("Solo", () => ctx.onlyLayer(y.id), "link");
      b.setAttribute("aria-label", `Solo ${y.name}`);
      const c = ctx.check(y.name, !y.hidden, () => ctx.toggleLayer(y.id));
      c.querySelector("input")!.after(swatch(y));
      return el("div", { className: "layer-row" }, c, b);
    }), ctx.button("Mostra tutti", () => ctx.showLayers(() => true)), ctx.button("Gestisci livelli…", () => showLayerWindow(true)));
  }
  /** menu dei tipi in basso: una riga per ogni tipo che c'è sul foglio, anche in Simula */
  function syncKinds() {
    const all = byKind(ctx.doc), here = KINDS.filter(([k]) => all[k].length), on = here.filter(([k]) => !ctx.offKinds.has(k)).length, box = $("#kind-menu"), base = visibleIds(ctx.doc);
    box.hidden = here.length < 2 && !ctx.offKinds.size && !ctx.offRows.size;
    box.classList.toggle("partial", on < here.length || ctx.offRows.size > 0);
    box.querySelector("summary")!.textContent = `${on < here.length ? `Tipi ${on} di ${here.length}` : "Tipi"}${ctx.offRows.size ? ", vista parziale" : ""} ▾`;
    const focus = box.contains(document.activeElement) ? document.activeElement!.getAttribute("aria-label") : null;
    $("#kind-menu-body").replaceChildren(...here.map(([k, name]) => {
      // si scelgono anche i tipi nascosti: scegliendoli si accendono
      const items = all[k].filter((e) => !base || base.has(e.id)), solo = ctx.button("Solo", () => ctx.showKinds((x) => x === k), "link"), pick = ctx.button(String(items.length), () => {
        ctx.offKinds.delete(k); ctx.look(); ctx.setTool("select"); ctx.sel = new Set(items.flatMap((e) => e.pick).filter(ctx.sees)); ctx.refresh();
      }, "link");
      solo.setAttribute("aria-label", `Solo ${name}`);
      pick.title = `Seleziona: ${name}`; pick.setAttribute("aria-label", `Seleziona ${name} (${items.length})`);
      pick.disabled = ctx.sim || !items.length;
      const c = ctx.check(name, !ctx.offKinds.has(k), (v) => ctx.showKinds((x) => (x === k ? v : !ctx.offKinds.has(x))));
      c.querySelector("input")!.setAttribute("aria-label", name);
      return el("div", { className: "layer-row kind-row" }, c, pick, solo);
    }), ...(ctx.offRows.size ? [ctx.note(ctx.iso ? "La gerarchia isola un ramo." : "La gerarchia nasconde alcuni elementi.")] : []), ctx.button("Mostra tutti", () => { ctx.showRows(); ctx.showKinds(() => true); }));
    if (focus) [...box.querySelectorAll<HTMLElement>("[aria-label]")].find((x) => x.getAttribute("aria-label") === focus)?.focus();
  }

  return { syncLayers, syncKinds, placeLayerWindow, layerFields, swatch, eyeIcon, showLayerWindow, moveToNewLayer };
}
