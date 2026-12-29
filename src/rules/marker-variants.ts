import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { mapKnownPlural } from "./known-plural-separators";
import { mapMappedPlural } from "./mapped-plural-separators";
import { mapSingular } from "./singular-context";
import { isMasculinePerson, isNominalizedPerson } from "./masculine-person";

/*
 * Seltene Schreibweisen des Genderzeichens, alle an einer Stelle:
 * `Bürger|innen`, `Kollegïnnen`, `Expert/inn/en`, `Mitarbeiter-innen`,
 * `Trainer /-innen`, `Kund: innen`, `Expertin*innen`, `Schüler**innen`.
 * Hier entsteht nur die gewöhnliche Form (`Bürger:innen`); Fall und Mehrzahl
 * bestimmen danach die üblichen Regeln. Umgeschrieben wird nur bei bekannter
 * Personenbezeichnung. Tippfehler im Wort selbst werden nicht gesucht.
 */

export function isKnownStem(stem: string): boolean {
  return (mapKnownPlural(stem) ?? mapMappedPlural(stem)) !== undefined;
}

export function stemForInflected(word: string): {stem: string; compound: boolean} | undefined {
  const lower = word.toLocaleLowerCase("de-DE");
  for (const cut of [2, 1]) {
    const stem = word.slice(0, -cut);
    if (stem.length < 3) continue;
    const plural = (mapMappedPlural(stem) ?? mapKnownPlural(stem))?.toLocaleLowerCase("de-DE");
    if (plural && plural !== stem.toLocaleLowerCase("de-DE") &&
        (plural === lower || `${plural}n` === lower)) return {stem, compound: false};
  }
  // A compound the plural lexicon does not list, written as its masculine
  // nominative (`Medizinpädagoge/-in` from `Medizinpädagog`).
  const stem = word.slice(0, -1);
  if (stem.length >= 3 && word.endsWith("e") &&
      mapSingular(stem, "nominative")?.toLocaleLowerCase("de-DE") === lower) return {stem, compound: true};
  return undefined;
}

// `Patient/ innen` wird `Patient:innen`. In `mit Ärzten/ innen` steht die
// fertige Mehrzahl samt Fall schon da, nur das Zeichen fällt weg.
function pluralForm(word: string): string | undefined {
  if (isKnownStem(word)) return `${word}:innen`;
  if (word.endsWith("ern") && isKnownStem(word.slice(0, -1))) return word;
  const inflected = stemForInflected(word);
  if (!inflected) return undefined;
  return inflected.compound ? `${inflected.stem}:innen` : word;
}

// `Kund`, `Patient`: Das Wort selbst ist nicht die Mehrzahl.
// `Gerät innen`, `Sweatshirt innen` enden nur zufällig wie Rat und Hirt.
const thingLikePerson = /(?:gerät|vorrät|shirt)$/iu;

function hasOwnPlural(noun: string): boolean {
  if (thingLikePerson.test(noun)) return false;
  const plural = mapMappedPlural(noun);
  return plural !== undefined && plural !== noun;
}

const word = String.raw`(?<![\p{L}\p{M}\d_.\/%=@#$\\-])(\p{Lu}[\p{L}\p{M}’'-]*?\p{Ll})`;
const end = String.raw`(?![\p{L}\p{M}\d_@])`;

// `Kolleg(inn)en`, `Mitarbeiter\*innen` (maskierter Stern).
const bracketInnPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]{3,})\(inn\)en(?![\p{L}\p{M}])`, "gu");
const escapedMarkerPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]{3,})\\([*_])(innen|in)(?![\p{L}\p{M}])`, "gu");
// `Expert/inn/en`, `Architekt-inn-en`
const splitEndingPattern = lazyPattern(String.raw`${word}([:*_.\/-])inn\2e\2?n`, "gu");
// `Bürger|innen`, `Mentor°innen`, `Nutzer;innen`, `Partner\innen`; nicht die
// Spalten `Halter|innen|außen` und der Pfad `Mitarbeiter\innen\liste.txt`
const rareSignPattern = lazyPattern(String.raw`${word}[|°˙;\\+´¬]-?[Ii]nnen${end}(?![|;\\])`, "gu");
// `Schüler**innen`, `Vertreter*:innen`, `Kollegen,-innen`
const stackedSignPattern = lazyPattern(String.raw`${word}(?=[:*_\/·•,-]*[:*_,])[:*_\/·•,-]{2,6}[Ii]nnen${end}`, "gu");
// `Besucher/‑innen` mit geschütztem Bindestrich oder Gedankenstrich
const typographicHyphenPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])([\p{L}\p{M}’'-]{3,})\/[‐‑–](innen|in)(?![\p{L}\p{M}])`, "gu");
// `Kollegïnnen`, `Autorïn`
const diaeresisPattern = lazyPattern(String.raw`${word}[ïîì]n(nen)?${end}`, "gu");
// `Expertin*innen`, `Patientin/innen`: weibliche Form vor dem Zeichen.
const feminineStemPattern = lazyPattern(String.raw`${word}in(?:nen)?(?:[:*_·•]|\/-?)innen${end}`, "gu");
// `Mitarbeiter-innen`, `Lehrer-Innen`
const hyphenPattern = lazyPattern(String.raw`${word}-[Ii]nnen(?![\p{L}\p{M}\d_@-]|\.\p{Ll})`, "gu");
// `Trainer /-innen`, `Patienten/ innen`, `Einsteiger* innen`, `Trainer -innen`
const spacedSignPattern = lazyPattern(String.raw`${word}(?: ?[\/*_] -?| [\/*:_]-?| -)innen${end}`, "gu");
const spacedColonPattern = lazyPattern(String.raw`${word}: innen${end}`, "gu");
// `Kolleg innen`, `Patient innen`: Ohne Zeichen nur, wenn die Mehrzahl
// anders lautet als das Wort davor.
const spaceOnlyPattern =
  lazyPattern(String.raw`(?<![\p{L}\p{M}\d_.\/-])(\p{Lu}[\p{L}\p{M}-]+) [Ii]nnen(?![\p{L}\p{M}\d_])`, "gu");
const placeWord = /(?:er|mensch|gast|zeug|chef|(?<!aut)or)$/iu;
// `Nutzer innen und Nutzer`
const repeatedPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{3,}) innen(?=\s+und\s+(?:die\s+)?\1n?(?![\p{L}\p{M}]))`, "gu");

/*
 * Mit Leerzeichen oder Bindestrich kann „innen“ auch wirklich innen heißen:
 * `Holzleiter innen`, `Fahrer: innen und außen`, `Rauchmelder-innen`.
 */
const deviceStem =
  /(?<!preis|amts|würden|mandats|entscheidungs|hoffnungs|funktions|titel|leistungs|geheimnis|kostüm|fackel|perücken|jugend|gruppen|projekt|reise|abteilungs|schul|kita|kurs|team|bereichs|filial|übungs|spiel|chor|einrichtungs|tier|katzen|hunde|pferde|fahrzeug|aktien|brief|hilfe|spenden|zuwendungs|ski|marathon|langstrecken|begleit|buch)(?:leiter|halter|läufer|empfänger|drucker|rechner|schalter|stecker|behälter|träger|melder|taster|strahler|öffner|drücker)$/iu;
// `Position der Fahrer: innen.`: Ohne Fortsetzung bleibt „der Fahrer“ Einzahl.
const placeBefore = /(?:Position|Seite|Lage|Platz|Ort|Blick)\s+(?:der|des)\s+$/u;
// `Für die Zuschauer: innen gibt es Sitzplätze, draußen …`
const literalInside =
  lazyPattern(String.raw`^[^.!?\n]*(?<!\p{L})(?:[Aa]u(?:ß|ss)en|[Dd]rau(?:ß|ss)en|verboten|erlaubt|untersagt)(?!\p{L})|^\s+(?:wird|war|sitzen|(?!(?:mit|nicht|jetzt|seit|dort|selbst|erst|oft|fast|meist|direkt|weit|gut|bereit|gesamt|sonst)(?!\p{L}))\p{Ll}+t)(?!\p{L})`, "u");
const personGroupBefore =
  lazyPattern(String.raw`(?:(?<![\p{L}\p{M}])(?!(?:den|dem|ein|einen|einem)\s)\p{Ll}[\p{L}\p{M}]*|innen,|innen\s(?:und|oder|sowie)|(?<!\p{L})(?:Die|Der|Alle|Unsere|Ihre|Für|Von|Mit|Viele|Liebe))\s+$`, "u");
const personClauseAfter = /^(?:\s+(?:und|oder|sowie)\s+\p{Lu}|\s+(?:aus|mit|von|für|sind|haben|können|werden|der|des)\s|[.,;!?)]|$)/u;
// `Unsere Bewohner: innen durch Schulungen`: ein eindeutiger Mehrzahlartikel.
const pluralArticleBefore =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:[Dd]ie|[Aa]llen?|[Uu]nsere[nr]?|[Ii]hre[nr]?|[Vv]iele[nr]?|[Jj]unge[nr]?|[Mm]eine[nr]?)\s+$`, "u");
// `rund 180 künftigen Energieabnehmer: innen`, `Auch Musiker: innen`
const pluralBefore =
  lazyPattern(String.raw`(?<![\p{L}\p{M}])(?:\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|mehr|[Ee]inigen?|[Ww]enigen?|[Mm]ehreren?|[Vv]erschiedenen?|[Aa]nderen?|[Aa]uch|(?:Viertel|Hälfte|Drittel|Mehrheit) der|den \p{Ll}+en)\s+(?:(?:künftig|neu|jung|engagiert|erfahren)en?\s+)?$`, "u");
const wordAfter = /^\s+\p{L}/u;

// `Sachbearbeiter|in`: nur nach einer bekannten Person, sonst trennt der
// Strich zwei Tabellenzellen.
const barSingularPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}\d-])(\p{Lu}[\p{L}\p{M}-]{3,})\|in(?![\p{L}\p{M}\d_|-])`, "gu");
// `eine|n Apotheker|in`
const barEndingPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{L}{2,}e)\|([nr])(?=\s+(?:\p{Ll}+e[|\/][nr]\s+)?\p{Lu}[\p{L}\p{M}-]*\|in(?![\p{L}\p{M}]))`, "gu");
// `Junggesell(inn)enabschiede`
const bracketCompoundPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}])(\p{Lu}[\p{L}\p{M}-]{2,})\(inn\)en(?=\p{Ll}{3})`, "gu");
// `den Bürger: innen mehr Service`, `3.333 Mitarbeiter innen`: Diese Wörter
// meinen immer Menschen, das Zeichen fehlt oder steht frei.
const alwaysPerson =
  /(?:mitarbeiter|bürger|schüler|teilnehmer|verbraucher|mieter|einwohner|bewohner|besucher|zuschauer|lehrer|künstler|wissenschaftler|forscher|politiker|arbeitnehmer|arbeitgeber|unternehmer|anwohner|schützer|helfer|käufer|sparer|autofahrer|radfahrer|berater|trainer|partner|händler|anleger|auftraggeber|betreiber|entwickler|darsteller|besitzer|tierhalter|österreicher|dienstleister|krankenpfleger|quereinsteiger|sänger|nutzer|anwender|sportler)$/iu;
const manyBefore = /(?<![\p{L}\p{M}])(?:[2-9]|\d{2,}|\d[\d.]*\d|[Ll]iebe|[Vv]iele[nr]?)\s+$/u;
// `Bauarbeiter/ -in`, `Fachinformatiker / -in`, `Kollegen und -innen`
const spacedHyphenPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{2,})(?: ?\/ -| \/-)(in(?:nen)?)(?![\p{L}\p{M}-])`, "gu");
const joinedHyphenPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}-])(\p{Lu}[\p{L}\p{M}-]{2,})(?:,?\s+(?:und|oder|bzw\.|&)|,) -innen(?![\p{L}\p{M}-])`, "gu");
// `Elektroniker-in`, `Steuerberater (in)`; nicht `Trainer-in-Residence`.
const hyphenSeriesPattern = lazyPattern(String.raw`(?<=\p{Ll}-in\/)(\p{Lu}[\p{L}\p{M}]+)-in${end}`, "gu");
const hyphenSingularPattern = lazyPattern(String.raw`${word}(?:-in| \(in\))(?![\p{L}\p{M}\d_@-])`, "gu");
// `Ich suche eine Fahrer-in`: Der Fall bleibt offen, also bleibt alles stehen.
const unclearBefore = /(?:(?<!\p{L})(?:[Ee]ine|[Dd]ie|[Jj]ede|[Kk]eine|[Mm]eine|[Dd]eine|[Ss]eine|[Ii]hre|[Uu]nsere|[Aa]lle|[Vv]iele)\s|['‚‘„“"»«]|\p{L}-\s)$/u;
// `Bezieher (innen)`, `Radfahrer (innen)`
const spacedBracketPattern = lazyPattern(String.raw`${word} \(innen\)`, "gu");
// `SENIOREN*INNEN`, `ZAHNÄRZTE:INNEN`: Die Mehrzahl steht schon da.
const capitalPluralPattern = lazyPattern(String.raw`(?<![\p{L}\p{M}\d_])([\p{Lu}-]{3,}EN?)(?:[:*_·•]|\/-?)INNEN${end}`, "gu");
// `Teilnehmer’*innen`, `Gewinner/:in`
const quoteBeforeSign = lazyPattern(String.raw`${word}[’'‘]\*(innen|in)${end}`, "gu");
const doubledSingular = lazyPattern(String.raw`${word}(?:\/[:*_]|[:*_]\/-?)in${end}`, "gu");
// `Ärzt(inn)e(n)`, `Preisträger(in/innen)`, `Beamt(er/in)`
const bracketForms = lazyPattern(String.raw`${word}(?:\((?:inn\)en?\(?n?|in\/-?innen|in,\s?innen)\)?|\((er|e)\/-?in\))(?![\p{L}\p{M}])`, "gu");
// `Athletinnen/en`: weibliche Mehrzahl, dahinter die männliche Endung
const feminineWithEnding = lazyPattern(String.raw`${word}innen\/-?(?:en|e|n)${end}`, "gu");
// `Logopädin/-e`
const feminineBeforeEnding = lazyPattern(String.raw`${word}in\/-?e${end}`, "gu");
// `KÜNSTLER=INNEN`, `ELEMENTARPÄDAGOGE/IN`
const capitalSign = lazyPattern(String.raw`(?<![\p{L}\p{M}\d_])([\p{Lu}-]{4,})(?:=INNEN|([\/:*_]-?)IN)${end}`, "gu");
const equalsSign = lazyPattern(String.raw`${word}=innen${end}`, "gu");
// `eineN engagierteN Techniker`, `JedeR`, nicht das Spiel `NieR`
const capitalEnding =
  lazyPattern(String.raw`(?<![\p{L}\p{M}\d])((?:[Ii]rgend|[MmDdSsKk])?[Ee]ine|[Jj]ede|[Ii]hre|[Uu]nsere|[Dd]iese|[Ww]elche|[Mm]anche|\p{Ll}{3,}e)([NR])(?![\p{L}\p{M}\d])`, "gu");
const capitalArticle = lazyPattern(String.raw`(?<![\p{L}\p{M}\d])([KkMmDdSs]?ein|Ein|[Ii]hr|[Uu]nser)E(?![\p{L}\p{M}\d])`, "gu");
const personAhead = lazyPattern(String.raw`^(?:,?\s+(?:(?:und|so|sehr)\s+)?\p{Ll}+e[NRnr]?)*\s+(\p{Lu}[\p{L}-]*?)(?:In|[:*_\/]-?in|\(-?in\))?(?![\p{L}\d])`, "u");
// `Abfallbeauftragter/in`, `Fachangestellte/-er`, `Fachangestellt:innen`
const nominalizedMarker = lazyPattern(String.raw`${word}(?:[:*_·•]|\/-?)(innen|in|er)${end}`, "gu");
const nominalizedBinnen = lazyPattern(String.raw`(?<![\p{L}\p{M}])(Grün|Kreativ|Links)Innen${end}`, "gu");
// Auch hinter einem Verhältniswort mit drittem Fall: `mit zehn Kreativ:innen`,
// `von Kreativ:innen und Grün:innen`.
const datives = "(?:mit|von|vom|zum|zur|bei|beim|aus|zu|nach|seit|zwischen|unter|neben|gegenüber|dank|samt|außer)";
const weakPluralBefore = new RegExp(
  `(?<!\\p{L})(?:${datives}\\s+(?:(?:\\d+|\\p{Ll}+)\\s+){0,2}|${datives}\\s(?:[^.!?;:]|:(?=\\S)){1,60}\\s(?:und|oder|sowie)\\s+|(?:viel|einig|mehrer|ander|wenig|beid|zahlreich)en\\s+(?:\\p{Ll}+en\\s+)?)[„“"‚'»›]?$`, "iu");
const strongPluralBefore = /(?<!\p{L})(?:die|den|der|diese[nr]?|allen?|keinen?|(?:unser|ihr|[mds]ein|euer|eur)e[nr]?)\s+(?:\p{Ll}+en\s+)?[„“"‚'»›]?$/iu;
// `Auditoren*innen`, `Strategen/innen`: schwache und starke Mehrzahl ohne
// Eintrag im Wörterbuch, am Wortende erkennbar
// `Sensoren`, `Drogen` sind Sachen.
const thingPlural = /(?:sens|mot|rot|fakt|vekt|reakt|monit|trakt|generat|transist|katalysat|indikat|kondensat|ventilat|prozess|tens|project|projekt)oren$|(?:dr|kat|dial|prol|epil|katal|anal|mon)ogen$|(?:vari|konst|diam|konson|quadr|tang)anten$|(?:kompon|kontin|expon|quoti|koeffizi|dokum|mom|elem)enten$/iu;
const regularPlural = /\p{L}{2}(?:toren|soren|isten|enten|anten|ogen|tegen|dare|eure|graf(?:en))$/u;
const takesWeakPlural = (source: string, offset: number): boolean =>
  strongPluralBefore.test(source.slice(Math.max(0, offset - 40), offset)) || weakPluralBefore.test(source.slice(Math.max(0, offset - 80), offset));
const variantHint =
  /[’'‘]\*in|\/[:*_]in|[:*_]\/-?in|\(inn|\(in[\/,]|\(er?\/-?in|in(?:nen)?\/-?en?|mann\(-?in\)|=innen|[\/:*_]-?IN|(?:nde|te|ige|ene|ter|ner|der|t|ive?|grün|links)(?:[:*_·•]|\/-?)(?:in|er(?!\p{L}))|(?:Grün|Kreativ|Links)Innen|\(inn\)en|inn[:*_.\/-]en?|[|°˙;\\+´¬:*_\/·•,-][‐‑–-]?innen|\\[*_]in|\/[‐‑–]in|\/ ?-in|\|in|(?:und|oder|bzw\.|[&,]) -innen|[ïîì]n|in(?:nen)?[:*_·•\/]-?innen|[\/*_:] -?innen| [\/*_:-]-?innen|[a-zäöüß] innen|[a-zäöüß]-in(?![a-zäöüß\d_-])| \(in(?:nen)?\)/iu;

// Hier zählt die Großschreibung: `eineN`, `keinE`
const capitalHint = /\p{Ll}{2}e[NR](?!\p{L})|(?:ein|hr|nser)E(?!\p{L})/u;

export function mayHaveMarkerVariant(input: string): boolean {
  return variantHint.test(input) || capitalHint.test(input);
}

export function normalizeMarkerVariants(input: string): TransformResult {
  let replacements = 0;
  let text = input;
  const to = (match: string, result: string | undefined): string => {
    if (result === undefined) return match;
    replacements += 1;
    return result;
  };
  const known = (match: string, noun: string, ending: string): string =>
    to(match, isKnownStem(noun) ? noun + ending : undefined);
  // Mit Leerzeichen oder Bindestrich nur, wenn „innen“ keinen Ort meint.
  const toUnlessInside = (match: string, noun: string, offset: number): string =>
    deviceStem.test(noun) || placeBefore.test(text.slice(Math.max(0, offset - 24), offset)) ||
      literalInside().test(text.slice(offset + match.length, offset + match.length + 160))
      ? match : to(match, pluralForm(noun));

  // Jedes Muster läuft nur, wenn sein festes Stück im Text steht.
  if (/[’'‘]\*in/u.test(text)) text = text
    .replace(quoteBeforeSign(), (match: string, noun: string, ending: string) => known(match, noun, `:${ending}`));
  if (/\/[:*_]in|[:*_]\/-?in/u.test(text)) text = text
    .replace(doubledSingular(), (match: string, noun: string) => known(match, noun, ":in"));
  if (/\((?:inn|in[\/,]|er?\/)/u.test(text)) text = text
    .replace(bracketForms(), (match: string, noun: string, ending: string | undefined, offset: number, source: string) =>
      // `Der Preisträger(in/innen)`: Ob einer oder mehrere, bleibt offen.
      /innen/u.test(match) && /(?:(?<!\p{L})de[rmns]|\([nr]\))\s+$/iu.test(source.slice(Math.max(0, offset - 8), offset)) ? match : ending
      ? to(match, isMasculinePerson(noun + ending) || isNominalizedPerson(`${noun}e`) ? noun + ending : undefined)
      : to(match, pluralForm(noun)));
  if (/innen\/-?en?(?!\p{L})/u.test(text)) text = text
    .replace(feminineWithEnding(), (match: string, noun: string) => known(match, noun, ":innen"));
  if (/mann\(-?in\)/u.test(text)) text = text
    .replace(/((?:kauf|fach|haupt|ob)mann)\(-?in\)/giu, (match: string, noun: string) => to(match, noun));
  if (/in\/-?e(?!\p{L})/u.test(text)) text = text
    .replace(feminineBeforeEnding(), (match: string, noun: string, offset: number, source: string) => to(match,
      // `Die Kundin/-e`: Der Artikel davor bliebe weiblich.
      /\p{L}er?\s$/u.test(source.slice(Math.max(0, offset - 4), offset)) ? undefined : stemForInflected(`${noun}e`) && `${noun}e`));
  if (/=INNEN|[\/:*_]-?IN(?!\p{L})/u.test(text)) text = text
    .replace(capitalSign(), (match: string, noun: string, sign: string | undefined) => sign
      ? to(match, noun.endsWith("E") && stemForInflected(noun) ? `${stemForInflected(noun)!.stem}${sign}IN` : undefined)
      : known(match, noun, ":INNEN"));
  if (text.includes("=innen")) text = text
    .replace(equalsSign(), (match: string, noun: string) => to(match, pluralForm(noun)));
  // `keinE einzigeR AntifaschistIn`
  if (/(?:ein|hr|nser)E(?!\p{L})/u.test(text)) text = text
    .replace(capitalArticle(), (match: string, stem: string, offset: number, source: string) => {
      const [ahead, person] = personAhead().exec(source.slice(offset + match.length, offset + match.length + 90)) ?? [];
      // `UnserE Mitarbeiter`: Ohne Zeichen am Wort können es mehrere sein.
      return to(match, person && isKnownStem(person) && /in\)?$/iu.test(ahead!) ? `${stem}:e` : undefined);
    });
  if (/e[NR](?!\p{L})/u.test(text)) text = text
    .replace(capitalEnding(), (match: string, stem: string, ending: string, offset: number, source: string) => {
      const after = source.slice(offset + match.length, offset + match.length + 90);
      // `eineR zukünftigen ArbeitgeberIn`: zweiter oder dritter Fall
      if (ending === "R" && /^\s+\p{Ll}+en\s/u.test(after)) return match;
      // `eine neueN MitarbeiterIn`: Der Artikel davor hat kein Zeichen.
      if (/(?<!\p{L})(?:[mdsk]?eine|ihre|unsere|diese|jede|die)\s+$/iu.test(source.slice(Math.max(0, offset - 8), offset))) return match;
      const person = personAhead().exec(after)?.[1];
      if (person && person !== "Herr" && (isMasculinePerson(person) || isKnownStem(person) || isNominalizedPerson(person))) return to(match, `${stem}:${ending.toLowerCase()}`);
      // `Für jedeN`, `KeineR seiner Vorgänger`: Allein steht nur das Fürwort.
      return to(match, person === undefined && !/^\s+\p{Ll}+e(?:[NR]|n?\s+\p{Lu})/u.test(after) && /^(?:irgend|[mdsk])?eine$|^(?:jed|manch|welch)e$/iu.test(stem)
        ? stem + ending.toLowerCase() : undefined);
    });
  if (/(?:e|n|er|t|v|rün|links)(?:[:*_·•]|\/-?)(?:in|er(?!\p{L}))/iu.test(text)) text = text
    .replace(nominalizedMarker(), (match: string, noun: string, ending: string, offset: number, source: string) => {
      if (ending === "er") return to(match, /e$/u.test(noun) && isNominalizedPerson(noun) ? `${noun}:r` : undefined);
      if (ending === "in") return to(match, /er$/u.test(noun) && isNominalizedPerson(noun.slice(0, -1)) && !isKnownStem(noun) ? noun : undefined);
      if (isKnownStem(noun)) return match;
      if (/en$/u.test(noun) && isNominalizedPerson(noun)) return to(match, noun);
      if (regularPlural.test(noun)) return to(match, thingPlural.test(noun) ? undefined : noun);
      // `Links*innen` meint die Linken, `Links/innen` einen Ort.
      const base = /^Links[*_]/u.test(match) ? "Link" : noun.replace(/e$/u, "");
      if (!isNominalizedPerson(`${base}e`) && !/^(?:Grün|Kreativ|Link)$/u.test(base)) return match;
      const weak = takesWeakPlural(source, offset);
      // Ohne Begleiter entscheidet die Regel für substantivierte Adjektive.
      return !weak && !/e$/u.test(noun) && !/^(?:Grün|Kreativ|Link)$/u.test(base) ? match : to(match, base + (weak ? "en" : "e"));
    });
  if (/(?:Grün|Kreativ|Links)Innen/u.test(text)) text = text
    .replace(nominalizedBinnen(), (match: string, noun: string, offset: number, source: string) =>
      to(match, noun.replace(/s$/u, "") + (takesWeakPlural(source, offset) ? "en" : "e")));
  if (text.includes("(inn)en")) text = text
    .replace(bracketInnPattern(), (match: string, noun: string) => known(match, noun, ":innen"))
    .replace(bracketCompoundPattern(), (match: string, noun: string) => {
      const plural = mapMappedPlural(noun) ?? mapKnownPlural(noun);
      return to(match, plural?.endsWith("en") ? plural : undefined);
    });
  if (text.includes("|in")) text = text
    .replace(barEndingPattern(), "$1/$2")
    .replace(barSingularPattern(), (match: string, noun: string) => known(match, noun, ":in"));
  if (/\\[*_]in/u.test(text)) text = text
    .replace(escapedMarkerPattern(), (match: string, noun: string, _sign: string, ending: string) =>
      known(match, noun, `*${ending}`));
  if (/inn[:*_.\/-]e/u.test(text)) text = text
    .replace(splitEndingPattern(), (match: string, noun: string) => to(match, pluralForm(noun)));
  if (/[|°˙;\\+´¬]-?innen/iu.test(text)) text = text
    .replace(rareSignPattern(), (match: string, noun: string) => to(match, deviceStem.test(noun) ? undefined : pluralForm(noun)));
  if (/[:*_\/·•,-]{2}innen/iu.test(text)) text = text
    .replace(stackedSignPattern(), (match: string, noun: string, offset: number, source: string) =>
      // `**Lehrer**innen`: Fettschrift in Markdown
      source[offset - 1] === "*" || source[offset + match.length] === "*" ? match : to(match, pluralForm(noun)));
  if (/\/[‐‑–]in/u.test(text)) text = text
    .replace(typographicHyphenPattern(), (match: string, noun: string, ending: string) =>
      to(match, isKnownStem(noun) || stemForInflected(noun) ? `${noun}/-${ending}` : undefined));
  if (/\/ -in| \/-in/u.test(text)) text = text
    .replace(spacedHyphenPattern(), (match: string, noun: string, ending: string) =>
      to(match, isKnownStem(noun) || stemForInflected(noun) ? `${noun}/-${ending}` : undefined));
  if (/(?:und|oder|bzw\.|[&,]) -innen/u.test(text)) text = text
    .replace(joinedHyphenPattern(), (match: string, noun: string) =>
      to(match, stemForInflected(noun) || isKnownStem(noun) || pluralForm(noun) === noun ? noun : undefined));
  if (/[ïîì]n/u.test(text)) text = text
    .replace(diaeresisPattern(), (match: string, noun: string, plural: string | undefined) =>
      plural ? to(match, pluralForm(noun)) : known(match, noun, ":in"));
  if (/in(?:nen)?(?:[:*_·•]|\/-?)innen/u.test(text)) text = text
    .replace(feminineStemPattern(), (match: string, noun: string) => known(match, noun, ":innen"));
  if (/\p{Ll}(?:-in| \(in\))(?![\p{L}\d_-])/u.test(text)) text = text
    .replace(hyphenSeriesPattern(), (match: string, noun: string) => known(match, noun, ":in"))
    .replace(hyphenSingularPattern(), (match: string, noun: string, offset: number) => {
      if (deviceStem.test(noun) || noun.split("-").length > 3 || text[offset + match.length] === "/" && !/^\/\p{Lu}[\p{L}-]*-in(?!\p{L})/u.test(text.slice(offset + match.length, offset + match.length + 60)) ||
          unclearBefore.test(text.slice(Math.max(0, offset - 12), offset))) return match;
      const stem = isKnownStem(noun) ? noun : noun.endsWith("e") ? stemForInflected(noun)?.stem : undefined;
      return to(match, stem && `${stem}:in`);
    });
  if (text.includes(" (innen)")) text = text
    .replace(spacedBracketPattern(), (match: string, noun: string, offset: number) =>
      alwaysPerson.test(noun) || hasOwnPlural(noun) ? toUnlessInside(match, noun, offset) : match);
  if (/EN?(?:[:*_·•]|\/-?)INNEN/u.test(text)) text = text
    .replace(capitalPluralPattern(), (match: string, noun: string) => to(match, stemForInflected(noun) && noun));
  if (/[a-zäöüß]-innen/iu.test(text)) text = text
    .replace(hyphenPattern(), (match: string, noun: string, offset: number) =>
      // Eine Kette mit vielen Bindestrichen ist ein Dateiname.
      noun.split("-").length > 3 ? match : toUnlessInside(match, noun, offset));
  if (/[\/*_] -?innen| (?:[\/*:_]-?|-)innen/u.test(text)) text = text
    .replace(spacedSignPattern(), (match: string, noun: string, offset: number) =>
      // Ein Stern vor dem Leerzeichen ist immer ein Genderzeichen.
      match.includes("* ") && !deviceStem.test(noun) ? to(match, pluralForm(noun))
        : / \/-/u.test(match) && /\p{L}{4}er$/u.test(noun) && !deviceStem.test(noun) ? to(match, `${noun}:innen`)
        : toUnlessInside(match, noun, offset));
  if (text.includes(": innen")) text = text
    .replace(spacedColonPattern(), (match: string, noun: string, offset: number) => {
      const before = text.slice(Math.max(0, offset - 40), offset);
      const after = text.slice(offset + match.length, offset + match.length + 40);
      // `Kund: innen` ist immer eine Person; bei `Spieler: innen aus
      // Aluminium` muss davor die Personengruppe erkennbar sein.
      if (hasOwnPlural(noun)) return to(match, `${noun}:innen`);
      return alwaysPerson.test(noun) || pluralBefore().test(before) ||
        (pluralArticleBefore().test(before) && wordAfter.test(after)) ||
        (personGroupBefore().test(before) && personClauseAfter.test(after))
        ? toUnlessInside(match, noun, offset) : match;
    });
  if (/[a-z] innen/iu.test(text)) text = text
    .replace(spaceOnlyPattern(), (match: string, noun: string, offset: number) =>
      alwaysPerson.test(noun) && (manyBefore.test(text.slice(Math.max(0, offset - 12), offset)) ||
        // `Die Schüler innen haben frei`
        /(?<!\p{L})(?:die|alle|unsere)\s+$/iu.test(text.slice(Math.max(0, offset - 8), offset)) &&
        /^\s+(?:haben|sind|können|müssen|werden|wollen|sollen|lernen|arbeiten)(?!\p{L})/u.test(text.slice(offset + match.length, offset + match.length + 12))) ||
      hasOwnPlural(noun) && (!placeWord.test(noun) || /(?:zeit|augen)zeug$/iu.test(noun)) ? toUnlessInside(match, noun, offset) : match)
    .replace(repeatedPattern(), (match: string, noun: string) => known(match, noun, ":innen"));
  return {text, replacements};
}
