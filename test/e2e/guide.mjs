// Prova delle guide mentre si spostano e si uniscono gli elementi. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const at = async (name) => { const p = (await draft()).points.find((q) => q.name === name); return px(p.x, p.y); };
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };
/** lunghezza sullo schermo delle guide a telaio; il segno di terreno delle cerniere è lungo 28 */
const rails = () => page.evaluate(() => [...document.querySelectorAll("#viewport > g > .m-thin")].map((e) => { const r = e.getBoundingClientRect(); return Math.max(r.width, r.height); }).filter((w) => w > 30));

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella");
const [full] = await rails();
assert.ok(full > 150, `guida lunga quanto la corsa: ${full}`);

// un'asta sciolta: il meccanismo non è più calcolabile, la guida resta
const A = await at("A");
await page.keyboard.press("a");
await drag([A[0] + 60, A[1] + 140], [A[0] + 180, A[1] + 140]);
await page.keyboard.press("v");
assert.ok(Math.abs((await rails())[0] - full) < 2, "la guida non si accorcia");
await shot("guida-senza-ciclo");

// A sopra un punto dell'asta sciolta: si uniscono e la guida c'è ancora
const names = (await draft()).points.map((p) => p.name);
await drag(A, await at(names[3]));
let d = await draft();
assert.equal(d.points.length, names.length - 1, "due punti uniti");
assert.equal(d.guides.length, 1, "la guida resta");
assert.equal((await rails()).length, 1, "la guida resta nel disegno");
await shot("guida-unione");

// il corsoio sopra la cerniera a telaio: non si unisce
await drag(await at("C"), await at(names[3]));
d = await draft();
assert.equal(d.guides.length, 1, "il corsoio tiene la guida");
assert.equal(d.points.length, names.length - 1);

// il corsoio lungo un'asta resta sulla sua guida quando l'asta si sposta
await page.selectOption("#examples", "glifo");
const D = await at("D");
await drag(D, [D[0] - 60, D[1] + 20]);
d = await draft();
const g = d.guides.find((x) => x.on.type === "link"), [p, a, b] = [g.point, g.on.a, g.on.b].map((id) => d.points.find((q) => q.id === id));
assert.ok(Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y) < 1e-3, "corsoio sulla retta dell'asta");
await shot("guida-glifo");

assert.deepEqual(errors, []);
await browser.close();
console.log("guide: ok");
