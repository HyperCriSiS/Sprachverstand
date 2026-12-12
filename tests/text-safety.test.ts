import { describe, expect, it } from "vitest";
import {
  isProbablyTechnicalText,
  shouldProcessAccessibleAttribute,
  shouldProcessTextNode
} from "../src/core/text-safety";

describe("isProbablyTechnicalText", () => {
  it("erkennt URLs, E-Mail-Adressen und technische Blöcke", () => {
    expect(isProbablyTechnicalText("https://example.org/test")).toBe(true);
    expect(isProbablyTechnicalText("name@example.org")).toBe(true);
    expect(
      isProbablyTechnicalText("Siehe https://example.org/Nutzer:innen")
    ).toBe(true);
    expect(
      isProbablyTechnicalText("Kontakt: name@example.org")
    ).toBe(true);
    expect(
      isProbablyTechnicalText("0123456789abcdef0123456789abcdef")
    ).toBe(true);
  });

  it("akzeptiert normalen Fließtext", () => {
    expect(
      isProbablyTechnicalText("Die Nutzer:innen lesen diesen Absatz.")
    ).toBe(false);
  });

  it.each([
    ["FTP://host", true],
    ["DATA://payload", true],
    ["WWW.example", true],
    ["https://", false],
    ["WWW.", false],
    ["G".repeat(47), false],
    ["G".repeat(48), true],
    ["G".repeat(48) + "=", true],
    ["G".repeat(48) + "==", true],
    ["0".repeat(31), false],
    ["0".repeat(32), true],
    ["0x" + "0".repeat(31), false],
    ["0x" + "0".repeat(32), true],
    ["*".repeat(9) + "A".repeat(15), true],
    ["*".repeat(8) + "A".repeat(16), false],
    ['{"name": 1}', true],
    ['[ { Prosa } ]', true],
    ["Nutzer:innen 4 / 12", false]
  ])("bewahrt technische Schutzgrenzen für %s", (input, expected) => {
    expect(isProbablyTechnicalText(input)).toBe(expected);
  });
});

describe("shouldProcessTextNode", () => {
  it("akzeptiert normalen Absatztext", () => {
    document.body.innerHTML = "<p>Hallo Nutzer:innen</p>";
    const node = document.querySelector("p")?.firstChild as Text;

    expect(shouldProcessTextNode(node)).toBe(true);
  });

  it("akzeptiert sichtbaren Text in Schaltflächen", () => {
    document.body.innerHTML = `
      <button type="button">
        <span>Hallo Nutzer:innen</span>
      </button>
    `;
    const node = document.querySelector("span")?.firstChild as Text;

    expect(shouldProcessTextNode(node)).toBe(true);
  });

  it("ignoriert Eingaben, Code und Editoren", () => {
    document.body.innerHTML = `
      <input value="Nutzer:innen">
      <code>Nutzer:innen</code>
      <div contenteditable="true">Nutzer:innen</div>
    `;

    const codeNode = document.querySelector("code")?.firstChild as Text;
    const editorNode =
      document.querySelector("[contenteditable]")?.firstChild as Text;

    expect(shouldProcessTextNode(codeNode)).toBe(false);
    expect(shouldProcessTextNode(editorNode)).toBe(false);
  });

  it("akzeptiert Thunderbirds Klartextmails, schützt aber weiter Code und Editoren", () => {
    document.body.innerHTML = `
      <div class="moz-text-plain"><pre wrap="" class="moz-quote-pre" id="mail">Hallo Nutzer:innen <code>Nutzer:innen</code></pre></div>
      <pre id="code">Nutzer:innen</pre>
      <div contenteditable="true"><pre class="moz-quote-pre" id="editor">Nutzer:innen</pre></div>
    `;
    const text = (selector: string): Text => document.querySelector(selector)?.firstChild as Text;

    expect(shouldProcessTextNode(text("#mail"))).toBe(true);
    expect(shouldProcessTextNode(text("#mail code"))).toBe(false);
    expect(shouldProcessTextNode(text("#code"))).toBe(false);
    expect(shouldProcessTextNode(text("#editor"))).toBe(false);
  });
});

describe("shouldProcessAccessibleAttribute", () => {
  it("akzeptiert ausschließlich freigegebene Textattribute", () => {
    const image = document.createElement("img");
    image.alt = "Nutzer:innen im Bild";
    document.body.append(image);

    expect(
      shouldProcessAccessibleAttribute(image, "alt", image.alt)
    ).toBe(true);
    expect(
      shouldProcessAccessibleAttribute(image, "data-label", "Nutzer:innen")
    ).toBe(false);
  });

  it("ignoriert technische und bewusst ausgeschlossene Attribute", () => {
    document.body.innerHTML = `
      <div data-sprachverstand-ignore aria-label="Nutzer:innen"></div>
      <div aria-hidden="true" title="Nutzer:innen"></div>
      <code title="Nutzer:innen"></code>
      <img alt="https://example.org/Nutzer:innen">
    `;

    const ignored = document.querySelector(
      "[data-sprachverstand-ignore]"
    ) as Element;
    const hidden = document.querySelector("[aria-hidden]") as Element;
    const code = document.querySelector("code") as Element;
    const image = document.querySelector("img") as HTMLImageElement;

    expect(
      shouldProcessAccessibleAttribute(ignored, "aria-label", "Nutzer:innen")
    ).toBe(false);
    expect(
      shouldProcessAccessibleAttribute(hidden, "title", "Nutzer:innen")
    ).toBe(false);
    expect(
      shouldProcessAccessibleAttribute(code, "title", "Nutzer:innen")
    ).toBe(false);
    expect(
      shouldProcessAccessibleAttribute(image, "alt", image.alt)
    ).toBe(false);
  });
});
describe("Pre-Release: case-insensitive Editoren und Shadow-Hosts", () => {
  it("erhält Text und zugängliche Attribute bei contenteditable=TRUE/PLAINTEXT-ONLY", () => {
    document.body.innerHTML = `
      <div contenteditable="TRUE" aria-label="Nutzer:innen">Nutzer:innen schreiben</div>
      <div contenteditable="PLAINTEXT-ONLY">Nutzer:innen schreiben</div>
      <div contenteditable="FALSE">Nutzer:innen schreiben</div>
    `;
    const nodes = [...document.querySelectorAll("div")];
    expect(shouldProcessTextNode(nodes[0]?.firstChild as Text)).toBe(false);
    expect(shouldProcessAccessibleAttribute(nodes[0] as Element, "aria-label", "Nutzer:innen")).toBe(false);
    expect(shouldProcessTextNode(nodes[1]?.firstChild as Text)).toBe(false);
    expect(shouldProcessTextNode(nodes[2]?.firstChild as Text)).toBe(true);
  });

  it("respektiert einen ignorierten Host über eine offene Shadow-DOM-Grenze", () => {
    const host = document.createElement("div");
    host.setAttribute("data-sprachverstand-ignore", "");
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const span = document.createElement("span");
    span.textContent = "Nutzer:innen schreiben";
    span.setAttribute("title", "Nutzer:innen");
    shadow.append(span);
    expect(shouldProcessTextNode(span.firstChild as Text)).toBe(false);
    expect(shouldProcessAccessibleAttribute(span, "title", "Nutzer:innen")).toBe(false);
  });
});
