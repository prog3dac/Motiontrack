// Motore comune a più cinematismi: nomi, collegamento, verso, copia, risultati.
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
const motors = async () => (await draft()).motors.map((m) => [m.name, m.rpm]);
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const drag = async (...p) => { await page.mouse.move(...p[0]); await page.mouse.down(); for (const q of p.slice(1)) await page.mouse.move(...q, { steps: 4 }); await page.mouse.up(); };

// tre camme con i centri sovrapposti e tre motori, come le lascia Duplica: i file di prima non hanno i nomi
const old = { format: "motiontrack", version: 1, name: "Tre camme", points: [], links: [], guides: [], slots: [], motors: [], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] };
[90, 210, 330].forEach((deg, i) => {
  const a = (deg * Math.PI) / 180, n = i * 4, p = (k, r, kind = "free", b = a) => old.points.push({ id: `p${n + k}`, name: `P${n + k}`, x: r * Math.cos(b), y: r * Math.sin(b), kind, trace: false });
  p(1, 0, "ground"); p(2, 20, "free", 0); p(3, 60 + 8 * i); p(4, 130);
  old.links.push({ id: `l${2 * i + 1}`, name: `${2 * i + 1}`, points: [`p${n + 1}`, `p${n + 2}`] }, { id: `l${2 * i + 2}`, name: `${2 * i + 2}`, points: [`p${n + 3}`, `p${n + 4}`] });
  old.guides.push(...[3, 4].map((k) => ({ id: `g${2 * i + k - 2}`, point: `p${n + k}`, on: { type: "ground", angle: deg } })));
  old.motors.push({ id: `m${i + 1}`, pivot: `p${n + 1}`, link: `l${2 * i + 1}`, rpm: [30, 45, -30][i] });
  old.cams.push({ id: `e${i + 1}`, name: `K${i + 1}`, type: "roller", link: `l${2 * i + 1}`, pivot: `p${n + 1}`, point: `p${n + 3}`, roller: 8, phase: 0, law: [[120, 12], [60, 12], [120, 0], [60, 0]].map(([d, to]) => ({ deg: d, to, profile: "cycloidal" })) });
  old.loads.push({ point: `p${n + 4}`, fx: -20 * Math.cos(a), fy: -20 * Math.sin(a), resist: 0, mass: 0 });
});
await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.setInputFiles('#file-input', { name: "tre.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
await page.waitForFunction(() => /Tre camme/.test(localStorage.getItem("motiontrack.draft") ?? ""));
assert.deepEqual(await motors(), [["M1", 30], ["M2", 45], ["M3", -30]]);
assert.match(await status(), /3 GDL/);
await shot("motori-prima");

// senza selezione: si sceglie quale motore resta, e si vede che cosa cambia
const common = page.getByLabel("Un solo motore", { exact: true });
assert.deepEqual((await common.locator("option").allTextContents()).slice(1), ["M1: 30 g/min antiorario, muove K1", "M2: 45 g/min antiorario, muove K2", "M3: 30 g/min orario, muove K3"]);
await common.selectOption("M1");
assert.deepEqual(await motors(), [["M1", 30], ["M1", 30], ["M1", 30]]);
assert.match(await toast(), /M1: 30 g\/min antiorario, muove K1, K2, K3\. Cambiano comando: K2, K3\. Verso invertito per K3/);
assert.match(await status(), /1 GDL/);
assert.equal(await common.count(), 0);
await shot("motori-dopo");
await page.keyboard.press("Control+z");
assert.deepEqual(await motors(), [["M1", 30], ["M2", 45], ["M3", -30]], "un solo Annulla");
await page.keyboard.press("Control+y");

// dal pannello di una camma il comando vale per tutte; al contrario gira solo lei
await page.locator("#properties").getByText("Legge e misure…").nth(1).click();
assert.match(await props(), /Camma K2/);
const set = async (label, v) => { const i = page.getByLabel(label, { exact: true }); await i.fill(String(v)); await i.press("Enter"); };
await set("Velocità", 60);
assert.deepEqual(await motors(), [["M1", 60], ["M1", 60], ["M1", 60]]);
await page.getByLabel("Gira al contrario del motore").check();
assert.deepEqual(await motors(), [["M1", 60], ["M1", -60], ["M1", 60]]);
await page.getByLabel("Gira al contrario del motore").uncheck();
await page.locator("#properties").getByText("Gira al contrario").scrollIntoViewIfNeeded();
await shot("motori-camma");
// il nome si cambia per tutti; scrivendone uno che c'è già i motori diventano uno
await set("Nome del motore", "Albero");
assert.deepEqual((await motors()).map((m) => m[0]), ["Albero", "Albero", "Albero"]);
await page.getByLabel("Motore", { exact: true }).selectOption({ label: "Un motore suo, separato" });
assert.deepEqual(await motors(), [["Albero", 60], ["M1", 60], ["Albero", 60]]);
await set("Nome del motore", "albero");
assert.deepEqual((await motors()).map((m) => m[0]), ["Albero", "Albero", "Albero"]);

// in Simula coppia e potenza sono la somma, e il comando compare una volta
await page.click("#btn-sim");
let text = await props();
assert.match(text, /Motore AlberoCoppia massima.*Potenza massima.*Coppia su K1.*Coppia su K2.*Coppia su K3/);
assert.equal(await page.getByLabel("Velocità", { exact: true }).count(), 1);
await shot("motori-simula");
await page.click("#btn-draw");

// la copia resta sullo stesso motore, e lo dice
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
assert.equal((await motors()).filter((m) => m[0] === "Albero").length, 6);
assert.match(await toast(), /stesso motore Albero/);
assert.match(await status(), /1 GDL/);
// allo specchio la copia gira al contrario, l'originale no
await page.keyboard.press("h");
assert.deepEqual((await motors()).map((m) => m[1]), [60, 60, 60, -60, -60, -60]);

// un centro portato su un altro albero con un altro motore: resta separato, ma un messaggio lo dice
await page.setInputFiles('#file-input', { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...old, name: "Due", points: old.points.map((p, i) => (i > 3 ? { ...p, x: p.x + 260 } : p)) })) });
await page.waitForFunction(() => /"Due"/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("Escape");
await drag(await px(0, 0), await px(130, 0), await px(260, 0));
assert.match(await toast(), /stesso asse ma hanno due motori/);
assert.equal((await motors()).length, 3);

assert.deepEqual(errors, []);
await browser.close();
console.log("motori: ok");
