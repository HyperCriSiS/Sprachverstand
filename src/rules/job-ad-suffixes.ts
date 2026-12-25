import type { Rule } from "../core/rule";

const suffixPattern =
  /\s*\((?:m\s*\/\s*w\s*\/\s*d|w\s*\/\s*m\s*\/\s*d|m\s*\/\s*f\s*\/\s*d|f\s*\/\s*m\s*\/\s*d|m\s*\/\s*w\s*\/\s*x|w\s*\/\s*m\s*\/\s*x)\)/giu;

// Seltenere Schreibweisen gelten nur mit Leerzeichen nach einem
// großgeschriebenen Wort: `f(m, w, d)` und `backup [d|w|m]` bleiben stehen.
const bracketPattern = /\s+(?:\(([^()[\]]{2,14})\)|\[([^()[\]]{2,14})\])(?!\()/gu;
const precedingTitle = /(?:\p{Lu}[\p{L}\p{M}\p{N}:*\/-]*|\))$/u;
const abbreviations = /^[mwfdx]([\/|,])[mwfdx](?:\1[mwfdx]){1,2}$/iu;

function isGenderSuffix(content: string, input: string): boolean {
  if (/^all\s+genders?$/iu.test(content)) return true;
  // Nur klein: `(GN)` ist meist eine andere Abkürzung. Neben `(gl)` oder
  // `(de)` ist `(gn)` ein Sprachkürzel.
  if (/^gn\*?$/u.test(content)) return !/\((?!gn\))\p{Ll}{2}\)/u.test(input);
  const compact = content.replace(/\s/gu, "").toLowerCase();
  if (!abbreviations.test(compact)) return false;
  const letters = compact.replace(/[^a-z]/gu, "");
  // `(d/w/m)` steht auch für Tag, Woche und Monat.
  if (letters === "dwm" && /Tag|Woche|Monat|Zeitraum/u.test(input)) return false;
  return new Set(letters).size === letters.length &&
    /m/u.test(letters) && /[wf]/u.test(letters) && /[dx]/u.test(letters);
}

export const jobAdSuffixesRule: Rule = {
  id: "job-ad.gender-suffixes",
  risk: "contextual",

  apply(input) {
    if (!/[([]/u.test(input)) return {text: input, replacements: 0};
    let replacements = 0;
    const text = input.replace(suffixPattern, () => {
      replacements += 1;
      return "";
    }).replace(bracketPattern, (match: string, round: string | undefined, square: string | undefined,
      offset: number, source: string) => {
      if (!isGenderSuffix(round ?? square!, input) ||
          !precedingTitle.test(source.slice(Math.max(0, offset - 60), offset))) return match;
      replacements += 1;
      return "";
    });
    return { text, replacements };
  }
};
