// Billige Vorabprüfungen für die teuren Muster der Einzahl: Ohne eine solche
// Stelle kann `Nutzer:in`, `Nutzer/-in` oder `NutzerIn` nicht vorkommen.
const separatedHint = /[/:*_·•.’‘-]in(?![a-z])/iu;
const binnenIHint = /\SIn(?![a-z])/u;

export function mayHaveSeparatedSingular(input: string): boolean {
  return separatedHint.test(input);
}

export function mayHaveBinnenISingular(input: string): boolean {
  return binnenIHint.test(input);
}
