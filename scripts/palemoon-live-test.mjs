// Startet ein echtes Pale Moon mit der gebauten Erweiterung und prüft eine
// lokale Testseite. Pale Moon bietet keine WebDriver-Schnittstelle: Die
// Testseite meldet ihren eigenen Zustand an einen lokalen Server.
//
//   PALEMOON_BIN=/pfad/zu/palemoon node scripts/palemoon-live-test.mjs
//
// Unter Linux ohne Bildschirm mit xvfb-run starten.
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

const binary = process.env.PALEMOON_BIN ?? "palemoon";
const extensionDirectory = path.resolve("dist", "palemoon");
const extensionId = /<em:id>([^<]+)<\/em:id>/u.exec(
  readFileSync(path.join(extensionDirectory, "install.rdf"), "utf8")
)[1];

const reporter = `
  <script>
    (function () {
      function text(selector) {
        var element = document.querySelector(selector);
        return element ? element.textContent : null;
      }
      setInterval(function () {
        var request = new XMLHttpRequest();
        request.open("POST", "/report");
        request.send(JSON.stringify({
          staticText: text("#static-target"),
          protectedCode: text("#protected-code"),
          protectedInput: document.querySelector("#protected-input").value,
          accessibleLabel: document.querySelector("#accessible-target").getAttribute("aria-label"),
          dynamicText: text("#dynamic-target")
        }));
      }, 250);
    })();
  </script>
`;
const fixture = readFileSync(path.join("tests", "browser", "extension-smoke.html"), "utf8")
  .replace("</body>", `${reporter}</body>`);

const untouched = {
  staticText: "Nutzer:innen",
  protectedCode: "Nutzer:innen",
  protectedInput: "Nutzer:innen",
  accessibleLabel: "Nutzer:innen",
  dynamicText: "Nutzer:innen"
};
const corrected = { ...untouched, staticText: "Nutzer", accessibleLabel: "Nutzer", dynamicText: "Nutzer" };

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// Startet Pale Moon mit einem frischen Profil und liefert den letzten
// gemeldeten Zustand: sobald er `expected` entspricht, sonst nach Ablauf.
// `settleMs` hält einen passenden Zustand so lange unter Beobachtung.
async function run(name, expected, { storedSettings, settleMs = 0 } = {}) {
  const reports = [];
  const server = http.createServer((request, response) => {
    if (request.method === "POST") {
      let body = "";
      request.on("data", (chunk) => { body += chunk; });
      request.on("end", () => {
        reports.push({ at: Date.now(), state: JSON.parse(body) });
        response.end();
      });
      return;
    }
    response.setHeader("content-type", "text/html; charset=utf-8");
    response.end(fixture);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  const profile = mkdtempSync(path.join(tmpdir(), "sprachverstand-palemoon-"));
  mkdirSync(path.join(profile, "extensions"));
  // Eine Datei mit dem Namen der Erweiterungs-ID verweist auf den Build.
  writeFileSync(path.join(profile, "extensions", extensionId), extensionDirectory);
  const prefs = {
    "extensions.autoDisableScopes": 0,
    "extensions.enabledScopes": 15,
    "extensions.shownSelectionUI": true,
    "extensions.update.enabled": false,
    "app.update.enabled": false,
    "browser.shell.checkDefaultBrowser": false,
    "browser.startup.homepage_override.mstone": "ignore",
    "startup.homepage_welcome_url": "",
    "browser.sessionstore.resume_from_crash": false,
    ...(storedSettings
      ? { "extensions.sprachverstand.storage.local.settings": JSON.stringify(storedSettings) }
      : {})
  };
  writeFileSync(path.join(profile, "user.js"), Object.entries(prefs)
    .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`)
    .join("\n"));

  const browser = spawn(binary, ["-no-remote", "-profile", profile,
    `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
  let startError;
  browser.on("error", (error) => { startError = error; });

  const matches = (state) => JSON.stringify(state) === JSON.stringify(expected);
  const deadline = Date.now() + 90_000;
  let matchingSince;
  try {
    while (Date.now() < deadline && !startError) {
      await sleep(250);
      const last = reports.at(-1);
      if (!last || !matches(last.state)) {
        matchingSince = undefined;
        continue;
      }
      matchingSince ??= last.at;
      if (Date.now() - matchingSince >= settleMs) break;
    }
  } finally {
    browser.kill();
    server.close();
    await sleep(1_000);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }

  if (startError) throw new Error(`Pale Moon konnte nicht gestartet werden: ${startError.message}`);
  const last = reports.at(-1)?.state;
  if (!matches(last) || Date.now() - matchingSince < settleMs) {
    throw new Error(`${name}: erwartet ${JSON.stringify(expected)}, gemeldet ${JSON.stringify(last)} (${reports.length} Meldungen)`);
  }
  console.log(`${name} erfolgreich: palemoon ${JSON.stringify(last)}`);
}

await run("Echter Pale-Moon-Test", corrected);
// Eine gespeicherte Abschaltung muss ankommen und fünf Sekunden lang halten.
await run("Abgeschaltete Erweiterung", untouched, { storedSettings: { enabled: false }, settleMs: 5_000 });
