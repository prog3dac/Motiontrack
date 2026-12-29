// Prova dell'importazione DXF nello scheletro. Uso come editor.mjs. Il file di prova è scritto da ezdxf, non dall'app
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const file = fileURLToPath(new URL("./dati/biella.dxf", import.meta.url));
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const skeleton = () => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x === "motiontrack.draft"); return JSON.parse(localStorage.getItem(k)).doc.skeleton; });
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const click = async (x, y) => page.mouse.click(...await px(".el-canvas g", x, y));
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const side = (t) => page.locator(".el-side button", { hasText: t }).first().click();
const count = async () => Number((await page.textContent(".el-side")).match(/([\d.]+) geometri[ae]\. Fanno/)?.[1] ?? 0);
const load = async (press) => { const c = page.waitForEvent("filechooser"); await press(); await (await c).setFiles(file); await page.waitForSelector("dialog.dxf"); };
const ok = () => page.click("dialog.dxf footer .primary");

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');

// --- dalla sezione Scheletro: si apre l'ambiente e chiede il file ---
await page.click('[data-rail="skeleton"]');
await load(() => page.click("#palette >> text=Importa DXF"));
const box = () => page.textContent("dialog.dxf");
assert.match(await box(), /Importa biella\.dxf/);
assert.match(await box(), /CONTORNO.*FORI/s);
assert.match(await box(), /Non importati: .*quote \(1\)/);
assert.match(await box(), /testi \(1\)/); assert.match(await box(), /tratteggi \(1\)/);
const all = await page.textContent("dialog.dxf .dxf-size");
await shot("dxf-finestra");
// senza gli assi il disegno è più corto; in pollici è più grande
await page.locator("dialog.dxf .dxf-layers label", { hasText: "ASSI" }).click();
assert.match(await page.textContent("dialog.dxf .dxf-size"), /Dimensioni 190,0 × /);
assert.notEqual(all, await page.textContent("dialog.dxf .dxf-size"));
await page.locator("dialog.dxf select").first().selectOption("25.4");
assert.match(await page.textContent("dialog.dxf .dxf-size"), /Dimensioni 4826,0 × /);
await page.locator("dialog.dxf select").first().selectOption("1");
await page.click("dialog.dxf >> text=Nessuno");
assert.ok(await page.locator("dialog.dxf footer .primary").isDisabled());
await page.click("dialog.dxf >> text=Tutti");
await page.locator("dialog.dxf .dxf-layers label", { hasText: "ASSI" }).click();
await ok();
// 4 del contorno, curva, ellisse, 2 fori, 2 cerchi della vite
assert.equal(await count(), 10);
assert.equal(await page.textContent("#el-state"), "Solo riferimenti");
await shot("dxf-scheletro");

// --- si sceglie, non si trascina, si elimina, si annulla ---
await click(80, 15);
assert.match(await page.textContent(".el-side"), /linea importata/);
const [sx, sy] = await px(".el-canvas g", 80, 15);
await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + 40, sy + 40, { steps: 4 }); await page.mouse.up();
assert.match(await page.textContent(".el-toast"), /non si trascinano/);
await page.keyboard.press("Delete");
assert.equal(await count(), 9);
await page.keyboard.press("Control+z");
assert.equal(await count(), 10);

// --- una figura nuova si aggancia al centro del foro importato; una quota sull'importata viene spiegata ---
await tool("circle");
await click(160.6, 0.5); await click(160, 22);
const k0 = await page.evaluate(() => { const c = document.querySelector(".el-canvas circle.e-line"); return [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))]; });
assert.deepEqual(k0, [160, 0], "centro agganciato");
await tool("dim");
await click(80, -15);
assert.match(await page.textContent(".el-toast"), /non si quotano/);

// --- rendere quotabile: il lato diventa una linea dello scheletro ---
await tool("select");
await click(80, 15);
await side("Rendi quotabile");
assert.equal(await count(), 9);
assert.equal(await page.locator(".el-canvas path.e-line.solid").count(), 1);
assert.match(await page.textContent("#el-state"), /Mancano \d+ quote/);
await tool("dim"); await click(80, 15); await page.mouse.click(...await px(".el-canvas g", 80, 30));
const v = page.getByLabel("Valore della quota"); await v.fill("150"); await v.press("Enter");
// le altre restano ferme, le curve non si quotano
await tool("select"); await click(110, -50); await side("Rendi quotabile");
assert.match(await page.textContent(".el-toast"), /non si può quotare/);

// --- sposta tutte: il centro del foro di sinistra va in (20, 30) ---
await page.keyboard.press("Escape");
await side("Sposta");
await click(0.5, 0.5); await click(20, 30);
assert.equal(await count(), 9);
await side("Scegli tutte"); await side("Ruota di 90");
await page.keyboard.press("Control+z");
await page.click("#el-actions >> text=Fine");

// --- sul foglio ---
let k = await skeleton();
const holes = k.refs.filter((r) => r.a && r.a[2] === 8).map((r) => r.a.slice(0, 2));
assert.deepEqual(holes, [[20, 30], [180, 30]]);
assert.equal(k.refs.length, 9); assert.equal(k.circles.length, 1);
assert.equal(await page.locator("#imported path").count(), 1);
assert.match(await page.textContent("#palette"), /9 geometrie importate/);
const sheet = (x, y) => px("#viewport", x, y);
await page.click('[data-rail="draw"]');
await page.locator('[data-tool="link"]').first().click();
await page.mouse.move(...await sheet(21, 31)); await page.mouse.down(); await page.mouse.move(...await sheet(80, 31), { steps: 4 }); await page.mouse.move(...await sheet(179, 31), { steps: 4 }); await page.mouse.up();
const pts = await page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.points.map((p) => [p.x, p.y]));
assert.deepEqual(pts, [[20, 30], [180, 30]], "l'asta va da foro a foro");
await shot("dxf-foglio");
// ricarica: i riferimenti restano; nascosto lo scheletro, spariscono
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await page.locator("#imported path").count(), 1);
await page.click('[data-rail="skeleton"]');
await page.locator("#palette label", { hasText: "In primo piano" }).click();
assert.equal(await page.locator("#imported path").count(), 0); assert.equal(await page.locator("#viewport .m-skel-ref").count(), 1);
await page.locator("#palette label", { hasText: "Mostra sul foglio" }).click();
assert.equal(await page.locator(".m-skel-ref").count(), 0);

// --- Esc chiude la finestra e basta; un file sbagliato lo dice ---
await page.click("#palette >> text=Modifica scheletro");
await load(() => page.click("#element .el-load"));
await page.keyboard.press("Escape");
await page.waitForSelector("dialog", { state: "detached" }); assert.ok(await page.isVisible("#element"));
const c = page.waitForEvent("filechooser"); await page.click("#element .el-load");
await (await c).setFiles({ name: "pezzo.dwg.dxf", mimeType: "application/dxf", buffer: Buffer.from("AC1027\0\0\0\0") });
await page.waitForFunction(() => /DWG/.test(document.querySelector(".el-toast").textContent));

assert.deepEqual(errors, []);
await browser.close();
console.log("DXF: ok");
