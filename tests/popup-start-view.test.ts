import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, normalizeSettings } from "../src/settings/defaults";
import { loadSettings, startNewInstallationWithCorrections } from "../src/settings/storage";

function stubStorage(local: Record<string, unknown>, sync: Record<string, unknown> = {}) {
  const area = (values: Record<string, unknown>) => ({
    get: async () => ({ ...values }),
    set: async (items: Record<string, unknown>) => void Object.assign(values, items)
  });
  vi.stubGlobal("browser", { storage: { local: area(local), sync: area(sync) } });
}

afterEach(() => vi.unstubAllGlobals());

describe("Popup-Startansicht", () => {
  it("startet nur bei Neuinstallationen mit den Änderungen", async () => {
    stubStorage({});
    await startNewInstallationWithCorrections();
    expect(await loadSettings()).toEqual({ ...defaultSettings, popupStartView: "corrections" });

    stubStorage({ settings: { ...defaultSettings, enabled: false } });
    await startNewInstallationWithCorrections();
    expect(await loadSettings()).toEqual({ ...defaultSettings, enabled: false });
  });

  it("verkraftet einen fehlschlagenden Speicher bei der Installation", async () => {
    const fail = async () => { throw new Error("Speicher gesperrt"); };
    vi.stubGlobal("browser", { storage: { local: { get: fail, set: fail } } });
    await expect(startNewInstallationWithCorrections()).resolves.toBeUndefined();
  });

  it("übernimmt auf einem neuen Gerät weiter den Sync-Stand", async () => {
    stubStorage({}, { "sync.selection": ["protected-terms"], "sync.protected-terms": ["Lehrer:innen"] });
    await startNewInstallationWithCorrections();
    const settings = await loadSettings();
    expect(settings.protectedTerms).toEqual(["Lehrer:innen"]);
    expect(settings.popupStartView).toBe("corrections");
  });

  it("startet standardmäßig mit den Optionen und verwirft unbekannte Werte", () => {
    expect(defaultSettings.popupStartView).toBe("options");
    expect(normalizeSettings({ popupStartView: "unbekannt" }).popupStartView).toBe("options");
    expect(normalizeSettings({ popupStartView: "corrections" }).popupStartView).toBe("corrections");
  });

  it("behält Einstellungen aus Ständen vor der Startansicht", () => {
    const { popupStartView: _ignored, ...older } = {
      ...defaultSettings,
      processSubtitles: true
    };
    expect(normalizeSettings(older).processSubtitles).toBe(true);
    expect(normalizeSettings(older).popupStartView).toBe("options");
  });

  it("bietet die Auswahl in den Einstellungen", () => {
    const html = readFileSync("static/options/options.html", "utf8");
    expect(html).toContain('id="popup-start-view"');
  });
});
