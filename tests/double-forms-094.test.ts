import { describe, expect, it } from "vitest";
import { isBuiltInTransformCandidate } from "../src/rules/transform-candidate";
import { transformText } from "../src/core/transform-text";
import { defaultRules } from "../src/rules";

const t = (input: string) => transformText(input, defaultRules, { profile: "aggressive" }).text;

describe("weitere Doppelnennungen, Zeichen und Kürzel", () => {
  it.each([
    // zweites Wort eines Paars nach einem weiteren „und“
    ["Eltern und Schülerinnen und Schüler", "Eltern und Schüler"],
    ["Eltern, Lehrer und Schülerinnen oder Schüler", "Eltern, Lehrer und Schüler"],
    // Komma und „sowie“
    ["Für Kundinnen, Kunden und Partner.", "Für Kunden und Partner."],
    ["Richter, Richterinnen und Anwälte", "Richter und Anwälte"],
    ["mit Schülerinnen, Schülern und Eltern", "mit Schülern und Eltern"],
    ["Schülerinnen sowie Schüler", "Schüler"],
    // Anrede und wiederholtes Adjektiv
    ["Liebe Kolleginnen, liebe Kollegen,", "Liebe Kollegen,"],
    ["Liebe Kolleginnen und liebe Kollegen,", "Liebe Kollegen,"],
    ["Sehr geehrte Kundinnen, sehr geehrte Kunden,", "Sehr geehrte Kunden,"],
    ["Liebe Leserin, lieber Leser,", "Lieber Leser,"],
    ["Sehr geehrter Kunde, sehr geehrte Kundin,", "Sehr geehrter Kunde,"],
    ["die neuen Schülerinnen und neuen Schüler", "die neuen Schüler"],
    // Bindestrich
    ["Die Kinderärztinnen und -ärzte streiken.", "Die Kinderärzte streiken."],
    ["mit Fahrradfahrerinnen und -fahrern", "mit Fahrradfahrern"],
    ["Nachwuchsathletinnen und -athleten", "Nachwuchsathleten"],
    ["EU-Bürgerinnen und -bürger", "EU-Bürger"],
    ["Autofahrerinnen oder -fahrer", "Autofahrer"],
    ["Die Bürgerinnen- und Bürgerbeteiligung startet.", "Die Bürgerbeteiligung startet."],
    ["der Anwältinnen- und Anwälteverein", "der Anwälteverein"],
    ["im Lehrer- und Lehrerinnenverband", "im Lehrerverband"],
    // jede und jeder
    ["Jede Schülerin und jeder Schüler bekommt ein Buch.", "Jeder Schüler bekommt ein Buch."],
    ["Das gilt für jede Bürgerin und jeden Bürger.", "Das gilt für jeden Bürger."],
    ["Jede Schülerin oder jeder Schüler", "Jeder Schüler"],
    ["Keine Lehrerin und kein Lehrer kam.", "Kein Lehrer kam."],
    ["Jede und jeder kann mitmachen.", "Jeder kann mitmachen."],
    ["Das betrifft jede und jeden.", "Das betrifft jeden."],
    ["Wir helfen jeder und jedem.", "Wir helfen jedem."],
    ["jede und jeder Einzelne", "jeder Einzelne"],
    ["jede und jeder Expert*in", "jeder Experte"],
    // seltene Zeichen
    ["Die Mieter∗innen zahlen.", "Die Mieter zahlen."],
    ["mit Mieter⋅innen", "mit Mietern"],
    ["Mieter꞉innen", "Mieter"],
    ["Mieter‧in", "Mieter"],
    // Kürzel
    ["Entwickler (all genders) gesucht", "Entwickler gesucht"],
    ["Mechaniker (gn) für Technik", "Mechaniker für Technik"],
    ["Kaufmann (gn*)", "Kaufmann"],
    ["Koch (d/w/m)", "Koch"],
    ["Koch (m|w|d)", "Koch"],
    ["Koch (m,w,d)", "Koch"],
    ["Koch [m/w/d]", "Koch"],
    ["Koch (m/w/d/x)", "Koch"],
    // Funde aus der Gegenprüfung
    ["Liebe Eltern, liebe Schülerinnen, liebe Schüler,", "Liebe Eltern, liebe Schüler,"],
    ["LIEBE LESERIN, LIEBER LESER,", "LIEBER LESER,"],
    ["Hallo liebe Leserin, lieber Leser,", "Hallo lieber Leser,"],
    ["Jede∗r Mieter∗in zahlt.", "Jeder Mieter zahlt."],
    ["mit dem∗der Mieter∗in", "mit dem Mieter"],
    ["A\u0308rzt:innen und Rektor⋅innen", "Ärzte und Rektoren"],
    ["Teamleitung Einkauf (d/w/m) in Vollzeit", "Teamleitung Einkauf in Vollzeit"]
  ])("%s", (input, expected) => {
    expect(isBuiltInTransformCandidate(input)).toBe(true);
    expect(t(input)).toBe(expected);
  });

  it.each([
    "Die Lehrerin und der Schüler reden.",
    "Eine Ärztin und ein Arzt operieren.",
    "Die Lehrerin und der Lehrer heiraten.",
    "Schülerinnen, die Schüler treffen",
    "Lehrerinnen, Schüler und Eltern",
    "Kinderärztinnen und -pfleger",
    "Fahrrinnen- und Tauchtiefen",
    "Junggesellen- und Junggesellinnenabschiede",
    "Lehrer- und Schülerinnenverband",
    "jede Woche und jeden Tag",
    "Liebe Clubpräsidentinnen, liebe Vorständinnen",
    "Unixzeichen a∗b und 3⋅innen",
    "Klinikum (GN)",
    "Teil (a), (x/y/z), (d/m), (m/s)",
    "Matrix [m, n, d]",
    // Komma als Satzgrenze und Relativsatz
    "Es gewannen die Spielerinnen, Spieler verloren.",
    "Er ist Lehrer, Lehrerinnen gibt es dort keine.",
    "Anders als bei Kundinnen, Kunden zahlen mehr.",
    "Es gibt gute Ärztinnen, gute Ärzte gibt es auch.",
    "Es gibt liebe Ärztinnen, liebe Ärzte gibt es auch.",
    "Die Lehrerinnen, die Lehrer kritisieren, haben recht.",
    "Es gibt die Ärztinnen, die Ärzte ausbilden.",
    "Die Schülerinnen, die Schülern helfen, bekommen Lob.",
    "Es spielen sieben Spielerinnen und sieben Spieler.",
    "Meine liebe Schülerin und lieber Schüler Paul kamen.",
    "Jede und jeder, die oder der mitmacht",
    "Jede oder jeder zweite Frau",
    // andere Klammern
    "Zeitraum (d/w/m) wählen",
    "backup [d|w|m] datei",
    "Funktion f(m, w, d) = 0",
    "Sterblichkeit (alle Geschlechter) nach Alter",
    "Guaraní (gn) und Galicisch (gl)",
    "[all genders](https://example.com)",
    "Typ (m/m/w/d)"
  ])("bleibt: %s", (input) => expect(t(input)).toBe(input));

  it("bleibt bei langen Buchstabenketten schnell", () => {
    const start = performance.now();
    t("a".repeat(20_000) + " Mieter∗innen");
    expect(performance.now() - start).toBeLessThan(1_500);
  });
});
