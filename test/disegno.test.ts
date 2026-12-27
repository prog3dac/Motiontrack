import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../src/examples";
import { pointOf } from "../src/model/doc";
import { defineAll, shapeOf } from "../src/sim/sketch";
import { drawMechanism } from "../src/ui/render";

describe("ordine di disegno", () => {
  it("le traiettorie stanno sopra a tutti gli elementi e alle scritte, sotto al solo punto che le percorre", () => {
    for (const x of EXAMPLES) {
      const d = x.build(), p = d.points.find((q) => q.kind !== "ground")!;
      d.links[0]!.sketch = defineAll(shapeOf(d, d.links[0]!.id)).sketch;
      d.loads.push({ point: p.id, fx: 10, fy: 0, resist: 0, mass: 1 });
      const svg = drawMechanism(d, (id) => pointOf(d, id)!, { k: 0.5, loads: true, locks: true, lengths: true, colors: new Map([[p.id, "red"]]),
        traces: [{ points: [{ x: 0, y: 0 }, { x: 9, y: 9 }], color: "gray", closed: false, dashed: true }, { points: [{ x: 0, y: 0 }, { x: 9, y: 9 }], color: "red", closed: false }], vectors: [{ at: p, v: { x: 50, y: 0 }, color: "red" }] });
      const above = svg.slice(svg.lastIndexOf('class="m-trace"'));
      expect([...above.matchAll(/class="([\w-]+)/g)].map((m) => m[1]), x.name).toEqual(["m-trace", "m-pin", "m-vec"]);
      expect(svg.match(/class="m-pin/g)).toHaveLength(drawMechanism(d, (id) => pointOf(d, id)!, { k: 0.5 }).match(/class="m-pin/g)!.length);
    }
  });
});
