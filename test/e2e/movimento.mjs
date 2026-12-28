// Prova dei movimenti voluti e dell'attuatore lineare. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const at = async (name) => { const p = (await draft()).points.find((q) => q.name === name); return px(p.x, p.y); };
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };
const press = (name) => page.getByRole("button", { name, exact: true }).click();
const pickOption = (label, text) => page.getByLabel(label, { exact: true }).selectOption({ label: text });

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// biella-manovella: si impone il corsoio, il motore si ricava
await page.selectOption("#examples", "biella");
await page.mouse.click(...(await at("C")));
await press("Imponi movimento");
let d = await draft();
assert.equal(d.motions.length, 1);
assert.equal(d.motions[0].driver, d.motors[0].id, "il motore è l'azionamento da ricavare");
await shot("voluto-corsoio");

// la posizione si prende dal foglio
const C = d.points.find((p) => p.name === "C");
await page.getByRole("button", { name: "Prendi dal foglio la posizione del tratto 1", exact: true }).click();
await page.mouse.click(...(await px(C.x - 15, C.y + 40)));
d = await draft();
assert.ok(Math.abs(d.motions[0].law[0].to + 15) < 0.6, `posizione dal foglio: ${d.motions[0].law[0].to}`);
assert.equal(d.points.length, 3, "il clic non disegna niente");
await page.keyboard.press("Control+z");

// legge propria e ritorno
await pickOption("Azionamento da ricavare", "Nessuno (sospeso)");
assert.equal((await draft()).motions[0].driver, "");
await pickOption("Azionamento da ricavare", "Motore M1 in A");
await press("Fissa come legge propria");
d = await draft();
assert.equal(d.motions.length, 0, "il movimento è diventato la legge del motore");
assert.ok(d.motors[0].law.length >= 2);

// attuatore su guida con un clic, e tolto con un altro
await page.selectOption("#examples", "biella");
await page.keyboard.press("x");
await page.mouse.click(...(await at("C")));
d = await draft();
assert.equal(d.slides.length, 1, "attuatore sul corsoio");
await page.keyboard.press("x");
await page.mouse.click(...(await at("C")));
assert.equal((await draft()).slides.length, 0, "un secondo clic lo toglie");
await page.keyboard.press("Escape");

// attuatore tra due punti
await page.keyboard.press("x");
const B = await at("B");
await drag([B[0], B[1] - 200], [B[0] + 170, B[1] - 200]);
d = await draft();
assert.equal(d.cylinders.length, 1);
assert.ok(d.cylinders[0].axis, "è un attuatore, non un cilindro");

// limiti: l'avviso dice quale si supera
await page.selectOption("#examples", "attuatore");
await page.mouse.click(...(await at("A")));
await page.getByLabel("Velocità massima", { exact: true }).fill("10");
await page.keyboard.press("Enter");
assert.equal((await draft()).slides[0].axis.speed, 10);
await shot("attuatore");

// sollevatore: attuatore, poi cilindro pneumatico con lo scarto
await page.selectOption("#examples", "voluto-leva");
await shot("voluto-leva");
await page.getByRole("button", { name: "Movimento e misure…", exact: true }).click();
assert.match(await page.locator("body").innerText(), /serve un asse controllato/);
await shot("elettrocilindro");
await pickOption("Tipo", "Cilindro pneumatico");
assert.match(await page.locator("body").innerText(), /ha solo due posizioni/, "tre posizioni: il cilindro non basta");
await page.keyboard.press("Control+z");
await page.selectOption("#examples", "voluto-leva");
await page.getByRole("button", { name: /Simula/ }).click();
await page.waitForTimeout(300);
assert.match(await page.locator("body").innerText(), /ATTUATORE A1[\s\S]*Accelerazione massima/i);
await shot("voluto-leva-simula");

// camma ricavata: tratti in gradi, raggio base proposto, legge fissata
await page.getByRole("button", { name: /Disegno/ }).click();
await page.selectOption("#examples", "voluto-camma");
await page.getByRole("button", { name: "Posizioni e tempi…", exact: true }).click();
assert.match(await page.locator("body").innerText(), /Un giro della camma, 360°/);
d = await draft();
const T = (x) => x.motions[0].law.reduce((a, s) => a + s.time, 0), before = T(d);
await page.getByLabel(/^Gradi del tratto 1/).fill("100");
await page.keyboard.press("Enter");
d = await draft();
assert.ok(Math.abs(d.motions[0].law[0].time / T(d) - 100 / 360) < 1e-6 && Math.abs(T(d) - before) < 1e-9, "il giro resta di 360°");
await shot("voluto-camma-slitta");
await press("Apri la camma…");
await shot("voluto-camma");
await press("Proponi il raggio base");
assert.match(await page.locator("body").innerText(), /Raggio base .* mm: il più piccolo senza avvisi/);
await shot("voluto-camma-raggio");
await press("Fissa come legge propria");
d = await draft();
assert.equal(d.motions.length, 0);
assert.equal(d.cams[0].law.length, 5);

// traiettoria: due motori ricavati, posizione presa dal foglio, curva continua
await page.selectOption("#examples", "traiettoria");
await page.getByRole("button", { name: "Posizioni e tempi…", exact: true }).click();
await shot("traiettoria");
d = await draft();
const P = d.points.find((p) => p.id === d.motions[0].on.point);
await page.getByRole("button", { name: "Prendi dal foglio la posizione del tratto 2", exact: true }).click();
await page.mouse.click(...(await px(P.x + 50, P.y + 20)));
d = await draft();
assert.ok(Math.abs(d.motions[0].law[1].to - 50) < 0.6 && Math.abs(d.motions[0].law[1].y - 20) < 0.6, "X e Y dal foglio");
await page.getByLabel(/^Y a fine tratto 1/).fill("20");
await page.keyboard.press("Enter");
assert.equal((await draft()).motions[0].law[0].y, 20);
await pickOption("Percorso", "Curva continua");
assert.equal((await draft()).motions[0].smooth, true);
assert.match(await page.locator("body").innerText(), /curva continua non si riduce/);
await shot("traiettoria-curva");
await pickOption("Percorso", "Tratti dritti");
await pickOption("Secondo azionamento", "Da scegliere");
assert.equal((await draft()).motions[0].second, undefined);
await pickOption("Secondo azionamento", "Motore M2 in B");
await press("Fissa come leggi proprie");
d = await draft();
assert.ok(d.motions.length === 0 && d.motors.every((m) => m.law), "due leggi proprie");
await page.selectOption("#examples", "traiettoria-camme");
await page.getByRole("button", { name: "Posizioni e tempi…", exact: true }).click();
await shot("traiettoria-camme");
await page.getByRole("button", { name: "Specchia", exact: false }).first().click();
assert.match(await page.locator("body").innerText(), /Si muove/);

assert.deepEqual(errors, []);
await browser.close();
console.log("movimento: ok");
