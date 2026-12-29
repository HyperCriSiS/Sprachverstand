import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { isMasculinePerson, isNominalizedPerson } from "./masculine-person";

/*
 * Artikel mit angehängter Endung, wenn das Wort danach schon männlich oder
 * gar nicht mehr da ist: `eine*n Sales Consultant`, `bei einem/r unserer
 * Kollegen`, `für jede:n die passende Lösung`, `zum/r Industriekaufmann`,
 * `ein(e) Kellner`. Vor unbekannten Wörtern bleibt der Artikel stehen.
 */
const sign = String.raw`(?:[:*_·•]|\/-?)`;
const markedDeterminer = lazyPattern(String.raw`(?<![\p{L}\p{M}:*_\/·•-])(?:((?:[mdsk]?ein|[MDSK]ein|Ein|[Ii]hr|[Uu]nser|[Jj]ed)e)(?:${sign}n|\(n\))|((?:[mdsk]?ein|[MDSK]ein|Ein|[Ii]hr|[Uu]nser|[Dd]ies|[Jj]ed)em|[Dd]em)${sign}r|((?:[mdsk]?ein|[MDSK]ein|Ein|[Ii]hr|[Uu]nser|[Dd]ies|[Jj]ed)es|[Dd]es)${sign}r|([Zz]um)${sign}r|([Zz]u)r${sign}m|([mdsk]?ein|[MDSK]ein|Ein)(?:${sign}e|\(e\)))(?=[\s,.;!?)]|$)`, "gu");
const determinerHint = /(?:[jJ]ed|[eE]in|[iI]hr|nser)e(?:[:*_·•]|\/-?|\()n|e[ms](?:[:*_·•]|\/-?)r|[zZ]um(?:[:*_·•]|\/-?)r|[zZ]ur(?:[:*_·•]|\/-?)m|[eE]in(?:[:*_·•]|\/-?|\()e/u;

// Englische Berufstitel stehen in keinem Wörterbuch für Personen.
export const englishTitle =
  /^(?:Consultant|Manager|Director|Administrator|Developer|Engineer|C[EFTOI]O|Officer|Supervisor|Specialist|Analyst|Controller|Designer|Recruiter|Practitioner|Creator|Architect|Buddy|Businessbuddy|Sparringspartner|Superheld|Bufdi|BUFDI|FSJler)s?$/u;
const attribute = lazyPattern(String.raw`^(\s+(?:und\s+)?|,\s*)(?:(speziell|besonders|sehr|neu|staatlich|fachlich|\p{Ll}{3,}(?:isch|lich|ig|ell))\s+)?(\p{Ll}[\p{L}\p{M}-]*?e)([rnms])?(?:(?:${sign}|\()([rnms])\)?)?(?=[\s,])`, "u");
const markedNoun = lazyPattern(String.raw`^(\s+)(\p{Lu}[\p{L}\p{M}-]*e)(?:${sign}|\()([rn])\)?(?![\p{L}\p{M}])`, "u");
const nominalizedEnding = /(?:nde|ene|ive|ische|liche|igte|ierte|rtige)$/u;
const capitalAttribute = lazyPattern(String.raw`^(\s+(?!(?:Ihr|Eur|Unser|Dies|Mein|Dein|Sein)er)\p{Lu}\p{Ll}+e)r\s+(\p{Lu}[\p{L}\p{M}-]*)(?![\p{L}\p{M}])`, "u");
// `Kind` und `Mitglied` sind sächlich.
const isPerson = (noun: string): boolean =>
  /(?:kauf|fach|wehr|ob|haupt)mann$/u.test(noun) ||
  isMasculinePerson(noun) && !/(?:kind|mitglied|model|mädchen|opfer|talent)$/iu.test(noun);
const titleWord = lazyPattern(String.raw`^\s+(\p{Lu}[\p{L}\p{M}&-]*)`, "u");
// `einem/r Pianisten/Pianistin`, `eine/n Kellner oder Kellnerin`
const stillPaired = /^(?:\.?[:*_·•\/(-]|\s*\/|\s+(?:oder|bzw\.|und)\s+(?:\S+\s+)?\p{Lu}\p{L}*in(?!\p{L}))/u;
// `Dein:e Wiener Elektro- und Sanitärfirma`
const townBefore = /^(?:Wien|Berlin|Hamburg|Münch(?:n|en)|Köln|Frankfurt|Schweiz|Leipzig|Dresdn|Stuttgart|Zürch|Grazl?|Linz)er\s+\p{Lu}/u;
// `einem/r unserer Kollegen`, `eines:r der beiden`
export const partitive = /^\s+(?:(?:uns|dies|mein|dein|sein|ihr|Ihr|[Ee]ur)erer?|[Ee]urer|dieser|unserer|meiner|deiner|seiner|[iI]hrer|der)\s+(?:\p{Ll}+e?n\s+)?(?!\p{L}*(?:kräfte|personen|hilfen|[Ff]rauen|[Dd]amen|[Tt]öchter|[Ss]chwestern|[Mm]ütter|innen)(?!\p{L}))(?:\p{Lu}[\p{L}-]*(?:n|r|e|s)|beiden|zwei|drei|vielen)(?!\p{L})/u;
// `für jede:n die passende Lösung`, `Wo jeder jede*n kennt`
const everyoneAlone = /^(?:$|[.,;!?)]|\s+(?:(?:die|den|das|eine?n?|etwas|nur|kennt|erreichbar|möglich|geeignet|offen|zugänglich|dabei|gleich|anders|selbst|bezahlbar|verständlich|willkommen|und\s+(?:alles|jedes))(?!\p{L})))/u;
const accusativeBefore = /(?<!\p{L})(?:such|brauch|stell|find|bestimm|wähl|für|gegen|ohne|durch)\p{Ll}*\s+(?:(?:Sie|wir|ich|ab|per|sofort|noch|dringend|zusätzlich)\s+)*$/u;

type Ending = "n" | "r" | "e";

// Das Nomen, zu dem der Artikel gehört, samt aufgelöster Beiwörter.
function readPhrase(after: string, ending: Ending, determiner: string): {text: string; length: number; changes: number} | undefined {
  let rest = after;
  let text = "";
  let changes = 0;
  for (let index = 0; index < 4; index += 1) {
    const match = attribute().exec(rest);
    if (!match) break;
    const [whole, space, adverb, stem, written, marked] = match;
    if (marked && marked !== ending && !(ending === "n" && determiner.endsWith("m"))) return undefined;
    if (marked) {
      // Hinter `einem`, `eines`, `zum` heißt es immer `-en`.
      text += space! + (adverb ? `${adverb} ` : "") + stem + ending;
      changes += 1;
    } else if (written === ending) text += whole;
    else return undefined;
    rest = rest.slice(whole.length);
  }
  // `jede/n Lernende/n`, `ein:e Einheimische:r`
  const nominalized = markedNoun().exec(rest);
  if (nominalized) {
    const [whole, space, noun, marked] = nominalized;
    if (marked !== ending || rest[whole.length] === "/" || !nominalizedEnding.test(noun!) && !isNominalizedPerson(noun!)) return undefined;
    return {text: text + space + noun + ending, length: after.length - rest.length + whole.length, changes: changes + 1};
  }
  // `jede(n) einzelne(n) Ihrer Patienten`
  if (changes > 0 && partitive.test(rest)) return {text, length: after.length - rest.length, changes};
  // `eine/n Leitender Arzt`: Das Beiwort gehört schon zum männlichen Wort.
  const capital = ending === "n" ? capitalAttribute().exec(rest) : null;
  if (capital && isPerson(capital[2]!)) {
    return {text: text + capital[1] + "n" + rest.slice(capital[1]!.length + 1, capital[0].length),
      length: after.length - rest.length + capital[0].length, changes: changes + 1};
  }
  for (let index = 0; index < 4; index += 1) {
    const match = titleWord().exec(rest);
    if (!match) break;
    text += match[0];
    rest = rest.slice(match[0].length);
    const noun = match[1]!;
    if (stillPaired.test(rest) || ending === "r" && noun.endsWith("en") || townBefore.test(noun + rest)) return undefined;
    // `Senior Projektmanager*in`: Der Titel geht weiter.
    if (/^(?:Senior|Junior)$/u.test(noun) && /^\s+\p{Lu}/u.test(rest)) continue;
    if (englishTitle.test(noun) || isPerson(noun) ||
        isNominalizedPerson(noun) && noun.endsWith(ending === "r" ? "r" : "n")) {
      return {text, length: after.length - rest.length, changes};
    }
    // Vor dem Titel stehen nur englische Wörter oder Kürzel.
    if (!/^(?:\p{Lu}{2,5}|Sales|Marketing|Senior|Junior|Operations|Product|Project|Content|Data|Software|Business|Account|Key|Social|Media|Digital|Online|Web|Cloud|Security|Customer|Success|Marte|Meo|Global|Supply|Chain|Human|Resources?|Office|Event|Community|Performance|Team|Technical|Service|Area|Store|Change)$/u.test(noun)) return undefined;
  }
  return undefined;
}

export function resolveMarkedDeterminers(input: string): TransformResult {
  if (!determinerHint.test(input)) return {text: input, replacements: 0};
  let replacements = 0;
  let text = "";
  let cursor = 0;
  for (const match of input.matchAll(markedDeterminer())) {
    if (match.index < cursor) continue;
    const [whole, accusative, dative, genitive, zum, zur, nominative] = match;
    const after = input.slice(match.index + whole.length, match.index + whole.length + 160);
    const before = input.slice(Math.max(0, match.index - 40), match.index);
    // `jede/r jede/n`, `der/die eine/n`: Das Wort davor ist noch offen.
    if (/[\p{L}](?:[:*_·•]|\/-?)\p{Ll}{1,3}\s+$/u.test(before) && !/jede/iu.test(whole)) continue;
    let determiner = accusative ? `${accusative}n` : dative ?? genitive ?? zum ?? (zur ? `${zur}m` : nominative!);
    let ending: Ending = nominative ? "r" : "n";
    // `ein/e motivierte/n Facharzt`: Das Beiwort verrät den Fall.
    if (nominative && (accusativeBefore.test(before) || /^\s+\p{Ll}+e(?:[:*_·•]|\/-?|\()n/u.test(after))) {
      determiner = `${nominative}en`;
      ending = "n";
    }
    const phrase = readPhrase(after, ending, determiner);
    if (!phrase && !(!nominative && !zum && !zur && partitive.test(after)) &&
        !(/^[Jj]ede/u.test(whole) && accusative && everyoneAlone.test(after))) continue;
    text += input.slice(cursor, match.index) + determiner + (phrase?.text ?? "");
    cursor = match.index + whole.length + (phrase?.length ?? 0);
    replacements += 1 + (phrase?.changes ?? 0);
  }
  return {text: text + input.slice(cursor), replacements};
}
