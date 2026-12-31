// Salva su un file del computer. Uso: come editor.mjs
// Le finestre del sistema non si possono comandare: le si sostituisce con file veri della memoria privata del browser.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), errors = [];
const setup = (ctx) => ctx.addInitScript(() => {
  const pick = async (create) => (await navigator.storage.getDirectory()).getFileHandle(sessionStorage.pickName, { create });
  window.showSaveFilePicker = async (o) => { sessionStorage.suggested = o.suggestedName; if (!sessionStorage.pickName) throw new DOMException("", "AbortError"); return pick(true); };
  window.showOpenFilePicker = async () => [await pick(false)];
  Object.defineProperty(window, "launchQueue", { value: { setConsumer(f) { window.launch = f; } } });
  FileSystemFileHandle.prototype.queryPermission = async () => localStorage.perm ?? "granted";
  FileSystemFileHandle.prototype.requestPermission = async () => (localStorage.perm === "prompt" ? "granted" : localStorage.perm ?? "granted");
});
const fresh = async () => { const c = await browser.newContext({ viewport: { width: 1440, height: 860 } }); await setup(c); return c; };
const ready = (p) => p.waitForFunction(() => document.body.dataset.ready === "1");
const tab = async (ctx) => { const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on("pageerror", (e) => errors.push(e.message)); await p.goto(url); await ready(p); return p; };
const menu = async (p, act) => { await p.click("#file-menu summary"); await p.click(`#file-menu [data-act="${act}"]`); };
const pick = (p, n) => p.evaluate((x) => { sessionStorage.pickName = x; }, n);
const read = (p, n) => p.evaluate(async (x) => (await (await (await navigator.storage.getDirectory()).getFileHandle(x)).getFile()).text(), n);
const put = (p, n, t) => p.evaluate(async ([x, y]) => { const h = await (await navigator.storage.getDirectory()).getFileHandle(x, { create: true }), w = await h.createWritable(); await w.write(y); await w.close(); }, [n, t]);
const state = (p, re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector("#save-state").textContent), re);
const toast = (p, re) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector("#toast").textContent), re);
const projects = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("motiontrack.project.")).length);
const x0 = async (p, n) => JSON.parse(await read(p, n)).points[0].x;
const move = async (p) => { await p.keyboard.press("Control+a"); await p.keyboard.press("ArrowRight"); };
const save = (p) => p.keyboard.press("Control+s");

{
  const ctx = await fresh(), p = await tab(ctx);
  // --- senza file Salva fa quello che faceva ---
  await p.selectOption("#examples", "jansen"); await save(p);
  assert.equal(await p.textContent("#save-state"), "Salvato"); assert.match(await p.textContent("#toast"), /salvato in questo browser/);
  assert.equal(await p.locator("#btn-unlink").isHidden(), true);
  // rinunciando alla finestra non cambia niente
  await menu(p, "disk-save"); await p.waitForTimeout(50); assert.equal(await p.textContent("#save-state"), "Salvato");
  assert.match(await p.evaluate(() => sessionStorage.suggested), /Jansen.*\.motiontrack$/);

  // --- collegato: Salva aggiorna browser e file ---
  await pick(p, "a.motiontrack"); await menu(p, "disk-save"); await state(p, "^Salvato in a\\.motiontrack$");
  assert.equal(await projects(p), 1);
  const x = await x0(p, "a.motiontrack");
  await move(p); assert.equal(await p.textContent("#save-state"), "Modifiche non salvate");
  assert.equal(await x0(p, "a.motiontrack"), x);
  await save(p); await state(p, "^Salvato in a"); assert.ok(await x0(p, "a.motiontrack") > x);
  if (shots) { await p.click("#file-menu summary"); await p.screenshot({ path: `${shots}/salva-file.png` }); await p.click("#file-menu summary"); }

  // --- il collegamento resta dopo aver ricaricato, con il permesso da ridare ---
  await p.evaluate(() => { localStorage.perm = "prompt"; });
  await p.reload(); await ready(p); await state(p, "^Salvato in a");
  await move(p); await save(p); await state(p, "^Salvato in a"); assert.ok(await x0(p, "a.motiontrack") > x + 1e-9);

  // --- permesso negato: nel browser sì, nel file no, e si vede ---
  await p.evaluate(() => { localStorage.perm = "denied"; });
  const same = await read(p, "a.motiontrack");
  await move(p); await save(p); await state(p, "^File non aggiornato$"); await toast(p, "non ha il permesso");
  assert.equal(await read(p, "a.motiontrack"), same);
  await p.reload(); await ready(p); await state(p, "^File non aggiornato$");
  await p.evaluate(() => { delete localStorage.perm; });
  await save(p); await state(p, "^Salvato in a"); assert.notEqual(await read(p, "a.motiontrack"), same);

  // --- file cambiato altrove: si chiede, e rinunciando resta com'è ---
  const other = JSON.stringify({ ...JSON.parse(await read(p, "a.motiontrack")), name: "Altro computer" });
  await put(p, "a.motiontrack", other);
  await move(p); await save(p); await p.waitForSelector("#ask-box");
  if (shots) await p.screenshot({ path: `${shots}/file-cambiato.png` });
  await p.keyboard.press("Enter"); await p.waitForSelector("#ask-box", { state: "detached" }); // Invio rinuncia
  assert.equal(await read(p, "a.motiontrack"), other); await state(p, "^File non aggiornato$");
  await p.reload(); await ready(p); await toast(p, "ha modifiche che qui non ci sono");
  // aprendolo il lavoro del browser resta in Progetti
  await pick(p, "a.motiontrack"); await menu(p, "disk-open"); await toast(p, "resta in Progetti");
  assert.match(await p.textContent("#doc-name"), /Altro computer/); await state(p, "^Salvato in a"); assert.equal(await projects(p), 1);
  // ricaricando prima di salvare si ritrova collegato, e salvando diventa un progetto
  await p.reload(); await ready(p); await state(p, "^Salvato in a");
  await save(p); await state(p, "^Salvato in a"); assert.equal(await projects(p), 2);
  // riaprire lo stesso file non crea doppioni
  await menu(p, "disk-open"); await toast(p, "aggiorna anche il file"); await save(p); await state(p, "^Salvato in a"); assert.equal(await projects(p), 2);
  // file più recente del progetto: si apre quello, e Salva li mette pari
  await put(p, "a.motiontrack", other.replace("Altro computer", "Terzo"));
  await menu(p, "disk-open"); await toast(p, "più recente"); assert.match(await p.textContent("#doc-name"), /Terzo/);
  await save(p); await state(p, "^Salvato in a"); assert.equal(await projects(p), 2);
  // sovrascrivere si può, scegliendolo
  await put(p, "a.motiontrack", other); await move(p); await save(p); await p.click("#ask-box .primary"); await state(p, "^Salvato in a");
  assert.equal(JSON.parse(await read(p, "a.motiontrack")).name, "Terzo");

  // --- Annulla fino al foglio di prima: quel lavoro non finisce nel file ---
  await p.selectOption("#examples", "glifo"); assert.equal(await p.textContent("#save-state"), "");
  await menu(p, "disk-open"); await state(p, "^Salvato in a");
  await p.keyboard.press("Control+z"); await toast(p, "non è più collegato");
  assert.match(await p.textContent("#doc-name"), /Glifo/);
  const kept = await read(p, "a.motiontrack"); await save(p); await p.waitForTimeout(80); assert.equal(await read(p, "a.motiontrack"), kept);

  // --- copia, esempio e Scollega: il file resta com'è ---
  await pick(p, "b.motiontrack"); await menu(p, "disk-save"); await state(p, "^Salvato in b"); const b = await read(p, "b.motiontrack");
  await move(p); await menu(p, "save-copy"); assert.equal(await p.textContent("#save-state"), "Salvato");
  await move(p); await save(p); await p.waitForTimeout(80); assert.equal(await read(p, "b.motiontrack"), b);
  await menu(p, "disk-open"); await state(p, "^Salvato in b"); await menu(p, "disk-leave"); await move(p); await save(p); await p.waitForTimeout(80);
  assert.equal(await p.textContent("#save-state"), "Salvato"); assert.equal(await read(p, "b.motiontrack"), b);

  // --- file spostato, e file non valido ---
  await pick(p, "c.motiontrack"); await menu(p, "disk-save"); await state(p, "^Salvato in c");
  await p.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("c.motiontrack"));
  await move(p); await save(p); await toast(p, "non c'è più dove era"); await state(p, "^File non aggiornato$");
  await put(p, "d.motiontrack", "ciao"); await pick(p, "d.motiontrack"); const n = await p.textContent("#doc-name");
  await menu(p, "disk-open"); await toast(p, "File non aperto"); assert.equal(await p.textContent("#doc-name"), n);

  // --- doppio clic sull'app installata ---
  await p.evaluate(async () => window.launch({ files: [await (await navigator.storage.getDirectory()).getFileHandle("b.motiontrack")] }));
  await state(p, "^Salvato in b"); await move(p); await save(p); await state(p, "^Salvato in b"); assert.notEqual(await read(p, "b.motiontrack"), b);

  // --- due schede con lo stesso progetto: la seconda non tocca il file della prima ---
  const q = await tab(ctx); await menu(q, "projects"); await q.locator("#projects-list .project-open").first().click(); await state(q, "^Salvato in b");
  await move(q); await save(q); await state(q, "^Salvato in b"); const two = await read(q, "b.motiontrack");
  await p.bringToFront(); await move(p); await save(p); await toast(p, "anche da un'altra scheda"); await p.waitForTimeout(80);
  assert.equal(await read(p, "b.motiontrack"), two);
  await ctx.close();
}

// --- memoria del browser piena: il file basta ---
{
  const ctx = await fresh(), p = await tab(ctx);
  await p.selectOption("#examples", "glifo"); await pick(p, "f.motiontrack"); await menu(p, "disk-save"); await state(p, "^Salvato in f");
  await p.evaluate(() => { let s = "x".repeat(1 << 20); while (s.length) { try { localStorage.setItem(`pieno.${Math.random()}`, s); } catch { s = s.slice(0, s.length >> 1); } } });
  await p.selectOption("#examples", "jansen"); await p.waitForSelector("#draft-bar:not([hidden])");
  await pick(p, "g.motiontrack"); await menu(p, "disk-save"); await state(p, "^Salvato in g");
  assert.equal(await p.isVisible("#draft-bar"), false); assert.match(JSON.parse(await read(p, "g.motiontrack")).name, /Jansen/);
  await move(p); assert.equal(await p.isVisible("#draft-bar"), true);
  await save(p); await state(p, "^Salvato in g"); assert.equal(await p.isVisible("#draft-bar"), false);
  await ctx.close();
}

// --- browser senza questa funzione: le voci non ci sono ---
{
  const ctx = await browser.newContext(); await ctx.addInitScript(() => { delete window.showSaveFilePicker; });
  const p = await tab(ctx); await p.click("#file-menu summary");
  assert.equal(await p.locator('[data-act="disk-save"]').isVisible(), false); assert.equal(await p.locator('[data-act="save"]').isVisible(), true);
  await ctx.close();
}
assert.deepEqual(errors, []);
await browser.close();
console.log("file: ok");
