// Attuatore a vite nel browser: tipo, taglia, avviso con la proposta, disegno e risultati.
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
const axis = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.slides[0].axis);
const props = page.locator("#properties"), pick = (l, v) => props.getByLabel(l, { exact: true }).selectOption(v);
const set = async (l, v) => { const i = props.getByLabel(l, { exact: true }); await i.fill(v); await i.press("Enter"); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "attuatore");
await props.getByRole("button", { name: /^Movimento di / }).click();

// --- generico: niente vite; scelto il tipo compaiono taglia, risultato e filetti ---
assert.equal(await page.locator("#canvas .m-screw").count(), 0);
await pick("Tipo di attuatore", "ball");
assert.deepEqual((await axis()).screw, { kind: "ball", d: 16, p: 5 });
assert.equal(await page.locator("#canvas .m-screw").count(), 1);
assert.match(await props.innerText(), /Avanza 5 mm a ogni giro/);

// --- una vite troppo lunga: avviso, proposta e ritorno ---
await props.locator("details.fold summary", { hasText: "Altri dati" }).click();
await set("Distanza tra i supporti", "3000");
assert.equal((await axis()).screw.span, 3000);
assert.match(await props.locator(".panel-note.bad").innerText(), /può vibrare/);
await set("Distanza tra i supporti", "");
assert.equal((await axis()).screw.span, undefined);

// --- riduttore e vite trapezia ---
await pick("Tra motore e vite", "worm");
assert.equal(await page.locator("#canvas .m-teeth").count(), 1);
await pick("Tipo di attuatore", "trap");
assert.deepEqual((await axis()).screw, { kind: "trap", d: 16, p: 4, gear: "worm" });

// --- in Simula ci sono giri e coppia ---
await page.click("#btn-sim");
assert.match(await props.innerText(), /Coppia del motore/);

assert.deepEqual(errors, []);
await browser.close();
console.log("attuatore a vite: ok");
