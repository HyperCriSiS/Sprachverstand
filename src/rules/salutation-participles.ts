import type { Rule, TransformResult } from "../core/rule";
import {lazyPattern} from "../core/lazy-pattern";
import { contextSuffix } from "./context-suffix";
import {participleCompoundPrefix, participleSource, participleLeadingCandidate as leadingContextCandidate} from "./context-candidates";
import { preserveInnerCase } from "./inner-case";

const locale = "de-DE";

const participleReplacements = new Map<string, string>([
  ["mitarbeitende", "mitarbeiter"],
  ["teilnehmende", "teilnehmer"],
  ["nutzende", "nutzer"],
  ["studierende", "studenten"],
  ["forschende", "forscher"],
  ["lehrende", "lehrer"],
  ["lesende", "leser"],
  ["zuhörende", "zuhörer"],
  ["arbeitnehmende", "arbeitnehmer"],
  ["arbeitgebende", "arbeitgeber"],
  ["dozierende", "dozenten"],
  ["fördergebende", "förderer"],
  ["theatermachende", "theatermacher"],
  ["besuchende", "besucher"],
  ["zuschauende", "zuschauer"],
  ["bewerbende", "bewerber"],
  ["bewohnende", "bewohner"],
  ["anwohnende", "anwohner"],
  ["radfahrende", "radfahrer"],
  ["antragstellende", "antragsteller"],
  ["kursteilnehmende", "kursteilnehmer"],
  ["verkehrsteilnehmende", "verkehrsteilnehmer"],
  ["autofahrende", "autofahrer"],
  ["motorradfahrende", "motorradfahrer"],
  ["rollstuhlfahrende", "rollstuhlfahrer"],
  ["ersthelfende", "ersthelfer"],
  ["rentenbeziehende", "rentenbezieher"],
  ["absolvierende", "absolventen"],
  ["bachelorstudierende", "bachelorstudenten"],
  ["masterstudierende", "masterstudenten"],
  // Diese Wörter stehen nur mit eindeutigem Artikel oder Fall für Personen.
  ["trauerbegleitende", "trauerbegleiter"], ["hospizbegleitende", "hospizbegleiter"], ["pilgerbegleitende", "pilgerbegleiter"], ["flugbegleitende", "flugbegleiter"], ["lernbegleitende", "lernbegleiter"],
  ["reisebegleitende", "reisebegleiter"], ["wegbegleitende", "wegbegleiter"], ["sterbebegleitende", "sterbebegleiter"], ["alltagsbegleitende", "alltagsbegleiter"],
  ["genesungsbegleitende", "genesungsbegleiter"], ["gruppenbegleitende", "gruppenbegleiter"], ["zugbegleitende", "zugbegleiter"], ["wanderbegleitende", "wanderbegleiter"],
  ["benutzende", "benutzer"], ["besitzende", "besitzer"], ["betreibende", "betreiber"],
  ["beziehende", "bezieher"], ["inhabende", "inhaber"], ["beratende", "berater"], ["anbietende", "anbieter"],
  ["betreuende", "betreuer"], ["vertretende", "vertreter"], 
  ["verdienende", "verdiener"], ["empfangende", "empfänger"], ["helfende", "helfer"], ["leitende", "leiter"],
  ["praktizierende", "praktiker"], ["kandidierende", "kandidaten"], ["produzierende", "produzenten"],
  ["konsumierende", "konsumenten"], ["demonstrierende", "demonstranten"], ["dirigierende", "dirigenten"],
  ["therapierende", "therapeuten"], ["musizierende", "musiker"], ["übersetzende", "übersetzer"],
  ["dolmetschende", "dolmetscher"], ["gründende", "gründer"], ["wählende", "wähler"],
  ["liebhabende", "liebhaber"], ["seelsorgende", "seelsorger"], ["veranstaltende", "veranstalter"],
  ["darstellende", "darsteller"], ["herstellende", "hersteller"], ["ausbildende", "ausbilder"],
  ["anleitende", "anleiter"], ["anwendende", "anwender"], ["anmeldende", "anmelder"],
  ["abbrechende", "abbrecher"], ["ausstellende", "aussteller"], ["sachbearbeitende", "sachbearbeiter"],
  ["wiederholende", "wiederholer"], ["rückkehrende", "rückkehrer"], ["bewirtschaftende", "bewirtschafter"],
  ["erzählende", "erzähler"], ["verfassende", "verfasser"], ["züchtende", "züchter"],
  ["beobachtende", "beobachter"], ["betrachtende", "betrachter"], ["vermarktende", "vermarkter"],
  ["urlaubende", "urlauber"], ["campende", "camper"], ["bloggende", "blogger"], ["joggende", "jogger"],
  ["programmierende", "programmierer"], ["unterzeichnende", "unterzeichner"], ["anrufende", "anrufer"],
  ["prüfende", "prüfer"], ["kaufende", "käufer"], ["verkaufende", "verkäufer"], ["vermietende", "vermieter"],
  ["handwerkende", "handwerker"], ["managende", "manager"], ["schaustellende", "schausteller"],
  ["leistungserbringende", "leistungserbringer"], ["minijobbende", "minijobber"], ["slammende", "slammer"],
  ["podcastende", "podcaster"], ["antragsstellende", "antragsteller"], ["gasthörende", "gasthörer"],
  ["frühbuchende", "frühbucher"], ["postzustellende", "postzusteller"],
  ["paketzustellende", "paketzusteller"], ["auftragsverarbeitende", "auftragsverarbeiter"],
  ["auftragsdatenverarbeitende", "auftragsdatenverarbeiter"], ["bergsteigende", "bergsteiger"],
  ["nichtrauchende", "nichtraucher"], ["passivrauchende", "passivraucher"],
  ["gelegenheitsrauchende", "gelegenheitsraucher"], ["fußgehende", "fußgänger"],
  ["fussgehende", "fussgänger"], ["zufußgehende", "fußgänger"], ["zufussgehende", "fussgänger"],
  ["spaziergehende", "spaziergänger"], ["skitourengehende", "skitourengänger"],
  ["funktionstragende", "funktionsträger"], ["brillentragende", "brillenträger"],
  ["preistragende", "preisträger"], ["mitfahrende", "mitfahrer"], ["beifahrende", "beifahrer"],
  ["skifahrende", "skifahrer"], ["bahnfahrende", "bahnfahrer"], ["zugfahrende", "zugfahrer"],
  ["taxifahrende", "taxifahrer"], ["vielfahrende", "vielfahrer"], ["kraftfahrende", "kraftfahrer"],
  ["rollerfahrende", "rollerfahrer"], ["pedelecfahrende", "pedelecfahrer"],
  ["scooterfahrende", "scooterfahrer"], ["geisterfahrende", "geisterfahrer"], ["fernfahrende", "fernfahrer"],
  ["staplerfahrende", "staplerfahrer"], ["kanufahrende", "kanufahrer"], ["treckerfahrende", "treckerfahrer"],
  ["quereinsteigende", "quereinsteiger"], ["berufseinsteigende", "berufseinsteiger"],
  ["neueinsteigende", "neueinsteiger"], ["wiedereinsteigende", "wiedereinsteiger"],
  ["direkteinsteigende", "direkteinsteiger"], ["beitragszahlende", "beitragszahler"],
  ["steuerzahlende", "steuerzahler"], ["gebührenzahlende", "gebührenzahler"],
  ["selbstzahlende", "selbstzahler"], ["privatzahlende", "privatzahler"], ["vollzahlende", "vollzahler"],
  ["unterhaltszahlende", "unterhaltszahler"], ["schichtarbeitende", "schichtarbeiter"],
  ["kurzarbeitende", "kurzarbeiter"], ["leiharbeitende", "leiharbeiter"], ["zeitarbeitende", "zeitarbeiter"],
  ["heimarbeitende", "heimarbeiter"], ["saisonarbeitende", "saisonarbeiter"],
  ["nachtarbeitende", "nachtarbeiter"], ["fabrikarbeitende", "fabrikarbeiter"],
  ["bauarbeitende", "bauarbeiter"], ["waldarbeitende", "waldarbeiter"], ["landarbeitende", "landarbeiter"],
  ["wanderarbeitende", "wanderarbeiter"], ["plattformarbeitende", "plattformarbeiter"],
  ["sexarbeitende", "sexarbeiter"], ["sozialarbeitende", "sozialarbeiter"],
  ["auftragnehmende", "auftragnehmer"], ["kreditnehmende", "kreditnehmer"],
  ["versicherungsnehmende", "versicherungsnehmer"], ["darlehensnehmende", "darlehensnehmer"],
  ["lizenznehmende", "lizenznehmer"], ["franchisenehmende", "franchisenehmer"],
  ["konzessionsnehmende", "konzessionsnehmer"], ["dienstnehmende", "dienstnehmer"],
  ["auftraggebende", "auftraggeber"], ["lizenzgebende", "lizenzgeber"], ["kapitalgebende", "kapitalgeber"],
  ["kreditgebende", "kreditgeber"], ["darlehensgebende", "darlehensgeber"], ["leihgebende", "leihgeber"],
  ["mittelgebende", "mittelgeber"], ["geldgebende", "geldgeber"], ["dienstgebende", "dienstgeber"],
  ["hinweisgebende", "hinweisgeber"], ["gastgebende", "gastgeber"], ["herausgebende", "herausgeber"],
  ["wohnungsgebende", "wohnungsgeber"], ["unterkunftsgebende", "unterkunftsgeber"],
  ["unterkunftgebende", "unterkunftgeber"], ["feedbackgebende", "feedbackgeber"],
  ["fahrzeugführende", "fahrzeugführer"], ["protokollführende", "protokollführer"],
  ["kranführende", "kranführer"], ["schriftführende", "schriftführer"],
  ["verhandlungsführende", "verhandlungsführer"], ["hundeführende", "hundeführer"],
  ["stadtführende", "stadtführer"], ["geschäftsführende", "geschäftsführer"],
  ["kameraführende", "kameraführer"], ["beschwerdeführende", "beschwerdeführer"],
  ["flugzeugführende", "flugzeugführer"], ["gästeführende", "gästeführer"],
  ["maschinenführende", "maschinenführer"], ["kirchenführende", "kirchenführer"],
  ["naturführende", "naturführer"], ["gruppenführende", "gruppenführer"], ["hundehaltende", "hundehalter"],
  ["pferdehaltende", "pferdehalter"], ["tierhaltende", "tierhalter"], ["schweinehaltende", "schweinehalter"],
  ["geflügelhaltende", "geflügelhalter"], ["fahrzeughaltende", "fahrzeughalter"],
  ["ziegenhaltende", "ziegenhalter"], ["rinderhaltende", "rinderhalter"], ["schafhaltende", "schafhalter"],
  ["viehhaltende", "viehhalter"], ["bienenhaltende", "bienenhalter"], ["katzenhaltende", "katzenhalter"],
  ["umweltschützende", "umweltschützer"], ["tierschützende", "tierschützer"],
  ["naturschützende", "naturschützer"], ["klimaschützende", "klimaschützer"],
  ["verbraucherschützende", "verbraucherschützer"], ["falschparkende", "falschparker"],
  ["dauerparkende", "dauerparker"], ["kurzparkende", "kurzparker"], ["langzeitparkende", "langzeitparker"],
  ["fremdparkende", "fremdparker"], ["filmemachende", "filmemacher"], ["filmmachende", "filmmacher"],
  ["medienmachende", "medienmacher"], ["kinomachende", "kinomacher"], ["programmmachende", "programmmacher"],
  ["spielemachende", "spielemacher"], ["musikmachende", "musikmacher"],
  ["ausstellungsmachende", "ausstellungsmacher"], ["pressesprechende", "pressesprecher"],
  ["klassensprechende", "klassensprecher"], ["schulsprechende", "schulsprecher"],
  ["semestersprechende", "semestersprecher"], ["synchronsprechende", "synchronsprecher"],
  ["landessprechende", "landessprecher"], ["bundessprechende", "bundessprecher"],
  ["eislaufende", "eisläufer"], ["schlittschuhlaufende", "schlittschuhläufer"],
  ["rollschuhlaufende", "rollschuhläufer"], ["schneeschuhlaufende", "schneeschuhläufer"],
  ["kampfrichtende", "kampfrichter"], ["schiedsrichtende", "schiedsrichter"],
  ["wertungsrichtende", "wertungsrichter"], ["hausverwaltende", "hausverwalter"],
  ["vermögensverwaltende", "vermögensverwalter"], ["berichterstattende", "berichterstatter"],
  ["anzeigeerstattende", "anzeigeerstatter"], ["fahrzeuglenkende", "fahrzeuglenker"],
  ["motorradlenkende", "motorradlenker"], ["zweiradlenkende", "zweiradlenker"],
  ["fachplanende", "fachplaner"], ["verkehrsplanende", "verkehrsplaner"],
  ["landschaftsplanende", "landschaftsplaner"], ["tragwerksplanende", "tragwerksplaner"],
  ["veranstaltungsplanende", "veranstaltungsplaner"], ["eventplanende", "eventplaner"],
  ["generalplanende", "generalplaner"], ["lichtplanende", "lichtplaner"]
]);

const salutationPattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])((?:sehr\s+geehrte|liebe)\s+)(${participleSource})(?:\s+Personen)?(?![\p{L}\p{M}])`,
  "giu"
);
const standalonePattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])(${participleSource})(\s+Personen)?(?![\p{L}\p{M}])`,
  "giu"
);
const leadingSalutationPattern = /(?:sehr\s+geehrte|liebe)\s*$/iu;
const leadingTokenPattern = lazyPattern(
  String.raw`^(\s*)(${participleSource})(?:\s+Personen)?`,
  "iu"
);
const singularDeterminerPattern =
  /(?:^|\s)(?:eine|die|der|diese|dieser|jene|jener|welche|welcher|keine|meine|deine|seine|ihre|unsere|eure)\s*$/iu;
const followingNounPattern = /^\s+(?:(?:junge|jüngere|alte|ältere|erwachsene|betrunkene|kranke)\s+)?[\p{Lu}][\p{Ll}\p{M}-]+/u;
// Auch bei zwischenliegenden Adjektiven und Adverbien bleibt ein
// singularisches Bezugswort vor einem substantivierten Partizip geschützt.
const extendedSingularPrefixPattern =
  /(?:^|\s)(?:eine|die|der|diese|dieser|jene|jener|welche|welcher|keine|meine|deine|seine|ihre|unsere|eure)\s+(?:[\p{L}\p{M}-]+\s+){1,6}$/iu;
// `eine Einrichtung speziell für Studierende`: Ein Vorwort direkt vor dem
// Partizip beginnt nach einem Substantiv eine neue Wortgruppe ohne Artikel.
const barePluralPrefixPattern =
  /\p{Lu}[\p{L}\p{M}-]*\s+(?:\p{Ll}+\s+)*(?:für|an|durch|gegen|ohne|um|über|auf)\s*$/u;
const singularRolePrefixPattern = /(?:^|\s)als\s*$/iu;
const prefixTokenCharacter = /[\p{L}\p{M}-]/u;
// `Eine 45-jährige Radfahrende`; `200 Mitarbeitende` ist dagegen Mehrzahl.
const ageBefore = /(?<!\p{L})(?:eine|die|diese|der|jene)\s+\d+(?:-\p{Ll}+|\s+Jahre\s+alte)\s+(?:\p{Ll}+e\s+)*$/iu;
const everyNth = /(?<!\p{L})jede(?:r|:r|\*r|\(r\)|n|s)?\s+\p{Ll}+te\s+$/iu;
// `die in Musterstadt Studierenden`: Das Partizip hat eine eigene Ergänzung.
const complementBefore =
  /(?<!\p{L})(?:die|der|den|alle[nr]?|für|viele[nr]?|diese[nr]?|aller)\s+(?:in|im|an|am|auf|aus|bei|zu)\s+(?:de[rmn]\s+)?\p{Lu}[\p{L}\p{M}-]*\s+$/iu;
const pairBefore = /enden\s?\/\s?(?:de[rms]|die)\s+$/iu;
const pairAfter = /^\s?\/\s?(?:de[rms]|die)\s/iu;
// `Radfahrende stürzt schwer`, `Sie ist Radfahrende`: eine einzelne Frau.
const singularVerbAfter =
  /^\s+(?!(?:mit|nicht|jetzt|dort|erst|seit|oft|meist|selbst|statt|gesamt|insgesamt|ge\p{Ll}+t)(?!\p{L}))(?:\p{Ll}+t|war|wurde|hatte|konnte|musste|starb|kam)(?!\p{L})/u;
const copulaBefore = /(?:^|\s)(?:ist|war|wird|wurde)\s*$/iu;

function applyTokenCase(source: string, replacement: string): string {
  const inner = preserveInnerCase(source, replacement);
  if (inner !== undefined) return inner;
  const lowerSource = source.toLocaleLowerCase(locale);
  const upperSource = source.toLocaleUpperCase(locale);

  if (source === upperSource && source !== lowerSource) {
    return replacement.toLocaleUpperCase(locale);
  }

  const firstSourceCharacter = [...source][0];
  if (
    firstSourceCharacter &&
    firstSourceCharacter === firstSourceCharacter.toLocaleUpperCase(locale)
  ) {
    const characters = [...replacement];
    const firstReplacementCharacter = characters.shift();
    return firstReplacementCharacter
      ? firstReplacementCharacter.toLocaleUpperCase(locale) + characters.join("")
      : replacement;
  }

  return replacement;
}

const participleHead = new RegExp(
  `^(.*?)(${[...participleReplacements.keys()].join("|")})$`, "u");
const weakHeads = /(?:studier|dozier|absolvier|kandidier|produzier|konsumier|demonstrier|dirigier|therapier)ende$/u;
// `die Anzuhörenden`, `Belehrende`, `Werbetreibende`, `Supraleitende`: Hier steht kein
// Bestimmungswort vor einem Personenwort.
const verbalPrefix =
  /^(?:mit)?(?:be|er|ver|ent|zer|aus|ab|an|auf|ein|durch|um|über|unter|weiter|wieder|vor|nach|zurück|hin|her|irre|voraus|vorbei|anteil)-?$|zu$/u;
const falseSplit =
  /(?:w[er]+\|betreib|be\|gründ|(?:ab|um|ein|aus|zu|her|hin|über|weiter|irre|fehl|supra|halb|wärme|strom|[^n]g)\|leit)ende$/u;

// `Pflegestudierende` → „Pflegestudenten“: Das Bestimmungswort bleibt stehen.
function entryFor(participle: string): {replacement: string; weak: boolean} | undefined {
  const lower = participle.toLocaleLowerCase(locale);
  const match = participleHead.exec(lower);
  if (!match || verbalPrefix.test(match[1]!) || falseSplit.test(`${match[1]}|${match[2]}`)) return undefined;
  const prefix = participle.slice(0, match[1]!.length);
  // `KI-nutzende Betriebe`: Nach dem Bindestrich klein ist es ein Beiwort.
  const start = participle[prefix.length]!;
  if (prefix.endsWith("-") && start === start.toLocaleLowerCase(locale)) return undefined;
  const head = participleReplacements.get(match[2]!)!;
  return {
    replacement: prefix + (prefix.endsWith("-") ? head[0]!.toLocaleUpperCase(locale) + head.slice(1) : head),
    weak: weakHeads.test(lower)
  };
}

function replacementFor(participle: string): string | undefined {
  return entryFor(participle)?.replacement;
}

function transformSalutations(input: string): TransformResult {
  let replacements = 0;

  const text = input.replace(
    salutationPattern(),
    (match: string, salutation: string, participle: string, offset: number, source: string) => {
      // Anreden können auch attributive Adjektive einleiten.
      // Das folgende Substantiv bzw. Kleinschreibung schützt diese Fälle.
      if (
        participle === participle.toLocaleLowerCase(locale) ||
        followingNounPattern.test(source.slice(offset + match.length))
      ) {
        return match;
      }

      const replacement = replacementFor(participle);
      if (!replacement) {
        return match;
      }

      replacements += 1;
      return salutation + applyTokenCase(participle, replacement);
    }
  );

  return { text, replacements };
}

function transformStandaloneParticiples(input: string): TransformResult {
  let replacements = 0;

  const text = input.replace(
    standalonePattern(),
    (
      match: string,
      participle: string,
      persons: string | undefined,
      offset: number,
      source: string
    ) => {
      const replacement = replacementFor(participle);
      if (!replacement) {
        return match;
      }

      const before = contextSuffix(source, offset, 7, prefixTokenCharacter);
      const after = source.slice(offset + match.length);
      const startsWithLowercase =
        participle === participle.toLocaleLowerCase(locale);

      if (
        !persons &&
        (startsWithLowercase ||
          singularDeterminerPattern.test(before) ||
          (extendedSingularPrefixPattern.test(before) && !barePluralPrefixPattern.test(before)) ||
          singularRolePrefixPattern.test(before) ||
          [ageBefore, everyNth, complementBefore].some((veto) => veto.test(source.slice(Math.max(0, offset - 70), offset))) ||
          (/fahrende$/iu.test(participle) && (singularVerbAfter.test(after) || copulaBefore.test(before))) ||
          followingNounPattern.test(after))
      ) {
        return match;
      }

      replacements += 1;
      // `studierende Personen`: Das Beiwort wird zum Hauptwort.
      const noun = persons?.includes("P") ? participle[0]!.toLocaleUpperCase(locale) + participle.slice(1) : participle;
      return applyTokenCase(noun, replacement);
    }
  );

  return { text, replacements };
}

function transformParticiples(input: string): TransformResult {
  if (!/ende/iu.test(input)) return {text: input, replacements: 0};
  const contextual = transformContextualParticiples(input);
  const salutations = transformSalutations(contextual.text);
  const standalone = transformStandaloneParticiples(salutations.text);
  const inflected = transformInflectedParticiples(standalone.text);

  return {
    text: inflected.text,
    replacements: contextual.replacements + salutations.replacements + standalone.replacements +
      inflected.replacements
  };
}

function transformWithLeadingContext(
  input: string,
  leadingContext: string
): TransformResult {
  if (!leadingSalutationPattern.test(leadingContext)) {
    // Für Soft-Hyphen- und Inline-Textsegmente den vorangestellten
    // Artikel in der Flexion berücksichtigen, ohne ihn selbst umzuschreiben.
    const combined = transformContextualParticiples(leadingContext + input);
    if (
      combined.replacements > 0 &&
      combined.text.startsWith(leadingContext)
    ) {
      const remainder = transformParticiples(
        combined.text.slice(leadingContext.length)
      );
      return {
        text: remainder.text,
        replacements: combined.replacements + remainder.replacements
      };
    }
    return transformParticiples(input);
  }

  const match = leadingTokenPattern().exec(input);
  const participle = match?.[2];
  if (!match || !participle) {
    return transformParticiples(input);
  }

  const replacement = replacementFor(participle);
  if (!replacement) {
    return transformParticiples(input);
  }

  const leadingReplacement =
    match[1] +
    applyTokenCase(participle, replacement) +
    input.slice(match[0].length);
  const remaining = transformStandaloneParticiples(leadingReplacement);

  return {
    text: remaining.text,
    replacements: 1 + remaining.replacements
  };
}


// Die kontextuelle Flexion ist nur für bereits gelistete Personenwörter
// freigegeben. Keine Ableitung für beliebige Partizip-Endungen.
const participleStemSource = participleCompoundPrefix + "(?:" + [...participleReplacements.keys()]
  .map((form) => form.slice(0, -1))
  .sort((left, right) => right.length - left.length)
  .join("|") + ")";

const contextualParticiplePattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])((?:(?:mit|bei|von|zu|aus|nach|seit)\s+den|die|den|der|dem|ein|eine|einen|einem|eines|des|jedes|jeder|jede))(\s+)(${participleStemSource})(en|er|e)(?![\p{L}\p{M}-]|[:*_/(]-?[rn](?!\p{L}))`,
  "giu"
);

// `Fragen, die Studierende oft stellen`, `Orte, an der Teilnehmende üben`:
// „die“ und „der“ sind hier kein Artikel, das Wort steht in der Mehrzahl.
// In `der Dekan, die Studierende und der Lehrer` bleibt es ein Artikel.
const relativeClauseBefore =
  /,\s+(?:(?:in|an|auf|mit|von|bei|aus|nach|zu|unter|über|vor|für|durch|gegen|um|neben|zwischen|hinter)\s+)?$/iu;
const articleInList =
  /^\s*(?:[,.;:!?)]|$)|^\s+(?:und|oder|sowie)\s+(?:de[rmns]|die|das|ein|ihr|sein)|^\s+(?:ist|war|wird|wurde|bleibt|hat|hatte|kann|konnte|muss|musste|soll|sollte|darf|will|wollte)(?![\p{L}\p{M}])/u;

// `Anna, die Studierende aus Berlin`, `…, die Studierende im dritten Semester
// ist`: ohne Verb oder mit „ist“ am Ende eine einzelne Frau.
const oneWoman = /^[^.,;:!?)]*?\s(?:\p{Lu}[\p{L}\p{M}-]*|ist|war|wird|wurde|bleibt)\s*(?:[.,;:!?)]|$)/u;

function transformContextualParticiples(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(
    contextualParticiplePattern(),
    (
      match: string,
      determiner: string,
      whitespace: string,
      stem: string,
      ending: string,
      offset: number,
      source: string
    ) => {
      const entry = entryFor(stem + "e");
      if (!entry) return match;
      const {replacement: plural, weak} = entry;

      // Kleingeschriebene Partizipien sind regelmäßig Adjektive.
      // Ein nachfolgendes großgeschriebenes Substantiv wird geschützt.
      const start = [...stem][0];
      if (
        !start ||
        (/^en$/iu.test(ending) && (pairAfter.test(source.slice(offset + match.length, offset + match.length + 8)) ||
          /enden\s?\/\s?$/u.test(source.slice(Math.max(0, offset - 8), offset)))) ||
        start === start.toLocaleLowerCase(locale) ||
        followingNounPattern.test(source.slice(offset + match.length))
      ) {
        return match;
      }

      const masculine = weak ? plural.slice(0, -2) : plural;
      const feminine = masculine + "in";
      const normalizedDeterminer = determiner.toLocaleLowerCase(locale)
        .replace(/\s+/gu, " ");
      const normalizedEnding = ending.toLocaleLowerCase(locale);
      let replacement: string | undefined;

      if (/^(?:mit|bei|von|zu|aus|nach|seit) den$/u.test(normalizedDeterminer)) {
        if (normalizedEnding === "en") {
          replacement = /[ns]$/u.test(plural) ? plural : plural + "n";
        }
      } else if (/^(?:die|der)$/u.test(normalizedDeterminer) && normalizedEnding === "e" &&
          relativeClauseBefore.test(source.slice(Math.max(0, offset - 16), offset)) &&
          !articleInList.test(source.slice(offset + match.length, offset + match.length + 30)) &&
          !oneWoman.test(source.slice(offset + match.length, offset + match.length + 160))) {
        replacement = plural;
      } else if (normalizedDeterminer === "die") {
        if (normalizedEnding === "en") replacement = plural;
        if (normalizedEnding === "e") replacement = feminine;
      } else if (/^(?:der|jeder)$/u.test(normalizedDeterminer) && normalizedEnding === "e") {
        replacement = masculine;
      } else if (normalizedDeterminer === "ein" && normalizedEnding === "er") {
        replacement = masculine;
      } else if (/^(?:eine|jede)$/u.test(normalizedDeterminer) && normalizedEnding === "e") {
        replacement = feminine;
      } else if (
        ["dem", "einem", "einen"].includes(normalizedDeterminer) &&
        normalizedEnding === "en"
      ) {
        replacement = weak ? plural : masculine;
      } else if (
        /^(?:eines|des|jedes)$/u.test(normalizedDeterminer) &&
        normalizedEnding === "en"
      ) {
        replacement = weak ? plural : masculine + "s";
      } else if (
        normalizedDeterminer === "den" &&
        normalizedEnding === "en" &&
        weak
      ) {
        // Bei starken Maskulina könnte "den Mitarbeitenden" auch
        // Akkusativ Singular sein: ohne eindeutigere Signale schützen.
        replacement = plural;
      }

      if (!replacement) return match;
      replacements += 1;
      return determiner + whitespace + applyTokenCase(stem, replacement);
    }
  );

  return { text, replacements };
}

// `alle Teilnehmenden`, `mit 50 Studierenden`, `die Wünsche der
// Teilnehmenden`: Die Endung -en sagt den Fall nicht. „Studenten“ und
// „Dozenten“ lauten in jedem Fall gleich, bei den übrigen Wörtern muss
// der Satz davor den Fall eindeutig nennen; sonst bleibt das Wort stehen.
const inflectedParticiplePattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}])(${participleStemSource})(en|er)(?![\p{L}\p{M}*:_/(-])`, "giu");
type PluralCase = "plain" | "dative" | "singular";
const plainDeterminers = /^(?:die|alle|diese|jene|keine|beide|sämtliche|welche|[mds]eine|ihre|unsere|eure)$/iu;
const genitiveDeterminers = /^(?:der|aller|dieser|jener|beider|sämtlicher|vieler|einiger|mehrerer|[mds]einer|ihrer|unserer|eurer|deren|dessen)$/iu;
const dativeDeterminers = /^(?:den|allen|diesen|jenen|beiden|vielen|einigen|mehreren|wenigen|[mds]einen|ihren|unseren|euren|keinen)$/iu;
const dativeOnlyDeterminers = /^(?:allen|vielen|einigen|mehreren|wenigen)$/iu;
const singularDeterminers = /^(?:dem|einem|diesem|jedem|keinem|[mds]einem|ihrem|unserem|eurem|vom|zum|beim|einen|jeden)$/iu;
const participleDativePrepositions = /^(?:mit|von|bei|zu|aus|nach|seit|samt|gegenüber|nebst)$/iu;
const genitivePrepositions = /^(?:wegen|aufgrund|seitens|hinsichtlich|bezüglich|innerhalb|während|zugunsten|anhand|mithilfe|mittels|trotz|statt|anstelle|einschließlich)$/iu;
const partitives = /^(?:viele|einige|wenige|mehrere|manche|meisten|alle|\d[\d.,]*|%|Prozent|zwei|drei|vier|fünf|beide)$/iu;
const quantityWord = /^(?:\d[\d.]*|rund|etwa|circa|ca\.|knapp|fast|über|gut|mehr|weniger|als|bis|insgesamt|mindestens|maximal|dual|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|hundert|tausend)$/iu;
const relatives = /^(?:Kind|Kindes|Sohn|Tochter|Ehemann|Ehefrau|Mann|Vater|Mutter|Ehegatte|Leiche|Helm|Rad|Fahrrad|Leben|Zustand|Körper|Verletzungen|Anwalt|Anwältin)$/u;
const participleAdjective = /^\p{Ll}[\p{L}\p{M}-]*en$/u;
const adjectiveBreakers = /^(?:sind|haben|werden|wurden|waren|hatten|können|konnten|sollen|sollten|müssen|mussten|dürfen|wollen|wollten|gegen|neben|zwischen|sowie|ihnen|denen|[\p{L}]+ieren)$/u;

// `gab den Teilnehmenden Einblicke`: Diese Verben haben die Person im Dativ.
const givesTo =
  /^(?:g[aie]bt?|gaben|geben|bot(?:en)?|biete[nt]?|hilft|helfen|half(?:en)?|dank(?:t|te|ten|en)|ermöglich(?:t|te|ten|en)|erlaub(?:t|te|ten|en)|erklär(?:t|te|ten|en)|vermittel(?:t|te|ten|n)|eröffne(?:t|te|ten|n)|gratulier(?:t|te|ten|en)|schenk(?:t|te|ten|en))$/u;

const givesToBefore = new RegExp(String.raw`(?:^|\s)${givesTo.source.slice(1, -1)}\s+den\s+$`, "u");

function participleCase(before: string, weak: boolean): PluralCase | undefined {
  const words = before.trimEnd().split(/\s+/u);
  let adjectives = false;
  let listed = false;
  let feminineListed = false;
  for (let steps = 0; steps < 10; steps += 1) {
    const word = words.pop();
    if (!word) return weak && listed ? "dative" : undefined;
    const previous = words.at(-1) ?? "";
    // `aller Besucher und Teilnehmenden`: Der Artikel steht vor der Reihe.
    if (/^(?:und|sowie|oder)$/u.test(word) && !adjectives) {
      listed = true;
      continue;
    }
    if (listed && /^\p{Lu}[\p{L}\p{M}-]+(?:(?:[:*_·•]|\/-?)innen|\(innen\))?,?$/u.test(word) && !quantityWord.test(word)) {
      if (/in,?$/u.test(word)) feminineListed = true;
      continue;
    }
    if (/^jeden$/iu.test(word) && /^eines$/iu.test(previous)) return undefined;
    if (singularDeterminers.test(word)) return listed ? (weak ? "dative" : undefined) : "singular";
    if (plainDeterminers.test(word)) return "plain";
    if (genitiveDeterminers.test(word)) {
      // `dank der Leiterin und Teilnehmenden`: Der Artikel gehört nur zur Frau.
      if (feminineListed) return undefined;
      // `das Kind der Bewerbenden`: eine einzelne Frau.
      if (/^der$/iu.test(word) && relatives.test(previous)) return undefined;
      return /^(?:aller|vieler|mehrerer|einiger|sämtlicher|beider)$/iu.test(word) ||
        /^\p{Lu}[\p{L}\p{M}-]+$/u.test(previous) && !participleDativePrepositions.test(previous) ||
        genitivePrepositions.test(previous) || partitives.test(previous) ? "plain" : undefined;
    }
    if (dativeDeterminers.test(word)) {
      if (participleDativePrepositions.test(previous) || /^(?:unter|zwischen)$/iu.test(previous)) return "dative";
      // `die vielen`, `der wenigen`: Der Artikel davor entscheidet.
      if (plainDeterminers.test(previous) || genitiveDeterminers.test(previous) ||
          dativeDeterminers.test(previous)) continue;
      if (dativeOnlyDeterminers.test(word) || givesTo.test(previous)) return "dative";
      return weak ? "dative" : undefined;
    }
    if (participleDativePrepositions.test(word) || word === "zwischen") {
      // `bis zu 50 Teilnehmenden` nennt nur eine Zahl.
      return /^bis$/iu.test(previous) ? undefined : "dative";
    }
    if (quantityWord.test(word)) continue;
    if (participleAdjective.test(word) && !adjectiveBreakers.test(word)) {
      adjectives = true;
      continue;
    }
    // `Studierenden` nach einem Substantiv oder am Satzanfang: für
    // „Studenten“ spielt der Fall keine Rolle.
    return weak && !adjectives ? "dative" : undefined;
  }
  return undefined;
}

const singleWomanBefore =
  /(?:^|\s)(?:(?:mit|von|bei|zu|aus|nach|seit|gegenüber|neben|vor|hinter|unter|über|an|auf|in|laut|dank)\s+(?:der|dieser|[mds]einer|ihrer|unserer)|(?:eine|jede|keine)\s+(?:der|[mds]einer|ihrer|unserer|eurer)|einer|zur|jeder)\s+(?:\p{Ll}+en\s+)?$/iu;
const dativeVerbNear =
  /(?<![\p{L}\p{M}])(?:hilf|hilfst|hilft|half|halfen|helfen?|dank(?:e|st|t|te|en|ten)|folgte?n?|gehörte?|glaubte?|gratulier(?:e|t|te|en)|vertraute?|begegnete?)\s+(?:\S+\s+){0,2}der\s+(?:\p{Ll}+en\s+)?$/iu;
const singularRelativeAfter =
  /^,\s+(?:die|der|deren)\s[^.,;]*?\s?(?<![\p{L}\p{M}])(?:ist|war|hat|hatte|wird|wurde|kann|konnte|soll|sollte|muss|musste|will|wollte|darf)(?![\p{L}\p{M}])|^,\s+die\s[^.,;]*\s(?!nicht|jetzt|dort|mit)\p{Ll}{2,}t(?=\s*[.,;])/u;

function transformInflectedParticiples(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(inflectedParticiplePattern(),
    (match: string, stem: string, ending: string, offset: number, source: string) => {
      const entry = entryFor(`${stem}e`);
      if (!entry || stem[0] === stem[0]!.toLocaleLowerCase(locale)) return match;
      const {replacement: plural, weak} = entry;
      // `den Teilnehmenden Einblicke geben`: Ein Beiwort zu `Ländern` hätte
      // danach die Dativendung -n.
      if (followingNounPattern.test(source.slice(offset + match.length)) &&
          !(givesToBefore.test(source.slice(Math.max(0, offset - 40), offset)) &&
            /^\s+\p{Lu}[\p{L}\p{M}-]*[^\Wns](?![\p{L}\p{M}-])/u.test(source.slice(offset + match.length)))) return match;
      // Ein vorangestelltes `GKV-` gehört zum Wort.
      const before = source.slice(Math.max(0, offset - 140), offset).replace(/[\p{L}\p{M}\d]+-$/u, "");
      if (ending.toLocaleLowerCase(locale) === "er") {
        if (!/(?:^|\s)(?:vieler|aller|einiger|mehrerer|zahlreicher|weniger|beider)\s+(?:\p{Ll}+er\s+)?$/iu.test(before)) return match;
        replacements += 1;
        return applyTokenCase(stem, plural);
      }
      // `mit der Studierenden`, `einer Teilnehmenden`: eine einzelne Frau.
      if (singleWomanBefore.test(before) || pairBefore.test(before) || complementBefore.test(before) || pairAfter.test(source.slice(offset + match.length, offset + match.length + 8)) ||
          (/(?:^|\s)der\s+(?:\p{Ll}+en\s+)?$/iu.test(before) && (dativeVerbNear.test(before) ||
            singularRelativeAfter.test(source.slice(offset + match.length, offset + match.length + 90))))) return match;
      const grammaticalCase = participleCase(before, weak);
      if (!grammaticalCase) return match;
      replacements += 1;
      return applyTokenCase(stem, weak || grammaticalCase !== "dative" || /[ns]$/u.test(plural)
        ? plural : `${plural}n`);
    });
  return {text, replacements};
}

export const salutationParticiplesRule: Rule = {
  id: "salutation.participial-forms",
  risk: "contextual",
  leadingContextCandidate,
  apply: transformParticiples,
  applyWithLeadingContext: transformWithLeadingContext
};
