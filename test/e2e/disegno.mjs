// Disegnare con più alberi sullo stesso supporto: scelta accanto all'asta, motore e ruote, simboli, rifiuti, elenco di ciò che va via.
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
const toast = () => page.textContent("#toast"), menu = () => page.textContent("#context-menu");
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const click = async (x, y) => { await page.waitForTimeout(450); await page.mouse.click(...(await px(x, y))); };
const rod = async (a, b) => { await page.keyboard.press("a"); await page.mouse.move(...(await px(...a))); await page.mouse.down(); await page.mouse.move(...(await px(...b)), { steps: 5 }); await page.mouse.up(); };
const names = async () => { const d = await draft(); return d.links.map((l) => d.shafts.find((s) => s.id === l.shaft)?.name); };
const offer = page.locator("#shaft-offer"), pressed = () => offer.locator('[aria-pressed="true"]').textContent();
const tags = async () => (await page.locator(".m-tag:not(.elem)").allTextContents()).sort(), count = (s) => page.locator(s).count();

const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false });
const base = { format: "motiontrack", version: 1, name: "Un supporto", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 60, 40), P("p3", "C", 160, 0, "ground")], links: [{ id: "l1", name: "1", points: ["p1", "p2"] }], guides: [], slots: [], motors: [], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: false, variants: [] };
const load = async (d) => { await page.setInputFiles("#file-input", { name: "d.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(d)) }); await page.waitForFunction((n) => (localStorage.getItem("motiontrack.draft") ?? "").includes(n), d.name); };
await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await load(base);

// un albero folle solo: perno bianco, senza nome
assert.deepEqual([await count(".m-shaft"), await count(".m-ring"), await tags()], [0, 0, []]);

// la prima asta dal supporto C non chiede niente; la seconda da A propone gli altri alberi
await rod([160, 0], [220, 40]);
assert.equal(await offer.count(), 0);
await rod([0, 0], [-60, 40]);
assert.deepEqual(await offer.locator("button").allTextContents(), ["Albero nuovo", "Calettata su AL1"]);
assert.equal(await pressed(), "Albero nuovo");
await shot("disegno-scelta");
await offer.locator("button").nth(1).hover();
assert.equal(await count(".m-link.sel"), 1, "indicando l'albero si vede che cosa porta");
// si può ignorare: disegnando un'altra asta la scelta passa a quella
await rod([0, 0], [0, -70]);
assert.deepEqual(await offer.locator("button").allTextContents(), ["Albero nuovo", "Calettata su AL1", "Calettata su AL3"]);
assert.deepEqual(await tags(), ["AL1", "AL3", "AL4"], "con più alberi si vedono tutti i nomi");
assert.equal(await count(".m-tag.loose"), 3);
await offer.locator("button", { hasText: "AL1" }).click();
assert.deepEqual(await names(), ["AL1", "AL2", "AL3", "AL1"]);
assert.equal(await offer.count(), 0);
await page.keyboard.press("Control+z");
assert.deepEqual(await names(), ["AL1", "AL2", "AL3", "AL4"], "la scelta si annulla da sola");
await page.keyboard.press("Control+z");
await page.keyboard.press("Control+y"); await page.keyboard.press("Control+y");
assert.deepEqual(await names(), ["AL1", "AL2", "AL3", "AL1"]);

// il motore chiede quale albero, e indicandolo lo evidenzia
await page.keyboard.press("m"); await click(0, 0);
await page.locator("#context-menu button", { hasText: "AL1" }).hover();
assert.equal(await count(".m-link.sel"), 2);
assert.equal(await page.locator(".m-tag.sel").textContent(), "AL1");
await shot("disegno-motore");
await page.locator("#context-menu button", { hasText: "AL1" }).click();
assert.deepEqual([await count(".m-shaft"), await count(".m-ring"), await count(".m-tag.loose")], [1, 1, 1]);
await page.keyboard.press("Escape");
await shot("disegno-simboli");
// lo strumento non toglie il motore che c'è, e un albero ne porta uno solo
await page.keyboard.press("m"); await click(0, 0);
assert.equal(await page.locator("#context-menu button", { hasText: "AL1" }).isDisabled(), true);
await page.keyboard.press("Escape"); await click(40, 26.7);
assert.match(await toast(), /L'albero AL1 ha già il motore M1: un albero ne porta uno solo/);
assert.equal((await draft()).motors.length, 1);

// la ruota chiede l'albero; quello nuovo resta un albero suo
await page.keyboard.press("b"); await click(160, 0); await click(0, 0);
assert.match(await menu(), /Su quale albero va la ruota in A\?.*AL1.*AL3.*Un albero nuovo/s);
await page.locator("#context-menu button", { hasText: "Un albero nuovo" }).click();
{ const d = await draft(), w = d.belts[0].wheels.find((x) => x.point === "p1"), s = d.shafts.find((x) => x.id === w.shaft); assert.equal(d.links.some((l) => l.shaft === s.id), false); assert.equal(s.keep, undefined); assert.equal(!!w.idle, false); }
await page.keyboard.press("Control+z");
await page.keyboard.press("b"); await click(0, 0); await click(160, 0);
await page.locator("#context-menu button", { hasText: "AL1" }).click();
assert.match(await toast(), /Trasmissione T1/);
{ const d = await draft(), al = (n) => d.shafts.find((s) => s.name === n).id; assert.deepEqual(d.belts[0].wheels.map((w) => w.shaft), [al("AL1"), al("AL2")]); }

// rifiuti: prima che cosa si è scelto, poi dove va
await page.keyboard.press("Escape"); await rod([60, 40], [100, 90]);
await page.keyboard.press("m"); await click(60, 40);
assert.equal(await toast(), "B è una cerniera mobile. Un motore sta su un albero: scegli un supporto o un elemento che gira attorno a uno");
await page.keyboard.press("e"); await click(60, 40);
assert.match(await toast(), /^B è una cerniera mobile\. Una camma a disco sta su un albero/);
await page.keyboard.press("b"); await click(80, 65);
assert.match(await toast(), /^Questo elemento non gira attorno a un supporto\. Una puleggia sta su un albero/);

// Canc sul supporto elenca tutto e non toglie niente finché non si conferma
await page.keyboard.press("Escape"); await click(0, 0); await page.keyboard.press("Delete");
assert.match(await menu(), /Togliendo il supporto A vanno via anche: .*trasmissione T1.*motore M1|Togliendo il supporto A vanno via anche: .*motore M1/);
await shot("disegno-elenco");
await page.locator("#context-menu button", { hasText: "Lascia" }).click();
assert.equal((await draft()).points.find((p) => p.id === "p1").kind, "ground");
await page.keyboard.press("Delete"); await page.locator("#context-menu button", { hasText: "Togli tutto" }).click();
{ const d = await draft(); assert.equal(d.points.find((p) => p.id === "p1").kind, "free"); assert.equal(d.motors.some((m) => m.pivot === "p1"), false); assert.equal(d.belts.length, 0); }

// due supporti sovrapposti con il vincolo Fisso: calettare li unisce, senza spostare niente, e Fisso resta
const over = { ...base, name: "Sovrapposti", points: [{ ...P("p1", "A", 0, 0, "ground"), locked: true }, P("p2", "B", 60, 40), { ...P("p3", "A", 0, 0, "ground"), locked: true }, P("p4", "C", -60, 40)], links: [{ id: "l1", name: "1", points: ["p1", "p2"] }, { id: "l2", name: "2", points: ["p3", "p4"] }] };
// la seconda asta è anche quotata del tutto
over.links[1].sketch = { turn: 0, nodes: [], lines: [{ id: "r1", a: "p3", b: "p4" }], circles: [], arcs: [], cons: [{ id: "q1", type: "distance", a: "p3", b: "p4", value: Math.hypot(60, 40) }] };
const joined = async () => { const d = await draft(), g = d.points.filter((p) => p.kind === "ground"); assert.deepEqual([g.length, g[0].locked, g[0].x, g[0].y], [1, true, 0, 0]); assert.equal(new Set(d.links.map((l) => l.shaft)).size, 1); assert.deepEqual(d.links.map((l) => l.points.length), [2, 2]); };
await page.keyboard.press("Escape"); await load(over);
await click(-40, 26.7);
await page.getByLabel("Calettato su").selectOption({ index: 1 });
assert.match(await toast(), /girano insieme/); await joined();
await page.keyboard.press("Control+z"); assert.equal((await draft()).points.length, 4);
await page.keyboard.press("Escape"); await page.waitForTimeout(450); await page.mouse.click(...(await px(-40, 26.7)), { button: "right" });
await page.locator("#context-menu button", { hasText: "Caletta su AL1" }).click(); await joined();
// togliere davvero una cerniera fissa resta vietato, anche se sotto ce n'è un'altra
await page.keyboard.press("Control+z"); await page.keyboard.press("Escape"); await click(0, 0); await page.keyboard.press("Delete");
assert.match(await toast(), /ha il vincolo Fisso/); assert.equal((await draft()).points.filter((p) => p.locked).length, 2);
await page.keyboard.press("Escape"); await page.keyboard.press("Control+a"); await page.keyboard.press("Delete");
assert.equal((await draft()).points.filter((p) => p.locked).length, 2);

assert.deepEqual(errors, []);
await browser.close();
console.log("disegno: ok");
