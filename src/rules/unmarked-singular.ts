import { mayHaveBinnenISingular, mayHaveSeparatedSingular } from "./singular-marker-hints";
import type { Rule, TransformResult } from "../core/rule";
import { withLeadingContextRule, withRelativeAgreementRule } from "./relative-agreement";
import { mapKnownSingular } from "./known-plural-separators";
import { mapMappedSingular } from "./person-lexicon";
import { obliqueDeterminerCaseBefore } from "./singular-context";
import { hasAmbiguousSingularDeterminer } from "./singular-context-guard";
import { preserveInnerCase } from "./inner-case";
import { isMasculinePerson } from "./masculine-person";

const locale = "de-DE";
const markerPattern =
  /(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]+)(?:(?:\/-?)|[:*_·•.’‘])in(?![\p{L}\p{M}])/giu;
const binnenIMarkerPattern =
  /(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]+)In(?![\p{L}\p{M}])/gu;
const parentheticalMarkerPattern =
  /(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]+)\((?:-)?in\)(?![\p{L}\p{M}])/giu;
const markedAdjectivePattern =
  /(?<![\p{L}\p{M}])(Verbündete)(?:[:*_\/·•.’‘])r(?![\p{L}\p{M}])/giu;
const unchangedSingularForms = new Set(["content-creator", "creator"]);
const additionalSingularForms = new Map<string, string>([
  ["dirigent", "dirigent"],
  ["dozent", "dozent"],
  ["jüd", "jude"],
  ["pat", "pate"],
  ["solist", "solist"]
]);

function applyTokenCase(source: string, replacement: string): string {
  const inner = preserveInnerCase(source, replacement);
  if (inner !== undefined) return inner;
  const lowerSource = source.toLocaleLowerCase(locale);
  const upperSource = source.toLocaleUpperCase(locale);

  if (source === upperSource && source !== lowerSource) {
    return replacement.toLocaleUpperCase(locale);
  }

  const first = [...source][0];
  if (first && first === first.toLocaleUpperCase(locale)) {
    const characters = [...replacement];
    const firstReplacementCharacter = characters.shift();
    return firstReplacementCharacter
      ? firstReplacementCharacter.toLocaleUpperCase(locale) + characters.join("")
      : replacement;
  }

  return replacement;
}

function mapBase(base: string): string | undefined {
  const normalizedBase = base.toLocaleLowerCase(locale);
  if (unchangedSingularForms.has(normalizedBase)) {
    return base;
  }

  const additional = additionalSingularForms.get(normalizedBase);

  return (
    (additional ? applyTokenCase(base, additional) : undefined) ??
    mapMappedSingular(base, "nominative") ??
    mapKnownSingular(base, "nominative")
  );
}

// `als Täuscher:in`: Mit Doppelpunkt oder Stern ist ein Wort auf -er eine
// Person, auch wenn es in keiner Liste steht.
export const agentNoun = /^\p{Lu}[\p{L}\p{M}-]{3,}er$/u;
const agentMarker = /[:*·•]in$/u;
export const noAgent = /(?:zimmer|(?<!\p{L})zauber|steuer|mutter|vater|wasser|meter|liter|fenster|lager|sommer|winter|keller|center|ufer|wetter|leder|bilder|wörter|länder|häuser|bücher|theater|orchester|nummer|feier|dauer|ober|ember|filter|register|poster|computer|server|opfer|alter|muster|schwester|tochter|bruder|kinder|männer|hunger|fehler|trauer|körper|messer|papier|klöster|dörfer|schlösser|browser|integer|puffer|ordner|tower|cover|layer)$/iu;
// `Extremkletter*in`, `Jungbäuer:in`: der Stamm ist nicht die Grundform.
const shortenedAgent = /(?:wunder|kletter|wander|ruder|zauber|förder|plauder|zauder)$/u;
// `Fehler:in Zeile 5`, `Browser:in neuem Tab`: hier ist „in“ das Wort.
const prepositionalIn = /^\s+(?:\p{Lu}|\d|\p{Ll}+e[mnr]\s)/u;
const determinerBefore = /(?:^|\s)(?:d(?:er|ie|en|em|es)|\p{L}*eine[rnms]?|jede[rnms]?|diese[rnms]?|ihre[rnms]?|unsere[rnms]?)\s+(?:\p{Ll}+\s+)?$/iu;

function mapUnknownAgent(match: string, base: string, before: string, after: string): string | undefined {
  if (!agentMarker.test(match) || !agentNoun.test(base) || noAgent.test(base) || determinerBefore.test(before) ||
    /^\s+d(?:e[nmrs]|ie|as)\s/u.test(after) || (match.endsWith(":in") && prepositionalIn.test(after))) return undefined;
  return base.endsWith("bäuer") ? base.replace(/bäuer$/u, "bauer") : shortenedAgent.test(base) ? `${base}er` : base;
}

// `an einen Arzt oder Psycholog*in`: Der Artikel gilt auch für das zweite Wort.
const joinedDeterminer =
  /(?<!\p{L})(?:(?:[mdsk]?ein|jed|dies|ihr|unser|eur)e([nms])|de([nms]))\s+(?:\p{Ll}+en\s+){0,2}(\p{Lu}[\p{L}-]+)\s+(?:oder|und|bzw\.|beziehungsweise)\s+$/iu;
const joinedCases = {n: "accusative", m: "dative", s: "genitive"} as const;

function inJoinedCase(base: string, before: string): string | undefined {
  const found = joinedDeterminer.exec(before);
  // `Führungskraft eines Unternehmens oder Klient*in`
  if (!found || !found[3]!.endsWith("-") && ![found[3]!, found[3]!.replace(/e?s$/u, "")].some(isMasculinePerson)) return undefined;
  const grammaticalCase = joinedCases[(found[1] ?? found[2])!.toLowerCase() as "n" | "m" | "s"];
  return mapMappedSingular(base, grammaticalCase) ?? mapKnownSingular(base, grammaticalCase);
}

function transformMarkedAdjectives(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(
    markedAdjectivePattern,
    (_match: string, base: string) => {
      replacements += 1;
      return applyTokenCase(base, "verbündeter");
    }
  );

  return { text, replacements };
}

function transformMarkerPattern(
  input: string,
  pattern: RegExp,
  protectAmbiguousDeterminer: boolean
): TransformResult {
  let replacements = 0;
  const text = input.replace(
    pattern,
    (match: string, base: string, offset: number, fullInput: string) => {
      if (
        protectAmbiguousDeterminer &&
        hasAmbiguousSingularDeterminer(fullInput, offset)
      ) {
        return match;
      }
      // The context rule already chose the case form after `dem`, `des`, …;
      // a remaining marker has no known case form, and the nominative
      // (`dem Dozent`) would be wrong.
      if (obliqueDeterminerCaseBefore(fullInput, offset)) {
        return match;
      }

      const replacement = inJoinedCase(base, fullInput.slice(Math.max(0, offset - 90), offset)) ?? mapBase(base) ??
        // `Pädagoge*in`
        (/^\p{Lu}.*e$/u.test(base) && !match.endsWith("_in") && mapBase(base.slice(0, -1)) === base ? base : undefined) ??
        mapUnknownAgent(match, base, fullInput.slice(Math.max(0, offset - 40), offset),
          fullInput.slice(offset + match.length, offset + match.length + 30));
      if (!replacement) {
        return match;
      }

      replacements += 1;
      return replacement;
    }
  );

  return { text, replacements };
}

export const unmarkedSingularRule: Rule = withLeadingContextRule(withRelativeAgreementRule({
  id: "singular.unmarked-marker",
  risk: "contextual",

  apply(input) {
    if (!/in(?![a-z])|verbündete/iu.test(input)) return {text: input, replacements: 0};
    const adjectiveResult = transformMarkedAdjectives(input);
    const unchanged = (text: string): TransformResult => ({text, replacements: 0});
    const separatorResult = !mayHaveSeparatedSingular(adjectiveResult.text) ? unchanged(adjectiveResult.text) : transformMarkerPattern(
      adjectiveResult.text,
      markerPattern,
      true
    );
    const binnenIResult = !mayHaveBinnenISingular(separatorResult.text) ? unchanged(separatorResult.text) : transformMarkerPattern(
      separatorResult.text,
      binnenIMarkerPattern,
      true
    );
    const parentheticalResult = !/\(-?in\)/iu.test(binnenIResult.text) ? unchanged(binnenIResult.text) : transformMarkerPattern(
      binnenIResult.text,
      parentheticalMarkerPattern,
      true
    );

    return {
      text: parentheticalResult.text,
      replacements:
        adjectiveResult.replacements +
        separatorResult.replacements +
        binnenIResult.replacements +
        parentheticalResult.replacements
    };
  }
}));
