/** Attuatore a vite: tipo e taglia in vista, il resto a richiesta. Lo stato e le funzioni del resto dell'app arrivano da `ctx`. */
import { el, parseNum, show } from "./shared";
import { fmt } from "../render";
import { hasLoads } from "../../sim/forces";
import { driverName, type MAxis } from "../../model/doc";
import { fullScrew, type MScrew, type ScrewEnds, screwFits, type ScrewKey, screwSizes, setKind, setSize, sizeOf } from "../../model/screw";
import { axisOf, enough, faultText, LIMITS, type ScrewFault, type ScrewReport, screwReport, type ScrewRun, screwRun } from "../../sim/screw";
import type { Ctx } from "./ctx";

export function screwPanels(ctx: Ctx) {
  /** viti con misure scritte a mano, anche se coincidono con una taglia */
  const own = new Set<string>();
  let facts = false, more = false;
  const size = (s: { d: number; p: number }) => `Ø ${show(s.d)}, passo ${show(s.p)}`;
  /** riquadro che si apre a richiesta e resta come l'hai lasciato */
  function fold(title: string, open: boolean, set: (v: boolean) => void, nodes: Node[]) {
    const box = el("details", { className: "fold", open }, el("summary", { textContent: title }), ...nodes);
    box.ontoggle = () => set(box.open);
    return box;
  }
  const runOf = (id: string): ScrewRun | null => (ctx.cycle ? screwRun(ctx.doc, ctx.cycle, ctx.forces(), id) : null);
  /** righe per i risultati: giri, coppia e potenza del motore */
  function screwRows(id: string): [string, string][] {
    const a = axisOf(ctx.doc, id), run = a?.screw && runOf(id);
    if (!a?.screw || !run) return [];
    const r = screwReport(a.screw, run, a.stroke), c = ctx.cycle!;
    return [["Giri del motore", `${fmt(r.motor, 0)} g/min ${ctx.when(ctx.doc, c, r.iRpm)}`], ["Coppia del motore", `${fmt(r.peak, 3)} N·m ${ctx.when(ctx.doc, c, r.iPeak)}`], ["Potenza del motore", `${fmt(r.power, 1)} W`]];
  }
  /** coppia del motore di una vite lungo il ciclo, per il grafico */
  const screwTorque = (id: string): number[] | null => { const a = axisOf(ctx.doc, id), run = a?.screw && runOf(id); return a?.screw && run ? screwReport(a.screw, run, a.stroke).torque : null; };

  function factRows(s: MScrew, r: ScrewReport): Node {
    const c = ctx.cycle!, has = (...f: ScrewFault[]) => f.some((x) => r.faults.includes(x)), at = (i: number) => ctx.when(ctx.doc, c, i);
    const top = Math.min(r.critical, r.dn === null ? Infinity : LIMITS.dn / s.d), part = (x: number, y: number) => (y > 0 ? ` · usato il ${fmt((100 * x) / y, 0)}%` : "");
    const rows: [string, string, boolean?][] = [
      ["Giri del motore", `${fmt(r.motor, 0)} g/min ${at(r.iRpm)}`, has("rpm")],
      ["Coppia di punta", `${fmt(r.peak, 3)} N·m ${at(r.iPeak)}`, has("tp")],
      ["Coppia efficace", `${fmt(r.rms, 3)} N·m`, has("tn")],
      ...(r.hold !== null ? [["Coppia da fermo", `${fmt(r.hold, 3)} N·m`]] as [string, string][] : []),
      ["Potenza del motore", `${fmt(r.power, 1)} W`],
      ["Rendimento", `${fmt(r.eff * 100, 0)}%`],
      ["Senza coppia", `${r.back ? "il carico la fa girare" : "resta ferma da sola"}`],
      ["Giri della vite", `${fmt(r.rpm, 0)} g/min · ${fmt(r.turns, 1)} giri per la corsa`],
      ["Giri ammessi", `${fmt(top, 0)} g/min${part(r.rpm, top)}`, has("critical", "dn")],
      ["Spinta ammessa", `${fmt(r.thrust, 0)} N${part(r.force, r.thrust)}`, has("buckle")],
      ...(r.press === null ? [["Durata della chiocciola", `${r.life === null ? "scrivi il carico dinamico" : r.life > 1e5 ? "oltre 100000 ore" : `${fmt(r.life, 0)} ore`}`, has("life")]] as [string, string, boolean][] : [
        ["Pressione sui filetti", `${fmt(r.press, 2)} N/mm²${part(r.press, LIMITS.press)}`, has("press")], ["Pressione per velocità", `${fmt(r.pv!, 0)}${part(r.pv!, LIMITS.pv)}`, has("pv")]] as [string, string, boolean][]),
      ["Inerzia della vite", `${fmt(r.js, 3)} kg·cm²`],
    ];
    return el("table", { className: "res" }, ...rows.map(([a, b, bad]) => el("tr", {}, el("td", { textContent: a }), el("td", { textContent: b, className: bad ? "warn" : "" }))));
  }

  /** dati dell'attuatore a vite nel pannello del corsoio o del cilindro */
  function screwFields(id: string, get: () => MAxis): Node[] {
    const a = get(), s = a.screw, out: Node[] = [ctx.choice("Tipo di attuatore", s?.kind ?? "", [["", "Generico"], ["ball", "A vite con sfere"], ["trap", "A vite trapezia"]], (v) => {
      own.delete(id);
      if (v === "ball" || v === "trap") get().screw = setKind(get().screw, v); else delete get().screw;
    })];
    if (!s) return out;
    const i = own.has(id) ? -1 : sizeOf(s), set = () => get().screw!;
    out.push(ctx.choice("Vite", String(i), [...screwSizes(s.kind).map(([d, p], j): [string, string] => [String(j), size({ d: d!, p: p! })]), ["-1", "Altre misure"]], (v) => {
      if (v === "-1") own.add(id); else { own.delete(id); setSize(set(), Number(v)); }
    }));
    if (i < 0) out.push(ctx.field("Diametro della vite", s.d, "mm", (n) => { set().d = n; delete set().root; }, (n) => n > (s.kind === "ball" ? s.p / 4 : s.p * 1.2)), ctx.field("Passo della vite", s.p, "mm", (n) => { set().p = n; }, (n) => n > 0 && n < (s.kind === "ball" ? s.d * 4 : s.d / 1.2)),
      ...(s.kind === "trap" ? [ctx.field("Principi", s.starts ?? 1, "", (n) => { if (n > 1) set().starts = n; else delete set().starts; }, (n) => Number.isInteger(n) && n >= 1 && n <= 12)] : []));
    const run = runOf(id), go = run ? Math.max(...run.pos) - Math.min(...run.pos) : 0, S = fullScrew(s, Math.max(a.stroke ?? 0, go)), lead = `Avanza ${show(S.lead)} mm a ogni giro`;
    if (!run) out.push(ctx.note(`${lead}. Giri e coppia si ricavano quando il ciclo si può calcolare.`));
    else {
      const r = screwReport(s, run, a.stroke), best = enough(s, run, a.stroke);
      out.push(ctx.note(`${lead}. Il motore gira fino a ${fmt(r.motor, 0)} g/min e dà fino a ${fmt(r.peak, 2)} N·m.${hasLoads(ctx.doc) ? "" : " Mancano pesi e forze: la coppia è solo quella per far girare la vite. Scrivi la massa nei Carichi."}`));
      if (r.faults.length) out.push(el("p", { className: "panel-note bad" }, `Non va bene: ${r.faults.map((f) => faultText(f, r, s)).join("; ")}.`, ...(best !== null ? [" ", ctx.button(`Usa ${size({ d: screwSizes(s.kind)[best]![0]!, p: screwSizes(s.kind)[best]![1]! })}`, () => ctx.edit(() => { own.delete(id); setSize(set(), best); }), "link")] : [])));
      out.push(fold("Dati ricavati", facts, (v) => { facts = v; }, [factRows(s, r)]));
    }
    /** campo facoltativo: vuoto, in grigio c'è il valore tipico o ricavato. `k` porta all'unità scritta */
    const opt = (label: string, key: ScrewKey, unit: string, typical: number | undefined, k = 1) => {
      const row = ctx.field(label, (s[key] ?? typical ?? 0) * k, unit, () => {}, (n) => screwFits(key, n / k), label), input = row.querySelector("input")!;
      if (s[key] === undefined) input.value = "";
      input.placeholder = typical === undefined ? "–" : show(typical * k);
      input.onchange = () => {
        const t = input.value.trim(), n = parseNum(t) / k;
        if (t && !(screwFits(key, n) && (key !== "root" || n < s.d))) { row.classList.add("invalid"); ctx.toast("Valore non valido"); return; }
        ctx.edit(() => { if (t) set()[key] = n; else delete set()[key]; });
      };
      return row;
    };
    out.push(fold("Altri dati", more, (v) => { more = v; }, [
      ctx.note("In grigio i valori ricavati o tipici: scrivi quelli del catalogo quando li hai."), ctx.h3("Vite"),
      ctx.choice("Supporti", S.ends, [["both", "Fissi ai due capi"], ["one", "Fisso e appoggio"], ["plain", "Due appoggi"], ["free", "Un capo libero"]], (v) => { if (v === "one") delete set().ends; else set().ends = v as ScrewEnds; }),
      opt("Distanza tra i supporti", "span", "mm", S.span), opt("Diametro di nocciolo", "root", "mm", S.root),
      ctx.choice("Verso dell'elica", s.left ? "left" : "right", [["right", "Destra"], ["left", "Sinistra"]], (v) => { if (v === "left") set().left = true; else delete set().left; }),
      ...(S.ball ? [opt("Rendimento della vite", "eff", "%", S.eff, 100), opt("Carico dinamico", "load", "kN", S.load)] : [opt("Attrito della vite", "mu", "", S.mu), opt("Lunghezza della chiocciola", "nut", "mm", S.nut)]),
      opt("Coppia a vuoto", "drag", "N·m", undefined),
      ctx.h3("Riduttore"), ctx.choice("Tra motore e vite", s.gear ?? "", [["", "Attacco diretto"], ["belt", "Cinghia o ingranaggi"], ["worm", "Riduttore a vite senza fine"]], (v) => { const x = set(); delete x.ratio; delete x.geff; if (v === "belt" || v === "worm") x.gear = v; else delete x.gear; }),
      ...(s.gear ? [opt("Rapporto di riduzione", "ratio", "", S.ratio), opt("Rendimento del riduttore", "geff", "%", S.geff, 100)] : []),
      ctx.h3("Motore"), opt("Giri massimi del motore", "rpm", "g/min", undefined), opt("Coppia nominale", "tn", "N·m", undefined), opt("Coppia di picco", "tp", "N·m", undefined), opt("Inerzia del motore", "jm", "kg·cm²", undefined),
      ctx.note(`Per avanzare la vite di ${driverName(ctx.doc, id)} gira in senso ${s.left ? "orario" : "antiorario"}, vista dal lato del motore.`),
    ]));
    return out;
  }

  return { screwFields, screwRows, screwTorque };
}
