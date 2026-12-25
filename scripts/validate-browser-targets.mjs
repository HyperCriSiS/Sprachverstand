import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const projectRoot = process.cwd();
const chromiumTargets = ["chromium"];
const geckoTargets = ["firefox"];
const allTargets = [...chromiumTargets, ...geckoTargets];
const supportedFamilies = new Set(["all", "chromium", "gecko"]);
const familyArgumentIndex = process.argv.indexOf("--family");
const selectedFamily =
  familyArgumentIndex >= 0 ? process.argv[familyArgumentIndex + 1] : "all";

if (!supportedFamilies.has(selectedFamily)) {
  throw new Error(
    `Unbekannte Browserfamilie: ${selectedFamily ?? "(fehlt)"}. Erwartet: all, chromium oder gecko.`
  );
}

const selectedTargets =
  selectedFamily === "chromium"
    ? chromiumTargets
    : selectedFamily === "gecko"
      ? geckoTargets
      : allTargets;
const packageJson = JSON.parse(
  await readFile(path.join(projectRoot, "package.json"), "utf8")
);
const compatibilityBrowsers = JSON.parse(
  await readFile(
    path.join(projectRoot, "config", "browser-compatibility.json"),
    "utf8"
  )
);

const requiredFiles = [
  "background.js",
  "content.js",
  "i18n-bootstrap.js",
  "popup/popup.html",
  "popup/popup.css",
  "popup/popup.js",
  "options/options.html",
  "options/options.css",
  "options/options.js",
  "icons/icon32.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "_locales/de/messages.json",
  "_locales/en/messages.json",
  "legal/LICENSE.txt",
  "legal/TRADEMARKS.md",
  "legal/NOTICE.txt"
];

async function fileExists(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function validateCommonManifest(target, manifest) {
  assert(manifest.manifest_version === 3, `${target}: Manifest V3 erwartet.`);
  assert(manifest.version === packageJson.version, `${target}: Versionsabweichung.`);
  assert(
    ["__MSG_extensionName__", "Sprachverstand - Ohne Gender"].includes(manifest.name),
    `${target}: unerwarteter Name.`
  );
  assert(
    manifest.description === "__MSG_extensionDescription__",
    `${target}: lokalisierte Beschreibung fehlt.`
  );
  assert(manifest.default_locale === "de", `${target}: default_locale muss de sein.`);
  assert(
    JSON.stringify(manifest.permissions) === JSON.stringify(["storage"]),
    `${target}: unerwartete Berechtigungen.`
  );
  assert(
    manifest.content_scripts?.length === 1 &&
      JSON.stringify(manifest.content_scripts[0].matches) === JSON.stringify(["<all_urls>"]),
    `${target}: der Seitenzugriff muss genau über das bestehende Content-Script erfolgen.`
  );
  assert(
    manifest.action?.default_popup === "popup/popup.html",
    `${target}: Popup-Einstieg fehlt.`
  );
  assert(
    manifest.options_ui?.page === "options/options.html",
    `${target}: Einstellungsseite fehlt.`
  );
}

function validateChromiumManifest(target, manifest) {
  assert(
    manifest.background?.service_worker === "background.js",
    `${target}: Manifest-V3-Service-Worker fehlt.`
  );
  assert(
    !("browser_specific_settings" in manifest),
    `${target}: Firefox-spezifische Einstellungen dürfen nicht enthalten sein.`
  );
  // Der Hintergrund antwortet über den Promise-Rückgabewert des
  // onMessage-Listeners; Chrome unterstützt das erst ab Version 148.
  assert(
    manifest.minimum_chrome_version === "148",
    `${target}: minimum_chrome_version 148 erwartet.`
  );
}

function validateGeckoManifest(target, manifest) {
  assert(
    Array.isArray(manifest.background?.scripts) &&
      manifest.background.scripts.includes("background.js"),
    `${target}: Gecko-Hintergrundskript fehlt.`
  );
  assert(
    "browser_specific_settings" in manifest,
    `${target}: Gecko-spezifische Einstellungen fehlen.`
  );
}

async function getExtensionApiNamespaces() {
  const apiPath = path.join(projectRoot, "src", "browser", "api.ts");
  const sourceText = await readFile(apiPath, "utf8");
  const interfaceMarker = "export interface ExtensionApi";
  const interfaceStart = sourceText.indexOf(interfaceMarker);

  assert(interfaceStart >= 0, "ExtensionApi-Schnittstelle für den Orion-Vertrag fehlt.");

  const openBrace = sourceText.indexOf("{", interfaceStart);
  assert(openBrace >= 0, "ExtensionApi-Schnittstelle ist nicht lesbar.");

  let depth = 0;
  let closeBrace = -1;
  for (let index = openBrace; index < sourceText.length; index += 1) {
    if (sourceText[index] === "{") {
      depth += 1;
    } else if (sourceText[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        closeBrace = index;
        break;
      }
    }
  }

  assert(closeBrace >= 0, "ExtensionApi-Schnittstelle ist nicht abgeschlossen.");

  const interfaceBody = sourceText.slice(openBrace + 1, closeBrace);
  const namespaces = [];
  let bodyDepth = 0;

  for (const line of interfaceBody.split("\n")) {
    if (bodyDepth === 0) {
      const match = line.match(/^\s*readonly\s+([A-Za-z_$][\w$]*)\??\s*:/);
      if (match) {
        namespaces.push(match[1]);
      }
    }

    for (const character of line) {
      if (character === "{") {
        bodyDepth += 1;
      } else if (character === "}") {
        bodyDepth -= 1;
      }
    }
  }

  return namespaces.sort();
}

const manifests = new Map();

for (const target of selectedTargets) {
  const outputDirectory = path.join(projectRoot, "dist", target);
  const manifestPath = path.join(outputDirectory, "manifest.json");
  assert(await fileExists(manifestPath), `${target}: dist/${target}/manifest.json fehlt.`);

  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifests.set(target, manifest);
  validateCommonManifest(target, manifest);

  for (const relativePath of requiredFiles) {
    assert(
      await fileExists(path.join(outputDirectory, relativePath)),
      `${target}: ${relativePath} fehlt im Build.`
    );
  }
}

if (selectedFamily !== "gecko") {
  for (const target of chromiumTargets) {
    validateChromiumManifest(target, manifests.get(target));
  }
}

if (selectedFamily !== "chromium") {
  validateGeckoManifest("firefox", manifests.get("firefox"));
}

const extensionApiNamespaces = await getExtensionApiNamespaces();

const selectedCompatibilityBrowsers = compatibilityBrowsers.filter(
  (browser) =>
    selectedFamily === "all" ||
    browser.family === selectedFamily
);

for (const browser of selectedCompatibilityBrowsers) {
  assert(
    browser && typeof browser.name === "string" && browser.name.length > 0,
    "Kompatibilitätsbrowser ohne gültigen Namen gefunden."
  );
  assert(
    ["chromium", "gecko", "webextension"].includes(browser.family),
    `${browser.name}: unbekannte Browserfamilie ${browser.family}.`
  );
  assert(
    browser.target === "chromium" || browser.target === "firefox",
    `${browser.name}: nur chromium oder firefox sind als gemeinsamer Basis-Build zulässig.`
  );

  const manifest = manifests.get(browser.target);
  assert(manifest, `${browser.name}: Basis-Build ${browser.target} fehlt.`);
  validateCommonManifest(browser.name, manifest);

  if (browser.family === "chromium") {
    assert(
      browser.target === "chromium",
      `${browser.name}: Chromium-Browser muss den Chromium-Build verwenden.`
    );
    validateChromiumManifest(browser.name, manifest);
    continue;
  }

  if (browser.family === "gecko") {
    assert(
      browser.target === "firefox",
      `${browser.name}: Gecko-Browser muss den Firefox-Build verwenden.`
    );
    validateGeckoManifest(browser.name, manifest);
    continue;
  }

  assert(
    browser.name === "Orion" && browser.target === "chromium",
    `${browser.name}: unbekannter WebExtension-Sonderfall.`
  );
  assert(
    browser.support === "experimental",
    "Orion muss wegen der unvollständigen WebExtension-Implementierung als experimentell markiert bleiben."
  );
  assert(
    JSON.stringify([...browser.reviewedApiNamespaces].sort()) ===
      JSON.stringify(extensionApiNamespaces),
    `Orion: Die verwendete WebExtension-API-Oberfläche hat sich geändert (${extensionApiNamespaces.join(", ")}). Kompatibilität erneut prüfen.`
  );
  assert(
    Array.isArray(browser.knownPartialApis) &&
      browser.knownPartialApis.includes("storage.sync"),
    "Orion: die bekannte Einschränkung bei storage.sync muss dokumentiert bleiben."
  );
  validateChromiumManifest(browser.name, manifest);
}

const browserNachFamilie = Object.groupBy(
  compatibilityBrowsers,
  (browser) => browser.family
);

if (selectedFamily !== "gecko") {
  console.log("Chromium-Basisbuild geprüft: ein gemeinsames Paket für Chromium, Microsoft Edge und Opera.");
  console.log(
    `Chromium-Kompatibilität geprüft: ${browserNachFamilie.chromium.map((browser) => browser.name).join(", ")}.`
  );
}

if (selectedFamily !== "chromium") {
  console.log("Gecko-Ziel geprüft: Firefox.");
  console.log(
    `Gecko-Kompatibilität geprüft: ${browserNachFamilie.gecko.map((browser) => browser.name).join(", ")}.`
  );
}

if (selectedFamily === "all") {
  console.log(
    `WebExtension-Sonderfälle geprüft: ${browserNachFamilie.webextension.map((browser) => `${browser.name} (${browser.support})`).join(", ")}.`
  );
}
