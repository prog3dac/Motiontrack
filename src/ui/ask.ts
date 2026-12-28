/** Riquadro accanto al foglio che chiede dei valori prima di una modifica, e dice intanto che cosa succederà. */
import { closeMenu } from "./menu";
import { type StepOptions, withSteps } from "./steps";

export interface AskField { label: string; value: string; unit?: string; steps?: StepOptions }
/** che cosa succede con questi valori; con `ok` falso è il motivo per cui non si può */
export interface AskPreview { text: string; ok: boolean }

let close: (() => void) | null = null;
export const closeAsk = () => close?.();

/** `check` si richiama a ogni tasto; `run` parte solo se dice che si può. Esc e un clic fuori rinunciano */
export function openAsk(x: number, y: number, title: string, fields: AskField[], verb: string, check: (values: string[]) => AskPreview, run: (values: string[]) => void, cancel: () => void): void {
  closeMenu(); closeAsk();
  const box = document.createElement("form"), stop = new AbortController(), { signal } = stop, head = document.createElement("div"), text = document.createElement("p"), row = document.createElement("div"), yes = document.createElement("button"), no = document.createElement("button");
  box.id = "ask-box"; box.noValidate = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", title);
  head.className = "ask-title"; head.textContent = title;
  text.className = "ask-text"; text.setAttribute("aria-live", "polite");
  row.className = "actions";
  yes.type = "submit"; yes.className = "primary"; yes.textContent = verb;
  no.type = "button"; no.textContent = "Annulla";
  const inputs = fields.map((f) => {
    const label = document.createElement("label"), name = document.createElement("span"), wrap = document.createElement("span"), input = document.createElement("input"), unit = document.createElement("span");
    label.className = "field"; name.textContent = f.label; wrap.className = "unit"; unit.textContent = f.unit ?? "";
    input.type = "text"; input.inputMode = "decimal"; input.value = f.value; input.setAttribute("aria-label", f.label);
    wrap.append(withSteps(input, { ...f.steps, draft: true }), unit); label.append(name, wrap); box.append(label);
    return input;
  });
  box.prepend(head);
  row.append(yes, no); box.append(text, row);
  const values = () => inputs.map((i) => i.value), show = () => { const p = check(values()); text.textContent = p.text; text.classList.toggle("bad", !p.ok); yes.disabled = !p.ok; };
  const end = (then: () => void) => { close?.(); then(); };
  close = () => { close = null; stop.abort(); box.remove(); };
  box.oninput = show;
  box.onsubmit = (e) => { e.preventDefault(); show(); if (!yes.disabled) { const v = values(); end(() => run(v)); } };
  no.onclick = () => end(cancel);
  // i tasti del foglio non valgono finché il riquadro è aperto
  box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); end(cancel); } });
  document.addEventListener("keydown", (e) => { if (box.contains(e.target as Node)) return; e.preventDefault(); e.stopPropagation(); if (e.key === "Escape") end(cancel); }, { capture: true, signal });
  document.addEventListener("pointerdown", (e) => {
    if (box.contains(e.target as Node)) return;
    if ((e.target as Element).closest?.("#canvas")) { e.preventDefault(); e.stopPropagation(); }
    end(cancel);
  }, { capture: true, signal });
  document.body.append(box);
  show();
  // vicino ai bordi si sposta per restare tutto nella finestra, anche con un testo più lungo
  box.style.left = `${Math.max(4, Math.min(x, innerWidth - box.offsetWidth - 4))}px`;
  box.style.top = `${Math.max(4, Math.min(y, innerHeight - box.offsetHeight - 60))}px`;
  const first = () => { if (inputs[0]) { inputs[0].focus(); inputs[0].select(); } else yes.focus(); };
  first();
  // aperto con un clic sul foglio, il browser toglie subito dopo il fuoco: va ripreso
  requestAnimationFrame(() => { if (box.isConnected && !box.contains(document.activeElement)) first(); });
}
