import { describe, expect, it } from "vitest";
import { stepOf, stepped } from "../src/ui/steps";

const plain = { shiftKey: false, altKey: false }, shift = { shiftKey: true, altKey: false }, alt = { shiftKey: false, altKey: true };

describe("frecce nei campi dei valori", () => {
  it("il passo è 1 mm, 10 con Maiusc e 0,1 con Alt, senza rumore di calcolo", () => {
    expect(stepped(12.3, 1, plain)).toBe(13.3);
    expect(stepped(12.3, -1, shift)).toBe(2.3);
    expect(stepped(0.2, 1, alt)).toBe(0.3);
    expect(stepped(0.5, -1, plain)).toBe(-0.5);
  });
  it("i denti restano interi anche con Alt", () => {
    expect(stepped(20, 1, alt, 1, true)).toBe(21);
    expect(stepped(20, 1, shift, 1, true)).toBe(30);
  });
  it("secondi e kg vanno a decimi, il resto a unità", () => {
    expect(["mm", "°", "", "N", "g/min", "s", "kg"].map(stepOf)).toEqual([1, 1, 1, 1, 1, 0.1, 0.1]);
  });
});
