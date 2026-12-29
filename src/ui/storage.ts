/** Progetti salvati nella memoria del browser; se non è disponibile si usa la memoria della pagina, e lo si dice. */
import { type MechDoc, parseDoc } from "../model/doc";
import { upgradeSketches } from "../sim/sketch";

const PREFIX = "motiontrack.project.", DRAFT = "motiontrack.draft";
export interface ProjectInfo { id: string; name: string; updatedAt: string }

const memory = new Map<string, string>();
export const persistent = (() => {
  try { localStorage.setItem("motiontrack.probe", "1"); localStorage.removeItem("motiontrack.probe"); return true; } catch { return false; }
})();
const get = (k: string) => (persistent ? localStorage.getItem(k) : memory.get(k) ?? null);
const set = (k: string, v: string) => { if (persistent) localStorage.setItem(k, v); else memory.set(k, v); };
const del = (k: string) => { if (persistent) localStorage.removeItem(k); else memory.delete(k); };
const keys = () => (persistent ? Object.keys(localStorage) : [...memory.keys()]).filter((k) => k.startsWith(PREFIX));

/** legge un meccanismo salvato, portandolo alle regole attuali */
export const readFile = (text: string): MechDoc => upgradeSketches(parseDoc(text));

export const newProjectId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function listProjects(): ProjectInfo[] {
  return keys().flatMap((k) => {
    try {
      const p = JSON.parse(get(k)!) as { updatedAt: string; doc: MechDoc };
      return [{ id: k.slice(PREFIX.length), name: String(p.doc.name), updatedAt: String(p.updatedAt) }];
    } catch { return []; }
  }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export function loadProject(id: string): MechDoc {
  const raw = get(PREFIX + id);
  if (!raw) throw new Error("progetto non trovato");
  return readFile(JSON.stringify((JSON.parse(raw) as { doc: unknown }).doc));
}
/** lancia un errore se la memoria del browser è piena */
export function saveProject(id: string, doc: MechDoc) { set(PREFIX + id, JSON.stringify({ updatedAt: new Date().toISOString(), doc })); }
export const deleteProject = (id: string) => del(PREFIX + id);

/** lavoro aperto, per ritrovarlo dopo aver ricaricato la pagina */
export interface Draft { id: string | null; dirty: boolean; doc: MechDoc }
export function saveDraft(d: Draft) { try { set(DRAFT, JSON.stringify(d)); } catch { /* memoria piena: resta il salvataggio esplicito */ } }
export function loadDraft(): Draft | null {
  try {
    const d = JSON.parse(get(DRAFT) ?? "null") as Draft | null;
    return d && { id: d.id, dirty: d.dirty, doc: readFile(JSON.stringify(d.doc)) };
  } catch { return null; }
}

/** palette a sinistra nascosta: scelta di questo browser, non del progetto */
const PALETTE_HIDDEN = "motiontrack.palette-hidden";
export const loadPaletteHidden = () => get(PALETTE_HIDDEN) === "1";
export function savePaletteHidden(hidden: boolean) { try { set(PALETTE_HIDDEN, hidden ? "1" : "0"); } catch { /* memoria piena: vale fino alla chiusura */ } }

/** informazioni al passaggio del mouse: accese finché non si spengono, anche questa è una scelta del browser */
const INFO_OFF = "motiontrack.info-off";
export const loadInfo = () => get(INFO_OFF) !== "1";
export function saveInfo(on: boolean) { try { set(INFO_OFF, on ? "0" : "1"); } catch { /* memoria piena: vale fino alla chiusura */ } }

/* sulle pagine pubblicate su claude.ai i file si scaricano con la funzione della pagina */
interface Downloads { save(f: { filename: string; data: Blob }): Promise<unknown> }
interface Host { use(name: string): Promise<Downloads | null> }
export async function download(filename: string, text: string, type: string): Promise<void> {
  const data = new Blob([text], { type });
  const host = (window as unknown as { claude?: Host }).claude;
  if (host?.use) {
    let d: Downloads | null = null;
    try { d = await host.use("downloads"); } catch { /* non disponibile: si usa il collegamento */ }
    if (d) { await d.save({ filename, data }); return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
