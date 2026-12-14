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

// Pale Moon lässt sich nicht fernsteuern. Für die Bedienung von Popup und
// Einstellungsseite legt der Test deshalb eine zweite, nur im Testprofil
// vorhandene Erweiterung an. Sie läuft mit Browserrechten, bedient die
// Oberfläche wie ein Mensch (Klicks) und meldet jeden Schritt.
const driverId = "{5b9c4d1e-7a2f-4c3b-9e8d-1f2a3b4c5d6e}";
const driverManifest = `<?xml version="1.0" encoding="UTF-8"?>
<RDF xmlns="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:em="http://www.mozilla.org/2004/em-rdf#">
  <Description about="urn:mozilla:install-manifest">
    <em:id>${driverId}</em:id>
    <em:type>2</em:type>
    <em:name>Sprachverstand-Testtreiber</em:name>
    <em:version>1</em:version>
    <em:bootstrap>true</em:bootstrap>
    <em:targetApplication>
      <Description>
        <em:id>{8de7fcbb-c55c-4fbe-bfc5-fc555c87dbc4}</em:id>
        <em:minVersion>1.0</em:minVersion>
        <em:maxVersion>*</em:maxVersion>
      </Description>
    </em:targetApplication>
  </Description>
</RDF>`;
const driverScript = (port) => `
Components.utils.import("resource://gre/modules/Services.jsm");
function drive(win) {
  function report(data) {
    var request = new win.XMLHttpRequest();
    request.open("POST", "http://127.0.0.1:${port}/driver");
    request.send(JSON.stringify(data));
  }
  var sleep = function (ms) { return new win.Promise(function (resolve) { win.setTimeout(resolve, ms); }); };
  var diagnose = function () { return ""; };
  var until = async function (label, probe) {
    for (var attempt = 0; attempt < 120; attempt++) {
      var value;
      try { value = probe(); } catch (error) { value = undefined; }
      if (value) return value;
      await sleep(250);
    }
    var details;
    try { details = diagnose(); } catch (error) { details = String(error); }
    throw new Error("Zeitüberschreitung: " + label + " " + details);
  };
  (async function () {
    var fixtureTab = win.gBrowser.selectedTab;
    var fixture = win.gBrowser.selectedBrowser;
    var pageText = function () { return fixture.contentDocument.querySelector("#static-target").textContent; };
    var pageIs = function (text) { return function () { return pageText() === text; }; };
    await until("Seite korrigiert", pageIs("Nutzer"));
    report({step: "start"});

    // Ohne Fenstermanager (xvfb in der CI) hat das Fenster keinen Fokus und
    // das Panel schlösse sich sofort wieder.
    win.document.getElementById("sprachverstand-popup-panel").setAttribute("noautohide", "true");
    win.SprachverstandPaleMoonUI.togglePopup(win.document.getElementById("nav-bar"));
    var popup = win.document.getElementById("sprachverstand-popup-browser");
    var inPopup = function (selector) { return popup.contentDocument.querySelector(selector); };
    diagnose = function () {
      return JSON.stringify({panel: win.document.getElementById("sprachverstand-popup-panel").state,
        url: popup.contentDocument.location.href, ready: popup.contentDocument.readyState,
        enabled: inPopup("#enabled") && inPopup("#enabled").checked,
        count: inPopup("#count") && inPopup("#count").textContent});
    };
    await until("Popup zeigt Zähler", function () {
      return inPopup("#enabled").checked && /[1-9]/.test(inPopup("#count").textContent);
    });
    report({step: "popup", count: inPopup("#count").textContent.trim()});
    inPopup("#enabled").click();
    await until("Seite nach Abschalten im Popup unverändert", pageIs("Nutzer:innen"));
    report({step: "popup-aus"});
    inPopup("#enabled").click();
    await until("Seite nach Einschalten im Popup korrigiert", pageIs("Nutzer"));
    report({step: "popup-an"});
    win.SprachverstandPaleMoonUI.togglePopup(win.document.getElementById("nav-bar"));

    var optionsTab = win.gBrowser.addTab("chrome://sprachverstand/content/options/options.html");
    win.gBrowser.selectedTab = optionsTab;
    var options = win.gBrowser.getBrowserForTab(optionsTab);
    var inOptions = function (selector) { return options.contentDocument.querySelector(selector); };
    await until("Einstellungsseite geladen", function () { return inOptions("#enabled").checked; });
    inOptions("#enabled").click();
    inOptions("#save-settings").click();
    win.gBrowser.selectedTab = fixtureTab;
    await until("Seite nach Speichern der Einstellungen unverändert", pageIs("Nutzer:innen"));
    report({step: "optionen-aus"});
    report({step: "fertig"});
  })().catch(function (error) { report({error: String(error)}); });
}
function startup() {
  var timer = Components.classes["@mozilla.org/timer;1"].createInstance(Components.interfaces.nsITimer);
  timer.initWithCallback({notify: function () {
    var win = Services.wm.getMostRecentWindow("navigator:browser");
    if (!win || !win.gBrowser || !win.SprachverstandPaleMoonUI) return;
    timer.cancel();
    drive(win);
  }}, 500, Components.interfaces.nsITimer.TYPE_REPEATING_SLACK);
  this.timer = timer;
}
function shutdown() {}
function install() {}
function uninstall() {}
`;
const driverSteps = ["start", "popup", "popup-aus", "popup-an", "optionen-aus", "fertig"];

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// Startet Pale Moon mit einem frischen Profil und liefert den letzten
// gemeldeten Zustand: sobald er `expected` entspricht, sonst nach Ablauf.
// `settleMs` hält einen passenden Zustand so lange unter Beobachtung.
// Mit `driver` zählt statt des Seitenzustands die Schrittfolge des Testtreibers.
async function run(name, expected, { storedSettings, settleMs = 0, driver = false } = {}) {
  const reports = [];
  const driverReports = [];
  const server = http.createServer((request, response) => {
    if (request.method === "POST") {
      let body = "";
      request.on("data", (chunk) => { body += chunk; });
      request.on("end", () => {
        if (request.url === "/driver") driverReports.push(JSON.parse(body));
        else reports.push({ at: Date.now(), state: JSON.parse(body) });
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
  if (driver) {
    const driverDirectory = path.join(profile, "extensions", driverId);
    mkdirSync(driverDirectory);
    writeFileSync(path.join(driverDirectory, "install.rdf"), driverManifest);
    writeFileSync(path.join(driverDirectory, "bootstrap.js"), driverScript(server.address().port));
  }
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
      if (driver) {
        const step = driverReports.at(-1);
        if (step?.error || step?.step === "fertig") break;
        continue;
      }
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
  if (driver) {
    const steps = driverReports.map((entry) => entry.step ?? entry.error);
    // Die Testseite enthält drei Ersetzungen: Text, Attribut, nachgeladener Text.
    if (JSON.stringify(steps) !== JSON.stringify(driverSteps) || driverReports[1].count !== "3") {
      throw new Error(`${name}: erwartet ${JSON.stringify(driverSteps)}, gemeldet ${JSON.stringify(driverReports)}`);
    }
    console.log(`${name} erfolgreich: palemoon ${JSON.stringify(driverReports)}`);
    return;
  }
  const last = reports.at(-1)?.state;
  if (!matches(last) || Date.now() - matchingSince < settleMs) {
    throw new Error(`${name}: erwartet ${JSON.stringify(expected)}, gemeldet ${JSON.stringify(last)} (${reports.length} Meldungen)`);
  }
  console.log(`${name} erfolgreich: palemoon ${JSON.stringify(last)}`);
}

await run("Echter Pale-Moon-Test", corrected);
// Eine gespeicherte Abschaltung muss ankommen und fünf Sekunden lang halten.
await run("Abgeschaltete Erweiterung", untouched, { storedSettings: { enabled: false }, settleMs: 5_000 });
// Popup und Einstellungsseite bedienen: Zähler, Aus- und Einschalten im
// Popup, Abschalten und Speichern in den Einstellungen.
await run("Popup und Einstellungen", undefined, { driver: true });
