import type { Rule } from "../core/rule";
import { mapKnownPlural } from "./known-plural-separators";
import { isMasculinePerson, isNominalizedPerson } from "./masculine-person";

// Leerraum am Anfang wird nur ab seinem ersten Zeichen gesucht. Sonst setzt das
// Muster in langen Lücken an jeder Stelle neu an.
const suffixPattern =
  /(?<!\s)\s*\((?:m\s*\/\s*w\s*\/\s*d|w\s*\/\s*m\s*\/\s*d|m\s*\/\s*f\s*\/\s*d|f\s*\/\s*m\s*\/\s*d|m\s*\/\s*w\s*\/\s*x|w\s*\/\s*m\s*\/\s*x)\)/giu;

// Seltenere Schreibweisen gelten nur mit Leerzeichen nach einem
// großgeschriebenen Wort: `f(m, w, d)` und `backup [d|w|m]` bleiben stehen.
const bracketPattern = /(?<!\s)\s+(?:\(([^()[\]]{2,20})\)|\[([^()[\]]{2,14})\])(?!\()/gu;
const precedingTitle = /(?:\p{Lu}[\p{L}\p{M}\p{N}:*\/-]*|\))$/u;
const abbreviations = /^[mwfdxia]([\/|,:_-])[mwfdxia](?:\1[mwfdxia*]){1,2}$/iu;
// Klein und mit m oder w am Anfang ist die Dreierform auch nach `2027`,
// `stationär` oder ohne Leerzeichen eindeutig: `Mechaniker(m:w:d)`.
const triplePattern =
  /(?<!\s)(\s*)(?:\((m|w)\.?\s?([\/|:,-])\s?(m|w)\.?\s?\3\s?(?:d|x|i|\*|div\.?|divers)\.?\)|\((m|w)\s?([\/|])\s?d\s?\6\s?(m|w)\)|\(d\/(m)\/(w)\)|\[(m|w)\s?([\/|])\s?(m|w)\s?\11\s?[dxi]\])(?!\()/gu;
// `(m/w)` steht auch bei Steckern, Umkleiden oder Altersklassen und
// gilt nur nach einer Personenbezeichnung.
const binaryPattern = /(?<!\s)\s*(?:\(\s*(?:m\.?\s*[\/|+:,*]\s*[wf]\.?|[wf]\.?\s*[\/|+:,*]\s*m\.?)\s*\)|\[(?:m\/w|w\/m)\])/giu;
// `Chauffeur Kat. B 80-100% (m/w)`: Das Pensum gibt es nur in Stellenanzeigen.
const workloadBefore = /(?:(?<!\d)100|\d\d\s?%?\s?(?:[-–]|bis)\s?\d{2,3})\s?%$/u;
const wantedBefore = /(?<!\p{L})(?:[Gg]esucht|GESUCHT)[!:]?$/u;
// Altersklassen, Startlisten und Räume: `Schüler C (m/w)`, `WC-Anlagen (m/w)`
const notATitle = /(?:schüler|jugend|senior|junior|spieler|turner|läufer|schwimmer|starter|klasse|meisterschaft|umkleide|kabine|toilette|dusche|(?<!\p{L})wc|welpen|sieger|\p{L}platzierte|(?<!\p{L})[um]\s?\d)/iu;
// `Sachbearbeiter im Export (m/w)`: Der Beruf steht einige Wörter davor.
// `der Zusatz (m/w/i)`, `das Anhängen von (m/w/div)`: hier geht es um das Kürzel.
const mentionBefore = /(?:Zusatz|Kürzel|Abkürzung|Klammer|(?<!\p{L})(?:oder|von|und|mit|wie|als|durch|statt|das|der|die|for|to))\s*[„“"»]?$/u;
const titleWords = /(?:^|[.!?:;|•–]\s+|\s-\s)((?:[\p{L}\p{M}\p{N}&+\/.-]+\s+){1,7}[\p{L}\p{M}\p{N}&+\/.-]+)$/u;
const occupationWithField = /(\p{Lu}[\p{L}-]+)\s+(?:für|im|HF|EFZ|Fachrichtung)(?:\s+[\p{L}\p{N}&\/.-]+){0,5}$/u;
const jobWord = /^\p{Lu}\p{L}*(?:kraft|kauf(?:mann|frau)|fachmann|fachfrau|manager|berater|leiter|leitung|helfer|techniker|mechaniker|elektroniker|mechatroniker|ingenieur|entwickler|verkäufer|verkäuferin|sachbearbeiter|mitarbeiter|assistent|pfleger|arzt|koch|fahrer|monteur|meister|trainer|erzieher|architekt|referent|spezialist|consultant|engineer|developer)$/u;
// `Consultant (alle Geschlechter)`, `Koch (männlich/weiblich/divers)`
const wordedPattern =
  /(?<!\s)\s*\((?:alle\s+Geschlechter|(?:männlich|weiblich)\s*[\/,|]\s*(?:männlich|weiblich)(?:\s*[\/,|]\s*divers)?)\)/giu;
// `Anteil Studenten (männlich/weiblich) 40 %` zählt, statt zu suchen.
const countsBefore = /(?:Anteil|Anzahl|Verteilung|Geschlecht|Statistik|(?<![Aa]usbildungs|[Aa]rbeits)[Pp]lätze?)(?!\p{L})/u;
// `Umsatz (d/w/m)`: Tag, Woche und Monat.
const periodBefore = /(?:umsatz|umsätze|backups?|datum|chart|charts|ansicht|kalender|intervall|zeitraum)$/iu;
const countedBefore = /(?:Anteil|Anzahl|Verteilung|Geschlecht|Studie|Statistik|\d\s+\p{Lu})/u;
const countedAfter = /^\s*(?:[:=]?\s*\d|bitte|nach|ankreuzen)/u;
const occupationEnding =
  /(?:kraft|kräfte|leute|mann|frau|hilfen?|azubis?|manager|engineer|developer|consultant|specialist|trainee|lehrlinge?n?|profis?|coach|redakteure?n?|testern?|designern?|einsteigern?|planer|operations|assistant|director|designer|techniker|monteure?n?|ingenieure?n?|berater|leiter|meister|(?<!\p{L})(?:lead|master|partie|rang|officer|agent))$/iu;
// Geräte und Bauteile, die wie Berufe auf -er enden.
const deviceName = /(?:boxer|(?<!buch|fass)binder|anhänger|verteiler|(?<!buch)halter|ableiter|halbleiter|drucker|rechner|läufer|stecker|adapter|schalter|strahler|leuchter|scheinwerfer)n?$/iu;
const lastWord = /([\p{L}\p{M}]+)$/u;
// Ohne Klammer nur die eindeutige Dreierform nach einem großgeschriebenen
// Wort: `Maler m/w/d gesucht`, aber nicht „Der Zusatz „m/w/d“ steht …“.
const bareTitleBefore = /(?:\p{Lu}[\p{L}\p{M}\p{N}:*\/-]*|\)|\d\s?%|(?<!\d)20[23]\d|(?<!\p{L})(?:gesucht|bundesweit|deutschlandweit|international|ambulant|stationär))$/u;
const barePattern =
  /(?<=[\p{L}\p{M}\p{N}*\/)%-])[^\S\n]+(?:m\s?\/\s?[wf]\s?\/\s?[dx]|[wf]\s?\/\s?m\s?\/\s?[dx]|m\s?\/\s?d\s?\/\s?w|d\s?\/\s?m\s?\/\s?w|M\/W\/D|W\/M\/D|[mw]\|[mw]\|d|m-w-d)(?![\p{L}\p{N}\p{M}\/)*|-])/gu;
// `Facharzt Innere Medizin | m/w/d`, `(Vollzeit, w/m/d)`, `(jeweils m/w/d)`
const separatedPattern =
  /(?<![^\S\n])[^\S\n]*(?:[|,–-]|\(jew(?:\.|eils))[^\S\n]+(?:[mw]\/[mw]\/[dx]|[mw]\|[mw]\|d|M\/W\/D|W\/M\/D|\((?:[mw]\/[mw]\/[dx])\))(\)?)(?=\s*(?:$|[|,)]|[–-]\s))/gu;
// `Barkeeper m/w in Wien`: ohne Klammer nur direkt nach der Berufsbezeichnung.
const bareBinaryPattern = /(?<![^\S\n])[^\S\n]+(?:m\/w|w\/m|[dD]\/[wW]\/[mM])(?![\p{L}\p{N}\p{M}\/)*|-]|[²³]|\s*[:=]?\s*\d(?!\d{0,2}(?:\s?[-–]\s?\d{2,3})?\s?%))/gu;
const bareExcluded = /(?:Geschlecht|Bedeutung|Stellenausschreibung|Unterschied|Zusatz|Kürzel|Abkürzung|Angabe|Bezeichnung|Formulierung|Klammerzusatz|Hinweis|Option|Begriff|Feld|Buchstabe|Ansicht|Maß|Kennzeichnung|[Aa]nzeige|Wort|Kombination|Ausdruck|Vermerk|Auswahl|Variante)(?:s|es|e|n|en)?$/u;

// `Koch (m/w)Standort`: ohne Leerzeichen dahinter bleibt eines stehen.
function spaceBeforeLetter(source: string, end: number): string {
  return /^[\p{L}\p{N}]/u.test(source.slice(end, end + 2)) ? " " : "";
}

function namesOccupation(before: string): boolean {
  const word = lastWord.exec(before)?.[1];
  if (word && deviceName.test(word)) return false;
  return word !== undefined && /^\p{Lu}/u.test(word) &&
    (occupationEnding.test(word) || isMasculinePerson(word) || isNominalizedPerson(word.replace(/r$/u, "")) ||
      mapKnownPlural(word.replace(/n$/u, "")) !== undefined);
}

function namesTitle(before: string): boolean {
  if (namesOccupation(before)) return true;
  // `zwei Elektroniker für Energie- und Gebäudetechnik (m/w)`
  const head = occupationWithField.exec(before)?.[1];
  if (head !== undefined && !notATitle.test(before.slice(before.lastIndexOf(head))) && namesOccupation(head)) return true;
  // `Sales Berater im Aussendienst – Region Berlin (m/w)`
  const place = /^(.*\S)\s+[–-]\s+(?:Region|Raum|Standort)?\s*\p{Lu}[\p{L}-]+$/u.exec(before)?.[1];
  if (place !== undefined && namesTitle(place)) return true;
  // `Spengler EFZ`, `Industriemeister Chemie IHK`
  const degree = /^(.*\p{L})\s+(?:EFZ|EBA|IHK|HF|BP)$/u.exec(before)?.[1];
  if (degree !== undefined && namesOccupation(degree)) return true;
  const title = titleWords.exec(before)?.[1];
  return title !== undefined && title.split(/\s+/u).some((word) => jobWord.test(word) ||
    !notATitle.test(title) && namesOccupation(word));
}

function isGenderSuffix(content: string, input: string, before: string): boolean {
  // Nur klein: `(GN)` ist meist eine andere Abkürzung. Neben `(gl)` oder
  // `(de)` ist `(gn)` ein Sprachkürzel.
  if (/^gn\*?$/u.test(content)) return !/\((?!gn\))\p{Ll}{2}\)/u.test(input);
  // `Industriemechaniker (GN)` nur direkt nach dem Beruf
  if (content === "GN") return namesOccupation(before);
  // `Musterstadt (F / M)`: Frühstück und Mittagessen im Reiseplan
  if (/^F\s*\/\s*M$/u.test(content)) return namesOccupation(before);
  const compact = content.replace(/^jeweils\s/iu, "").replace(/\s/gu, "").toLowerCase()
    .replace(/div(?:ers|\.)?$/u, "d");
  if (!abbreviations.test(compact)) return false;
  // Mit Strich nur die übliche Folge: `(d-w-m)` ist oft Tag, Woche, Monat.
  if (/[-_]/u.test(compact) && !/^(?:m.[wf].d|w.m.d)$/u.test(compact)) return false;
  const letters = compact.replace(/[^a-z]/gu, "");
  // `(d/w/m)` steht auch für Tag, Woche und Monat.
  if (letters === "dwm" && !namesOccupation(before) && /Tag|Woche|Monat|Zeitraum/u.test(input)) return false;
  return new Set(letters).size === letters.length &&
    /m/u.test(letters) && /[wf]/u.test(letters) && (/[dx]/u.test(letters) || /\*$/u.test(compact) ||
      // `(F/M/A)` sind Mahlzeiten, `(m/w/a)` und `(w/i/m)` Geschlechter.
      /w/u.test(letters) && /[ia]/u.test(letters));
}

export const jobAdSuffixesRule: Rule = {
  id: "job-ad.gender-suffixes",
  risk: "contextual",

  apply(input) {
    if (!/[([]|(?<!\p{L})[mwdMWD]\s?[\/|-]\s?[mwfdMWFD](?!\p{L})/u.test(input)) return {text: input, replacements: 0};
    let replacements = 0;
    const text = input.replace(suffixPattern, (match: string, ...rest: unknown[]) => {
      const source = rest.at(-1) as string;
      replacements += 1;
      return spaceBeforeLetter(source, (rest.at(-2) as number) + match.length);
    }).replace(bracketPattern, (match: string, round: string | undefined, square: string | undefined,
      offset: number, source: string) => {
      const before = source.slice(Math.max(0, offset - 60), offset);
      const anyGender = /^all\s+genders?(?:\s+welcome)?$/iu.test(round ?? square!);
      if (anyGender ? !/\S/u.test(before) || mentionBefore.test(before)
        : !isGenderSuffix((round ?? square!).trim(), input, before) ||
          /^[([]\s*(?:d|m\s*[\/|,]\s*d)/iu.test(match.trim()) && periodBefore.test(before) ||
          !precedingTitle.test(before)) return match;
      replacements += 1;
      return spaceBeforeLetter(source, offset + match.length);
    }).replace(triplePattern, (match: string, space: string, ...rest: (string | number | undefined)[]) => {
      const offset = rest.at(-2) as number;
      const source = rest.at(-1) as string;
      const letters = match.replace(/[^mw]/gu, "");
      // `function f (m, w, d)`: Mit Komma nur nach einem großen Wort.
      if (match.includes(",") && !precedingTitle.test(source.slice(Math.max(0, offset - 60), offset))) return match;
      if (new Set(letters).size !== 2 || letters.length !== 2 || mentionBefore.test(source.slice(Math.max(0, offset - 40), offset)) || (!space && !/\p{L}{3}$/u.test(source.slice(0, offset))) || offset === 0 ||
          (/^\s*\((?:d|[mw]\W{1,2}d)/u.test(match) && periodBefore.test(source.slice(Math.max(0, offset - 30), offset)))) return match;
      replacements += 1;
      return spaceBeforeLetter(source, offset + match.length);
    }).replace(wordedPattern, (match: string, offset: number, source: string) => {
      if (countedBefore.test(source.slice(Math.max(0, offset - 60), offset)) ||
          countedAfter.test(source.slice(offset + match.length, offset + match.length + 20)) ||
          !namesTitle(source.slice(Math.max(0, offset - 90), offset)) &&
          !workloadBefore.test(source.slice(Math.max(0, offset - 20), offset))) return match;
      replacements += 1;
      return spaceBeforeLetter(source, offset + match.length);
    }).replace(binaryPattern, (match: string, offset: number, source: string) => {
      // `Schüler (m/w): 12/14` ist eine Statistik.
      if (/^\s*(?:[:=]\s*\d|\d+\s?%\s*[\/|])/u.test(source.slice(offset + match.length, offset + match.length + 12)) || /W\/m/u.test(match) ||
          countsBefore.test(source.slice(Math.max(0, offset - 60), offset)) ||
          !workloadBefore.test(source.slice(Math.max(0, offset - 20), offset)) &&
          !wantedBefore.test(source.slice(Math.max(0, offset - 20), offset)) &&
          // Mit `+`, `:` oder Komma nur direkt nach dem Beruf: `U16 (m+w)`
          !(/[+:,*]/u.test(match) ? namesOccupation : namesTitle)(source.slice(Math.max(0, offset - 90), offset))) return match;
      replacements += 1;
      return spaceBeforeLetter(source, offset + match.length);
    });
    if (!/[mwd]\s?[\/|-]\s?[mwfd]/iu.test(text)) return {text, replacements};
    const bareResult = text.replace(separatedPattern, (match: string, closing: string, offset: number, source: string) => {
      const before = source.slice(Math.max(0, offset - 60), offset);
      const opened = match.trimStart().startsWith("(");
      if (offset === 0 || mentionBefore.test(before) || bareExcluded.test(before) || !/[\p{L})%\d]$/u.test(before) ||
          opened !== Boolean(closing) && (opened || !/\([^()]*$/u.test(before))) return match;
      replacements += 1;
      return opened ? "" : closing;
    }).replace(barePattern, (match: string, offset: number, source: string) => {
      const before = source.slice(Math.max(0, offset - 60), offset);
      if (bareExcluded.test(before) || !bareTitleBefore.test(before)) return match;
      replacements += 1;
      return "";
    }).replace(bareBinaryPattern, (match: string, offset: number, source: string) => {
      const before = source.slice(Math.max(0, offset - 60), offset);
      if (!namesOccupation(before) && !/ (?:EFZ|EBA|IHK)$/u.test(before) || notATitle.test(lastWord.exec(before)![1]!) ||
          !namesTitle(before)) return match;
      replacements += 1;
      return "";
    });
    return { text: bareResult, replacements };
  }
};
