// Relazione PDF e video nel browser. Uso: come editor.mjs
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, colorScheme: "dark" })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const menu = async (act) => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); };
// la finestra di stampa non si apre nelle prove: la relazione resta nella pagina e la stampa la fa il test
await page.addInitScript(() => { window.printed = 0; window.print = () => { window.printed++; }; });
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
const report = async (setup) => {
  await menu("report"); await setup?.(); await page.click('#report-body button:has-text("Stampa")');
  assert.equal(await page.isVisible("#report-dialog"), false); assert.equal(await page.isVisible("#report"), false);
  return page.evaluate(() => { const r = document.querySelector("#report"); return { text: r.textContent, heads: [...r.querySelectorAll("h2")].map((x) => x.textContent), graphs: r.querySelectorAll(".r-graph svg").length, controls: r.querySelectorAll("button, input, select").length, title: document.title }; });
};
const end = () => page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

// --- relazione completa di un meccanismo con forze
await page.selectOption("#examples", "sollevatore"); await page.waitForTimeout(300);
let r = await report(async () => { await page.getByLabel("Note", { exact: true }).fill("Prova <b>1</b>"); });
assert.deepEqual(r.heads, ["Disegno", "Dati", "Risultati", "Grafici"]); assert.equal(r.controls, 0); assert(r.graphs >= 1); assert.match(r.text, /Prova <b>1<\/b>/); assert.match(r.title, /relazione$/);
assert.doesNotMatch(r.text, /Trascina un punto|undefined|NaN/);
if (shots) await writeFile(`${shots}/relazione-1.pdf`, await page.pdf({ preferCSSPageSize: true }));
await end(); assert.equal(await page.locator("#report").count(), 0); assert.equal(await page.title(), "Motiontrack");

// --- si sceglie che cosa mettere, e i dati di molle e smorzatori ci sono
const lever = JSON.parse(await readFile(new URL("./dati/molla-leva.motiontrack", import.meta.url), "utf8")), of = lever.doc ?? lever;
of.springs = [{ id: "sp1", name: "ML1", a: of.points[0].id, b: of.points[4].id, type: "pull", f1: 10, lo: 87.5, l1: 100, lb: 10, k: 1.23, p: 4, c: 10, f: 10, i: 20, layers: of.points[0].layers }];
await page.setInputFiles("#file-input", { name: "leva.motiontrack", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(lever)) }); await page.waitForTimeout(400);
r = await report(async () => { await page.getByLabel("Disegno, come si vede ora").uncheck(); });
assert.deepEqual(r.heads.slice(0, 2), ["Dati", "Risultati"]); assert.match(r.text, /ML1/); assert.match(r.text, /1,23 N\/mm/); assert.equal(r.text.match(/Verso/g).length, 1);
if (shots) await writeFile(`${shots}/relazione-2.pdf`, await page.pdf({ preferCSSPageSize: true }));
await end();
await page.selectOption("#examples", "camma"); await page.waitForTimeout(300); r = await report(async () => { await page.getByLabel("Disegno, come si vede ora").check(); });
assert.match(r.text, /Legge della camma K1/); assert.match(r.text, /a 20 mm, cicloidale/);
if (shots) await writeFile(`${shots}/relazione-3.pdf`, await page.pdf({ preferCSSPageSize: true }));
await end();

await page.selectOption("#examples", "ingranaggi"); await page.waitForTimeout(300); r = await report(); assert.match(r.text, /Ruote di .*modulo/); assert.match(r.text, /denti/); await end();

// --- video: un file che si apre, con la durata giusta. Annulla lo ferma senza salvare
await page.selectOption("#examples", "biella"); await page.waitForTimeout(300);
await page.evaluate(() => { document.querySelector("#sim-speed").value = "2"; });
await menu("export-video"); await page.waitForSelector("#video-bar:not([hidden])"); await page.click("#video-bar button"); await page.waitForSelector("#video-bar", { state: "hidden" });
assert.match(await page.innerText("#toast"), /annullato/i);
const [f] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), menu("export-video")]);
assert.match(f.suggestedFilename(), /\.(mp4|webm)$/); const data = await readFile(await f.path()); assert(data.length > 20000, String(data.length));
if (shots) await writeFile(`${shots}/${f.suggestedFilename()}`, data);
const seen = await page.evaluate(async (b64) => {
  const v = document.createElement("video"); v.muted = true; v.src = `data:video/webm;base64,${b64}`; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error("video illeggibile")); });
  await new Promise((r) => { v.onended = r; v.playbackRate = 4; v.play(); }); return { w: v.videoWidth, h: v.videoHeight, t: v.currentTime };
}, data.toString("base64"));
assert.deepEqual([seen.w, seen.h], [1280, 720]); assert(Math.abs(seen.t - 4) < 0.6, String(seen.t));
assert.deepEqual(errors, []);
await browser.close();
console.log("relazione: ok");
