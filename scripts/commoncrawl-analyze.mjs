// Wertet die Pakete von commoncrawl-fetch.mjs aus: Jede Seite läuft als ganzes
// HTML-Dokument durch den echten DomProcessor (jsdom, synchron). Festgehalten
// werden je Paket die geänderten Textblöcke (vorher und nachher) und die Formen,
// die nach der Verarbeitung stehen bleiben. Das Paket wird dafür in den
// Arbeitsordner kopiert (RAM-Disk), nur das Ergebnis landet im Zielordner.
//
// Aufruf: node scripts/commoncrawl-analyze.mjs --packages <Ordner> --out <Ordner> --work <Ordner> [--watch]
import {execFileSync} from "node:child_process";
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {setImmediate as immediate, setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {parseArgs} from "node:util";
import {gunzipSync} from "node:zlib";

const windowGlobals = [
  "Node", "NodeFilter", "Text", "Element", "HTMLElement", "MutationObserver", "ShadowRoot", "DocumentFragment",
  "HTMLInputElement", "HTMLTextAreaElement", "Range", "CharacterData", "Comment", "HTMLTemplateElement", "HTMLSlotElement"
];
// Wie blockBoundaryTags im DomProcessor, dazu BODY als oberste Grenze.
const blockTags = new Set([
  "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "BODY", "DIV", "DL", "FIELDSET", "FIGCAPTION", "FIGURE", "FOOTER", "FORM",
  "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P", "SECTION", "TABLE", "TD", "TH", "TR", "UL"
]);
const skippedTags = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "TEXTAREA"]);
const attributeNames = ["alt", "aria-label", "aria-description", "title"];
const contextLimit = 600;
const contextMargin = 200;

// Formen mit Genderzeichen, die nach der Verarbeitung noch im Text stehen.
const markerPattern =
  /[\p{L}-]*\p{Ll}(?:[*_·•:](?:innen|in|er|en|es|em|[rensm])(?!\p{L})|\/-?(?:innen|in|[ren])(?!\p{L})|\((?:innen|in|er|en|es|[rensm])\)|In(?:nen)?(?!\p{L}))[\p{L}-]*/gu;
const markerHint = /[*_·•:/(]|\p{Ll}In/u;
// Großgeschriebene Partizipien mitten im Satz, also substantivisch gebraucht.
const participlePattern = /(?<=\p{Ll}[,;]? )\p{Lu}[\p{L}-]{3,}enden?(?!\p{L})/gu;
const whitespace = /\s+/gu;

// Zerlegt einen WARC-Antwortdatensatz in Adresse, Zeichensatz und HTML-Bytes.
export function parseWarcResponse(record) {
  const warcEnd = record.indexOf("\r\n\r\n");
  const warcHeader = record.toString("latin1", 0, warcEnd);
  if (!/^WARC-Type: response\r?$/mu.test(warcHeader)) return undefined;
  const httpStart = warcEnd + 4;
  const httpEnd = record.indexOf("\r\n\r\n", httpStart);
  const length = Number(/^Content-Length: (\d+)/mu.exec(warcHeader)?.[1]);
  if (httpEnd === -1 || !Number.isFinite(length)) return undefined;
  return {
    url: /^WARC-Target-URI: (.*?)\r?$/mu.exec(warcHeader)?.[1] ?? "",
    charset: /^content-type:.*?charset=["']?([\w.:-]+)/imu.exec(record.toString("latin1", httpStart, httpEnd))?.[1],
    body: record.subarray(httpEnd + 4, httpStart + length)
  };
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.split(".").slice(-2).join(".");
  } catch {
    return "";
  }
}

// Kürzt ein Textpaar auf die geänderte Stelle samt Umgebung. Beide Seiten
// werden am selben unveränderten Anfang und Ende abgeschnitten.
export function trimPair(before, after) {
  if (before.length <= contextLimit && after.length <= contextLimit) return {vorher: before, nachher: after};
  let prefix = 0;
  while (prefix < before.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < before.length - prefix && suffix < after.length - prefix && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix += 1;
  const start = Math.max(0, prefix - contextMargin);
  const cut = (text) => text.slice(start, Math.min(text.length - Math.max(0, suffix - contextMargin), start + 3 * contextLimit));
  return {vorher: cut(before), nachher: cut(after), gekuerzt: true};
}

// Text eines Blocks ohne den Inhalt verschachtelter Blöcke; Zeilenumbrüche
// und Blockgrenzen werden zu Leerzeichen, damit keine Wörter verkleben.
function ownText(block) {
  let text = "";
  const visit = (node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) text += child.data;
      else if (child.nodeType !== 1) continue;
      else if (child.tagName === "BR" || blockTags.has(child.tagName)) text += " ";
      else if (!skippedTags.has(child.tagName)) visit(child);
    }
  };
  visit(block);
  return text.replace(whitespace, " ").trim();
}

function closestBlock(element, body) {
  let current = element;
  while (current && !blockTags.has(current.tagName)) current = current.parentElement;
  return current ?? body;
}

function* textNodes(document) {
  const walker = document.createTreeWalker(document.body, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement && !skippedTags.has(node.parentElement.tagName)) yield node;
  }
}

// Verarbeitet ein Dokument und liefert geänderte Blöcke, stehen gebliebene
// Formen und ob die Rücknahme den Ausgangstext wiederherstellt.
export function analyzeDocument(document, core, processorOptions) {
  const view = document.defaultView;
  // Der DomProcessor erwartet die Browser-Globals des gerade geprüften Fensters.
  if (globalThis.window !== view) {
    globalThis.window = view;
    globalThis.document = document;
    for (const key of windowGlobals) globalThis[key] = view[key];
  }
  const body = document.body;
  const snapshot = [...textNodes(document)].map((node) => ({node, data: node.data, parent: node.parentElement}));
  const attributes = [...body.querySelectorAll(attributeNames.map((name) => `[${name}]`).join(","))].flatMap((element) =>
    attributeNames.filter((name) => element.hasAttribute(name)).map((name) => ({element, name, value: element.getAttribute(name)}))
  );

  const processor = new core.DomProcessor(document, processorOptions);
  processor.start();
  processor.flush();

  const blocks = new Map();
  for (const {node, data, parent} of snapshot) {
    if (!node.isConnected || node.data !== data) blocks.set(closestBlock(parent, body), undefined);
  }
  const participles = [];
  for (const node of textNodes(document)) {
    if (markerHint.test(node.data)) blocks.set(closestBlock(node.parentElement, body), undefined);
    for (const match of node.data.matchAll(participlePattern)) {
      participles.push({form: match[0], kontext: node.data.slice(Math.max(0, match.index - 150), match.index + 150).replace(whitespace, " ")});
    }
  }
  for (const block of blocks.keys()) blocks.set(block, ownText(block));
  const changes = attributes
    .filter(({element, name, value}) => element.getAttribute(name) !== value)
    .map(({element, name, value}) => ({vorher: value, nachher: element.getAttribute(name), attribut: name}));

  processor.stop({restore: true});
  const restored = snapshot.every(({node, data}) => node.isConnected && node.data === data);
  const markers = [];
  for (const [block, after] of blocks) {
    const before = ownText(block);
    if (before !== after) changes.push(trimPair(before, after));
    for (const match of after.matchAll(markerPattern)) {
      markers.push({form: match[0], kontext: after.slice(Math.max(0, match.index - 150), match.index + 150)});
    }
  }
  return {changes, markers, participles, restored};
}

async function buildCore(workDir) {
  const {build} = await import("esbuild");
  const outfile = resolve(workDir, "sprachverstand-core.mjs");
  await build({
    stdin: {
      contents:
        "export {DomProcessor} from './src/core/dom-processor';export {defaultRules} from './src/rules';" +
        "export {isBuiltInTransformCandidate} from './src/rules/transform-candidate';" +
        "export {disabledRuleIdsForGroups} from './src/rules/catalog';export {defaultSettings} from './src/settings/defaults';",
      resolveDir: process.cwd(),
      loader: "ts"
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    logLevel: "warning"
  });
  return import(pathToFileURL(outfile).href);
}

async function analyzePackage(file, indexFile, core, processorOptions, createDom) {
  const data = readFileSync(file);
  const pages = {gesamt: 0, mitAenderung: 0, mitRest: 0, fehler: 0, ruecknahmeFehler: 0};
  const changes = new Map();
  const forms = new Map();
  const errors = [];
  const addForm = (art, {form, kontext}, domain) => {
    const key = `${art}\t${form}`;
    const entry = forms.get(key) ?? forms.set(key, {form, art, n: 0, domains: new Set(), beispiele: []}).get(key);
    entry.n += 1;
    entry.domains.add(domain);
    if (entry.beispiele.length < 3 && !entry.beispiele.includes(kontext)) entry.beispiele.push(kontext);
  };
  for (const line of readFileSync(indexFile, "latin1").split("\n")) {
    const [status, offset, length] = line.split("\t");
    if (status !== "ok") continue;
    pages.gesamt += 1;
    let dom;
    let url = "";
    try {
      const page = parseWarcResponse(gunzipSync(data.subarray(Number(offset), Number(offset) + Number(length))));
      if (!page) continue;
      url = page.url;
      dom = createDom(page.body, page.charset ? `text/html; charset=${page.charset}` : "text/html");
      if (!dom.window.document.body) continue;
      const result = analyzeDocument(dom.window.document, core, processorOptions);
      const domain = domainOf(url);
      if (result.changes.length > 0) pages.mitAenderung += 1;
      if (result.markers.length > 0) pages.mitRest += 1;
      if (!result.restored) {
        pages.ruecknahmeFehler += 1;
        if (errors.length < 50) errors.push({url, fehler: "Rücknahme stellt den Ausgangstext nicht wieder her"});
      }
      for (const change of result.changes) {
        const key = `${change.vorher}\u0000${change.nachher}`;
        const entry = changes.get(key) ?? changes.set(key, {...change, n: 0, domains: new Set(), url}).get(key);
        entry.n += 1;
        entry.domains.add(domain);
      }
      for (const marker of result.markers) addForm("marker", marker, domain);
      for (const participle of result.participles) addForm("partizip", participle, domain);
    } catch (error) {
      pages.fehler += 1;
      if (errors.length < 50) errors.push({url, fehler: String(error?.message ?? error).slice(0, 300)});
    } finally {
      dom?.window.close();
      // jsdom gibt ein geschlossenes Fenster erst frei, wenn die Ereignisschleife läuft.
      await immediate();
    }
  }
  const plain = (entry) => ({...entry, domainZahl: entry.domains.size, domains: [...entry.domains].slice(0, 5)});
  return {seiten: pages, aenderungen: [...changes.values()].map(plain), reste: [...forms.values()].map(plain), fehler: errors};
}

async function main() {
  const {values} = parseArgs({
    options: {packages: {type: "string"}, out: {type: "string"}, work: {type: "string"}, watch: {type: "boolean", default: false}}
  });
  if (!values.packages || !values.out || !values.work) {
    throw new Error("Aufruf: --packages <Ordner> --out <Ordner> --work <Ordner> [--watch]");
  }
  const packageDir = resolve(values.packages);
  const outDir = resolve(values.out);
  const workDir = resolve(values.work);
  mkdirSync(outDir, {recursive: true});
  mkdirSync(workDir, {recursive: true});

  const {JSDOM, VirtualConsole} = await import("jsdom");
  const virtualConsole = new VirtualConsole();
  const core = await buildCore(workDir);
  const stand = execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim();
  const processorOptions = {
    profile: "aggressive",
    disabledRuleIds: core.disabledRuleIdsForGroups(core.defaultSettings.enabledRuleGroupIds),
    protectedTerms: [],
    customReplacements: [],
    processQuotedText: core.defaultSettings.processQuotedText,
    processAccessibleAttributes: core.defaultSettings.processAccessibleAttributes,
    processSubtitles: core.defaultSettings.processSubtitles,
    rules: core.defaultRules,
    isTransformCandidate: core.isBuiltInTransformCandidate
  };

  for (;;) {
    const pending = readdirSync(packageDir)
      .filter((name) => name.endsWith(".idx.tsv"))
      .map((name) => name.slice(0, -".idx.tsv".length))
      .filter((name) => !existsSync(resolve(outDir, `${name}.json`)))
      .sort();
    for (const name of pending) {
      const started = Date.now();
      const copy = resolve(workDir, `${name}.warc.gz`);
      copyFileSync(resolve(packageDir, `${name}.warc.gz`), copy);
      const result = await analyzePackage(copy, resolve(packageDir, `${name}.idx.tsv`), core, processorOptions, (body, contentType) => new JSDOM(body, {contentType, pretendToBeVisual: true, virtualConsole}));
      rmSync(copy);
      writeFileSync(resolve(outDir, `${name}.json.part`), `${JSON.stringify({paket: name, regelstand: stand, ...result})}\n`);
      renameSync(resolve(outDir, `${name}.json.part`), resolve(outDir, `${name}.json`));
      const {gesamt, mitAenderung, mitRest, fehler, ruecknahmeFehler} = result.seiten;
      console.log(
        `${name}: ${gesamt} Seiten, ${mitAenderung} mit Änderung, ${mitRest} mit Rest, ${fehler} Fehler, ` +
          `${ruecknahmeFehler} Rücknahmefehler, ${result.aenderungen.length} Blöcke, ${result.reste.length} Formen, ` +
          `${((Date.now() - started) / 1000).toFixed(0)} s`
      );
    }
    const fetchState = resolve(packageDir, "STAND.json");
    const finished = existsSync(fetchState) && JSON.parse(readFileSync(fetchState, "utf8")).fertig === true;
    if (!values.watch || (finished && pending.length === 0)) break;
    if (pending.length === 0) await sleep(60_000);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
