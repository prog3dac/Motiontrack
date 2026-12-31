/**
 * Progetto collegato a un file del computer, dove il browser lo permette (Chrome ed Edge): «Salva» scrive nel browser come
 * sempre e poi aggiorna anche il file. Il collegamento resta dopo aver chiuso la pagina; il permesso di scrivere lo chiede il browser.
 */
import { closeAsk, openAsk } from "./ask";
import { newProjectId, projectStamp } from "./storage";

type Mode = { mode: "read" | "readwrite" };
/** la parte di File System Access che manca ai tipi di TypeScript */
export interface DiskHandle extends FileSystemFileHandle {
  queryPermission?(m: Mode): Promise<PermissionState>;
  requestPermission?(m: Mode): Promise<PermissionState>;
}
interface Pickers {
  showSaveFilePicker(o: object): Promise<DiskHandle>;
  showOpenFilePicker(o: object): Promise<DiskHandle[]>;
}
/** `key` è anche l'id del progetto nel browser; `sum` è l'impronta dell'ultimo contenuto noto del file, `stamp` il salvataggio nel browser che gli corrisponde */
interface Link { key: string; handle: DiskHandle; name: string; sum: string; stamp?: string; /** il file ha modifiche che nel browser non ci stavano */ ahead?: boolean }

export interface DiskHost {
  project(): { id: string | null; dirty: boolean; stamp?: string };
  /** contenuto del file, com'è ora */
  text(): string;
  suggested(): string;
  /** apre il testo di un file; falso, con il suo messaggio, se non si può */
  open(text: string, id: string | null, dirty: boolean): boolean;
  /** salva nel browser; falso se la memoria è piena */
  saveInBrowser(): boolean;
  /** il contenuto è al sicuro nel file, anche se il browser non ha spazio */
  safe(): void;
  /** ricorda il collegamento nella bozza e aggiorna la testata */
  changed(): void;
  toast(t: string): void;
}

const TYPES = [{ description: "Meccanismo Motiontrack", accept: { "application/vnd.motiontrack+json": [".motiontrack"] } }];
const pickers = window as unknown as Pickers;
export const diskSupported = () => "showSaveFilePicker" in window && window.top === window && !("claude" in window);

async function digest(text: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// --- i collegamenti stanno in IndexedDB: localStorage non può conservare il riferimento a un file ---
async function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open("motiontrack.files", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("links", { keyPath: "key" });
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    try { return await new Promise<T>((ok, no) => { const r = run(db.transaction("links", mode).objectStore("links")); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
    finally { db.close(); }
  } catch { return undefined; } // senza memoria il collegamento vale fino alla chiusura della pagina
}
const recall = (key: string) => store<Link | undefined>("readonly", (s) => s.get(key));
const remember = (l: Link) => store("readwrite", (s) => s.put(l));
export const forgetFile = (key: string) => store("readwrite", (s) => s.delete(key));

export function createDisk(host: DiskHost) {
  let link: Link | null = null, wanted: string | undefined, writing = 0, turn = 0, queue: Promise<unknown> = Promise.resolve(), ready: Promise<unknown> = Promise.resolve();

  const permitted = async (h: DiskHandle, ask: boolean) => {
    if (!h.queryPermission || await h.queryPermission({ mode: ask ? "readwrite" : "read" }) === "granted") return true;
    return ask && await h.requestPermission?.({ mode: "readwrite" }) === "granted";
  };
  const contents = async (h: DiskHandle) => (await h.getFile()).text();
  const why = (e: unknown) => {
    const { name, message } = e as Error;
    return name === "NotFoundError" ? "non c'è più dove era. Con Salva su file… ne scegli un altro" : name === "NotAllowedError" ? "il browser non ha il permesso di scriverlo" : message;
  };

  /** scrive il file: `changed` se qualcun altro lo ha cambiato, altrimenti il motivo per cui non si è potuto */
  async function write(l: Link, text: string, stamp: string | undefined, force: boolean): Promise<"ok" | "changed" | { error: string }> {
    try {
      if (!await permitted(l.handle, true)) return { error: "il browser non ha il permesso di scriverlo" };
      const sum = await digest(text);
      if (!force) { const now = await digest(await contents(l.handle)); if (now !== l.sum && now !== sum) return "changed"; }
      // il browser scrive a parte e sostituisce il file solo alla chiusura: un errore a metà non lo rovina
      const w = await l.handle.createWritable();
      try { await w.write(text); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
      l.sum = sum;
      if (stamp) { l.stamp = stamp; delete l.ahead; } else l.ahead = true;
      return "ok";
    } catch (e) { return { error: why(e) }; }
  }
  /** una scrittura alla volta, con il contenuto di quando è stata chiesta */
  function update(l: Link, inBrowser: boolean, force: boolean): Promise<boolean> {
    const text = host.text(), stamp = inBrowser ? host.project().stamp : undefined, at = turn;
    writing++;
    const job = queue.then(async () => {
      const r = await write(l, text, stamp, force);
      writing--;
      const where = inBrowser ? "Progetto salvato in questo browser" : "La memoria del browser è piena";
      if (r === "ok") {
        if (at === turn) { link = l; if (!inBrowser && host.text() === text) host.safe(); }
        await remember(l);
        host.toast(inBrowser ? `Salvato nel browser e in «${l.name}»` : `Salvato solo in «${l.name}»: la memoria del browser è piena, la prossima volta riapri il file`);
      } else if (r === "changed") {
        host.toast(`${where}. Il file «${l.name}» non è stato aggiornato`);
        if (at === turn) openAsk(innerWidth / 2 - 130, innerHeight / 3, "Il file è cambiato", [], "Sovrascrivi",
          () => ({ ok: true, text: `«${l.name}» è stato modificato altrove dopo l'ultimo salvataggio. Se lo sovrascrivi, quelle modifiche si perdono. Per tenere tutte e due le versioni premi Annulla e usa Salva su file… con un altro nome.` }),
          () => { if (at === turn) void update(l, inBrowser, true); }, () => {});
        // il tasto Invio non deve sovrascrivere da solo
        document.querySelector<HTMLElement>("#ask-box .actions button:last-child")?.focus();
      } else host.toast(`${where}. Il file «${l.name}» non è stato aggiornato: ${r.error}`);
      host.changed();
      return r === "ok";
    });
    queue = job.catch(() => {});
    host.changed();
    return job;
  }

  function set(l: Link | null) { link = l; wanted = undefined; turn++; closeAsk(); }

  return {
    key: () => link?.key ?? wanted,
    linked: () => !!link,
    /** testo della testata quando non ci sono modifiche in sospeso; nullo se il progetto non è collegato */
    state(): { text: string; kind: "saved" | "saving" | "error" } | null {
      if (!link) return null;
      const { id, stamp, dirty } = host.project();
      if (writing) return { text: `Salvo in ${link.name}…`, kind: "saving" };
      return id && !dirty && link.stamp !== stamp ? { text: "File non aggiornato", kind: "error" } : { text: `Salvato in ${link.name}`, kind: "saved" };
    },
    /** dopo «Salva»: aggiorna il file, se c'è */
    async saved(inBrowser: boolean): Promise<void> { await ready; if (link) await update(link, inBrowser, false); },
    /** ritrova il file di un progetto o di una bozza */
    restore(key: string | null | undefined, missing?: () => void): void {
      set(null);
      if (!key) return;
      if (!diskSupported()) { missing?.(); return; }
      const at = turn;
      wanted = key;
      ready = recall(key).then(async (l) => {
        if (at !== turn) return;
        wanted = undefined;
        if (!l) { missing?.(); return; }
        link = l; host.changed();
        // con il permesso già dato si vede subito se il file è cambiato altrove
        if (await permitted(l.handle, false).catch(() => false)) void contents(l.handle).then(digest).then((s) => { if (at === turn && !writing && (s !== l.sum || l.ahead)) host.toast(`Il file «${l.name}» ha modifiche che qui non ci sono: per vedere quella versione usa File → Apri file dal computer…`); }, () => {});
      });
    },
    /** da qui in poi il lavoro non è più quello del file */
    detach(): string | null {
      const l = link;
      if (!l) return null;
      set(null); void forgetFile(l.key);
      return l.name;
    },
    /** il progetto nuovo non è collegato, ma quello di prima resta com'era */
    leave: () => set(null),
    async saveAs(): Promise<void> {
      let handle: DiskHandle;
      try { handle = await pickers.showSaveFilePicker({ id: "motiontrack", suggestedName: link?.name ?? host.suggested(), types: TYPES }); }
      catch (e) { if ((e as Error).name !== "AbortError") host.toast(`File non salvato: ${(e as Error).message}`); return; }
      const inBrowser = host.saveInBrowser(), old = link, l: Link = { key: host.project().id ?? link?.key ?? newProjectId(), handle, name: handle.name, sum: "" };
      // il browser ha già chiesto conferma se il file esisteva
      link = l;
      if (!await update(l, inBrowser, true) && link === l) { link = old; host.changed(); }
    },
    async pickAndOpen(): Promise<void> {
      try { const [h] = await pickers.showOpenFilePicker({ id: "motiontrack", types: TYPES }); if (h) await this.openHandle(h); }
      catch (e) { if ((e as Error).name !== "AbortError") host.toast(`File non aperto: ${(e as Error).message}`); }
    },
    async openHandle(handle: DiskHandle): Promise<void> {
      let text: string;
      try { text = await contents(handle); } catch (e) { host.toast(`File non aperto: ${(e as Error).message}`); return; }
      const sum = await digest(text);
      let known: Link | undefined;
      for (const l of await store<Link[]>("readonly", (s) => s.getAll()) ?? []) if (await l.handle.isSameEntry(handle).catch(() => false)) { known = l; break; }
      const stamp = known && projectStamp(known.key), same = !!stamp && stamp === known!.stamp, own = !!stamp && !same;
      // nel browser c'è un lavoro che il file non ha: resta un progetto a sé
      const key = known && !own ? known.key : newProjectId(), newer = same && (known!.sum !== sum || !!known!.ahead);
      if (!host.open(text, same ? key : null, newer)) return;
      if (own) await forgetFile(known!.key);
      const l: Link = { key, handle, name: handle.name, sum, ...(same ? { stamp } : {}), ...(newer ? { ahead: true } : {}) };
      set(l); await remember(l); host.changed();
      host.toast(own ? `«${l.name}» aperto. Il progetto collegato prima era diverso: resta in Progetti, senza il file` : newer ? `«${l.name}» aperto: è più recente del progetto nel browser, e Salva li mette pari` : `«${l.name}» aperto: Salva aggiorna anche il file`);
    },
  };
}
