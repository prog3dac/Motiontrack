// Ingranaggi: strumento, denti e modulo, corona, Fisso, trascinamento, Editor, tasto destro, copia.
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
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
const speeds = async () => Object.fromEntries((await draft()).motors.map((m) => [m.link, +m.rpm.toFixed(6)])), pt = async (id) => (await draft()).points.find((p) => p.id === id);
const at = (sel) => (x, y) => page.evaluate(([sel, x, y]) => { const m = document.querySelector(sel).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const px = at("#viewport"), ex = at(".el-canvas g");
const click = async (x, y, o) => { await page.waitForTimeout(450); await page.mouse.click(...(await px(x, y)), o); };
const set = async (label, v) => { const f = page.getByLabel(label, { exact: true }); await f.fill(v); await f.press("Enter"); };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false }), L = (n, ...points) => ({ id: `l${n}`, name: String(n), points });
const old = { format: "motiontrack", version: 1, name: "Due alberi", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 20, 0), P("p3", "C", 120, 0, "ground"), P("p4", "D", 150, 0)], links: [L(1, "p1", "p2"), L(2, "p3", "p4")],
  guides: [], slots: [], motors: [{ id: "m1", pivot: "p1", link: "l1", rpm: 60 }, { id: "m2", pivot: "p3", link: "l2", rpm: 45 }], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] };
await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.setInputFiles("#file-input", { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
await page.waitForFunction(() => /Due alberi/.test(localStorage.getItem("motiontrack.draft") ?? ""));

// due clic: ruote uguali con un modulo che lascia fermo l'interasse
await page.keyboard.press("i");
await click(0, 0); await click(120, 0);
assert.match(await toast(), /Ingranaggi T1.*Tolto il motore M2/);
assert.deepEqual(await speeds(), { l1: 60, l2: -60 });
assert.equal((await draft()).belts[0].module, 5);
assert.match(await props(), /si sposta C con quello che c'è montato, e A resta/);

// i denti cambiano il rapporto e spostano la ruota condotta; un solo Annulla
await set("Denti in C", "48");
assert.deepEqual(await speeds(), { l1: 60, l2: -30 });
near((await pt("p3")).x, 180); near((await pt("p4")).x, 210);
assert.match(await toast(), /Si sposta C di 60/);
await page.keyboard.press("Control+z");
near((await pt("p3")).x, 120); assert.deepEqual(await speeds(), { l1: 60, l2: -60 });
await set("Denti in C", "48"); await set("Modulo", "2,5");
near((await pt("p3")).x, 90);
await set("Denti in C", "20,5");
assert.match(await toast(), /Valore non valido/);

// corona interna: i centri restano dove sono e il verso cambia
await page.getByLabel("Dentatura in C", { exact: true }).selectOption("ring");
near((await pt("p3")).x, 90);
assert.equal((await draft()).belts[0].wheels[1].z, 96);
assert.deepEqual(await speeds(), { l1: 60, l2: 15 });
assert.match(await status(), /1 GDL/);
await shot("ingranaggi-corona");
await page.keyboard.press("Control+z");

// trascinata, la ruota gira attorno all'altra
await page.keyboard.press("Escape"); await page.waitForTimeout(450);
await page.mouse.move(...(await px(90, 0))); await page.mouse.down(); await page.mouse.move(...(await px(10, 100)), { steps: 6 }); await page.mouse.up();
{ const p = await pt("p3"); near(Math.hypot(p.x, p.y), 90); assert.ok(p.y > 80); }
await page.keyboard.press("Control+z");
// con le frecce l'interasse non si cambia
await click(90, 0); await page.keyboard.press("ArrowRight");
assert.match(await toast(), /non si sposta|fissano le distanze/);
near((await pt("p3")).x, 90);

// una terza ruota dal foglio: ingrana con l'ultima
await click(90 + 50, 0); // bordo della ruota in C, oltre la manovella
assert.match(await props(), /Ingranaggi T1/);
await page.getByRole("button", { name: "Aggiungi una ruota" }).click();
await click(90, 90);
{ const d = await draft(); assert.equal(d.belts[0].wheels.length, 3); assert.match(await props(), /Centro E, rinvio/); assert.match(await props(), /si sposta prima il rinvio E/); }
await shot("ingranaggi-pannello");

// Editor: i denti spostano il centro, la quota dell'interasse è già determinata
await page.getByRole("button", { name: "Apri Editor" }).click();
await page.waitForSelector(".el-canvas");
await page.keyboard.press("d");
await page.mouse.click(...(await ex(0, 0))); await page.mouse.click(...(await ex(90, 0)));
assert.match(await page.textContent(".el-toast"), /già determinata/);
await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
await page.mouse.click(...(await ex(90, 0)));
await page.getByLabel("Denti", { exact: true }).fill("40"); await page.keyboard.press("Enter");
await shot("ingranaggi-editor");
await page.getByRole("button", { name: "Fine, torna al foglio" }).click();
near((await pt("p3")).x, 80);
assert.deepEqual(await speeds(), { l1: 60, l2: -36 });

// togliere l'ultima ruota lascia la cerniera
await page.getByRole("button", { name: "Togli il centro E" }).click();
assert.equal((await draft()).belts[0].wheels.length, 2);

// simulazione, copia e tasto destro
await page.click("#btn-sim"); await page.waitForTimeout(300); await shot("ingranaggi-moto"); await page.click("#btn-draw");
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
assert.deepEqual((await draft()).belts.map((b) => [b.name, b.module]), [["T1", 2.5], ["T2", 2.5]]);
await page.keyboard.press("Control+z");

// riduttore pronto
await page.locator("select").filter({ hasText: "Esempi" }).first().selectOption({ label: "Riduttore a ingranaggi" });
assert.match(await status(), /1 GDL/);
await click(-60, 38);
assert.match(await props(), /Ingranaggi T1/);
await page.waitForTimeout(4500);
await shot("ingranaggi-riduttore");
await click(-60, 38, { button: "right" });
await page.locator("[role=menu]").first().getByText("Aggiungi una ruota").waitFor();
await page.keyboard.press("Escape");
// cambiando il primo stadio il secondo segue
await set("Denti in C", "54");
{ const d = await draft(), [a, b] = d.belts.map((t) => t.wheels.map((w) => d.points.find((p) => p.id === w.point))); near(b[0].x - a[0].x, 76); near(b[1].x - b[0].x, 60); }

assert.deepEqual(errors, []);
await browser.close();
console.log("ingranaggi: ok");
