// Informazioni al passaggio del mouse: valori, scelte, foglio, Simula, Editor, tastiera e interruttore.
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
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/info-${n}.png` }); };
const card = page.locator("#info-card");
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const away = async () => { await page.mouse.move(700, 845); await card.waitFor({ state: "detached" }); };
/** passa sopra, aspetta il riquadro, controlla che stia nella finestra e non copra quello che è indicato */
const over = async (loc, name) => {
  await away(); await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(60);
  const r = await loc.boundingBox(); await page.mouse.move(r.x + 8, r.y + r.height / 2, { steps: 3 }); await card.waitFor();
  const c = await card.boundingBox();
  assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.width <= 1440 && c.y + c.height <= 860, `${name}: nella finestra`);
  assert.ok(c.x >= r.x + r.width || c.x + c.width <= r.x || c.y >= r.y + r.height || c.y + c.height <= r.y, `${name}: non copre la riga`);
  await shot(name);
  return card.innerText();
};
const at = async (x, y, name) => { await away(); await page.mouse.move(...(await px(x, y)), { steps: 3 }); await card.waitFor(); await shot(name); return card.innerText(); };
const field = (t) => page.locator("#properties .field").filter({ has: page.locator("span", { hasText: new RegExp(`^${t}$`) }) }).first();

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella"); await page.keyboard.press("Escape");
const doc = await page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc), [A, B] = doc.points, mid = [(A.x + B.x) / 2, (A.y + B.y) / 2];

// valori e scelte del pannello
assert.match(await over(field("Velocità"), "campo"), /30 g\/min[\s\S]*Giri al minuto/);
const moto = await over(field("Moto"), "scelta");
for (const t of ["Rotazione continua", "Avanti e indietro", "A posizioni"]) assert.ok(moto.includes(t), t);

// elementi del foglio: asta e cerniera
assert.match(await at(...mid, "asta"), /Asta A–B[\s\S]*40/);
assert.match(await at(A.x, A.y, "supporto"), /A[\s\S]*telaio/i);
// un clic seleziona e chiude il riquadro, che non torna finché il mouse resta lì
await page.mouse.down(); await page.mouse.up();
assert.equal(await card.count(), 0, "il clic lo chiude");
await page.waitForTimeout(700); assert.equal(await card.count(), 0, "e non torna da solo");
await page.keyboard.press("Escape");

// da tastiera, con Tab
await field("Velocità").locator("input").focus(); await page.keyboard.press("Tab");
await card.waitFor(); assert.match(await card.innerText(), /Verso/);
await page.keyboard.press("Escape"); await card.waitFor({ state: "detached" });

// in Simula i valori dell'elemento seguono il movimento
await page.click("#btn-sim");
await page.waitForSelector("#properties .res tr");
assert.match(await over(page.locator("#properties .res tr", { hasText: "Velocità massima" }).first(), "risultato"), /Valore più alto/);
await page.waitForTimeout(300); await page.keyboard.press(" ");
assert.match(await page.textContent("#btn-play"), /Avvia/);
// il corsoio C sta sull'asse X, alla posizione scritta accanto al grafico
const x = async () => +/(−?[\d.]+,\d)/.exec(await page.textContent("#graph-legend"))[1].replace(".", "").replace("−", "-").replace(",", ".");
const live = await at(await x(), 0, "simula");
assert.match(live, /C[\s\S]*Velocità[\s\S]*m\/s/);
await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(" "); await page.waitForTimeout(250); await page.keyboard.press(" ");
if (await card.count()) assert.notEqual(await card.innerText(), live, "il riquadro segue il movimento");
await away(); await page.click("#btn-draw");

// interruttore in Mostra, che resta dopo aver ricaricato; il suggerimento del browser torna al suo posto
const toggle = page.locator("label.check", { hasText: "Informazioni al passaggio del mouse" }).locator("input");
await toggle.evaluate((e) => e.click()); assert.equal(await toggle.isChecked(), false);
const still = async () => { const r = await field("Velocità").boundingBox(); await page.mouse.move(700, 845); await page.mouse.move(r.x + 8, r.y + 8, { steps: 3 }); await page.waitForTimeout(700); return card.count(); };
assert.equal(await still(), 0, "spento");
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await toggle.isChecked(), false, "resta spento"); assert.equal(await still(), 0);
await toggle.evaluate((e) => e.click()); assert.equal(await still(), 1, "riacceso");

// Editor
await away(); await page.mouse.dblclick(...(await px(...mid)));
await page.waitForSelector(".el-canvas");
const tool = page.locator(".el-tools [data-info]").first();
assert.ok((await over(tool, "editor")).length > 20);

assert.deepEqual(errors, []);
await browser.close();
console.log("informazioni: ok");
