import { describe, expect, it } from "vitest";
import { transformText } from "../src/core/transform-text";
import { defaultRules } from "../src/rules";

const t = (input: string) => transformText(input, defaultRules, { profile: "aggressive" }).text;

describe("Personenwörter für 0.9.4", () => {
  it.each([
    ["die Erfüllungsgehilf*innen", "die Erfüllungsgehilfen"],
    ["mit Integrationslots*innen", "mit Integrationslotsen"],
    ["die Taufpat*innen", "die Taufpaten"],
    ["Taufpat*in", "Taufpate"],
    ["für eine*n Kalkulant*in", "für einen Kalkulanten"],
    ["die Seminarist*innen", "die Seminaristen"],
    ["Bauüberwacher/in", "Bauüberwacher"],
    ["Franchisenehmer:in", "Franchisenehmer"],
    ["den Sportwart*innen", "den Sportwarten"],
    ["die Affineur*innen", "die Affineure"],
    ["mit den Instructor:innen", "mit den Instructors"],
    ["mit Hobbyköch*innen", "mit Hobbyköchen"],
    ["des/der Hobbyköch*in", "des Hobbykochs"],
    ["Zahnarzt*in", "Zahnarzt"],
    ["Zahnarzt*innen", "Zahnärzte"],
    ["Vortragende*r", "Vortragender"],
    ["Selbständige:r", "Selbständiger"],
    ["Arbeitssuchende/r", "Arbeitssuchender"],
    ["eine:n Bevollmächtigte:n", "einen Bevollmächtigten"]
  ])("%s", (input, expected) => expect(t(input)).toBe(expected));

  it.each(["die Selbständige", "der Bevollmächtigte", "die Zahnärztin", "Hobbyköchinnen", "Sportwartin"])(
    "bleibt: %s", (input) => expect(t(input)).toBe(input)
  );
});
