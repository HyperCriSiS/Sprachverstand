import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { mapKnownPlural } from "./known-plural-separators";
import type { GrammaticalCase } from "./person-lexicon";
import { isMasculinePerson, isNominalizedPerson, mapPersonSingular, masculineOfFeminine } from "./masculine-person";

/*
 * Ausgeschriebene Paare mit „oder“: `er oder sie`, `der oder die
 * Vorsitzende`, `zum/zur Erzieher`. Sie sind nicht immer gegendert (`Der
 * oder die Täter öffneten …` lässt die Anzahl offen, `Liebt er oder sie
 * mich?` meint zwei Möglichkeiten). Umgewandelt wird deshalb nur mit einem
 * eindeutigen Beleg im Satz; sonst bleibt der Text stehen.
 */
const connector = String.raw`(?:\s+(?:oder|bzw\.|beziehungsweise)\s+)`;

const pronounPairs = new Map<string, string>();
for (const [masculine, feminine] of [
  ["er", "sie"], ["ihn", "sie"], ["ihm", "ihr"], ["sein", "ihr"], ["seine", "ihre"], ["seinen", "ihren"],
  ["seinem", "ihrem"], ["seiner", "ihrer"], ["seines", "ihres"],
  ["dieser", "diese"], ["diesen", "diese"], ["diesem", "dieser"], ["dessen", "deren"]
] as const) {
  pronounPairs.set(`${masculine} ${feminine}`, masculine);
  pronounPairs.set(`${feminine} ${masculine}`, masculine);
}
// Nur der erste Teil darf großgeschrieben sein: `er oder Sie` ist die Anrede.
const pronounPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}/-])([Ee]r|[Ss]ie|ih(?:[nm]|r(?:e[nmrs]?)?)|[Ii]h[nm]|[Ss]ein(?:e[nmrs]?)?|[Dd]iese[rnm]?|[Dd](?:essen|eren))(?:${connector}|\s*\/\s+|\s+\/)(er|sie|ih(?:[nm]|r(?:e[nmrs]?)?)|sein(?:e[nmrs]?)?|diese[rnm]?|dessen|deren)(?![\p{L}\p{M}/*:_-])`, "gu");
const sentenceStart = /(?:^|[.!?:]\s+|[„“"»–]\s*)$/u;
const sentenceBreak = /[.!?](?=\s+\p{Lu})/gu;
// Danach steht kein Satz mehr, eine Mehrzahl oder eine echte Auswahl.
const pronounFollowingVeto =
  lazyPattern(String.raw`^(?:\s*(?:\?|$)|\s+(?:alle|beide|sind|haben|werden|waren|hatten|wurden|können|konnten|sollen|müssen|dürfen|wollen)(?![\p{L}\p{M}]))`, "u");
// `behält sie oder er verschenkt sie`: ein neuer Hauptsatz.
const newClauseBefore = lazyPattern(String.raw`(?<![\p{L}\p{M}])und\s+(?!\p{Ll}*(?:weit|mit|nicht|jetzt|erst|selbst)\s)\p{Ll}+t\s+$`, "u");
// `Der Arzt und Sabine`, `sagte zu Lena`: eine zweite Person ohne Artikel.
const secondPerson = lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:und|zu|mit|von|\p{Ll}+t|rief|traf|sah|bat|lud)\s+(\p{Lu}\p{Ll}+a|\p{Lu}\p{Ll}+(?:ine|ene|ara|ette|isa|anne|ike))(?![\p{L}\p{M}])`, "u");
// `bestellt sie oder er lässt es`: nach dem Paar steht ein zweites Verb.
const verbBefore = lazyPattern(String.raw`(?<![\p{L}\p{M}])(?!(?:so|wie)?(?:weit|oft)\s)\p{Ll}+t\s+$`, "u");
const verbAfter = lazyPattern(String.raw`^\s+(?!(?:nicht|jetzt|selbst|erst|sofort|mit|gut|dort|oft|zuerst|zuletzt|meist|fast|damit)(?!\p{L}))\p{Ll}+t(?![\p{L}\p{M}])`, "u");
// `den Eintrag oder die Datei, sobald er oder sie veraltet ist`
const thingPair = lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:[Dd]e[rnms]|[Dd]ie|[Dd]as|(?:[Ee]|[MmDdSs]e|[Kk]e)ine?[nmrs]?|[Ii]hre?[nmrs]?)\s+\p{Lu}[\p{L}\p{M}-]*\s+(?:oder|und|bzw\.|beziehungsweise)\s+(?:de[rnms]|die|das|(?:[mds]|k)?eine?[nmrs]?|ihre?[nmrs]?)\s+\p{Lu}`, "u");
const singularVerb =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:kann|will|soll|muss|darf|wird|möchte|mag|könnte|würde|sollte|müsste|dürfte|wollte|konnte|musste|durfte|lässt|hat|hatte|hätte|ist|war|zu)(?![\p{L}\p{M}])`, "u");
const clauseEndsInPlural = /^((?:\s+[^\s.,;:!?]+){0,8}?\s+\p{Ll}+en)\s*(?:[.,;:!?]|$)/u;

// `ob er oder sie zahlen`: Nur eine Mehrzahl endet ohne Hilfsverb auf -en.
function pluralClause(before: string, after: string): boolean {
  const clause = clauseEndsInPlural.exec(after)?.[1];
  return clause !== undefined && !singularVerb().test(clause) &&
    !singularVerb().test(/[^.,;:!?]*$/u.exec(before)![0]) && !/\s\p{Ll}+t(?!\p{L})/u.test(clause);
}

// `dieser oder diese Eintrag`: hier begleitet das Wort ein Substantiv.
const nounAfterDemonstrative = /^\s+(?:\p{Lu}|\p{Ll}+e[nrs]?\s+\p{Lu})/u;
const loosePair = /(?:,|(?<!\p{L})ob)\s*$/u;
// `haben er oder sie`, `ob es sein oder ihr Auto ist`, `mal kocht er oder sie, mal beide`
const pluralBefore = /(?<!\p{L})(?:haben|sind|werden|müssen|können|sollen|dürfen|waren|hatten)\s+$/u;
const bothAfter = /^[^.!?]*(?<!\p{L})beide(?!\p{L})/u;
const looseEnd = /^\s*[.,;:!)]/u;
// Bezugswörter, zu denen „er“ nicht passt oder bei denen es um zwei
// bestimmte Menschen geht.
const antecedentVeto =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:\p{L}*[Pp]erson(?:en)?|(?:\p{L}+p|P)aare?s?|Pärchen|Eheleute|Zwillinge|Braut|Bräutigam|\p{L}*[Pp]ersönlichkeit|\p{L}*[Kk]raft|\p{L}*[Kk]ind(?:e?s|er|ern)?|\p{L}*[Mm]itglieds?|\p{L}*[Mm]ädchens?|Jungen?|Baby|Geschwister|Frau|Mann|Mama|Papa|Mutter|Vater|Tochter|Sohn|Schwester|Bruder|Freundin|\p{L}*[Ff]igur|Lady|Firma|Beklagte|Star|Gast|Opfer|Tier|Hund|Katze|Vogel|[Bb]eide[nr]?)(?![\p{L}\p{M}])`, "u");
const indefinite =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:[Jj]emand(?:e[nm])?|[Nn]iemand(?:e[nm])?|[Ww]e[rnm]|[Jj]edermann|[Dd](?:er|em|en)jenigen?|(?:[Mm]ein|[Dd]ein|[Ii]hr|[Ss]ein)\s+Gegenüber|(?:[Dd]er|[Ee]in)\s+[Aa]nderer?|[Jj]ede[rnm](?=,|\s+(?:\p{Ll}*t|weiß|kann|soll|will|muss|darf|sollte|könnte|möchte)(?![\p{L}\p{M}]))|(?:[Ee]in|[Dd]er|[Jj]eder|[Kk]ein)(?:e[nms])?\s+(?:\p{Ll}+\s+)?(?:Menschen?|Elternteils?))(?![\p{L}\p{M}])`, "u");
const nounWithBefore = lazyPattern(String.raw`(?:(?<![\p{L}\p{M}])([\p{L}\p{M}]+)\s+)?(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}-]+)(?![\p{L}\p{M}*:_/(-])`, "gu");
const masculineDeterminer =
  /^(?:als|ein|eine[nms]|kein|keine[nms]|de[rnms]|jede[rnms]|diese[rnms]|[mds]ein|[mds]eine[nms]|ihr|ihre[nms]|unser|unsere[nms]|euer|vom|zum|beim)$/iu;
const nominalizedMasculine =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:(?:[Dd]er|[Jj]eder|[Dd]ieser)\s+(?:\p{Ll}+e\s+)?(\p{Lu}[\p{L}\p{M}-]+e)|(?:[Ee]in|[Kk]ein|[Ii]hr)\s+(?:\p{Ll}+er\s+)?(\p{Lu}[\p{L}\p{M}-]+e)r|(?:[Dd]em|[Ee]inem|[Ee]inen|[Jj]edem|[Jj]eden|[Dd]es)\s+(?:\p{Ll}+en\s+)?(\p{Lu}[\p{L}\p{M}-]+en))(?![\p{L}\p{M}])`, "gu");
// `jeder in Zeiten knapper Kassen`, `so machen, wie jeder will`; nicht `jeder Frau`
const everyoneAlone =
  lazyPattern(String.raw`(?<!(?<![\p{L}\p{M}])(?:in|zu|von|bei|mit|aus|nach|an|auf)\s+)(?<![\p{L}\p{M}])[Jj]eder\s+(?:in|so|auf|an|mit|bei|für|von|aus|nach|die|das|den|der|sich|selbst|selber|seine[nmrs]?|sein|individuell|einzelne|gern|gerne|frei|verantwortlich|gesetzlich)(?![\p{L}\p{M}])|(?<![\p{L}\p{M}])[Jj]ede[nm]\s+(?:so|genau|die|das|den|dem|der)(?![\p{L}\p{M}])`, "u");
// `jeder YouTuber`, `Ihr Notar`: Person nach der Wortendung.
const masculineByEnding =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:(?<!(?:in|zu|von|bei|mit|aus|nach|an|auf)\s+)[Jj]eder|[Ee]in(?:e[nm])?|(?:[MmDdSs]e|[Kk]e)in(?:e[nm])?|[Ii]hr(?:e[nm])?|[Dd]e[rnms])\s+(?:\p{Ll}+e[rn]?\s+)?(?=\p{Lu})[\p{L}-]*(?:eur|ist|[Ll]oge|soph|[Nn]otar|[Rr]eferendar|[Tt]uber|[Ss]ieger|[Gg]estalter|[Ss]pieler|[Aa]nwalt|[Jj]uror|[Aa]utor|[Dd]irektor|[Rr]ektor|[Mm]oderator|[Dd]oktor)(?:e?[ns])?(?![\p{L}\p{M}])`, "u");
const adjectiveWord = lazyPattern(String.raw`^\p{Ll}[\p{L}\p{M}-]*(?:e[nrms]?)$`, "u");

// Der angefangene Satz und der davor.
function recentSentences(before: string): string {
  const text = before.slice(-260);
  const breaks = [...text.matchAll(sentenceBreak)].map((match) => match.index + 1);
  return breaks.length >= 2 ? text.slice(breaks.at(-2)) : text;
}

function hasMasculineAntecedent(scope: string): boolean {
  if (indefinite().test(scope) || everyoneAlone().test(scope) || masculineByEnding().test(scope)) return true;
  for (const match of scope.matchAll(nominalizedMasculine())) {
    if (isNominalizedPerson((match[1] ?? match[2] ?? match[3])!)) return true;
  }
  for (const match of scope.matchAll(nounWithBefore())) {
    if (!isMasculinePerson(match[2]!)) continue;
    let determiner = match[1];
    // `ein erfahrener Berater`: der Artikel steht vor den Adjektiven.
    if (determiner && adjectiveWord().test(determiner) && !masculineDeterminer.test(determiner)) {
      const head = scope.slice(0, match.index).trimEnd().split(/\s+/u).slice(-2).reverse();
      determiner = head.find((word) => !adjectiveWord().test(word) || masculineDeterminer.test(word));
    }
    if (determiner && masculineDeterminer.test(determiner)) return true;
  }
  return false;
}

function feminineInScope(scope: string): boolean {
  return [...scope.matchAll(/(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}-]+in)(?![\p{L}\p{M}])/gu)]
    .some((match) => masculineOfFeminine(match[1]!, "nominative") !== undefined);
}

function resolvePronouns(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(pronounPattern(),
    (match: string, left: string, right: string, offset: number, source: string) => {
      const masculine = pronounPairs.get(`${left.toLowerCase()} ${right}`);
      if (!masculine) return match;
      const before = source.slice(Math.max(0, offset - 300), offset);
      const after = source.slice(offset + match.length, offset + match.length + 40);
      if ((right === "er" && (newClauseBefore().test(before) || (verbBefore().test(before) && verbAfter().test(after)))) || (/^ihm$/iu.test(left) && right === "ihr" && /^\s+\p{Lu}/u.test(after)) ||
          (/[„“"‚'»(]$/u.test(before) && /^[“”"‘'«)]/u.test(after)) ||
          (/^(?:er|sie)$/iu.test(left) && /^(?:er|sie)$/u.test(right) &&
            pluralClause(before, source.slice(offset + match.length, offset + match.length + 120)))) return match;
      if (bothAfter.test(after) || /^(?:er|sie)$/iu.test(left) && pluralBefore.test(before) || /^(?:sein|ihr)/u.test(left) && /(?<!\p{L})es\s+$/u.test(before)) return match;
      if (/^diese/iu.test(left) && nounAfterDemonstrative.test(after)) return match;
      const capitalized = /^\p{Lu}/u.test(left);
      if (capitalized && !sentenceStart.test(before)) return match;
      if (pronounFollowingVeto().test(/^ih[mr]$/iu.test(left) && /^ih[mr]$/u.test(right) ? after.replace(/^\s+alle/u, "") || " x" : after) || /^\s*\/\s*es(?!\p{L})/u.test(after) || (loosePair.test(before) && looseEnd.test(after))) return match;
      // Eine wörtliche Rede nach Doppelpunkt hat ihren eigenen Bezug.
      const scope = recentSentences(before).replace(/^[^]*:\s*[„“"»‚]/u, "").replace(/(?<!\p{L})[Ww]er\s+weiß/gu, "");
      if (antecedentVeto().test(scope) || thingPair().test(scope) || secondPerson().test(scope) || !hasMasculineAntecedent(scope) || feminineInScope(scope)) return match;
      replacements += 1;
      return capitalized ? masculine[0]!.toUpperCase() + masculine.slice(1) : masculine;
    });
  return {text, replacements};
}

// `die Namen des oder der Verantwortlichen` lässt die Anzahl offen.
export const severalBefore = /(?:Name(?:n|\(n\))|Adressen|Personalien|Unterschriften|[Zz]ahl|Heißt es)\s+$/u;

const articlePairs = new Map<string, readonly [string, GrammaticalCase]>([
  ["der die", ["der", "nominative"]], ["die der", ["der", "nominative"]],
  ["den die", ["den", "accusative"]], ["die den", ["den", "accusative"]],
  ["dem der", ["dem", "dative"]], ["der dem", ["dem", "dative"]],
  ["des der", ["des", "genitive"]], ["der des", ["des", "genitive"]],
  ["einen eine", ["einen", "accusative"]], ["eine einen", ["einen", "accusative"]],
  ["einem einer", ["einem", "dative"]], ["einer einem", ["einem", "dative"]],
  ["eines einer", ["eines", "genitive"]], ["einer eines", ["eines", "genitive"]]
]);
const articlePattern = lazyPattern(String.raw`(?<![\p{L}\p{M}/-])([Dd]er|[Dd]ie|[Dd]e[nms]|[Ee]ine[nmrs]?)(?:${connector}|\s+und\s+|\s*\/\s*)(der|die|de[nms]|eine[nmrs]?)((?:\s+(?:\p{Ll}[\p{L}\p{M}-]*en?|zu|\d\.|(?:Erste|Zweite|Dritte|Leitende|Stellvertretende|Geschäftsführende)n?)){1,2}(?=\s+\p{Lu})|)(\s+)(\p{Lu}[\p{L}\p{M}-]*|\p{Ll}[\p{L}\p{M}]*)(?![\p{L}\p{M}*:_/(-])`, "gu");
// `jeder, der oder die mitmacht`: Das Bezugswort steht direkt vor dem Komma.
const relativeBefore =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:[Jj]ede[rnm]|[Jj]emand(?:e[nm])?|[Nn]iemand(?:e[nm])?|[Kk]eine[rnm]|[Dd]e[rnm]jenigen?|(\p{L}+)\s+(?:(?!(?:[mdsk]?eine[nmrs]?|de[nmrs])\s)\p{Ll}+e[rnm]?\s+)?(\p{Lu}[\p{L}\p{M}-]+)),\s+(?:(?:mit|von|bei|zu|an|für|auf|aus|nach|durch|über|unter|in)\s+)?$`, "u");
// Kann mit `die` davor ein eigenes Satzglied sein.
const feminineEnding = /(?:a|e|en|ung|heit|keit|schaft|ion|tät|ik|ur|ie|ei|in|kraft|bank|post)$/u;
const followingName = /^\s+\p{Lu}/u;
// `Wer es weiß, der oder die kann sich melden.`
const whoeverBefore = lazyPattern(String.raw`(?<!\p{L})[Ww]e[rnm]\s[^.!?;:]*,\s+$`, "u");
// Das Artikelpaar belegt schon eine Person. Deshalb genügt hier die Form:
// `Berufene`, `Einwendende`, `Jüngste`. `Geräte`, `Berichte` sind Mehrzahl.
const nominalizedForm = lazyPattern(String.raw`^(?:\p{L}[\p{L}-]*(?:[^aou]end|iert|igt|[td]et)|(?:\p{L}[\p{L}-]*)?(?:ge|be|ver|er|ent|zer)\p{Ll}{2,}(?:[^aeiouäöü]t|en)|(?:\p{L}[\p{L}-]*)?(?:erst|zweit|letzt|nächst|best|jüngst|ältest|ander|neu|richtig|einzig|klüger|stärker|schwächer|glücklich|schuldig|angehörig|tot|fremd|einzeln|liebst|minderjährig|volljährig|selbst(?:st)?ändig|bedürftig|inhaftiert|umworben|betreut|abwesend|anwesend|hauptamtlich|ehrenamtlich|verantwortlich|jugendlich))en?$`, "iu");
const noNominalized = /(?:(?:ber|ger|gew|geschi|gesi|verzei)[ei]?chte?|gerüchte|verdienste|verluste|getränke|abende|wochenenden?|spenden?|(?<!an)wenden?|legenden?|dividenden?|tausende?|hunderte?|dutzende?|gebiete|geräte|gebete|gegenstände|bestände|bestandteile|konzerte|experte|pakete|raketen?|elemente|dokumente|momente|argumente|instrumente|medikamente|segmente|patente|talente|agenten?|studenten?|präsidenten?|assistenten?|patienten?|klienten?|gesamte|garten|kasten|begriffe|verkehre|versuche|besuche|getreten|geschehen|vergehen|verfahren|vorhaben|unternehmen|verhalten|vergnügen|gutachten|bewerten|beweisen|beamten?|gefährten?|verwandten|bekannten)n?$/iu;

function isNominalizedShape(word: string): boolean {
  return isNominalizedPerson(word) || nominalizedForm().test(word) && !noNominalized.test(word);
}

function resolvesRelative(before: string): boolean {
  const match = relativeBefore().exec(before);
  if (!match) return false;
  return match[2] === undefined ||
    (masculineDeterminer.test(match[1]!) &&
      (isMasculinePerson(match[2]) || /^(?:Mensch(?:en)?|Einzelnen?)$/u.test(match[2])));
}

function resolveArticles(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(articlePattern(),
    (match: string, left: string, right: string, adjectives: string, space: string, word: string,
      offset: number, source: string) => {
      const pair = articlePairs.get(`${left.toLowerCase()} ${right}`);
      if (!pair) return match;
      const [masculine, grammaticalCase] = pair;
      if (severalBefore.test(source.slice(Math.max(0, offset - 16), offset)) ||
          grammaticalCase === "nominative" && pluralBefore.test(source.slice(Math.max(0, offset - 12), offset)) ||
          (/[„“"‚'»]$/u.test(source.slice(0, offset)) &&
            /^[“”"‘'«]/u.test(source.slice(offset + match.length)))) return match;
      const build = (noun: string): string => {
        replacements += 1;
        const article = /^\p{Lu}/u.test(left) ? masculine[0]!.toUpperCase() + masculine.slice(1) : masculine;
        const inflected = grammaticalCase === "accusative" ? adjectives.replace(/e(?=\s|$)/gu, "en") : adjectives;
        return article + inflected + space + noun;
      };
      const after = source.slice(offset + match.length, offset + match.length + 20);
      // `jeder, der und die mitmacht`; sonst meint „und“ zwei Menschen.
      const joined = /\sund\s/u.test(match);
      if (/^\p{Lu}/u.test(word) && !joined) {
        const noun = masculineOfFeminine(word, grammaticalCase);
        // `einer Lehrerin oder Supervisorin`, `die/der Anbieterin bzw. -Anbieter`
        if (noun) return /^\s*(?:oder|und|bzw\.|\/)\s*(?:-\s?)?\p{Lu}/u.test(after) ? match : build(noun);
        if (/^(?:Präses|Ex|CEO)$/u.test(word)) return build(word);
        if (isNominalizedShape(word) && !followingName.test(after) &&
            // `der oder die Beschäftigte sind`: verschriebene Mehrzahl
            !(grammaticalCase === "nominative" && !/(?<!\p{L})(?:Sie|wir)\s+(?:selbst\s+)?$/u.test(source.slice(0, offset)) && /^\s+(?:sind|waren|haben|hatten|werden|wurden|müssen|können|sollen|dürfen|laden|leiten|bekommen|erhalten)(?!\p{L})/u.test(after))) {
          const plain = word.endsWith("e") && !/en(?=\s|$)/u.test(adjectives);
          if (grammaticalCase === "nominative" && plain) return build(word);
          if (grammaticalCase === "accusative" && plain) return build(`${word}n`);
          // `den oder die Betroffenen` lässt die Anzahl offen.
          if (word.endsWith("en") &&
              (grammaticalCase === "dative" || grammaticalCase === "genitive" ||
                (grammaticalCase === "accusative" && left.toLowerCase() !== "den"))) return build(word);
        }
        // `mit einer/einem Oberarzt`: „ein“ hat keine Mehrzahl.
        if (/^ei/u.test(masculine) && isMasculinePerson(word)) return build(word);
        // `Der oder die Täter`, `des oder der Erben` bleiben offen.
        if (isMasculinePerson(word) || isNominalizedShape(word)) return match;
        // `der Zeuge, die oder der die Polizei rief`
        if (adjectives && /^\p{Ll}/u.test(left) && resolvesRelative(source.slice(Math.max(0, offset - 90), offset))) {
          replacements += 1;
          return masculine + adjectives + space + word;
        }
      }
      if (joined || !/^\p{Ll}/u.test(left) || adjectives) {
        return joined && /^\p{Ll}/u.test(left + word) && !adjectives &&
          resolvesRelative(source.slice(Math.max(0, offset - 90), offset)) ? build(word) : match;
      }
      // `der oder die eine oder andere`, `was der oder die andere sagt`
      if (/^ande?re?n?$/u.test(word) && /^(?:\s+\p{Ll}|\s*[.,;:!?)]|\s*$)/u.test(after)) {
        return build(grammaticalCase === "nominative" ? word : word.replace(/n?$/u, "n"));
      }
      if (word === "eine" && grammaticalCase === "nominative" && /^\s+oder\s+andere(?:\s+\p{Ll}|\s*[.,;:!?)]|\s*$)/u.test(after)) return build(word);
      const before = source.slice(Math.max(0, offset - 90), offset);
      // `Jeder, der oder die Auto fährt`, aber `Der Verkäufer, der oder die Firma haftet`
      const verbal = /^\p{Ll}/u.test(word);
      const antecedent = relativeBefore().exec(before);
      return resolvesRelative(before) && (verbal || !feminineEnding.test(word) || /^(?:Sie|Ihnen|Ihre?[nmrs]?)$/u.test(word) ||
        antecedent?.[2] === undefined || /^(?:[mdsk]?ein(?:e[nm])?)$/iu.test(antecedent[1]!)) ||
        verbal && whoeverBefore().test(before) ? build(word) : match;
    });
  return {text, replacements};
}

// `eine oder ein Datenschutzbeauftragter`, `ein oder eine Ehrenamtliche`
const nominativePattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}\/-])([Ee])in(?:e(?:\s+(?:oder|bzw\.)\s+|\s?\/\s?)ein|(?:\s+(?:oder|bzw\.)\s+|\s?\/\s?)eine)\s+(\p{Lu}[\p{L}\p{M}-]*e)r?(?![\p{L}\p{M}*:_\/(-])`, "gu");

const zumZurPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}/])([Zz])u[mr](?:\s*[\/*:_]\s*|\s+(?:oder|bzw\.)\s+)zu[mr](\s+(?:[\p{L}\p{M}-]+e(?:n|(?:[:*_]|\/-?)[rn])\s+|\p{Lu}[\p{L}\p{M}-]+-\s+und\s+|\d\.\s+|[Dd]ipl\.\s+|staatlich\s+|zertifiziert\s+){0,3})(\p{Lu}[\p{L}\p{M}-]+)(?![\p{L}\p{M}*:_(-]|\/-?\p{L})`, "gu");

function resolveZumZur(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(zumZurPattern(), (match: string, initial: string, between: string, noun: string) => {
    // `zum/zur Logopäde`: Nach „zum“ steht der dritte Fall.
    const masculine = masculineOfFeminine(noun, "dative") ?? (isMasculinePerson(`${noun}n`) && noun.endsWith("e") ? `${noun}n` : undefined) ??
      mapPersonSingular(noun, "dative") ??
      (isMasculinePerson(noun) || /mann$/u.test(noun) || (noun.endsWith("en") && isNominalizedShape(noun))
        ? noun : undefined);
    if (!masculine) return match;
    replacements += 1;
    // `zum/zur Dipl. Systemische*r Coach`
    return `${initial}um${between.replace(/e(?:[:*_]|\/-?)[rn](?=\s)/gu, "en")}${masculine}`;
  });
  return {text, replacements};
}

// `man/frau`, `man und frau`, `mann/frau muss`: das Fürwort „man“
const manFrauPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}\/-])(?:([Mm])an(?:\s?[\/*:_]\s?|\s+(?:und|oder|bzw\.)\s+)frau|([Ff])rau(?:\s?\/\s?|\s+(?:und|oder|bzw\.)\s+)man)(?![\p{L}\p{M}\/*_-]|:\p{L})`, "gu");
const mannFrauPattern =
  lazyPattern(String.raw`(?<=(?:^|\s)(?:muss|kann|soll|sollte|darf|will|wird|könnte|müsste|hat|ist|dass|wenn|was|wie|ob|wo)\s)mann\s?\/\s?frau(?![\p{L}\p{M}\/*_-]|:\p{L})`, "gu");

// `Keine und keiner von uns`
const nobodyPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}\/-])([Kk])ein(?:e\s+(?:und|oder)\s+keiner|er\s+(?:und|oder)\s+keine)(?=\s+(?:von|der|unserer|\p{Ll}*t|wird|kann|muss|soll|darf|weiß)(?!\p{L})|[.,;!?])`, "gu");

// `einem oder einer unserer Spezialisten`, `eine oder einer der Bewerber`
const oneOfPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}\/-])([Ee])(?:ine[rnm]?)(?:\s+(?:oder|bzw\.)\s+|\s?[\/*:_]\s?)(eine[rnm]?)(?=\s+(?:der|unserer|ihrer|seiner|dieser|von)\s+(?:\p{Ll}+en\s+)?(\p{Lu}[\p{L}\p{M}-]*|uns|euch)(?![\p{L}\p{M}*:_\/(-]))`, "gu");
const oneOfForms = new Map([
  ["eine einer", "einer"], ["einer eine", "einer"], ["eine einen", "einen"], ["einen eine", "einen"],
  ["einer einem", "einem"], ["einem einer", "einem"]
]);

function resolveOneOf(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(oneOfPattern(), (match: string, initial: string, right: string, noun: string) => {
    const masculine = oneOfForms.get(`${/^\p{L}+/u.exec(match)![0].toLowerCase()} ${right}`);
    if (!masculine || !(/^(?:uns|euch)$/u.test(noun) || isMasculinePerson(noun) || mapKnownPlural(noun.replace(/n$/u, "")) !== undefined ||
        (noun.endsWith("en") && isNominalizedPerson(noun)))) return match;
    replacements += 1;
    return initial + masculine.slice(1);
  });
  return {text, replacements};
}

// `jeder/m eine Freude`, `steht jedem*jeder offen`, `für jedermensch`
const everyoneDative = lazyPattern(String.raw`(?<![\p{L}\p{M}/])([Jj])ede(?:r\/m|m[*:_\/]jeder|r[*:_\/]jedem)(?![\p{L}\p{M}*:_/-]|\s+(?:sich|\p{Lu}\p{L}*(?:in|innen)(?!\p{L})))`, "gu");
const everyman = lazyPattern(String.raw`(?<![\p{L}\p{M}/])([Jj])edermensch(?![\p{L}\p{M}*:_/-]|\s+\p{Lu}\p{Ll}+\s+\p{Lu})`, "gu");

// `eineN Trauredner`, `SelbstständigeR`
const binnenNPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])([Jj]ede|[Kk]?[Ee]ine|[Dd]iese)N(?![\p{L}\p{M}])`, "gu");
const nominalizedRPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{Lu}\p{Ll}{5,}e)R(?![\p{L}\p{M}])`, "gu");
// `jedeR`, `keineR von uns`; vor einem Substantiv ist nur `jedeR` eindeutig.
const binnenRPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])([Jj]ede|[Kk]eine|[Ee]ine|[Dd]iese)R(?![\p{L}\p{M}])`, "gu");

// `für jede:n`, `Jede(r) kann …`, `eine/n Arzt`: Die Kurzform steht allein
// oder vor einem schon männlichen Wort. `eine:n Fachkraft` bleibt stehen.
const compactPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}/*:_-])([Jj]ede|[Ee]ine|[Kk]eine)(?:(?:[:*_·]|\/-?)(n)|\(([nr])\))(?![\p{L}\p{M}*:_/(-])((?:\s+\p{Ll}[\p{L}\p{M}]*e(?:(?:[:*_·]|\/-?)[nr]|\([nr]\))(?![\p{L}\p{M}]))*)`, "gu");
const feminineFollows =
  lazyPattern(String.raw`^\s+(?:[\p{L}\p{M}]+\s+){0,3}?\p{L}*(?:[Kk]raft|[Kk]räften?|[Pp]erson(?:en)?|[Ff]rau(?:en)?|innen)(?![\p{L}\p{M}])`, "u");
const followingNoun =
  lazyPattern(String.raw`^\s+(?:\p{Ll}[\p{L}\p{M}]*e[nr]?\s+){0,2}(\p{Lu}[\p{L}\p{M}-]*)(?![\p{L}\p{M}*:_/(])`, "u");

// `Wo jede*r jede*n kennt`
const everyoneTwice = lazyPattern(String.raw`(?<![\p{L}\p{M}])([Jj]ede)(?:[:*_·]|\/-?)r(\s+)(jede)(?:[:*_·]|\/-?)n(?![\p{L}\p{M}])`, "gu");

function resolveCompact(source: string): TransformResult {
  let replacements = 0;
  const input = source.replace(everyoneTwice(), (_match: string, first: string, space: string, second: string) => {
    replacements += 2;
    return `${first}r${space}${second}n`;
  });
  const text = input.replace(compactPattern(), (match: string, base: string, n: string | undefined,
    bracketed: string | undefined, adjectives: string, offset: number, source: string) => {
    const ending = n ?? bracketed!;
    const every = /^jede$/iu.test(base);
    if (!every && ending === "r") return match;
    const after = source.slice(offset + match.length, offset + match.length + 90);
    if (feminineFollows().test(after)) return match;
    const noun = followingNoun().exec(after)?.[1];
    const masculine = noun !== undefined &&
      (isMasculinePerson(noun) || (every && isNominalizedPerson(noun)) || /(?:mann|azubi)$/iu.test(noun) || /^Einzelnen?$/u.test(noun));
    // Allein ist nur `jede:n` sicher; `suchen wir eine/n` lässt das Wort offen.
    const alone = noun === undefined && !adjectives &&
      (every ? /^(?:\s*$|\s*[.,;:!?)“"«–]|\s+\p{Ll}+(?![\p{L}*:_/(]))/u : /^\s+von\s+(?:uns|euch|ihnen)(?!\p{L})/u).test(after);
    if (!masculine && !alone) return match;
    replacements += 1;
    // `eine/n engagierte/n Tierarzt`: Die Adjektive gehen mit.
    return base + ending + adjectives.replace(/e(?:[:*_·]|\/-?|\()[nr]\)?/gu, `e${ending}`);
  });
  return {text, replacements};
}

// `kaum eine*r möchte`, `als eine:r der ersten`, `als Erste/r von …`
const alonePattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}/*:_-])([Ee]ine|[Ii]rgendeine|[Kk]eine|[Jj]ede|[Mm]anche)(?:(?:[:*_·]|\/-?)r|\(r\))(?=\s+(?!\p{L}*e[nmrs]?\s)\p{Ll}|\s+(?:der|von|unserer|eurer|ihrer|[mds]einer|sieht|denkt|glaubt|findet|möchte|will|kann|muss|soll|sollte|darf|mag|weiß|hat|hatte|ist|war|wird|würde|könnte|wollte|sagen|sagt)(?!\p{L}))`, "gu");
// `eine:r der Frauen`
export const womenGroup = /^\s+(?:der|von|unserer|eurer|ihrer|[mds]einer)\s+(?:\p{Ll}+\s+){0,3}(?:\p{Lu}\p{Ll}*(?:innen|frauen|mütter|schwestern|töchter)|Frauen|Mütter|Schwestern|Töchter|Damen|Mädchen)(?!\p{L})/u;
const asPattern =
  lazyPattern(String.raw`((?:^|\s)[Aa]ls\s+(?:\p{Ll}+\s+)?)((?!Schwangere|Stillende|Gebärende)\p{Lu}\p{Ll}+e)(?:[:*_·]|\/-?)r(?![\p{L}\p{M}])(?!\s+\p{Lu})`, "gu");

// `Als zuverlässige/r Hersteller`, `Geprüfte(r) Berater`: Das Substantiv ist
// schon männlich. Nach einem Artikel oder einer Zahl ist die Endung offen.
// Begrenzte Wiederholungen von Unicode-Klassen übersetzt Chromium sehr langsam,
// deshalb prüft `resolveAttributes` die Wortlänge selbst.
const markedAttribute = String.raw`\p{L}[\p{L}\p{M}-]+e(?:(?:[:*_·]|\/-?)r|\(r\))`;
const attributePattern = lazyPattern(String.raw`(?<![\p{L}\p{M}/*:_-])((?:${markedAttribute}(?:,|\s+(?:und|oder))?\s+)*${markedAttribute})(\s+)(\p{Lu}[\p{L}\p{M}-]*)(?![\p{L}\p{M}]|[:*_·/(]\s?-?\p{L})`, "gu");
const openEnding =
  /(?:\d|(?<!\p{L})(?:de[rmns]|die|das|\p{L}*ein(?:e[rnms]?)?|\p{L}*ih?re?[rnms]?|unsere?[rnms]?|jede[rnms]?|diese[rnms]?|aller?|vieler?|suchen?|sucht|für|zwei|drei|mit|von|bei|zu|zur|zum|aus|nach|e|r|n)|\)|e[:*_/]r)\s+$/iu;
const noAttribute = /^(?:(?:[mdsk]?ein|jed|dies|jen|welch|manch|solch|ihr|unser|eur)e)$/iu;

function resolveAttributes(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(attributePattern(), (match: string, attributes: string, space: string,
    noun: string, offset: number, source: string) => {
    if (attributes.split(/[\s,]+/u).some((word) => {
      if (word === "und" || word === "oder") return false;
      const base = word.replace(/e(?:[:*_·]|\/-?|\()r\)?$/u, "e");
      return base.length < 5 || noAttribute.test(base);
    }) ||
        !(isMasculinePerson(noun) || /mann$/u.test(noun)) || openEnding.test(source.slice(Math.max(0, offset - 24), offset))) return match;
    replacements += 1;
    return attributes.replace(/e(?:(?:[:*_·]|\/-?)r|\(r\))(?!\p{L})/gu, "er") + space + noun;
  });
  return {text, replacements};
}

function resolveAlone(input: string): TransformResult {
  let replacements = 0;
  const text = input
    .replace(alonePattern(), (match: string, base: string, offset: number, source: string) => {
      if (/(?<!\p{L})(?:mit|von|bei|zu|aus|nach|seit|gegenüber)\s+$/iu.test(source.slice(Math.max(0, offset - 12), offset)) ||
          womenGroup.test(source.slice(offset + match.length, offset + match.length + 60))) return match;
      replacements += 1;
      return `${base}r`;
    })
    .replace(asPattern(), (_match: string, before: string, base: string) => {
      replacements += 1;
      return `${before}${base}r`;
    });
  return {text, replacements};
}

// `Ihr(e) Ansprechpartner(in)`, `eine(n) freundliche(n) Mitarbeiter(in)`: Das
// Zeichen am Substantiv belegt, dass keine Mehrzahl gemeint ist.
const markedPhrase =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:([Ii]hr|[MmDdSs]ein|[Kk]?ein|Ein|[Uu]nser|[Ee]uer)\(e\)|([Ii]hr|[MmDdSs]ein|[Kk]?ein|Ein|[Uu]nser|[Ee]ur)e\(n\))((?:\s+\p{Ll}+e\([nr]\)){0,2})(\s+)(\p{Lu}[\p{L}\p{M}-]*)(?=(?:\(-?|\/-?|[:*_·])in(?!\p{L}))`, "gu");

const nounMarker = String.raw`(?:(?:\/-?|[:*_·•])in|\(-?in\)|(?<=\p{Ll})In)(?![\p{L}\p{M}-])`;
// `den*der Kund*in`, `die/er Berater/in`: ungenau geschriebene Artikelpaare.
const loosePairPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}:*_/])(?:([Dd]en)[:*_/]der|(?<![^.!?\s]\s+)([Dd])ie[:*_/]er)(?=\s+(?:\p{Ll}+\s+)?\p{Lu}[\p{L}\p{M}-]*${nounMarker})`, "gu");
// `von dem/von der Leiter/in`
const repeatedPreposition = lazyPattern(String.raw`(?<![\p{L}\p{M}])([Vv]on|[Mm]it|[Bb]ei|[Zz]u)(\s+)(d|ein)em(\s*\/\s*)\1\s+\3er(?=\s+\p{Lu}[\p{L}\p{M}-]*${nounMarker})`, "gu");
// `mündige/r KonsumentIn`
const markedAdjectiveBinnen =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{L}+e(?:[:*_·•]|\/-?)r\s+)(\p{Lu}[\p{L}\p{M}-]*\p{Ll})In(?![\p{L}\p{M}-])`, "gu");
// `Diplomierte:r Gesundheits- und Krankenpfleger:in`
const markedAdjectiveEllipsis = lazyPattern(String.raw`(^|[.!?:;,(|–]\s*|(?<![\p{L}\p{M}])als\s+)(\p{L}+e)(?:[:*_·•]|\/-?)r(\s+\p{Lu}[\p{L}\p{M}]+-\s+(?:und|oder)\s+)(\p{Lu}[\p{L}\p{M}-]*?)${nounMarker}`, "gu");
// `der eine oder andere Spieler:in`
const oneOrOther = lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:([Dd])er eine oder (?:die )?andere|([Dd])en einen oder (?:die )?andere[n]?)(\s+)(\p{Lu}[\p{L}\p{M}-]*er)${nounMarker}`, "gu");

export function resolveMarkedPhrases(source: string): TransformResult {
  let replacements = 0;
  if (!/in(?![a-z])/iu.test(source)) return {text: source, replacements};
  const input = source
    .replace(loosePairPattern(), (_match: string, den: string | undefined, d: string | undefined) => den ? `${den}/die` : `${d}er/die`)
    .replace(repeatedPreposition(), "$1$2$3em/$3er")
    .replace(markedAdjectiveBinnen(), (match: string, adjective: string, noun: string, offset: number, whole: string) => {
      if (!isMasculinePerson(noun) || /^(?:eine|jede|keine|[mds]eine|ihre|unsere|eure)[^\p{L}]/iu.test(adjective)) return match;
      const before = whole.slice(Math.max(0, offset - 12), offset);
      if (/(?<!\p{L})(?:für|ohne|gegen|durch|um|d(?:er|ie|en|em|es)|\p{L}*(?:eine[rmns]?|jede[rmns]?|ihre[rmns]?|unsere[rmns]?))\s+$/iu.test(before)) return match;
      if (!/(?<!\p{L})(?:[mdsk]?ein|ihr|unser|euer)\s+$/iu.test(before)) return `${adjective}${noun}:in`;
      replacements += 1;
      return `${adjective.replace(/[^\p{L}\s]+r(\s+)$/u, "r$1")}${noun}`;
    })
    .replace(markedAdjectiveEllipsis(), (match: string, before: string, adjective: string, middle: string, noun: string) => {
      if (adjective.length < 4 || !isMasculinePerson(noun) || /^(?:eine|jede|keine|[mds]eine|ihre|unsere|eure)$/iu.test(adjective)) return match;
      replacements += 1;
      return `${before}${adjective}r${middle}${noun}`;
    })
    .replace(oneOrOther(), (match: string, nominative: string | undefined, accusative: string | undefined, space: string, noun: string) => {
      if (!isMasculinePerson(noun)) return match;
      replacements += 1;
      return (nominative ? `${nominative}er eine oder andere` : `${accusative}en einen oder anderen`) + space + noun;
    });
  const text = input.replace(markedPhrase(), (match: string, nominative: string | undefined,
    accusative: string | undefined, adjectives: string, space: string, noun: string) => {
    if (!isMasculinePerson(noun)) return match;
    replacements += 1;
    return (nominative ?? `${accusative}en`) + adjectives.replace(/\([nr]\)/gu, nominative ? "r" : "n") + space + noun;
  });
  return {text, replacements};
}

export function resolveSpelledOutPairs(input: string): TransformResult {
  let text = input;
  let replacements = 0;
  const run = (step: (value: string) => TransformResult): void => {
    const result = step(text);
    text = result.text;
    replacements += result.replacements;
  };
  if (/[mM]an/u.test(text) && /frau/iu.test(text)) {
    text = text.replace(manFrauPattern(), (_match: string, man: string | undefined, frau: string | undefined) => {
      replacements += 1;
      return (man ?? (frau === "F" ? "M" : "m")) + "an";
    }).replace(mannFrauPattern(), () => {
      replacements += 1;
      return "man";
    });
  }
  if (/keiner?\s+(?:und|oder)\s+keine/iu.test(text)) {
    text = text.replace(nobodyPattern(), (_match: string, initial: string) => {
      replacements += 1;
      return `${initial}einer`;
    });
  }
  if (/eine[rnm]?\s*(?:oder|bzw\.|[\/*:_])\s*eine/iu.test(text)) run(resolveOneOf);
  if (/ein\s*(?:oder|bzw\.|\/)\s*eine|eine\s*(?:oder|bzw\.|\/)\s*ein\s/iu.test(text)) {
    text = text.replace(nominativePattern(), (match: string, initial: string, noun: string) => {
      if (!isNominalizedPerson(noun)) return match;
      replacements += 1;
      return `${initial}in ${noun}r`;
    });
  }
  if (/eN(?![\p{L}\p{M}])/u.test(text)) {
    text = text.replace(binnenNPattern(), (match: string, base: string, offset: number, source: string) => {
      const noun = /^\s+(?:\p{Ll}+en\s+)?(\p{Lu}[\p{L}\p{M}-]*)/u.exec(source.slice(offset + match.length, offset + match.length + 80))?.[1];
      if (noun ? !isMasculinePerson(noun) : !/^jede$/iu.test(base)) return match;
      replacements += 1;
      return `${base}n`;
    });
  }
  if (/\p{Ll}eR(?![\p{L}\p{M}])/u.test(text)) {
    text = text.replace(nominalizedRPattern(), (match: string, base: string, offset: number, source: string) => {
      if (!isNominalizedPerson(base) || /(?<!\p{L})(?:die|der|eine|jede)\s+$/iu.test(source.slice(Math.max(0, offset - 8), offset))) return match;
      replacements += 1;
      return `${base}r`;
    });
    text = text.replace(binnenRPattern(), (match: string, base: string, offset: number, source: string) => {
      const noun = /^\s+(?:\p{Ll}+e[nrs]?\s+)?(\p{Lu}[\p{L}\p{M}-]*)/u.exec(source.slice(offset + match.length))?.[1];
      if (noun && (!/^jede$/iu.test(base) || !(isMasculinePerson(noun) || isNominalizedPerson(noun)))) return match;
      replacements += 1;
      return `${base}r`;
    });
  }
  if (/zu[mr]\s*(?:[\/*:_]|oder|bzw\.)\s*zu[mr]/iu.test(text)) run(resolveZumZur);
  if (/(?:jede|eine)(?:[:*_·/(])/iu.test(text)) run(resolveCompact);
  if (/e(?:(?:[:*_·]|\/-?)r(?![\p{L}\p{M}])|\(r\))/u.test(text)) {
    run(resolveAlone);
    run(resolveAttributes);
  }
  if (/jeder\/m|jede[mr][*:_\/]jede|jedermensch/iu.test(text)) {
    text = text.replace(everyoneDative(), (_match: string, initial: string) => {
      replacements += 1;
      return `${initial}edem`;
    }).replace(everyman(), (_match: string, initial: string) => {
      replacements += 1;
      return `${initial}edermann`;
    });
  }
  if (/oder|bzw\.|beziehungsweise|,\s+(?:der|die|den|dem)\s+und\s|\/\s|\s\/|e[rnms]?\/(?:de|die|eine)/u.test(text)) {
    run(resolveArticles);
    run(resolvePronouns);
  }
  return {text, replacements};
}
