/**
 * Chi si collega con chi: un collegamento non ammesso si rifiuta dicendo prima che cosa si è scelto, poi dove va l'elemento.
 * Le stesse regole sono nel manuale, in «Chi si collega con chi».
 */
import { guideOf, linkOf, linksAt, type MechDoc, pointOf } from "./doc";

const SUPPORT = "scegli un supporto o un elemento che gira attorno a uno", FIRST = "Se non c'è, mettilo prima con Supporto a telaio (T)";
const RULES = {
  motor: `Un motore sta su un albero: ${SUPPORT}`,
  pulley: `Una puleggia sta su un albero: ${SUPPORT}. ${FIRST}`,
  gear: `Una ruota dentata sta su un albero: ${SUPPORT}. ${FIRST}`,
  cam: "Una camma a disco sta su un albero: parti da un supporto o da un posto vuoto",
  plate: "Una camma lineare sta su un corsoio a guida fissa: parti da lì o da un posto vuoto",
  torsion: "Una molla di torsione sta su una cerniera attorno a cui gira almeno un elemento",
  slide: "Un attuatore lineare muove un corsoio a guida fissa. Per il resto trascina tra due punti",
};
export type Rule = keyof typeof RULES;

/** che cos'è il punto o l'elemento scelto, in una frase */
export function whatIs(d: MechDoc, id: string): string {
  const p = pointOf(d, id), l = linkOf(d, id);
  if (p) {
    const on = guideOf(d, id)?.on.type;
    return `${p.name} è ${p.kind === "ground" ? "un supporto" : on === "ground" ? "un corsoio a guida fissa" : on === "link" ? "un corsoio su un'asta" : on === "slot" ? "un perno in un'asola" : linksAt(d, id).length > 1 ? "una cerniera mobile" : "un punto mobile"}`;
  }
  const fixed = l ? l.points.filter((x) => pointOf(d, x)?.kind === "ground").length : 0;
  return fixed > 1 ? "Questo elemento ha due supporti, quindi è fermo" : "Questo elemento non gira attorno a un supporto";
}
/** messaggio di rifiuto; senza `id` si è scelto un posto vuoto e basta la regola */
export const refuse = (d: MechDoc, rule: Rule, id?: string): string => `${id ? `${whatIs(d, id)}. ` : ""}${RULES[rule]}`;
