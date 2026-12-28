// Prova dei livelli: divisione, isolamento, più livelli per elemento, protezione di quello che è nascosto. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const at = async (id) => { const p = (await draft()).points.find((q) => q.id === id); return px(p.x, p.y); };
const mid = async (l) => { const [p, q] = [await at(l.points[0]), await at(l.points[1])]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
const links = () => page.locator("#viewport > .m-link").count();
const win = page.locator("#layers-window"), card = (n) => win.locator(".layer:not(.layers-names)").nth(n), eyeOf = (n) => card(n).getByRole("button", { name: /visibile$/ });
const status = () => page.textContent("#status");
const toast = () => page.textContent("#toast");

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella");
assert.equal(await page.locator("#layer-menu").isVisible(), false, "con un livello solo il menu non c'è");
await page.keyboard.press("l");
await page.getByRole("button", { name: "Un livello per meccanismo" }).click();
assert.match(await toast(), /un solo meccanismo/);

// secondo meccanismo nello stesso foglio, portato sopra al primo
await page.click('[data-rail="ready"]');
await page.locator(".palette-item", { hasText: "Quadrilatero" }).first().click();
let d = await draft();
const first = d.links.slice(0, 2), total = d.links.length;
assert.ok(total > 2);
await page.getByRole("button", { name: "Un livello per meccanismo" }).click();
d = await draft();
assert.equal(d.layers.length, 2);
assert.equal(await links(), total);
const second = d.links.filter((l) => l.layers[0] !== first[0].layers?.[0] && l.layers[0] === d.layers[1].id);
// ogni livello ha il suo colore, sulla finestra e sul foglio
const edges = () => page.locator("#viewport > .m-link > .m-edge:first-child").evaluateAll((e) => e.map((x) => x.style.stroke));
assert.equal(new Set(await edges()).size, 2);
await card(1).getByRole("button", { name: /colore$/ }).click();
await win.getByRole("button", { name: "Viola" }).click();
assert.equal((await draft()).layers[1].color, "#8b5cf6");
assert.ok((await edges()).includes("rgb(139, 92, 246)"));
await win.getByLabel("Colori dei livelli sul foglio").uncheck();
assert.deepEqual([...new Set(await edges())], [""]);
await win.getByLabel("Colori dei livelli sul foglio").check();
// il nome si conferma anche facendo subito clic su un altro pulsante della finestra
await card(1).getByLabel("Nome del livello").fill("Pressa");
await eyeOf(0).click();
assert.equal((await draft()).layers[1].name, "Pressa");
assert.equal(await links(), second.length);
await win.getByRole("button", { name: "Mostra tutti" }).click();
await card(1).getByRole("button", { name: /seleziona/ }).click();
assert.equal(await page.locator(".m-link.sel").count(), second.length);
await page.keyboard.press("Escape");
await card(1).getByLabel("Nome del livello").fill("Livello 2"); await page.keyboard.press("Enter");
// si sposta dalla sua barra e resta dentro il foglio
const bar = await win.locator("h2").boundingBox(), sheet = await page.locator("#stage").boundingBox();
await page.mouse.move(bar.x + 5, bar.y + 5); await page.mouse.down(); await page.mouse.move(sheet.x + sheet.width + 300, bar.y + 40, { steps: 4 }); await page.mouse.up();
const now = await win.boundingBox();
assert.ok(now.x > bar.x + 50 && now.x + now.width <= sheet.x + sheet.width);
await page.mouse.move(now.x + 20, now.y + 15); await page.mouse.down(); await page.mouse.move(sheet.x + 20, sheet.y + 20, { steps: 4 }); await page.mouse.up(); // «Adatta» ha messo il disegno a destra
await shot("livelli-tutti");

// solo il primo: il secondo sparisce, il calcolo no
const was = await status();
await card(0).getByRole("button", { name: /^Solo/ }).click();
assert.equal(await links(), 2);
assert.equal(await status(), was);
assert.match(await page.textContent("#layer-menu summary"), /1 di 2/);
await page.mouse.click(...await mid(second[0]));
assert.equal(await page.locator(".m-link.sel").count(), 0, "quello che è nascosto non si sceglie");
await page.keyboard.press("Control+a");
assert.equal(await page.locator(".m-link.sel").count(), 2);
await page.keyboard.press("Escape");
await win.getByLabel("Elementi nascosti in trasparenza").check();
assert.equal(await page.locator(".m-unseen .m-link").count(), total - 2);
await shot("livelli-trasparenza");
await win.getByLabel("Elementi nascosti in trasparenza").uncheck();

// un'asta in tutti e due i livelli
await page.mouse.click(...await mid(first[1]));
await page.locator("#properties").getByLabel("Livello 2 (nascosto)").check();
d = await draft();
assert.equal(d.links[1].layers.length, 2);
await shot("livelli-pannello");
await card(1).getByRole("button", { name: /^Solo/ }).click();
assert.equal(await links(), total - 1, "l'asta in comune si vede anche qui");

// un punto in comune con un'asta nascosta: spostarlo avvisa, Canc su tutto lo lascia
const B = await at(first[0].points[1]);
await page.mouse.move(...B); await page.mouse.down(); await page.mouse.move(B[0] + 20, B[1] - 25, { steps: 4 }); await page.mouse.up();
assert.match(await toast(), /elemento nascosto: asta A–B/);
await page.keyboard.press("Control+a"); await page.keyboard.press("Delete");
d = await draft();
assert.deepEqual(d.links.map((l) => l.id), [first[0].id], "l'asta nascosta resta");
await page.keyboard.press("Control+z");
assert.equal((await draft()).links.length, total);
assert.match(await page.textContent("#layer-menu summary"), /1 di 2/, "Annulla non accende i livelli");

// i nuovi elementi vanno nel livello visibile
await page.keyboard.press("a");
const box = await page.locator("#canvas").boundingBox(), P = [box.x + 70, box.y + 90];
await page.mouse.move(...P); await page.mouse.down(); await page.mouse.move(P[0] + 90, P[1] + 20, { steps: 4 }); await page.mouse.up();
d = await draft();
assert.deepEqual(d.links.at(-1).layers, [d.layers[1].id]);
await page.keyboard.press("Control+z");

// anche le copie vanno nel livello attivo, e gli originali tengono i loro
const eye = eyeOf(0); await eye.click(); // si vedono tutti e due i livelli, si disegna nel secondo
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
const copied = await draft();
assert.equal(copied.links.length, 2 * total);
assert.ok(copied.links.slice(total).every((l) => l.layers.join() === d.layers[1].id), "le copie nel livello attivo");
assert.deepEqual(copied.links.slice(0, total).map((l) => l.layers), d.links.slice(0, total).map((l) => l.layers), "gli originali non cambiano");
await page.keyboard.press("Control+z"); await eye.click();

// l'ultimo livello visibile non si spegne; in Simula il menu resta
await eyeOf(1).click();
assert.match(await toast(), /Almeno un livello/);
await card(1).getByRole("button", { name: /^Elimina/ }).click();
d = await draft();
assert.equal(d.layers.length, 1); assert.equal(d.links.length, total, "gli elementi restano");
await page.keyboard.press("Control+z");

await page.selectOption("#examples", "biella");
await page.mouse.click(...await mid((await draft()).links[1]));
await page.getByRole("button", { name: "Nuovo livello" }).click();
await page.locator("#properties").getByRole("button", { name: "Sposta in un livello nuovo" }).click();
assert.equal((await draft()).layers.length, 3);
await page.click("#btn-sim");
await page.click("#layer-menu summary");
await page.locator("#layer-menu").getByLabel("Livello 3", { exact: true }).uncheck();
assert.equal(await links(), 1, "si nasconde anche mentre gira");
assert.ok(await page.locator("#layer-menu-body").isVisible(), "il menu resta aperto");
assert.match(await page.textContent("#btn-play"), /Pausa/);
await shot("livelli-simula");

// nel file ci sono i livelli, nel DXF solo quello che si vede
await page.click("#btn-draw");
const saved = async (id) => { await page.click("#file-menu summary"); const [f] = await Promise.all([page.waitForEvent("download"), page.click(`#file-menu [data-act="${id}"]`)]); return readFileSync(await f.path(), "utf8"); };
assert.equal(JSON.parse(await saved("export")).layers[2].hidden, true);
assert.equal((await saved("export-dxf")).match(/\nLINE\n8\nASTE/g).length, 1);
await page.reload();
await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await links(), 1, "la scelta resta alla riapertura");

// una trasmissione ha il suo livello: pannello, colore, conteggio, copia, Gerarchia, avviso
await page.selectOption("#examples", "trasmissione");
await page.keyboard.press("l");
await win.getByRole("button", { name: "Nuovo livello" }).click();
d = await draft();
const T = d.belts[0].id, [y1, y2] = d.layers.map((y) => y.id), belts = () => page.locator("#viewport > .m-belt").count(), tags = async () => (await draft()).belts[0].layers;
const count = async (n) => +(await card(n).getByRole("button", { name: /seleziona/ }).textContent()), all1 = await count(0), arms = await links();
await page.click("[data-rail=tree]");
await page.locator(".tree-name", { hasText: "di T1" }).first().click();
await page.locator("#properties").getByLabel("Livello 2", { exact: true }).check();
assert.deepEqual(await tags(), [y1, y2]);
await page.locator("#properties").getByLabel("Livello 1", { exact: true }).uncheck();
assert.deepEqual(await tags(), [y2]);
assert.deepEqual([await count(0), await count(1)], [all1 - 1, 1]);
await shot("livelli-trasmissione-pannello");
await page.keyboard.press("Escape");
assert.equal(await page.locator("#viewport > .m-belt .m-strap").evaluate((e) => e.style.stroke), await card(1).locator(".layer-dot").evaluate((e) => e.style.background));
await shot("livelli-trasmissione");
await eyeOf(1).click();
assert.deepEqual([await belts(), await links()], [0, arms]);
await shot("livelli-trasmissione-nascosta");
// il centro in comune si vede: spostarlo cambia la cinghia, e va detto
const hub = await at(d.belts[0].wheels[1].point);
await page.mouse.move(...hub); await page.mouse.down(); await page.mouse.move(hub[0] + 15, hub[1] + 10, { steps: 4 }); await page.mouse.up();
assert.match(await toast(), /nascost[oi]: .*trasmissione T1/);
await page.keyboard.press("Control+z");
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
assert.equal((await draft()).belts.length, 1, "nascosta, non si copia");
await page.keyboard.press("Control+z");
await card(1).getByRole("button", { name: /^Solo/ }).click();
assert.deepEqual([await belts(), await links()], [1, 0]);
await win.getByRole("button", { name: "Mostra tutti" }).click();
await page.locator(".tree-row", { hasText: "di T1" }).first().getByRole("button", { name: /^Livello di trasmissione T1/ }).click();
await page.getByRole("menuitemradio", { name: "Livello 1" }).click();
assert.deepEqual(await tags(), [y1]);
await page.locator(".tree-row", { hasText: "AL1" }).first().getByRole("button", { name: /^Livello di AL1/ }).click();
await page.getByRole("menuitemradio", { name: "Livello 2" }).click();
assert.match(await toast(), /Non cambia livello: trasmissione T1/);
assert.deepEqual(await tags(), [y1]);

assert.deepEqual(errors, []);
await browser.close();
console.log("livelli: ok");
