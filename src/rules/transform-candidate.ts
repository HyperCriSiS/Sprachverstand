// Necessary alternatives from the built-in rules' own early guards. This is
// deliberately broader than their matching patterns: false positives are safe.
// `in`, `ein` und `sein` allein genügen nicht.
const candidate = /(?:[^\s]{3}|[^a-zäöüß\s])in(?![a-z])|inn|nnen|verbündete|frau|nja|zze|ys|ende|jede|gender|benutzungshandbuch|[:*_\/·•.’‘]-?[a-zäöüß]|[([]/iu;
// Ausgeschriebene Paare (`er oder sie`, `der oder die`) und `keineR`.
const spelledCandidate =
  /(?:oder|bzw\.|beziehungsweise|\/)\s+(?:er|sie|ih[nmr]|sein|de[rnms]|die)(?:e[nmrs]?)?(?![a-zäöüß])|(?:[Ee]ine?|[Dd]iese|[Kk]eine)[rnms]?\s*(?:oder|und|bzw\.|[\/*:_])\s*(?:eine?|diese|keine)[rnms]?(?![a-zäöüß])|[Dd]e(?:ss|r)en\s+(?:oder|bzw\.)\s+de(?:ss|r)en|[Zz]u[mr]\s*(?:oder|bzw\.|\/)\s*zu[mr]|(?<![a-zäöüß])[mw]\|[mw]\||m-w-d|\p{Ll}e[RN](?!\p{L})|(?:[Ee]in|[Ii]hr|[Uu]nser)E(?!\p{L})|[Kk]rankenschwester|[Jj]eder(?:\/m|mensch)|euse|ktivisti|(?<!\p{L})SuS(?!\p{L})|liebe\s\S+innen|(?:manch\s+eine[mnr]?)|jemensch|(?<![a-zäöüß])[mwMW]\/[mwMW](?!\p{L})|Alumna|Emerita|Magistra|Stewardess/u;
export function isBuiltInTransformCandidate(input: string): boolean {
  return candidate.test(input) || spelledCandidate.test(input);
}
