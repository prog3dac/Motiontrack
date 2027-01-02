// Traiettoria a tabella nel browser: dalle posizioni alla tabella, spigoli e raggio, punto trascinato, aggiunto e tolto.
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
const path = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.motions[0]);
const until = (fn, arg) => page.waitForFunction(fn, arg), cell = (k) => page.locator(`#laws [data-tt$=" ${k}"]`);

await page.goto(url);
await until(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "traiettoria");
await page.waitForTimeout(300);
// il punto che segue la traiettoria è la partenza del percorso disegnato
const at = await page.locator("#canvas .m-want path").first().evaluate((e) => { const p = e.getPointAtLength(0), q = new DOMPoint(p.x, p.y).matrixTransform(e.getScreenCTM()); return [q.x, q.y]; });
await page.mouse.click(at[0], at[1]);
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("table");
await page.waitForSelector("#laws .tt-row");
let m = await path();
assert.equal(m.route.open, true);
assert.deepEqual(m.route.points, [{ x: 0, y: 25 }, { x: 60, y: 25 }, { x: 60, y: 0 }]);
assert.equal(await page.locator("#laws .tl-route .tl-corner").count(), 0);

// arrivo scritto con il nome del punto: si passa dallo spigolo P1, e si può arrotondare
await page.locator("#laws").getByLabel(/^Togli il tratto 1:/).click();
await page.waitForSelector("#laws .tl-route .tl-corner");
assert.match(await page.locator("#laws .tl-table").innerText(), /P1 si passa senza fermarsi/);
await page.getByText("arrotonda gli angoli").click();
await until(() => !document.querySelector("#laws .tl-route .tl-corner"));
assert.equal((await path()).route.r, 5);
await cell("to-0").fill("P2"); await cell("to-0").press("Enter");
m = await path();
assert.ok(m.plan.rows[0].s > 75 && m.plan.rows[0].s < 85);

// punti: trascinare, due clic, Canc
const spot = async (i) => { const b = await page.locator(`.tl-route [data-node="${i}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const [x, y] = await spot(2), arrive = m.plan.rows[0].s;
await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y, { steps: 5 }); await page.mouse.up();
m = await path();
assert.ok(m.route.points[1].x > 60 && m.route.points[1].y === 25);
assert.ok(m.plan.rows[0].s > arrive, "il tratto segue il punto");
const [x1, y1] = await spot(1);
await page.mouse.dblclick(x1 + 90, y1);
assert.equal((await path()).route.points.length, 4);
await page.keyboard.press("Delete");
assert.equal((await path()).route.points.length, 3);
await page.locator(".tl-route").focus(); await page.keyboard.press("Control+z");
assert.equal((await path()).route.points.length, 4);

// il meccanismo si muove, e si torna alle posizioni
await page.locator("#properties").getByLabel("Metodo", { exact: true }).selectOption("law");
m = await path();
assert.equal(m.route, undefined);
assert.deepEqual([m.law.at(-1).to, m.law.at(-1).y], [0, 0]);
assert.deepEqual(errors, []);
await browser.close();
console.log("traiettoria a tabella: ok");
