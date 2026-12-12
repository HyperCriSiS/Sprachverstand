import { afterEach, expect, it } from "vitest";
import { DomProcessor } from "../src/core/dom-processor";
import { defaultRules } from "../src/rules";

let processor: DomProcessor | undefined;

afterEach(() => {
  processor?.stop({ restore: true });
  processor = undefined;
  document.body.replaceChildren();
});

it("korrigiert eine Klartextmail und erhält Umbrüche, Einrückung und Signaturtrenner", () => {
  const zeilen = (wort: string): string =>
    `Hallo ${wort},\n\n  eingerückt für ${wort}\n\tmit Tab  und  doppelten Leerzeichen\n\n-- \nGruß`;
  document.body.innerHTML = '<div class="moz-text-plain"><pre wrap="" class="moz-quote-pre"></pre></div>';
  const pre = document.querySelector("pre")!;
  pre.textContent = zeilen("Nutzer:innen");

  processor = new DomProcessor(document, {
    rules: defaultRules,
    profile: "aggressive",
    processAccessibleAttributes: false
  });
  processor.start();
  processor.flush();

  expect(pre.textContent).toBe(zeilen("Nutzer"));
});
