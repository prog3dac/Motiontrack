// Gerarchia nella barra di sinistra: rami, scelta, isola, livello, occhio, ricerca; pannello del supporto e angolo tra elementi calettati.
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
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast");
const rows = () => page.locator(".tree-name").allTextContents(), dim = () => page.locator(".tree-row.dim .tree-name").allTextContents();
const row = (text) => page.locator(".tree-row:not(.ref)", { hasText: text }).first(), pick = (text) => row(text).locator(".tree-name").click();
const tool = async (text, label) => { await row(text).hover(); await row(text).locator(`[aria-label^="${label}"]`).click(); };
const at = (name) => page.evaluate((name) => { const d = JSON.parse(localStorage.getItem("motiontrack.draft")).doc, p = d.points.find((x) => x.name === name), m = document.querySelector("#viewport").getScreenCTM(); return [m.a * p.x + m.e, m.d * -p.y + m.f]; }, name);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "trasmissione");
const before = await at("D");
await page.click("[data-rail=tree]");
{ const now = await at("D"); assert.ok(Math.hypot(now[0] - before[0], now[1] - before[1]) < 1.5, "il disegno non si muove sullo schermo"); }
assert.deepEqual(await rows(), ["Supporto A", "AL1 con moto", "Motore M1 60 g/min", "Puleggia di T1 Ø 40", "Asta A–B", "Asta B–C in B", "Corsoio C", "Supporto D", "AL2 con moto, da T1", "Puleggia di T1 Ø 80", "Camma K1", "Asta F–G rullo in F", "Corsoio F", "Corsoio G", "Supporto H", "AL3 folle", "Tenditore di T1 Ø 24", "Corsoio C guida fissa", "Corsoio F guida fissa", "Corsoio G guida fissa"]);

// la riga sceglie sul foglio, e il foglio sceglie la riga anche in un ramo chiuso
await pick("Asta B–C"); assert.match(await props(), /^Asta B–C/);
await page.getByLabel("Chiudi il ramo Supporto A").click();
assert.equal((await rows()).includes("Asta A–B"), false);
await page.mouse.click(...(await at("A")).map((v, i) => v + (i ? -13 : 7.5)));
assert.equal((await rows()).includes("Asta A–B"), true, "il ramo si riapre");
assert.equal(await page.locator(".tree-row.on").count(), 1);
await pick("AL3"); assert.match(await props(), /Albero AL3.*Folle.*Porta un rullo folle di T1/);
await page.keyboard.press("Delete"); assert.match(await toast(), /porta il rullo di una trasmissione/); assert.equal((await draft()).shafts.length, 3);
await shot("gerarchia");

// isola: resta il ramo con ciò su cui poggia; di nuovo, torna tutto
await tool("AL2", "Isola");
assert.deepEqual((await dim()).slice(0, 3), ["Supporto A", "AL1 con moto", "Motore M1 60 g/min"]);
for (const x of ["Supporto D", "Camma K1", "Asta F–G rullo in F", "Corsoio G guida fissa"]) assert.equal((await dim()).includes(x), false, x);
assert.ok(await page.locator(".m-unseen").count(), "il resto è in trasparenza");
assert.match(await page.textContent("#kind-menu summary"), /vista parziale/);
await shot("gerarchia-isolata");
const file = JSON.stringify(await draft());
await tool("AL2", "Mostra di nuovo"); assert.deepEqual(await dim(), []); assert.equal(await page.locator("#tree-all").isVisible(), false);

// occhio: nasconde il ramo, e Mostra tutto lo riporta. Non entra nel file
await tool("Asta A–B", "Nascondi"); assert.deepEqual(await dim(), ["Asta A–B", "Asta B–C in B"]);
await pick("Asta B–C"); assert.match(await toast(), /è nascosto/);
assert.equal(JSON.stringify(await draft()), file);
await page.click("#tree-all"); assert.deepEqual(await dim(), []);

// livello: sposta tutto il ramo in una volta
await tool("AL2", "Livello di"); await page.getByText("Livello nuovo…").click();
{ const d = await draft(), y = d.layers.at(-1).id; assert.equal(d.layers.length, 2); assert.equal(d.links.filter((l) => l.layers.join() === y).length, 2); }
await page.keyboard.press("Control+z"); assert.equal((await draft()).layers, undefined, "un solo Annulla");

// tasto destro: sceglie la riga e apre i comandi dell'elemento, con quelli della riga
const box = page.locator("#context-menu"), title = () => box.locator(".cm-title").textContent(), items = () => box.locator("button > span:nth-child(2)").allTextContents();
const right = (text) => row(text).locator(".tree-name").click({ button: "right" }), item = (t) => box.locator("button", { hasText: t }).first(), undoAll = JSON.stringify(await draft());
const undone = async () => { await page.keyboard.press("Control+z"); assert.equal(JSON.stringify(await draft()), undoAll, "un solo Annulla"); };
await right("Asta B–C"); assert.equal(await title(), "Asta B–C"); assert.match(await props(), /^Asta B–C/);
assert.ok(!(await items()).some((t) => /da qui|punto qui|sta sotto/.test(t)), (await items()).join(" | ")); await shot("gerarchia-menu");
await item("Elimina asta B–C").click(); assert.equal((await draft()).links.length, JSON.parse(undoAll).links.length - 1); await undone();
await right("Supporto D"); assert.equal(await title(), "Supporto D"); assert.ok((await items()).includes("Asta da D")); await page.keyboard.press("Escape");
await right("AL2"); assert.equal(await title(), "Albero AL2"); assert.ok(await item("Elimina albero AL2").isDisabled()); await page.keyboard.press("Escape");
await right("Motore M1"); await item("Togli motore M1").click(); assert.equal((await draft()).motors.some((m) => !m.belt), false); await undone();
await right("Tenditore di T1"); await item("Togli il centro H").click(); assert.equal((await draft()).belts[0].wheels.length, 2); await undone();
await right("Puleggia di T1"); await item("Nascondi questa ruota").click(); assert.equal((await dim()).length, 1);
await right("Puleggia di T1"); assert.match(await title(), /nascosto$/); assert.ok(!(await items()).some((t) => /Elimina|Togli/.test(t))); await item("Mostra").click(); assert.deepEqual(await dim(), []);
await right("AL2"); await item("Isola il ramo").click(); assert.ok((await dim()).includes("Supporto A")); await right("AL2"); await item("Mostra di nuovo il resto").click(); assert.deepEqual(await dim(), []);
await right("Asta A–B"); await item("Livello di tutto il ramo").click(); assert.match(await title(), /^Livello di Asta A–B/); await item("Livello nuovo").click(); assert.equal((await draft()).layers.length, 2); await undone();
await pick("Asta A–B"); await row("Asta B–C").locator(".tree-name").click({ modifiers: ["Shift"] });
await right("Asta A–B"); assert.equal(await title(), "2 elementi selezionati"); await page.keyboard.press("Escape"); assert.equal(await page.locator(".tree-row.on").count(), 2, "la selezione resta");
await right("Camma K1"); assert.equal(await title(), "Camma K1"); await page.keyboard.press("Escape"); assert.equal(await page.locator(".tree-row.on").count(), 1);
// ogni esempio: il menu si apre su ogni riga, richiami compresi, e non cambia il disegno
for (const id of await page.$$eval("#examples option", (l) => l.map((o) => o.value).filter(Boolean))) {
  await page.selectOption("#examples", id); const was = await draft(), n = await page.locator(".tree-name").count(); assert.ok(n, id);
  for (let i = 0; i < n; i++) {
    await page.locator(".tree-name").nth(i).click({ button: "right" }); const r = await box.boundingBox();
    assert.ok(r && r.y >= 0 && r.y + r.height <= 860, `${id}: menu nella finestra`); assert.ok((await items()).length && !/undefined|\bnull\b/.test(`${await title()} ${await items()}`), `${id}: ${await items()}`);
    await page.keyboard.press("Escape"); assert.equal(await box.count(), 0);
  }
  assert.deepEqual(await draft(), was, `${id}: aprire il menu non cambia niente`);
}
await page.selectOption("#examples", "trasmissione");

// ricerca
await page.getByLabel("Cerca nella gerarchia").fill("k1"); assert.deepEqual(await rows(), ["Supporto D", "AL2 con moto, da T1", "Camma K1"]);
await page.getByLabel("Cerca nella gerarchia").fill("");

// un elemento disegnato con un ramo isolato si vede
await tool("AL2", "Isola"); await page.keyboard.press("t"); await page.mouse.click(...(await at("H")).map((v, i) => v + (i ? 60 : 90)));
assert.equal((await draft()).points.filter((p) => p.kind === "ground").length, 4);
await page.click("[data-rail=tree]"); // uno strumento riapre Disegna
{ const name = `Supporto ${(await draft()).points.at(-1).name}`; assert.ok((await rows()).includes(name) && !(await dim()).includes(name)); }

// due aste calettate: l'angolo si scrive nel pannello dell'albero, e ne cambia una sola
const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false });
const two = { format: "motiontrack", version: 2, name: "Calettate", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 60, 0), P("p3", "C", 0, 40), P("p4", "D", -50, 0)], shafts: [{ id: "h1", name: "AL1", at: "p1" }, { id: "h2", name: "AL2", at: "p1" }], links: [{ id: "l1", name: "1", points: ["p1", "p2"], shaft: "h1" }, { id: "l2", name: "2", points: ["p1", "p3"], shaft: "h1" }, { id: "l3", name: "3", points: ["p1", "p4"], shaft: "h2" }], guides: [], slots: [], motors: [], cylinders: [], slides: [], motions: [], cams: [], belts: [], loads: [], gravity: false, variants: [] };
await page.setInputFiles("#file-input", { name: "f.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(two)) });
await page.waitForFunction(() => /Calettate/.test(localStorage.getItem("motiontrack.draft") ?? ""));
assert.deepEqual(await dim(), [], "un altro progetto si apre intero");
await pick("Supporto A"); assert.match(await props(), /Albero AL1 folle.*Asta A–B.*Asta A–C.*Albero AL2 folle.*Asta A–D/); await shot("supporto-alberi");
await pick("AL1");
const angle = page.getByLabel("Angolo di asta A–C"); assert.equal(await angle.inputValue(), "90");
await angle.fill("120"); await angle.press("Enter");
{ const p = (await draft()).points; assert.ok(Math.abs(p[1].x - 60) < 1e-6 && Math.abs(p[2].x + 20) < 1e-6 && Math.abs(p[2].y - 34.641) < 1e-3 && p[3].x === -50, JSON.stringify(p)); }
await shot("albero-angolo");

// una manovella calettata con una camma: trascinandola gira anche la camma, e un solo Annulla rimette tutto
await page.selectOption("#examples", "camma-gola");
{ const d = await draft(), c = d.cams[0], O = d.points.find((p) => p.id === c.pivot), body = d.links.find((l) => l.id === c.link);
  d.name = "Camma e manovella"; d.points.push({ id: "p90", name: "Z", x: O.x + 70, y: O.y, kind: "free", trace: false }); d.links.push({ id: "l90", name: "90", points: [c.pivot, "p90"], shaft: body.shaft });
  await page.setInputFiles("#file-input", { name: "k.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(d)) });
  await page.waitForFunction(() => /Camma e manovella/.test(localStorage.getItem("motiontrack.draft") ?? ""));
  const was = await draft(), [x, y] = await at("Z"), [ox, oy] = await at(O.name);
  await page.waitForTimeout(450); await page.mouse.move(x, y); await page.mouse.down(); await page.keyboard.down("Alt"); await page.mouse.move(ox + 5, oy - (x - ox), { steps: 8 }); await page.mouse.up(); await page.keyboard.up("Alt");
  const now = await draft(), z = now.points.find((p) => p.id === "p90"), turn = Math.atan2(z.y - O.y, z.x - O.x) * 180 / Math.PI, step = now.cams[0].phase - was.cams[0].phase;
  assert.ok(turn > 60, `la manovella è girata: ${turn}`); assert.ok([1, -1].some((s) => Math.abs(Math.sin((step - s * turn) * Math.PI / 360)) < 1e-6), `${step} ${turn}`);
  assert.match(await page.textContent("#status"), /1 GDL/); await shot("camma-gira");
  await page.keyboard.press("Control+z"); assert.deepEqual((await draft()).cams, was.cams); }

// in Simula la barra non c'è; tornando in un'altra sezione la palette riprende la sua misura
const width = () => page.evaluate(() => document.querySelector("#palette").getBoundingClientRect().width);
assert.equal(await width(), 300); await page.click("[data-rail=draw]"); assert.equal(await width(), 236);
assert.deepEqual(errors, []);
await browser.close();
console.log("gerarchia: ok");
