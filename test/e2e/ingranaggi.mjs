// Ingranaggi: strumento, montaggio su altri alberi, denti e modulo, corona, Fisso, trascinamento, Editor, tasto destro, copia.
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

// nel vuoto non nasce più un supporto
const ask = () => page.textContent("#ask-box"), answer = () => page.locator("#ask-box .primary").click();
await page.keyboard.press("i");
await click(60, 60);
assert.match(await toast(), /^Una ruota dentata sta su un albero.*mettilo prima con Supporto a telaio/);
// due clic, poi i dati delle ruote: prima di creare si legge l'interasse e chi si sposta
await click(0, 0); await click(120, 0);
assert.match(await ask(), /Interasse A–C 50 mm\. Si sposta C di 70,0 mm.*Va via il motore M2/);
await set("Modulo", "0"); assert.match(await ask(), /maggiore di zero/); assert.equal(await page.locator("#ask-box .primary").isDisabled(), true);
await page.keyboard.press("Escape");
assert.equal(await page.locator("#ask-box").count(), 0); assert.equal((await draft()).belts.length, 0);
await click(0, 0); await click(120, 0);
for (const [l, v] of [["Modulo", "5"], ["Denti in A", "24"], ["Denti in C", "24"]]) await page.getByLabel(l, { exact: true }).fill(v);
assert.match(await ask(), /Interasse A–C 120 mm\. Nessun supporto si sposta/);
await shot("ingranaggi-dati");
await answer();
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

// corona interna: i denti restano quelli, cambiano interasse e verso
await page.getByLabel("Dentatura in C", { exact: true }).selectOption("ring");
near((await pt("p3")).x, 30);
assert.equal((await draft()).belts[0].wheels[1].z, 48);
assert.deepEqual(await speeds(), { l1: 60, l2: 30 });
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

// modulo e denti insieme
await click(90 + 50, 0);
await page.getByRole("button", { name: "Cambia modulo e denti insieme…" }).click();
await page.locator("#ask-box").getByLabel("Denti in A", { exact: true }).fill("36"); await page.locator("#ask-box").getByLabel("Denti in C", { exact: true }).fill("36");
assert.match(await ask(), /Interasse A–C 90 mm\. Nessun supporto si sposta/);
await answer(); near((await pt("p3")).x, 90); assert.deepEqual(await speeds(), { l1: 60, l2: -60 });
await page.keyboard.press("Control+z");

// una terza ruota dal foglio, su un supporto che c'è già: ingrana con l'ultima
await page.keyboard.press("t"); await click(90, 90); await page.keyboard.press("Escape");
await click(90 + 50, 0); // bordo della ruota in C, oltre la manovella
assert.match(await props(), /Ingranaggi T1/);
await page.getByRole("button", { name: "Aggiungi una ruota" }).click();
await click(90, 90);
await page.locator("#ask-box").getByLabel("Denti in E", { exact: true }).fill("24");
assert.match(await ask(), /Interasse C–E 90 mm\. Nessun/);
await answer();
{ const d = await draft(); assert.equal(d.belts[0].wheels.length, 3); assert.match(await props(), /Centro E, folle/); assert.match(await props(), /si sposta prima il rinvio E/); }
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

// montata su un altro albero: quello resta dov'è, la ruota vicina va a contatto, e prima si legge di quanto
const far = { ...old, version: 2, name: "Altro albero", points: [P("p1", "AA", 0, 0, "ground"), P("p2", "AB", 75, 0, "ground"), { ...P("p3", "AAE", -200, 0, "ground"), locked: true }, P("p4", "F", -170, 0)], links: [{ ...L(1, "p3", "p4"), shaft: "h10" }],
  shafts: [{ id: "h1", name: "AL1", at: "p1" }, { id: "h5", name: "AL5", at: "p2" }, { id: "h10", name: "AL10", at: "p3" }], motors: [{ id: "m1", name: "M1", shaft: "h10", pivot: "p3", link: "l1", rpm: 60 }],
  belts: [{ id: "t1", name: "T1", module: 2, wheels: [{ point: "p1", shaft: "h1", d: 50, idle: true, z: 25 }, { point: "p2", shaft: "h5", d: 100, out: true, idle: true, z: 50 }] }] };
await page.setInputFiles("#file-input", { name: "altro.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(far)) });
await page.waitForFunction(() => /Altro albero/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("Escape"); await click(0, 25);
const on = page.getByLabel("Montata su, in AA", { exact: true });
assert.match(await on.textContent(), /AL1 in AA, folle.*AL10 in AAE, con/);
await on.selectOption("h10");
assert.match(await ask(), /Monta la ruota di T1 su AL10 in AAE.*Interasse AAE–AB 75 mm\. Si sposta AB di 200,0 mm/);
await page.getByRole("button", { name: "Annulla" }).last().click();
assert.equal(await on.inputValue(), "h1");
await on.selectOption("h10"); await answer();
{ const d = await draft(); assert.deepEqual(d.belts[0].wheels.map((w) => w.shaft), ["h10", "h5"]); near((await pt("p2")).x, -125); near((await pt("p3")).x, -200); assert.equal((await pt("p1")).kind, "ground"); assert.equal(d.shafts.length, 3); }
assert.deepEqual(await page.locator("#issues .error, #issues li.error").count(), 0);

// --- denti veri nel DXF, anche a metà del ciclo: le ruote si toccano senza entrare una nell'altra
await page.selectOption("#examples", "ingranaggi"); await page.click("#btn-sim"); await page.keyboard.press("Space");
await page.locator('#sim-bar input[type="range"]').first().evaluate((x) => { x.value = String(Number(x.max) * 0.137); x.dispatchEvent(new Event("input", { bubbles: true })); });
const [file] = await Promise.all([page.waitForEvent("download"), (async () => { await page.click("#file-menu summary"); await page.click('#file-menu [data-act="export-dxf"]'); })()]);
const { readFile } = await import("node:fs/promises"), dxf = await readFile(await file.path(), "utf8");
if (shots) await (await import("node:fs/promises")).writeFile(`${shots}/ingranaggi.dxf`, dxf);
const gears = [...dxf.matchAll(/POLYLINE\n8\nINGRANAGGI\n[^]*?SEQEND/g)].map(([t]) => [...t.matchAll(/VERTEX\n8\nINGRANAGGI\n10\n([-\d.]+)\n20\n([-\d.]+)/g)].map((v) => [Number(v[1]), Number(v[2])]));
assert.equal(gears.length, 4);
{
  const inside = (l, [x, y]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const edge = (l, [x, y]) => { let m = Infinity; for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], u = l[i][0] - ax, v = l[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - ax - t * u, y - ay - t * v)); } return m; };
  for (const [i, j] of [[0, 1], [2, 3]]) { assert.ok(Math.max(0, ...gears[i].filter((q) => inside(gears[j], q)).map((q) => edge(gears[j], q))) < 0.01); assert.ok(Math.min(...gears[i].map((q) => edge(gears[j], q))) < 0.01); }
}

assert.deepEqual(errors, []);
await browser.close();
console.log("ingranaggi: ok");
