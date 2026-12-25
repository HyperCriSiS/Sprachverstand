import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

describe("getrennte Firefox- und Chrome-Storetexte", () => {
  beforeAll(() => {
    execFileSync(process.execPath, ["scripts/generate-store-metadata.mjs"]);
  });

  it("exportiert alle Firefox-Beschreibungen vollständig, nur Deutsch mit kurzer Tag-Zeile", () => {
    const source = readJson("store/amo-listings/de.json");
    const exported = readJson("store/generated/amo-metadata.json");
    expect(exported.description.de).toBe(source.description);
    expect(exported.summary.de).toBe(source.summary);
    const descriptions = Object.values(exported.description) as string[];
    expect(descriptions).toHaveLength(34);
    expect(descriptions.filter((description) => description.includes("Tags:"))).toEqual([source.description]);
    expect(source.description.split("Tags: ")[1].split(", ")).toHaveLength(5);
    for (const description of descriptions) {
      // Ohne Backslash liest der Store die Sternchen als Markdown.
      expect(description).toContain("mit unseren Schüler\\*innen → mit unseren Schülern");
      expect(description).toContain("https://addons.thunderbird.net/thunderbird/addon/sprachverstand/");
    }
  });

  it("nutzt den Namenszusatz nur im Firefox-Store und in allen Sprachen gleich", () => {
    const names = Object.values(readJson("store/generated/amo-metadata.json").name);
    expect(names).toHaveLength(34);
    expect(new Set(names)).toEqual(new Set(["Sprachverstand - Ohne Gender"]));
    expect(readFileSync("store/generated/chrome-dashboard.csv", "utf8")).not.toContain("Ohne Gender");
  });

  it("hält alle 51 Chrome-Beschreibungen frei vom Firefox-Keywordblock", () => {
    const locales = readJson("config/locales.json") as Array<{ code: string }>;
    expect(locales).toHaveLength(51);
    for (const { code } of locales) {
      const listing = readJson(`store/listings/${code}.json`);
      expect(listing.description.split("\n\n")[0].length).toBeGreaterThan(20);
      expect(listing.description).not.toContain("Tags:");
      expect(listing.description).toContain("Nutzer:innen");
      expect(listing.description).toContain("Mitarbeiter*innen");
    }
    const chrome = readJson("store/listings/de.json").description;
    for (const keyword of ["Gendersternchen", "Gender-Doppelpunkt", "Binnen-I", "Gender Gap"]) {
      expect(chrome).toContain(keyword);
    }
    expect(readFileSync("store/generated/chrome-dashboard.csv", "utf8")).not.toContain("Tags:");
  });
});
