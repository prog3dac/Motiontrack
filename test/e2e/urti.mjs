// Controllo degli urti nel browser. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
const panel = () => page.locator("#properties").innerText();
// manovella con un montante fermo sulla sua strada, un muro nello scheletro e un'asta in più
const doc = { format: "motiontrack", version: 2, name: "Urti", gravity: true,
  points: [["p1", 0, 0, 1], ["p2", 40, 0, 0], ["p3", 40, -30, 1], ["p4", 40, 30, 1]].map(([id, x, y, g]) => ({ id, name: id.toUpperCase(), x, y, kind: g ? "ground" : "free", trace: false })),
  links: [{ id: "l1", name: "A1", points: ["p1", "p2"], width: 10 }, { id: "l2", name: "A2", points: ["p3", "p4"], width: 6 }],
  motors: [{ id: "m1", name: "M1", pivot: "p1", link: "l1", rpm: 30 }],
  skeleton: { nodes: [{ id: "n1", x: -44, y: -60 }, { id: "n2", x: -44, y: 60 }], lines: [{ id: "r1", a: "n1", b: "n2" }], circles: [], arcs: [], cons: [] } };
await page.setInputFiles('input[type="file"][accept*="motiontrack"]', { name: "urti.motiontrack", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
await page.waitForFunction(() => document.querySelector("#properties").textContent.includes("Meccanismo") && document.querySelectorAll("#viewport .m-part").length === 2);

// --- senza piani non c'è niente di nuovo
assert.doesNotMatch(await panel(), /Urti/);
await page.click('[data-act="mode-sim"]'); assert.doesNotMatch(await panel(), /Urti/); await page.click('[data-act="mode-draw"]');

// --- il piano si scrive per più elementi insieme
await page.keyboard.press("Control+a"); await page.waitForSelector('#properties h2:has-text("elementi selezionati")');
const plane = page.getByLabel("Piano", { exact: true }); await plane.fill("1"); await plane.press("Enter"); await page.waitForTimeout(50);
await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
assert.match(await panel(), /Piano 1/);
await page.getByLabel("Lo scheletro è un ostacolo").check();

// --- in Simula: tratti, pulsante, colore
await page.click('[data-act="mode-sim"]'); const text = await panel();
assert.match(text, /si urtano|da \d+° a \d+°/); assert.match(text, /scheletro/);
await page.click('#properties button:has-text("Vai all\'urto")'); await page.waitForTimeout(50);
if (shots) await page.screenshot({ path: `${shots}/urti.png` });
assert.equal(await page.locator("#viewport .m-edge.m-bad").count(), 2);
await page.locator("#scrub").evaluate((e) => { e.value = 250; e.dispatchEvent(new Event("input")); }); await page.waitForTimeout(50);
assert.equal(await page.locator("#viewport .m-edge.m-bad").count(), 0);

// --- con 0 non si controlla più, e Annulla lo riporta
await page.click('[data-act="mode-draw"]'); await page.keyboard.press("Control+a"); await plane.fill("0"); await plane.press("Enter"); await page.waitForTimeout(50);
await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); assert.doesNotMatch(await panel(), /Urti/);
await page.keyboard.press("Control+z"); await page.waitForTimeout(50); await page.keyboard.press("Escape"); assert.match(await panel(), /Piano 1/);
assert.deepEqual(errors, []);
await browser.close();
console.log("urti: ok");
