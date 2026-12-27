import { startsSalutation } from "./double-forms";
import type { Rule, TransformResult } from "../core/rule";
import { resolveUnevenPairs } from "./uneven-pairs";
import { pluralVerbFollows, asksForWord, clauseNeedsPair, resolveMatchingPairs, resolveOccupationPlurals } from "./matching-person-pairs";
import {lazyPattern} from "../core/lazy-pattern";
import {
  mapKnownInflectedSingularPair,
  mapKnownSingularPair
} from "./known-plural-separators";
import {
  mapMappedInflectedSingularPair,
  mapMappedSingularPair,
  type GrammaticalCase
} from "./person-lexicon";

interface DeterminerPair {
  readonly feminine: string;
  readonly masculine: string;
  readonly grammaticalCase: GrammaticalCase;
}

const locale = "de-DE";
const word = String.raw`[\p{L}\p{M}’'-]+`;
const connector = String.raw`(?:\s*(?:/|&|:)\s*|\s+(?:und|oder|bzw\.|beziehungsweise)\s+)`;
// `Fragen Sie Ihre Ärztin, Ihren Arzt`: ein Komma verbindet nur in der Anrede.
const addressDeterminer = /^(?:Ihre?[nmrs]?|[Dd]eine?[nmrs]?|[Ee]ure?[nmrs]?|[Ee]uer)$/u;
const singularDoubleFormPattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])(${word})(${connector})(${word})(?![\p{L}\p{M}])`,
  "giu"
);
const mannFrauShorthandPattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]*mann)\s*/\s*-frau(?![\p{L}\p{M}])`,
  "giu"
);
const kaufmannFrauShorthandPattern =
  /(?<![\p{L}\p{M}’'-])(?<!Herrn?\s)(Kaufmann)\s*\/\s*frau(?![\p{L}\p{M}’'-])/giu;
// `Kauffrau/-mann`, `Pflegefachfrau oder Pflegefachmann`: dieselbe
// Berufsbezeichnung zweimal. `Ehefrau/Ehemann` oder `Mann oder Frau` nicht.
const occupationPairPattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}’'-])((?<!\/\s?|oder\s)[Zz]ur\s+)?((?:\p{Lu}[\p{L}\p{M}-]*)?(?:[Kk]auf|[Ff]ach|[Kk]amera|[Ff]euerwehr|[Oo]b|[Oo]mbuds|[Vv]ertrauens))(frau|mann)(\s*\/\s*|\s+(?:oder|bzw\.|beziehungsweise)\s+|,\s*(?=-))-?(\p{L}[\p{L}\p{M}-]*?)?(frau|mann)(?![\p{L}\p{M}-])`,
  "gu"
);
// `eine Kauffrau/-mann`: Artikel und Adjektiv gehören zur weiblichen Form.
const feminineAttributeBefore =
  /(?:(?<![\p{L}\p{M}\/]|\/\s|oder\s)(?:die|der|eine|einer|keine|jede|[mds]einer?|ihrer?|unserer?|dieser?)|\p{Ll}e|\p{Ll}\/-?[rn])\s+$/iu;
const determinerPairs: DeterminerPair[] = [];

function addDeterminerPair(
  feminine: string,
  masculine: string,
  grammaticalCase: GrammaticalCase
): void {
  determinerPairs.push({ feminine, masculine, grammaticalCase });
}

addDeterminerPair("die", "der", "nominative");
addDeterminerPair("die", "den", "accusative");
addDeterminerPair("der", "dem", "dative");
addDeterminerPair("der", "des", "genitive");
addDeterminerPair("eine", "ein", "nominative");
addDeterminerPair("eine", "einen", "accusative");
addDeterminerPair("einer", "einem", "dative");
addDeterminerPair("einer", "eines", "genitive");
addDeterminerPair("keine", "kein", "nominative");
addDeterminerPair("keine", "keinen", "accusative");
addDeterminerPair("keiner", "keinem", "dative");
addDeterminerPair("keiner", "keines", "genitive");
addDeterminerPair("jede", "jeder", "nominative");
addDeterminerPair("jede", "jeden", "accusative");
addDeterminerPair("jeder", "jedem", "dative");
addDeterminerPair("jeder", "jedes", "genitive");
addDeterminerPair("welche", "welcher", "nominative");
addDeterminerPair("welche", "welchen", "accusative");
addDeterminerPair("welcher", "welches", "genitive");
addDeterminerPair("welcher", "welchem", "dative");
addDeterminerPair("diese", "dieser", "nominative");
addDeterminerPair("diese", "diesen", "accusative");
addDeterminerPair("dieser", "diesem", "dative");
addDeterminerPair("dieser", "dieses", "genitive");

function addPossessivePairs(
  feminineNominativeAccusative: string,
  feminineDativeGenitive: string,
  masculineNominative: string,
  masculineAccusative: string,
  masculineDative: string,
  masculineGenitive: string
): void {
  addDeterminerPair(
    feminineNominativeAccusative,
    masculineNominative,
    "nominative"
  );
  addDeterminerPair(
    feminineNominativeAccusative,
    masculineAccusative,
    "accusative"
  );
  addDeterminerPair(feminineDativeGenitive, masculineDative, "dative");
  addDeterminerPair(feminineDativeGenitive, masculineGenitive, "genitive");
}

addPossessivePairs("meine", "meiner", "mein", "meinen", "meinem", "meines");
addPossessivePairs("deine", "deiner", "dein", "deinen", "deinem", "deines");
addPossessivePairs("seine", "seiner", "sein", "seinen", "seinem", "seines");
addPossessivePairs("ihre", "ihrer", "ihr", "ihren", "ihrem", "ihres");
addPossessivePairs(
  "unsere",
  "unserer",
  "unser",
  "unseren",
  "unserem",
  "unseres"
);
addPossessivePairs("eure", "eurer", "euer", "euren", "eurem", "eures");

const determinerAlternation = [
  ...new Set(
    determinerPairs.flatMap((pair) => [pair.feminine, pair.masculine])
  )
]
  .sort((left, right) => right.length - left.length)
  .join("|");
const inflectedPhrasePattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])(${determinerAlternation})(\s+)(${word})(${connector}|,\s+)(${determinerAlternation})(\s+)(${word})(?![\p{L}\p{M}])`,
  "giu"
);

// `Liebe Leserin, lieber Leser`: Anrede mit beiden Singularformen.
const salutationPattern =
  /(?<![\p{L}\p{M}])((?:sehr\s+)?(?:lieb|geehrt|verehrt|wert))(er?)\s+([\p{L}\p{M}’'-]+)(?:,\s+|\s+(?:und|oder|bzw\.|beziehungsweise)\s+|\s*\/\s*)(?:\1)(er?)\s+([\p{L}\p{M}’'-]+)(?![\p{L}\p{M}])/giu;

function transformSalutations(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(salutationPattern, (match: string, adjective: string,
    leftEnding: string, left: string, rightEnding: string, right: string, offset: number) => {
    if (leftEnding === rightEnding || !startsSalutation(input, offset)) return match;
    const masculine = leftEnding === "e" ? mapPair(left, right) : mapPair(right, left);
    if (!masculine) return match;
    replacements += 1;
    return `${adjective}${/\p{Ll}/u.test(adjective) ? "er" : "ER"} ${masculine}`;
  });
  return {text, replacements};
}

// Ersetzt die Artikelgruppe einen Satzanfang, bleibt er großgeschrieben.
function withCaseOf(source: string, determiner: string): string {
  return /^\p{Lu}/u.test(source)
    ? determiner.charAt(0).toLocaleUpperCase(locale) + determiner.slice(1)
    : determiner;
}

function isRejectedPair(left: string, right: string): boolean {
  const normalizedLeft = left.toLocaleLowerCase(locale);
  const normalizedRight = right.toLocaleLowerCase(locale);

  return (
    (normalizedLeft === "bauer" && normalizedRight === "bauerin") ||
    (normalizedLeft === "bauerin" && normalizedRight === "bauer")
  );
}

function mapPair(left: string, right: string): string | undefined {
  if (isRejectedPair(left, right)) {
    return undefined;
  }

  return (
    mapMappedSingularPair(left, right) ?? mapKnownSingularPair(left, right)
  );
}

function transformMannFrauShorthand(
  input: string,
  pattern = mannFrauShorthandPattern()
): TransformResult {
  let replacements = 0;
  const text = input.replace(
    pattern,
    (_match: string, masculine: string) => {
      replacements += 1;
      return masculine;
    }
  );
  return { text, replacements };
}

// `Geprüfte/r Personalfachkauffrau/mann`, `eine/-n Pflegefachfrau / Pflegefachmann`
const attributedOccupation = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])(\p{L}\p{Ll}+e)(?:[:*_]|\/-?)([rn])(\s+)(\p{Lu}[\p{L}\p{M}-]*(?:kauf|fach))(frau|mann)\s*\/\s*(?:-|\4)?(frau|mann)(?![\p{L}\p{M}-])`,
  "gu"
);
// `Lehre Bürokauffrau/-mann`: ein Hauptwort, kein Beiwort zur Frau.
const nounBeforeOccupation = /(?<![\p{L}\p{M}])(?:Lehre|Berufslehre|Berufe|Stelle|Anpassungslehrgänge|Berufsgruppe|[Zz]um\/-?r)\s+$/u;

function transformOccupationPairs(source: string): TransformResult {
  let replacements = 0;
  const input = source.replace(attributedOccupation(), (match: string, adjective: string, ending: string, space: string,
    stem: string, first: string, second: string) => {
    if (first === second || ending === "r" && /^(?:eine|jede|keine|[mds]eine|ihre|unsere)$/iu.test(adjective)) return match;
    replacements += 1;
    return `${adjective}${ending}${space}${stem}mann`;
  });
  const text = input.replace(occupationPairPattern(), (match: string, zur: string | undefined, stem: string,
    first: string, matchedConnector: string, repeated: string | undefined, second: string,
    offset: number, source: string) => {
    if (first === second) return match;
    if (repeated ? !stem.toLocaleLowerCase(locale).endsWith(repeated.toLocaleLowerCase(locale))
      // `Feuerwehrmann oder -frau`
      : !matchedConnector.includes("/") && !matchedConnector.startsWith(",") && !match.includes(" -")) return match;
    if (first === "frau" && !zur &&
        feminineAttributeBefore.test(source.slice(Math.max(0, offset - 30), offset)) &&
        !nounBeforeOccupation.test(source.slice(Math.max(0, offset - 30), offset))) return match;
    replacements += 1;
    return (zur ? zur.replace("ur", "um") : "") + stem + "mann";
  });
  return {text, replacements};
}

// `Ihre neue Klempnerin oder Klempner`: Artikel und Beiwort passen nur zur Frau.
const feminineOnlyBefore =
  /(?<![\p{L}\p{M}])(?:(?:die|eine|keine|jede|diese|[mds]eine|ihre|unsere|eure|zur)\s+(?:\p{Ll}+er?n?\s+)?|(?:der|einer|keiner|dieser|[mds]einer|ihrer|unserer|eurer)\s+\p{Ll}+en\s+)$/iu;
const feminineNoun = /in$/iu;
const nobility = /^(?:könig|kaiser|prinzess|fürst|herzog|gräf|enkel|schwäger)in$/iu;

// `Fragen Sie Ihren Arzt, Ihre Ärztin weiß es nicht`: ein neuer Satz.
const listEndsAfter =
  /^\s*(?:[.,;:!?)]|$|(?:oder|und|sowie|bzw\.|über|nach|vor|zu|zum|bei|mit|für|in|im|wenn|beide|bitte)(?![\p{L}\p{M}]))/u;

function transformInflectedPhrases(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(
    inflectedPhrasePattern(),
    (
      match: string,
      leftDeterminer: string,
      leftWhitespace: string,
      leftNoun: string,
      matchedConnector: string,
      rightDeterminer: string,
      rightWhitespace: string,
      rightNoun: string,
      offset: number,
      source: string
    ) => {
      // „und“ verbindet bei Singularpersonen potenziell zwei tatsächlich
      // verschiedene Menschen. Ohne semantischen Beleg keine Zusammenziehung.
      // `jede … und jeder …` und `keine … und kein …` meinen dagegen alle.
      if (matchedConnector.trim().toLocaleLowerCase(locale) === "und" &&
          !/^(?:jede|kein)/iu.test(leftDeterminer)) {
        return match;
      }

      if (matchedConnector.startsWith(",") &&
          (!(addressDeterminer.test(leftDeterminer) && addressDeterminer.test(rightDeterminer)) ||
            /freundin$/iu.test(leftNoun) || /freundin$/iu.test(rightNoun) ||
            // `Ihre Ärztin, Ihr Arzt in der Klinik weiß es nicht`
            /^(?:Ihr|dein|euer)$/iu.test(rightDeterminer) && /^\s+(?:in|im|bei)\s/u.test(source.slice(offset + match.length, offset + match.length + 6)) ||
            !listEndsAfter.test(source.slice(offset + match.length, offset + match.length + 20)))) return match;
      if (nobility.test(leftNoun) || nobility.test(rightNoun) ||
          feminineNoun.test(rightNoun) && clauseNeedsPair(source.slice(offset + match.length, offset + match.length + 160), source.slice(Math.max(0, offset - 60), offset)) ||
          asksForWord(source.slice(Math.max(0, offset - 40), offset))) return match;

      if (pluralVerbFollows(/e$/iu.test(leftDeterminer) ? rightDeterminer : leftDeterminer,
        source.slice(Math.max(0, offset - 60), offset), source.slice(offset + match.length, offset + match.length + 40))) return match;

      const normalizedLeftDeterminer = leftDeterminer.toLocaleLowerCase(locale);
      const normalizedRightDeterminer = rightDeterminer.toLocaleLowerCase(locale);

      for (const pair of determinerPairs) {
        if (
          normalizedLeftDeterminer === pair.feminine &&
          normalizedRightDeterminer === pair.masculine
        ) {
          const masculineNoun =
            mapMappedInflectedSingularPair(
              leftNoun,
              rightNoun,
              pair.grammaticalCase
            ) ??
            mapKnownInflectedSingularPair(
              leftNoun,
              rightNoun,
              pair.grammaticalCase
            );
          if (masculineNoun) {
            replacements += 1;
            return withCaseOf(leftDeterminer, rightDeterminer) + rightWhitespace + masculineNoun;
          }
        }

        if (
          normalizedLeftDeterminer === pair.masculine &&
          normalizedRightDeterminer === pair.feminine
        ) {
          const masculineNoun =
            mapMappedInflectedSingularPair(
              rightNoun,
              leftNoun,
              pair.grammaticalCase
            ) ??
            mapKnownInflectedSingularPair(
              rightNoun,
              leftNoun,
              pair.grammaticalCase
            );
          if (masculineNoun) {
            replacements += 1;
            return leftDeterminer + leftWhitespace + masculineNoun;
          }
        }
      }

      return match;
    }
  );
  return { text, replacements };
}

function resolveWordPair(match: string, left: string, connector: string, right: string,
  offset: number, source: string): string | undefined {
  const link = connector.trim();
  if (link.toLocaleLowerCase(locale) === "und") return undefined;
  // Markersuffixe sind keine ausgeschriebenen Singularpaare.
  // Die dafür zuständigen Regeln dürfen ohne Lexikon-Vollsuche übernehmen.
  if ((link === ":" || link === "/") && /^-?(?:in|innen)$/iu.test(right)) return undefined;
  const masculine = mapPair(left, right);
  if (!masculine) return undefined;
  const before = source.slice(Math.max(0, offset - 40), offset);
  if (nobility.test(left) || nobility.test(right) || asksForWord(before)) return undefined;
  const end = offset + match.length;
  return (feminineNoun.test(left) ? feminineOnlyBefore.test(before)
    : clauseNeedsPair(source.slice(end, end + 160), source.slice(Math.max(0, offset - 60), offset)))
    ? undefined : masculine;
}

function transformSingularDoubleForms(input: string): TransformResult {
  let replacements = 0;
  let text = "";
  let cursor = 0;
  const pattern = singularDoubleFormPattern();
  pattern.lastIndex = 0;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    const [whole, left, connector, right] = match as unknown as [string, string, string, string];
    const end = match.index + whole.length;
    const masculine = resolveWordPair(whole, left, connector, right, match.index, input);
    if (masculine === undefined) {
      // `Erzieher oder Sozialpädagogin/Sozialpädagoge`: Der rechte Teil kann
      // zugleich der linke des nächsten Paars sein.
      pattern.lastIndex = Math.max(match.index + 1, end - right.length);
      continue;
    }
    text += input.slice(cursor, match.index) + masculine;
    cursor = end;
    replacements += 1;
  }
  return {text: text + input.slice(cursor), replacements};
}

export const singularDoubleFormsRule: Rule = {
  id: "singular.explicit-double-form",
  risk: "safe",

  apply(input) {
    // All current lexical pairs require a feminine -in form; the separate
    // mann/frau shorthand is the only exception.
    // Das Wort „in“ allein, `ein` und `kein` zählen nicht.
    if (!/[a-zäöüéß]{3}in(?:nen)?(?![a-zäöüß])|frau|krankenschwester|euse|alumnae|emeritae|magistra|stewardess/iu.test(input)) return {text: input, replacements: 0};
    if (!/[/&:,*_|(]|und|oder|bzw\.|beziehungsweise|resp|zu[mr]/iu.test(input)) {
      return {text: input, replacements: 0};
    }
    const unchanged = (text: string): TransformResult => ({text, replacements: 0});
    const mayShorten = /mann[^a-z]*frau/iu.test(input);
    const shorthandResult = mayShorten ? transformMannFrauShorthand(input) : unchanged(input);
    const occupationResult = /(?:frau|mann)[/,\s]/u.test(shorthandResult.text) ? transformOccupationPairs(shorthandResult.text) : unchanged(shorthandResult.text);
    const kaufmannResult = mayShorten
      ? transformMannFrauShorthand(occupationResult.text, kaufmannFrauShorthandPattern)
      : unchanged(occupationResult.text);
    const salutationResult = transformSalutations(kaufmannResult.text);
    const phraseResult = transformInflectedPhrases(salutationResult.text);
    const pluralResult = resolveOccupationPlurals(phraseResult.text);
    const matchingResult = resolveMatchingPairs(pluralResult.text);
    const unevenResult = resolveUnevenPairs(matchingResult.text);
    const wordResult = transformSingularDoubleForms(unevenResult.text);
    return {
      text: wordResult.text,
      replacements:
        shorthandResult.replacements +
        occupationResult.replacements +
        kaufmannResult.replacements +
        salutationResult.replacements +
        phraseResult.replacements +
        pluralResult.replacements +
        matchingResult.replacements +
        unevenResult.replacements +
        wordResult.replacements
    };
  }
};
