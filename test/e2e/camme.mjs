// Camme nel browser: strumento, pannello con la legge, simulazione, esportazioni.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const status = () => page.textContent("#status"), props = () => page.textContent("#properties");
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const at = async (x, y) => { const b = await page.locator("#canvas").boundingBox(); return [b.x + x, b.y + y]; };
const drag = async (...p) => { await page.mouse.move(...p[0]); await page.mouse.down(); for (const q of p.slice(1)) await page.mouse.move(...q, { steps: 3 }); await page.mouse.up(); };
const menu = async (act) => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); };
const saved = async (act) => { const [d] = await Promise.all([page.waitForEvent("download"), act()]); return readFileSync(await d.path(), "utf8"); };
const set = async (label, v) => { const i = page.getByLabel(label, { exact: true }); await i.fill(String(v)); await i.press("Enter"); };
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} invece di ${b}`);
const pitch = (d) => { const c = d.cams[0], [o, q] = [c.pivot, c.point].map((id) => d.points.find((p) => p.id === id)); return Math.hypot(o.x - q.x, o.y - q.y); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- punteria disegnata nel vuoto ---
await menu("new");
await page.keyboard.press("e");
await drag(await at(400, 500), await at(400, 380));
assert.match(await status(), /1 GDL/);
let d = await draft();
assert.deepEqual([d.cams.length, d.motors.length, d.guides.length, d.links.length], [1, 1, 2, 2]);
assert.match(await props(), /Camma K1.*Disassamento/);
await shot("camma-disegno");

// --- misure e legge ---
await set("Raggio base", 45);
d = await draft();
near(pitch(d), 45 + d.cams[0].roller);
await set("Raggio rullo", 8);
near(pitch(await draft()), 53);
await set("Gradi del tratto 1", 90);
await set("Alzata a fine tratto 1", 15); await set("Alzata a fine tratto 2", 15);
await page.getByLabel("Legge del tratto 1").selectOption("poly5");
d = await draft();
assert.deepEqual(d.cams[0].law.map((s) => [s.deg, s.to]), [[90, 15], [90, 15], [120, 0], [60, 0]]);
assert.equal(d.cams[0].law[0].profile, "poly5");
await set("Gradi del tratto 1", 200);
assert.deepEqual((await draft()).cams[0].law.map((s) => s.deg), [90, 90, 120, 60], "i gradi non possono superare il tratto successivo");
await page.click("text=Aggiungi tratto");
assert.equal((await draft()).cams[0].law.length, 5);
await page.keyboard.press("Control+z");
// partire a metà sosta alta solleva il rullo ma non cambia il raggio base
await set("Angolo di partenza della camma", 120);
d = await draft();
near(d.cams[0].phase, 120); near(pitch(d), 68, 1e-5);
assert.equal(await page.getByLabel("Raggio base", { exact: true }).inputValue(), "45");
await set("Angolo di partenza della camma", 0);
near(pitch(await draft()), 53, 1e-5);
// trascinando la camma si sposta tutto insieme
const disc = await page.locator(".m-disc").boundingBox();
await drag([disc.x + disc.width * 0.25, disc.y + disc.height * 0.6], [disc.x + disc.width * 0.25 + 90, disc.y + disc.height * 0.6 + 40]);
near(pitch(await draft()), 53, 1e-5);
assert.match(await status(), /1 GDL/);

// --- simulazione ---
await page.click("#btn-sim");
assert.match(await props(), /Camma K1Corsa del cedente15,00 mm/);
for (const q of ["lift", "press"]) { await page.selectOption("#graph-q", q); assert.equal(await page.locator(".g-line").count(), 1, q); }
await page.selectOption("#graph-q", "contact");
assert.match(await page.textContent("#graph-legend"), /Aggiungi in Disegno un carico/);
assert.match((await saved(() => page.click('#sim-bar [data-act="export-csv"]'))).split("\r\n")[0], /camma K1 alzata \[mm\]/);
await page.click("#btn-draw");
const dxf = await saved(() => menu("export-dxf"));
assert.ok(dxf.includes("\nCAMME\n"));
// percorso dell'asse del rullo: sul foglio e nei file, si nasconde da Mostra
assert.equal(await page.locator("#canvas .m-cam-pitch").count(), 1);
assert.ok(dxf.includes("\nPOLYLINE\n8\nCAMME_ASSE_RULLO\n"));
const axis = async (on) => { await page.getByText("Mostra ▾").click(); await page.getByLabel("Percorso dell'asse del rullo nelle camme").setChecked(on); await page.getByText("Mostra ▾").click(); };
await axis(false);
assert.equal(await page.locator("#canvas .m-cam-pitch").count(), 0);
assert.ok(!(await saved(() => menu("export-dxf"))).includes("POLYLINE\n8\nCAMME_ASSE_RULLO"));
await axis(true);
assert.match(await saved(() => menu("export-svg")), /class="m-disc"/);

// --- bilanciere: asta incernierata, poi la camma sulla sua estremità ---
await menu("new");
const D = await at(620, 330), Q = await at(420, 330);
await page.keyboard.press("a"); await drag(Q, D);
await page.keyboard.press("t"); await page.mouse.click(...D);
await page.keyboard.press("e"); await drag(await at(400, 480), Q);
assert.match(await status(), /1 GDL/);
assert.match(await props(), /Lunghezza della leva/);
assert.match(await props(), /Alzata °/);
await shot("camma-bilanciere-disegno");
// un punto a telaio non può fare da rullo
await page.keyboard.press("e"); const o = await page.locator(".m-pin, .m-shaft").nth(2).boundingBox(); await drag([o.x + 150, o.y + 60], [o.x + o.width / 2, o.y + o.height / 2]);
assert.equal((await draft()).cams.length, 1);
await page.keyboard.press("Escape");

// --- esempi, sottotaglio ed eliminazione ---
for (const id of ["camma", "bilanciere-camma"]) {
  await page.selectOption("#examples", id);
  assert.match(await status(), /1 GDL/); assert.equal(await page.locator("#issues .warning").count(), 0, id);
  await page.click("#btn-sim"); await page.selectOption("#graph-q", "contact"); await page.waitForTimeout(350);
  assert.match(await props(), /Spinta minima[\d,]+ N/);
  await shot(id);
  assert.equal(await page.locator("#canvas .m-cam-pitch").count(), /nervatura|coniugate|doppia/.test(id) ? 2 : 1, id); await page.click("#btn-draw");
}
await page.selectOption("#examples", "camma");
const e = await page.locator(".m-disc").boundingBox();
await page.mouse.click(e.x + e.width * 0.25, e.y + e.height * 0.6);
await set("Raggio base", 10); await set("Gradi del tratto 1", 35);
assert.match(await props(), /sottotaglio/);
assert.match(await page.textContent("#issues"), /sottotaglio/);
await shot("camma-sottotaglio");
await page.click("text=Elimina camma");
d = await draft();
assert.deepEqual([d.cams.length, d.motors.length, d.shafts.length, d.links.length], [0, 1, 1, 1], "il motore resta sul suo albero");

// --- gli altri tipi, dallo strumento e dal pannello ---
const TYPES = ["roller", "groove", "rib", "twin"], PLATES = ["linear-roller", "linear-groove", "linear-rib"];
const kind = async (v) => { await page.keyboard.press("e"); await page.getByLabel("Tipo di camma nuova").selectOption(v); };
const base = (label = "Raggio base") => page.getByLabel(label, { exact: true }).inputValue();
for (const type of [...TYPES, ...PLATES]) {
  await menu("new");
  await kind(type);
  await drag(await at(400, 500), await at(400, 380));
  assert.match(await status(), /1 GDL/, type);
  d = await draft();
  assert.equal(d.cams[0].type, type.replace("linear-", ""));
  assert.equal(!!d.cams[0].linear, type.startsWith("linear"));
  assert.equal(await page.locator("#issues .error").count(), 0, type);
  await shot(`tipo-${type}`);
  await page.click("#btn-sim"); assert.match(await props(), /Corsa del cedente/); await page.click("#btn-draw");
  assert.ok((await saved(() => menu("export-dxf"))).includes("\nCAMME\n"));
  // specchiare e ruotare non cambia il profilo né il moto
  await page.keyboard.press("Escape");
  for (const key of ["h", "r"]) { await page.keyboard.press(key); assert.match(await status(), /1 GDL/, `${type} ${key}`); assert.equal(await page.locator("#issues .error").count(), 0); }
}
// la lineare: corsa dei tratti libera, altezza base, punto di partenza e verso
await menu("new"); await kind("linear-roller"); await drag(await at(400, 500), await at(400, 380));
assert.match(await props(), /Altezza base.*Avanza verso/);
await set("Altezza base", 50); assert.equal(await base("Altezza base"), "50");
await set("Corsa del tratto 1", 70); assert.equal((await draft()).cams[0].law[0].deg, 70);
await set("Punto di partenza della camma", 75); assert.equal(await base("Altezza base"), "50");
await page.getByLabel("Avanza verso").selectOption({ label: "Sinistra" }); assert.equal((await draft()).cams[0].cw, true);
for (const type of ["groove", "rib", "roller"]) { await page.getByLabel("Tipo", { exact: true }).selectOption(type); assert.equal((await draft()).cams[0].type, type); assert.equal(await page.locator("#issues .error").count(), 0, type); }
// il tipo si cambia anche dopo
await menu("new"); await kind("roller"); await drag(await at(400, 500), await at(400, 380));
for (const type of [...TYPES.slice(1), "roller"]) { await page.getByLabel("Tipo", { exact: true }).selectOption(type); assert.equal((await draft()).cams[0].type, type); const l = "Raggio base"; await set(l, 60); assert.equal(await base(l), "60", type); }
await page.getByLabel("Tipo", { exact: true }).selectOption("rib"); await set("Spessore della nervatura", 9);
assert.equal((await draft()).cams[0].rib, 9); assert.match(await props(), /Distanza tra i rulli.*Spessore reale/);
// la leva oscillante: nel vuoto con ogni tipo, e scambiata con la punteria dal pannello
for (const type of [...TYPES, ...PLATES]) {
  await menu("new"); await kind(type); await page.getByLabel("Cedente della camma nuova").selectOption({ label: "Leva oscillante" });
  await drag(await at(400, 500), await at(400, 380));
  assert.match(await status(), /1 GDL/, type); assert.match(await props(), /Lunghezza della leva/, type);
  assert.equal(await page.locator("#issues .error").count(), 0, type); await shot(`leva-${type}`);
  d = await draft(); assert.deepEqual([d.cams[0].type, d.guides.length], type.startsWith("linear") ? [type.replace("linear-", ""), 2] : [type, 0]);
  const l = type.startsWith("linear") ? "Altezza base" : "Raggio base", b0 = Number((await base(l)).replace(",", "."));
  for (const to of ["Punteria", "Leva oscillante"]) {
    await page.getByLabel("Cedente", { exact: true }).selectOption({ label: to });
    assert.match(await props(), to === "Punteria" ? /Alzata mm/ : /Alzata °/, `${type} ${to}`); near(Number((await base(l)).replace(",", ".")), b0, 0.01);
    assert.match(await status(), /1 GDL/); assert.equal(await page.locator("#issues .error").count(), 0, `${type} ${to}`);
  }
}
// l'alzata di una leva si scrive in gradi o in mm al rullo, senza cambiare il moto
await menu("new"); await kind("roller"); await page.getByLabel("Cedente della camma nuova").selectOption({ label: "Leva oscillante" }); await drag(await at(400, 500), await at(400, 380));
const lift = () => page.getByLabel("Alzata a fine tratto 1", { exact: true }).inputValue(), num = async () => Number((await lift()).replace(",", ".")), outline = () => page.locator(".m-disc").first().getAttribute("d");
const deg0 = await num(), shape0 = await outline(), arm = Number((await props()).match(/Lunghezza della leva([\d,]+)/)[1].replace(",", "."));
await page.getByLabel("Alzata in", { exact: true }).selectOption({ label: "Millimetri al rullo" });
assert.match(await props(), /Alzata mm/); near(await num(), (deg0 * Math.PI * arm) / 180, 0.02); assert.equal(await outline(), shape0);
await shot("alzata-mm");
await set("Alzata a fine tratto 1", 14); assert.equal((await draft()).cams[0].law[0].to, 14); assert.match(await props(), /Alzata massima[\d,]+ mm · [\d,]+°/);
await page.keyboard.press("Escape"); await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
assert.equal((await draft()).cams[0].mm, undefined);
// un cedente che muove altro non si sostituisce
await page.selectOption("#examples", "bilanciere-camma");
const own = await page.locator(".m-disc").boundingBox(); await page.mouse.click(own.x + own.width * 0.25, own.y + own.height * 0.6);
await page.getByLabel("Cedente", { exact: true }).selectOption({ label: "Punteria" });
assert.match(await page.textContent("#toast"), /muove altri elementi/); assert.match(await props(), /Alzata °/);
// il punto centrale elenca la camma tra i collegamenti
await page.selectOption("#examples", "camma-gola");
const pin = await page.locator(".m-pin, .m-shaft").first().boundingBox(); await page.mouse.click(pin.x + pin.width / 2, pin.y + pin.height / 2);
assert.match(await props(), /Albero AL1 con moto.*Camma K1/);
await page.getByLabel("Apri: K1").click(); assert.match(await props(), /La gola guida il rullo/);
for (const id of ["camma-gola", "camme-coniugate", "camma-nervatura", "camma-lineare", "camma-lineare-cava", "camma-lineare-doppia"]) {
  await page.selectOption("#examples", id); assert.match(await status(), /1 GDL/);
  await page.click("#btn-sim"); await page.selectOption("#graph-q", "contact"); await page.waitForTimeout(200); await shot(id); await page.click("#btn-draw");
}
// raggio base bloccato: resta quello trascinando il cedente o il supporto, e per cambiarlo si toglie il blocco
for (const follower of ["Punteria", "Leva oscillante"]) {
  await menu("new"); await kind("roller"); await page.getByLabel("Cedente della camma nuova").selectOption({ label: follower }); await drag(await at(400, 500), await at(400, 380));
  await set("Raggio base", 40); await page.getByLabel("Blocca il raggio base").check();
  assert.equal((await draft()).cams[0].base, 40); assert.equal(await page.getByLabel("Raggio base", { exact: true }).count(), 0, "bloccato si legge soltanto");
  await shot(`bloccato-${follower === "Punteria" ? "punteria" : "leva"}`);
  const r = (await draft()).cams[0].roller, spot = (id) => page.evaluate((i) => { const d = JSON.parse(localStorage.getItem("motiontrack.draft")).doc, p = d.points.find((q) => q.id === d.cams[0][i]), m = document.querySelector("#viewport").getScreenCTM(); return [m.a * p.x + m.e, -m.d * p.y + m.f]; }, id);
  await page.keyboard.press("Escape");
  const Q = await spot("point"); await drag(Q, [Q[0], Q[1] - 45]);
  near(pitch(await draft()), 40 + r, 1e-5); assert.match(await page.textContent("#toast"), /bloccato a 40 mm/, follower);
  const Q2 = await spot("point"); await drag(Q2, [Q2[0] + 25, Q2[1]]); near(pitch(await draft()), 40 + r, 1e-5);
  const O = await spot("pivot"), was = (await draft()).points; await page.keyboard.press("Escape"); await drag(O, [O[0], O[1] + 30]);
  d = await draft(); near(pitch(d), 40 + r, 1e-5); assert.notDeepEqual(d.points.find((p) => p.id === d.cams[0].pivot), was.find((p) => p.id === d.cams[0].pivot), "il supporto si è spostato");
  assert.match(await status(), /1 GDL/); assert.equal(await page.locator("#issues .error").count(), 0, follower);
  const k = await page.locator(".m-disc").boundingBox(), on = [k.x + k.width * 0.25, k.y + k.height * 0.6];
  await page.mouse.click(...on, { button: "right" }); await shot("bloccato-menu"); await page.getByText("Blocca il raggio base").last().click();
  assert.equal((await draft()).cams[0].base, undefined); await page.keyboard.press("Escape"); await page.mouse.click(...on); await set("Raggio base", 42); near(pitch(await draft()), 42 + r, 1e-5);
}
assert.deepEqual(errors, []);
await browser.close();
console.log("camme: ok");
