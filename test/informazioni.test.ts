import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type AskKind, infoFor, optionInfo, RULE_INFO } from "../src/ui/infos";
import { QUANTITIES } from "../src/ui/graph";

const read = (name: string) => readFileSync(new URL(`../src/ui/${name}`, import.meta.url), "utf8");
/** i pannelli stanno in app.ts e nelle sue parti, dove le funzioni comuni passano da `ctx` */
const parts = readdirSync(new URL("../src/ui/parts", import.meta.url)).map((f) => read(`parts/${f}`));
const app = [read("app.ts"), ...parts].join("\n").replaceAll("ctx.", ""), editor = read("element.ts");
/** nomi scritti nel codice, con un nome qualsiasi al posto di quelli che si compongono */
const labels = (re: RegExp, src = app) => [...new Set([...src.matchAll(re)].map((m) => (m[1] ?? m[2])!.replace(/\$\{\w+(?:\.\w+)? \? "([^"]*)"[^}]*\}/g, "$1").replace(/\$\{name\}/g, "A–B").replace(/\$\{[^}]*\}/g, "C")))];
const TEXT = String.raw`(?:"([^"]+)"|\x60([^\x60]+)\x60)`;
/** pannelli in cui lo stesso nome vuol dire cose diverse */
const PANELS = ["properties Punto A", "properties Asta A–B", "properties Cilindro A–B", "properties Camma K1", "properties Meccanismo", "palette Immagine di sfondo"];
const known = (kind: AskKind, label: string) => PANELS.some((panel) => ["mm", "°", "g/min", "mm/s", "m/s²", "N"].some((unit) => infoFor({ kind, label, unit, panel, section: "Camma K1" })));

describe("informazioni al passaggio del mouse", () => {
  it("ogni campo, scelta, casella e valore dei pannelli ha la sua spiegazione", () => {
    const found: [AskKind, string[]][] = [
      ["field", [...labels(new RegExp(String.raw`\b(?:field|textField|time|opt)\(${TEXT}`, "g")), ...labels(new RegExp(String.raw`\bfield\(${TEXT}`, "g"), editor), ...labels(new RegExp(String.raw`\bcell\([^,]+, ${TEXT}`, "g"))]],
      ["field", labels(/: \["([^"]+)", "(?:mm|mm\/s|m\/s²|N)"\]/g)],
      ["choice", labels(new RegExp(String.raw`\bchoice\(${TEXT}`, "g"))],
      ["check", labels(new RegExp(String.raw`\bcheck\(${TEXT}`, "g"))],
      ["value", labels(/\["([^"]+)", (?:`|deg\(|String\(|turnText|fam\b|linkTitle|pins|liftText|press\b|isLoose|isDriving)/g).filter((l) => !/^[a-z]/.test(l))],
    ];
    for (const [kind, list] of found) {
      expect(list.length, kind).toBeGreaterThan(3);
      expect(list.filter((l) => !known(kind, l)), kind).toEqual([]);
    }
  });

  it("lo stesso nome ha la spiegazione del suo pannello", () => {
    const get = (panel: string, label: string, unit = "mm", kind: AskKind = "field", section = "") => infoFor({ kind, label, unit, panel, section });
    expect(get("palette Immagine di sfondo", "Larghezza")).toMatch(/immagine/);
    expect(get("properties Asola S1", "Larghezza")).toMatch(/asola/);
    expect(get("properties Asta A–B", "Corsa", "°")).toMatch(/Angolo/);
    expect(get("properties Asta A–B", "Inizio lungo A–B")).toMatch(/asola/);
    expect(get("properties Corpo A–B–C", "C lungo A–B")).toMatch(/punto/);
    expect(get("properties Attuatore A–B", "Velocità", "mm/s")).toMatch(/catalogo/);
    expect(get("properties Asta A–B", "Velocità", "g/min")).toMatch(/motore/);
    expect(get("properties Camma K1", "Tipo", "", "choice")).toMatch(/camma/);
    expect(get("properties Cilindro A–B", "Tipo", "", "choice")).toMatch(/attacchi/);
    expect(get("properties Risultati", "Asta A–B", "", "value", "Oscillazione delle aste")).toMatch(/oscillazione/);
    expect(get("properties Risultati", "Spinta massima", "", "value", "Camma K1")).toMatch(/cedente/);
    expect(get("properties Risultati", "Spinta massima", "", "value", "Cilindro C1")).not.toMatch(/cedente/);
    expect(get("properties Camma K1", "Angolo di pressione", "", "value")).toMatch(/30°/);
    expect(get("properties Asta A–B", "Angolo di asta C–D", "°")).toMatch(/albero/);
    expect(get("properties X", "Un nome mai visto")).toBeNull();
  });

  it("ogni voce fissa degli elenchi, grandezza del grafico e vincolo dell'Editor è spiegata", () => {
    const names = ["Cicloidale (dolce)", "Polinomiale 3-4-5", "Armonica", "Trapezia", "Trapezia modificata", "Seno modificato", "Velocità costante", "Rullo", "Rullo in gola", "A nervatura", "Coniugate", "Rullino singolo", "Rullino in cava", "Doppio rullino", "Rotazione continua", "Avanti e indietro", "A posizioni", ...QUANTITIES.map((q) => `${q.name} [${q.unit}]`)];
    expect(names.filter((n) => !optionInfo(n))).toEqual([]);
    // la velocità del grafico non è quella di una legge di moto, e viceversa
    expect(optionInfo("Velocità [m/s]")).toMatch(/punti/);
    expect(optionInfo("Velocità costante")).toMatch(/colpo/);
    const rules = [...editor.matchAll(/\{ type: "(\w+)", name: "[^"]+", mark:/g)].map((m) => m[1]!);
    expect(rules.length).toBeGreaterThan(9);
    expect(rules.filter((r) => !RULE_INFO[r])).toEqual([]);
  });
});
