import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import {
  asksForWord, award, clauseNeedsPair, contractions, determinersMatch, fold, lower, masculineFor, matchCase,
  barSeparatesCells, namesRole, natural, pluralVerbFollows, superlative
} from "./matching-person-pairs";

// `Geprüfter Technischer Betriebswirt (IHK) / Geprüfte Technische
// Betriebswirtin (IHK)`: Beide Hälften sind Wort für Wort gleich gebaut, nur
// Artikel, Beiwörter und Personenwort wechseln das Geschlecht. Dann genügt die
// männliche Hälfte. Einzelne Wörter ohne Begleiter prüft `matching-person-pairs`.
const link = lazyPattern(
  String.raw`(?<=[\p{L}).])(?:\s*[\/|]\s*|,?\s+(?:oder|und\/oder|und|sowie|u\.|bzw\.|beziehungsweise|resp\.|respektive)\s+(?:auch\s+)?|,\s+)(?=[\p{L}(])`, "gu");
const maximum = 9;

interface Item {
  readonly value: string;
  readonly start: number;
  readonly end: number;
  /** Zweite Hälfte einer Verschmelzung wie `zum`. */
  readonly inner: boolean;
}

function items(text: string, offset: number): Item[] {
  const result: Item[] = [];
  for (const match of text.matchAll(/\S+/gu)) {
    const start = offset + match.index;
    const end = start + match[0].length;
    const parts = contractions.get(lower(match[0]));
    if (parts) result.push({value: parts[0]!, start, end, inner: false}, {value: parts[1]!, start, end, inner: true});
    else result.push({value: match[0], start, end, inner: false});
  }
  return result;
}

function sameplural(feminine: string, masculine: string): boolean {
  const stem = /^(.{3,})innen$/u.exec(fold(feminine))?.[1];
  if (stem === undefined || natural.test(stem) && !/freund$/u.test(stem)) return false;
  const surface = fold(masculine);
  // `der Juristinnen oder der Jurist`: ohne Endung nur bei Wörtern wie `Lehrer`.
  return surface === stem ? /(?:er|el|en)$/u.test(stem) : surface.startsWith(stem) && /^(?:e|n|en|er|ern)$/u.test(surface.slice(stem.length));
}

const isFeminine = (feminine: string, masculine: string): boolean =>
  /^\p{Lu}/u.test(feminine) && (/innen$/iu.test(feminine)
    ? sameplural(feminine, masculine)
    : /(?:in|frau)$/iu.test(feminine) && masculineFor(feminine, masculine) !== undefined);
const inflectedStem = (word: string): string | undefined =>
  /^(?!(?:[mdsk]?ein|ihr|unser|eur|jed|dies|welch)e)(\p{L}{3,}?)e[nmrs]?$/u.exec(lower(word))?.[1];
// `Zwei Kolleginnen und zwei Kollegen` sind vier Menschen, `Seniorinnen I |
// Senioren I` sind zwei Spielklassen.
const counted = /^(?:\d+|[IVX]+|viele|wenige|beide[nr]?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|hundert|je|jeweils)$/iu;

type Side = "same" | "adjective" | "left" | "right" | "leftNoun" | "rightNoun";

// Auf welcher Seite steht die weibliche Form?
function compare(left: string, right: string): Side | undefined {
  if (lower(left) === lower(right)) return "same";
  if (/^\p{Lu}/u.test(left) && /^\p{Lu}/u.test(right)) {
    if (isFeminine(left, right)) return "leftNoun";
    if (isFeminine(right, left)) return "rightNoun";
  }
  const [first, second] = [lower(left), lower(right)];
  if (determinersMatch(first, second) || first === "deren" && second === "dessen") return "left";
  if (determinersMatch(second, first) || second === "deren" && first === "dessen") return "right";
  const stem = inflectedStem(left);
  if (stem !== undefined && stem === inflectedStem(right)) return "adjective";
  // `sehr verehrte Leserinnen, sehr geehrte Leser`
  return /^(?:verehrt|geehrt|geschätzt|lieb)e[rn]?$/u.test(first) && /^(?:verehrt|geehrt|geschätzt|lieb)e[rn]?$/u.test(second)
    ? "adjective" : undefined;
}

const everyone = /^(?:jede|kein|welche|manch|so$)/iu;
const greeting = /^(?:hallo|sehr|liebe[rn]?|geehrte[rn]?|verehrte[rn]?|werte[rn]?)$/iu;
const possessive = /^(?:ihr|dein|euer|eure|mein|unser)/iu;
const inflectedBefore = /(?:(?<!\p{L})(?:zur|zum|vom|im|am|beim)|\p{Ll}e[nmrs]?|(?<!\p{L})(?:d(?:er|ie|en|em|es)|(?:[mdsk])?ein(?:e[nmrs]?)?|ihre?[nmrs]?))\s+$/iu;
const questionStart = /(?:^|[.!?:]\s+)(?:Hat|Haben|Ist|Sind|Kann|Darf|Muss|Will|Wird|Weiß)?\s*$/u;
const speaksToReader = /(?<!\p{L})(?:Sie|Ihnen|du|dich|dir)(?!\p{L})/iu;

function mayJoin(sign: string, left: readonly Item[], right: readonly Item[], plural: boolean, outer: string, following: string): boolean {
  const first = left[0]!.value;
  if (everyone.test(first)) return true;
  // `Es gibt liebe Ärztinnen, liebe Ärzte gibt es auch` ist keine Anrede.
  if (greeting.test(first)) return /^\p{Lu}/u.test(first) || /(?:^|[.!?,:;(\n]|hallo)\s*$/iu.test(outer);
  // `Die Lehrerinnen, die Lehrer kritisieren, …` ist ein Nebensatz.
  if (sign === ",") return !/^(?:d(?:ie|er|en|em|as)|welche[nrms]?)$/iu.test(first) && (possessive.test(first) && questionStart.test(outer) && !/^,?\s*(?:und|sowie|oder)\s/u.test(following) || /^\p{Lu}/u.test(first) && !possessive.test(first) && !determinersMatch(lower(first), lower(right[0]!.value)) && !determinersMatch(lower(right[0]!.value), lower(first)) && /(?:^|[\n(–:•])\s*$/u.test(outer));
  if (!/^,?\s*(?:und|sowie|u\.)/u.test(sign)) return true;
  return plural || namesRole(outer, [left, right].flat().some(({value}) => /^(?:des|eines)$/iu.test(value)) ? "des" : "") || left.some(({value}) => /^einzelne[nr]?$/u.test(value)) ||
    lower(first) === "als" && speaksToReader.test(outer.slice(-30) + following.slice(0, 40)) ||
    // `Geprüfter Handelsfachwirt und Geprüfte Handelsfachwirtin`
    /^(?:Geprüfte|Staatlich|Diplomierte|Zertifizierte)/u.test(first);
}

export function resolveAlignedPairs(input: string): TransformResult {
  let text = "";
  let cursor = 0;
  let replacements = 0;
  const pattern = link();
  pattern.lastIndex = 0;
  for (let match = pattern.exec(input); match; match = pattern.exec(input)) {
    const end = match.index + match[0].length;
    const before = input.slice(Math.max(cursor, match.index - 130), match.index).replace(/^[\s\S]*[!?;\n](?=\s|$)/u, (cut) => " ".repeat(cut.length));
    const left = items(before, match.index - before.length);
    const right = items(input.slice(end, end + 130).split(/[!?;\n]/u, 1)[0]!, end);
    const found = align(input, left, right, match[0].trim(), cursor);
    if (!found) {
      pattern.lastIndex = Math.max(match.index + 1, end - 1);
      continue;
    }
    text += input.slice(cursor, found.start) + found.text;
    cursor = found.end;
    pattern.lastIndex = Math.max(cursor, match.index + 1);
    replacements += 1;
  }
  return replacements === 0 ? {text: input, replacements} : {text: text + input.slice(cursor), replacements};
}

function align(input: string, left: readonly Item[], right: readonly Item[], sign: string, cursor: number): {start: number; end: number; text: string} | undefined {
  const last = Math.min(maximum, left.length, right.length);
  for (let size = 2; size <= last; size += 1) {
    const from = left.length - size;
    if (left[from]!.inner) continue;
    let feminineLeft: boolean | undefined;
    let nouns = 0;
    let plural = false;
    let articles = false;
    let repeatedArticle = false;
    let changed = false;
    let thing = false;
    let fits = true;
    for (let index = 0; index < size && fits; index += 1) {
      const a = left[from + index]!.value;
      const b = right[index]!.value;
      const tail = /[,)]*$/u.exec(a)![0];
      const own = index === size - 1 ? /[.,:)“”"–]*$/u.exec(b)![0] : /[,)]*$/u.exec(b)![0];
      if (index < size - 1 && tail !== own || /[;:!?]$/u.test(a)) { fits = false; break; }
      const side = compare(a.slice(0, a.length - tail.length).replace(/^\(/u, ""), b.slice(0, b.length - own.length).replace(/^\(/u, ""));
      if (side === undefined) { fits = false; break; }
      if (side === "same") {
        if (counted.test(a)) return undefined;
        thing ||= nouns === 0 && !greeting.test(left[from]!.value) && /^\p{Lu}/u.test(a) && /^\p{Lu}/u.test(b) && !/(?:lich|isch|-)$/u.test(a);
        repeatedArticle ||= /^(?:die|(?:[mdsk]?ein|ihr|unser|eur|jed|dies)e|[mdsk]?einer)$/iu.test(a);
        continue;
      }
      changed = true;
      if (side === "adjective") continue;
      const isLeft = side.startsWith("left");
      if (feminineLeft !== undefined && feminineLeft !== isLeft) { fits = false; break; }
      feminineLeft = isLeft;
      articles ||= !side.endsWith("Noun");
      if (side.endsWith("Noun")) {
        nouns += 1;
        plural ||= /innen\W*$/iu.test(isLeft ? a : b);
      }
    }
    if (!fits || !changed || nouns === 0 || feminineLeft === undefined) continue;
    // `die Expertinnen und der Experte`: mehrere Frauen, ein Mann. `eine
    // Lehrerin bzw. eine Lehrer`: Der Artikel passt nicht.
    if (plural ? articles : repeatedArticle) return undefined;
    // `(die Ärztin bzw. der Arzt)`: Die Klammer bleibt stehen.
    const start = left[from]!.start + (left[from]!.value.startsWith("(") && !right[0]!.value.startsWith("(") ? 1 : 0);
    const lastItem = right[size - 1]!;
    const closing = /[.,:)“”"–]*$/u.exec(lastItem.value)![0];
    // `(IHK)` gehört zur Hälfte, ein Satzzeichen dahinter nicht.
    const kept = closing.startsWith(")") && lastItem.value.startsWith("(") ? closing.slice(1) : closing;
    const end = lastItem.end - kept.length;
    if (right[size]?.inner && right[size]!.start === lastItem.start) continue;
    const outer = input.slice(Math.max(cursor, start - 80), start);
    const following = input.slice(end, end + 160);
    if (/^[-*:_/(]\S/u.test(following) || asksForWord(outer) || /[*:_/]$/u.test(outer)) return undefined;
    const lefts = left.slice(from);
    const rights = right.slice(0, size);
    const words = input.slice(start, end);
    if (superlativeOrAward(words)) return undefined;
    // `die Zahl der Lehrerinnen und die Zahl der Lehrer` sind zwei Zahlen.
    if (thing && (plural || !/^(?:[\/|]|oder|bzw\.|beziehungsweise)/u.test(sign))) return undefined;
    if (sign === "|" && barSeparatesCells(input, start, end)) return undefined;
    if (!mayJoin(sign, lefts, rights, plural, outer, following)) return undefined;
    const masculineFirst = (feminineLeft ? rights : lefts)[0]!.value;
    if (!plural && pluralVerbFollows(masculineFirst, outer, following)) return undefined;
    if (!feminineLeft) {
      if (!plural && clauseNeedsPair(following, outer)) return undefined;
      const leftEnd = lefts[size - 1]!.end;
      return {start, end, text: input.slice(start, leftEnd)};
    }
    // `eine erfahrene Ingenieurin oder erfahrener Ingenieur`: „eine“ bliebe übrig.
    if (!plural && !/^(?:der|die|das|de[nms])$|^(?:(?:[mdsk])?ein|ihr|unser|euer|eur|jede|welch|dies|zu$|von$|bei$|als$|mit$|für$)/u.test(lower(masculineFirst)) &&
        inflectedBefore.test(outer)) return undefined;
    return {start, end, text: matchCase(input.slice(start), input.slice(rights[0]!.start, end))};
  }
  return undefined;
}

const superlativeOrAward = (words: string): boolean =>
  words.split(/\s+/u).some((word) => superlative.test(word)) || award.test(fold(words.replace(/\W+$/u, "")));
