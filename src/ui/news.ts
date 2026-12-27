/** Finestra «Novità»: versione in uso e registro delle modifiche. */
import { APP_VERSION, noteParts, parseChangelog } from "./changelog";

/** ultima versione di cui l'utente ha visto le novità */
const VERSION_KEY = "motiontrack.version";

export async function openNews() {
  const body = document.querySelector<HTMLElement>("#news-body")!;
  document.querySelector<HTMLElement>("#news-dialog")!.hidden = false;
  const text = await import("./changelogText").catch(() => null);
  if (!text) { body.textContent = "Novità non caricate: controlla la connessione e ricarica la pagina."; return; }
  body.replaceChildren();
  for (const r of parseChangelog(text.CHANGELOG)) {
    const h = document.createElement("h3"), d = document.createElement("span"), ul = document.createElement("ul");
    h.textContent = `Versione ${r.version}` + (r.version === APP_VERSION ? " (in uso)" : "");
    d.className = "news-date";
    d.textContent = r.date;
    h.append(" ", d);
    for (const n of r.notes) {
      const li = document.createElement("li");
      for (const { tag, text } of noteParts(n)) {
        if (!tag) { li.append(text); continue; }
        const part = document.createElement(tag);
        part.textContent = text;
        li.append(part);
      }
      ul.append(li);
    }
    body.append(h, ul);
  }
  try { localStorage.setItem(VERSION_KEY, APP_VERSION); } catch { /* nessuna memoria */ }
}

/** Scrive la versione nell'intestazione e, dopo un aggiornamento, mostra le novità una volta (al primo avvio no). */
export function initNews() {
  document.querySelector("#app-version")!.textContent = `v${APP_VERSION}`;
  try {
    const seen = localStorage.getItem(VERSION_KEY);
    if (seen && seen !== APP_VERSION) void openNews();
    else if (!seen) localStorage.setItem(VERSION_KEY, APP_VERSION);
  } catch { /* nessuna memoria */ }
}
