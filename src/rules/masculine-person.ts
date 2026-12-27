import { mapKnownPlural, mapKnownSingular } from "./known-plural-separators";
import { mapMappedPlural, mapMappedSingular, type GrammaticalCase } from "./person-lexicon";
import { adjectiveBases } from "./substantivized-adjectives";

const locale = "de-DE";
const cases: readonly GrammaticalCase[] = ["nominative", "accusative", "dative", "genitive"];
const umlauts = new Map([["a", "ä"], ["o", "ö"], ["u", "ü"], ["A", "Ä"], ["O", "Ö"], ["U", "Ü"]]);
const lastVowel = /[aouAOU](?=[^aouAOU]*$)/u;
const loanwords = ["Präses", "Coach", "Guide", "Azubi", "Mentee", "Trainee", "Coachee", "Concierge", "Scout"];
const known = new Map<string, boolean>(loanwords.map((word) => [word, true]));

export function mapPersonSingular(base: string, grammaticalCase: GrammaticalCase): string | undefined {
  return mapMappedSingular(base, grammaticalCase) ?? mapKnownSingular(base, grammaticalCase);
}

// `Vermieter`, `Kollegen`, `Arztes`: eine männliche Personenbezeichnung aus
// dem Lexikon in irgendeinem Fall der Einzahl.
export function isMasculinePerson(word: string): boolean {
  const cached = known.get(word);
  if (cached !== undefined) return cached;
  const stems = [word, word.replace(/(?:en|es|e|n|s)$/u, ""), word.replace(/s$/u, "")];
  const bases = new Set(stems.flatMap((stem) =>
    [stem, stem.replace(lastVowel, (vowel) => umlauts.get(vowel)!)]));
  const result = [...bases].some((base) => base.length >= 3 &&
    cases.some((grammaticalCase) => mapPersonSingular(base, grammaticalCase) === word));
  if (known.size > 2000) {
    known.clear();
    for (const loanword of loanwords) known.set(loanword, true);
  }
  known.set(word, result);
  return result;
}

// `Täterin`, `Ärztin`: die männliche Form im gewünschten Fall.
export function masculineOfFeminine(word: string, grammaticalCase: GrammaticalCase): string | undefined {
  const stem = /^(.{3,})in$/u.exec(word)?.[1];
  return stem !== undefined && (mapMappedPlural(stem) ?? mapKnownPlural(stem)) !== undefined
    ? mapPersonSingular(stem, grammaticalCase)
    : undefined;
}

// `Vorsitzende`, `Erziehungsberechtigten`: substantivierte Adjektive und
// Partizipien für Personen. `Gründe` oder `Abende` sind keine.
const nominalized = new RegExp(String.raw`(?:${[
  ...adjectiveBases, "berechtigte", "verpflichtete", "pflichtige", "befugte", "suchende", "tätige",
  "treibende", "leidende", "beschenkte", "begünstigte", "verurteilte", "betreute", "anrufende",
  "angerufene", "meldende", "lernende", "studierende", "mitarbeitende", "teilnehmende", "lehrende",
  "forschende", "nutzende", "dozierende", "pflegende", "sterbende", "bewerbende", "antragstellende",
  "liebste", "geimpfte", "genesene", "fahrende", "ersthelfende", "beziehende", "absolvierende"
].join("|")})n?$`, "u");

export function isNominalizedPerson(word: string): boolean {
  return nominalized.test(word.toLocaleLowerCase(locale));
}
