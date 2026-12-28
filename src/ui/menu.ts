/** Menu contestuale: si apre col tasto destro accanto al puntatore, si usa col mouse o con la tastiera. */

export interface MenuItem {
  label: string;
  run: () => void;
  /** tasto che fa la stessa cosa, scritto a destra */
  key?: string;
  /** contenuto SVG 20×20 */
  icon?: string;
  /** voce con la spunta: accesa o spenta */
  checked?: boolean;
  /** una sola scelta possibile tra le voci vicine */
  radio?: boolean;
  /** perché ora non si può usare; la voce resta visibile ma spenta */
  off?: string | false;
  danger?: boolean;
  /** fa vedere sul foglio di che cosa parla la voce, mentre è indicata */
  show?: (on: boolean) => void;
}
/** gruppi di voci, divisi da una riga; le voci vuote non compaiono */
export type MenuGroups = (MenuItem | false | null | undefined)[][];

let close: (() => void) | null = null;
export const closeMenu = () => close?.();

export function openMenu(x: number, y: number, title: string, groups: MenuGroups): void {
  closeMenu();
  const box = document.createElement("div"), stop = new AbortController(), { signal } = stop;
  box.id = "context-menu"; box.tabIndex = -1;
  box.setAttribute("role", "menu"); box.setAttribute("aria-label", title);
  const head = document.createElement("div");
  head.className = "cm-title"; head.textContent = title;
  box.append(head);
  let lit: MenuItem | null = null;
  const light = (i: MenuItem | null) => { if (i === lit) return; lit?.show?.(false); lit = i; i?.show?.(true); };
  close = () => { close = null; stop.abort(); light(null); box.remove(); };
  for (const g of groups) {
    const items = g.filter((i): i is MenuItem => !!i);
    if (!items.length) continue;
    const group = document.createElement("div");
    group.className = "cm-group"; group.setAttribute("role", "group");
    for (const i of items) {
      const b = document.createElement("button"), mark = document.createElement("span"), text = document.createElement("span"), check = i.checked !== undefined;
      b.type = "button"; b.disabled = !!i.off; b.className = i.danger ? "danger" : ""; b.title = i.off || "";
      b.setAttribute("role", check ? (i.radio ? "menuitemradio" : "menuitemcheckbox") : "menuitem");
      if (check) b.setAttribute("aria-checked", String(i.checked));
      mark.className = "cm-mark";
      const icon = !check ? i.icon : i.radio ? `<circle cx="10" cy="10" r="6.5"/>${i.checked ? `<circle cx="10" cy="10" r="3" fill="currentColor"/>` : ""}` : `<rect x="3.5" y="3.5" width="13" height="13" rx="2"/>${i.checked ? `<path d="M6.5 10.5 L9 13 L13.5 7"/>` : ""}`;
      if (icon) mark.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>`;
      text.textContent = i.label;
      b.append(mark, text);
      if (i.key) { const k = document.createElement("kbd"); k.textContent = i.key; b.append(k); }
      b.onclick = () => { closeMenu(); i.run(); };
      b.onfocus = () => light(i);
      b.onpointerenter = () => b.focus({ preventScroll: true });
      group.append(b);
    }
    box.append(group);
  }
  document.body.append(box);
  // vicino ai bordi il menu si sposta per restare tutto nella finestra
  box.style.left = `${Math.max(4, x + box.offsetWidth + 4 > innerWidth ? Math.min(x, innerWidth - 4) - box.offsetWidth : x)}px`;
  box.style.top = `${Math.max(4, Math.min(y, innerHeight - box.offsetHeight - 4))}px`;
  box.focus({ preventScroll: true });
  // aperto premendo sul foglio, il browser toglie subito dopo il fuoco: va ripreso
  requestAnimationFrame(() => { if (box.isConnected && !box.contains(document.activeElement)) box.focus({ preventScroll: true }); });

  box.addEventListener("contextmenu", (e) => e.preventDefault());
  box.addEventListener("keydown", (e) => {
    const list = [...box.querySelectorAll<HTMLButtonElement>("button:enabled")], at = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = ({ ArrowDown: at + 1, ArrowUp: at < 0 ? list.length - 1 : at - 1 + list.length, Home: 0, End: list.length - 1 } as Record<string, number>)[e.key];
    if (go !== undefined) { e.preventDefault(); e.stopPropagation(); if (list.length) list[go % list.length]!.focus(); return; }
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
    if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); return; }
    // gli altri tasti valgono come a menu chiuso
    if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) closeMenu();
  });
  // il clic fuori chiude il menu e basta: sul foglio non sceglie e non sposta niente
  document.addEventListener("pointerdown", (e) => {
    if (box.contains(e.target as Node)) return;
    closeMenu();
    if (e.button === 0 && (e.target as Element).closest?.("#canvas, .el-canvas")) { e.preventDefault(); e.stopPropagation(); }
  }, { capture: true, signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, { capture: true, signal });
  document.addEventListener("wheel", (e) => { if (!box.contains(e.target as Node)) closeMenu(); }, { capture: true, passive: true, signal });
  window.addEventListener("resize", closeMenu, { signal });
  window.addEventListener("blur", closeMenu, { signal });
}

/** pulsante destro; sul Mac anche Ctrl e clic */
export const isRight = (e: MouseEvent) => e.button === 2 || (e.button === 0 && e.ctrlKey && /Mac/.test(navigator.platform ?? ""));

/** «a», «a e b», «a, b e c»; oltre tre, quanti altri */
export function listing(names: string[]): string {
  const l = names.length > 3 ? [...names.slice(0, 2), `altri ${names.length - 2} elementi`] : names;
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : l[0] ?? "";
}
