import { lazyPattern } from "../core/lazy-pattern";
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
  String.raw`(?<![\p{L}\p{M}])(${word})(\s+(?:und|oder|und\/oder|sowie|beziehungsweise|bzw\.?|resp\.|u\.?|wie|und\s+auch|wie\s+auch)\s+(?:(?:die|den|der)\s+)?|[:*](?=\p{Lu})|\s*[&/_+]\s*(?:(?:die|den|der)\s+)?|,\s+)(${word})(?![\p{L}\p{M}])`,
  "giu"
);
const connector = String.raw`(?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.?|u\.?)\s+|\s*[&/+]\s*|,\s*|!?\s+)`;
// `Liebe Kolleginnen, liebe Kollegen`: dasselbe Adjektiv vor beiden Formen.
const repeatedAdjectivePattern = new RegExp(
  String.raw`(?<![\p{L}\p{M}])((?:sehr\s+)?\p{L}[\p{L}\p{M}-]*e[nr]?\s+)([\p{L}\p{M}’'-]+)(${connector})\1([\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])`,
  "giu"
);
// `Gesundheits- und Krankenpflegerinnen bzw. Gesundheits- und Krankenpfleger`,
// `Bad Musterstädterinnen und Bad Musterstädter`: derselbe Vorsatz vor beiden Formen.
const repeatedPrefixPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}.)-])((?:St\.\s?|Dipl\.[-\s]\s?|\([\p{L}-]+\)\s?|\p{L}*\d+-|\p{Lu}[\p{L}\p{M}-]*(?:-\/\p{Lu}+-|-\s+(?:und|oder|bzw\.)\s+|\s+)))([\p{L}\p{M}’'-]+)(?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+|\s*[&\/]\s*)\1([\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])`, "gu");
const numberWord = /^(?:zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|die|den|der|wc|toilette|dusche|umkleide|team)\s/iu;
// `Fußballer (und Fußballerinnen)`, `Juristinnen (und Juristen)`
const parenthesizedPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]+)\s+\((?:(?:und|oder|bzw\.)\s+(?:auch\s+)?)?([\p{L}\p{M}’'-]+)\)`, "gu");
// `Kolleginnen* und Kollegen*`: Der erste Stern gehört zum wegfallenden Wort.
const repeatedStarPattern = lazyPattern(String.raw`(innen|\p{Ll}[ens])\*(?=(?:\s+(?:und|oder)\s+|\s*\/\s*)[\p{L}\p{M}-]+\*(?!\p{L}))`, "gu");
// `eine unserer Mitarbeiterinnen oder einer unserer Mitarbeiter`
const oneOfPattern =
  lazyPattern(String.raw`(?<!\p{L})([Ee]ine[mnr]?)(\s+(?:der|unserer|meiner|deiner|ihrer|Ihrer|seiner|eurer|dieser)\s+)([\p{L}\p{M}-]+)(?:\s+(?:oder|bzw\.|beziehungsweise)\s+|\s*\/\s*)(eine[mnr]?)\2([\p{L}\p{M}-]+)(?![\p{L}\p{M}])`, "gu");
// `Kinderärztinnen und -ärzte`: Der zweiten Form fehlt der gemeinsame Anfang.
const trailingHyphenPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}’'-]*)innen-?(?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.|u\.)\s+|\s*[&\/+]\s*|,\s+)[-‐‑–](\p{L}[\p{L}\p{M}]+)(?![\p{L}\p{M}-])`, "gu");
// `Förderlehrer und -lehrerinnen`
const trailingFemininePattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}’'-]*)(?:,?\s+(?:und|oder|sowie|beziehungsweise|bzw\.)\s+|\s*[&\/]\s*|,\s+)[-‐‑–](\p{L}[\p{L}\p{M}]{3,})innen(?![\p{L}\p{M}-])`, "gu");
// `Bürgerinnen- und Bürgerbeteiligung`, `Lehrer- und Lehrerinnenverband`.
const leadingHyphenPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}’'-]*)[-‐‑](?:\s+(?:und|oder|sowie|beziehungsweise|bzw\.?)\s+|\s*[&\/]\s*)(\p{Lu}[\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])`, "gu");
const articleOrNumber = /^(?:die|den|der|vier|sieben)\s/iu;
const salutationAdjective = /^(?:sehr\s+)?(?:liebe|geehrte|verehrte|werte)n?\s/iu;
// Nach einem Kommapaar muss die Aufzählung weitergehen oder enden. In
// `Es gewannen die Spielerinnen, Spieler verloren` beginnt ein neuer Satz.
const listContinues = /^(?:\s*(?:$|[.;:!?)\]“”"»…&\/\n])|,\s*(?:$|\p{Lu})|\s+(?:und|oder|sowie|bzw\.|beziehungsweise)\s)/u;
const markedForm = /[:*_\/·•]innen|\p{Ll}Innen/u;
const separatorPattern =
  /^([\p{L}\p{M}’'-]+)(?:[:*_/·•])innen$/iu;
const binnenIPattern = lazyPattern(String.raw`^([\p{L}\p{M}’'-]+)Innen$`, "u");
const femininePattern = /^([\p{L}\p{M}’'-]+)innen$/iu;

function mapBase(source: string): string | undefined {
  const base = source.normalize("NFC");
  return mapMappedPlural(base) ?? mapKnownPlural(base);
}

function parseGenderedCandidate(wordValue: string): GenderedCandidate | undefined {
  const separatorMatch = separatorPattern.exec(wordValue);
  if (separatorMatch?.[1]) {
    const masculine = mapBase(separatorMatch[1]);
    return masculine ? { masculine, style: "separator" } : undefined;
  }

  const binnenIMatch = binnenIPattern().exec(wordValue);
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
    left.normalize("NFC").toLocaleLowerCase(locale) === right.normalize("NFC").toLocaleLowerCase(locale)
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

  // `COVID-19-Patientinnen und Patienten`: Der Anfang bleibt vor dem Strich.
  if (/^-\p{L}.*innen$/u.test(left) && !right.startsWith("-")) {
    const joined = collapsePair(left.slice(1), right);
    return joined === undefined ? undefined : `-${joined}`;
  }

  if (
    leftCandidate &&
    rightCandidate &&
    leftCandidate.style !== rightCandidate.style &&
    sameWord(leftCandidate.masculine, rightCandidate.masculine)
  ) {
    return leftCandidate.masculine;
  }

  return collapseUnlistedPair(left, right) ?? collapseUnlistedPair(right, left);
}

// `Planerinnen und Planer`: Beide Wörter belegen einander, auch wenn die
// Bezeichnung nicht im Lexikon steht. Nur bei gleichem Stamm und regelmäßiger
// Mehrzahl; `Göttinnen und Götter` oder `Löwinnen und Löwen` bleiben stehen.
const unlistedFeminine = lazyPattern(String.raw`^(\p{Lu}[\p{L}\p{M}’'-]{3,})(?:innen|INNEN)$`, "u");
const naturalPairs = /(?:l[öo]w|[äa]ff|b[äa]r|w[öo]lf|h[üu]nd|f[üu]chs|elefant|gepard|leopard|tiger|panther|drach|fasan|esel|storch|störch|hirsch|pfau|hamster|delfin|enkel|gött|held|gemahl|könig)$/iu;
// Endungen der männlichen Mehrzahl je Wortausgang. `Zimmerinnen und Zimmerer`:
// Die weibliche Form verliert ein `-er`.
const unlistedEndings: readonly (readonly [RegExp, RegExp])[] = [
  [/er$/u, /^(?:er)?n?$/u],
  [/en$/u, /^n?$/u],
  [/(?:eur|är|ar|dekan|adjunkt|kapitän)$/u, /^en?$/u],
  [/herr$/u, /^e?n$/u],
  [/eamt$/u, /^e[nr]?$/u],
  [/[Cc]oach$/u, /^e?s$/u],
  [/[Cc]reator$/u, /^[ns]?$/u],
  [/(?:)/u, /^en$/u]
];

const lowerCase = (value: string): string => value.toLocaleLowerCase(locale);

function collapseUnlistedPair(feminine: string, masculine: string): string | undefined {
  const stem = unlistedFeminine().exec(feminine.normalize("NFC"))?.[1];
  if (!stem || naturalPairs.test(stem)) return undefined;
  const surface = masculine.normalize("NFC");
  // `Jungbäuerinnen und Jungbauern`
  if (/bäuer$/iu.test(stem)) return lowerCase(surface) === lowerCase(stem.slice(0, -5)) + "bauern" ? masculine : undefined;
  if (!surface.startsWith(stem)) return undefined;
  const ending = surface.slice(stem.length);
  if (/^ern?$/u.test(ending) && mapBase(stem) !== undefined) return undefined;
  return unlistedEndings.find(([stemEnd]) => stemEnd.test(stem))![1].test(ending) ? masculine : undefined;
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

const comparesCount = /(?<!\p{L})(?:so|ebenso|genauso|gleich|doppelt)\s*(?:so\s+)?viele?\s+(?:\p{Ll}+\s+)?$/iu;

function collapsePairs(input: string): {text: string; replacements: number} {
  return collapseMatches(input, doubleFormPattern, (match) => match[3]!.length, (match, following) => {
    // `ebenso viele Bloggerinnen wie Blogger` vergleicht zwei Gruppen.
    if (/^\s+wie\s+(?!auch)/u.test(match[2]!) && comparesCount.test(input.slice(Math.max(0, match.index - 40), match.index))) return undefined;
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
      if (/^(?:,|!?\s*$)/u.test(match[3]!) &&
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
      form.toLocaleLowerCase(locale).endsWith(tail.toLocaleLowerCase(locale)));
    if (surface === undefined) continue;
    return start === 0
      ? surface
      : base.slice(0, start) + (base[start - 1] === "-" ? surface : surface.toLocaleLowerCase(locale));
  }
  return undefined;
}

const folded = (value: string): string => value.toLocaleLowerCase(locale)
  .replace(/[äöü]/gu, (umlaut) => umlaut === "ä" ? "a" : umlaut === "ö" ? "o" : "u");

// `Hobby-Golferinnen und -Golfer`: Der Rest wiederholt das Ende des Worts.
function completeUnlistedForm(base: string, tail: string): string | undefined {
  if (naturalPairs.test(base)) return undefined;
  for (const ending of ["", "n", "en", "e"]) {
    const stem = tail.slice(0, tail.length - ending.length);
    if (!tail.endsWith(ending) || stem.length < 4 && !/^[ÄäAa]rzt|^[BbKk]/u.test(stem) || !folded(base).endsWith(folded(stem))) continue;
    if (/er$/u.test(stem) ? ending === "en" || ending === "e" : ending === "" || ending === "n" && !/e$/u.test(stem)) continue;
    const cut = base.length - stem.length;
    // `Nachwuchsmusikerinnen und -Musiker`: im Wortinneren klein.
    return cut === 0 ? undefined
      : base.slice(0, cut) + (base[cut - 1] === "-" ? tail : tail.charAt(0).toLocaleLowerCase(locale) + tail.slice(1));
  }
  return undefined;
}

function repeatsMasculine(left: string, stem: string): boolean {
  if (naturalPairs.test(stem)) return false;
  const surface = folded(left);
  return ["", "n", "en", "e", "s"].some((ending) => surface.length > stem.length + ending.length &&
    surface.endsWith(folded(stem) + ending));
}

function collapseLeadingForm(left: string, right: string): string | undefined {
  if (/innen$/u.test(left)) {
    // `Schülerinnen- und Schüler`; `Anwältinnen- und Anwaltsverein`. Kein
    // Personenstamm endet auf -s: `Bundesinnen- und Bundesjustizministerium`.
    const stem = left.slice(0, -5);
    if (collapsePair(left, right) !== undefined) return right;
    return stem.length > 3 && !stem.endsWith("s") && !naturalPairs.test(stem) &&
      right.length > stem.length + 3 && folded(right).startsWith(folded(stem))
      ? right
      : undefined;
  }
  if (/innen$/u.test(right)) return collapsePair(left, right);
  const split = /^(\p{Lu}[\p{L}\p{M}’'-]*?)innen(\p{Ll}{3,})$/u.exec(right);
  // Junggesellen- und Junggesellinnenabschiede sind verschiedene Feiern.
  if (!split || /gesell$/u.test(split[1]!)) return undefined;
  // `Chef- und Chefinnensache`, `Diakonen- und Diakoninnengemeinschaft`
  return mapBase(split[1]!) === left || split[1] === left ? left + split[2]! : undefined;
}

// `SuS`, die Abkürzung für Schülerinnen und Schüler. Der gleichnamige Verein
// (`Der SuS gewann`, `Beim SuS Neustadt`) steht in der Einzahl.
const pupilsPattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])((?:(?:[Dd]ie|[Aa]llen?|[Vv]iele[nr]?|[Ee]inige[nr]?|[Aa]ndere[nr]?|[Bb]eiden?|[Mm]anche[nr]?|[Uu]nsere[nr]?|[Mm]eine[nr]?|[Ii]hre[nr]?|[Dd]iese[nr]?|[Aa]ller|[Ee]inzelner?|\d{1,3})\s+)(?:\p{Ll}+en?\s+)?)SuS(?![\p{L}\p{M}\d.-]?[\p{L}\d-]|\s+(?:\p{Lu}|\d|(?:ist|war|hat|hatte|wird|gewann|verlor|siegte|spielte?|trifft|traf|unterlag)(?!\p{L}))|\))`, "gu");
const dativePupils = /(?:(?:allen|vielen|einigen|anderen|beiden|manchen|unseren|meinen|ihren|diesen)\s+(?:\p{Ll}+\s+)?|(?<!\p{L})(?:mit|von|bei|zu|aus|nach|zwischen)\s+\d+\s+(?:\p{Ll}+\s+)?)$/iu;

export const doubleFormsRule: Rule = {
  id: "plural.double-forms",
  risk: "safe",

  apply(source) {
    let input = source;
    let abbreviated = 0;
    if (/(?<!\p{L})SuS(?!\p{L})/u.test(input)) input = input.replace(pupilsPattern(), (match: string, start: string, offset: number, source: string) => {
      if (/\d\s$/u.test(start) && /^\s*(?:-|:\s*\d)/u.test(source.slice(offset + match.length, offset + match.length + 4))) return match;
      abbreviated += 1;
      const dative = dativePupils.test(source.slice(Math.max(0, offset - 12), offset) + start);
      return `${start}Schüler${dative ? "n" : ""}`;
    });
    if (!/inn/iu.test(input)) return {text: input, replacements: abbreviated};
    if (!/und|oder|sowie|beziehungsweise|bzw|resp|u\.|[&\/_,:*+(!]| u |liebe/iu.test(input)) {
      return {text: input, replacements: abbreviated};
    }
    let replacements = abbreviated;
    const count = (match: string, replacement: string | undefined): string => {
      if (replacement === undefined) return match;
      replacements += 1;
      return replacement;
    };

    let prepared = input;
    if (prepared.includes("*")) prepared = prepared
      .replace(repeatedStarPattern(), (match: string, ending: string, offset: number, source: string) => {
        const [first, second] = [/[\p{L}\p{M}-]+$/u.exec(source.slice(0, offset) + ending)?.[0],
          /[\p{L}\p{M}-]+(?=\*)/u.exec(source.slice(offset + match.length).replace(/^\s+(?:und|oder)\s/u, ""))?.[0]];
        return first && second && collapsePair(first, second) !== undefined ? ending : match;
      });
    if (prepared.includes("(")) prepared = prepared
      .replace(parenthesizedPattern(), (match: string, left: string, right: string) =>
        count(match, /innen$/u.test(left) || /innen$/u.test(right) ? collapsePair(left, right) : undefined));
    if (/(?<!\p{L})eine[mnr]?\s/iu.test(prepared)) prepared = prepared
      .replace(oneOfPattern(), (match: string, first: string, link: string, left: string, second: string, right: string) => {
        const noun = collapsePair(left, right);
        if (noun === undefined) return match;
        const article = noun === left ? first : second;
        return count(match, (/^E/u.test(first) ? "E" + article.slice(1) : article) + link + noun);
      });
    prepared = prepared.replace(repeatedPrefixPattern(), (match: string, prefix: string, left: string, right: string) => {
      const noun = numberWord.test(prefix) ? undefined : collapsePair(left, right);
      return count(match, noun === undefined ? undefined : prefix + noun);
    });
    if (/[\s&\/][-‐‑–]\p{L}/u.test(prepared)) prepared = prepared
      .replace(trailingHyphenPattern(), (match: string, base: string, tail: string, offset: number, source: string) => {
        // `XYZ‑Kundinnen und ‑Kunden`: Der Bindestrich steht schon davor.
        if (!/[-‐‑–]$/u.test(source.slice(0, offset).slice(-1))) {
          return count(match, completeTrailingForm(base, tail) ?? completeUnlistedForm(base, tail));
        }
        return count(match, (completeTrailingForm(`-${base}`, tail) ?? completeUnlistedForm(`-${base}`, tail))?.slice(1));
      })
      .replace(trailingFemininePattern(), (match: string, left: string, stem: string) =>
        count(match, repeatsMasculine(left, stem) ? left : undefined));
    if (/[-‐‑][\s&\/]/u.test(prepared)) prepared = prepared
      .replace(leadingHyphenPattern(), (match: string, left: string, right: string) =>
        count(match, collapseLeadingForm(left, right)));
    const adjectives = collapseRepeatedAdjectives(prepared);
    const result = collapsePairs(adjectives.text);
    return {
      text: result.text,
      replacements: replacements + adjectives.replacements + result.replacements
    };
  }
};
