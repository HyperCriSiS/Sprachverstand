# Webanalyse mit Common Crawl

Diese Pipeline prüft den Regelstand an Seiten aus dem öffentlichen Archiv von
[Common Crawl](https://commoncrawl.org/). Sie ersetzt für die Massenanalyse den
eigenen Crawl mit echten Browsern: Common Crawl liefert die Serverantwort jeder
Seite als HTML, und der echte `DomProcessor` verarbeitet sie unter jsdom. Was
erst nach JavaScript im Browser entsteht, sieht die Pipeline nicht.

## Ablauf

Drei Skripte, jedes fortsetzbar und ohne weitere Abhängigkeiten als Node,
jsdom und esbuild:

1. `scripts/commoncrawl-select.mjs` liest den `.de`-Teil des CDXJ-Index und
   wählt deutschsprachige HTML-Seiten mit Status 200 aus. Je Domain werden die
   Seiten nach Inhalts-Hash sortiert und entdoppelt. Runde `n` enthält von jeder
   Domain die Seite mit Rang `n`. Ergebnis: `runde-000.tsv` bis `runde-063.tsv`,
   `rest.tsv` (alle höheren Ränge, Rang in der ersten Spalte) und
   `auswahl.json` mit Zählungen.
2. `scripts/commoncrawl-fetch.mjs` lädt die Runden der Reihe nach, jede Seite
   einzeln per HTTP-Range, und schreibt Pakete von rund 256 MiB. Jedes Paket
   ist eine gültige `.warc.gz`-Datei. Die `.idx.tsv` daneben nennt je Datensatz
   Status, Position im Paket, Länge und Herkunft (WARC-Datei und Offset).
3. `scripts/commoncrawl-analyze.mjs` kopiert ein Paket in einen Arbeitsordner
   (RAM-Disk), verarbeitet jede Seite als ganzes Dokument und schreibt je Paket
   eine JSON-Datei: geänderte Textblöcke (vorher und nachher), stehen gebliebene
   Formen mit Genderzeichen, substantivierte Partizipien und Fehler bei der
   Rücknahme. Mit `--watch` läuft es neben dem Abruf her.

```sh
node scripts/commoncrawl-select.mjs --index <Daten>/index --out <Daten>/auswahl
node scripts/commoncrawl-fetch.mjs --plan <Daten>/auswahl --out <Daten>/pakete --limit-gb 500
node scripts/commoncrawl-analyze.mjs --packages <Daten>/pakete --out artifacts/commoncrawl-<Datum>/pakete --work <RAM-Disk> --watch
```

## Was geladen ist und wie es weitergeht

- Die Paketgrenzen hängen nur von den Rundendateien ab. Paket `r003-p00012`
  ist immer derselbe Zeilenbereich von `runde-003.tsv`.
- Ein Paket gilt als geladen, sobald seine `.idx.tsv` existiert. Die
  `.warc.gz` darf später gelöscht werden, ohne dass der Stand verloren geht.
- `STAND.json` im Paketordner nennt die Datengrenze, die geplante Datenmenge,
  das letzte Paket und die nächste Stelle (Runde, Zeile, Paket).
- Fortsetzen heißt: denselben Befehl mit höherer `--limit-gb` starten. Fertige
  Pakete werden übersprungen, nichts wird doppelt geladen.
- Nach Runde 63 muss `rest.tsv` in weitere Runden zerlegt werden. Das ist noch
  nicht gebaut.
- Der operative Stand eines laufenden Abrufs steht in
  [CURRENT-WORK.md](CURRENT-WORK.md).

## Grenzen von Common Crawl

- Einzelabrufe sind je Absender begrenzt. Wer zu schnell fragt, erhält einige
  Minuten lang `403 Request blocked`. Gemessen am 24.12.2026: Rund 7.000
  Anfragen in drei Minuten lösten eine Sperre von sechs Minuten aus. Der Abruf
  läuft deshalb mit festem Takt (Vorgabe 5 Anfragen pro Sekunde), pausiert bei
  einer Ablehnung und wird danach dauerhaft langsamer.
- Ganze Dateien zählen als eine Anfrage und sind nicht betroffen.
- Die Nutzungsbedingungen verlangen, Rechte Dritter zu achten und keine
  personenbezogenen Daten gesondert zu sammeln.

## Was öffentlich wird

Öffentlich: die Skripte, einzelne Wortformen, Zählungen und nachgebaute
Testsätze ohne Namen. Nicht öffentlich: Pakete, Rundendateien, Kontexte aus
echten Seiten und Adresslisten. Sie bleiben im Datenordner und unter
`artifacts/`, das nicht versioniert wird.
