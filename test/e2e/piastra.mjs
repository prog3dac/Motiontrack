// Camma lineare a tabella nel browser: si sceglie il metodo, l'ultimo arrivo è libero, la lunghezza cresce, si torna a posizioni.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const cam = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.cams[0]);
const rows = page.locator("#laws .tt-row"), cell = (k) => page.locator(`#laws [data-tt$=" ${k}"]`), long = (law) => law.reduce((a, s) => a + s.deg, 0);
const write = async (k, v) => { await cell(k).fill(v); await cell(k).press("Enter"); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "camma-lineare");
await page.locator("#canvas .m-cam").first().click({ force: true });

// --- stessa legge, scritta come tabella: millimetri della piastra e pendenze ---
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("table");
await page.waitForSelector("#laws .tt-row");
let c = await cam();
assert.equal(c.plan.line, true);
assert.deepEqual(c.law.map((s) => [s.deg, s.to]), [[80, 20], [20, 20], [45, 9], [15, 9]]);
assert.match(await page.locator("#laws .tt-head").innerText(), /Pendenza[\s\S]*mm piastra[\s\S]*Alzata/);

// --- l'ultima alzata è libera: nessun ritorno aggiunto ---
await write("to-2", "5");
c = await cam();
assert.equal(await rows.count(), 4);
assert.equal(c.law.at(-1).to, 5);

// --- la legge si allunga senza rubare ad altri tratti, e dice che cosa non si usa ---
await write("t-3", "200");
assert.ok(Math.abs(long((await cam()).law) - 200) < 1e-6);
assert.match(await page.locator("#laws .tt").innerText(), /il resto non si usa/);
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("Control+z");
assert.ok(Math.abs(long((await cam()).law) - 160) < 1e-6);

// --- tratto a pendenza costante tra due raccordi: l'alzata non cambia ---
await page.locator("#laws").getByLabel(/^Legge, tratto 1:/).selectOption("const");
c = await cam();
assert.equal(c.plan.rows.length, 6);
assert.ok(c.law.some((s) => Math.abs(s.to - 20) < 1e-6));
assert.ok(Math.abs(long(c.law) - 160) < 1e-6);

// --- di nuovo a posizioni ---
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("law");
c = await cam();
assert.equal(c.plan, undefined);
assert.ok(Math.abs(long(c.law) - 160) < 1e-6);

assert.deepEqual(errors, []);
await browser.close();
