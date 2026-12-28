// Filtro per tipo di elemento: nascondere, «Solo», scegliere per tipo, elementi nuovi, copie ed eliminazioni con tipi nascosti. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const load = async (id) => { await page.selectOption("#examples", id); await page.waitForTimeout(300); };
const n = (cls) => page.locator(`#viewport ${cls}`).count(), toast = () => page.textContent("#toast");
const menu = page.locator("#kind-menu"), title = () => menu.locator("summary").textContent();
const open = async () => { if (!(await menu.evaluate((m) => m.open))) await menu.locator("summary").click(); };
const kind = (name) => menu.getByRole("checkbox", { name, exact: true }), solo = (name) => menu.getByRole("button", { name: `Solo ${name}`, exact: true });
const pick = (name) => menu.getByRole("button", { name: new RegExp(`^Seleziona ${name} \\(`) });

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await load("trasmissione");
const full = { links: await n(".m-link"), cams: await n(".m-cam"), keys: await n(".m-key"), motor: await n(".m-motor") };
assert.ok(full.links && full.cams && full.keys && full.motor);
const before = JSON.stringify(await draft());
await open();
assert.equal(await title(), "Tipi ▾");
await shot("filtri-menu");

// un tipo alla volta, sul foglio e nel conteggio
await kind("Aste e corpi").uncheck();
assert.equal(await n(".m-link"), 0);
assert.equal(await n(".m-cam"), full.cams, "le camme restano");
assert.match(await title(), /^Tipi \d di \d ▾$/);
await solo("Alberi").click();
assert.deepEqual([await n(".m-link"), await n(".m-cam"), await n(".m-motor"), await n(".m-key")], [0, 0, 0, full.keys]);
await solo("Camme").click();
assert.deepEqual([await n(".m-link"), await n(".m-cam"), await n(".m-key")], [0, full.cams, 0]);
await shot("filtri-camme");
// il filtro vale anche in Simula e non cambia il progetto
await page.keyboard.press("Escape");
await page.click("#btn-sim");
assert.deepEqual([await n(".m-link"), await n(".m-cam")], [0, full.cams]);
await open();
assert.equal(await pick("Camme").isDisabled(), true, "in Simula non si sceglie");
await menu.getByRole("button", { name: "Mostra tutti" }).click();
assert.equal(await n(".m-link"), full.links);
assert.equal(JSON.stringify(await draft()), before);

// scegliere per tipo accende il tipo e seleziona tutti i suoi elementi
await load("trasmissione");
await open();
await kind("Camme").uncheck();
await pick("Camme").click();
assert.equal(await n(".m-cam.sel"), (await draft()).cams.length);
assert.equal(await kind("Camme").isChecked(), true);

// un elemento appena disegnato si vede sempre
await load("biella");
await open();
assert.equal(await kind("Aste e corpi").isChecked(), true, "un altro progetto parte senza filtro");
await kind("Motori").uncheck();
assert.equal(await n(".m-motor"), 0);
let d = await draft();
const p = d.points.find((x) => x.id === d.motors[0].pivot), o = d.points.find((x) => d.links[0].points.includes(x.id) && x !== p);
// copia: il motore nascosto si copia lo stesso, e torna visibile
await page.mouse.click(...(await px((p.x + o.x) / 2, (p.y + o.y) / 2)));
await page.keyboard.press("Control+d");
d = await draft();
assert.equal(d.motors.length, 2);
assert.equal(await n(".m-motor"), 2);

// eliminando un'asta il motore nascosto resta sull'albero, e si dice che non muove niente
await load("biella");
await open();
await kind("Motori").uncheck();
await page.keyboard.press("Escape");
// nello stesso posto del clic di prima: entro 400 ms sarebbe un doppio clic, che apre l'Editor
await page.waitForTimeout(450);
await page.mouse.click(...(await px((p.x + o.x) / 2, (p.y + o.y) / 2)));
await page.keyboard.press("Delete");
assert.equal((await draft()).motors.length, 1);
assert.match(await page.textContent("#issues"), /M1 è sull'albero AL1, che non porta niente/);

assert.deepEqual(errors, []);
await browser.close();
console.log("filtri: ok");
