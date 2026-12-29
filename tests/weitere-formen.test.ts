import {describe, expect, it} from "vitest";
import {transformText} from "../src/core/transform-text";
import {defaultRules} from "../src/rules";

const t = (input: string) => transformText(input, defaultRules, {profile: "aggressive"}).text;
const changes = (title: string, cases: [string, string][]) =>
  describe(title, () => it.each(cases)("%s", (input, expected) => expect(t(input)).toBe(expected)));
const keeps = (title: string, cases: string[]) =>
  describe(title, () => it.each(cases)("%s", (input) => expect(t(input)).toBe(input)));

changes("gebeugte Partizipien", [
  ["Alle Mitarbeitenden sind eingeladen.", "Alle Mitarbeiter sind eingeladen."],
  ["Wir danken allen Teilnehmenden.", "Wir danken allen Teilnehmern."],
  ["Ein Kurs mit 50 Studierenden.", "Ein Kurs mit 50 Studenten."],
  ["Ein Kurs mit rund 20 Teilnehmenden.", "Ein Kurs mit rund 20 Teilnehmern."],
  ["Die Wünsche der Teilnehmenden zählen.", "Die Wünsche der Teilnehmer zählen."],
  ["Die Zahl der Studierenden steigt.", "Die Zahl der Studenten steigt."],
  ["Die Arbeit vieler Mitarbeitender zahlt sich aus.", "Die Arbeit vieler Mitarbeiter zahlt sich aus."],
  ["Jeder Studierende bekommt einen Ausweis.", "Jeder Student bekommt einen Ausweis."],
  ["Eine Einrichtung speziell für Studierende.", "Eine Einrichtung speziell für Studenten."]
]);
keeps("Partizipien mit unklarem Fall oder einzelner Frau", [
  "Sie sprach mit der Teilnehmenden.",
  "Das Zeugnis einer Teilnehmenden fehlt.",
  "Wir haben den Teilnehmenden geschrieben.",
  "Neben der Studierenden saß ihr Freund.",
  "Eine der Teilnehmenden gewann.",
  "Hilf der Teilnehmenden bitte.",
  "Die Tasche der Teilnehmenden, die gestürzt war, fehlt."
]);

changes("er oder sie mit männlichem Bezugswort", [
  ["Wenn jemand fragt, bekommt er oder sie eine Antwort.", "Wenn jemand fragt, bekommt er eine Antwort."],
  ["Jeder zahlt, was er oder sie möchte.", "Jeder zahlt, was er möchte."],
  ["Der Vermieter darf erst kündigen, wenn sie oder er gemahnt hat.", "Der Vermieter darf erst kündigen, wenn er gemahnt hat."],
  ["Ist ein Mitarbeiter krank, schreiben Sie ihm oder ihr.", "Ist ein Mitarbeiter krank, schreiben Sie ihm."]
]);
keeps("er oder sie ohne sicheren Bezug", [
  "Liebt er oder sie mich auch?",
  "Ich besiege ihn oder sie alle!",
  "Hilf der Person, wenn er oder sie dich braucht.",
  "Anna und Tom streiten, ob er oder sie fährt.",
  "Das Kind weint, wenn er oder sie geht.",
  "Jeder kauft eine Karte und behält sie oder er verschenkt sie.",
  "Der Vermieter klärt mit den Mietern, ob er oder sie zahlen.",
  "Der Nutzer löscht den Eintrag oder die Datei, sobald er oder sie veraltet ist.",
  "Der Kunde stellt einen Antrag oder eine Klage, sobald er oder sie begründet ist.",
  "Wer einen Antrag oder eine Klage einreicht, kann ihn oder sie zurücknehmen.",
  "Der Kunde kann den Vertrag und die Karte kündigen, wenn er oder sie gültig ist.",
  "Der Trainer sagte zu Lena, dass er oder sie fahren muss.",
  "Jeder prüft die Ware, bestellt sie oder er lässt es.",
  "Jeder schreibt „er oder sie“ anders.",
  "Der Zuschauer soll sich fragen: „Hat sie bzw. er etwas geändert?“"
]);

changes("ausgeschriebene Artikelpaare", [
  ["Der oder die Vorsitzende leitet die Sitzung.", "Der Vorsitzende leitet die Sitzung."],
  ["Die Zustimmung des oder der Erziehungsberechtigten fehlt.", "Die Zustimmung des Erziehungsberechtigten fehlt."],
  ["Ausbildung zum/zur Verwaltungsfachangestellten", "Ausbildung zum Verwaltungsfachangestellten"]
]);
keeps("Artikelpaare ohne eindeutige Person", [
  "Der oder die Täter sind geflohen.",
  "Wählen Sie den oder die Artikel aus.",
  "Zustimmung zum/zur AGB",
  "Der Verkäufer, der oder die Firma haftet.",
  "Heißt es „der oder die Beamte“?"
]);

changes("Berufspaare mit Mann und Frau", [
  ["Ausbildung zur Kauffrau/-mann", "Ausbildung zum Kaufmann"],
  ["Ausbildung zum/zur Bankkaufmann/-frau", "Ausbildung zum Bankkaufmann"],
  ["Pflegefachfrau oder Pflegefachmann", "Pflegefachmann"],
  ["Fragen Sie Ihre Ärztin, Ihren Arzt oder in Ihrer Apotheke.", "Fragen Sie Ihren Arzt oder in Ihrer Apotheke."]
]);
keeps("Paare, die zwei verschiedene Menschen meinen", [
  "Fragen Sie Ihren Arzt, Ihre Ärztin weiß es nicht.", "Tigerinnen und Tiger", "Elefantinnen und Elefanten",
  "Ehefrau/Ehemann", "Mann oder Frau", "Zimmermann/Zimmerfrau", "Brüder und Schwestern",
  "Wölfinnen und Wölfen", "Schenk es deiner Freundin, deinem Freund."
]);

changes("Doppelnennungen außerhalb der Wortliste", [
  ["Die Musterstädterinnen und Musterstädter feiern.", "Die Musterstädter feiern."],
  ["Für Langläuferinnen und Langläufer", "Für Langläufer"],
  ["Mit Gastsängerinnen und Gastsängern", "Mit Gastsängern"],
  ["Schu\u0308lerinnen und Schu\u0308ler", "Schu\u0308ler"]
]);

changes("Stellenkürzel", [
  ["Maler m/w/d gesucht", "Maler gesucht"],
  ["Projektleiter (m/w) in Berlin", "Projektleiter in Berlin"],
  ["Koch (w/m/div.) gesucht", "Koch gesucht"],
  ["Koch (m/w/d)Berlin", "Koch Berlin"]
]);
keeps("Kürzel ohne Beruf", [
  "Geschlecht: m/w/d", "Warum steht in Anzeigen m/w/d?", "Verteiler (m/w)", "In Stellenanzeigen m/w/d schreiben", "Schüler (m/w): 12/14",
  "Umkleidebereiche (m/w)", "Kabelschuhe (m/w)", "Der Zusatz m/w/d ist üblich."
]);

changes("weitere Schreibweisen", [
  ["Das kann jedeR lernen.", "Das kann jeder lernen."],
  ["JedeR Mitarbeitende hilft.", "Jeder Mitarbeiter hilft."],
  ["Alle Kolleg(inn)en kommen.", "Alle Kollegen kommen."],
  ["Unsere Mitarbeiter: innen helfen.", "Unsere Mitarbeiter helfen."],
  ["Unsere Mitarbeiter: innen haben Zeit.", "Unsere Mitarbeiter haben Zeit."],
  ["Wir suchen Tierpfleger\\*innen.", "Wir suchen Tierpfleger."]
]);
changes("alleinstehende Kurzformen", [
  ["Das ist für jede:n gut.", "Das ist für jeden gut."],
  ["Wir freuen uns über jede*n, der kommt.", "Wir freuen uns über jeden, der kommt."],
  ["Jede(r) hat eine Stimme.", "Jeder hat eine Stimme."],
  ["Jede(r) Studierende kann kochen.", "Jeder Student kann kochen."],
  ["Jede(r) Teilnehmer stellt sich vor.", "Jeder Teilnehmer stellt sich vor."],
  ["Wir suchen eine/n Arzt.", "Wir suchen einen Arzt."],
  ["Wir suchen eine/n engagierte/n Tierarzt.", "Wir suchen einen engagierten Tierarzt."],
  ["Fragt eine*n von uns.", "Fragt einen von uns."]
]);
keeps("Kurzformen vor weiblichen oder offenen Wörtern", [
  "eine*n unserer Fachkräfte", "Wir suchen eine/n", "jede(n) gute(n) Idee"
]);
keeps("innen als gewöhnliches Wort", ["Fahrer: innen und außen reinigen", "Tür: innen weiß", "Spieler: innen aus Aluminium",
  "Fahrer: innen sind die Sitze aus Leder"]);

changes("Fall in Aufzählungen und Einschüben", [
  ["Dank an die vielen Unterstützer*innen und Teilnehmer*innen.", "Dank an die vielen Unterstützer und Teilnehmer."],
  ["Wir gratulieren allen mit einem Preis ausgezeichneten Gärtner*innen.", "Wir gratulieren allen mit einem Preis ausgezeichneten Gärtnern."],
  ["Es gibt einen Pool an freien Künstler*innen.", "Es gibt einen Pool an freien Künstlern."]
]);

changes("Paare, deren Hälften einander belegen", [
  ["Ausbildung zur Erzieherin bzw. zum Erzieher.", "Ausbildung zum Erzieher."],
  ["Ausbildung zum Kaufmann/zur Kauffrau.", "Ausbildung zum Kaufmann."],
  ["Die Wahl der Ortsvorsteherin bzw. des Ortsvorstehers.", "Die Wahl des Ortsvorstehers."],
  ["Fragen Sie die behandelnde Ärztin oder den behandelnden Arzt.", "Fragen Sie den behandelnden Arzt."],
  ["Er sprach mit der gewählten Prüferin oder dem Prüfer.", "Er sprach mit dem gewählten Prüfer."],
  ["Das kommt von der Arbeitgeberin bzw. vom Arbeitgeber.", "Das kommt vom Arbeitgeber."],
  ["Eine erfahrene Trommelbauerin oder ein erfahrener Trommelbauer hilft.", "Ein erfahrener Trommelbauer hilft."],
  ["Platz für jede Schülerin und für jeden Schüler.", "Platz für jeden Schüler."],
  ["Er arbeitet als künftige Lehrerin oder künftiger Lehrer.", "Er arbeitet als künftiger Lehrer."],
  ["Lebensretter oder -retterin gesucht.", "Lebensretter gesucht."],
  ["Hobby-Golferinnen und -Golfer spielen.", "Hobby-Golfer spielen."],
  ["Junge Nachwuchsmusikerinnen und -Musiker spielen.", "Junge Nachwuchsmusiker spielen."],
  ["Die Förderlehrer und -lehrerinnen kommen.", "Die Förderlehrer kommen."],
  ["Autorinnen und/oder Autoren gesucht.", "Autoren gesucht."],
  ["Wir danken den Feuerwehrfrauen und -männern.", "Wir danken den Feuerwehrmännern."],
  ["Krankenschwestern und Krankenpfleger helfen.", "Krankenpfleger helfen."],
  ["Sport für jedermann und jedefrau.", "Sport für jedermann."],
]);
keeps("keine belegten Paare", [
  "Benzin / Benz",
  "Augustin oder August",
  "Ein Arzt, eine Ärztin und ein Pfleger kamen.",
  "Die Trainerin und der Trainer kamen.",
  "Sie war bei der Ärztin, der Arzt war krank.",
  "Den Arzt oder eine andere Ärztin fragen.",
  "Mit einer Freundin oder deinem Freund reden.",
  "Der rechtlichen Betreuerin oder Betreuer",
  "Brüder und Schwestern",
  "Tante und Onkel",
  "Messebauer/Messebäuerin",
  "Die Hausfrauen und Hausmänner",
]);
changes("seltenere Zeichen und neutrale Wörter", [
  ["Soll keine*r sagen, es gehe nicht.", "Soll keiner sagen, es gehe nicht."],
  ["Kaum eine*r möchte das.", "Kaum einer möchte das."],
  ["Du bist als Erste:r dabei.", "Du bist als Erster dabei."],
  ["Die Künstler* innen spielen.", "Die Künstler spielen."],
  ["Erzieher (m_w_d) gesucht.", "Erzieher gesucht."],
  ["Consultant (alle Geschlechter) gesucht.", "Consultant gesucht."],
  ["Der Leiter gab den Teilnehmenden Einblicke.", "Der Leiter gab den Teilnehmern Einblicke."],
  ["Das ist der Name des Teilnehmenden.", "Das ist der Name des Teilnehmers."],
  ["Zum Schutz aller Besucher und Teilnehmenden.", "Zum Schutz aller Besucher und Teilnehmer."],
  ["Ein Gespräch mit Gästen, Kunden und Mitarbeitenden.", "Ein Gespräch mit Gästen, Kunden und Mitarbeitern."],
  ["Alle Besuchenden sind willkommen.", "Alle Besucher sind willkommen."],
  ["Die Teilnehmendenzahl ist begrenzt.", "Die Teilnehmerzahl ist begrenzt."],
  ["Bring den Studierendenausweis mit.", "Bring den Studentenausweis mit."],
]);
keeps("ähnliche Wörter ohne Gendern", [
  "Mit eine*r von euch",
  "Jeans blau (alle Geschlechter)",
  "Die Tür ist außen/ innen weiß.",
  "Fahrer/ innen und außen lackiert",
  "Er gab den Teilnehmenden Ländern Geld.",
  "Das Studierendenwerk hilft.",
  "Besuchende Kinder lachen.",
]);

keeps("Grenzfälle aus der Gegenprüfung", [
  "Eine schwangere Mitarbeiterin oder ein Mitarbeiter in Elternzeit bleibt.",
  "Die ehemalige Mieterin oder der Mieter haftet.",
  "Eine Ärztin oder ein anderer Arzt übernimmt.",
  "Die Trainerin oder der neue Trainer kommt.",
  "Für die Zuschauer: innen gibt es Sitzplätze, draußen Stehplätze.",
  "Alle Fahrer: innen überholen ist verboten!",
  "Unsere Mieter: innen wird gerade renoviert.",
  "Die Leiter/ innen hohl",
  "Maler/ innen + außen",
  "Eine:r der Frauen meldete sich.",
  "Keine/r der jungen Künstlerinnen will das.",
  "Ich mag meine Lehrerin, mein Lehrer in Mathe ist aber streng.",
  "Meine Mitbewohnerin, mein Mitbewohner und ich putzen.",
  "Sie rief ihre Trainerin, ihren Trainer und ihre Eltern an.",
  "Klicken Sie auf Log oder Login.",
  "Es enthält Chlor oder Chlorin.",
  "Florentin oder Florent gewinnt.",
  "Eine Tigerin oder ein Tiger wurde gesehen.",
  "Anteil Studenten (männlich/weiblich) 40 % / 60 %",
  "Patient (männlich / weiblich) bitte ankreuzen",
  "Ansicht (d-w-m)",
  "Matrix (m-x-f)",
  "Zwei Krankenschwestern und Krankenpfleger Max Mustermann",
  "Krankenschwester und Krankenpfleger wurden beide geehrt.",
  "Dank der Leiterin und Teilnehmenden war es ein Erfolg.",
  "Die Meinung eines jeden Teilnehmenden zählt.",
  "Als Schwangere*r hat man Rechte.",
  "Die Studierendenschaft wählt.",
]);
changes("Kurzwörter und gemeinsame Beiwörter", [
  ["Zustimmung des jeweiligen Autors/Autorin.", "Zustimmung des jeweiligen Autors."],
  ["Berufe, darunter Fachpraktiker/Fachpraktikerin", "Berufe, darunter Fachpraktiker"],
  ["Unsere Lehrerinnen u. Lehrer helfen.", "Unsere Lehrer helfen."],
  ["Die Lehrerin resp. der Lehrer hilft.", "Der Lehrer hilft."],
  ["Fragen Sie die behandelnde Ärztin oder den Arzt.", "Fragen Sie den behandelnden Arzt."],
]);

keeps("Nebensätze, Wortfragen und Zeiträume", [
  "Der Arzt oder die Ärztin, die Sie behandelt, hilft.",
  "Ein Lehrer oder eine Lehrerin, die Mathe unterrichtet, fehlt.",
  "Der Kunde bzw. die Kundin, deren Daten fehlen, wird informiert.",
  "Ein Tänzer oder eine Tänzerin, beide sind willkommen.",
  "Ein Trommelbauer oder eine Trommelbauerin, die Zeit hat, hilft.",
  "Fragen Sie Ihre Ärztin, Ihr Arzt in der Klinik weiß es nicht.",
  "Ihre neue Klempnerin oder Klempner",
  "Heißt es Kanzler oder Kanzlerin?",
  "Sagt man Gast oder Gästin?",
  "Heißt es Planer oder Planerin?",
  "Die Königin oder der König",
  "Ihre Enkelin oder Ihr Enkel",
  "Position der Fahrer: innen.",
  "Umsatz (d/w/m)",
  "Backup (d,w,m)",
  "Datum (m/d/w)",
  "Kabelbinder (m/w)",
  "Anhänger (m/w)",
  "Geschlecht der Patienten (m/w)",
  "Startplätze für Teilnehmer (m/w)",
  "Das Kind der Bewerbenden ist krank.",
  "Herr Kaufmann/Frau Muster",
]);
changes("Nebensätze und Bindestriche", [
  ["Die Nutzer/ -innen sind zufrieden.", "Die Nutzer sind zufrieden."],
  ["Wir helfen unseren Partnern:Partnerinnen.", "Wir helfen unseren Partnern."],
  ["Die XYZ‑Kundinnen und ‑Kunden erreichen uns.", "Die XYZ‑Kunden erreichen uns."],
  ["Die Ärztin oder der Arzt, der Sie behandelt, hilft.", "Der Arzt, der Sie behandelt, hilft."],
  ["Ein Lehrer oder eine Lehrerin, der oder die hier unterrichtet, fehlt.", "Ein Lehrer, der hier unterrichtet, fehlt."],
  ["Koch (d/w/m) gesucht", "Koch gesucht"],
  ["Buchbinder (m/w) gesucht", "Buchbinder gesucht"],
]);
changes("Klammerformen, Genitive und weitere Personen", [
  ["Datenschutzbeauftragte(r): Max Mustermann", "Datenschutzbeauftragter: Max Mustermann"],
  ["Als Angestellte(r) hat man Urlaub.", "Als Angestellter hat man Urlaub."],
  ["Medizinische(r) Fachangestellte(r) gesucht", "Medizinischer Fachangestellter gesucht"],
  ["Wir suchen eine(n) Beauftragte(n) für Datenschutz.", "Wir suchen einen Beauftragten für Datenschutz."],
  ["Jede(r) Angestellte(r) zählt.", "Jeder Angestellte zählt."],
  ["Ein(e) Angestellte(r) hilft.", "Ein Angestellter hilft."],
  ["Mitarbeitende(r) im Service", "Mitarbeiter im Service"],
  ["Keine(r) hat etwas falsch gemacht.", "Keiner hat etwas falsch gemacht."],
  ["Als zuverlässige/r Hersteller helfen wir.", "Als zuverlässiger Hersteller helfen wir."],
  ["Name des/der Karteninhabers/in", "Name des Karteninhabers"],
  ["Einkommen der*des Partners*in", "Einkommen des Partners"],
  ["Wahl eines/r Wahlleiters/in", "Wahl eines Wahlleiters"],
  ["Mit Bartender:innen und Importeur:innen", "Mit Bartendern und Importeuren"],
  ["Die Festivalpat:innen und Kulturlots*innen", "Die Festivalpaten und Kulturlotsen"],
  ["Beitragende/r", "Beitragender"],
  ["Die Firma beschäftigt 200 Mitarbeitende.", "Die Firma beschäftigt 200 Mitarbeiter."],
  ["Die Schule zählt 200 festangestellte Mitarbeitende.", "Die Schule zählt 200 festangestellte Mitarbeiter."],
  ["Erzieherin/Erzieher oder Sozialpädagogin/Sozialpädagoge", "Erzieher oder Sozialpädagoge"],
  ["Technikerin / Techniker / Ingenieurin / Ingenieur", "Techniker / Ingenieur"],
  ["Der oder die stellvertretende Vorsitzende leitet.", "Der stellvertretende Vorsitzende leitet."],
  ["Mit Ihrer behandelnden Ärztin oder Ihrem behandelnden Arzt sprechen.", "Mit Ihrem behandelnden Arzt sprechen."],
  ["mit unseren Kund:innen und Mitarbeitenden", "mit unseren Kunden und Mitarbeitern"],
  ["Wir suchen einen Mitarbeiter, der oder die uns unterstützt.", "Wir suchen einen Mitarbeiter, der uns unterstützt."],
  ["Der Zeuge, die oder der die Polizei rief, half.", "Der Zeuge, der die Polizei rief, half."],
  ["Wenn der Kunde widerruft, werden ihm oder ihr alle Kosten erstattet.", "Wenn der Kunde widerruft, werden ihm alle Kosten erstattet."],
  ["Die Anzahl an Teilnehmer:innen steigt.", "Die Anzahl an Teilnehmern steigt."],
  ["Wenn die Patient*in zustimmt, geht es weiter.", "Wenn der Patient zustimmt, geht es weiter."],
  ["Hat die Kund:in zugestimmt, geht es weiter.", "Hat der Kunde zugestimmt, geht es weiter."],
  ["Dazu saugt die Ärzt*in das Fett ab.", "Dazu saugt der Arzt das Fett ab."],
  ["Mit der Anmeldung erklärt sich die Teilnehmer:in einverstanden.", "Mit der Anmeldung erklärt sich der Teilnehmer einverstanden."],
  ["Ihre Gastgeber:in Max Mustermann", "Ihr Gastgeber Max Mustermann"],
  ["Artikel dieser Autor*in", "Artikel dieses Autors"],
  ["Themenstarter/in, Fahrzeughalter:in, Selbsterhalter:innen", "Themenstarter, Fahrzeughalter, Selbsterhalter"],
  ["Aktuell sucht die Autor*in einen Verlag.", "Aktuell sucht der Autor einen Verlag."],
  ["Aktuell sucht die Täter*in die Polizei.", "Aktuell sucht den Täter die Polizei."],
  ["Wenn die Patient*in ein Rezept bekommt, gilt das.", "Wenn der Patient ein Rezept bekommt, gilt das."],
  ["Wenn die Patient*in der Behandlung zustimmt, gilt das.", "Wenn der Patient der Behandlung zustimmt, gilt das."],
  ["Hat die Kund:in ein Abo bestellt, gilt das.", "Hat der Kunde ein Abo bestellt, gilt das."],
  ["Zum*zur Oralchirurg*in, viele Oralchirurg:innen", "Zum Oralchirurgen, viele Oralchirurgen"],
  ["Extremkletter*in und Jungbäuer:in", "Extremkletterer und Jungbauer"],
  ["Das stört, deshalb muss die Ärzt*in das Blut prüfen.", "Das stört, deshalb muss der Arzt das Blut prüfen."],
  ["Pflegefachperson / Pädagoge*in", "Pflegefachperson / Pädagoge"],
  ["Hast du die Wahl: Werde Lehrer*in an unserer Schule.", "Hast du die Wahl: Werde Lehrer an unserer Schule."],
  ["Folgende Berufe stehen zur Auswahl: Chemielaborant/in, Koch", "Folgende Berufe stehen zur Auswahl: Chemielaborant, Koch"],
  ["Er haftet für unsere Anlagen und Ansprechpartner:in in Fragen", "Er haftet für unsere Anlagen und Ansprechpartner in Fragen"],
  ["Als mündige/r KonsumentIn hast du Rechte.", "Als mündiger Konsument hast du Rechte."],
  ["Dort fährt ein ältere/r FahrerIn.", "Dort fährt ein älterer Fahrer."],
  ["Diplomierte:r Gesundheits- und Krankenpfleger:in", "Diplomierter Gesundheits- und Krankenpfleger"],
  ["um den*der Kund*in zu erkennen", "um den Kunden zu erkennen"],
  ["Die/er Berater/in begleitet dich.", "Der Berater begleitet dich."],
  ["der eine oder andere Spieler:in", "der eine oder andere Spieler"],
  ["Wer als Täuscher:in auffällt", "Wer als Täuscher auffällt"],
  ["Schaltanlagenbauer/in, Hotelkosmetiker/in", "Schaltanlagenbauer, Hotelkosmetiker"],
  ["Fragen Sie Ihre(n) Berater(in).", "Fragen Sie Ihren Berater."],
  ["Ihr(e) neue(r) Ansprechpartner(in) hilft.", "Ihr neuer Ansprechpartner hilft."],
  ["Ein:e unserer Berater:innen hilft.", "Einer unserer Berater hilft."],
  ["Eine:r unserer Berater:innen hilft.", "Einer unserer Berater hilft."],
  ["Sie sind ausgebildete:r Kaufmann/-frau.", "Sie sind ausgebildeter Kaufmann."],
  ["Jede:r fünfte Studierende jobbt.", "Jeder fünfte Studierende jobbt."],
  ["Als Gleisbauer*in bist du hier.", "Als Gleisbauer bist du hier."],
  ["Beton- und Stahlbetonbauer/-in", "Beton- und Stahlbetonbauer"],
  ["Hedonist:innen, Soziallots:innen und Filmpat:innen", "Hedonisten, Soziallotsen und Filmpaten"],
  ["mit Tierarzt:innen", "mit Tierärzten"],
  ["Die Kunde:innen warten.", "Die Kunden warten."],
  ["deine KollegeInnen, motivierte Kollegen*Innen", "deine Kollegen, motivierte Kollegen"],
  ["Radfahrende:r verletzt", "Radfahrer verletzt"],
  ["Platz für studierende Personen und Kinder", "Platz für Studenten und Kinder"],
  ["Autofahrende(r) gesucht", "Autofahrer gesucht"],
  ["für eine:n Radfahrende:n", "für einen Radfahrer"],
  ["Der oder die Autofahrende muss warten.", "Der Autofahrer muss warten."],
  ["Bitten Sie Ihren Arzt oder Ihre Ärztin, die Dosis zu prüfen.", "Bitten Sie Ihren Arzt, die Dosis zu prüfen."],
  ["Fragen Sie Ihren Arzt oder Ihre Ärztin, welche Mittel helfen.", "Fragen Sie Ihren Arzt, welche Mittel helfen."],
  ["Als kompetente/r und zuverlässige/r Partner helfen wir.", "Als kompetenter und zuverlässiger Partner helfen wir."],
  ["Der/Die Vorsitzende(r) spricht.", "Der Vorsitzende spricht."],
  ["Name der/des Datenschutzbeauftragte(n)", "Name des Datenschutzbeauftragten"],
  ["Die Kinder der Mitarbeitenden spielen.", "Die Kinder der Mitarbeiter spielen."],
  ["Ausbildungsplätze zum Tischler (m/w) frei", "Ausbildungsplätze zum Tischler frei"],
  ["Mitarbeiter Bericht (d/m/w)", "Mitarbeiter Bericht"],
  ["Infos für Autofahrende", "Infos für Autofahrer"],
  ["Alle Absolvierenden feiern.", "Alle Absolventen feiern."],
  ["Informationen für Bachelorstudierende", "Informationen für Bachelorstudenten"],
  ["Die Zahl der Rentenbeziehenden stieg.", "Die Zahl der Rentenbezieher stieg."],
]);
keeps("Klammern und Schrägstriche mit offener Endung", [
  "Der betriebliche Datenschutzbeauftragte(r) hilft.",
  "Informationen für Angestellte(n)",
  "Kranke(r) Schwester",
  "Es sind gerade 0 registrierte(r) Benutzer online.",
  "der behandelnde/r Arzt",
  "Laufende(r) Meter",
  "Alle im Ausland Studierenden melden sich.",
  "Die Wahl fällt auf Zimmer:in den Bergen",
  "einer Lehrkraft oder Erzieher:in",
  "die Einrichtungen, die Krankenpfleger/in suchen",
  "max_muster_in_ihrer_praxis",
  "Warum eine Anwält:in beauftragen?",
  "Wann die Ärzt*in rufen?",
  "Hat die Patient*in heute schon der Arzt gesehen?",
  "Darf die Schüler*in ihr Bruder abholen?",
  "Hat die Kund:in das Schreiben erreicht, läuft die Frist.",
  "Hat die Vermieter*in der Mieter*in gekündigt?",
  "Dann übergibt die Verkäufer*in der Käufer*in den Schlüssel.",
  "Heute dankt die Stadt dieser Künstler*in.",
  "Was dieser Autor*in fehlt, ist Mut.",
  "So schützt die Fahrer*in der Helm.",
  "Aktuell vertritt die Lehrer*in ein Kollege.",
  "So schützt die Verbraucher*in das Gesetz.",
  "Dafür trifft die Veranstalter:in keine Verantwortung.",
  "Wenn die Kund:in kein Brief erreicht, gilt das.",
  "Wenn die Patient*in Schmerzen plagen, hilft das.",
  "Wenn die Schüler*in niemand abholt, wartet sie.",
  "Fehler:in Zeile 5",
  "Browser:in neuem Tab öffnen",
  "Büstenhalter/in Beige",
  "Dazu erhält die Schüler:in, die das Praktikum macht, ein Zeugnis.",
  "Hat die Kund:in ihr Passwort vergessen, kann sie es ändern.",
  "Wir fragen die/er Berater/in.",
  "Ihre Ansprechpartner:in Frau Mustermann",
  "Für mündige/r KonsumentIn",
  "Unsere Pflegekraft / Betreuer/in hilft",
  "Mit dem Studierenden/der Studierenden",
  "Eine unserer Mitarbeitenden half.",
  "Jeder muss wissen, was er / sie / es will.",
  "Boxer (m/w)",
  "Eine 45-jährige Radfahrende wurde verletzt.",
  "Eine 17 Jahre alte Radfahrende wurde verletzt.",
  "Radfahrende stürzt schwer",
  "Sie ist Radfahrende.",
  "Alter des Fahrers/in Jahren",
  "Aufgaben des Lehrers/in der Schule",
  "Zwei Verletzte(r)",
  "Fragen Sie den Arzt oder die Ärztin, bei der Sie waren.",
  "Vorname(n) Erziehungsberechtigte(r)",
  "Autofahrende Eltern warten.",
  "Unser(e) Hoster",
  "Ich/wir bestätige/n den Auftrag.",
  "Name des Hauses/in der Straße",
]);
changes("Kürzel und Adjektive bis zur Längengrenze", [
  ["Alle ABCDE:innen kommen.", "Alle ABCDE kommen."],
  ["Als zuverlässige/r und erfahrene/r Hersteller hilft er.", "Als zuverlässiger und erfahrener Hersteller hilft er."]
]);
keeps("Kürzel und Adjektive außerhalb der Längengrenze", [
  "Alle ABCDEF:innen kommen.",
  "Alle BIPoCs:innen sprechen.",
  "Als alte:r Berater hilft man.",
  "Als rohe:r Bau- und Maler:in gesucht."
]);
changes("Seltenere Paare in der Einzahl", [
  ["Fragen Sie Ihre Ärztin oder Ihren Arzt.", "Fragen Sie Ihren Arzt."],
  ["Sie kann Botschafterin oder Botschafter werden.", "Sie kann Botschafter werden."],
  ["Es entscheidet der Autor (oder die Autorin).", "Es entscheidet der Autor."],
  ["Gesucht: Krankenschwester/pfleger", "Gesucht: Krankenpfleger"],
  ["Gesucht: Coiffeuse/Coiffeur", "Gesucht: Coiffeur"],
  ["Wir suchen eine Masseuse oder einen Masseur.", "Wir suchen einen Masseur."],
  ["Eine oder ein Datenschutzbeauftragter ist zu benennen.", "Ein Datenschutzbeauftragter ist zu benennen."],
  ["Der Weg zum*zur Trainer*in", "Der Weg zum Trainer"],
  ["Keine und keiner von uns wusste es.", "Keiner von uns wusste es."],
  ["Jede und jeder zweite Befragte stimmte zu.", "Jeder zweite Befragte stimmte zu."],
  ["Jede und jeder, die oder der hilft, zählt.", "Jeder, der hilft, zählt."],
  ["Das weiß man/frau nie.", "Das weiß man nie."]
]);
keeps("Paare ohne sicheren Bezug", [
  "Jede oder jeder zweite Frau stimmte zu.",
  "Ich mag meine Lehrerin, mein Lehrer ist aber streng.",
  "Fragen Sie Ihren Arzt, Ihre Ärztin weiß es nicht.",
  "Enkelin oder Enkel"
]);
changes("Seltenere Kürzel und Schreibweisen", [
  ["Koch (m./w./d.) gesucht", "Koch gesucht"],
  ["Bäcker (w/m/div) gesucht", "Bäcker gesucht"],
  ["Tischler [m/w/x] gesucht", "Tischler gesucht"],
  ["Wir suchen eineN Trauredner.", "Wir suchen einen Trauredner."],
  ["Als SelbstständigeR zahlst du Steuern.", "Als Selbstständiger zahlst du Steuern."],
  ["Bauarbeiter/ -in gesucht", "Bauarbeiter gesucht"],
  ["Fachinformatiker /-in gesucht", "Fachinformatiker gesucht"],
  ["Die Kollegen und -innen kommen.", "Die Kollegen kommen."],
  ["Wir suchen eine|n Tanzpartner|in.", "Wir suchen einen Tanzpartner."],
  ["Junggesell(inn)enabschiede feiern", "Junggesellenabschiede feiern"],
  ["Die Seite bietet den Bürger: innen mehr Service.", "Die Seite bietet den Bürgern mehr Service."],
  ["Rund 3.300 Mitarbeiter innen an sechs Standorten", "Rund 3.300 Mitarbeiter an sechs Standorten"],
  ["Queere Alumni*ae der Stiftung", "Queere Alumni der Stiftung"],
  ["Mit den Alumn:innen reden", "Mit den Alumni reden"],
  ["Vertreter von Sinti*ze und Roma", "Vertreter von Sinti und Roma"],
  ["Impfverweiger:innen und Digitalstratege:in", "Impfverweigerer und Digitalstratege"],
  ["Die Kopt:innen und eine:n Kopt:in", "Die Kopten und einen Kopten"]
]);
keeps("Ähnliche Zeichen ohne Person", [
  "Datum (m/d/w)",
  "Name|in Berlin",
  "Gerät innen aus Edelstahl",
  "Das Messgerät: innen und außen reinigen",
  "Sweatshirt innen angeraut",
  "Die Mitarbeiter innen im Gebäude warten.",
  "Schüler: innen warten, außen spielen."
]);
changes("Partizipien nach einem Relativpronomen", [
  ["Fragen, die Studierende oft stellen.", "Fragen, die Studenten oft stellen."],
  ["Ein Kurs, der Studierende begeistert.", "Ein Kurs, der Studenten begeistert."],
  ["Eine Umgebung, in der Studierende lernen können.", "Eine Umgebung, in der Studenten lernen können."],
  ["Kurse, die Teilnehmende und Betreuer verbinden.", "Kurse, die Teilnehmer und Betreuer verbinden."],
  ["Der Dekan, die Studierende und der Lehrer kamen.", "Der Dekan, die Studentin und der Lehrer kamen."],
  ["Als es klingelte, ging der Studierende hinaus.", "Als es klingelte, ging der Student hinaus."]
]);
changes("Zeichen mit Bindestrich, Klammer oder Großbuchstaben", [
  ["Ausbildung zum Elektroniker-in für Betriebstechnik", "Ausbildung zum Elektroniker für Betriebstechnik"],
  ["Eine wissenschaftliche Mitarbeiter-in kommt.", "Ein wissenschaftlicher Mitarbeiter kommt."],
  ["Experte-in für Beratung", "Experte für Beratung"],
  ["Steuerberater (in) gesucht", "Steuerberater gesucht"],
  ["Alle Radfahrer (innen) freuen sich.", "Alle Radfahrer freuen sich."],
  ["Alle SENIOREN*INNEN kommen.", "Alle SENIOREN kommen."],
  ["ZAHNÄRZTE:INNEN FINDEN", "ZAHNÄRZTE FINDEN"],
  ["Mit den Musterstetter*Innen feiern", "Mit den Musterstettern feiern"],
  ["Vorteile für Betreiber: innen und Käufer", "Vorteile für Betreiber und Käufer"],
  ["Viele Suizidant:innen leben allein.", "Viele Suizidanten leben allein."]
]);
keeps("Bindestrich und Klammer ohne Genderzeichen", [
  "Beim Check-in am Schalter",
  "Trainer-in-Residence",
  "Ich suche eine Fahrer-in als Begleitung.",
  "Lautsprecher (innen), Halter (innen)",
  "Er arbeitet als Trainer (in Berlin).",
  "Füllung:PolyesterfasernInnen:PET"
]);
changes("Artikel mit angehängter Endung vor männlichem Wort", [
  ["Wir suchen eine*n Sales Consultant für Berlin.", "Wir suchen einen Sales Consultant für Berlin."],
  ["Wir suchen eine/n Leitender Arzt.", "Wir suchen einen Leitenden Arzt."],
  ["Nach Vereinbarung ein/e motivierte/n und teamfähige/n Facharzt", "Nach Vereinbarung einen motivierten und teamfähigen Facharzt"],
  ["Wir suchen eine:n motivierte:n Marketing Manager:in.", "Wir suchen einen motivierten Marketing Manager."],
  ["Von einem/r unserer Kollegen wird das bewertet.", "Von einem unserer Kollegen wird das bewertet."],
  ["Wenden Sie sich an eine*n Eurer Kollegen.", "Wenden Sie sich an einen Eurer Kollegen."],
  ["Für jede:n die passende Lösung", "Für jeden die passende Lösung"],
  ["Finden Sie für jede(n) einzelne(n) Ihrer Patienten Zeit.", "Finden Sie für jeden einzelnen Ihrer Patienten Zeit."],
  ["Für jede/n Hinterbliebene/n bricht eine Welt zusammen.", "Für jeden Hinterbliebenen bricht eine Welt zusammen."],
  ["Wo jede*r jede*n kennt", "Wo jeder jeden kennt"],
  ["Ausbildung zum/r Koch", "Ausbildung zum Koch"],
  ["Ausbildung zur/-m Steuerfachangestellten", "Ausbildung zum Steuerfachangestellten"],
  ["Die Würde des/r Verstorbenen", "Die Würde des Verstorbenen"],
  ["Mit ihrem/r verantwortlichen Arzt sprechen", "Mit ihrem verantwortlichen Arzt sprechen"],
  ["Wir suchen ein(e) Kellner.", "Wir suchen einen Kellner."],
  ["Ein:e erfahrene:r Coach wird helfen.", "Ein erfahrener Coach wird helfen."],
  ["Leben wie ein:e Einheimische:r", "Leben wie ein Einheimischer"]
]);
keeps("Artikel mit Endung ohne männliches Wort", [
  "Für jede/n angebrannte/n Pfanne",
  "Ein/e Mitarbeiterin fehlt.",
  "Was schätzen dein*e Kollegen an dir?",
  "Nur Dein:e Wiener Elektro- und Sanitärfirma",
  "Mit deinem/r Kinderwagen"
]);
changes("Mehrere markierte Beiwörter", [
  ["Geprüfte/r Technische/r Betriebswirt/in", "Geprüfter Technischer Betriebswirt"],
  ["Als erfahrene:r Technische:r Zeichner:in arbeitest du.", "Als erfahrener Technischer Zeichner arbeitest du."],
  ["Zertifizierte:r Supply Chain Manager:in", "Zertifizierter Supply Chain Manager"],
  ["Jede:r registrierte:r Nutzer:in erhält ein Konto.", "Jeder registrierte Nutzer erhält ein Konto."],
  ["Ausbildung zum/zur Dipl. Systemische*r Coach", "Ausbildung zum Dipl. Systemischen Coach"]
]);
changes("Kürzel nach Berufen ohne übliche Klammer", [
  ["Facharzt m/w/d Innere Medizin", "Facharzt Innere Medizin"],
  ["Barkeeper, m/w/d, gesucht", "Barkeeper, gesucht"],
  ["Zwei Elektroniker für Energie- und Gebäudetechnik (m/w).", "Zwei Elektroniker für Energie- und Gebäudetechnik."],
  ["Verkaufsprofi (m/w) mit Verständnis", "Verkaufsprofi mit Verständnis"]
]);
changes("Ausgeschriebene Artikelpaare", [
  ["Wahl zur/zum 2. Vorsitzenden", "Wahl zum 2. Vorsitzenden"],
  ["Handzeichen der bzw. des jeweiligen Auszahlenden", "Handzeichen des jeweiligen Auszahlenden"],
  ["Die oder der 1. Vorsitzende leitet die Sitzung.", "Der 1. Vorsitzende leitet die Sitzung."],
  ["Damit bereitest du jedem*jeder eine Freude!", "Damit bereitest du jedem eine Freude!"],
  ["Ein Kurs für jedermensch", "Ein Kurs für jedermann"],
  ["Suchen Sie einen Zahnarzt, der bzw. die Verständnis hat.", "Suchen Sie einen Zahnarzt, der Verständnis hat."],
  ["Jeder, der oder die Auto fährt, zahlt.", "Jeder, der Auto fährt, zahlt."]
]);
changes("Paare mit Beiwort auf beiden Seiten", [
  ["Praktizierende Ärztin / praktizierender Arzt", "Praktizierender Arzt"],
  ["Ehrenamtliche Richterin oder ehrenamtlicher Richter werden", "Ehrenamtlicher Richter werden"],
  ["Fragen Sie Ihren Arzt oder Apotheker bzw. Ihre Ärztin oder Apothekerin.", "Fragen Sie Ihren Arzt oder Apotheker."],
  ["Staatlich geprüfte Technikerin / Staatlich geprüfter Techniker", "Staatlich geprüfter Techniker"],
  ["Staatlich anerkannter Erzieher/Staatlich anerkannte Erzieherin", "Staatlich anerkannter Erzieher"],
  ["Tätigkeit der amtlichen Fachassistentin oder des Fachassistenten", "Tätigkeit des amtlichen Fachassistenten"],
  ["Eine Ausbildung als Köchin und Koch", "Eine Ausbildung als Koch"]
]);
changes("Berufe auf -mann und -frau", [
  ["Wie wird man Feuerwehrmann oder -frau?", "Wie wird man Feuerwehrmann?"],
  ["Lehre Bürokauffrau/-mann", "Lehre Bürokaufmann"],
  ["Geprüfte/r Personalfachkauffrau/mann", "Geprüfter Personalfachkaufmann"],
  ["Wir suchen eine/-n Pflegefachfrau / Pflegefachmann.", "Wir suchen einen Pflegefachmann."],
  ["Der Landeshauptmann bzw. die Landeshauptfrau entscheidet.", "Der Landeshauptmann entscheidet."],
  ["Die Ratsfrauen und Ratsherren der Stadt", "Die Ratsherren der Stadt"],
  ["Die Stimmen von Wahlmännern und -frauen", "Die Stimmen von Wahlmännern"]
]);
keeps("Paare, die zwei Personen oder die Frau meinen", [
  "Ein guter Koch oder eine Köchin sind stressfest.",
  "Der Lehrer oder die Lehrerin haben das letzte Wort.",
  "Staatlich geprüfte Podologin, staatlich geprüfter Masseur",
  "Auszubildende Industriekauffrau/-mann",
  "Weihnachtsmann und Weihnachtsfrau",
  "Hausfrau oder Hausmann",
  "14 Schülerinnen und 2 Schüler"
]);

// Bei Fachkraft, Aushilfe und Person ist das Wort selbst weiblich.
changes("Kurzformen vor weiblichen Berufswörtern", [
  ["Wir suchen eine:n Fachkraft.", "Wir suchen eine Fachkraft."],
  ["Wir suchen eine/n Pflegefachkraft.", "Wir suchen eine Pflegefachkraft."],
  ["Wir suchen eine*n pädagogische*n Fachkraft.", "Wir suchen eine pädagogische Fachkraft."],
  ["Ausbildung zum/r Fachkraft", "Ausbildung zur Fachkraft"]
]);

changes("Vereinsämter, seltene Berufe und Herkunftswörter", [
  ["Der/die Kassenwart/in berichtet.", "Der Kassenwart berichtet."],
  ["Unsere Jugendwart*innen laden ein.", "Unsere Jugendwarte laden ein."],
  ["Zeugwart(in) gesucht", "Zeugwart gesucht"],
  ["Hardseller/in", "Hardseller"],
  ["Die Einwender*innen wurden gehört.", "Die Einwender wurden gehört."],
  ["Investigator:in", "Investigator"],
  ["Die Generator*innen", "Die Generatoren"],
  ["Alle Delegat:innen stimmen ab.", "Alle Delegaten stimmen ab."],
  ["Urogynäkolog:innen", "Urogynäkologen"],
  ["Die Osburger(innen) feiern.", "Die Osburger feiern."],
  ["Vorstand*innen", "Vorstände"],
  ["Herzog*in", "Herzog"],
  ["Stadtverordnete/r", "Stadtverordneter"],
  ["Mitunterzeichnende/r", "Mitunterzeichnender"],
  ["Praktizierende:r", "Praktiker"],
  ["Kursleitende:r", "Kursleiter"]
]);

keeps("Tiere und Sachen", [
  "Löwinnen und Löwen jagen unterschiedlich.",
  "Gegenwart/in der Zukunft",
  "Typ:innen"
]);
