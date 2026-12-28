// Alberi con nome: calettare, rendere folle, nomi, un solo motore, menu del tasto destro.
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
const shafts = async () => { const d = await draft(); return d.links.map((l) => d.shafts.find((s) => s.id === l.shaft)?.name); }, motors = async () => (await draft()).motors.map((m) => [m.name, m.link]);
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
// la pausa evita che due clic di fila sulla stessa asta valgano come un doppio clic, che apre l'Editor
const click = async (x, y, o) => { await page.waitForTimeout(450); await page.mouse.click(...(await px(x, y)), o); };

// quadrilatero con una seconda leva D–E sulla cerniera del bilanciere, come un file salvato prima degli alberi
const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false }), L = (n, ...points) => ({ id: `l${n}`, name: String(n), points });
const C = (() => { const B = [20, 34.641016], D = [100, 0], d = Math.hypot(D[0] - B[0], D[1] - B[1]), a = (120 ** 2 - 80 ** 2 + d * d) / (2 * d), h = Math.sqrt(120 ** 2 - a * a), u = [(D[0] - B[0]) / d, (D[1] - B[1]) / d]; return [B[0] + a * u[0] - h * u[1], B[1] + a * u[1] + h * u[0]]; })();
const old = { format: "motiontrack", version: 1, name: "Due leve", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 20, 34.641016), P("p3", "C", ...C), P("p4", "D", 100, 0, "ground"), P("p5", "E", 160, -50)], links: [L(1, "p1", "p2"), L(2, "p2", "p3"), L(3, "p3", "p4"), L(4, "p4", "p5")], guides: [], slots: [],
  motors: [{ id: "m1", pivot: "p1", link: "l1", rpm: 30 }], cylinders: [], slides: [], motions: [], cams: [], loads: [{ point: "p5", fx: 0, fy: -20, resist: 0, mass: 0 }], gravity: true, variants: [] };
await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.setInputFiles("#file-input", { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
await page.waitForFunction(() => /Due leve/.test(localStorage.getItem("motiontrack.draft") ?? ""));
assert.deepEqual(await shafts(), ["AL1", undefined, "AL2", "AL3"]);
assert.match(await status(), /1 problema/);

// dal pannello della leva si sceglie su che cosa calettarla
await click(130, -25);
const keyed = page.getByLabel("Calettato su", { exact: true });
assert.deepEqual(await keyed.locator("option").allTextContents(), ["Niente: gira da solo", "AL2, con asta C–D"]);
await shot("alberi-prima");
await keyed.selectOption({ label: "AL2, con asta C–D" });
assert.deepEqual(await shafts(), ["AL1", undefined, "AL2", "AL2"]);
assert.match(await toast(), /Albero AL2: asta C–D, asta D–E girano insieme/);
assert.match(await status(), /1 GDL/);
assert.match(await props(), /Calettato con asta C–D: girano insieme/);
assert.match(await page.textContent("#viewport"), /AL2/);
await shot("alberi-dopo");
await page.keyboard.press("Control+z");
assert.deepEqual(await shafts(), ["AL1", undefined, "AL2", "AL3"], "un solo Annulla");
await page.keyboard.press("Control+y");

// l'angolo tra due elementi calettati è bloccato: trascinando la punta di una leva gira anche l'altra
await page.keyboard.press("Escape");
await page.mouse.move(...(await px(160, -50))); await page.mouse.down(); await page.mouse.move(...(await px(170, -20)), { steps: 5 }); await page.mouse.up();
{ const p = (await draft()).points; assert.ok(p[4].y > -45, "la punta si è spostata"); const dir = (q) => Math.atan2(q.y - p[3].y, q.x - p[3].x); assert.ok(Math.hypot(p[2].x - C[0], p[2].y - C[1]) > 5, "gira tutto l'albero"); assert.ok(Math.abs(Math.sin((dir(p[2]) - dir(p[4]) - (Math.atan2(C[1], C[0] - 100) - Math.atan2(-50, 60))) / 2)) < 1e-6, "l'angolo tra le leve resta"); }
assert.match(await status(), /1 GDL/);
await page.keyboard.press("Control+z");

// il nome vale per tutto l'albero; uno già usato non caletta
await page.keyboard.press("Escape"); await click(130, -25);
const name = page.getByLabel("Nome dell'albero", { exact: true }), rename = async (v) => { await name.fill(v); await name.press("Enter"); };
await rename("Uscita");
assert.deepEqual(await shafts(), ["AL1", undefined, "Uscita", "Uscita"]);
await rename("al1");
assert.match(await toast(), /L'albero al1 c'è già\. Ha un altro centro/);
assert.deepEqual(await shafts(), ["AL1", undefined, "Uscita", "Uscita"]);

// tasto destro: folle, poi di nuovo calettato
const menu = page.locator("#context-menu, .context-menu, [role=menu]").first();
await click(130, -25, { button: "right" });
await menu.getByText("Rendi folle su Uscita").click();
assert.deepEqual(await shafts(), ["AL1", undefined, "Uscita", "AL2"]);
assert.match(await toast(), /Asta D–E ora è folle, sull'albero AL2/);
await click(130, -25, { button: "right" });
await menu.getByText("Caletta su Uscita, con asta C–D").click();
assert.deepEqual(await shafts(), ["AL1", undefined, "Uscita", "Uscita"]);

// un motore solo per albero: si mette e si toglie da uno qualsiasi degli elementi
await page.keyboard.press("Escape"); await click(130, -25);
const motor = page.getByLabel("Mossa da un motore", { exact: true });
await motor.check();
assert.deepEqual((await motors())[1], ["M2", "l3"]);
await page.keyboard.press("Escape"); await click((C[0] + 100) / 2, C[1] / 2);
assert.equal(await motor.isChecked(), true);
await motor.uncheck();
assert.deepEqual(await motors(), [["M1", "l1"]]);

// dal punto: due alberi, uno con il motore, diventano uno; il motore che non resta lo dice il messaggio
await click(130, -25, { button: "right" });
await menu.getByText("Rendi folle su Uscita").click();
await page.keyboard.press("Escape"); await click(130, -25);
await motor.check();
await page.keyboard.press("Escape"); await click((C[0] + 100) / 2, C[1] / 2);
await motor.check();
await page.keyboard.press("Escape"); await click(100, 0);
const one = page.getByLabel("Un solo albero", { exact: true });
assert.deepEqual((await one.locator("option").allTextContents()).slice(1), ["Uscita, con asta C–D e il motore M3", "AL2, con asta D–E e il motore M2"]);
await shot("alberi-punto");
await one.selectOption({ index: 1 });
assert.match(await toast(), /con il motore M3\. Tolto il motore M2: un albero ne ha uno solo/);
assert.deepEqual((await motors()).map((m) => m[0]), ["M1", "M3"]);
assert.equal(await one.count(), 0);

// la copia ha un albero suo, con gli elementi ancora calettati
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
const s = await shafts();
assert.equal(s[6], s[7]); assert.equal(new Set(s.filter(Boolean)).size, 4);

// tolta la manovella restano supporto, albero e motore, e il pannello dell'albero lo spiega
await page.setInputFiles("#file-input", { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...old, name: "Di nuovo" })) });
await page.waitForFunction(() => /Di nuovo/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("Escape"); await click(10, 17.3); await page.keyboard.press("Delete");
{ const d = await draft(); assert.equal(d.links.length, 3); assert.deepEqual(d.shafts.map((x) => x.name), ["AL1", "AL2", "AL3"]); assert.equal(d.motors[0].link, ""); }
assert.match(await page.textContent("#issues, #status"), /M1|problem/);
await page.getByLabel("Apri: albero AL1").click();
assert.match(await props(), /Albero AL1.*Gira sul supporto A.*Non porta niente/);
await shot("albero-vuoto");
// un'asta disegnata dal supporto lo ritrova, con il suo motore
await page.keyboard.press("a");
await page.mouse.move(...(await px(0, 0))); await page.mouse.down(); await page.mouse.move(...(await px(20, 34.641016)), { steps: 5 }); await page.mouse.up();
await page.keyboard.press("v");
{ const d = await draft(), l = d.links.at(-1); assert.equal(l.shaft, d.motors[0].shaft); assert.equal(d.motors[0].link, l.id); assert.equal(d.shafts.length, 3); }

// un supporto nuovo nel vuoto: un clic con Motore mette albero e motore; eliminando l'albero il supporto resta
await page.keyboard.press("Escape"); await page.keyboard.press("t"); await click(40, -60);
assert.match(await props(), /Supporto E\d*|Supporto F/);
await page.keyboard.press("m"); await click(40, -60);
{ const d = await draft(); assert.equal(d.shafts.length, 4); assert.equal(d.motors.length, 2); }
await page.keyboard.press("v");
await page.getByRole("button", { name: /^Elimina albero AL4 \(toglie motore M2\)$/ }).click();
{ const d = await draft(); assert.equal(d.shafts.length, 3); assert.equal(d.motors.length, 1); assert.equal(d.points.filter((p) => p.kind === "ground").length, 3); }
// un albero con elementi non si elimina da qui
await page.keyboard.press("Escape"); await page.getByLabel("Apri: albero AL2").click(); await page.keyboard.press("Delete");
assert.match(await toast(), /L'albero AL2 porta asta C–D: elimina prima/);
// unendo due elementi con un motore ciascuno ne resta uno, e si dice quale va via
{ const two = { ...old, name: "Da unire", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 60, 40), P("p3", "C", -60, 40)], links: [L(1, "p1", "p2"), L(2, "p1", "p3")], motors: [{ id: "m1", pivot: "p1", link: "l1", rpm: 30 }, { id: "m2", pivot: "p1", link: "l2", rpm: 50 }], loads: [] };
  await page.setInputFiles("#file-input", { name: "u.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(two)) });
  await page.waitForFunction(() => /Da unire/.test(localStorage.getItem("motiontrack.draft") ?? ""));
  await page.keyboard.press("Control+a"); await page.keyboard.press("u");
  assert.match(await toast(), /Tolto il motore M2/); assert.deepEqual((await motors()).map((m) => m[0]), ["M1"]); assert.equal((await draft()).shafts.length, 1);
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); }
// un corsoio nel vuoto sta sul foglio da solo
await page.keyboard.press("g"); await click(60, -60);
assert.match(await props(), /Corsoio G.*il corsoio è vuoto/);
assert.equal((await draft()).guides.length, 1);
await shot("supporto-e-corsoio");

// Supporto e Corsoio su un punto che lo è già lo selezionano e basta
{ const before = await draft();
  await page.keyboard.press("Escape"); await page.keyboard.press("g"); await click(60, -60); assert.match(await toast(), /G è già un corsoio/);
  await page.keyboard.press("Escape"); await page.keyboard.press("t"); await click(0, 0); assert.match(await toast(), /A è già un supporto/); assert.match(await props(), /^Supporto A/);
  const now = await draft(); assert.deepEqual([now.points, now.guides, now.motors, now.shafts], [before.points, before.guides, before.motors, before.shafts]); }

// una camma sul supporto di una manovella: la manovella resta sul foglio, calettata con lei
const pull = async (a, b) => { await page.waitForTimeout(450); await page.mouse.move(...(await px(...a))); await page.mouse.down(); await page.mouse.move(...(await px(...b)), { steps: 5 }); await page.mouse.up(); };
const open = async (name, links) => {
  const f = { ...old, name, points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 60, 0), P("p3", "C", 0, 60)], links, motors: [], loads: [] };
  if (links.length < 2) f.points.pop();
  await page.setInputFiles("#file-input", { name: "c.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(f)) });
  await page.waitForFunction((n) => localStorage.getItem("motiontrack.draft")?.includes(n), name);
};
await open("Manovella con camma", [L(1, "p1", "p2")]);
await page.keyboard.press("Escape"); await page.keyboard.press("e"); await pull([0, 0], [0, -70]);
assert.match(await toast(), /Camma K1 sull'albero AL1, con asta A–B\. Aggiunto il motore M1/);
{ const d = await draft(), k = d.cams[0], body = d.links.find((l) => l.id === k.link); assert.notEqual(k.link, "l1"); assert.equal(body.shaft, d.links[0].shaft); assert.equal(d.shafts.length, 1); }
await page.keyboard.press("Escape"); assert.match(await props(), /Asta A–B/); assert.match(await status(), /Si muove · 1 GDL/);
await shot("camma-e-manovella");
// togliendo il supporto l'avviso nomina anche la camma
await click(0, 0); await page.getByLabel("Vincolo").selectOption("free");
assert.match(await toast(), /vanno via anche il motore M1 e la camma K1/);

// con più alberi sullo stesso supporto si sceglie su quale va
await open("Due alberi", [L(1, "p1", "p2"), L(2, "p1", "p3")]);
await page.keyboard.press("Escape"); await page.keyboard.press("e"); await pull([0, 0], [0, -70]);
assert.match(await page.textContent("#context-menu"), /Su quale albero va la camma in A\?.*AL1, con asta A–B.*AL2, con asta A–C.*Un albero nuovo/);
assert.equal((await draft()).cams.length, 0);
await page.locator("#context-menu button", { hasText: "AL2" }).click();
{ const d = await draft(); assert.equal(d.links.find((l) => l.id === d.cams[0].link).shaft, d.links[1].shaft); assert.equal(d.shafts.length, 2); }
await page.keyboard.press("Control+z"); await page.keyboard.press("e"); await pull([0, 0], [0, -70]);
await page.locator("#context-menu button", { hasText: "Un albero nuovo" }).click();
{ const d = await draft(), h = d.links.find((l) => l.id === d.cams[0].link).shaft; assert.equal(d.shafts.length, 3); assert.equal(d.motors[0].shaft, h); }

assert.deepEqual(errors, []);
await browser.close();
console.log("alberi: ok");
