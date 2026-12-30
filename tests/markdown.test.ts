import { describe, expect, test } from "bun:test";
import { splitReport } from "@/features/analysis/findings";
import { toInlineHtml } from "@/components/markdown/inline-html";
import { toPlainText } from "@/components/markdown/plain-text";
import { withoutStrayMarks } from "@/components/markdown/stray-marks";

describe("inline Markdown", () => {
  test.each([
    ["bold", "**Narys** rašo", "<strong>Narys</strong> rašo"],
    ["italic", "_Narys_ rašo", "<em>Narys</em> rašo"],
    ["code with marks inside", "`a**b__`", "<code>a**b__</code>"],
    ["a link", "[kaina](https://a.lt)", '<a href="https://a.lt">kaina</a>'],
    ["a name with underscores", "user_id ir a__b", "user_id ir a__b"],
    ["escaped marks", "\\*\\*ne\\*\\*", "**ne**"],
    ["signs of HTML", "A & B < C", "A &amp; B &lt; C"],
    ["an empty text", "", ""],
  ])("renders %s", (_, markdown, html) => {
    expect(toInlineHtml(markdown)).toBe(html);
  });

  test.each([
    ["a heading", "## Kaina\n\nMaža", "Kaina<br>Maža"],
    ["lines", "pirma\nantra", "pirma<br>antra"],
    ["a nested list", "- a\n  - b\n- c", "• a<br>• b<br>• c"],
    ["a numbered list", "3. a\n4. b", "3. a<br>4. b"],
    ["a year at the start", "2026. Metų planas", "2026. Metų planas"],
    ["tasks", "- [x] a\n- [ ] b", "☑ a<br>☐ b"],
    ["a table", "|a|b|\n|-|-|\n|**1**|2|", "a · b<br><strong>1</strong> · 2"],
    ["a comparison", "> 18 metų", "&gt; 18 metų"],
    ["a block of code", "```\na\nb\n```", "<code>a<br>b</code>"],
    ["a rule", "a\n\n---\n\nb", "a<br>b"],
  ])("turns %s into lines", (_, markdown, html) => {
    expect(toInlineHtml(markdown)).toBe(html);
  });

  test("a bare address keeps every sign", () => {
    const address = "https://a.lt/__init__/x";
    expect(toInlineHtml(address)).toBe(`<a href="${address}">${address}</a>`);
    expect(toPlainText(address)).toBe(address);
  });
});

describe("marks without their other half", () => {
  test.each([
    ["**Narys rašo.", "Narys rašo."],
    ["Svečias skaito.** Toliau", "Svečias skaito. Toliau"],
    ["**„Narys“**ui", "„Narys“ui"],
    ["__Narys rašo.", "Narys rašo."],
    ["`kodas be pabaigos", "kodas be pabaigos"],
  ])("disappear from %s", (text, expected) => {
    expect(withoutStrayMarks(text)).toBe(expected);
  });

  test.each(["2**3", "a ** b", "foo__bar", "slaptažodis ****", "5* viešbutis"])(
    "are no marks in %s",
    (text) => {
      expect(withoutStrayMarks(text)).toBe(text);
    },
  );
});

describe("plain text", () => {
  test.each([
    ["marks", "**a** _b_ `c` ~~d~~ [e](https://a.lt)", "a b c d e"],
    ["blocks", "# A\n\n- b\n- c\n\n> d", "A b c d"],
    ["fenced code", "a\n\n```js\nb\n```\n\nc", "a c"],
    ["an aligned block", '<p align="center">A <strong>b</strong></p>', "A b"],
    ["a script", "a\n\n<script>alert(1)</script>", "a"],
    ["images", "a ![b](c.png)", "a"],
    ["entities", "A &amp; B", "A & B"],
  ])("leaves out %s", (_, markdown, text) => {
    expect(toPlainText(markdown)).toBe(text);
  });

  test.each(["user_id", "~5 €", "2 * 3 * 4"])("keeps the signs of %s", (text) => {
    expect(toPlainText(text)).toBe(text);
  });
});

test("the title of a finding keeps its Markdown and the gist does not", () => {
  const [finding] = splitReport("## **Kaina**\n\nMaža **kaina**.");
  expect(finding).toMatchObject({ title: "**Kaina**", gist: "Maža kaina." });
});

test("only the shared components put HTML into the page", async () => {
  const allowed = [
    "components/markdown/inline-markdown.tsx",
    "components/markdown/markdown-view.tsx",
    // The QR code is an SVG that the app itself draws.
    "features/pairing/pairing-panel.tsx",
  ];
  const found: string[] = [];
  for await (const file of new Bun.Glob("**/*.{ts,tsx}").scan("src")) {
    const source = await Bun.file(`src/${file}`).text();
    if (/dangerouslySetInnerHTML|\.innerHTML|insertAdjacentHTML/.test(source))
      found.push(file.replaceAll("\\", "/"));
  }
  expect(found.toSorted()).toEqual(allowed);
});
