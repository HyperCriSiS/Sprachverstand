// Lädt das gebaute Outlook-Add-in in einen echten Browser und bedient es.
// Outlook selbst lässt sich in der CI nicht starten: Es braucht ein
// Microsoft-Konto mit Postfach. Die Seiten des Add-ins sind aber gewöhnliche
// Webseiten. Der Test liefert sie lokal aus und ersetzt nur Office.js durch
// einen Nachbau mit einer Testnachricht. Alles andere ist der echte Build.
//
//   node scripts/outlook-live-test.mjs --browser chromium|firefox
//
// Umgebungsvariablen wie in live-browser-smoke.mjs: CHROMEWEBDRIVER,
// CHROMIUM_BIN, GECKOWEBDRIVER, FIREFOX_BIN, WEBDRIVER_PORT.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const browser = process.argv[process.argv.indexOf("--browser") + 1];
if (browser !== "chromium" && browser !== "firefox") {
  throw new Error("--browser muss chromium oder firefox sein.");
}
const root = path.resolve("dist", "outlook");
const driverPort = Number(process.env.WEBDRIVER_PORT ?? (browser === "chromium" ? 9515 : 4444));
const driverUrl = `http://127.0.0.1:${driverPort}`;

function executable(environmentName, name) {
  const configured = process.env[environmentName];
  if (!configured) return name;
  return statSync(configured).isFile() ? configured : path.join(configured, name);
}

// Nachbau von Office.js. `fall` wählt die Lage: "anzeige" (Outlook ersetzt
// die angezeigte Nachricht), "lesefenster" (neue Outlook-App, ersetzt nicht),
// "antwort" und "antwort-aus" (Antwort öffnen, mit und ohne Option).
function fakeOffice(fall) {
  const original = "<html><body><p>Die Nutzer:innen und Mitarbeiter*innen lesen.</p></body></html>";
  const answer = (callback, value) => setTimeout(() => callback && callback({status: "succeeded", value}), 0);
  const state = window.__office = {displayed: [], handlers: {}, errors: []};
  window.addEventListener("error", event => state.errors.push(String(event.message)));
  window.addEventListener("unhandledrejection", event => state.errors.push(String(event.reason)));
  const consoleError = console.error;
  console.error = (...values) => {
    state.errors.push(values.map(String).join(" "));
    consoleError.apply(console, values);
  };
  const roaming = new Map(fall === "antwort" ? [["sync:thunderbird.correct-replies-on-open", "true"]] : []);
  const dialogChild = window.parent !== window;
  let draft = original;
  const item = fall.startsWith("antwort") ? {
    body: {
      getTypeAsync: callback => answer(callback, "html"),
      getAsync: (_type, _options, callback) => answer(callback, draft),
      setAsync: (data, _options, callback) => {
        state.bodySet = draft = data;
        answer(callback);
      }
    },
    getComposeTypeAsync: callback => answer(callback, {composeType: "reply", coercionType: "html"}),
    notificationMessages: {replaceAsync: (_key, details, callback) => {
      state.notification = details.message;
      answer(callback);
    }}
  } : {
    itemId: "1",
    itemType: "message",
    attachments: [],
    body: {
      getTypeAsync: callback => answer(callback, "html"),
      getAsync: (_type, _options, callback) => answer(callback, original)
    },
    ...(fall === "anzeige" ? {display: {body: {setAsync: (data, _options, callback) => {
      state.displayed.push(data);
      answer(callback);
    }}}} : {})
  };
  window.Office = {
    onReady: () => Promise.resolve({}),
    MailboxEnums: {},
    actions: {associate: (name, handler) => {
      state.handlers[name] = handler;
    }},
    context: {
      displayLanguage: "de",
      requirements: {isSetSupported: () => true},
      roamingSettings: {
        get: name => roaming.get(name),
        set: (name, value) => roaming.set(name, value),
        remove: name => roaming.delete(name),
        saveAsync: callback => answer(callback)
      },
      mailbox: dialogChild ? undefined : {item, addHandlerAsync: (_type, _handler, callback) => answer(callback)},
      // Der Dialog ist wie in Outlook im Web ein iframe; Nachrichten gehen
      // als Aufrufe zwischen den beiden Fenstern hin und her.
      ui: dialogChild ? {
        addHandlerAsync: (_type, handler, callback) => {
          window.__fromParent = message => handler({message});
          answer(callback);
        },
        messageParent: message => window.parent.__fromChild(message)
      } : {
        displayDialogAsync: (url, _options, callback) => {
          const listeners = {};
          const frame = document.createElement("iframe");
          frame.id = "sv-dialog";
          frame.src = url;
          document.body.append(frame);
          window.__fromChild = message => listeners.dialogMessageReceived?.({message});
          answer(callback, {
            addEventHandler: (type, handler) => {
              listeners[type] = handler;
            },
            messageChild: message => frame.contentWindow.__fromParent(message),
            close: () => frame.remove()
          });
        }
      }
    }
  };
}

const contentTypes = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png"};
const officeScript = /<script src="https:\/\/appsforoffice\.microsoft\.com\/[^"]+"><\/script>/u;
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  const file = path.join(root, decodeURIComponent(url.pathname));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    response.statusCode = 404;
    response.end();
    return;
  }
  response.setHeader("content-type", contentTypes[path.extname(file)] ?? "application/octet-stream");
  if (!file.endsWith(".html")) {
    response.end(readFileSync(file));
    return;
  }
  const html = readFileSync(file, "utf8");
  if (!officeScript.test(html)) throw new Error(`${url.pathname} lädt Office.js nicht wie erwartet.`);
  response.end(html.replace(officeScript,
    `<script>(${fakeOffice})(${JSON.stringify(url.searchParams.get("fall") ?? "")});</script>`));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
async function webdriver(method, pathname, body) {
  const response = await fetch(`${driverUrl}${pathname}`, {method,
    headers: body === undefined ? undefined : {"content-type": "application/json"},
    body: body === undefined ? undefined : JSON.stringify(body)});
  const payload = await response.json();
  if (!response.ok || payload?.value?.error) {
    throw new Error(`WebDriver ${method} ${pathname} fehlgeschlagen: ${JSON.stringify(payload)}`);
  }
  return payload.value;
}

const driver = spawn(
  browser === "chromium" ? executable("CHROMEWEBDRIVER", "chromedriver") : executable("GECKOWEBDRIVER", "geckodriver"),
  browser === "chromium" ? [`--port=${driverPort}`] : ["--host", "127.0.0.1", "--port", String(driverPort)],
  {stdio: "ignore"});
let driverError;
driver.on("error", error => {
  driverError = error;
});

let session;
try {
  for (let attempt = 0; ; attempt++) {
    if (driverError) throw new Error(`WebDriver konnte nicht gestartet werden: ${driverError.message}`);
    if (await fetch(`${driverUrl}/status`).then(response => response.ok, () => false)) break;
    if (attempt === 150) throw new Error("WebDriver wurde nicht rechtzeitig bereit.");
    await sleep(100);
  }
  session = (await webdriver("POST", "/session", {capabilities: {alwaysMatch: browser === "chromium"
    ? {browserName: "chrome", "goog:chromeOptions": {
      ...(process.env.CHROMIUM_BIN ? {binary: process.env.CHROMIUM_BIN} : {}),
      args: ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run"]}}
    : {browserName: "firefox", "moz:firefoxOptions": {
      ...(process.env.FIREFOX_BIN ? {binary: process.env.FIREFOX_BIN} : {}), args: ["-headless"]}}}})).sessionId;

  const run = script => webdriver("POST", `/session/${session}/execute/sync`, {script, args: []});
  const open = page => webdriver("POST", `/session/${session}/url`, {url: `${base}/${page}`});
  async function until(label, script) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await run(script).catch(() => false)) return;
      await sleep(100);
    }
    const state = await run("return JSON.stringify(window.__office || null)").catch(String);
    throw new Error(`Zeitüberschreitung: ${label}. Zustand: ${String(state).slice(0, 1500)}`);
  }
  async function noErrors(label) {
    const errors = await run("return window.__office.errors");
    if (errors.length) throw new Error(`${label}: Konsolenfehler ${JSON.stringify(errors)}`);
    console.log(`${label} erfolgreich: ${browser}`);
  }
  const corrected = `"Die Nutzer und Mitarbeiter lesen."`;
  const lastDisplayed = "window.__office.displayed[window.__office.displayed.length - 1]";
  const count = `document.querySelector("#count").textContent.trim() === "2"`;

  // 1. Outlook ersetzt die angezeigte Nachricht; der Schalter stellt sie wieder her.
  await open("popup/popup.html?fall=anzeige");
  await until("Anzeige korrigiert", `return ${lastDisplayed}.includes(${corrected}) && ${count} &&
    document.querySelector("#enabled").checked && document.querySelector(".outlook-read").hidden`);
  await run(`document.querySelector("#enabled").click()`);
  await until("Anzeige nach Abschalten im Original", `return ${lastDisplayed}.includes("Nutzer:innen")`);
  await run(`document.querySelector("#enabled").click()`);
  await until("Anzeige nach Einschalten korrigiert", `return ${lastDisplayed}.includes(${corrected})`);
  await noErrors("Seitenbereich mit ersetzter Anzeige");

  // 2. Neue Outlook-App: keine ersetzte Anzeige, dafür das Lesefenster.
  await open("popup/popup.html?fall=lesefenster");
  await until("Button Korrigiert lesen sichtbar", `return !document.querySelector(".outlook-read").hidden && ${count}`);
  await run(`document.querySelector(".outlook-read").click()`);
  await until("Lesefenster zeigt die korrigierte Nachricht", `
    const dialog = document.querySelector("#sv-dialog").contentDocument;
    const shown = dialog.querySelector("iframe").srcdoc;
    return shown.includes(${corrected}) && !shown.includes("Nutzer:innen") &&
      dialog.querySelector("h1").textContent.includes("korrigierte Nachricht") &&
      document.querySelector(".outlook-read-status").textContent === "" &&
      document.querySelector("#sv-dialog").contentWindow.__office.errors.length === 0`);
  await noErrors("Lesefenster");

  // 3. Antwort öffnen: mit Option korrigiert samt Hinweis, ohne Option unberührt.
  const fire = `window.__office.handlers.onNewMessageComposeHandler({completed() { window.__office.completed = true; }})`;
  await open("launchevent.html?fall=antwort");
  await until("Ereignis angemeldet", "return Boolean(window.__office.handlers.onNewMessageComposeHandler)");
  await run(fire);
  await until("Antwort korrigiert", `return window.__office.completed && window.__office.bodySet.includes(${corrected}) &&
    window.__office.notification === "Sprachverstand: 2 Korrekturen im Verlauf."`);
  await noErrors("Antwort beim Öffnen korrigiert");

  await open("launchevent.html?fall=antwort-aus");
  await until("Ereignis angemeldet", "return Boolean(window.__office.handlers.onNewMessageComposeHandler)");
  await run(fire);
  await until("Antwort ohne Option unberührt", `return window.__office.completed &&
    window.__office.bodySet === undefined && window.__office.notification === undefined`);
  await noErrors("Antwort ohne Option");
} finally {
  if (session) await webdriver("DELETE", `/session/${session}`).catch(() => undefined);
  driver.kill();
  server.close();
}
