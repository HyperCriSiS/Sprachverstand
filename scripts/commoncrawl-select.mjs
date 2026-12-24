// Wählt aus dem CDXJ-Index von Common Crawl die deutschsprachigen HTML-Seiten
// der .de-Domains aus und verteilt sie auf Runden: Runde n enthält von jeder
// Domain die n-te Seite. So bleibt die Auswahl an jeder Datengrenze breit
// gestreut, und eine spätere Fortsetzung lädt nichts doppelt.
//
// Aufruf: node scripts/commoncrawl-select.mjs --index <Ordner> --out <Ordner>
import {closeSync, createReadStream, mkdirSync, openSync, readdirSync, statSync, writeFileSync, writeSync} from "node:fs";
import {resolve} from "node:path";
import {pipeline} from "node:stream/promises";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
import {createGunzip} from "node:zlib";

export const defaultRounds = 64;
const htmlTypes = new Set(["text/html", "application/xhtml+xml"]);
const portPattern = /:\d+$/u;

// Erste zwei Stufen des SURT-Schlüssels, zum Beispiel "de,example".
export function domainKey(urlkey) {
  const labels = urlkey.slice(0, urlkey.indexOf(")")).replace(portPattern, "").split(",");
  return `${labels[0]},${labels[1] ?? ""}`;
}

// Liefert den Datensatz einer Indexzeile oder den Grund, warum sie ausscheidet.
export function parseIndexLine(line) {
  if (!line.startsWith("de,")) return {skip: "nichtDe"};
  let fields;
  try {
    fields = JSON.parse(line.slice(line.indexOf(" {") + 1));
  } catch {
    return {skip: "defekt"};
  }
  if (fields.status !== "200") return {skip: "status"};
  if (!htmlTypes.has(fields["mime-detected"])) return {skip: "mime"};
  if (!String(fields.languages ?? "").startsWith("deu")) return {skip: "sprache"};
  if (!String(fields.filename).includes("/warc/")) return {skip: "keinWarc"};
  return {
    domain: domainKey(line),
    digest: fields.digest,
    filename: fields.filename,
    offset: Number(fields.offset),
    length: Number(fields.length)
  };
}

// Reihenfolge innerhalb einer Domain: nach Inhalts-Hash, also zufällig, aber
// bei jedem Lauf gleich. Gleicher Inhalt unter mehreren Adressen zählt einmal.
export function rankDomain(records) {
  records.sort((a, b) => (a.digest < b.digest ? -1 : a.digest > b.digest ? 1 : 0));
  return records.filter((record, index) => index === 0 || record.digest !== records[index - 1].digest);
}

async function main() {
  const {values} = parseArgs({
    options: {index: {type: "string"}, out: {type: "string"}, rounds: {type: "string", default: String(defaultRounds)}}
  });
  if (!values.index || !values.out) throw new Error("Aufruf: --index <Ordner> --out <Ordner> [--rounds 64]");
  const rounds = Number(values.rounds);
  const indexDir = resolve(values.index);
  const outDir = resolve(values.out);
  mkdirSync(outDir, {recursive: true});

  // Eine Datei je Runde, dazu rest.tsv für alle höheren Ränge (Rang steht vorn).
  const writers = Array.from({length: rounds + 1}, (_, round) => ({
    name: round < rounds ? `runde-${String(round).padStart(3, "0")}.tsv` : "rest.tsv",
    parts: [],
    pending: 0,
    lines: 0,
    bytes: 0
  }));
  for (const writer of writers) writer.fd = openSync(resolve(outDir, writer.name), "w");
  const flush = (writer) => {
    if (writer.pending > 0) writeSync(writer.fd, writer.parts.join(""));
    writer.parts = [];
    writer.pending = 0;
  };

  const stats = {zeilen: 0, geeignet: 0, doppelt: 0, domains: 0, verworfen: {}};
  let group = [];
  let groupDomain;
  const flushGroup = () => {
    if (group.length === 0) return;
    const ranked = rankDomain(group);
    stats.doppelt += group.length - ranked.length;
    stats.domains += 1;
    ranked.forEach((record, rank) => {
      const writer = writers[Math.min(rank, rounds)];
      const line = `${record.filename}\t${record.offset}\t${record.length}\n`;
      writer.parts.push(rank < rounds ? line : `${rank}\t${line}`);
      writer.pending += line.length;
      writer.lines += 1;
      writer.bytes += record.length;
      if (writer.pending > 1 << 20) flush(writer);
    });
    group = [];
  };
  const handle = (line) => {
    stats.zeilen += 1;
    const record = parseIndexLine(line);
    if (record.skip) {
      stats.verworfen[record.skip] = (stats.verworfen[record.skip] ?? 0) + 1;
      return;
    }
    stats.geeignet += 1;
    if (record.domain !== groupDomain) {
      flushGroup();
      groupDomain = record.domain;
    }
    group.push(record);
  };

  const files = readdirSync(indexDir).filter((name) => /^cdx-\d+\.gz$/u.test(name)).sort();
  for (const file of files) {
    let rest = "";
    await pipeline(createReadStream(resolve(indexDir, file)), createGunzip({chunkSize: 1 << 20}), async (source) => {
      for await (const chunk of source) {
        const text = rest + chunk.toString("latin1");
        let start = 0;
        for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", start)) {
          handle(text.slice(start, end));
          start = end + 1;
        }
        rest = text.slice(start);
      }
    });
    if (rest) handle(rest);
    console.log(`${file}: ${stats.zeilen} Zeilen, ${stats.geeignet} geeignet, ${stats.domains} Domains`);
  }
  flushGroup();
  for (const writer of writers) {
    flush(writer);
    closeSync(writer.fd);
  }

  writeFileSync(
    resolve(outDir, "auswahl.json"),
    `${JSON.stringify(
      {
        erstellt: new Date().toISOString(),
        filter: "urlkey de, Status 200, HTML, Hauptsprache deu, je Domain nach Inhalts-Hash sortiert und entdoppelt",
        index: files.map((name) => ({name, bytes: statSync(resolve(indexDir, name)).size})),
        ...stats,
        runden: writers.map(({name, lines, bytes}) => ({name, zeilen: lines, bytes}))
      },
      null,
      2
    )}\n`
  );
  console.log(JSON.stringify(stats));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
