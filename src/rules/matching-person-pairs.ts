import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { resolveAlignedPairs } from "./aligned-pairs";

// `zur Erzieherin bzw. zum Erzieher`, `eine erfahrene Anwältin oder einen
// erfahrenen Anwalt`: Die männliche Hälfte steht samt Artikel und Endung
// schon im Text. Zusammengefasst wird nur, wenn beide Hälften einander in
// Wortstamm, Artikel und Adjektiv belegen; ein Lexikon ist dafür nicht nötig.
const locale = "de-DE";
// Für Deutsch gleich wie mit Sprachangabe, aber deutlich schneller.
export const lower = (value: string): string => value.toLowerCase();

const pairPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}*:_/+&-])(\p{Lu}[\p{L}\p{M}-]{2,})(\s*\/\s*|[*:_](?=\p{Lu}|(?:d(?:er|ie|en|em|es)|(?:[mds])?eine?[nmrs]?)\s)|,?\s+(?:oder|und\/oder|und|bzw\.|beziehungsweise|resp\.|respektive)\s+|\s*,\s+)((?:\p{L}[\p{Ll}-]*(?:-\p{Lu}\p{Ll}+)*\.?\s+){0,4}?)(-\p{L}[\p{L}\p{M}]+|(?!(?:Ihre?|Deine?|Eure?|Euer)[nmrs]?\s)\p{Lu}[\p{L}\p{M}-]{2,})(?![\p{L}\p{M}*_/(-]|:\S)`, "gu");
const nextNoun = lazyPattern(String.raw`(\.?\s+)(\p{Lu}[\p{L}\p{M}-]{2,})(?![\p{L}\p{M}*_/(-]|:\S)`, "uy");
export const contractions = new Map([
  ["zur", ["zu", "der"]], ["zum", ["zu", "dem"]], ["vom", ["von", "dem"]],
  ["beim", ["bei", "dem"]], ["am", ["an", "dem"]], ["im", ["in", "dem"]], ["vorm", ["vor", "dem"]]
]);
const prepositions =
  /^(?:für|mit|von|bei|zu|an|in|durch|gegen|ohne|um|über|auf|vor|nach|aus|unter|neben|zwischen|gegenüber|wegen|je|als|seitens)$/u;
const definite = "der|die|das|den|dem|des";
const possessives = "(?:[mds]|k)?ein|ihr|unser|unsr|euer|eur";
const determiner = new RegExp(
  `^(?:${definite}|(?:${possessives})(?:e[nmrs]?)?|(?:jed|dies|welch|jen)e[nmrs]?)$`, "u");
const adjective = lazyPattern(String.raw`^(?!(?:oder|aber|sowie|sondern)$)\p{Ll}[\p{L}\p{M}-]+e[nrs]?$`, "u");
const capitalAdjective = lazyPattern(String.raw`^\p{Lu}[\p{L}\p{M}-]+e[nrs]?$`, "u");

// Weiblicher Artikel zu männlichem: gleicher Grundartikel, passender Fall.
export function determinersMatch(feminine: string, masculine: string): boolean {
  if (feminine === "die") return masculine === "der" || masculine === "den";
  if (feminine === "der") return masculine === "dem" || masculine === "des";
  const base = /^(.+?)(e|er)$/u.exec(feminine);
  if (!base || !determiner.test(masculine)) return false;
  const stem = base[1]!;
  const masculineBase = masculine.replace(/^euer$/u, "eur");
  if (!masculineBase.startsWith(stem)) return false;
  const ending = masculineBase.slice(stem.length);
  const strong = /^(?:jed|dies|welch|jen)$/u.test(stem);
  return base[2] === "e"
    ? ending === "en" || ending === (strong ? "er" : "")
    : ending === "em" || ending === "es";
}

const sharedKey = (word: string): string => {
  const plain = word.trimEnd();
  return capitalAdjective().test(plain) || adjective().test(plain) ? lower(plain.replace(/e[nrs]?$/u, "")) : plain;
};

interface Attributes {
  readonly preposition: string;
  readonly determiner: string;
  readonly contracted: boolean;
  readonly adjectives: readonly string[];
  readonly length: number;
}

// `Juristische Mitarbeiterin / Juristischer Mitarbeiter`, `zur Erste-Hilfe
// Ausbilderin bzw. zum Erste-Hilfe Ausbilder`: Großgeschriebene Beiwörter
// zählen nur, wenn sie auf der anderen Seite ebenfalls stehen (`shared`).
function parseAttributes(words: string[], complete: boolean, shared: ReadonlySet<string>): Attributes | undefined {
  const adjectives: string[] = [];
  let length = 0;
  let found = "";
  let preposition = "";
  let contracted = false;
  for (; words.length > 0;) {
    const word = words.at(-1)!;
    const plain = lower(word.trimEnd());
    if (found === "jeden" && /^eine[rs]$/u.test(plain)) {
      // `einer jeden Bürgerin, eines jeden Bürgers`
      adjectives.unshift(found);
      found = plain;
    } else if (!found && (contractions.has(plain) || determiner.test(plain))) {
      const parts = contractions.get(plain);
      found = parts ? parts[1]! : plain;
      preposition = parts ? parts[0]! : "";
      contracted = parts !== undefined;
    } else if ((found || shared.has(plain)) && !preposition && prepositions.test(plain)) {
      preposition = plain;
    } else if (!found && adjectives.length < 2 && !prepositions.test(plain) &&
        (adjective().test(word.trimEnd()) || shared.has(sharedKey(word)))) {
      adjectives.unshift(word.trimEnd());
    } else {
      break;
    }
    length += word.length;
    words.pop();
    if (preposition) break;
  }
  return complete && words.length > 0
    ? undefined
    : {preposition, determiner: found, contracted, adjectives, length};
}

export const fold = (value: string): string => lower(value)
  .replace(/[äöü]/gu, (umlaut) => umlaut === "ä" ? "a" : umlaut === "ö" ? "o" : "u");
// Hier ist das Geschlecht meist selbst gemeint, oder es sind Tiere.
export const natural =
  /(?:konig|prinz|graf|herzog|furst|baron|kaiser|gott|freund|(?<!ehe)gatt|gemahl|enkel|schwager|held|low|aff|bar|wolf|hund|fuchs|hirt|jud|braut|elefant|gepard|leopard|(?<!r)tiger|panther|drach|fasan|esel|storch|hirsch|pfau|hamster|delfin)$/u;
const occupationStem = /(?:kauf|haupt|fach|kamera|feuerwehr|ombuds|vertrauens|schieds)$/u;
// Ohne Artikel belegt nur eine typische Personenendung das Paar:
// `Benzin / Benz`, `Chlor oder Chlorin` und `Florentin oder Florent` nicht.
const typicalPerson =
  /^(?!(?:schwer|florent|valent|alexander)$)(?:(?=.{6}).*(?:[^aeiou]er|ier|uer|eier|[tsij]or|eur|ist|ent|ant|eut|olog|agog)|.*(?:expert|autor|kund|olleg|arzt|koch|anwalt|rat|wirt|amt|dekan|(?:sol|kandi)dat|diplomat|advokat|stipendiat|logopad|pat|bot|lots|zeug|schutz|schoff|genoss|gehilf|schmied|chirurg|liturg|diakon|architekt|wart|vorfahr|pilot|notar|coach|chef|maler|leser|tutor|nomad|(?:tor|irm|vis|lit|prob)and))$/u;

function splitFeminine(noun: string): {stem: string; mann: boolean} | undefined {
  const word = fold(noun);
  const occupation = /^(.*)frau$/u.exec(word)?.[1];
  if (occupation !== undefined) {
    return occupationStem.test(occupation) ? {stem: occupation, mann: true} : undefined;
  }
  const stem = /^(.{3,})in$/u.exec(word)?.[1];
  return stem === undefined || natural.test(stem) ? undefined : {stem, mann: false};
}

// Männliche Oberfläche zur weiblichen Form; `-kunde` wird ergänzt.
export function masculineFor(feminine: string, masculine: string): string | undefined {
  const parts = splitFeminine(feminine);
  if (!parts) return undefined;
  // Ein Messebauer ist kein Landwirt, und „Bauerin“ allein ist kein Wort.
  if (/bauer(?:in|n|s)?$/u.test(fold(feminine)) &&
      (/bäuerin$/iu.test(feminine) ? !/(?:^|-|bio|jung|klein|berg|öko|milch)bäuerin$/iu.test(feminine) : /^bauerin$/iu.test(feminine))) return undefined;
  const shortened = masculine.startsWith("-");
  if (/(?:ärzt|köch|anwält)$/iu.test(masculine)) return undefined;
  const surface = fold(shortened ? masculine.slice(1) : masculine);
  if (parts.mann) {
    const stem = /^(.*)mann(?:s|es)?$/u.exec(surface)?.[1];
    if (stem === undefined || !(shortened ? parts.stem.endsWith(stem) : parts.stem === stem)) return undefined;
    return shortened ? feminine.slice(0, parts.stem.length - stem.length) + lower(masculine.slice(1)) : masculine;
  }
  const endings = /er$/u.test(parts.stem) ? /^(?:er)?s?$/u : /amt$/u.test(parts.stem) ? /^e[nrs]?$/u : /^(?:e?s|e?n|e)?$/u;
  for (let cut = surface.length; cut >= 3; cut -= 1) {
    const stem = surface.slice(0, cut);
    if (surface.length - cut > 3) break;
    if (!endings.test(surface.slice(cut)) || !(shortened ? parts.stem.endsWith(stem) : parts.stem === stem)) continue;
    if (!shortened) return masculine;
    // Umlaute sind vereinheitlicht, die Länge bleibt dabei gleich.
    const prefix = feminine.slice(0, parts.stem.length - stem.length);
    return prefix + (prefix.endsWith("-") ? masculine.slice(1) : lower(masculine.slice(1)));
  }
  return undefined;
}

// `der Arzt oder die Ärztin, die Sie behandelt`: Der Nebensatz passt nur zur
// weiblichen Hälfte, und „beide“ zählt zwei. `Heißt es Arzt oder Ärztin?`
// fragt nach den Wörtern selbst.
// `…, die Dosis zu prüfen` und `Fragen Sie …, welche Mittel helfen` sind keine
// Relativsätze.
const relativeAfter =
  /^,\s+(?:die|deren|welche|beide|(?:bei|mit|von|zu|aus|nach)\s+der\s+(?:Sie|du|ihr|man|er|sie|ich|wir))(?!\p{L})/u;
const infinitiveAfter = /^,\s+die\s[^,.;:!?]*?\s(?:zu\s+\p{Ll}+n|\p{Ll}{2,}zu\p{Ll}+en)(?!\p{L})/u;
const asksBefore = /(?<!\p{L})(?:frag|wiss|weiß|erklär|sag|besprech|klär)\p{Ll}*(?!\p{L})/iu;
export const clauseNeedsPair = (following: string, before: string): boolean =>
  relativeAfter.test(following) && !infinitiveAfter.test(following) &&
  !(/^,\s+welche\s/u.test(following) && asksBefore.test(before));
export const asksForWord = (before: string): boolean =>
  /(?<!\p{L})(?:heißt\s+(?:es|das)|(?:sagt|schreibt)\s+man)(?:\s+(?:nun|jetzt|eigentlich|richtig))?:?\s+(?:(?:der|die|das|ein|eine)\s+)?$/iu.test(before);

const adjectiveStem = (word: string): string => word.replace(/e[nrs]?$/u, "");

function inflect(word: string, masculineDeterminer: string): string {
  // `Tiroler`, `Hamburger`: von Orten abgeleitet, ungebeugt.
  if (/er$/u.test(word)) return word;
  const ending = /^(?:der|(?:jed|dies|welch|jen)er)$/u.test(masculineDeterminer) ? "e"
    : /(?:en|em|es|den|dem|des)$/u.test(masculineDeterminer) ? "en" : "er";
  return adjectiveStem(word) + ending;
}

export const matchCase = (source: string, value: string): string =>
  /^\p{Lu}/u.test(source) ? value.charAt(0).toLocaleUpperCase(locale) + value.slice(1) : value;

// `Verein | Trainerin | Trainer | Kontakt`: Mehrere Striche trennen Spalten.
export const barSeparatesCells = (input: string, start: number, end: number): boolean =>
  /\|[^\n]*$/u.test(input.slice(Math.max(0, start - 60), start)) || /^[^\n]*\|/u.test(input.slice(end, end + 60));

// Steht ein Adjektiv nur bei einer Hälfte, gilt es nicht sicher für beide:
// `eine schwangere Mitarbeiterin oder ein Mitarbeiter`, `eine Ärztin oder ein
// anderer Arzt`. Diese Beiwörter beschreiben die Rolle und gehen mit.
const sharedAdjective =
  /^(?:behandelnd|niedergelassen|rechtlich|zuständig|betroffen|betreffend|jeweilig|gewählt|bestellt|beauftragt|verantwortlich|gesetzlich|berechtigt|bevollmächtigt|gekürt|beurlaubt|ehrenamtlich|hauptamtlich|unterrichtend|leitend|amtierend|persönlich|erfahren|engagiert|spezialisiert|qualifiziert|geeignet|passend|zugelassen|unabhängig|professionell|bestimmt|zertifiziert|ausgebildet|eingetragen|bisherig|künftig|zukünftig|renommiert|potenziell|potentiell|motiviert|kompetent|geprüft|gelernt|geschult|geschätzt|approbiert|versiert|fachkundig|sachkundig|ausgewählt|benannt|vertraut|diensthabend|hauptberuflich|freiberuflich|selbstständig|selbständig|examiniert)$/u;
// Steht das Beiwort vor der ersten Hälfte, gilt es für beide, außer es
// beschreibt nur diesen einen Menschen.
const ownAdjective =
  /^(?:schwanger|stillend|weiblich|männlich|ander|alleinerziehend|alleinstehend|verwitwet|ledig|verheiratet|geschieden|erst|zweit|dritt|letzt|einzig|ehemalig|früher|damalig|heutig|jung|jünger|alt|älter|\p{L}*jährig)$/u;
const welcome = /^(?:lieb|verehrt|geschätzt|geehrt|wert)$/iu;
const everyone = /^(?:jed|kein)/u;
const phraseEnds = /^\s*(?:[.,;:!?)]|$|(?:oder|bzw\.|über|nach|vor|zu|zum|mit|für|wenn|bitte)(?!\p{L}))/u;
// Ohne Artikel darf vor `Ärztin oder Arzt` kein weibliches Beiwort stehen.
const bareStart = /(?:^|[.;:!?(|•–„"“»\n,]|(?<![\p{L}\p{M}])(?:als|wie|für|von|durch|oder|an|per|pro|je|ohne|mit|bei|zu|und|sowie|Sie\s+sind|ich\s+bin|du\s+bist))\s*$/iu;
// `Muss ich Solar-Kundin oder -Kunde sein?`: Nur ein gebeugtes Wort davor
// könnte zur weiblichen Hälfte gehören.
// `(1) 1Die Dekanin oder der Dekan`: hochgestellte Satznummer am Wort.
const sentenceNumber = /(?<=^|\s)\d{1,2}(?=\p{Lu}\p{Ll})/gu;
const openingMark = /(?<=^|\s)[(„“"»«]/gu;
const inflectedBefore = /(?:\p{L}e[nmrs]?|zur|zum)\s*$/iu;
// `kann Botschafterin oder Botschafter werden`, `wenn Sie Kundin oder -Kunde sind`
const plainBefore =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(?:(?!\p{L}*e[nmrs]?\s|zu[mr]\s|(?:vo|bei|a|i)m\s|\p{L}*(?:ein|ihr|unser|euer)\s|frau\s|herr\s)\p{Ll}+|Sie|Beruf|zwischen|werden|möchten?|können|müssen)\s+$`, "u");
const listStart = /(?:^|[.;:!?(|•–„"“»\n,]|(?<![\p{L}\p{M}])(?:als|wie|für|von|durch|oder|an|per|pro|mit|bei|je|und|ohne|zu|Beruf|Sie\s+sind|ich\s+bin|du\s+bist))\s*$/iu;
const listContinues = /^(?:\s*(?:$|[.;:!?)\]“”"»…&\/\n|–]|\(engl)|\s*,\s*(?:$|\p{Lu})|\s+(?:und|oder|sowie|bzw\.|beziehungsweise)\s)/u;
// `Ausbildung zur Masseurin und zum Masseur`, `der Beruf der Lehrerin und des
// Lehrers`: Ein Beruf, nicht zwei Menschen.
const roleBefore =
  /(?:ausbildung(?:en)?|bildung(?:en)?|schulung(?:en)?|lehrgang|studium|qualifizierung|qualifikation|fortbildungsmaßnahme|ausbildungsordnung|berufs?|berufsbild(?:s|es)?|berufsbezeichnung|lehre|ehrenamt(?:s|es)?|lehrabschluss|ausbildungskonzept|prüfung(?:en)?|weg|lehrberuf(?:s|es)?|meisterprüfung|abschlussprüfung)\s+$/iu;
// `Zu den Fertigkeiten des Schlossers und der Schlosserin gehören …`
// `der Beruf der Lehrerin und des Lehrers`; `der Weg der Läuferin und des
// Läufers` meint zwei Menschen.
const jobTitleBefore =
  /(?:berufs?|berufsbild(?:s|es)?|berufsbezeichnung|ausbildungsordnung|lehrberuf(?:s|es)?|ehrenamt(?:s|es)?)\s+$/iu;
export const namesRole = (outer: string, masculineDeterminer: string): boolean =>
  (/^(?:des|eines)$/iu.test(masculineDeterminer) ? jobTitleBefore : roleBefore).test(outer);
const dutiesBefore = /(?:fertigkeiten|tätigkeiten|aufgabengebiet|aufgabenbereich|aufgaben|berufsalltag|arbeitsalltag)\s+$/iu;
const officeHolder = /(?:sprecher|präsident|minister|vorsitz|könig|kaiser|fürst|herzog|prinz|schirmherr|meister|leiter)/iu;
// `Tätigkeit als Ärztin und Arzt`, `Ausbildung als Köchin und Koch`
const workBefore =
  /(?<!\p{L})(?:Meldung|Registrierung|Abschluss|Tätigkeit|Ausbildung|Einsatz|Jobs?|Jobaussichten|Perspektiven|Berufsanfang|Berufseinstieg|Einstieg|Karriere|Anerkennung|Qualifikation|Bewerbung|Arbeit)\s+als\s+$/u;
// `Sie als Unternehmerin und Unternehmer`, `je Schülerin und Schüler`.
const readerBefore = lazyPattern(String.raw`(?<!\p{L})(?:(?:Sie|Ihnen|[Dd]u|[Dd]ich|[Dd]ir|[Mm]an|(?:Ihr|[Dd]ein)(?:e[nmrs]?)?\s+\p{Lu}\p{L}+)(?:\s+sich)?\s+als|[Jj]e|[Pp]ro)\s+$`, "u");
const readerAfter = /^\s[^.;:!?]{0,60}?(?<!\p{L})(?:Sie|Ihnen|du|dich|dir|man)(?!\p{L})/u;
const countsBoth =
  /^\s+(?:sind|haben|werden|müssen|können|sollen|sollten|wollen|dürfen|waren|hatten|wurden|bekommen|erhalten|bilden|kommen|gehen|stehen|sitzen|machen|arbeiten|leben|wohnen|spielen|tanzen|teilen|treffen|kamen|gingen|standen|saßen|bekamen|erhielten|laden|leiten)(?!\p{L})/u;
// `Ein Koch oder eine Köchin sind stressfest`, aber `was ein Koch … haben muss`
const isSubject = /^(?:der|dieser|jeder|jener|welcher|mancher|(?:[mdsk]?ein|ihr|unser|euer))$/iu;
const infinitiveFollows = /^\s+\p{Ll}+en\s+(?:muss|kann|soll|sollte|will|darf|möchte|könnte|dürfte|wird)(?!\p{L})/u;
// `Dann haben der oder die Vorsitzende …`, aber `Sie können ein Koch …`
const pluralVerbBefore = /(?<!(?<!\p{L})(?:[Ss]ie|[Ww]ir)\s+(?:\p{L}+\s+)?)(?<!\p{L})(?:[Hh]aben|[Ss]ind|[Mm]üssen|[Kk]önnen|[Ss]ollen|[Dd]ürfen)\s+$/u;
export const pluralVerbFollows = (masculineDeterminer: string, before: string, following: string): boolean =>
  isSubject.test(masculineDeterminer) && (pluralVerbBefore.test(before) || countsBoth.test(following) && !infinitiveFollows.test(following) &&
  // `Kann ein Koch oder eine Köchin kommen?`: Hier steht die Grundform.
  !/(?<!\p{L})(?:Sie|wir|[Kk]ann|[Mm]uss|[Ss]oll(?:te)?|[Dd]arf|[Ww]ill|[Ww]ird|[Mm]öchte|[Kk]önnte|[Ww]ürde|[Ll]ässt)\s[^.!?]*$/u.test(before));
// `Beste Darstellerin, Bester Darsteller`, `Sportlerin, Sportler, Mannschaft
// des Jahres`: zwei Auszeichnungen.
export const superlative = /(?:^best|(?<!^er|^ober|^näch|^höch|[eg]ein|^ern|^fe|gefa|gelö|gewüns|selb|bewus)st)e[nrsm]?$/iu;
export const award = /(?:sportler|darsteller|sieger)(?:in|n|s)*$/u;
// Nach einem Komma mit eigenem Artikel beginnt oft ein neuer Satz (`Das sagte
// die Trainerin, der Trainer widersprach`) oder eine Aufzählung (`die Klägerin,
// der Kläger und deren Anwalt`). Ein Paar ist es nur nach einem Verhältniswort
// und am Ende der Wortgruppe: `mit der Hausärztin, dem Hausarzt oder …`.
const pairEnds = /^(?:\s*(?:$|[.;:!?])|\s+(?:oder|bzw\.|beziehungsweise)\s)/u;
// `Die Nutzerin, der Nutzer kann …`: Am Satzanfang geht kein Satz voraus.
const singularVerbNext = /^\s+(?!(?:mit|nicht|jetzt|selbst|dort|erst|seit)(?!\p{L}))(?:kann|muss|soll|darf|will|wird|war|\p{Ll}+t)(?!\p{L})/u;
const namesTwo = (outer: string, first: Attributes, secondWords: string, following: string): boolean =>
  !(/(?:^|[.!?]\s+)$/u.test(outer) && /^(?:der|die|eine?)$/u.test(lower(first.determiner)) && /^(?:der|die|eine?)\s/u.test(secondWords) && singularVerbNext.test(following)) && (
  !first.preposition || /^(?!Ihr|Dein|Eue?r)\p{Lu}/u.test(secondWords) || !pairEnds.test(following));
const meansReader = (before: string, following: string): boolean =>
  readerBefore().test(before) || /(?:^|[.;:!?•\n]\s*)Als\s+$/u.test(before) && readerAfter.test(following);

// `Drogistin EFZ / Drogist EFZ`, `Gesundheits- und Krankenpflegerin oder
// Gesundheits- und Krankenpfleger`: gleicher Zusatz hinter oder vor beiden.
const repeatedSuffix =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{3,})(\s+(?:\(\p{Lu}[\p{L}. ]{1,14}\)|(?:für\s+)?\p{Lu}[\p{L}\d-]*(?:\s+\p{Lu}[\p{L}\d-]*)?))(\s*\/\s*|,\s+|\s+(?:oder|bzw\.|beziehungsweise)\s+)(\p{Lu}[\p{L}\p{M}-]{3,})\2(?![\p{L}\p{M}-])`, "gu");
const repeatedPrefix =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(?:(\p{L}{3,6})\s+)?(\p{Lu}[\p{L}\p{M}-]*-\s+(?:und|oder)\s+)(\p{Lu}[\p{L}\p{M}-]{3,})(?:\s*\/\s*|\s+(?:oder|bzw\.|beziehungsweise)\s+)(?:(\p{Ll}{3,6})\s+)?\2(\p{Lu}[\p{L}\p{M}-]{3,})(?![\p{L}\p{M}-])`, "gu");
// `der/des Patientin/Patienten`, `zum:zur Kaufmann:Kauffrau`.
const splitArticles =
  lazyPattern(String.raw`(?<![\p{L}\p{M}*:_/-])(\p{L}{3,6})([/*:_])(n|\p{L}{3,6})\s+(\p{Lu}[\p{L}\p{M}-]{3,})\s*[/*:_]\s*(\p{Lu}[\p{L}\p{M}-]{3,})(?![\p{L}\p{M}*_/(-]|:\S)`, "gu");

// `der Autor (oder die Autorin)`, `einen Schüler (bzw. eine Schülerin)`
const bracketed =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{2,})\s\((?:(?:oder|bzw\.|beziehungsweise)\s+(?:auch\s+|natürlich\s+)?(?:(?:d(?:ie|er)|(?:[mds])?einer?|Ihrer?)\s+)?|(?:die|der|einer?)\s+)(\p{Lu}[\p{L}\p{M}-]{3,}(?:in|frau))\)`, "gu");

// `Staatlich geprüfte Technikerin / Staatlich geprüfter Techniker`
const stateApproved =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(([Ss]taatlich)\s+(\p{Ll}{4,}t)e([rn]?)\s+)(\p{Lu}[\p{L}\p{M}-]{3,})(?:\s*\/\s*|,\s+|\s+(?:oder|bzw\.|beziehungsweise)\s+)[Ss]taatlich\s+\3e([rn]?)\s+(\p{Lu}[\p{L}\p{M}-]{3,})(?![\p{L}\p{M}-])`, "gu");

// `Ihren Arzt oder Apotheker bzw. Ihre Ärztin oder Apothekerin`
const doubledPair =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{3,})(\s+oder\s+)(\p{Lu}[\p{L}\p{M}-]{3,})\s+(?:bzw\.|beziehungsweise)\s+(?:Ihrer?|deiner?|einer?|die|der)\s+(\p{Lu}[\p{L}\p{M}-]{3,}in)\s+oder\s+(\p{Lu}[\p{L}\p{M}-]{3,}in)(?![\p{L}\p{M}-])`, "gu");

// Der männliche der beiden Artikel, wenn sie zueinander passen.
function masculineArticle(left: string, right: string): string | undefined {
  const expand = (word: string): readonly string[] => contractions.get(lower(word)) ?? ["", lower(word)];
  const [[firstPreposition, first], [secondPreposition, second]] = [expand(left), expand(right)] as [string[], string[]];
  if (firstPreposition !== secondPreposition) return undefined;
  return determinersMatch(first!, second!) ? matchCase(left, right)
    : determinersMatch(second!, first!) ? left : undefined;
}

function sameOccupation(left: string, right: string): string | undefined {
  const masculine = masculineFor(left, right) ?? masculineFor(right, left);
  return masculine !== undefined && typicalPerson.test(personStem(masculine === right ? left : right, masculine))
    ? masculine : undefined;
}

export function resolveMatchingPairs(source: string): TransformResult {
  let repeated = 0;
  const count = (match: string, value: string | undefined): string => {
    if (value === undefined) return match;
    repeated += 1;
    return value;
  };
  // Das feste „in“ zuerst: So findet die Suche die Stelle ohne Umwege.
  if (!/in(?:nen)?(?!\p{L})(?<=\p{Lu}[\p{Ll}-]+)/u.test(source)) return resolveArticlePairs(source);
  const aligned = resolveAlignedPairs(source);
  repeated = aligned.replacements;
  let input = aligned.text
    .replace(repeatedSuffix(), (match: string, left: string, suffix: string, link: string, right: string, offset: number, whole: string) => {
      const outside = whole.slice(Math.max(0, offset - 20), offset);
      const fits = link.startsWith(",")
        ? listStart.test(outside) && listContinues.test(whole.slice(offset + match.length, offset + match.length + 20))
        : bareStart.test(outside) || link.trim() === "/" && !inflectedBefore.test(outside);
      const noun = fits ? sameOccupation(left, right) : undefined;
      return count(match, noun && noun + suffix);
    });
  if (/-\s+(?:und|oder)\s/u.test(input)) input = input
    .replace(repeatedPrefix(), (match: string, word: string | undefined, prefix: string, left: string, article: string | undefined, right: string, offset: number, text: string) => {
      const noun = sameOccupation(left, right);
      if (!noun) return match;
      if (word && article) {
        const masculine = masculineArticle(word, article);
        return count(match, masculine && `${masculine} ${prefix}${noun}`);
      }
      const before = text.slice(Math.max(0, offset - 20), offset) + (word ? `${word} ` : "");
      return count(match, !article && bareStart.test(before) ? (word ? `${word} ` : "") + prefix + noun : undefined);
    });
  if (/\s(?:bzw\.|beziehungsweise)\s/u.test(input)) input = input
    .replace(doubledPair(), (match: string, first: string, link: string, second: string, firstFeminine: string, secondFeminine: string) =>
      count(match, masculineFor(firstFeminine, first) && masculineFor(secondFeminine, second) ? first + link + second : undefined));
  if (/taatlich[^.]+taatlich/u.test(input)) input = input
    .replace(stateApproved(), (match: string, lead: string, state: string, adjective: string, firstEnding: string, first: string, secondEnding: string, second: string) =>
      count(match, firstEnding === "" && secondEnding !== "" && masculineFor(first, second) ? `${state} ${adjective}e${secondEnding} ${second}`
        : secondEnding === "" && firstEnding !== "" && masculineFor(second, first) ? lead + first : undefined));
  if (input.includes(" (")) input = input
    .replace(bracketed(), (match: string, left: string, right: string, offset: number, text: string) =>
      // `Caroline Neuber (die Neuberin)`
      count(match, !(/\((?:die|der|ein)/u.test(match) && /\p{Lu}\p{Ll}+\s$/u.test(text.slice(Math.max(0, offset - 20), offset))) &&
        masculineFor(right, left) && typicalPerson.test(personStem(right, left)) ? left : undefined));
  if (/[\/*:_](?:n|\p{L}{3,6})\s+\p{Lu}/u.test(input)) input = input
    .replace(splitArticles(), (match: string, first: string, _sign: string, second: string, left: string, right: string) => {
      const article = second === "n" ? /^eine$/iu.test(first) ? `${first}n` : undefined : masculineArticle(first, second);
      const noun = article && (masculineFor(left, right) ?? masculineFor(right, left));
      return count(match, noun && `${article} ${noun}`);
    });
  const result = resolveArticlePairs(input);
  return {text: result.text, replacements: result.replacements + repeated};
}

function resolveArticlePairs(input: string): TransformResult {
  let text = "";
  let cursor = 0;
  let replacements = 0;
  pairPattern().lastIndex = 0;
  for (let match = pairPattern().exec(input); match; match = pairPattern().exec(input)) {
    const [whole, left, connector] = match as unknown as [string, string, string];
    let [,,, attributes, right] = match as unknown as [string, string, string, string, string];
    let end = match.index + whole.length;
    let result = resolvePair(input, match.index, cursor, left, connector, attributes, right, end);
    // `/ Juristischer Mitarbeiter`: Das große Beiwort ist noch nicht das Hauptwort.
    const before = input.slice(Math.max(cursor, match.index - 40), match.index).trimEnd().replace(/\.$/u, "");
    const repeated = before.endsWith(right) && /^\s?$/u.test(before.charAt(before.length - right.length - 1));
    for (let more = 0; !result && more < 2 && (repeated || capitalAdjective().test(right)) || !result && more < 1 && /-\p{Lu}/u.test(right); more += 1) {
      nextNoun().lastIndex = end;
      const next = nextNoun().exec(input);
      if (!next) break;
      attributes += right + next[1]!;
      right = next[2]!;
      end = nextNoun().lastIndex;
      result = resolvePair(input, match.index, cursor, left, connector, attributes, right, end);
    }
    if (!result) {
      // Der rechte Teil kann zugleich der linke des nächsten Paars sein.
      pairPattern().lastIndex = Math.max(match.index + left.length, match.index + whole.length - match[4]!.length);
      continue;
    }
    text += input.slice(cursor, result.start) + result.text;
    cursor = end;
    replacements += 1;
  }
  return replacements === 0 ? {text: input, replacements} : {text: text + input.slice(cursor), replacements};
}

function resolvePair(
  input: string, offset: number, cursor: number,
  left: string, connector: string, attributes: string, right: string, end: number
): {start: number; text: string} | undefined {
  if (!/(?:in|frau)$/iu.test(left) && !/(?:in|frau)$/iu.test(right)) return undefined;
  const feminineLeft = !right.startsWith("-") || splitFeminine(left) !== undefined;
  const fromRight = feminineLeft ? masculineFor(left, right) : undefined;
  const fromLeft = fromRight === undefined && matchesShortened(left, right);
  if (fromRight === undefined && !fromLeft) return undefined;

  const before = input.slice(Math.max(cursor, offset - 80), offset);
  const firstWords = before.replace(openingMark, " ").replace(sentenceNumber, (digits) => " ".repeat(digits.length)).match(/\S+\s+/gu) ?? [];
  const secondWords = attributes.match(/\S+\s+/gu) ?? [];
  const second = parseAttributes([...secondWords], true, new Set(firstWords.slice(-4).flatMap((word) => [sharedKey(word), lower(word.trimEnd())])));
  if (!second) return undefined;
  const first = parseAttributes(firstWords, false, new Set(secondWords.map(sharedKey)))!;

  if (input.slice(offset - first.length, offset).search(openingMark) >= 0) return undefined;
  const feminine = fromRight !== undefined ? first : second;
  const masculine = fromRight !== undefined ? second : first;
  const both = first.determiner !== "" && second.determiner !== "";
  if (both && !determinersMatch(feminine.determiner, masculine.determiner)) return undefined;
  if (second.determiner && !first.determiner) return undefined;
  if (second.preposition && second.preposition !== first.preposition) return undefined;

  // „und“ meint nur bei `jede … und jeder …` nicht zwei Menschen, ein Komma
  // verbindet nur dort und in der Anrede.
  const outer = before.slice(0, before.length - first.length);
  const every = both && (everyone.test(first.determiner) || first.adjectives.includes("jeden"));
  const reader = attributes === "" && meansReader(before, input.slice(end, end + 90));
  const link = connector.trim();
  // `wünsche ich dir, lieber Leser, liebe Leserin, einen schönen Tag`
  const welcomes = !both && [first, second].every((side) => side.adjectives.length === 1 && welcome.test(adjectiveStem(side.adjectives[0]!)));
  const following = input.slice(end, end + 90);
  if (/^,?\s*und$/u.test(link) && !every && !(both
    ? (namesRole(outer, masculine.determiner) || dutiesBefore.test(outer) && !officeHolder.test(left)) && !/^e?in/u.test(first.determiner)
    : reader || attributes === "" && workBefore.test(before) && !officeHolder.test(left))) return undefined;
  // `mit der Hausärztin, dem Hausarzt oder …`, `als Händlerin, Händler oder …`
  // `Lehrerin, Lehrer und Kinder` zählt auf.
  if (link === "," && !every && !both && !welcomes && (!second.preposition && !listContinues.test(following) || /^\s+(?:und|sowie)\s/u.test(following))) return undefined;
  if (/^(?:,|,?\s*und)$/u.test(link) && !every && !reader && countsBoth.test(following) ||
      both && pluralVerbFollows(masculine.determiner, outer, following) ||
      link === "und" && /^\s+(?:gemeinsam|beide|zusammen)(?!\p{L})/u.test(following) ||
      link === "," && !every && both && namesTwo(outer, first, attributes, following) ||
      /^[,/]$/u.test(link) && (award.test(fold(left + right)) || [...first.adjectives, ...second.adjectives].some((word) => superlative.test(word)))) {
    return undefined;
  }

  if (feminine.adjectives.length > 0 && masculine.adjectives.length > 0 &&
      lower(feminine.adjectives.map(adjectiveStem).join(" ")) !== lower(masculine.adjectives.map(adjectiveStem).join(" "))) return undefined;

  if (both && feminine.adjectives.length !== masculine.adjectives.length &&
      ![...feminine.adjectives, ...masculine.adjectives].every((word) => sharedAdjective.test(adjectiveStem(word)) ||
        second.adjectives.length === 0 && /^(?:oder|bzw\.|beziehungsweise)$/u.test(link) && !ownAdjective.test(adjectiveStem(word)))) return undefined;
  if (fromLeft && clauseNeedsPair(input.slice(end, end + 160), before) || asksForWord(before) ||
      /(?<!\p{L})W(?:ort|örtern?)\s+[„“"»]$/u.test(before.slice(0, before.length - first.length))) return undefined;

  if (fromLeft) {
    if (second.adjectives.length > first.adjectives.length) return undefined;
    if (link === "," && !both && !welcomes && !listStart.test(before)) return undefined;
    if (!both && !typicalPerson.test(personStem(right, left))) return undefined;
    return {start: offset, text: left};
  }

  if (both) {
    const adjectives = masculine.adjectives.length > 0 ? masculine.adjectives
      : feminine.adjectives.map((word) => inflect(word, masculine.determiner));
    const start = offset - first.length;
    const words = attributes.trim().split(/\s+/u);
    const leading = second.preposition || !first.preposition
      ? words.slice(0, words.length - second.adjectives.length)
      : first.contracted && second.determiner === "dem"
        ? [first.preposition === "bei" ? "beim" : first.preposition === "von" ? "vom" :
          first.preposition === "zu" ? "zum" : first.preposition === "an" ? "am" : "im"]
        : [first.preposition, ...words.slice(0, words.length - second.adjectives.length)];
    return {start, text: matchCase(input.slice(start), [...leading, ...adjectives, fromRight!].join(" "))};
  }

  if (first.determiner || first.preposition !== second.preposition || first.adjectives.length !== second.adjectives.length ||
      !first.preposition && !typicalPerson.test(personStem(left, right))) return undefined;
  const start = offset - first.length;
  // `als Gesundheits- und Krankenpflegerin oder -pfleger`
  const outside = input.slice(Math.max(0, start - 60), start).replace(/\p{Lu}[\p{L}-]*-\s+(?:und|oder)\s+$/u, "");
  if (!first.preposition && !welcomes && !(link === "," ? listStart : bareStart).test(outside) &&
      !(link !== "," && (plainBefore().test(outside) || right.startsWith("-") && !inflectedBefore.test(outside)))) return undefined;
  return {start, text: matchCase(input.slice(start),
    [...(first.preposition ? [first.preposition] : []), ...second.adjectives, fromRight!].join(" "))};
}

function matchesShortened(masculine: string, feminine: string): boolean {
  if (!feminine.startsWith("-")) return masculineFor(feminine, masculine) !== undefined;
  const parts = splitFeminine(feminine.slice(1));
  if (!parts || parts.stem.length < 4 && !parts.mann) return false;
  const surface = fold(masculine);
  return (parts.mann ? new RegExp(`${parts.stem}manne?s?$`, "u") : new RegExp(`${parts.stem}(?:e?s|e?n|e)?$`, "u")).test(surface);
}

function personStem(feminine: string, masculine: string): string {
  return splitFeminine(feminine.replace(/^-/u, ""))?.mann ? "kund" :
    fold(feminine).replace(/in$/u, "") || fold(masculine);
}

// `Feuerwehrfrauen und -männer`, `Krankenschwester/-pfleger`,
// `jedermann und jedefrau`.
const occupationPlurals =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]*?(?:fach|kauf|kamera|wehr|schieds|haupt|sob|enob|vertrauens|wahl|geschäfts|boots|see|staats|müll|bar|neben)|Schieds|Kamera|Fach|Kauf|Ob|Wahl|Geschäfts|Boots|See|Staats|Müll|Bar|Neben|Vertrauens)(männern?|frauen)(?:\s+(?:und|oder|sowie|bzw\.|beziehungsweise)\s+|\s*\/\s*)(-?|\p{Lu}[\p{L}\p{M}-]*?)(männern?|frauen)(?![\p{L}\p{M}-])`, "gu");
// `Ratsfrauen und Ratsherren`
const councilPairs = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(?:(Ratsherren)(?:\s+(?:und|oder)\s+|\s*\/\s*)(?:-|Rats)frauen|Ratsfrauen(?:\s+(?:und|oder)\s+|\s*\/\s*)(Ratsherren))(?![\p{L}\p{M}-])`, "gu");
const nursePairs =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])((?:\p{Lu}\p{Ll}*k|K)ranken)(schwestern?|pflegern?)(?:\s+(?:und|oder|sowie|bzw\.|beziehungsweise)\s+|\s*\/\s*)(-?|(?:\p{Lu}\p{Ll}*k|K)ranken)(schwestern?|pflegern?)(?![\p{L}\p{M}-])`, "gu");
// `Coiffeuse/Coiffeur`, `eine Masseuse oder einen Masseur`
const euseWord = String.raw`(\p{Lu}\p{Ll}*(?:ff|ss|fl|is))`;
const eusePairs = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(?:((?:eine[rn]?|die|der)\s+)?${euseWord}eusen?(?:\s+(?:und|oder|bzw\.)\s+|\s*\/\s*)((?:eine[nms]?|de[rnms])\s+)?\2(eur(?:en?|s)?)|${euseWord}(eur(?:en?|s)?)(?:\s+(?:und|oder|bzw\.)\s+|\s*\/\s*)((?:eine[rn]?|die|der)\s+)?\5eusen?)(?![\p{L}\p{M}-])`, "gu");
const everyman = lazyPattern(String.raw`(?<![\p{L}\p{M}-])([Jj]edermann)(?:\s*[\/&]\s*|\s+(?:und|oder)\s+)(?:-|[Jj]eder?)?frau(?![\p{L}\p{M}-])|(?<![\p{L}\p{M}-])([Jj])ederfrau(?:\s*[\/&]\s*|\s+(?:und|oder)\s+)(?:-|[Jj]eder)?mann(?![\p{L}\p{M}-])`, "gu");
// `Bootsfrau oder Bootsmann`, `Nebenmann oder -frau`
const singleOccupation =
  lazyPattern(String.raw`(?<![\p{L}\p{M}-])(Boots|Neben|Müll|Bar|Kamera|Fach|Haupt|Ob)(mann|frau)\s+(?:oder|bzw\.)\s+(?:-|\1)(mann|frau)(?![\p{L}\p{M}-])`, "gu");
const lordsAndLadies = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(Bau|Rats)(herren|frauen)(?:\s+(?:und|oder)\s+|\s*\/\s*)(?:-|\1)(herren|frauen)(?![\p{L}\p{M}-])`, "gu");
// Paare mit fremder Endung
const foreignPairs = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(?:(?:Alumnae|Emeritae|Magistra|Stewardessen|Stewardess)(?:\s+(?:und|oder)\s+|\s*\/\s*)(Alumni|Emeriti|Magister|Stewards?)|(Alumni|Emeriti|Magister|Stewards?)(?:\s+(?:und|oder)\s+|\s*\/\s*)-?(?:Alumnae|Emeritae|Magistra|Stewardessen|Stewardess|ae))(?![\p{L}\p{M}-])`, "gu");

export function resolveOccupationPlurals(input: string): TransformResult {
  if (!/männer|schwester|edermann|ederfrau|euse|Ratsfrauen|-frauen|herren|mann\s+(?:oder|bzw)|smann|Barmann|Alumna|Emerita|Magistra|Stewardess/u.test(input)) return {text: input, replacements: 0};
  let replacements = 0;
  const count = (value: string): string => { replacements += 1; return value; };
  const text = input
    .replace(occupationPlurals(), (match: string, stem: string, first: string, repeated: string, second: string) =>
      first.startsWith("m") === second.startsWith("m") || (repeated ? repeated !== "-" && repeated !== stem : !match.includes("/"))
        ? match : count(stem + (first.startsWith("m") ? first : second)))
    .replace(councilPairs(), (_match: string, first: string | undefined, second: string | undefined) => count(first ?? second!))
    .replace(nursePairs(), (match: string, stem: string, first: string, repeated: string, second: string, offset: number, source: string) => {
      const masculineFirst = first.startsWith("p");
      // Mit „und“ nur in der Mehrzahl und nicht vor einem Namen.
      if (/\s(?:und|sowie)\s/u.test(match) && (!/schwestern/u.test(match) ||
          /^\s+\p{Lu}\p{Ll}+\s+\p{Lu}\p{Ll}/u.test(source.slice(offset + match.length, offset + match.length + 60)))) return match;
      if (masculineFirst === second.startsWith("p") || (!/^-?$/u.test(repeated) && repeated !== stem)) return match;
      // `eine Krankenschwester oder Krankenpfleger`: Der Artikel passt nicht.
      if (!masculineFirst && !first.endsWith("n") &&
          /(?:\p{Ll}e|(?<!\p{L})(?:der|zur|einer?))\s+$/iu.test(source.slice(Math.max(0, offset - 16), offset))) return match;
      return count(stem + (masculineFirst ? first : second));
    })
    .replace(eusePairs(), (match: string, article: string | undefined, stem: string | undefined, second: string | undefined,
      ending: string | undefined, stemBefore: string | undefined, endingBefore: string | undefined) => {
      if (stemBefore) return /\sund\s/u.test(match) && !/eure/u.test(match) ? match : count(stemBefore + endingBefore!);
      if (Boolean(article) !== Boolean(second) || /\sund\s/u.test(match) && !/eure/u.test(match)) return match;
      return count(matchCase(match, `${second ?? ""}${stem}${ending}`));
    })
    .replace(everyman(), (match: string, first: string | undefined, letter: string | undefined, offset: number, source: string) =>
      countsBoth.test(source.slice(offset + match.length, offset + match.length + 20)) ? match : count(first ?? `${letter}edermann`))
    .replace(singleOccupation(), (match: string, stem: string, first: string, second: string) => first === second ? match : count(`${stem}mann`))
    .replace(lordsAndLadies(), (match: string, stem: string, first: string, second: string) => first === second ? match : count(`${stem}herren`))
    .replace(foreignPairs(), (match: string, first: string | undefined, second: string | undefined) =>
      /\sund\s/u.test(match) && /Magist|Stewards?(?:ess)?\s+und/u.test(match) && !/essen/u.test(match) ? match : count(first ?? second!));
  return {text, replacements};
}
