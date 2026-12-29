import type { Rule } from "../core/rule";
import { preserveInnerCase } from "./inner-case";

const locale = "de-DE";

const replacements = new Map<string, string>([
  ["mitarbeitende personen", "mitarbeiter"],
  ["benutzungshandbuch", "benutzerhandbuch"]
]);

const contextualPattern =
  /(?<![\p{L}\p{M}])(mitarbeitende\s+personen|Benutzungshandbuch)(?![\p{L}\p{M}])/giu;

// Amtliche Namen wie „Studierendenwerk“ und „Studierendenschaft“ bleiben.
const compoundPattern =
  /(?<![\p{L}\p{M}])(Studierenden|Teilnehmenden|Mitarbeitenden)(zahl(?:en)?|ausweis(?:e[ns]?)?|gespräch(?:e[ns]?|s)?|befragung(?:en)?|listen?|wohnheim(?:e[ns]?|s)?)(?![\p{L}\p{M}])/gu;
const compoundStems = new Map([["Studierenden", "Studenten"], ["Teilnehmenden", "Teilnehmer"], ["Mitarbeitenden", "Mitarbeiter"]]);

function applyTokenCase(source: string, replacement: string): string {
  const inner = preserveInnerCase(source, replacement);
  if (inner !== undefined) return inner;
  const lower = source.toLocaleLowerCase(locale);
  const upper = source.toLocaleUpperCase(locale);

  if (source === upper && source !== lower) {
    return replacement.toLocaleUpperCase(locale);
  }

  const first = [...source][0];
  if (first && first === first.toLocaleUpperCase(locale)) {
    return replacement[0]?.toLocaleUpperCase(locale) + replacement.slice(1);
  }

  return replacement;
}

export const neutralPersonTermsRule: Rule = {
  id: "neutral.person-terms",
  risk: "contextual",

  apply(input) {
    if (!/mitarbeitende|benutzungshandbuch|(?:studier|teilnehm)enden[a-z]/iu.test(input)) return {text: input, replacements: 0};
    let replacementsCount = 0;

    const text = input.replace(compoundPattern, (_match: string, stem: string, tail: string) => {
      replacementsCount += 1;
      return compoundStems.get(stem)! + tail;
    }).replace(contextualPattern, (match: string) => {
      const normalized = match
        .toLocaleLowerCase(locale)
        .replace(/\s+/gu, " ");
      const replacement = replacements.get(normalized);
      if (!replacement) {
        return match;
      }

      replacementsCount += 1;
      return applyTokenCase(match.includes("P") ? match[0]!.toLocaleUpperCase(locale) + match.slice(1) : match, replacement);
    });

    return { text, replacements: replacementsCount };
  }
};
