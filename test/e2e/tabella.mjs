// Tabella dei tratti nel browser: si sceglie come metodo di una camma, si modifica, si copia e si annulla.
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
const rows = page.locator("#laws .tt-row"), cell = (k) => page.locator(`#laws [data-tt$=" ${k}"]`);
const round = (law) => law.reduce((a, s) => a + s.deg, 0);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "camma");

// --- dalla legge a posizioni alla tabella: la finestra si apre e il moto resta quello ---
const hit = await page.locator("#canvas .m-cam").first().boundingBox();
await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height * 0.8);
const before = (await cam()).law;
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("table");
await page.waitForSelector("#laws .tt-row");
let c = await cam();
assert.equal(c.plan.type, "table");
assert.deepEqual(c.law.map((s) => [Math.round(s.deg), Math.round(s.to)]), before.map((s) => [Math.round(s.deg), Math.round(s.to)]));
const n = await rows.count();
assert.equal(n, before.length);

// --- una durata cambiata: il giro resta di 360° ---
const first = Number((await cell("t-0").inputValue()).replace(",", "."));
await cell("t-0").fill(String(first - 10));
await cell("t-0").press("Enter");
c = await cam();
assert.ok(Math.abs(c.law[0].deg - (first - 10)) < 1e-6, "il primo tratto finisce prima");
assert.ok(Math.abs(round(c.law) - 360) < 1e-6);

// --- un tratto in più, e Ctrl+Z ---
await page.locator("#laws").getByRole("button", { name: "Aggiungi tratto", exact: true }).click();
assert.ok(await rows.count() > n);
assert.ok(Math.abs(round((await cam()).law) - 360) < 1e-6);
await page.keyboard.press("Control+z");
assert.equal(await rows.count(), n);

// --- la copia dice prima che cosa fa ---
await page.locator("#laws").getByRole("button", { name: "Copia…", exact: true }).click();
assert.ok((await page.locator("#laws .tt-copy .panel-note").innerText()).length > 20);
await page.locator("#laws .tt-copy").getByRole("button", { name: "Chiudi", exact: true }).click();

// --- di nuovo a posizioni ---
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("law");
c = await cam();
assert.equal(c.plan, undefined);
assert.ok(Math.abs(round(c.law) - 360) < 1e-6);

assert.deepEqual(errors, []);
await browser.close();
console.log("tabella dei tratti: ok");
