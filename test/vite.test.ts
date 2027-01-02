import { describe, expect, it } from "vitest";
import { addGroundGuide, addLink, addPoint, addSlide, emptyDoc, parseDoc, setLoad } from "../src/model/doc";
import { computeCycle } from "../src/sim/cycle";
import { computeForces } from "../src/sim/forces";
import { fullScrew, type MScrew, readScrew, setKind, setSize, sizeOf } from "../src/model/screw";
import { checkScrews, enough, screwReport, screwRun, type ScrewRun } from "../src/sim/screw";

/** andata e ritorno di `h` mm con accelerazione costante `a`, e spinta che accelera `m` kg contro `f` N */
function swing(h: number, a: number, m: number, f: number, still = 0): ScrewRun {
  const T = 2 * Math.sqrt(h / a), N = 2000, out: ScrewRun = { t: [], pos: [], vel: [], acc: [], force: [] }, all = 2 * T + still;
  for (let i = 0; i <= N; i++) {
    const t = (all * i) / N, back = t > T, u = Math.min(back ? t - T : t, T), half = u < T / 2, s = half ? (a * u * u) / 2 : h - (a * (T - u) ** 2) / 2, v = half ? a * u : a * (T - u), w = back ? -1 : 1, acc = u >= T ? 0 : half ? a : -a;
    out.t.push(t); out.pos.push(back ? h - s : s); out.vel.push(w * v); out.acc.push(w * acc); out.force.push((m * w * acc) / 1000 + f);
  }
  return out;
}
/** a velocità costante `v` mm/s contro `F` N */
const steady = (v: number, F: number): ScrewRun => ({ t: [0, 1, 2], pos: [0, v, 2 * v], vel: [v, v, v], acc: [0, 0, 0], force: [F, F, F] });

describe("attuatore a vite", () => {
  it("giri, coppia e potenza di una vite a sfere", () => {
    // 100 mm/s con passo 5: 1200 g/min. 1000 N: 1000·5/(2π·0,9·1000) = 0,884 N·m, 111 W
    const r = screwReport({ kind: "ball", d: 20, p: 5 }, steady(100, 1000));
    expect(r.rpm).toBeCloseTo(1200, 6);
    expect(r.peak).toBeCloseTo(0.8842, 4);
    expect(r.rms).toBeCloseTo(r.peak, 9);
    expect(r.power).toBeCloseTo(1000 * 0.1 / 0.9, 6);
    expect(r.back).toBe(true);
    // il carico che spinge nel verso del moto si frena con una coppia più piccola
    const down = screwReport({ kind: "ball", d: 20, p: 5 }, steady(100, -1000));
    expect(down.torque[1]).toBeCloseTo(-0.7958 * (2 - 1 / 0.9), 4);
  });
  it("il rendimento delle viti trapezie è quello del catalogo ZIMM", () => {
    const eff = (d: number, p: number, starts = 1) => screwReport({ kind: "trap", d, p, starts }, steady(10, 100)).eff;
    expect(Math.abs(eff(16, 4) - 0.45)).toBeLessThan(0.01);
    expect(Math.abs(eff(160, 20) - 0.27)).toBeLessThan(0.01);
    expect(Math.abs(eff(16, 4, 2) - 0.62)).toBeLessThan(0.01);
    // a un principio non torna indietro da sola: per scendere spinge il motore
    const r = screwReport({ kind: "trap", d: 16, p: 4 }, steady(10, -100));
    expect(r.back).toBe(false);
    expect(r.torque[1]).toBeGreaterThan(0);
  });
  it("velocità critica e carico di punta sono quelli di MISUMI", () => {
    // Ø 15 con nocciolo 12,5, 790 mm, fisso e appoggio: 3024 g/min
    const r = screwReport({ kind: "ball", d: 15, p: 5, root: 12.5, span: 790, ends: "one" }, steady(1, 1));
    expect(Math.abs(r.critical / 3024 - 1)).toBeLessThan(0.01);
    // metà di 2·π²·E·I/ℓ²
    expect(r.buckle).toBeCloseTo((0.5 * 2 * Math.PI ** 2 * 206000 * Math.PI * 12.5 ** 4) / 64 / 790 ** 2, 6);
    const at = (ends: MScrew["ends"]) => screwReport({ kind: "ball", d: 15, p: 5, root: 12.5, span: 790, ends }, steady(1, 1));
    expect(at("both").buckle / at("plain").buckle).toBeCloseTo(4, 9);
    expect(at("plain").buckle / at("free").buckle).toBeCloseTo(4, 9);
  });
  it("durata con la media cubica della spinta", () => {
    // 10 kN, 1000 N per 1,5: (10000/1500)³ milioni di giri a 1200 g/min
    const r = screwReport({ kind: "ball", d: 20, p: 5, load: 10 }, steady(100, 1000));
    expect(r.life).toBeCloseTo(((10000 / 1500) ** 3 * 1e6) / (60 * 1200), 4);
    expect(screwReport({ kind: "ball", d: 20, p: 5 }, steady(100, 0)).life).toBe(Infinity);
    expect(screwReport({ kind: "ball", d: 21, p: 5 }, steady(100, 10)).life).toBeNull();
  });
  it("pressione e riscaldamento della chiocciola trapezia", () => {
    // Tr 16×4, chiocciola 24 mm: area π·14·24/2 = 527,8 mm²
    const r = screwReport({ kind: "trap", d: 16, p: 4, nut: 24 }, steady(20, 1000));
    expect(r.press).toBeCloseTo(1000 / 527.79, 4);
    expect(r.pv).toBeCloseTo((1000 / 527.79) * ((300 * Math.hypot(Math.PI * 14, 4)) / 1000), 3);
  });
  it("il riduttore divide la coppia e moltiplica i giri, e l'inerzia del motore conta", () => {
    const run = swing(100, 2000, 20, 0, 0.5), direct = screwReport({ kind: "ball", d: 16, p: 5 }, run), geared = screwReport({ kind: "ball", d: 16, p: 5, gear: "belt", ratio: 2, geff: 1 }, run);
    expect(geared.motor / direct.motor).toBeCloseTo(2, 9);
    expect(geared.peak / direct.peak).toBeCloseTo(0.5, 6);
    const heavy = screwReport({ kind: "ball", d: 16, p: 5, jm: 1 }, run), al = (2000 * 2 * Math.PI) / 5;
    expect(heavy.peak - direct.peak).toBeCloseTo(1e-4 * al, 6);
    expect(direct.hold).toBeCloseTo(0, 9);
    // con una vite senza fine poco efficiente il carico non torna indietro
    expect(screwReport({ kind: "ball", d: 16, p: 5, gear: "worm", geff: 0.45 }, run).back).toBe(false);
    expect(screwReport({ kind: "ball", d: 16, p: 5 }, run).back).toBe(true);
  });
  it("conserva l'energia: il lavoro del motore è quello del carrello più le perdite", () => {
    const run = swing(100, 2000, 20, 150), r = screwReport({ kind: "ball", d: 16, p: 5, eff: 1 }, run), turn = (2 * Math.PI) / 5;
    let motor = 0, cart = 0;
    for (let i = 1; i < run.t.length; i++) { const dt = run.t[i]! - run.t[i - 1]!; motor += r.torque[i]! * run.vel[i]! * turn * dt; cart += (run.force[i]! * run.vel[i]! * dt) / 1000; }
    expect(Math.abs(motor - cart)).toBeLessThan(0.05);
  });
  it("avvisa di quello che non basta e propone la taglia", () => {
    const run = steady(400, 500), s: MScrew = { kind: "ball", d: 12, p: 5, span: 900 }, r = screwReport(s, run);
    expect(r.faults).toEqual(["critical", "life"]);
    const i = enough(s, run)!, x = { ...s };
    setSize(x, i);
    expect(screwReport(x, run).faults).toEqual([]);
    if (i > 0) { const y = { ...s }; setSize(y, i - 1); expect(screwReport(y, run).faults.length).toBeGreaterThan(0); }
    expect(enough(x, run)).toBeNull();
    expect(screwReport({ ...x, rpm: 1000, tn: 0.1, tp: 0.1 }, run).faults).toEqual(["rpm", "tn", "tp"]);
  });
  it("nel meccanismo: un peso su una guida verticale, letto anche dal file", () => {
    const d = emptyDoc(), p = addPoint(d, 0, 0), q = addPoint(d, 0, 50);
    addLink(d, [p.id, q.id]);
    for (const x of [p, q]) addGroundGuide(d, x.id, 90);
    const s = addSlide(d, p.id);
    s.axis.law = [{ time: 1, to: 200, profile: "cycloidal" }, { time: 0.5, to: 200, profile: "const" }, { time: 1, to: 0, profile: "cycloidal" }, { time: 0.5, to: 0, profile: "const" }];
    s.axis.screw = { kind: "ball", d: 16, p: 5, tp: 0.1 };
    setLoad(d, p.id, { mass: 20 });
    const e = parseDoc(JSON.stringify(d));
    expect(e.slides[0]!.axis.screw).toEqual(s.axis.screw);
    const c = computeCycle(e)!, F = computeForces(e, c), run = screwRun(e, c, F, s.id)!, r = screwReport(s.axis.screw, run);
    // fermo regge 20 kg: 196,1 N · 5 / 2π per il rendimento inverso
    expect(r.hold).toBeCloseTo(((196.133 * 5) / (2 * Math.PI * 1000)) * (2 - 1 / 0.9), 4);
    // cicloidale: velocità di punta doppia della media, 400 mm/s
    expect(r.rpm).toBeCloseTo(4800, -1);
    const w = checkScrews(e, c, F);
    expect(w.some((x) => /Attuatore A1: la coppia arriva a .* di picco/.test(x.text) && x.ids[0] === p.id)).toBe(true);
  });
  it("taglie, cambio di tipo e file", () => {
    const s = setKind(undefined, "ball");
    expect([s.d, s.p, sizeOf(s)]).toEqual([16, 5, 1]);
    const t = setKind({ ...s, ends: "both", load: 9, tn: 1, eff: 0.8 }, "trap");
    expect(t).toEqual({ kind: "trap", d: 16, p: 4, ends: "both", tn: 1 });
    expect(fullScrew(t, 100)).toMatchObject({ lead: 4, mid: 14, root: 11.5, span: 170, mu: 0.11 });
    expect(readScrew({ ...t, starts: 2, left: true, gear: "worm", ratio: 20, geff: 3, mu: -1 })).toEqual({ ...t, starts: 2, left: true, gear: "worm", ratio: 20 });
    for (const bad of [null, {}, { kind: "ball", d: 0, p: 5 }, { kind: "trap", d: 10, p: 12 }, { kind: "x", d: 10, p: 2 }]) expect(readScrew(bad)).toBeUndefined();
  });
});
