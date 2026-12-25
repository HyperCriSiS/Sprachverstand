import type { Rule } from "../core/rule";
import { mapKnownPlural } from "./known-plural-separators";
import { mapMappedPlural } from "./mapped-plural-separators";

type GenderedStyle = "feminine" | "separator" | "binnen-i";

interface GenderedCandidate {
  readonly masculine: string;
  readonly style: GenderedStyle;
}

const locale = "de-DE";
const word = String.raw`[\p{L}\p{M}’'-]+(?:(?:[:*_/·•])innen)?`;
const doubleFormPattern = new RegExp(
  String.raw`(?<![\p{L}\p{M}])(${word})(\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+(?:(?:die|den|der)\s+)?|\s*[&/_]\s*(?:(?:die|den|der)\s+)?|,\s+)(${word})(?![\p{L}\p{M}])`,
  "giu"
);
const connector = String.raw`(?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+|\s*[&/]\s*|,\s+)`;
// `Liebe Kolleginnen, liebe Kollegen`: dasselbe Adjektiv vor beiden Formen.
const repeatedAdjectivePattern = new RegExp(
  String.raw`(?<![\p{L}\p{M}])((?:sehr\s+)?\p{L}[\p{L}\p{M}-]*en?\s+)([\p{L}\p{M}’'-]+)(${connector})\1([\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])`,
  "giu"
);
// `Kinderärztinnen und -ärzte`: Der zweiten Form fehlt der gemeinsame Anfang.
const trailingHyphenPattern =
  /(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}’'-]*)innen(?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+|\s*[&\/]\s*|,\s+)[-‐‑–](\p{Ll}[\p{L}\p{M}]+)(?![\p{L}\p{M}-])/gu;
// `Bürgerinnen- und Bürgerbeteiligung`, `Lehrer- und Lehrerinnenverband`.
const leadingHyphenPattern =
  /(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}’'-]*)[-‐‑](?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+|\s*[&\/]\s*)(\p{Lu}[\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])/gu;
const articleOrNumber = /^(?:die|den|sieben)\s/iu;
const salutationAdjective = /^(?:sehr\s+)?(?:liebe|geehrte|verehrte|werte)n?\s/iu;
// Nach einem Kommapaar muss die Aufzählung weitergehen oder enden. In
// `Es gewannen die Spielerinnen, Spieler verloren` beginnt ein neuer Satz.
const listContinues = /^(?:\s*(?:$|[.;:!?)\]“”"»…&\/\n])|,\s*(?:$|\p{Lu})|\s+(?:und|oder|sowie|bzw\.|beziehungsweise)\s)/u;
const markedForm = /[:*_\/·•]innen|\p{Ll}Innen/u;
const separatorPattern =
  /^([\p{L}\p{M}’'-]+)(?:[:*_/·•])innen$/iu;
const binnenIPattern = /^([\p{L}\p{M}’'-]+)Innen$/u;
const femininePattern = /^([\p{L}\p{M}’'-]+)innen$/iu;

function mapBase(base: string): string | undefined {
  return mapMappedPlural(base) ?? mapKnownPlural(base);
}

function parseGenderedCandidate(wordValue: string): GenderedCandidate | undefined {
  const separatorMatch = separatorPattern.exec(wordValue);
  if (separatorMatch?.[1]) {
    const masculine = mapBase(separatorMatch[1]);
    return masculine ? { masculine, style: "separator" } : undefined;
  }

  const binnenIMatch = binnenIPattern.exec(wordValue);
  if (binnenIMatch?.[1]) {
    const masculine = mapBase(binnenIMatch[1]);
    return masculine ? { masculine, style: "binnen-i" } : undefined;
  }

  const feminineMatch = femininePattern.exec(wordValue);
  if (feminineMatch?.[1]) {
    const masculine = mapBase(feminineMatch[1]);
    return masculine ? { masculine, style: "feminine" } : undefined;
  }

  return undefined;
}

function sameWord(left: string, right: string): boolean {
  return (
    left.toLocaleLowerCase(locale) === right.toLocaleLowerCase(locale)
  );
}

function toDativePlural(plural: string): string {
  const lowerPlural = plural.toLocaleLowerCase(locale);

  if (lowerPlural.endsWith("n") || lowerPlural.endsWith("s")) {
    return plural;
  }

  const upperPlural = plural.toLocaleUpperCase(locale);
  const ending = plural === upperPlural && plural !== lowerPlural ? "N" : "n";
  return plural + ending;
}

function matchesMasculineSurface(
  canonicalPlural: string,
  surface: string
): boolean {
  return (
    sameWord(canonicalPlural, surface) ||
    sameWord(toDativePlural(canonicalPlural), surface)
  );
}

function collapsePair(left: string, right: string): string | undefined {
  const normalizedLeft = left.toLocaleLowerCase(locale);
  const normalizedRight = right.toLocaleLowerCase(locale);

  if (
    (normalizedLeft === "bauern" && normalizedRight === "bäuerinnen") ||
    (normalizedRight === "bauern" && normalizedLeft === "bäuerinnen")
  ) {
    return normalizedLeft === "bauern" ? left : right;
  }

  const leftCandidate = parseGenderedCandidate(left);
  const rightCandidate = parseGenderedCandidate(right);

  if (
    leftCandidate &&
    !rightCandidate &&
    matchesMasculineSurface(leftCandidate.masculine, right)
  ) {
    return right;
  }

  if (
    rightCandidate &&
    !leftCandidate &&
    matchesMasculineSurface(rightCandidate.masculine, left)
  ) {
    return left;
  }

  if (
    leftCandidate &&
    rightCandidate &&
    leftCandidate.style !== rightCandidate.style &&
    sameWord(leftCandidate.masculine, rightCandidate.masculine)
  ) {
    return leftCandidate.masculine;
  }

  return undefined;
}

// Eine Anrede steht am Anfang, nach einem Satzzeichen oder großgeschrieben:
// `Meine liebe Schülerin und lieber Schüler` ist keine.
export function startsSalutation(source: string, offset: number): boolean {
  return /^\p{Lu}/u.test(source.slice(offset, offset + 2)) ||
    /(?:^|[\p{P}\p{S}]|(?:^|\P{L})hallo)\s*$/iu.test(source.slice(Math.max(0, offset - 12), offset));
}

// Passt ein Paar nicht, beginnt die Suche beim rechten Teil neu: In `Eltern
// und Schülerinnen und Schüler` ist er zugleich der linke Teil des Paars.
function collapseMatches(
  input: string,
  pattern: RegExp,
  rightLength: (match: RegExpExecArray) => number,
  build: (match: RegExpExecArray, following: string) => string | undefined
): {text: string; replacements: number} {
  let text = "";
  let cursor = 0;
  let replacements = 0;
  pattern.lastIndex = 0;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    const end = match.index + match[0].length;
    const replacement = build(match, input.slice(end, end + 20));
    if (replacement === undefined) {
      pattern.lastIndex = end - rightLength(match);
      continue;
    }
    text += input.slice(cursor, match.index) + replacement;
    cursor = end;
    replacements += 1;
  }
  return {text: text + input.slice(cursor), replacements};
}

function collapsePairs(input: string): {text: string; replacements: number} {
  return collapseMatches(input, doubleFormPattern, (match) => match[3]!.length, (match, following) => {
    // Ein Komma verbindet nur ausgeschriebene Formen; `Lehrern, Lehrer:innen
    // und Schüler:innen` ist eine Aufzählung, über deren Fall andere Regeln entscheiden.
    if (match[2]!.startsWith(",") &&
        (markedForm.test(match[1]! + " " + match[3]!) || !listContinues.test(following))) return undefined;
    return collapsePair(match[1]!, match[3]!);
  });
}

function collapseRepeatedAdjectives(input: string): {text: string; replacements: number} {
  return collapseMatches(input, repeatedAdjectivePattern,
    (match) => match[1]!.length + match[4]!.length,
    (match) => {
      const adjective = match[1]!;
      if (articleOrNumber.test(adjective)) return undefined;
      if (match[3]!.startsWith(",") &&
          !(salutationAdjective.test(adjective) && startsSalutation(input, match.index))) return undefined;
      const noun = collapsePair(match[2]!, match[4]!);
      return noun === undefined ? undefined : adjective + noun;
    });
}

// Der gemeinsame Anfang steht nur vorn: Gesucht ist die bekannte männliche
// Form, die auf den genannten Rest endet (`Nachwuchsathletinnen und -athleten`).
function completeTrailingForm(base: string, tail: string): string | undefined {
  for (let start = 0; start <= base.length - 3; start += 1) {
    const plural = mapBase(base.slice(start));
    if (plural === undefined) continue;
    const surface = [plural, toDativePlural(plural)].find((form) =>
      form.toLocaleLowerCase(locale).endsWith(tail) &&
      (start > 0 || form.length > tail.length));
    if (surface === undefined) continue;
    return start === 0
      ? surface
      : base.slice(0, start) + (base[start - 1] === "-" ? surface : surface.toLocaleLowerCase(locale));
  }
  return undefined;
}

function collapseLeadingForm(left: string, right: string): string | undefined {
  if (/innen$/u.test(left)) {
    const plural = mapBase(left.slice(0, -5));
    return plural !== undefined && right.length > plural.length + 2 && right.startsWith(plural)
      ? right
      : undefined;
  }
  const split = /^(\p{Lu}[\p{L}\p{M}’'-]*?)innen(\p{Ll}{3,})$/u.exec(right);
  // Junggesellen- und Junggesellinnenabschiede sind verschiedene Feiern.
  if (!split || /gesell$/u.test(split[1]!)) return undefined;
  return mapBase(split[1]!) === left ? left + split[2]! : undefined;
}

export const doubleFormsRule: Rule = {
  id: "plural.double-forms",
  risk: "safe",

  apply(input) {
    if (!/inn/iu.test(input)) return {text: input, replacements: 0};
    if (!/und|oder|sowie|beziehungsweise|bzw\.|[&\/_,]/iu.test(input)) {
      return {text: input, replacements: 0};
    }
    let replacements = 0;
    const count = (match: string, replacement: string | undefined): string => {
      if (replacement === undefined) return match;
      replacements += 1;
      return replacement;
    };

    const prepared = input
      .replace(trailingHyphenPattern, (match: string, base: string, tail: string) =>
        count(match, completeTrailingForm(base, tail)))
      .replace(leadingHyphenPattern, (match: string, left: string, right: string) =>
        count(match, collapseLeadingForm(left, right)));
    const adjectives = collapseRepeatedAdjectives(prepared);
    const result = collapsePairs(adjectives.text);
    return {
      text: result.text,
      replacements: replacements + adjectives.replacements + result.replacements
    };
  }
};
