// Prova del menu del tasto destro. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const at = async (name) => { const p = (await draft()).points.find((q) => q.name === name); return px(p.x, p.y); };
const mid = async (a, b, t = 0.5) => { const [p, q] = [await at(a), await at(b)]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
const right = (p) => page.mouse.click(...p, { button: "right" });
const box = page.locator("#context-menu");
const items = () => box.locator("button > span:nth-child(2)").allTextContents();
const title = () => box.locator(".cm-title").textContent();
const item = (t) => box.locator("button").filter({ has: page.locator("span:nth-child(2)", { hasText: new RegExp(`^${t}`) }) }).first();
const checked = (t) => item(t).getAttribute("aria-checked");
const load = async (id) => { await page.selectOption("#examples", id); await page.keyboard.press("Escape"); };
const empty = async () => { const b = await page.locator("#canvas").boundingBox(); return [b.x + 60, b.y + b.height - 90]; };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await load("quadrilatero");
const d0 = await draft();

// cerniera a telaio con motore: le voci dicono che cosa va via, e fanno solo quello
await right(await at("A"));
assert.equal(await title(), "Supporto A");
assert.match(await page.textContent("#properties"), /^\s*Supporto A/, "il clic destro sceglie");
assert.equal(await checked("Cerniera a telaio"), "true");
assert.ok((await items()).includes("Mobile (toglie motore M1)"), (await items()).join(" | "));
await shot("menu-punto");
await item("Mobile").click();
let d = await draft();
assert.equal(d.points[0].kind, "free"); assert.equal(d.motors.length, 0);
await page.keyboard.press("Control+z");
assert.deepEqual(await draft(), d0, "un solo Annulla");
await right(await at("A")); await item("Fisso").click();
await right(await at("A"));
assert.ok(await item("Mobile").isDisabled()); assert.ok(await item("Elimina supporto").isDisabled());
await item("Fisso").click();
assert.deepEqual(await draft(), d0);

// fuori dal menu il clic chiude soltanto; Esc lascia la selezione
await right(await at("B"));
await page.mouse.click(...await empty());
assert.equal(await box.count(), 0);
assert.match(await page.textContent("#properties"), /^\s*Punto B/, "la selezione resta");
await right(await at("B")); await page.keyboard.press("Escape");
assert.equal(await box.count(), 0); assert.match(await page.textContent("#properties"), /^\s*Punto B/);
// dopo il menu il foglio risponde come prima
await page.mouse.click(...await at("A")); assert.match(await page.textContent("#properties"), /^\s*Supporto A/);

// asta: motore, punto nuovo dove si è fatto clic, eliminazione
const [A, B] = [d0.points[0].name, d0.points[1].name];
await right(await mid(A, B)); await shot("menu-asta");
assert.equal(await checked("Motore"), "true");
await item("Aggiungi un punto qui").click();
d = await draft();
assert.equal(d.points.length, d0.points.length + 1); assert.equal(d.links[0].points.length, 3);
await page.keyboard.press("Control+z");
await right(await mid(A, B));
assert.ok((await items()).includes(`Elimina asta ${A}–${B}`), (await items()).join(" | "));
await item("Elimina").click();
d = await draft(); assert.equal(d.links.length, d0.links.length - 1); assert.equal(d.motors.length, 1, "il motore resta sul suo albero");
await page.keyboard.press("Control+z");

// «Asta da B», poi un clic nel vuoto: nasce un'asta sola, attaccata a B
await right(await at("B")); await item("Asta da B").click();
const e0 = await empty();
await page.mouse.move(...e0); await page.mouse.click(...e0);
d = await draft();
assert.equal(d.links.length, d0.links.length + 1); assert.equal(d.links.at(-1).points[0], d0.points[1].id);
await page.keyboard.press("Control+z");
// a metà asta il clic destro interrompe, senza menu e senza asta
await page.keyboard.press("Escape"); await page.keyboard.press("a");
await page.mouse.click(...e0); await page.mouse.move(e0[0] + 90, e0[1] - 60);
await right([e0[0] + 90, e0[1] - 60]);
assert.equal(await box.count(), 0); assert.equal((await draft()).links.length, d0.links.length);
await page.mouse.move(e0[0] + 120, e0[1] - 80);
assert.equal(await page.locator(".m-ghost").count(), 0);
await right(e0);
assert.equal(await title(), "Foglio"); assert.ok(await page.locator('[data-tool="select"]').evaluate((b) => b.classList.contains("on")));
await shot("menu-foglio");
await item("Supporto a telaio qui").click();
d = await draft(); assert.equal(d.points.length, d0.points.length + 1); assert.equal(d.points.at(-1).kind, "ground");
await page.keyboard.press("Control+z");

// durante un trascinamento il tasto destro non fa niente
const b0 = await at("B");
await page.mouse.move(...b0); await page.mouse.down(); await page.mouse.move(b0[0] + 30, b0[1] - 20, { steps: 3 });
await page.mouse.down({ button: "right" }); await page.mouse.up({ button: "right" });
assert.equal(await box.count(), 0);
await page.mouse.move(b0[0] + 50, b0[1] - 30); await page.mouse.up();
await page.mouse.move(b0[0] + 200, b0[1] - 100);
assert.ok(Math.hypot((await at("B"))[0] - b0[0] - 50, (await at("B"))[1] - b0[1] + 30) < 25, "al rilascio il punto resta lì");
await page.keyboard.press("Control+z");

// selezione multipla: resta, e il menu è il suo; tastiera nel menu
await page.keyboard.press("Escape"); await page.keyboard.press("Control+a");
await right(await at("B"));
assert.match(await title(), /elementi selezionati/); await shot("menu-selezione");
await item("Duplica").focus(); await page.keyboard.press("ArrowUp");
assert.match(await page.evaluate(() => document.activeElement.textContent), /Unisci/);
await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
assert.equal((await draft()).links.length, 2 * d0.links.length);
await page.keyboard.press("Control+z");
// un tasto rapido funziona anche a menu aperto
await page.keyboard.press("Control+a");
await right(await at("B")); await page.keyboard.press("Control+d");
assert.equal(await box.count(), 0); assert.equal((await draft()).links.length, 2 * d0.links.length);
await page.keyboard.press("Control+z");

// ogni esempio: il menu si apre su ogni punto, asta, cilindro e camma, sta nella finestra e non cambia il disegno
for (const id of await page.$$eval("#examples option", (l) => l.map((o) => o.value).filter(Boolean))) {
  await load(id);
  const was = await draft();
  const spots = [...was.points.map((p) => [p.x, p.y]), ...[...was.links.map((l) => l.points), ...was.cylinders.map((c) => [c.a, c.b])].map((l) => { const [p, q] = l.map((i) => was.points.find((x) => x.id === i)); return [(p.x + q.x) / 2, (p.y + q.y) / 2]; }),
    ...was.cams.map((c) => { const p = was.points.find((x) => x.id === c.pivot); return [p.x + 8, p.y - 8]; })];
  for (const s of spots) {
    const p = await px(...s);
    if (await page.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest("#canvas"), p)) continue;
    await right(p);
    const r = await box.boundingBox();
    assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= 1440 && r.y + r.height <= 860, `${id}: menu nella finestra`);
    assert.ok(!(await items()).some((t) => /undefined|\bnull\b/.test(t)), `${id}: ${await items()}`);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(await draft(), was, `${id}: aprire il menu non cambia niente`);
}

// Simula
await load("quadrilatero"); await page.click("#btn-sim");
await right(await empty());
assert.deepEqual(await items(), ["Pausa", "Riparti dall'inizio", "Adatta la vista", "Torna a Disegna"]);
await item("Torna a Disegna").click();
assert.equal(await page.getAttribute("#btn-draw", "aria-pressed"), "true");

// Editor: linea di costruzione, vincolo dal menu, interruzione ed eliminazione
await right(await mid(A, B)); await item("Apri nell'Editor").click();
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const c = await page.locator(".el-canvas").boundingBox(), P = [c.x + 130, c.y + c.height - 150], Q = [P[0] + 160, P[1] - 60], M = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2];
await page.keyboard.press("l"); await page.mouse.click(...P); await right(Q);
assert.equal(await box.count(), 0); assert.equal(await page.locator(".e-line").count(), 0, "linea interrotta");
await page.mouse.click(...P); await page.mouse.click(...Q);
assert.equal(await page.locator(".e-line").count(), 1);
await right(M); await shot("menu-editor");
assert.ok((await items()).includes("Orizzontale") && (await items()).includes("Quota"), (await items()).join(" | "));
await item("Orizzontale").click();
assert.match(await page.textContent(".el-side"), /Orizzontale: linea/);
const line = await page.locator(".e-line").boundingBox();
await right([line.x + line.width * 0.4, line.y + line.height / 2]);
assert.match((await items()).join(), /Elimina linea \d+ \(toglie 1 quota o vincolo\)/);
await item("Elimina").click();
assert.equal(await page.locator(".e-line").count(), 0);

assert.deepEqual(errors, []);
await browser.close();
console.log("menu: ok");
