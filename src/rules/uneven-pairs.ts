import { lazyPattern } from "../core/lazy-pattern";
import type { TransformResult } from "../core/rule";
import { isMasculinePerson } from "./masculine-person";
import {
  asksForWord, award, clauseNeedsPair, determinersMatch, fold, lower, masculineFor, matchCase, pluralVerbFollows, superlative, barSeparatesCells
} from "./matching-person-pairs";

/*
 * Paare aus ungleichen Hälften: Artikel oder Beiwort stehen nur einmal da.
 * `Jede Schülerin und Schüler`, `zur Fachärztin bzw. Facharzt`,
 * `eine versierte Hausärztin oder einen Hausarzt`, `Ihren Arzt oder eine
 * Ärztin`, `Psychologin | Psychologe`. Den Fall bestimmt der männliche Artikel
 * oder die Endung des männlichen Worts. Ist beides offen, bleibt alles stehen.
 */
const determiner = String.raw`(?:von\s+der|zu[mr]|vom|d(?:er|ie|en|em|es)|(?:(?:[mdsk])?ein|jed|dies|ihr|unser|eur)(?:e[nmrs]?)?|euer)`;
const adjectives = String.raw`(?:(?:\p{Ll}[\p{L}-]*(?:lich|isch)\s+)?(?!(?:(?:[mdsk]?ein|jed|dies|welch|manch|ihr|unser|eur|all|viel|mehrer|beid)e[nmrs]?|d(?:er|ie|en|em|es|as)|oder|sowie)\s)\p{Ll}[\p{L}\p{M}-]+e[nmrs]?\s+){0,3}`;
const personWord = String.raw`\p{Lu}[\p{L}\p{M}-]*`;
const link = String.raw`(?:\s*[\/|]\s*|,?\s+(?:oder|und\/oder|und|sowie|bzw\.|beziehungsweise|resp\.)\s+|\s+\((?:(?:oder|bzw\.)\s+)?|\s+(?=zu[mr]\s))`;
const pattern = lazyPattern(
  String.raw`(?<![\p{L}\p{M}\d.*:_\/-])(?:(${determiner})\s+)?(${adjectives})(${personWord})(${link})(?:(${determiner})\s+)?(-?${personWord})(?![\p{L}\p{M}*:_(-]|\/\p{L}|\.\p{Ll})`, "giu");
const hint = /in(?:\s*[\/|]|,?\s+(?:oder|und|sowie|bzw|bezie|resp|zum|\())|(?:oder|und|sowie|bzw\.|weise|resp\.|[\/|(]|zur)\s*(?:[^\s|]+\s+)?-?[^\s|]+in(?![a-zäöüß])/iu;

const everyone = /^(?:jed|kein)/u;
const accusativeBefore = /(?<!\p{L})(?:für|gegen|ohne|durch|um)\s+$/iu;
// Ohne Verhältniswort kann `einer Studentin bzw. Studenten` der zweite Fall sein.
const dativeBefore = /(?<!\p{L})(?:mit|bei|von|zu|aus|nach|seit|gegenüber)\s+$/iu;
const clauseStart = /(?:^|[.!?:;,–•(„"]\s*|(?<!\p{L})(?:[Ff]ast|[Nn]icht|[Ww]enn|[Dd]ass|[Ww]eil|[Oo]b))\s*$/u;
const role = /(?<!\p{L})(?:als|wer|um|(?:du|sie|ich|man)\s+(?:bist|sind|bin|ist)|werden?\s+(?:sie|du)|bist\s+du|sind\s+sie)\s+$/iu;
const rank = /(?<!\p{L})(?:werden?\s+(?:sie|du)|als)\s+$/iu;
const reader = /(?<!\p{L})(?:Sie|Ihnen|du|dich|dir)(?!\p{L})/u;
const training = /(?:ausbildung|weiterbildung|fortbildung|umschulung|lehre|qualifizierung)\s+$/iu;
const inflectedBefore = /(?:\p{Ll}e[nmrs]?|(?<!\p{L})(?:de[rmns]|die|zu[mr]|vom|[mdsk]?ein|ihr))\s+$/iu;
// `Eine schwangere Mitarbeiterin oder ein Mitarbeiter`: Das Beiwort gilt nur der
// Frau. Eine berufliche Eigenschaft gilt beiden.
const sharedQuality =
  /^(?:(?:staatlich|fachlich|amtlich|öffentlich|gerichtlich)\s+)?(?:geprüft|anerkannt|praktizierend|registriert|versiert|professionell|qualifiziert|zertifiziert|erfahren|zuständig|zugelassen|bestellt|bestimmt|\p{L}*pädagogisch|\p{L}*therapeutisch|ärztlich)e[nmrs]?\s+$/u;
const nobility = /^(?:könig|kaiser|prinz|fürst|herzog|graf|gräf)/iu;

function endingAfter(article: string): "e" | "en" | "er" {
  const plain = lower(article);
  return /^(?:der|jeder|dieser)$/u.test(plain) ? "e" : /^(?:[mdsk]?ein|ihr|unser|euer)$/u.test(plain) ? "er" : "en";
}

const inflect = (words: string, ending: string): string => words.replace(/(?<!weis)en?(?=\s)/gu, ending);

// Der männliche Artikel, wenn er nicht dasteht.
function deriveArticle(article: string, masculine: string, feminine: string, before: string): string | undefined {
  const plain = lower(article);
  if (/^(?:zum|vom)$/u.test(plain)) return article;
  if (plain === "zur") return "zum";
  if (/^(?:von\s+der)$/u.test(plain)) return "vom";
  if (/(?:des|eines|einem|einen|dem|den|ihrem|ihres|ihren)$/u.test(plain)) return plain;
  const stem = plain.replace(/e?r?$/u, "");
  const genitive = /(?:er|or|ist|eur|t)e?s$/iu.test(masculine) && !fold(feminine).startsWith(`${fold(masculine)}i`);
  if (genitive) return plain === "der" ? "des" : /er$/u.test(plain) ? `${stem}es` : undefined;
  const oblique = /en$/u.test(masculine) || /[^e]n$/u.test(masculine) && /ern$/u.test(masculine);
  // `der rechtlichen Betreuerin oder Betreuers`
  if (oblique) return plain === "die" ? undefined : plain === "der" ? undefined : !/er$/u.test(plain) ? `${stem}en` : dativeBefore.test(before) ? `${stem}em` : undefined;
  if (plain !== "jede" && plain !== "keine") return accusativeBefore.test(before) && /^(?:[mds]?eine|ihre|unsere)$/u.test(plain) ? `${stem}en` : undefined;
  if (accusativeBefore.test(before)) return `${stem}en`;
  return clauseStart.test(before) ? plain === "jede" ? "jeder" : "kein" : undefined;
}

function allowsAnd(first: string | undefined, words: string, before: string, following: string): boolean {
  return first !== undefined && everyone.test(lower(first)) ||
    rank.test(before) && (/werden?\s+(?:sie|du)\s+$/iu.test(before) || /(?<!\p{L})(?:sich|du|dich|dir|Ihnen|Sie)\s+als\s+$/u.test(before) || words !== "" && reader.test(following.slice(0, 40))) ||
    first !== undefined && /^zu[mr]$/iu.test(first) && training.test(before);
}

// `Liebe Leserin und Leser!`, `Lieber Leser und Leserin,`
const greeting =
  lazyPattern(String.raw`(?:(?<=^\s*|[.!?,:;\n]\s*|[Hh]allo\s)|(?=\p{Lu}))((?:[Ss]ehr\s+)?(?:[Ll]ieb|[Gg]eehrt|[Vv]erehrt|[Ww]ert)er?\s+)(${personWord})\s+(?:und|oder)\s+(${personWord})(?=\s*[!,])`, "gu");

function resolveGreetings(input: string): TransformResult {
  let replacements = 0;
  const text = input.replace(greeting(), (match: string, words: string, left: string, right: string) => {
    const feminineLeft = /e\s+$/u.test(words) && /in$/u.test(left);
    if (!feminineLeft && !(/er\s+$/u.test(words) && /in$/u.test(right))) return match;
    const masculine = feminineLeft ? masculineFor(left, right) : masculineFor(right, left);
    if (masculine === undefined) return match;
    replacements += 1;
    return words.replace(/er?(?=\s+$)/u, "er") + masculine;
  });
  return {text, replacements};
}

function resolve(match: RegExpExecArray, input: string): {text: string; end: number} | undefined {
  const [whole, first, words, left, sign, second, right] = match as unknown as [string, string | undefined, string, string, string, string | undefined, string];
  const start = match.index;
  let end = start + whole.length;
  const before = input.slice(Math.max(0, start - 60), start);
  // `des Betriebes verantwortlichen Gesellschafterin`: Das große Wort gehört nicht dazu.
  if (/(?<!\p{L})\p{Lu}(?!\p{L}*(?:isch|lich|prüft|iert)e?[nrms]?\s)/u.test(first === undefined ? words.replace(/^\S+/u, "") : words)) return undefined;
  const bracket = sign.includes("(");
  if (bracket && input[end] !== ")") return undefined;
  if (bracket) end += 1;
  if (sign.includes("|") && barSeparatesCells(input, start, end)) return undefined;
  const following = input.slice(end, end + 160);
  const leftFeminine = /in$/iu.test(left);
  if (leftFeminine === /in$/iu.test(right) || nobility.test(left) || asksForWord(before) || award.test(fold(left)) ||
      superlative.test(words.trim().split(/\s+/u).at(-1) ?? "")) return undefined;
  // Ein Kompositum mit Ergänzungsstrich nur bei weiblicher Hälfte vorn.
  if (right.startsWith("-") && !leftFeminine) return undefined;
  const masculine = leftFeminine ? masculineFor(left, right) : masculineFor(right, left);
  if (masculine === undefined) return undefined;
  if (sign.trim() === "" && !(first && second && /^zu[mr]$/iu.test(first) && training.test(before))) return undefined;
  if (/(?:und|sowie)\s*$/u.test(sign) && !/oder/u.test(sign) && !allowsAnd(first, words, before, following)) return undefined;
  if (first === undefined && second !== undefined) return undefined;
  if (first === undefined && words !== "" && !rank.test(before)) return undefined;
  // Ohne Artikel belegt nur das Lexikon die Person: `General/Generalin` bleibt.
  if (first === undefined && !isMasculinePerson(masculine)) return undefined;

  if (!leftFeminine) {
    if (clauseNeedsPair(following, before)) return undefined;
    if (second !== undefined && !determinersMatch(lower(second).replace(/^zur$|^von\s+der$/u, "der"), lower(first!).replace(/^zum$|^vom$/u, "dem")) &&
        !(/^(?:ein|ihr)/iu.test(second) && /e(?:n|m)$/iu.test(first!) && (/e$/iu.test(second) === /en$/iu.test(first!)))) return undefined;
    if (first === undefined && !(bracket || sign.includes("|") || role.test(before) || /[\/]/u.test(sign) && inflectedBefore.test(before) === false)) return undefined;
    if (first && pluralVerbFollows(first, before, following)) return undefined;
    return {text: input.slice(start, start + whole.indexOf(left, (first?.length ?? 0) + words.length)) + left, end};
  }

  if (first === undefined) {
    if (words === "" && !role.test(before) && !(sign.includes("|") && !inflectedBefore.test(before))) return undefined;
    return {text: inflect(words, "er") + masculine, end};
  }
  const article = second !== undefined
    ? determinersMatch(lower(first).replace(/^zur$|^von\s+der$/u, "der"), lower(second).replace(/^zum$|^vom$/u, "dem")) ? second : undefined
    : deriveArticle(first, masculine, left, before);
  if (second !== undefined && words !== "" && !sharedQuality.test(words)) return undefined;
  if (article === undefined || pluralVerbFollows(article, before, following)) return undefined;
  return {text: matchCase(first, article) + " " + inflect(words, endingAfter(article)) + masculine, end};
}

export function resolveUnevenPairs(source: string): TransformResult {
  if (!hint.test(source)) return {text: source, replacements: 0};
  const greeted = /(?:lieb|geehrt|wert)er?\s/iu.test(source) ? resolveGreetings(source) : {text: source, replacements: 0};
  const input = greeted.text;
  const search = pattern();
  search.lastIndex = 0;
  let text = "";
  let cursor = 0;
  let replacements = 0;
  for (let match = search.exec(input); match; match = search.exec(input)) {
    const found = resolve(match, input);
    if (!found) {
      search.lastIndex = match.index + 1 + (/^\S*/u.exec(match[0].slice(1))?.[0].length ?? 0);
      continue;
    }
    text += input.slice(cursor, match.index) + found.text;
    cursor = found.end;
    search.lastIndex = found.end;
    replacements += 1;
  }
  return {text: text + input.slice(cursor), replacements: replacements + greeted.replacements};
}
