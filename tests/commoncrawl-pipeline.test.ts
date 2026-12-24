import { describe, expect, it } from "vitest";
import { analyzeDocument, domainOf, parseWarcResponse, trimPair } from "../scripts/commoncrawl-analyze.mjs";
import { parsePlanLine, splitPackages } from "../scripts/commoncrawl-fetch.mjs";
import { domainKey, parseIndexLine, rankDomain } from "../scripts/commoncrawl-select.mjs";
import { DomProcessor } from "../src/core/dom-processor";
import { defaultRules } from "../src/rules";

function indexLine(urlkey: string, fields: Record<string, string>): string {
  return `${urlkey} 20261203223753 ${JSON.stringify({
    url: "https://www.example.de/",
    "mime-detected": "text/html",
    status: "200",
    digest: "AAAA",
    length: "1200",
    offset: "34",
    filename: "crawl-data/CC-MAIN-2026-51/segments/1.2/warc/a.warc.gz",
    languages: "deu,eng",
    ...fields
  })}`;
}

describe("Common Crawl: Auswahl aus dem Index", () => {
  it("fasst alle Hosts einer Domain unter den ersten zwei Stufen zusammen", () => {
    expect(domainKey("de,example)/")).toBe("de,example");
    expect(domainKey("de,example,www)/pfad?x=1")).toBe("de,example");
    expect(domainKey("de,example,shop:8443)/")).toBe("de,example");
  });

  it("nimmt nur deutschsprachige HTML-Seiten mit Status 200 unter .de", () => {
    expect(parseIndexLine(indexLine("de,example,www)/", {}))).toEqual({
      domain: "de,example",
      digest: "AAAA",
      filename: "crawl-data/CC-MAIN-2026-51/segments/1.2/warc/a.warc.gz",
      offset: 34,
      length: 1200
    });
    expect(parseIndexLine(indexLine("deals,example)/", {}))).toEqual({skip: "nichtDe"});
    expect(parseIndexLine(indexLine("de,example)/", {status: "301"}))).toEqual({skip: "status"});
    expect(parseIndexLine(indexLine("de,example)/", {"mime-detected": "application/pdf"}))).toEqual({skip: "mime"});
    expect(parseIndexLine(indexLine("de,example)/", {languages: "eng,deu"}))).toEqual({skip: "sprache"});
    expect(parseIndexLine(indexLine("de,example)/", {filename: "crawl-data/x/robotstxt/a.warc.gz"}))).toEqual({
      skip: "keinWarc"
    });
    expect(parseIndexLine("de,example)/ 20261203223753 {kaputt")).toEqual({skip: "defekt"});
  });

  it("ordnet die Seiten einer Domain nach Inhalts-Hash und zählt gleichen Inhalt einmal", () => {
    const ranked = rankDomain([{digest: "C"}, {digest: "A"}, {digest: "C"}, {digest: "B"}]);
    expect(ranked.map((record) => record.digest)).toEqual(["A", "B", "C"]);
  });
});

describe("Common Crawl: Abruf in Paketen", () => {
  it("bildet aus derselben Rundendatei immer dieselben Pakete", () => {
    const lines = ["a.warc.gz\t0\t600", "b.warc.gz\t10\t500", "c.warc.gz\t20\t300", "d.warc.gz\t30\t100"];
    expect(splitPackages(lines, 1000)).toEqual([
      {from: 0, to: 2, bytes: 1100},
      {from: 2, to: 4, bytes: 400}
    ]);
    expect(parsePlanLine(lines[1] ?? "")).toEqual({filename: "b.warc.gz", offset: 10, length: 500});
  });
});

describe("Common Crawl: Auswertung der Seiten", () => {
  it("liest Adresse, Zeichensatz und HTML aus einem WARC-Datensatz", () => {
    const html = "<p>Text</p>";
    const http = `HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=ISO-8859-1\r\n\r\n${html}`;
    const record = Buffer.from(
      `WARC/1.0\r\nWARC-Type: response\r\nWARC-Target-URI: https://www.example.de/seite\r\nContent-Length: ${http.length}\r\n\r\n${http}\r\n\r\n`,
      "latin1"
    );
    const page = parseWarcResponse(record);
    expect(page?.url).toBe("https://www.example.de/seite");
    expect(page?.charset).toBe("ISO-8859-1");
    expect(page?.body.toString("latin1")).toBe(html);
    expect(parseWarcResponse(Buffer.from("WARC/1.0\r\nWARC-Type: request\r\n\r\n"))).toBeUndefined();
    expect(domainOf("https://www.example.de/seite")).toBe("example.de");
    expect(domainOf("keine Adresse")).toBe("");
  });

  it("kürzt lange Textpaare auf die geänderte Stelle mit gleicher Umgebung", () => {
    expect(trimPair("kurz vorher", "kurz nachher")).toEqual({vorher: "kurz vorher", nachher: "kurz nachher"});
    const before = `${"a".repeat(1000)} Nutzer:innen ${"b".repeat(1000)}`;
    const after = `${"a".repeat(1000)} Nutzer ${"b".repeat(1000)}`;
    const pair = trimPair(before, after);
    expect(pair.gekuerzt).toBe(true);
    // 200 Zeichen Umgebung vor und nach der geänderten Stelle ":innen".
    expect(pair.vorher).toBe(`${"a".repeat(193)} Nutzer:innen ${"b".repeat(199)}`);
    expect(pair.nachher).toBe(`${"a".repeat(193)} Nutzer ${"b".repeat(199)}`);
  });

  it("meldet geänderte Blöcke, stehen gebliebene Formen und eine saubere Rücknahme", () => {
    document.body.innerHTML = [
      "<p>Liebe Kolleg<b>*</b>innen,<br>alle Nutzer:innen sind eingeladen.</p>",
      '<img alt="Zwei Mitarbeiter:innen im Büro">',
      "<pre>Autor*innen</pre>",
      "<p>Hier spricht man die Zufußgehenden an.</p>"
    ].join("");
    const original = document.body.innerHTML;
    const result = analyzeDocument(document, {DomProcessor}, {rules: defaultRules, profile: "aggressive"});
    expect(result.changes).toContainEqual({
      vorher: "Liebe Kolleg*innen, alle Nutzer:innen sind eingeladen.",
      nachher: "Liebe Kollegen, alle Nutzer sind eingeladen."
    });
    expect(result.changes).toContainEqual({
      vorher: "Zwei Mitarbeiter:innen im Büro",
      nachher: "Zwei Mitarbeiter im Büro",
      attribut: "alt"
    });
    expect(result.markers.map((marker) => marker.form)).toEqual(["Autor*innen"]);
    expect(result.participles.map((participle) => participle.form)).toEqual(["Zufußgehenden"]);
    expect(result.restored).toBe(true);
    expect(document.body.innerHTML).toBe(original);
  });
});
