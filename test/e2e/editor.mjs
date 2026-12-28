// Prova dell'editor nel browser. Uso: npm run build && npm run preview &   poi   npm run e2e
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const status = () => page.textContent("#status");
const pins = () => page.$$eval(".m-pin, .m-shaft", (l) => l.map((c) => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const at = async (x, y) => { const b = await page.locator("#canvas").boundingBox(); return [b.x + x, b.y + y]; };
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b); await page.mouse.up(); };
const saved = async (act) => { const [d] = await Promise.all([page.waitForEvent("download"), act()]); return { name: d.suggestedFilename(), text: readFileSync(await d.path(), "utf8") }; };
const menu = async (act) => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.match(await status(), /1 GDL/, "si parte da un meccanismo che si muove");
await shot("disegno");

// quote: la biella cambia, la manovella no
const rod = page.getByLabel("Asta B–C");
await rod.fill("150,5"); await rod.press("Enter");
let d = await draft();
const len = (a, b) => Math.hypot(d.points[a].x - d.points[b].x, d.points[a].y - d.points[b].y);
assert.ok(Math.abs(len(1, 2) - 150.5) < 1e-6 && Math.abs(len(0, 1) - 40) < 1e-6);
await rod.fill("10"); await rod.press("Enter");
assert.match(await page.textContent("#toast"), /non si chiude/);
assert.equal(await rod.inputValue(), "150,5");
await page.keyboard.press("Control+z");
d = await draft();
assert.ok(Math.abs(len(1, 2) - 120) < 1e-6, "annulla");

// simulazione: si muove, pausa, grafico, trascinamento
await page.click("#btn-sim");
const p0 = await pins();
// la manovella gira: si aspetta il movimento, non un tempo fisso, perché con la macchina carica i fotogrammi sono pochi
await page.waitForFunction(([x, y]) => {
  const r = document.querySelectorAll(".m-pin, .m-shaft")[1].getBoundingClientRect();
  return Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y) > 5;
}, p0[1], { timeout: 10000 });
await shot("simula");
assert.match(await page.textContent("#properties"), /Corsa80,00 mm/);
assert.match(await page.textContent("#properties"), /Punto morto 1manovella a 0,0°/);
await page.keyboard.press(" ");
const still = await pins(); await page.waitForTimeout(150);
assert.deepEqual(await pins(), still, "in pausa sta fermo");
await drag(still[1], [still[1][0] - 40, still[1][1] + 5]);
assert.notDeepEqual(await pins(), still, "si muove trascinando la manovella");
for (const q of ["x", "vx", "a", "angle", "omega", "alpha"]) { await page.selectOption("#graph-q", q); assert.ok(await page.locator(".g-line").count() >= 1); }
await shot("grafico");
const csv = await saved(() => page.click('#sim-bar [data-act="export-csv"]'));
assert.match(csv.text, /^\ufefft \[s\];manovella \[°\];B x \[mm\]/);
assert.equal(csv.text.trim().split("\r\n").length, 362);
await page.click("#btn-draw");

// quadrilatero disegnato a mano
await menu("new");
await page.keyboard.press("a");
const A = await at(300, 400), B = await at(300, 320), C = await at(540, 240), D = await at(520, 400);
await drag(A, B); await drag(B, C);
await page.mouse.click(...C); await page.mouse.move(...D); await page.mouse.click(...D); // due clic
await page.keyboard.press("t"); await page.mouse.click(...A); await page.mouse.click(...D);
await page.keyboard.press("m"); await page.mouse.click(...A);
d = await draft();
assert.deepEqual([d.points.length, d.links.length, d.motors.length], [4, 3, 1]);
assert.match(await status(), /1 GDL/);
await page.keyboard.press("p"); await page.mouse.click((B[0] + C[0]) / 2, (B[1] + C[1]) / 2);
assert.equal(await page.locator(".m-trace").count(), 1, "la traiettoria si vede già in Disegno");
await page.keyboard.press("Escape");
// il punto di biella si stacca dall'asse e diventa un corpo triangolare
const e = (await pins())[4];
await drag(e, [e[0] - 20, e[1] - 60]);
assert.match(await status(), /1 GDL/);
await shot("quadrilatero");
// unione di punti, eliminazione e corsoio
await page.keyboard.press("v"); await page.mouse.click(...D);
const parts = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem("motiontrack.draft")).doc; return [d.points.length, d.links.length, d.points.filter((p) => p.kind === "ground").length]; });
const [np, nl, ng] = await parts();
assert.equal(await page.locator("button", { hasText: /^Elimina supporto e asta/ }).count(), 1, "il pulsante dice che va via anche l'asta");
await page.keyboard.press("Delete");
assert.deepEqual(await parts(), [np, nl, ng - 1], "il primo Canc toglie solo la cerniera a telaio");
await page.keyboard.press("Delete");
assert.deepEqual(await parts(), [np - 1, nl - 1, ng - 1], "il secondo elimina il punto e la sua asta");
assert.doesNotMatch(await status(), /GDL/);
await page.keyboard.press("g"); await page.mouse.click(...(await pins())[2]);
assert.match(await status(), /1 GDL/, "il quadrilatero è diventato un biella-manovella");
await page.keyboard.press("Escape");
await page.keyboard.press("Control+s");
assert.match(await page.textContent("#save-state"), /Salvato/);

// file: esporta, importa, SVG
const file = await saved(() => menu("export"));
await menu("new");
await page.setInputFiles("#file-input", { name: "x.motiontrack", mimeType: "application/json", buffer: Buffer.from(file.text) });
await page.waitForFunction(() => document.querySelector("#status").textContent.includes("GDL"));
const svg = await saved(() => menu("export-svg"));
assert.ok(svg.text.startsWith("<svg") && !svg.text.includes("var(") && svg.text.includes(".m-edge"));
await page.setInputFiles("#file-input", { name: "x.motiontrack", mimeType: "application/json", buffer: Buffer.from("{}") });
await page.waitForFunction(() => /non aperto/.test(document.querySelector("#toast").textContent));

// progetti e bozza dopo la ricarica
await menu("projects");
assert.equal(await page.locator("#projects-list li").count(), 1);
await page.click(".project-open");
await page.reload();
await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.match(await status(), /1 GDL/);

// tutti gli esempi si animano
for (const id of await page.$$eval("#examples option", (o) => o.map((x) => x.value).filter(Boolean))) {
  await page.selectOption("#examples", id);
  await page.click("#btn-sim");
  await page.waitForTimeout(250);
  assert.equal(await page.getAttribute("#btn-sim", "aria-pressed"), "true", id);
  await shot(`es-${id}`);
  await page.click("#btn-draw");
}
await page.selectOption("#examples", "glifo");
await page.click('[data-rail="ready"]');
await page.click(".palette-item >> nth=2");
assert.match(await status(), /2 GDL/, "due meccanismi nello stesso foglio");
await shot("pronti");
await menu("manual");
assert.match(await page.textContent("#manual"), /Convenzioni/);
await shot("manuale");
await page.keyboard.press("Escape");

await page.emulateMedia({ colorScheme: "dark" });
await page.selectOption("#examples", "quadrilatero"); await page.click("#btn-sim"); await page.waitForTimeout(300);
await shot("scuro");
await page.setViewportSize({ width: 820, height: 1100 }); await page.waitForTimeout(200);
await shot("tablet");
assert.deepEqual(errors, []);
await browser.close();
console.log("editor: ok");
