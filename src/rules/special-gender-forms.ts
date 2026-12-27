import type { Rule } from "../core/rule";
import { preserveInnerCase } from "./inner-case";

// Regex literals with Unicode property escapes stay at module level: Pale
// Moon compiles such a literal again each time a function evaluates it.
const nonLetterPattern = /[^\p{L}\p{M}]/gu;

const locale = "de-DE";
const replacements = new Map<string, string>([
  ["rom*nja", "roma"],
  ["rom:nja", "roma"],
  ["rom_nja", "roma"],
  ["sinti*zze", "sinti"],
  ["sinti:zze", "sinti"],
  ["sinti_zze", "sinti"],
  ["sinti*ze", "sinti"],
  ["sinti:ze", "sinti"],
  ["sinti_ze", "sinti"],
  ["sinti/ze", "sinti"],
  ["sinte*zze", "sinti"],
  ["sinte:zze", "sinti"],
  ...["*", ":", "_", "/"].flatMap((sign): [string, string][] => [
    [`roma${sign}nja`, "roma"], [`sint${sign}izze`, "sinti"], [`sint${sign}ezze`, "sinti"], [`sint${sign}ize`, "sinti"]
  ]),
  ["aktivistis", "aktivisten"],
  ["alumni*ae", "alumni"],
  ["alumni:ae", "alumni"],
  ["alumni_ae", "alumni"],
  ["alumni/ae", "alumni"],
  ["alumni/-ae", "alumni"],
  ["kolleg:en:innen", "kollegen"],
  ["bürgermeisters/in", "bürgermeisters"],
  ["athleten*innen", "athleten"],
  ["physikingenieure/innen", "physikingenieure"],
  ["ortsvorsteher(in)", "ortsvorsteher"],
  ["benediktiner(innen)", "benediktiner"],
  ["nachwuchssportler(in)", "nachwuchssportler"],
  ["tennisspieler(in)", "tennisspieler"],
  ["notfallsanitäter/-in", "notfallsanitäter"],
  ["pflegefachassistent/-in", "pflegefachassistent"],
  ["studentys", "studenten"],
  ["lesys", "leser"],
  ["lehrys", "lehrer"],
  ["kollegys", "kollegen"],
  ["mitarbeitys", "mitarbeiter"],
  ["kommilitonys", "kommilitonen"],
  ["autorys", "autoren"],
  ["kritikys", "kritiker"],
  ["wirtys", "wirte"]
]);
const alternatives = [...replacements.keys()]
  .sort((left, right) => right.length - left.length)
  .map((value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
  .join("|");
const pattern = new RegExp(
  String.raw`(?<![\p{L}\p{M}\p{N}])(${alternatives})(?![\p{L}\p{M}\p{N}])`,
  "giu"
);

// Je Schlüssel oben ein kurzes Stück, das in gewöhnlichem Text selten ist.
const hint =
  /nja|zze|t[*:_\/]iz|ktivisti|ti.ze|alumni.-?ae|ys(?!\p{L})|en:innen|ters\/in|leten\*in|nieure\/in|(?:steher|tiner|sportler|spieler)\(in|(?:sanitäter|assistent)\/-in/iu;

function applyTokenCase(source: string, replacement: string): string {
  const inner = preserveInnerCase(source, replacement);
  if (inner !== undefined) return inner;
  const letters = source.replace(nonLetterPattern, "");
  const lower = letters.toLocaleLowerCase(locale);
  const upper = letters.toLocaleUpperCase(locale);
  if (letters === upper && letters !== lower) {
    return replacement.toLocaleUpperCase(locale);
  }
  const first = [...letters][0];
  if (first && first === first.toLocaleUpperCase(locale)) {
    const characters = [...replacement];
    const replacementFirst = characters.shift();
    return replacementFirst
      ? replacementFirst.toLocaleUpperCase(locale) + characters.join("")
      : replacement;
  }
  return replacement;
}

export const specialGenderFormsRule: Rule = {
  id: "special.visible-gender-forms",
  risk: "safe",

  apply(input) {
    if (!hint.test(input)) return {text: input, replacements: 0};
    let replacementCount = 0;
    const text = input.replace(pattern, (match: string) => {
      const replacement = replacements.get(match.toLocaleLowerCase(locale));
      if (!replacement) {
        return match;
      }
      replacementCount += 1;
      return applyTokenCase(match, replacement);
    });
    return { text, replacements: replacementCount };
  }
};
