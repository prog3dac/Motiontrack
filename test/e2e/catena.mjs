// Collegamenti e simboli: elenco degli alberi, catena del moto, scelta dell'albero per il motore, avvisi quando sparisce un centro, sigle.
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
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast");
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const click = async (x, y, o) => { await page.waitForTimeout(450); await page.mouse.click(...(await px(x, y)), o); };
const at = async (name) => { const p = (await draft()).points.find((q) => q.name === name); return [p.x, p.y]; };
const load = async (label) => { await page.locator("select").filter({ hasText: "Esempi" }).first().selectOption({ label }); await page.waitForTimeout(300); };
const rows = () => page.locator(".joints li span").allTextContents();

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// il pannello generale elenca gli alberi con la catena del moto; «Apri» porta all'elemento
await load("Riduttore a ingranaggi");
assert.deepEqual(await rows(), ["AL1 in A: asta A–B. M1 → AL1", "AL2 in C: asta C–D. M1 → AL1 → T1 (×−0,5) → AL2", "AL3 in E: asta E–F. M1 → AL1 → T1 (×−0,5) → AL2 → T2 (×−0,5) → AL3"]);
await page.getByLabel("Apri: albero AL2").click();
assert.match(await props(), /Albero AL2.*MotoM1 → AL1 → T1 \(×−0,5\) → AL2/);
assert.deepEqual(await rows(), ["Gira sul supporto C", "Porta asta C–D", "Porta una ruota di T1", "Porta una ruota di T2"]);
await shot("catena-albero");
await page.getByLabel("Apri: Porta asta C–D").click();
assert.match((await rows()).join("|"), /Albero AL2\. Moto: M1 → AL1 → T1 \(×−0,5\) → AL2\|Albero AL2 in ingranaggi T1, con A\|Albero AL2 in ingranaggi T2, con E/);
await page.getByLabel("Apri: ingranaggi T2").click();
assert.match(await props(), /Ingranaggi T2/);
await page.keyboard.press("Escape");

// le sigle si nascondono da «Mostra»
assert.ok(await page.locator(".m-tag").count() >= 6);
await page.locator("summary", { hasText: "Mostra" }).click();
await page.getByLabel("Sigle di motori, alberi ed elementi").click();
assert.equal(await page.locator(".m-tag").count(), 0);
await page.getByLabel("Sigle di motori, alberi ed elementi").click();
await page.keyboard.press("Escape");

// un rinvio dice di che trasmissione fa parte, e togliere un centro dice che cosa va via
await load("Trasmissione flessibile");
await click(...(await at("H")));
assert.match((await rows()).join("|"), /^Rullo folle di T1, Ø 24\|/);
await page.keyboard.press("Escape"); await click(...(await at("A")));
assert.match((await rows()).at(-1), /^A telaio \(toglie motore M1 e centro A di T1\)$/, "lo dice prima");
await shot("catena-perdite");
await page.keyboard.press("Delete");
assert.match(await page.textContent("#context-menu"), /Togliendo il supporto A vanno via anche: motore M1, centro A di T1/);
assert.equal((await draft()).motors.length > 0, true, "prima elenca, senza togliere");
await page.keyboard.press("Delete");
assert.match(await toast(), /Tolta la cerniera a telaio da A/);
assert.equal((await draft()).points.find((p) => p.name === "A")?.kind ?? "free", "free");
await page.keyboard.press("Control+z");
assert.equal((await draft()).motors.length > 0, true);

// una camma sul corpo di un'asta lo dice
const d = await draft(), cam = d.cams[0], body = d.links.find((l) => l.id === cam.link), mark = d.points.find((p) => body.points.includes(p.id) && p.id !== cam.pivot), far = { id: "p90", name: "Z", x: mark.x + 60, y: mark.y + 90, kind: "free", trace: false };
d.points.push(far); body.points.push("p90"); d.name = "Camma su asta";
await page.setInputFiles("#file-input", { name: "c.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(d)) });
await page.waitForFunction(() => /Camma su asta/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.locator(".joints li", { hasText: "AL2" }).locator("button").click();
await page.getByLabel(/^Apri: Porta /).first().click();
assert.match(await props(), /Nello stesso corpo c'è/);
assert.doesNotMatch(await props(), /gira da solo/);

// due aste folli sulla stessa cerniera: il motore chiede quale
const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false });
const two = { format: "motiontrack", version: 1, name: "Due folli", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 60, 40), P("p3", "C", -60, 40)], links: [{ id: "l1", name: "1", points: ["p1", "p2"] }, { id: "l2", name: "2", points: ["p1", "p3"] }], guides: [], slots: [], motors: [], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: false, variants: [] };
await page.setInputFiles("#file-input", { name: "f.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(two)) });
await page.waitForFunction(() => /Due folli/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("m"); await click(0, 0);
assert.equal((await draft()).motors.length, 0, "prima chiede");
assert.match(await page.textContent("#context-menu"), /Quale albero muove il motore in A\?.*AL1, con asta A–B.*AL2, con asta A–C/s);
await shot("catena-motore");
await page.locator("#context-menu button", { hasText: "AL2" }).click();
assert.deepEqual((await draft()).motors.map((m) => m.link), ["l2"]);
assert.deepEqual([await page.locator(".m-shaft").count(), await page.locator(".m-key").count(), await page.locator(".m-ring").count()], [1, 1, 1]);
await shot("catena-folle");

// una cinghia dal bilanciere prende il moto dal meccanismo: niente motore in più, e quello dell'albero mosso va via
const W = { a: [0, 0], b: [40, 0], c: [100, 80], d: [120, 0], e: [240, 0], f: [260, 0] };
const rock = { format: "motiontrack", version: 1, name: "Dal bilanciere", points: [P("p1", "A", ...W.a, "ground"), P("p2", "B", 0, 30), P("p3", "C", 100, 80), P("p4", "D", ...W.d, "ground"), P("p5", "E", ...W.e, "ground"), P("p6", "F", ...W.f)],
  links: [{ id: "l1", name: "1", points: ["p1", "p2"] }, { id: "l2", name: "2", points: ["p2", "p3"] }, { id: "l3", name: "3", points: ["p3", "p4"] }, { id: "l4", name: "4", points: ["p5", "p6"] }], guides: [], slots: [], cylinders: [], slides: [], motions: [], cams: [], variants: [], loads: [{ point: "p6", fx: 0, fy: -50, resist: 0, mass: 0 }], gravity: false,
  motors: [{ id: "m1", name: "M1", pivot: "p1", link: "l1", rpm: 60 }, { id: "m2", name: "M2", pivot: "p5", link: "l4", rpm: 30 }] };
await page.setInputFiles("#file-input", { name: "r.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(rock)) });
await page.waitForFunction(() => /Dal bilanciere/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.keyboard.press("b"); await click(...W.d); await click(...W.e);
assert.match(await toast(), /Trasmissione T1.*Tolto il motore M2/);
assert.deepEqual((await draft()).motors.map((m) => m.name), ["M1"]);
assert.match(await props(), /Il moto arriva dal meccanismo, attraverso AL2 in D\. Non serve un motore/);
assert.equal(await page.locator("#issues li.error, .issue.error").count(), 0);
await shot("catena-bilanciere");
await page.keyboard.press("Escape");
assert.match((await rows()).join("|"), /AL2 in D: asta C–D\. Lo muove il meccanismo\|AL3 in E: asta E–F\. Meccanismo → AL2 → T1 \(×1\) → AL3/);

await page.locator("#btn-sim").click(); await page.waitForTimeout(400);
assert.match(await props(), /Motore M1 in A.*Coppia massima.*Alberi in trasmissione.*Coppia su asta C–D.*Coppia su asta E–F1,000 N·m/s);
await shot("catena-simula");
await page.locator("#btn-draw").click();

// il movimento voluto sull'albero condotto ricava il motore a monte
await load("Riduttore a ingranaggi");
await page.getByLabel("Apri: albero AL3").click(); await page.getByLabel("Apri: Porta asta E–F").click();
await page.getByRole("button", { name: "Imponi movimento" }).click();
assert.equal((await draft()).motions[0].driver, (await draft()).motors.find((m) => !m.belt).id);
await page.keyboard.press("Escape"); await page.waitForTimeout(400);
await shot("catena-voluto");
assert.equal((await draft()).motors.length, 1, "restano solo i motori veri");

assert.deepEqual(errors, []);
await browser.close();
console.log("catena: ok");
