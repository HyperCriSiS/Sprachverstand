// Lädt die von commoncrawl-select.mjs ausgewählten Seiten einzeln per HTTP-Range
// von Common Crawl und schreibt sie in Pakete von rund 256 MiB. Jedes Paket ist
// eine gültige .warc.gz-Datei; die .idx.tsv daneben hält fest, welche Datensätze
// es enthält. Ein Paket gilt als fertig, sobald seine .idx.tsv existiert. Ein
// neuer Aufruf überspringt fertige Pakete und setzt an der nächsten Stelle fort.
//
// Aufruf: node scripts/commoncrawl-fetch.mjs --plan <Ordner> --out <Ordner> --limit-gb 500
import {closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync} from "node:fs";
import {resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";

const base = "https://data.commoncrawl.org/";
const userAgent = "cc-fetch/0.1 (Node.js)";
const maxAttempts = 5;

// Teilt die Zeilen einer Runde in Pakete. Die Grenzen hängen nur von der
// Rundendatei ab, damit jeder Lauf dieselben Pakete bildet.
export function splitPackages(lines, packageBytes) {
  const parts = [];
  let from = 0;
  let bytes = 0;
  lines.forEach((line, index) => {
    bytes += Number(line.slice(line.lastIndexOf("\t") + 1));
    if (bytes >= packageBytes) {
      parts.push({from, to: index + 1, bytes});
      from = index + 1;
      bytes = 0;
    }
  });
  if (from < lines.length) parts.push({from, to: lines.length, bytes});
  return parts;
}

export function parsePlanLine(line) {
  const [filename, offset, length] = line.split("\t");
  return {filename, offset: Number(offset), length: Number(length)};
}

// Gemeinsamer Takt für alle Anfragen. Common Crawl begrenzt Einzelabrufe je
// Absender und antwortet bei Überschreitung einige Minuten lang mit 403. Dann
// pausiert der Abruf, fragt einmal je Minute nach und läuft nach der Sperre
// dauerhaft ein Viertel langsamer. Bei 5xx (Überlast des Speichers) genügt
// eine kurze Pause. Nach drei Stunden ohne Erfolg bricht der Lauf ab.
const pacer = {interval: 200, next: 0, pauseUntil: 0, refusals: 0, lastBlock: 0, lastSuccess: Date.now()};

async function turn() {
  for (;;) {
    const now = Date.now();
    if (now < pacer.pauseUntil) {
      await sleep(pacer.pauseUntil - now);
      continue;
    }
    const at = Math.max(now, pacer.next);
    pacer.next = at + pacer.interval;
    if (at > now) await sleep(at - now);
    if (Date.now() >= pacer.pauseUntil) return;
  }
}

function refused(status) {
  const now = Date.now();
  if (now < pacer.pauseUntil) return;
  const blocked = status === 403 || status === 429;
  pacer.pauseUntil = now + (blocked ? 60_000 : 5_000);
  if (blocked && now - pacer.lastBlock > 600_000) pacer.interval = Math.min(5_000, pacer.interval * 1.25);
  if (blocked) pacer.lastBlock = now;
  pacer.refusals += 1;
  if (now - pacer.lastSuccess > 3 * 3_600_000) throw new Error(`Abbruch: seit drei Stunden nur Ablehnungen (HTTP ${status})`);
  console.log(`${new Date(now).toISOString()} HTTP ${status}: Pause, Abstand ${pacer.interval.toFixed(0)} ms`);
}

// Liefert den Datensatz als Buffer oder den Grund des endgültigen Fehlschlags.
// Ablehnungen wegen des Takts zählen nicht als Versuch.
async function fetchRecord({filename, offset, length}) {
  let reason = "";
  for (let attempt = 0; attempt < maxAttempts; ) {
    await turn();
    try {
      const response = await fetch(base + filename, {
        headers: {"user-agent": userAgent, range: `bytes=${offset}-${offset + length - 1}`},
        signal: AbortSignal.timeout(120_000)
      });
      if (response.status === 206) {
        const body = Buffer.from(await response.arrayBuffer());
        if (body.length === length && body[0] === 0x1f && body[1] === 0x8b) {
          pacer.lastSuccess = Date.now();
          return body;
        }
        reason = "unvollständig";
      } else {
        await response.body?.cancel();
        reason = `HTTP ${response.status}`;
        if (response.status === 403 || response.status === 429 || response.status >= 500) {
          refused(response.status);
          continue;
        }
        return reason;
      }
    } catch (error) {
      reason = error.cause?.code ?? error.name;
    }
    attempt += 1;
    await sleep(1000 * 2 ** attempt);
  }
  return reason;
}

async function fetchPackage(target, lines, parallel) {
  const fd = openSync(`${target}.warc.gz.part`, "w");
  const index = [];
  let position = 0;
  let next = 0;
  let failed = 0;
  await Promise.all(
    Array.from({length: parallel}, async () => {
      while (next < lines.length) {
        const record = parsePlanLine(lines[next]);
        next += 1;
        const result = await fetchRecord(record);
        const source = `${record.length}\t${record.filename}\t${record.offset}`;
        if (typeof result === "string") {
          failed += 1;
          index.push(`${result}\t-\t${source}`);
          continue;
        }
        writeSync(fd, result);
        index.push(`ok\t${position}\t${source}`);
        position += result.length;
      }
    })
  );
  fsyncSync(fd);
  closeSync(fd);
  writeFileSync(`${target}.idx.tsv.part`, `${index.join("\n")}\n`);
  renameSync(`${target}.warc.gz.part`, `${target}.warc.gz`);
  renameSync(`${target}.idx.tsv.part`, `${target}.idx.tsv`);
  return {bytes: position, records: lines.length, failed};
}

async function main() {
  const {values} = parseArgs({
    options: {
      plan: {type: "string"},
      out: {type: "string"},
      "limit-gb": {type: "string"},
      "package-mb": {type: "string", default: "256"},
      parallel: {type: "string", default: "8"},
      rate: {type: "string", default: "5"}
    }
  });
  if (!values.plan || !values.out || !values["limit-gb"]) {
    throw new Error("Aufruf: --plan <Ordner> --out <Ordner> --limit-gb <Zahl> [--package-mb 256] [--rate 5] [--parallel 8]");
  }
  const planDir = resolve(values.plan);
  const outDir = resolve(values.out);
  const limit = Number(values["limit-gb"]) * 1e9;
  const packageBytes = Number(values["package-mb"]) * 2 ** 20;
  const parallel = Number(values.parallel);
  pacer.interval = 1000 / Number(values.rate);
  mkdirSync(outDir, {recursive: true});

  // Gezählt wird die im Index angegebene Größe, damit der Stand nicht von
  // einzelnen Fehlschlägen abhängt und bei jedem Lauf gleich ausfällt.
  const state = {grenzeBytes: limit, geplantBytes: 0, pakete: 0, fertig: false};
  const saveState = () => {
    writeFileSync(resolve(outDir, "STAND.json"), `${JSON.stringify({aktualisiert: new Date().toISOString(), ...state}, null, 2)}\n`);
  };

  rounds: for (let round = 0; ; round += 1) {
    const roundName = String(round).padStart(3, "0");
    const file = resolve(planDir, `runde-${roundName}.tsv`);
    if (!existsSync(file)) break;
    const lines = readFileSync(file, "latin1").split("\n").filter(Boolean);
    const parts = splitPackages(lines, packageBytes);
    for (const [number, part] of parts.entries()) {
      state.naechstes = {runde: round, zeile: part.from, paket: number + 1, paketeDerRunde: parts.length};
      if (state.geplantBytes + part.bytes > limit) {
        state.grund = "Datengrenze erreicht";
        break rounds;
      }
      const name = `r${roundName}-p${String(number + 1).padStart(5, "0")}`;
      const target = resolve(outDir, name);
      if (!existsSync(`${target}.idx.tsv`)) {
        const started = Date.now();
        const refusalsBefore = pacer.refusals;
        const result = await fetchPackage(target, lines.slice(part.from, part.to), parallel);
        const seconds = (Date.now() - started) / 1000;
        console.log(
          `${name}: ${result.records} Seiten, ${result.failed} fehlgeschlagen, ${(result.bytes / 2 ** 20).toFixed(0)} MiB, ` +
            `${seconds.toFixed(0)} s, ${(result.records / seconds).toFixed(1)} Seiten/s, ` +
            `${pacer.refusals - refusalsBefore} Ablehnungen`
        );
      }
      state.geplantBytes += part.bytes;
      state.pakete += 1;
      state.letztesPaket = name;
      delete state.naechstes;
      saveState();
    }
  }
  state.grund ??= "alle Runden geladen";
  state.fertig = true;
  saveState();
  console.log(`${state.grund}: ${state.pakete} Pakete, ${(state.geplantBytes / 1e9).toFixed(1)} GB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
