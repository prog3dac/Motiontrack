// Prova dell'elenco dei collegamenti e dello scollegamento. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const at = async (name) => { const p = (await draft()).points.find((q) => q.name === name); return px(p.x, p.y); };
const mid = async (a, b) => { const [p, q] = [await at(a), await at(b)]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };
const rows = () => page.locator(".joints li span").allTextContents();
const press = (text) => page.locator(".joints li", { hasText: text }).locator("button").click();
const count = async () => { const d = await draft(); return [d.points.length, d.links.length, d.motors.length, d.guides.length]; };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella");
// biella vincolata nell'Editor: si scollega lo stesso
await page.mouse.click(...await mid("B", "C"));
await page.getByRole("button", { name: "Apri Editor" }).click();
// appena aperto, l'Editor si ridisegna quando conosce la sua dimensione: prima di allora i testi vengono sostituiti
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await page.click('[data-eltool="dim"]');
for (const c of await page.locator(".el-canvas .m-pin").all()) { const r = await c.boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }
await page.keyboard.press("Enter");
await page.click("#el-actions >> text=Fine, torna al foglio");
assert.match(await page.textContent("#properties"), /Vincolato del tutto/);
assert.deepEqual(await rows(), ["B: con asta A–B", "C: su guida fissa"]);
await page.locator(".joints li").first().hover();
assert.equal(await page.locator("#viewport .m-spot").count(), 1, "il punto si evidenzia");
await shot("collegamenti");
await press("B: con");
assert.deepEqual(await count(), [4, 2, 1, 1], "niente eliminato, un punto in più");
assert.deepEqual(await rows(), ["C: su guida fissa"]);
await page.mouse.move(500, 700);
assert.equal(await page.locator("#viewport .m-spot").count(), 0, "fuori dall'elenco niente resta in evidenza");
// la biella è ancora scelta: trascinando dal punto sovrapposto si muove il suo estremo, la manovella resta
let d = await draft();
const crank = JSON.stringify(d.points.filter((p) => d.links[0].points.includes(p.id))), B = await at("B");
await drag(B, [B[0] + 40, B[1] - 90]);
d = await draft();
assert.equal(JSON.stringify(d.points.filter((p) => d.links[0].points.includes(p.id))), crank, "la manovella non si muove");
const P = d.points.find((p) => p.id === d.links[1].points[0]);
assert.ok(Math.hypot(P.x - d.points[1].x, P.y - d.points[1].y) > 5, "la biella si è staccata");
await shot("collegamenti-staccata");
// si ricollega trascinandola sopra
await drag(await px(P.x, P.y), await at("B"));
assert.deepEqual(await count(), [3, 2, 1, 1], "di nuovo unite");

// punto: motore e telaio si tolgono dalle loro righe
await page.keyboard.press("Escape");
await page.mouse.click(...await at("A"));
assert.deepEqual(await rows(), ["A telaio (toglie motore M1)", "Motore M1 su asta A–B", "Albero AL1, con asta A–B. Moto: M1 → AL1"]);
await press("Motore M1 su"); assert.deepEqual(await count(), [3, 2, 0, 1]);
await press("A telaio"); assert.equal((await draft()).points.filter((p) => p.kind === "ground").length, 0);
assert.deepEqual(await count(), [3, 2, 0, 1]);

// Canc sulla cerniera tra due aste: prima le separa, poi elimina il punto
await page.selectOption("#examples", "quadrilatero");
const [np, nl] = await count();
await page.mouse.click(...await at("B"));
await page.keyboard.press("Delete");
assert.deepEqual((await count()).slice(0, 2), [np + 1, nl], "le aste restano tutte e due");
await page.keyboard.press("Delete");
assert.deepEqual((await count())[1], nl - 1);
await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
assert.deepEqual((await count()).slice(0, 2), [np, nl]);

assert.deepEqual(errors, []);
await browser.close();
console.log("collegamenti: ok");
