// Rimedi accanto ai problemi, ramo della gerarchia, camme coniugate e informazioni con il dito. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS, errors = [];
const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: true });
const page = await context.newPage(); page.setDefaultTimeout(6000); page.on("pageerror", (e) => errors.push(e.message));
const doc = () => page.evaluate(() => JSON.parse(localStorage["motiontrack.draft"]).doc), shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- senza motore: un clic lo rimette, Ctrl+Z torna indietro
await page.selectOption("#examples", "quadrilatero"); await page.click('[data-rail="tree"]');
const row = (re) => page.locator("#tree .tree-row").filter({ hasText: re }).first();
await row(/^▾?Motore/).or(row(/Motore M1/)).first().click({ button: "right" }); await page.getByRole("menuitem", { name: /Togli motore/ }).click();
assert.match(await status(), /1 problema/);
await page.click("#status"); const fix = page.locator("#issues .remedy"); assert.match(await fix.textContent(), /Metti un motore in A, asta A–/); await shot("rimedio");
await fix.click(); assert.match(await status(), /Si muove/); assert.match(await toast(), /fatto\. Ctrl\+Z/); assert.equal((await doc()).motors.length, 1);
await page.keyboard.press("Control+z"); assert.equal((await doc()).motors.length, 0); await page.keyboard.press("Control+y");
await page.click("#issues-panel header button");

// --- tutto il ramo: gli elementi, senza supporti
await row(/^\W*A/).click({ button: "right" }); await page.getByRole("menuitem", { name: "Seleziona tutto il ramo" }).click();
assert.match(await toast(), /Scelti \d+ elementi/); assert.ok(await page.locator("#tree .tree-row.on").count() >= 2); await shot("ramo");

// --- camma troppo piccola: il rimedio trova il raggio base e gli avvisi spariscono
await page.selectOption("#examples", "camma"); await page.keyboard.press("Escape");
await page.locator("#properties").getByLabel("Raggio base K1", { exact: true }).fill("8"); await page.keyboard.press("Enter");
assert.ok(await page.locator("#issues li.warning").count() > 0); await page.click("#status"); await page.locator("#issues .remedy", { hasText: "Proponi il raggio base" }).first().click();
assert.match(await toast(), /Raggio base .* mm: il più piccolo senza avvisi/); assert.equal(await page.locator("#issues li.warning").count(), 0);
await page.click("#issues-panel header button");

// --- camme coniugate: due colori e due tratti
await page.selectOption("#examples", "camme-coniugate"); await page.keyboard.press("Escape");
const paths = await page.locator("#canvas .m-cam-pitch").evaluateAll((l) => l.map((x) => [getComputedStyle(x).stroke, x.getAttribute("stroke-dasharray")]));
assert.equal(paths.length, 2); assert.notEqual(paths[0][0], paths[1][0]); assert.notEqual(paths[0][1], paths[1][1]);
assert.equal(await page.locator("#canvas .m-roller.second").evaluate((x) => getComputedStyle(x).stroke), paths[1][0]); await shot("coniugate");

// --- dito fermo: riquadro nei pannelli e nel menu del foglio
const cdp = await context.newCDPSession(page), touch = (type, ...p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
const press = async (x, y, ms = 650) => { await touch("touchStart", [x, y]); await page.waitForTimeout(ms); await touch("touchEnd"); await page.waitForTimeout(80); };
const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
await page.selectOption("#examples", "quadrilatero"); await page.keyboard.press("Escape");
const at = await page.evaluate(() => { const d = JSON.parse(localStorage["motiontrack.draft"]).doc, l = d.links[1], [a, b] = l.points.map((id) => d.points.find((p) => p.id === id)), g = document.querySelector("#viewport").getScreenCTM(), q = new DOMPoint((a.x + b.x) / 2, -(a.y + b.y) / 2).matrixTransform(g); return [q.x, q.y]; });
const before = JSON.stringify((await doc()).points);
await press(...at); const menu = page.locator("#context-menu"); assert.equal(await menu.isVisible(), true, "il menu resta aperto alzando il dito");
await page.touchscreen.tap(...await mid(menu.getByRole("menuitem", { name: "Informazioni" }))); await page.waitForSelector("#info-card"); assert.match(await page.textContent("#info-card"), /Angolo/); await shot("dito-foglio");
await page.touchscreen.tap(at[0] + 250, at[1] + 200); assert.equal(await page.locator("#info-card").count(), 0); assert.equal(JSON.stringify((await doc()).points), before);
// un dito che si muove trascina, non apre il menu
await touch("touchStart", [at[0] + 250, at[1] + 200]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [at[0] + 250 + 8 * i, at[1] + 200]); await page.waitForTimeout(80); } await touch("touchEnd");
assert.equal(await menu.count(), 0);
// riga di un pannello: il tocco lungo spiega e non entra nel campo; quello corto funziona come prima
await page.touchscreen.tap(...at);
const label = page.locator("#properties .field > span:first-child").filter({ hasText: /^Lunghezza/ }).first();
await press(...await mid(label)); assert.equal(await page.locator("#info-card").count(), 1); await shot("dito-pannello");
assert.equal(await page.evaluate(() => document.activeElement?.tagName === "INPUT"), false);
await page.touchscreen.tap(...await mid(label)); assert.equal(await page.locator("#info-card").count(), 0); assert.equal(await page.evaluate(() => document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT"), true);
assert.deepEqual(errors, []);
await browser.close();
console.log("rimedi: ok");
