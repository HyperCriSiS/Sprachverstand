import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const locales = JSON.parse(
  readFileSync("config/locales.json", "utf8")
) as Array<{ code: string }>;
const current = JSON.parse(
  readFileSync("store/release-notes/current.json", "utf8")
) as { version: string };
const releaseNotes = JSON.parse(
  readFileSync(`store/release-notes/${current.version}.json`, "utf8")
) as {
  version: string;
  locales: Record<string, { heading: string; notes: string }>;
};
const storeWorkflow = readFileSync(
  ".github/workflows/store-publish.yml",
  "utf8"
);
const releaseWorkflow = readFileSync(".github/workflows/release.yml", "utf8");
const amoScript = readFileSync("scripts/amo-api-v5.mjs", "utf8");
const amoGenerator = readFileSync("scripts/generate-store-metadata.mjs", "utf8");
const chromeScript = readFileSync("scripts/chrome-web-store-v2.mjs", "utf8");

const googleAuthSha = "7c6bc770dae815cd3e89ee6cdf493a5fab2cc093";

describe("Store-Release-Automatisierung", () => {
  it("hält nutzerorientierte Release-Notes für exakt alle 51 Store-Locales vor", () => {
    expect(locales).toHaveLength(51);
    expect(releaseNotes.version).toBe(current.version);
    expect(Object.keys(releaseNotes.locales).sort()).toEqual(
      locales.map((locale) => locale.code).sort()
    );

    for (const locale of locales) {
      expect(releaseNotes.locales[locale.code]?.heading.trim()).toBeTruthy();
      expect(releaseNotes.locales[locale.code]?.notes.trim()).toBeTruthy();
    }
  });

  it("startet Store-Einreichungen nie durch neue Git-Tags", () => {
    const trigger = storeWorkflow.slice(storeWorkflow.indexOf("on:"), storeWorkflow.indexOf("\npermissions:"));
    expect(trigger).toContain("workflow_dispatch:");
    expect(trigger).not.toContain("push:");
    expect(trigger).not.toContain("release:");
    expect(releaseWorkflow).toContain("push:");
    expect(releaseWorkflow).toContain("tags:");
    expect(storeWorkflow).toContain('default: "validate"');
  });

  it("trennt Validierung von explizit freigegebener Store-Einreichung", () => {
    expect(storeWorkflow).toContain("mode:");
    expect(storeWorkflow).toContain('"validate"');
    expect(storeWorkflow).toContain('"submit"');
    expect(storeWorkflow).toContain("environment: store-production");
    expect(storeWorkflow).toContain("refs/heads/main");
    expect(storeWorkflow).toContain("ref: main");
    expect(storeWorkflow).toContain("STORE-SUBMIT:${TAG}:${TARGET}");
    expect(storeWorkflow).toContain(
      "Keine explizite Store-Freigabe für genau diesen Tag und dieses Ziel."
    );
    expect(storeWorkflow).toContain(
      "Store-Einreichungen sind nur für stabile moderne Tags"
    );
  });

  it("hält AMO-Secrets im Environment und verwendet kurzlebige JWTs", () => {
    expect(storeWorkflow).toContain("secrets.AMO_API_KEY");
    expect(storeWorkflow).toContain("secrets.AMO_API_SECRET");
    expect(storeWorkflow).toContain("vars.AMO_ADDON_ID");
    expect(storeWorkflow).toContain("store/generated/amo-release-notes.json");
    expect(amoScript).toContain("exp: issuedAt + 60");
    expect(amoScript).toContain("randomUUID()");
    expect(amoScript).toContain('const header = { alg: "HS256", typ: "JWT" }');
    expect(amoScript).toContain('createHmac("sha256", secret)');
    expect(amoScript).toContain("kein Benutzerpasswort");
    expect(amoScript).toContain("lgtm[js/insufficient-password-hash]");
    expect(amoScript).toContain('Authorization", `JWT ${createJwt()}`');
    expect(amoScript).toContain('case "notes"');
  });

  it("trennt AMO-Listing-Texte von Release-Notes und schützt Listing-Updates extra", () => {
    expect(amoGenerator).toContain("amoListingLocalePairs");
    expect(amoGenerator).toContain("amoSourceLocales.size !== 29");
    expect(amoGenerator).toContain("amoListingLocalePairs.length !== 34");
    expect(amoGenerator).toContain('"amo-worklist.csv"');
    expect(amoScript).toContain('case "listing-status"');
    expect(amoScript).toContain('case "listing-update"');
    expect(amoScript).toContain("AMO_LISTING_APPROVAL");
    expect(amoScript).toContain("AMO-LISTING-UPDATE:${addonId}");
    expect(storeWorkflow).not.toContain("listing-update");
  });

  it("erzeugt AMO-Notes aus den releasegebundenen Daten des geprüften Source-ZIPs", () => {
    expect(storeWorkflow).toContain(
      'SOURCE_ZIP="artifacts/sprachverstand-${ASSET_LABEL}-source.zip"'
    );
    expect(storeWorkflow).toContain(
      'NOTES_PATH="store/release-notes/${VERSION}.json"'
    );
    expect(storeWorkflow).toContain(
      'unzip -p "$SOURCE_ZIP" "$NOTES_PATH"'
    );
    expect(storeWorkflow).toContain(
      'node scripts/store-release-notes.mjs --release-version "$VERSION"'
    );
  });

  it("bezieht für Google nur ein kurzlebiges OIDC/WIF-Access-Token", () => {
    expect(storeWorkflow).toContain("id-token: write");
    expect(storeWorkflow).toContain(
      `google-github-actions/auth@${googleAuthSha} # v3`
    );
    expect(storeWorkflow).toContain("create_credentials_file: false");
    expect(storeWorkflow).toContain("token_format: access_token");
    expect(storeWorkflow).toContain("access_token_lifetime: 900s");
    expect(storeWorkflow).toContain(
      "access_token_scopes: https://www.googleapis.com/auth/chromewebstore"
    );
    expect(storeWorkflow).not.toContain("credentials_json");
  });

  it("lädt beim Test der Chrome-Anmeldung nichts hoch", () => {
    const steps = storeWorkflow.slice(storeWorkflow.indexOf("\n  chrome:")).split("\n      - name: ");
    const step = (name: string) => steps.find((entry) => entry.startsWith(name)) ?? "";
    expect(step("Chrome-Anmeldung testen")).toContain("if: ${{ inputs.mode == 'chrome-status' }}");
    expect(step("Chrome-Anmeldung testen")).toContain("chrome-web-store-v2.mjs status");
    const writing = steps.filter((entry) => /v2\.mjs (?:upload|publish)/u.test(entry));
    expect(writing).toEqual([step("Chrome-Web-Store-Paket hochladen und einreichen")]);
    expect(writing[0]).toContain("if: ${{ inputs.mode == 'submit' }}");
  });

  it("prüft Release-Artefakte vor AMO- und Chrome-Uploads", () => {
    expect(
      storeWorkflow.match(/sha256sum -c SHA256SUMS\.txt/gu)?.length
    ).toBeGreaterThanOrEqual(3);
    expect(chromeScript).toContain("lastAsyncUploadState");
    expect(chromeScript).toContain('"SUCCEEDED"');
    expect(chromeScript).toContain(":cancelSubmission");
    expect(chromeScript).toContain(":setPublishedDeployPercentage");
  });

  it("hält Store-Arbeitsdateien aus öffentlichen GitHub-Releases heraus", () => {
    expect(releaseWorkflow).toContain("artifacts/public");
    expect(releaseWorkflow).toContain("artifacts/internal");
    expect(releaseWorkflow).toContain("artifacts/public/*");
    expect(releaseWorkflow).not.toContain("gh release upload \"$TAG\" artifacts/*");
    expect(releaseWorkflow).toContain("actions/upload-artifact@");
    expect(releaseWorkflow).toContain("amo-release-notes.json");
    expect(releaseWorkflow).toContain("chrome-dashboard.html");
    expect(releaseWorkflow).toContain("SHA256SUMS.txt");
  });
});
