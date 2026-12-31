// Migliora le misure: scelte, ricerca, applicazione e confronto. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
page.setDefaultTimeout(8000); page.on("pageerror", (e) => errors.push(e.message));
const doc = () => page.evaluate(() => JSON.parse(localStorage["motiontrack.draft"]).doc);
const box = page.locator(".optimize"), wait = () => page.waitForFunction(() => [...document.querySelectorAll(".optimize .palette-title")].some((x) => x.textContent === "Risultato"), null, { timeout: 45000 });
const len = (d, l) => { const [a, b] = d.links[l].points.map((id) => d.points.find((p) => p.id === id)); return Math.hypot(a.x - b.x, a.y - b.y); };
const row = async (re) => (await box.locator("tr").filter({ hasText: re }).first().locator("td").allTextContents()).slice(1).map((x) => Number(x.replace(/\./g, "").replace(",", ".").replace("−", "-")));

await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella"); await page.click('[data-rail="synth"]');
const names = await page.getByLabel("Risultato da migliorare").locator("option").allTextContents();
assert.ok(names.some((x) => /Accelerazione massima di C/.test(x)) && !names.some((x) => /Coppia/.test(x))); // senza masse non ci sono forze
assert.equal(await page.getByLabel(/^Corsa di C/).isChecked(), true);

// accelerazione del corsoio: a parità di corsa conviene la biella più lunga possibile
await page.getByLabel("Risultato da migliorare").selectOption({ label: "Accelerazione massima di C" });
const was = await doc();
await box.getByRole("button", { name: "Cerca le misure" }).click();
await page.waitForSelector(".optimize progress");
if (shots) await page.screenshot({ path: `${shots}/misure-ricerca.png` });
await wait();
assert.deepEqual(await doc(), was); // finché non si applica il foglio non cambia
const [a0, a1] = await row(/Accelerazione/), [s0, s1] = await row(/Corsa/), [b0, b1] = await row(/Asta B–C/);
assert.ok(a1 < a0 * 0.97 && Math.abs(s1 / s0 - 1) <= 0.0101 && b1 > b0 * 1.19, `${a0} ${a1} ${s0} ${s1} ${b0} ${b1}`);
assert.match(await box.textContent(), /Arrivata alla variazione massima/);
if (shots) { await box.getByRole("button", { name: "Applica", exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/misure-risultato.png` }); }
await box.getByRole("button", { name: "Applica e confronta con oggi" }).click();
let d = await doc();
assert.ok(Math.abs(len(d, 1) - b1) < 0.06); assert.equal(d.variants[0].name, "Prima della ricerca"); assert.ok(Math.abs(len(d.variants[0].doc, 1) - b0) < 0.06);
// il valore promesso è quello che si legge in Simula
await page.click("#btn-sim"); const text = await page.textContent("#properties");
if (shots) await page.screenshot({ path: `${shots}/misure-confronto.png` });
await page.click("#btn-draw");
await page.keyboard.press("Control+z"); d = await doc(); assert.ok(Math.abs(len(d, 1) - b0) < 1e-6 && !d.variants.length);
console.log(text.match(/Accelerazione massima[^m]*/)?.[0], a1);

// interrompere, e cambiare il disegno durante la ricerca
await box.getByRole("button", { name: "Cerca le misure" }).click(); await box.getByRole("button", { name: "Interrompi" }).click();
assert.equal(await box.getByRole("button", { name: "Cerca le misure" }).isVisible(), true);
await box.getByRole("button", { name: "Cerca le misure" }).click(); await page.locator("#canvas").focus().catch(() => {}); await page.keyboard.press("Control+a"); await page.keyboard.press("ArrowRight");
await box.getByRole("button", { name: "Cerca le misure" }).waitFor();
// foglio che non si muove
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
if (!(await box.isVisible())) await page.click('[data-rail="synth"]');
assert.match(await box.textContent(), /deve muoversi/);
assert.deepEqual(errors, []);
await browser.close();
console.log("misure: ok");
