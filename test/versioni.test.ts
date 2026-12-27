import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VERSION, noteParts, parseChangelog } from "../src/ui/changelog";
import { CHANGELOG } from "../src/ui/changelogText";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const releases = parseChangelog(CHANGELOG);

describe("versioni dell'app", () => {
  it("package.json, package-lock.json, registro delle modifiche e manuale hanno la stessa versione", () => {
    const { version } = JSON.parse(read("package.json")), lock = JSON.parse(read("package-lock.json"));
    expect(APP_VERSION).toBe(version);
    expect([lock.version, lock.packages[""].version]).toEqual([version, version]);
    expect(releases[0]!.version).toBe(version);
    expect(read("docs/manuale/README.md")).toContain(`Aggiornato alla versione **${version}**`);
  });

  it("ogni versione del registro ha numero, data e note, dalla più recente e senza doppioni", () => {
    for (const r of releases) {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.date, r.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.notes.length, r.version).toBeGreaterThan(0);
    }
    const order = releases.map((r) => r.version.split(".").reduce((n, x) => n * 1000 + Number(x), 0));
    expect(order).toEqual([...new Set(order)].sort((a, b) => b - a));
  });

  it("legge versioni, date e note su più righe", () => {
    expect(parseChangelog("# T\n\nintro\n\n## 1.2.0 · 2026-01-02\n\n- uno\n  continua\n- due\n\n## 1.1.0 · 2026-01-01\n\n- zero\n")).toEqual([
      { version: "1.2.0", date: "2026-01-02", notes: ["uno continua", "due"] },
      { version: "1.1.0", date: "2026-01-01", notes: ["zero"] },
    ]);
  });

  it("nelle note grassetto e codice diventano elementi, senza asterischi", () => {
    expect(noteParts("**Uno.** Due `V1` <b>")).toEqual([
      { tag: "b", text: "Uno." }, { tag: null, text: " Due " }, { tag: "code", text: "V1" }, { tag: null, text: " <b>" }]);
    for (const r of releases) for (const n of r.notes) for (const p of noteParts(n)) if (p.tag !== "code") expect(p.text).not.toContain("**");
  });
});
