// Prova dell'app installabile: manifest, memoria, uso senza rete, versione nuova. Uso: come editor.mjs
// Un piccolo server mette dist in /Motiontrack/, come GitHub Pages, accanto a una memoria finta di Pneutrack.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const dist = new URL("../../dist/", import.meta.url), TYPES = { js: "text/javascript", css: "text/css", html: "text/html", png: "image/png", webmanifest: "application/manifest+json" };
let release = "";
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/") { res.setHeader("Content-Type", "text/html"); res.end("<p>origine"); return; }
  const name = path.replace(/^\/Motiontrack\//, "") || "index.html";
  try {
    let body = readFileSync(new URL(name, dist));
    if (name === "sw.js" && release) body = Buffer.from(body.toString().replace('const VERSION = "', `const VERSION = "${release}`));
    res.setHeader("Content-Type", TYPES[name.split(".").pop()] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const origin = `http://127.0.0.1:${server.address().port}`, url = `${origin}/Motiontrack/`, shots = process.env.SHOTS;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 860 } });
const page = await context.newPage();
const errors = [];
// il sistema consegna i file dell'app installata con launchQueue: qui lo si imita
await page.addInitScript(() => Object.defineProperty(window, "launchQueue", { value: { setConsumer(f) { window.launch = f; } } }));
page.on("pageerror", (e) => errors.push(e.message));
const ready = () => page.waitForFunction(() => document.body.dataset.ready === "1");
const memories = () => page.evaluate(() => caches.keys());

await page.goto(origin);
await page.evaluate(() => caches.open("pneutrack-1.0.0-prova"));
await page.goto(url);
await ready();

// il browser legge il manifest senza errori e dà all'app un'identità propria
const cdp = await context.newCDPSession(page);
const m = await cdp.send("Page.getAppManifest");
assert.deepEqual(m.errors, [], "manifest corretto");
assert.equal(JSON.parse(m.data).name, "Motiontrack");
assert.equal(m.manifest.id, url, "identità distinta da quella di Pneutrack");
assert.deepEqual((await cdp.send("Page.getInstallabilityErrors")).installabilityErrors.filter((e) => e.errorId !== "in-incognito"), [], "installabile");

// il menu File offre l'installazione, con le istruzioni se il browser non la propone
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
await page.click("#file-menu summary");
await page.click("#btn-install");
await page.waitForSelector("#install-dialog:not([hidden])");
if (shots) await page.screenshot({ path: `${shots}/installa.png` });
await page.keyboard.press("Escape");
assert.equal(await page.isHidden("#install-dialog"), true);
assert.equal(await page.getAttribute("#file-menu", "open"), null, "il menu si chiude");

// novità: chiuse al primo avvio, si aprono dal numero di versione
const news = page.locator("#news-dialog"), VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
assert.ok(await news.isHidden(), "al primo avvio le novità restano chiuse");
assert.equal(await page.textContent("#app-version"), `v${VERSION}`);
await page.click("#app-version");
await page.locator("#news-body h3", { hasText: `Versione ${VERSION} (in uso)` }).waitFor();
assert.doesNotMatch(await page.textContent("#news-body"), /\*\*/);
if (shots) await page.screenshot({ path: `${shots}/novita.png` });
await page.keyboard.press("Escape");
assert.ok(await news.isHidden());

// senza rete si apre, simula e mostra il manuale
await context.setOffline(true);
await page.goto(`${url}?prova=1`);
await ready();
await page.click("#btn-sim");
await page.waitForSelector("#graph:not([hidden])");
await page.click("#btn-draw");
await page.click("#file-menu summary");
await page.click('#file-menu [data-act="manual"]');
await page.locator("#manual", { hasText: "Installare l'app" }).waitFor();
await page.keyboard.press("Escape");
await page.click("#app-version");
await page.locator("#news-body", { hasText: "(in uso)" }).waitFor();
await page.keyboard.press("Escape");
await context.setOffline(false);

// doppio clic su un file .motiontrack
const rod = page.getByLabel("Asta B–C");
await rod.fill("150"); await rod.press("Enter");
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")));
const file = JSON.stringify({ ...(await draft()).doc, name: "Dal file" });
await page.evaluate((text) => window.launch({ files: [{ getFile: async () => new File([text], "prova.motiontrack") }] }), file);
assert.equal(await page.textContent("#doc-name"), "Dal file");

// versione nuova: avviso, aggiornamento, stesso lavoro; la memoria di Pneutrack resta
const work = await draft();
release = "nuova-";
await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
await page.waitForSelector("#update-bar:not([hidden])", { timeout: 15000 });
if (shots) await page.screenshot({ path: `${shots}/aggiorna.png` });
await page.evaluate(() => localStorage.setItem("motiontrack.version", "0.0.1")); // le novità viste sono quelle di prima
await Promise.all([page.waitForEvent("load"), page.click("#update-now")]);
await ready();
await page.locator("#news-body", { hasText: "(in uso)" }).waitFor();
await page.keyboard.press("Escape");
await page.reload();
await ready();
assert.ok(await news.isHidden(), "dopo un aggiornamento le novità si aprono una volta sola");
assert.deepEqual(await draft(), work);
assert.equal(await page.getByLabel("Asta B–C").inputValue(), "150", "il lavoro aperto resta");
const keys = await memories();
assert.ok(keys.includes("pneutrack-1.0.0-prova"), "la memoria di Pneutrack resta");
assert.deepEqual(keys.filter((k) => k.startsWith("motiontrack-")).map((k) => k.startsWith("motiontrack-nuova-")), [true], "resta solo la versione nuova");

assert.deepEqual(errors, [], "errori JavaScript nella pagina");
await browser.close();
server.close();
console.log("app installabile: ok");
