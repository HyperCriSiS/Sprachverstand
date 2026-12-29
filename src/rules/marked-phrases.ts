import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { isMasculinePerson, isNominalizedPerson, mapPersonSingular, masculineOfFeminine } from "./masculine-person";
import type { GrammaticalCase } from "./person-lexicon";
import { englishTitle, partitive } from "./marked-determiners";
import { isKnownStem } from "./marker-variants";
import { severalBefore } from "./spelled-out-pairs";
import { agentNoun, noAgent } from "./unmarked-singular";
import { contractions, determinersMatch, lower, matchCase, pluralVerbFollows } from "./matching-person-pairs";

/*
 * Eine Wortgruppe wird als Ganzes gelesen: Artikel, Beiwörter, Personenwort.
 * Jedes Glied darf ein Zeichen tragen (`ein:e erfahrene:r und engagierte:r
 * Lehrer:in`, `den*die Andere*n`, `einen Auszubildende(n)`). Der Artikel legt
 * den Fall fest, die Beiwörter richten sich danach. Passt ein Glied nicht,
 * bleibt die ganze Gruppe stehen.
 */
const sign = String.raw`(?:[:*_·•]|\/\s?-?)`;
const mark = String.raw`(?:${sign}([nrsmeNRSME])|\(-?([nrsmeNRSME])\))(?![\p{L}\p{M}])`;
const forms = String.raw`d(?:er|ie|en|em|es)|(?:[mdsk])?ein(?:e[nmrs]?)?|ihr(?:e[nmrs]?)?|unser(?:e[nmrs]?)?|euer|eure[nmrs]?|(?:jed|dies|welch|manch)e[nmrs]?|irgendeine?[nmrs]?|zu[mr]|vom|im|am|beim`;
const start = lazyPattern(String.raw`(?<![\p{L}\p{M}:*_\/·•(-])(?:(${forms}|von\s+der(?=\s?\/|\s+(?:oder|bzw\.)))(?:(?:\s?[:*_\/]\s?|\s+(?:oder|bzw\.|beziehungsweise)\s+)(${forms}|von\s+der)|${mark})?(?=\s)|(?=\p{Lu}[\p{L}\p{M}-]{3,}[eE](?:${sign}|\()[rR]))`, "giu");
const adjective = lazyPattern(String.raw`(\s*(?:,|\s(?:und|oder|&|\/))?\s+|)((?:(?:sehr|besonders|[Ss]taatlich|speziell|fachlich|neu|\p{Ll}+weise|\p{Ll}{3,}(?:isch|lich|ell|iert|voll))\s+)?)(?!(?:(?:unser|dies|jen|jed|welch|manch|[mdsk]?ein|ihr|eur|all|viel|mehrer|beid)e[nrms]?|oder|sowie|aber|immer|unter|über|hinter|weder|wieder|heute|ohne|bitte|gerne|\p{L}*einander)(?!\p{L}))(\p{L}[\p{L}\p{M}-]{2,}?[eE])(?:([nrsmNRSM])?${mark}|([nr])?(?=[\s.,;:!?)]|$))`, "uy");
const numeral = /\s+(?:\d\.|Gepr\.|Dipl\.|stellv\.|stv\.)(?=\s)/uy;
const noun = lazyPattern(String.raw`\s+((?:\p{Lu}[\p{L}\p{M}]+-\s+(?:und|oder)\s+)?)(\p{Lu}[\p{L}\p{M}-]*)`, "uy");
const nounMarker = lazyPattern(String.raw`^(?:${sign}{1,2}[iI][nN]|\(-?[iI][nN]\))(?![\p{L}\p{M}-])`, "u");
// `Facharzt*ärztin`, `Pflegefachmann:frau`
const secondHalf = lazyPattern(String.raw`^${sign}(?:frau|(?:[Oo]ber)?[Ää]rztin|[Aa]nwältin|[Rr]ätin|[Kk]öchin)(?![\p{L}\p{M}-])`, "u");
// `Kollegin/-en`, `Logopädin/-e`: Die Endung gehört zur männlichen Form.
const masculineEnding = lazyPattern(String.raw`^\/-?(?:en|e|n)(?![\p{L}\p{M}-])`, "u");
const nounEnding = lazyPattern(String.raw`^${mark}`, "u");
const binnenI = /^(.*\p{Ll})In$/u;
const feminineRole = /(?:kraft|hilfe|person)$/iu;
// `jeder, der/die Hilfe braucht`: kein Artikel und keine Person.
const relativeStart = /,\s+(?:\p{Ll}+\s+)?$/u;
const noRole = /^(?:(?:Nach|Sofort|Ab|Bei|Mit|Selbst)?[Hh]ilfe|(?:Tat|Spann|Arbeits|Kauf|Schaffens)?[Kk]raft)$/u;
// `der*die nächste*n`, `kein*e andere*r`: ohne Hauptwort eindeutig.
const standalone = /^(?:ander|nächst|erst|zweit|dritt|letzt|einzig|einzeln|solch|best|schnellst|ganz\s?neu)$/u;
const roleBefore = /(?<!\p{L})(?:als|oder|und|bist|sind|wie|mal|bin)\s+$/iu;
const standaloneEnd = /^(?:\s*[.,;:!?)“”"–]|\s*$|\s+\p{Ll})/u;
const nominalizedEnding = /(?:nde|ene|ive|ische|liche|igte|ierte|rtige|tete|ete|erte|agte|hlte|ltige|dige|tige|ste|tte|ere|rne|pfte)$/iu;
// Diese Wörter meinen Frauen oder standen schon immer für sich.
const openPerson = /^(?:schwangere|gebärende|stillende|wöchnende|witwe|verlobte|unbekannte|erwachsene)$/iu;
const clauseStart = /(?:^|[.!?:;–•„"]\s*|(?<!\p{L})(?:[Ff]ast|[Dd]ass|[Ww]enn|[Ww]eil|[Oo]b)\s+)$/u;
const subjectQuestion = /(?:Was\s+(?:macht|verdient|tut|kann|muss|ist)|Wie\s+viel\s+verdient|Welche\s+Aufgaben\s+(?:übernimmt|hat))\s+$/u;
const ownArticle = /^(?:von|vom|manche|irgend|eures|eine$)|[^n]er$/iu;
const markedWord = lazyPattern(String.raw`^\s*([\p{L}\p{M}-]+?)(?=${sign}|\(|In(?!\p{L}))`, "u");
// `des Verbrauchers(in)`; `des Fahrers/in Jahren` meint ein echtes „in“.
const bracketGenitive = /^\p{Lu}[\p{L}-]+ers\(-?in\)/u;
const obliqueBefore = /(?<!\p{L})(?:mit|von|bei|zu|aus|nach|seit|für|gegen|ohne|durch|um)\s+$/iu;
const ordinal = /(?:^|\P{L})(?:erste|zweite|dritte|[vf]ierte|fünfte|sechste|siebte|achte|zehnte|andere|einzelne)$/iu;
// `Geprüfter`, `Technischer`, aber nicht `Newsletter`, `Tiger`, `Kalender`.
const capitalAdjective =
  /(?:ische|liche|ale|elle|ierte|igte|erte|hlte|agte|prüfte|lernte|tete|nannte|stellte|(?:schnell|jüng|ält|klein|größ|höch|be|lieb)ste|\p{L}{3}(?<!^Sz)ene|are|[^sSpPlL]ende|(?:er|el)nde|\p{L}{4}(?<!lä|nn)ige)$/u;
const nounBefore = /[^\s.!?:;,–(]\s+\p{Lu}[\p{L}-]+\s+$/u;
const englishWord = /^(?:\p{Lu}{2,5}|Sales|Marketing|Senior|Junior|Operations|Product|Project|Content|Data|Software|Business|Account|Key|Social|Media|Digital|Online|Web|Cloud|Security|Customer|Success|Global|Supply|Chain|Human|Resources?|Office|Event|Community|Performance|Team|Technical|Service|Area|Store|Change|Lean|Scrum|Requirements|Quality|Risk)$/u;
const accusativeBefore = /(?<!\p{L})(?:such|brauch|stell|find|bestimm|wähl|für|gegen|ohne|durch)\p{Ll}*\s+(?:(?:Sie|wir|ich|ab|per|sofort|noch|dringend|zusätzlich)\s+)*$/iu;
const inflectedBefore = /(?:\d|(?<!\p{L})(?:de[rmns]|die|das|\p{L}*ein(?:e[rnms]?)?|\p{L}*ihre?[rnms]?|unsere?[rnms]?|jede[rnms]?|diese[rnms]?|aller?|viele[rn]?|zwei|drei|mit|von|bei|zu|zur|zum|aus|nach|für|sucht|suchen|e|r|n)|\)|e[:*_/(]-?[rn]\)?|\p{Ll}e[rn]?)\s+$/iu;

interface Article {
  readonly text: string;
  /** Endung der Beiwörter dahinter. */
  readonly ending: "e" | "en" | "er";
}

function article(word: string): Article {
  const plain = lower(word);
  const ending = /^(?:der|(?:jed|dies|welch|manch)er)$/u.test(plain) ? "e"
    : /^(?:(?:irgend|[mdsk])?ein|ihr|unser|euer)$/u.test(plain) ? "er" : "en";
  return {text: word, ending};
}

function readArticle(first: string, second: string | undefined, marked: string | undefined): string | undefined {
  const base = lower(first);
  if (second) {
    const other = lower(second).replace(/^von\s+der$/u, "von der");
    const expand = (word: string): readonly string[] => word === "von der" ? ["von", "der"] : contractions.get(word) ?? ["", word];
    const [[firstPreposition, one], [secondPreposition, two]] = [expand(base), expand(other)] as [string[], string[]];
    if (firstPreposition !== secondPreposition) return undefined;
    // `mit seinem/ihrer Stellvertreter(in)`
    if (/^sein/u.test(one!) && /^ihr/u.test(two!) && determinersMatch(two!.replace(/^ihr/u, "sein"), one!)) return first;
    return determinersMatch(one!, two!) ? matchCase(first, second) : determinersMatch(two!, one!) ? first : undefined;
  }
  if (!marked) return first;
  const ending = lower(marked);
  if (base === "zum" && ending === "r") return first;
  if (base === "zur" && ending === "m") return `${first.slice(0, 2)}m`;
  if (base === "der") return ending === "s" || ending === "m" ? `${first.slice(0, 2)}${ending}` : undefined;
  if (/e[ms]$/u.test(base)) return ending === "r" ? first : undefined;
  if (/er$/u.test(base) && !/^(?:unser|euer)$/u.test(base)) return ending === "m" || ending === "s" ? first.slice(0, -1) + ending : undefined;
  if (/^(?:(?:irgend|[mdsk])?ein|ihr|unser)$/u.test(base)) return ending === "e" ? first : undefined;
  if (!base.endsWith("e")) return undefined;
  if (ending === "n") return `${first}n`;
  if (ending !== "r") return undefined;
  return /^(?:jed|dies|welch|manch)e$/u.test(base) ? `${first}r` : base === "eure" ? `${first[0]}uer` : first.slice(0, -1);
}

const plainArticle = /^(?:(?:irgend|[mdsk])?ein(?:e[nms])?|ihre?[nms]|unsere?[nms]|eure[nms]|de[nms]|jede[rnms]|diese[nms]|zum|vom|im|am|beim)$/u;

interface Phrase { readonly start: number; readonly end: number; readonly text: string; readonly changes: number }

function readPhrase(input: string, match: RegExpExecArray, markedNounOnly: boolean): Phrase | undefined {
  const [whole, first, second, plainMark, bracketMark] = match;
  const marked = plainMark ?? bracketMark;
  let determiner: string | undefined;
  if (first !== undefined) {
    determiner = readArticle(first, second, marked);
    if (determiner === undefined) return undefined;
  }
  const before = input.slice(Math.max(0, match.index - 40), match.index);
  if (first !== undefined && !second && !marked && !plainArticle.test(lower(first))) {
    // `Was macht eine Lean Manager:in?`
    if (!markedNounOnly) return undefined;
    if (/^eine$/iu.test(first) && subjectQuestion.test(before)) determiner = first.slice(0, 3);
    else return undefined;
  }
  if (first === undefined && !roleBefore.test(before) && inflectedBefore.test(before)) return undefined;
  // `Fragen Sie manche/r …`: Hier müsste der vierte Fall stehen.
  if (lower(marked ?? "") === "r" && /^(?:jed|manch|dies|welch)e$/iu.test(first!) && /(?<!\p{L})(?:frag|such|brauch)\p{Ll}*\s+(?:Sie\s+|wir\s+)?$/iu.test(before)) return undefined;
  // `mit jede:r andere:r …`: Der geschriebene Fall passt nicht zum Verhältniswort.
  if (lower(marked ?? "") === "r" && /e$/iu.test(first!) && /(?<!\p{L})(?:mit|bei|von|zu|aus|nach|seit|gegenüber)\s+(?:je\s+|[^.;!?]*\sund\s|[^.;!?]*,\s)?$/iu.test(before)) return undefined;
  // `die Rolle eine/r Lehrer/in` meint den zweiten Fall.
  if (lower(marked ?? "") === "r" && /^(?:[mdsk]?ein|ihr|unser)e$/iu.test(first!) && nounBefore.test(before)) return undefined;
  // `des oder der Verkündiger`, `den bzw. die Erben`: einer oder mehrere.
  const severalPossible = /\s(?:oder|bz|bez)/u.test(whole) && /^d(?:e[ns]\s.*\sd(?:ie|er)|(?:ie|er)\s.*\sde[ns])$/iu.test(whole);
  if (severalPossible && severalBefore.test(before)) return undefined;
  let position = match.index + whole.length;
  const parts: {lead: string; stem: string; upper: boolean}[] = [];
  let endings = "";
  let marks = second || marked ? 1 : 0;
  let last = "";
  // Ohne Hauptwort endet die Gruppe beim letzten Glied mit Zeichen oder
  // Großbuchstaben: In `Den 1. Vorsitzende(n) wählen` ist `wählen` kein Beiwort.
  let closed = {position, size: 0};
  for (let count = 0; count < 6; count += 1) {
    numeral.lastIndex = position;
    const digits = first === undefined ? null : numeral.exec(input);
    if (digits) {
      parts.push({lead: digits[0], stem: "", upper: false});
      position = numeral.lastIndex;
      continue;
    }
    const pattern = adjective();
    pattern.lastIndex = position;
    const found = pattern.exec(input);
    if (!found) break;
    const [, lead, adverb, stem, written, one, two, plain] = found;
    if (lead === "" && !(first === undefined && count === 0) || first === undefined && count === 0 && lead !== "") break;
    const ending = lower(one ?? two ?? "");
    const capital = /^\p{Lu}/u.test(stem!);
    // Ohne Zeichen beugt sich nur ein echtes Beiwort mit.
    if (!ending && capital && !capitalAdjective.test(stem!) && !isNominalizedPerson(stem!) && !ordinal.test(stem!)) break;
    if (!ending && plain === undefined && determiner === undefined) break;
    // `Kinder/s`, `Vertreter/s`, `Ihr(e) Newsletter`: ein Hauptwort.
    const inflection = written ?? plain ?? "";
    if (capital && (written || inflection === "r") && !isNominalizedPerson(stem!) && !ordinal.test(stem!) &&
      // `des/der Heckscheibenwischer`: Hinter `des` heißt kein Beiwort so.
      (!capitalAdjective.test(stem!) || isMasculinePerson(stem! + inflection) || /(?:des|dem|den|e[nms])$/iu.test(determiner ?? ""))) break;
    // `Unser(e) Hoster`: ein Hauptwort, kein Beiwort auf -er.
    if (!ending && capital && isMasculinePerson(stem! + (plain ?? ""))) break;
    parts.push({lead: lead! + adverb!, stem: stem!, upper: /^\P{Ll}+$/u.test(stem!)});
    endings += ending || plain || "";
    if (ending) marks += 1;
    if (written) endings += written;
    position = pattern.lastIndex;
    last = stem!;
    if (ending || capital) closed = {position, size: parts.length};
    // `dem Betroffenen benannte Vertrauensperson`: Die Gruppe ist zu Ende.
    if (capital && isNominalizedPerson(stem!) && /^\s+\p{Ll}/u.test(input.slice(position, position + 4))) break;
  }
  // Einen Artikel allein vor `X:in` löst die Regel für Artikelpaare, sofern
  // sie Artikel und Wort kennt.
  if (parts.length === 0 && markedNounOnly && !ownArticle.test(first!) &&
    (second === undefined || lower(first!)[0] === lower(second)[0]) &&
    !secondHalf().test(input.slice(position).replace(/^\s*[\p{L}-]+/u, "").slice(0, 14)) &&
    isKnownStem(markedWord().exec(input.slice(position, position + 60))?.[1] ?? "Arzt")) return undefined;
  if (lower(marked ?? "") === "r" && /n/u.test(endings) && /e$/iu.test(first!) && !accusativeBefore.test(before)) return undefined;
  if (determiner !== undefined && /n/u.test(endings) && /^(?:(?:irgend|[mdsk])?ein|ihr|unser)$/u.test(lower(determiner)) && !/r/u.test(endings)) {
    // `Wir stellen ein erfahrene/n Koch`: „ein“ gehört zu „einstellen“.
    if (lower(determiner) === "ein" && /(?<!\p{L})stell\p{Ll}*\s+(?:(?:Sie|wir|ich)\s+)?$/iu.test(before)) return undefined;
    determiner += "en";
  }
  else if (determiner !== undefined && /^(?:(?:irgend|[mdsk])?ein|ihr|unser)$/u.test(lower(determiner)) && marked && accusativeBefore.test(before)) determiner += "en";
  const form = determiner === undefined ? {text: "", ending: "er" as const} : article(determiner);
  if (/r/u.test(endings) && form.ending === "en" && !/(?:em|es|zum|vom|im|am|beim|en)$/u.test(lower(form.text))) return undefined;
  if (determiner === undefined && /[nsm]/u.test(endings)) return undefined;
  if (form.ending === "e" && /[nsm]/u.test(endings)) return undefined;

  // `mit der/die Kolleg*in`: Der geschriebene Fall passt nicht.
  if (second !== undefined && lower(form.text) === "der" && obliqueBefore.test(before)) return undefined;
  const grammaticalCase: GrammaticalCase = form.ending !== "en" ? "nominative"
    : /es$|^des$/u.test(lower(form.text)) ? "genitive" : /(?:em|zum|vom|im|am)$/u.test(lower(form.text)) ? "dative" : "accusative";
  // Das Hauptwort.
  const pattern = noun();
  pattern.lastIndex = position;
  const word = pattern.exec(input);
  let tail: string | undefined;
  let end = position;
  let feminine = false;
  if (word) {
    let [text, prefix, name] = word as unknown as [string, string, string];
    let after = input.slice(position + text.length, position + text.length + 12);
    // `Beschluss des BundesratesIn seiner Sitzung`: Hier fehlt ein Leerzeichen.
    const binnen = /esIn$/u.test(name) ? undefined : binnenI.exec(name)?.[1];
    const marker = binnen ? "" : (nounMarker().exec(after) ?? secondHalf().exec(input.slice(position + text.length, position + text.length + 14)))?.[0];
    const resolved = marker === undefined
      ? masculineEnding().test(after) && /in$/u.test(name) ? masculineOfFeminine(name, grammaticalCase) : undefined
      : resolveNoun(binnen ?? name, grammaticalCase);
    // Trägt nur das Personenwort ein Zeichen, reichen meist die Einzahlregeln.
    if (resolved !== undefined && marks === 0 && !bracketGenitive.test(name + after) &&
      (isKnownStem(binnen ?? name) || /s$/u.test(name) || lower(first ?? "") === "jeder" && !clauseStart.test(before))) return undefined;
    if (resolved !== undefined) {
      if (!markedNounOnly && marker !== undefined) return undefined;
      tail = text.slice(0, text.length - name.length) + resolved;
      end = position + text.length + (marker ?? masculineEnding().exec(after)![0]).length;
      marks += 1;
    } else if (markedNounOnly) return undefined;
    // `Freund(e)`, `Kind/es` zählen, sie gendern nicht.
    else if (/^(?:[:*_·•\/(]|\s*\/\s*\p{Lu}|-\p{L})/u.test(after) && (!/[nr]/iu.test(nounEnding().exec(after)?.slice(1).join("") ?? "") || /er$/u.test(name))) return undefined;
    else if (feminineRole.test(name) && !prefix && determiner !== undefined && (second || marked)) {
      if (relativeStart.test(before) && second || noRole.test(name)) return undefined;
      feminine = true;
      tail = text;
      end = position + text.length;
    } else {
      let from = position;
      for (let count = 0; count < 4; count += 1) {
        // `eine*n Senior Projektmanager*in`: Der Titel geht weiter.
        const continues = /^(?:Senior|Junior)$/u.test(name) && /^\s+\p{Lu}/u.test(input.slice(from + text.length, from + text.length + 4));
        if (!continues && (isMasculinePerson(name) && !/(?:kind|mitglied|model|mädchen|opfer|talent)$/iu.test(name) && !(form.ending !== "en" && /en$/u.test(name)) ||
            /(?:kauf|fach|wehr|ob|haupt)mann$/iu.test(name) || englishTitle.test(name) || name === "Ex" ||
            // `Medizinische(r) Fachangestellter`, `der oder des Unabhängigen Beauftragten`
            isNominalizedPerson(name.replace(/r$/u, "")) && !/^\s+\p{Lu}/u.test(input.slice(from + text.length, from + text.length + 4)) && (form.ending === "er" ? /er$/u.test(name)
              : form.ending === "e" ? /e$/u.test(name) : /en$/u.test(name) && (marks > 1 || grammaticalCase !== "accusative")))) {
          end = from + text.length;
          // `unser(e) Hoster` kann mehrere meinen.
          if (parts.length === 0 && !second && /^(?:[mdsk]ein|ihr|unser)$/u.test(lower(first ?? "")) && /(?:er|en)$/u.test(name)) return undefined;
          // `den Geprüfte/r Berufspädagoge`: Der Fall ist schon falsch.
          if (form.ending === "en" && /e$/u.test(name) && isMasculinePerson(`${name}n`)) return undefined;
          // `der oder die Täter` können mehrere sein.
          if (parts.length === 0 && /^(?:der|die)$/u.test(lower(first ?? "")) && /^(?:der|die)$/u.test(lower(second ?? ""))) return undefined;
          if (severalPossible && /(?:er|en)$/u.test(name)) return undefined;
          tail = input.slice(position, end);
          end += nounMarker().exec(input.slice(end, end + 8))?.[0].length ?? 0;
          // `des:der Azubi`
          if (grammaticalCase === "genitive" && mapPersonSingular(name, "nominative") === name) {
            tail = tail.slice(0, -name.length) + (mapPersonSingular(name, "genitive") ?? name);
          }
          break;
        }
        if (!englishWord.test(name)) break;
        from += text.length;
        pattern.lastIndex = from;
        const next = pattern.exec(input);
        if (!next) break;
        [text, prefix, name] = next as unknown as [string, string, string];
      }
      // `kein:e Lehrer oder Lehrerin`
      if (tail && /^\s+(?:oder|bzw\.|und)\s+\p{Lu}\p{L}*in(?!\p{L})/u.test(input.slice(end, end + 40))) return undefined;
    }
  } else if (markedNounOnly) return undefined;
  // `einer*m unserer Berater`
  if (tail === undefined && parts.length === 0 && marked && form.ending === "en" && partitive.test(input.slice(end, end + 80))) tail = "";
  if (tail === undefined) {
    end = closed.position;
    parts.length = closed.size;
    last = parts.at(-1)?.stem ?? "";
    // `den*die Andere*n`, `als Berufstätige(r)`: Das letzte Glied ist selbst die Person.
    if (!last) return undefined;
    const rest = input.slice(end, end + 30);
    if (/^(?:[:*_·•\/(-]\S|\s*\/\s)/u.test(rest)) return undefined;
    if (/^\p{Lu}/u.test(last)) {
      if (openPerson.test(last) && (determiner === undefined || /n/u.test(endings) && lower(marked ?? "") !== "n")) return undefined;
      if (/^\s+\p{Lu}/u.test(rest) && (determiner === undefined || !isNominalizedPerson(last))) return undefined;
      if (!isNominalizedPerson(last) && !(determiner !== undefined && (nominalizedEnding.test(last) || ordinal.test(last) || marks > 1 && form.ending !== "en" && last !== "Witwe")) &&
        !(roleBefore.test(before) && (nominalizedEnding.test(last) || ordinal.test(last)))) return undefined;
      if (determiner === undefined && !roleBefore.test(before) && !/(?:^|[.!?:;,(|–•])\s*$/u.test(before)) return undefined;
    } else if (!standalone.test(lower(last).slice(0, -1)) || !standaloneEnd.test(rest)) return undefined;
  }
  if (marks === 0 || /[„“"‚'»]$/u.test(before) && /^[“”"‘'«]/u.test(input.slice(end))) return undefined;
  // `Die oder der Betroffene können …`
  if (second && pluralVerbFollows(form.text, before, input.slice(end, end + 40))) return undefined;
  // Der Plural `die … n` ist ohne Zeichen am Wort nicht auszuschließen.
  if (tail === undefined && second && (!/[nr]/u.test(endings) || severalPossible && marks === 1 && grammaticalCase === "accusative") && form.ending !== "e") return undefined;
  if (feminine) {
    const plain = lower(first!);
    const feminineArticle = second ? (determiner === first ? matchCase(first!, second) : first!)
      : /^(?:unser|euer)$/u.test(plain) ? `${first!.replace(/uer$/u, "ur")}e`
      : /(?:em|es|er|zum|zur)$/u.test(plain) ? (plain.startsWith("zu") ? `${first!.slice(0, 2)}r` : first!.replace(/e[msr]$/u, "er")) : `${first!.replace(/e[rn]?$/u, "")}e`;
    const ending = /(?:er|zur|von der)$/u.test(lower(feminineArticle)) ? "en" : "e";
    return {start: match.index, end, changes: marks,
      text: feminineArticle + parts.map((part) => part.lead + (part.stem && part.stem.slice(0, -1) + ending)).join("") + tail};
  }
  const written = parts.map((part) => part.lead + (part.stem && part.stem.slice(0, -1) + (part.upper ? form.ending.toUpperCase() : form.ending))).join("");
  const text = form.text + written + (tail ?? "");
  return text === input.slice(match.index, end) ? undefined : {start: match.index, end, text, changes: marks};
}

const hint = lazyPattern(String.raw`\p{Ll}(?:${sign}|\()-?in(?!\p{L})|\p{Ll}In(?!\p{L})|\p{L}(?:${sign}|\()-?[nrsmeNRS]\)?(?!\p{L})|(?:[*:_]|\s?\/\s?|\s(?:oder|bzw\.|beziehungsweise)\s+)(?:d(?:er|ie|e[nms])|[kmds]?eine|zu[mr]|vom|von|jede|diese|ihre|eure|unsere)(?!\p{L}{3})`, "u");

function resolveNoun(name: string, grammaticalCase: GrammaticalCase): string | undefined {
  const mapped = mapPersonSingular(name, grammaticalCase);
  if (mapped !== undefined) return mapped;
  // `des Leistungsbeziehers:in`, `dem Kollegen*in`: schon gebeugt
  // Aus `eine/n Pädagoge/in` wird `einen Pädagogen`.
  if (isMasculinePerson(name)) return grammaticalCase !== "nominative" && /e$/u.test(name) && isMasculinePerson(`${name}n`) ? `${name}n`
    : grammaticalCase !== "genitive" || /[sn]$/u.test(name) ? name : undefined;
  // `eines/einer Nachwuchssportlers/in`, `einem Videoteamer*in`: nicht im Lexikon
  if (grammaticalCase === "genitive" && /ers$/u.test(name) && agentNoun.test(name.slice(0, -1)) && !noAgent.test(name.slice(0, -1))) return name;
  return /(?:kauf|fach|wehr|ob|haupt)mann$/iu.test(name) || agentNoun.test(name) && !noAgent.test(name)
    ? name + (grammaticalCase === "genitive" ? "s" : "") : undefined;
}

// Das Zeichen am Personenwort selbst: `Lehrer:in`, `LehrerIn`, `Kollegin/-en`
const nounHint = /[:*_·•\/(] ?-?[iI][nN](?![a-zäöüß])|[a-zäöüß]In(?![a-zäöüß])|in\/-?en?(?![a-zäöüß])|in\/-?n(?![a-zäöüß])|[:*_·•\/] ?-?(?:frau|(?:[oO]ber)?[äÄ]rztin|[aA]nwältin|[rR]ätin|[kK]öchin)/u;

export function resolveMarkedNounPhrases(input: string, markedNounOnly: boolean): TransformResult {
  if (markedNounOnly && !nounHint.test(input)) return {text: input, replacements: 0};
  if (!hint().test(input)) return {text: input, replacements: 0};
  const pattern = start();
  pattern.lastIndex = 0;
  let text = "";
  let cursor = 0;
  let replacements = 0;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    const phrase = readPhrase(input, match, markedNounOnly);
    if (!phrase) {
      pattern.lastIndex = match.index + Math.max(1, /^[\p{L}]*/u.exec(match[0])![0].length);
      continue;
    }
    text += input.slice(cursor, phrase.start) + phrase.text;
    cursor = phrase.end;
    pattern.lastIndex = Math.max(cursor, match.index + 1);
    replacements += phrase.changes;
  }
  return replacements === 0 ? {text: input, replacements} : {text: text + input.slice(cursor), replacements};
}
