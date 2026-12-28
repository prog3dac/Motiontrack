// Prova di asole, elementi vincolati ed Editor. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const status = () => page.textContent("#status");
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };
const d2 = (d, a, b) => { const p = d.points.find((x) => x.id === a), q = d.points.find((x) => x.id === b); return Math.hypot(p.x - q.x, p.y - q.y); };
const close = (a, b, msg, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${msg}: ${a} invece di ${b}`);
/** pixel di un punto del foglio, dalle coordinate del modello */
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const onSheet = async (id) => { const p = (await draft()).points.find((x) => x.id === id); return px("#viewport", p.x, p.y); };
const el = (x, y) => px(".el-canvas g", x, y);
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const value = async (v) => { const i = page.getByLabel("Valore della quota"); if (!(await i.isVisible())) { await shot("as-errore"); assert.fail(`nessuna casella per ${v}: ${await page.textContent(".el-toast")}`); } await i.fill(v); await i.press("Enter"); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- foglio: manovella, leva, asola nella leva, perno trascinato nell'asola ---
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
const b = await page.locator("#canvas").boundingBox(), at = (x, y) => [b.x + x, b.y + y];
await page.keyboard.press("a");
await drag(at(300, 300), at(360, 300)); // manovella
await drag(at(300, 460), at(420, 140)); // leva
await page.keyboard.press("s");
await drag(at(322, 402), at(405, 180));
let d = await draft(), n;
assert.deepEqual([d.slots.length, d.links.length, d.points.length], [1, 2, 6]);
await page.keyboard.press("Escape");
const [A, B, Q, E] = d.points.map((p) => p.id), crank = d.links[0].id, lever = d.links[1].id;
await page.keyboard.press("t"); await page.mouse.click(...await onSheet(A)); await page.mouse.click(...await onSheet(Q));
await page.keyboard.press("m"); await page.mouse.click(...await onSheet(A)); await page.keyboard.press("Escape");
await drag(await onSheet(B), await (async () => { const s = (await draft()).slots[0], p = (await draft()).points, m = (k) => (p.find((x) => x.id === s.a)[k] + p.find((x) => x.id === s.b)[k]) / 2; return px("#viewport", m("x"), m("y")); })());
d = await draft();
assert.equal(d.guides[0]?.on.type, "slot", "il punto lasciato sull'asola diventa il suo perno");
assert.match(await status(), /1 GDL/);
await shot("as-foglio");

// --- senza quote la leva si ridimensiona trascinandola e dal pannello, senza creare quote ---
await page.mouse.click(...await onSheet(E)); await page.keyboard.press("Escape");
const mid = async (l) => { const k = (await draft()), L = k.links.find((x) => x.id === l).points.map((i) => k.points.find((p) => p.id === i)); return px("#viewport", L[0].x + (L[1].x - L[0].x) * 0.96, L[0].y + (L[1].y - L[0].y) * 0.96); };
const free0 = d2(await draft(), Q, E), e1 = await onSheet(E);
await drag(e1, [e1[0] + 20, e1[1] - 40]);
assert.ok(Math.abs(d2(await draft(), Q, E) - free0) > 5, "senza quote la leva si allunga");
await page.keyboard.press("Control+z");
await page.mouse.click(...await mid(lever));
assert.equal(await page.getByText("Blocca forma").count(), 0);
assert.match(await page.textContent("#properties"), /Senza quote né vincoli/);
const len = () => page.locator("#properties").getByLabel(/^Lunghezza/);
await len().fill("160"); await len().press("Enter");
close(d2(await draft(), Q, E), 160, "misura scritta nel pannello");
assert.equal((await draft()).links[1].sketch, undefined, "la misura del pannello non è una quota");
await page.keyboard.press("Control+z");

// --- Editor: si quota subito, senza sbloccare niente ---
n = d = await draft(); // la leva è ancora scelta
await page.getByRole("button", { name: "Apri Editor" }).first().click();
assert.equal(await page.locator("#el-actions >> text=/blocca/i").count(), 0);
const state = () => page.textContent("#el-state");
assert.match(await state(), /Mancano 5 quote/); // lunghezza e quattro coordinate degli estremi dell'asola
const pts = async () => page.evaluate(() => [...document.querySelectorAll(".el-canvas .m-pin")].map((c) => [Number(c.getAttribute("cx")), -Number(c.getAttribute("cy"))]));
const marks = async () => page.evaluate(() => [...document.querySelectorAll(".el-canvas .m-mark")].map((c) => { const m = c.getAttribute("d").match(/^M(\S+) (\S+)h([\d.]+)/); return [Number(m[1]) + Number(m[3]) / 2, -Number(m[2])]; }));
await tool("dim");
let [q0, q1] = await pts();
await page.mouse.click(...await el(...q0)); await page.mouse.click(...await el(...q1));
await value("150,25");
[q0, q1] = await pts();
close(q1[0], 150.25, "lunghezza", 1e-3);
let [s0, s1] = await marks();
await page.mouse.click(...await el(...q0)); await page.mouse.click(...await el(...s0)); await value("35");
[s0, s1] = await marks();
await page.mouse.click(...await el(...s0)); await page.mouse.click(...await el(...s1)); await value("70");
await shot("as-quote");
// linea di costruzione dall'origine, circonferenza e foro sull'incrocio, angolo di 40°
await tool("line");
const box = await page.locator(".el-canvas").boundingBox();
const o = await el(0, 0);
await page.mouse.click(...o); await page.mouse.click(o[0] + 270, o[1] - 255);
await tool("circle");
await page.mouse.click(...o); await page.mouse.click(o[0] + 60, o[1] - 130);
await tool("angle");
const line = async () => page.evaluate(() => { const m = document.querySelector(".el-canvas path.e-line").getAttribute("d").match(/M(\S+) (\S+)L(\S+) (\S+)/).slice(1).map(Number); return [m[2], -m[3]]; });
const along = async (f) => { const [x, y] = await line(); return el(x * f, y * f); };
await page.mouse.click(box.x + box.width - 40, (await el(0, 0))[1]); // asse X
await page.mouse.click(...await along(0.8));
await value("40");
const [lx, ly] = await line();
close((Math.atan2(ly, lx) * 180) / Math.PI, 40, "angolo della linea", 1e-3);
await tool("dim");
const r = () => page.evaluate(() => Number(document.querySelector(".el-canvas circle.e-line").getAttribute("r")));
let R = await r();
await page.mouse.click(...await el(-R * 0.6, R * 0.8)); await page.mouse.click(box.x + 60, box.y + 120);
await value("60");
close(await r(), 60, "raggio", 1e-3);
await tool("hole");
await page.mouse.click(...await el(60 * Math.cos((40 * Math.PI) / 180) + 0.6, 60 * Math.sin((40 * Math.PI) / 180) - 0.4));
const hole = (await pts())[2];
close(hole[0], 60 * Math.cos((40 * Math.PI) / 180), "foro all'incrocio, X", 1e-3); close(hole[1], 60 * Math.sin((40 * Math.PI) / 180), "foro all'incrocio, Y", 1e-3);
// gli estremi dell'asola in asse: vincolo orizzontale con il primo punto
await tool("select");
[s0, s1] = await marks();
for (const s of [s0, s1]) {
  await page.mouse.click(...await el(0, 0)); await page.keyboard.down("Shift"); await page.mouse.click(...await el(...s)); await page.keyboard.up("Shift");
  const h = page.locator(".el-rules button", { hasText: "Orizzontale" });
  if (await h.isEnabled()) await h.click();
}
// angolo e vincoli partono dagli assi: serve anche l'inclinazione della base, e il pannello lo dice
assert.match(await state(), /Manca 1 quota/); assert.match(await page.textContent(".el-side"), /manca l'inclinazione/);
await page.mouse.click(...await el(0, 0)); await page.keyboard.down("Shift"); await page.mouse.click(...await el(...q1)); await page.keyboard.up("Shift");
await page.locator(".el-rules button", { hasText: "Orizzontale" }).click();
assert.match(await state(), /Vincolato del tutto/); // resta libera solo la lunghezza della linea di costruzione, che non conta
await shot("as-ambiente");
// una quota di troppo è rifiutata e lo dice; un valore impossibile anche
await tool("dim"); await page.mouse.click(...await el(...q1)); await page.mouse.click(...await el(...hole));
assert.match(await page.textContent(".el-toast"), /già determinata/);
// annulla e ripeti
const count = () => page.locator(".el-list input").count(), k0 = await count();
await page.keyboard.press("Control+z"); await page.keyboard.press("Control+y");
assert.equal(await count(), k0);
await page.click("#el-actions >> text=Fine, torna al foglio");
assert.equal(await page.isVisible("#element"), false, await page.evaluate(() => document.querySelector(".el-toast")?.textContent ?? ""));
d = await draft();
const L = d.links.find((l) => l.id === lever), sl = d.slots[0];
assert.equal(L.locked, undefined); assert.equal(L.points.length, 5);
close(d2(d, Q, E), 150.25, "lunghezza sul foglio"); close(d2(d, Q, sl.a), 35, "inizio asola"); close(d2(d, sl.a, sl.b), 70, "interasse"); close(d2(d, Q, L.points[4]), 60, "foro");
close(d2(d, A, B), d2(n, A, B), "la manovella è rimasta uguale", 1e-4);
assert.match(await status(), /GDL|problem/);
await shot("as-ritorno");
// riaprendo, le quote ci sono ancora; Annulla non cambia niente
await page.keyboard.press("q");
assert.equal(await count(), 5);
await page.click("#el-actions >> text=Annulla");
// vincolata del tutto: trascinandola non cambia, nel pannello si legge soltanto, un pezzo non si toglie, intera sì
await page.keyboard.press("Escape");
await page.evaluate(() => document.querySelector('[data-act="fit"]')?.click());
const L0 = d2(d, Q, E), e0 = await onSheet(E);
await drag(e0, [e0[0] + 50, e0[1] + 40]);
assert.notDeepEqual((await draft()).points, d.points, "la leva si è spostata");
close(d2(await draft(), Q, E), L0, "leva vincolata trascinando il suo estremo");
await page.keyboard.press("Escape"); await page.mouse.click(...await mid(lever));
assert.match(await page.textContent("#properties"), /Vincolato del tutto/); assert.equal(await len().count(), 0);
await shot("as-vincolata");
await page.keyboard.press("Delete");
assert.equal((await draft()).links.length, 1, "un elemento vincolato si elimina intero");
await page.keyboard.press("Control+z");
await page.keyboard.press("Escape"); await page.mouse.click(...await onSheet(L.points[4])); await page.keyboard.press("Delete");
assert.equal((await draft()).links[1].points.length, 5, "un foro quotato non si elimina dal foglio");
assert.match(await page.textContent("#toast"), /Editor/);
while (JSON.stringify((await draft()).points) !== JSON.stringify(d.points)) await page.keyboard.press("Control+z");
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.deepEqual((await draft()).links, d.links, "le quote restano nel progetto");

// --- meccanismo pronto: simulazione, risultati, misure tra elementi, asola ad arco ---
await page.selectOption("#examples", "asola");
assert.match(await status(), /1 GDL/);
await shot("as-esempio");
await page.click("#btn-sim");
assert.match(await page.textContent("#properties"), /Perno B nell'asola S1Corsa del perno60,00 mm/);
await shot("as-simula");
await page.click("#btn-draw");
d = await draft();
await page.mouse.click(...await onSheet(d.points[0].id)); await page.keyboard.down("Shift"); await page.mouse.click(...await onSheet(d.points[2].id)); await page.keyboard.up("Shift");
await page.getByLabel("Distanza tra i due punti").fill("85"); await page.keyboard.press("Enter");
close(d2(await draft(), d.points[0].id, d.points[2].id), 85, "distanza tra le cerniere a telaio");
await page.keyboard.press("Control+z");
await page.dblclick("#canvas", { position: await (async () => { const p = await onSheet(d.points[4].id), z = await onSheet(d.points[2].id), c = await page.locator("#canvas").boundingBox(); return { x: z[0] + (p[0] - z[0]) * 0.5 - c.x, y: z[1] + (p[1] - z[1]) * 0.5 - c.y }; })() });
assert.match(await page.textContent("#el-title"), /Corpo C–D–E/);
await shot("as-leva");
// appena aperto, l'Editor si ridisegna quando conosce la sua dimensione: prima di allora i testi vengono sostituiti
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// doppio clic sul testo di una quota: si scrive sul posto
const tag = await page.locator('.el-canvas [data-dim="q2"] text').boundingBox();
await page.mouse.dblclick(tag.x + tag.width / 2, tag.y + tag.height / 2);
await value("95");
assert.equal(await page.getByLabel("Lunghezza linea 2", { exact: true }).inputValue(), "95");
const ang = page.locator(".el-list li", { hasText: "Angolo" }).locator("input");
await ang.fill("120"); await ang.press("Enter");
assert.match(await page.textContent("#el-state"), /Vincolato del tutto/);
await page.click("#el-actions >> text=Fine, torna al foglio");
assert.equal(await page.isVisible("#element"), false);
assert.match(await status(), /1 GDL/);
await shot("as-120");
// specchiare tutto non è una modifica della leva vincolata
d = await draft();
await page.keyboard.press("Escape"); await page.keyboard.press("h");
n = await draft();
assert.notDeepEqual(n.points, d.points); assert.match(await status(), /1 GDL/);
close(d2(n, d.points[3].id, d.points[4].id), d2(d, d.points[3].id, d.points[4].id), "leva allo specchio");
// DXF con le asole
const [f] = await Promise.all([page.waitForEvent("download"), (async () => { await page.click("#file-menu summary"); await page.click('#file-menu [data-act="export-dxf"]'); })()]);
const { readFileSync } = await import("node:fs");
assert.equal(readFileSync(await f.path(), "utf8").match(/ARC\n8\nASOLE/g).length, 2);

// progetto di prima, con un elemento bloccato: si apre uguale, con le quote al posto del blocco
await page.selectOption("#examples", "biella");
await page.evaluate(() => { const k = "motiontrack.draft", v = JSON.parse(localStorage.getItem(k)); v.doc.links[1].locked = true; localStorage.setItem(k, JSON.stringify(v)); });
d = await draft();
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
const [r0, r1] = d.links[1].points.map((i) => d.points.find((p) => p.id === i));
await page.mouse.click(...await px("#viewport", (r0.x + r1.x) / 2, (r0.y + r1.y) / 2));
assert.match(await page.textContent("#properties"), /Vincolato del tutto/);

assert.deepEqual(errors, []);
await browser.close();
console.log("elementi: ok");
