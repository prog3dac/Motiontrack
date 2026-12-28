// Prova delle frecce aumenta e diminuisci nei campi dei valori. Uso come editor.mjs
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
const px = (p) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [p.x, p.y]);
const near = (a, b, msg = "") => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} invece di ${b}`);
const input = (label, root = "#properties") => page.locator(root).getByLabel(label, { exact: true }), arrow = (i, way) => i.locator(`xpath=../button[contains(@class,"step-${way}")]`);
const value = async (i) => Number((await i.inputValue()).replace(",", ".").replace("−", "-")), pause = () => page.waitForTimeout(1100);
const undo = () => page.keyboard.press("Control+z");

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "quadrilatero");
const i = 1, p0 = (await draft()).points[i], pt = async () => (await draft()).points[i];
await page.mouse.click(...await px(p0));
const X = input("X"), Y = input("Y");

// un clic è 1 mm, Maiusc 10, Alt 0,1; i passi di seguito si annullano insieme
await arrow(X, "up").click(); near((await pt()).x, p0.x + 1, "su");
await arrow(X, "down").click({ modifiers: ["Shift"] }); near((await pt()).x, p0.x - 9, "Maiusc");
await arrow(X, "up").click({ modifiers: ["Alt"] }); near((await pt()).x, p0.x - 8.9, "Alt");
await shot("frecce-pannello");
await undo(); near((await pt()).x, p0.x, "un solo Annulla");

// dopo una pausa, o su un altro campo, si annulla a parte
await arrow(X, "up").click(); await pause(); await arrow(X, "up").click(); await arrow(Y, "up").click();
await undo(); near((await pt()).y, p0.y, "Y a parte"); near((await pt()).x, p0.x + 2);
await undo(); near((await pt()).x, p0.x + 1, "dopo la pausa"); await undo(); near((await pt()).x, p0.x);

// tenendo premuto si ripete, e al rilascio si ferma
await pause(); await arrow(X, "up").hover(); await page.mouse.down(); await page.waitForTimeout(1000); await page.mouse.up();
const held = (await pt()).x; assert.ok(held >= p0.x + 3, `ripetizione: ${held - p0.x}`);
await page.waitForTimeout(300); near((await pt()).x, held, "fermo al rilascio");
await undo(); near((await pt()).x, p0.x, "un solo Annulla per la ripetizione");

// da tastiera il campo resta attivo
await pause(); await X.focus(); await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp"); await page.keyboard.press("Shift+ArrowDown");
near((await pt()).x, p0.x - 8, "tasti"); assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "X");
await undo(); await page.keyboard.press("Escape");
await page.mouse.click(...await px(await pt()));

// si parte da quello che è scritto, e un altro campo scritto a metà non si perde
const x1 = (await pt()).x, y1 = (await pt()).y;
await page.evaluate(() => { window.changes = 0; document.addEventListener("change", () => window.changes++, true); });
await X.fill(String(x1 + 5)); await arrow(X, "up").click(); near((await pt()).x, x1 + 6, "dal testo");
assert.equal(await page.evaluate(() => window.changes), 1, "una modifica sola: una seconda arriverebbe a metà del ridisegno");
await Y.fill(String(y1 + 7)); await arrow(X, "up").click(); near((await pt()).x, x1 + 7); near((await pt()).y, y1 + 7, "altro campo");

// oltre il limite non cambia niente e lo dice; nella tabella della camma il passo vale per il campo giusto
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
await page.keyboard.press("e");
const c = await page.locator("#canvas").boundingBox();
await page.mouse.move(c.x + 400, c.y + 500); await page.mouse.down(); await page.mouse.move(c.x + 400, c.y + 380, { steps: 6 }); await page.mouse.up();
const cam = async () => (await draft()).cams[0], k = await cam();
const roller = input("Raggio rullo");
await arrow(roller, "up").click(); near((await cam()).roller, k.roller + 1, "rullo");
await roller.fill("0,5"); await roller.press("Enter"); await arrow(roller, "down").click();
near((await cam()).roller, 0.5, "limite"); assert.match(await page.textContent("#toast"), /non accetta/);
const rise = input("Alzata a fine tratto 1"), lift = (await cam()).law[0].to;
await rise.hover(); await shot("frecce-camma"); await arrow(rise, "up").click(); near((await cam()).law[0].to, lift + 1, "alzata");

// nei riquadri che aspettano una conferma cambia il testo, e l'anteprima lo segue
await page.setInputFiles("#file-input", { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ format: "motiontrack", version: 1, name: "Due supporti",
  points: [["p1", "A", 0, 0, "ground"], ["p2", "B", 20, 0, "free"], ["p3", "C", 120, 0, "ground"], ["p4", "D", 150, 0, "free"]].map(([id, name, x, y, kind]) => ({ id, name, x, y, kind, trace: false })),
  links: [{ id: "l1", name: "1", points: ["p1", "p2"] }, { id: "l2", name: "2", points: ["p3", "p4"] }], guides: [], slots: [], motors: [{ id: "m1", pivot: "p1", link: "l1", rpm: 60 }], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] })) });
await page.waitForFunction(() => /Due supporti/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("i");
for (const x of [0, 120]) { await page.waitForTimeout(450); await page.mouse.click(...await px({ x, y: 0 })); }
const mod = input("Modulo", "#ask-box"), teeth = input("Denti in A", "#ask-box"), m0 = await value(mod), z0 = await value(teeth);
await arrow(mod, "up").click(); near(await value(mod), m0 + 0.5, "modulo");
await arrow(teeth, "up").click({ modifiers: ["Alt"] }); near(await value(teeth), z0 + 1, "denti interi");
const span = ((m0 + 0.5) * (2 * z0 + 1)) / 2;
assert.ok((await page.textContent("#ask-box")).includes(`Interasse A–C ${String(+span.toFixed(3)).replace(".", ",")} mm`), "anteprima");
assert.equal((await draft()).belts.length, 0); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");

// Editor: valore accanto alla quota, poi elenco delle quote
await page.waitForTimeout(450); await page.mouse.click(...await px({ x: 10, y: 0 }));
await page.getByRole("button", { name: "Apri Editor" }).first().click(); await page.waitForTimeout(200);
await page.locator('[data-eltool="dim"]').click();
const pins = await page.evaluate(() => { const m = document.querySelector(".el-canvas g").getScreenCTM(); return [...document.querySelectorAll(".el-canvas .m-pin")].map((q) => [m.a * q.getAttribute("cx") + m.e, m.d * q.getAttribute("cy") + m.f]); });
for (const q of pins.slice(0, 2)) await page.mouse.click(...q);
if (await page.locator(".el-input").isHidden()) await page.mouse.click(pins[0][0] + 60, pins[0][1] + 90);
const dim = input("Valore della quota", ".el-input");
await arrow(dim, "up").click(); near(await value(dim), 21, "accanto alla quota"); await dim.press("Enter");
const row = page.locator(".el-list .step > input").first();
near(await value(row), 21, "confermata"); await arrow(row, "up").click(); await arrow(row, "up").click(); near(await value(row), 23, "elenco");
await shot("frecce-editor");
await page.locator('#el-actions [aria-label^="Annulla"]').click(); near(await value(row), 21, "Editor: un solo Annulla");
assert.deepEqual(errors, []);
await browser.close();
console.log("passi: ok");
