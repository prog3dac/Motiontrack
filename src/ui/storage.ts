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
/** lancia un errore se la memoria del browser è piena; restituisce la data di salvataggio */
export function saveProject(id: string, doc: MechDoc): string {
  const updatedAt = new Date().toISOString();
  set(PREFIX + id, JSON.stringify({ updatedAt, doc }));
  return updatedAt;
}
/** data dell'ultimo salvataggio: se non è quella che si conosce, il progetto è stato salvato da un'altra scheda */
export function projectStamp(id: string): string | undefined {
  try { return (JSON.parse(get(PREFIX + id) ?? "null") as { updatedAt: string } | null)?.updatedAt; } catch { return undefined; }
}
export const deleteProject = (id: string) => del(PREFIX + id);

/**
 * Lavoro aperto, per ritrovarlo dopo aver ricaricato la pagina. Ogni scheda ha la sua bozza e la tiene occupata con un
 * blocco del browser finché resta aperta, così due schede non si sovrascrivono.
 */
export interface Draft { id: string | null; dirty: boolean; doc: MechDoc; /** ultimo salvataggio noto del progetto */ stamp?: string; /** collegamento al file del computer */ file?: string }
interface Stored { id: string | null; dirty: boolean; doc: MechDoc | null; stamp?: string; file?: string; at?: string }
const TAB = "motiontrack.tab";
let slot = DRAFT, source = DRAFT;
/** questa scheda parte da un foglio suo, perché il lavoro è aperto in un'altra */
export let openElsewhere = false;

const isDraft = (k: string) => k === DRAFT || k.startsWith(`${DRAFT}.`);
const draftKeys = () => (persistent ? Object.keys(localStorage) : [...memory.keys()]).filter(isDraft);
const readStored = (k: string): Stored | null => { try { return JSON.parse(get(k) ?? "null") as Stored | null; } catch { return null; } };
const locks = () => (typeof navigator !== "undefined" ? (navigator as { locks?: LockManager }).locks : undefined);
/** occupa la bozza fino alla chiusura della pagina; falso se la usa un'altra scheda */
const hold = (key: string) => new Promise<boolean>((done) => {
  const l = locks();
  if (!l) { done(true); return; }
  l.request(key, { ifAvailable: true }, (lock) => { done(!!lock); return lock ? new Promise<void>(() => {}) : undefined; }).catch(() => done(true));
});
async function heldKeys(): Promise<Set<string>> {
  try { return new Set(((await locks()?.query())?.held ?? []).map((x) => x.name ?? "")); } catch { return new Set(); }
}
/** sceglie la bozza di questa scheda, da chiamare prima di `loadDraft` */
export async function claimDraft(): Promise<void> {
  if (!persistent) return;
  let own: string | null = null;
  try { own = sessionStorage.getItem(TAB); } catch { /* senza memoria di scheda si riparte dall'ultima bozza */ }
  const take = (key: string, from = key) => { slot = key; source = from; try { sessionStorage.setItem(TAB, key); } catch { /* come sopra */ } };
  if (own && isDraft(own)) {
    // ricaricando, la pagina di prima può liberare la bozza un attimo dopo
    for (let i = 0; i < 5; i++) { if (await hold(own)) { take(own); return; } await new Promise((r) => setTimeout(r, 60)); }
    // scheda duplicata: stesso lavoro, ma da qui in poi con una bozza sua
    const key = `${DRAFT}.${newProjectId()}`;
    await hold(key); take(key, own);
    return;
  }
  const busy = await heldKeys(), free = draftKeys().filter((k) => !busy.has(k)).map((k) => ({ k, d: readStored(k) }));
  free.sort((a, b) => (b.d?.at ?? "").localeCompare(a.d?.at ?? ""));
  for (const { k } of free) if (await hold(k)) {
    take(k);
    // le bozze chiuse e già salvate nel loro progetto non servono più
    for (const x of free) if (x.k !== k && (!x.d || !x.d.dirty)) del(x.k);
    return;
  }
  if (!busy.has(DRAFT) && await hold(DRAFT)) { take(DRAFT); return; }
  openElsewhere = true;
  const key = `${DRAFT}.${newProjectId()}`;
  await hold(key); take(key);
}
/** falso se la memoria del browser è piena e le ultime modifiche non sono al sicuro */
export function saveDraft(d: Draft): boolean {
  const at = new Date().toISOString();
  try { set(slot, JSON.stringify({ ...d, at })); return true; } catch { /* memoria piena */ }
  if (d.dirty || !d.id) return false;
  // il progetto è già salvato: basta ricordare qual è
  try { set(slot, JSON.stringify({ id: d.id, dirty: false, doc: null, stamp: d.stamp, file: d.file, at })); return true; } catch { return false; }
}
const toDraft = (d: Stored | null): Draft | null => d && { id: d.id, dirty: d.dirty, stamp: d.stamp, file: d.file, doc: d.doc ? readFile(JSON.stringify(d.doc)) : loadProject(d.id!) };
export function loadDraft(): Draft | null { try { return toDraft(readStored(source)); } catch { return null; } }

/** bozze non salvate rimaste da schede chiuse */
export async function leftDrafts(): Promise<{ key: string; name: string; at: string }[]> {
  const busy = await heldKeys();
  return draftKeys().filter((k) => k !== slot && !busy.has(k)).flatMap((key) => {
    const d = readStored(key);
    return d?.dirty && d.doc ? [{ key, name: String(d.doc.name), at: d.at ?? "" }] : [];
  }).sort((a, b) => b.at.localeCompare(a.at));
}
export function readDraft(key: string): Draft { const d = toDraft(readStored(key)); if (!d) throw new Error("bozza non trovata"); return d; }
export const deleteDraft = (key: string) => del(key);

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
export async function download(filename: string, text: string | Blob, type: string): Promise<void> {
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
