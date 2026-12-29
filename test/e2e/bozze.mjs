// Lavoro al sicuro: sfondo, due schede, memoria piena, trascinamento. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), errors = [];
const fresh = () => browser.newContext({ viewport: { width: 1440, height: 860 } });
const ready = (p) => p.waitForFunction(() => document.body.dataset.ready === "1");
const tab = async (ctx) => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => errors.push(e.message)); await p.goto(url); await ready(p); return p; };
const menu = async (p, act) => { await p.click("#file-menu summary"); await p.click(`#file-menu [data-act="${act}"]`); };
const drafts = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("motiontrack.draft")).map((k) => JSON.parse(localStorage[k])));
const projects = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("motiontrack.project.")).map((k) => JSON.parse(localStorage[k]).doc));
const load = async (p, id) => { await p.selectOption("#examples", id); await p.waitForFunction((n) => document.querySelector("#doc-name").textContent.includes(n), { camma: "Camma", jansen: "Jansen", glifo: "Glifo", hoecken: "Hoecken" }[id]); };
const name = (p) => p.textContent("#doc-name");

const move = async (p) => { await p.keyboard.press("Control+a"); await p.keyboard.press("ArrowRight"); };

// --- lo sfondo resta dopo Salva e una ricarica ---
{
  const ctx = await fresh(), p = await tab(ctx);
  const b64 = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 50; c.getContext("2d").fillRect(0, 0, 50, 50); return c.toDataURL("image/png").split(",")[1]; });
  await p.setInputFiles("#image-input", { name: "a.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  await p.waitForSelector("#background image", { state: "attached" });
  for (let i = 0; i < 2; i++) {
    await menu(p, "save"); await p.reload(); await ready(p);
    assert.equal(await p.locator("#background image").count(), 1);
    assert.match((await projects(p))[0].background.image, /^data:/);
  }
  assert.equal((await projects(p)).length, 1);
  await ctx.close();
}

// --- due schede: ognuna tiene il suo lavoro ---
{
  const ctx = await fresh(), a = await tab(ctx);
  await load(a, "jansen");
  const b = await tab(ctx);
  assert.match(await b.textContent("#toast"), /aperto in un'altra scheda/);
  await load(b, "glifo"); await move(b);
  await a.reload(); await ready(a); assert.match(await name(a), /Jansen/);
  await b.reload(); await ready(b); assert.match(await name(b), /Glifo/);
  assert.equal((await drafts(a)).length, 2);
  // chiusa una scheda, la sua bozza si ritrova tra i progetti
  await b.close();
  await a.click("#file-menu summary"); await a.click('#file-menu [data-act="projects"]');
  await a.waitForSelector("#drafts-list li");
  assert.match(await a.textContent("#drafts-list"), /Glifo/);
  if (shots) await a.screenshot({ path: `${shots}/bozze.png` });
  await a.click("#drafts-list .project-open");
  assert.match(await name(a), /Glifo/);
  // lo stesso progetto salvato da due schede: il secondo salvataggio non cancella il primo
  await menu(a, "save");
  const c = await tab(ctx);
  await menu(c, "projects"); await c.click("#projects-list .project-open");
  await move(c); await menu(c, "save");
  await move(a); await menu(a, "save");
  assert.match(await a.textContent("#toast"), /salvato anche da un'altra scheda/);
  assert.equal((await projects(a)).length, 2);
  assert.match(await name(a), /copia/);
  await ctx.close();
  // riaperta l'app si ritrova l'ultimo lavoro
}
{
  const ctx = await fresh(), a = await tab(ctx);
  await load(a, "hoecken"); await a.close();
  const b = await tab(ctx);
  assert.match(await name(b), /Hoecken/);
  assert.equal((await drafts(b)).length, 1);
  await ctx.close();
}

// --- memoria piena: l'avviso resta finché le modifiche non sono al sicuro ---
{
  const ctx = await fresh(), p = await tab(ctx);
  await p.evaluate(() => { let s = "x".repeat(1 << 20); while (s.length) { try { localStorage.setItem(`pieno.${Math.random()}`, s); } catch { s = s.slice(0, s.length >> 1); } } });
  await load(p, "jansen");
  assert.equal(await p.isVisible("#draft-bar"), true);
  if (shots) await p.screenshot({ path: `${shots}/memoria-piena.png` });
  const [d] = await Promise.all([p.waitForEvent("download"), p.click("#draft-bar button")]);
  assert.match(d.suggestedFilename(), /\.motiontrack$/);
  await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pieno.")).forEach((k) => localStorage.removeItem(k)));
  await load(p, "camma");
  assert.equal(await p.isVisible("#draft-bar"), false);
  await ctx.close();
}

// --- trascinando il calcolo è a passi larghi, al rilascio torna completo ---
{
  const ctx = await fresh(), p = await tab(ctx);
  await load(p, "jansen");
  const pin = await p.locator(".m-pin").first().boundingBox(), x = pin.x + pin.width / 2, y = pin.y + pin.height / 2;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 6, y + 6, { steps: 6 }); await p.mouse.up();
  assert.match(await p.textContent("#status"), /GDL|Da completare|problem/);
  await p.keyboard.press("Control+z");
  assert.match(await p.textContent("#status"), /1 GDL/);
  await ctx.close();
}
assert.deepEqual(errors, []);
await browser.close();
console.log("bozze: ok");
