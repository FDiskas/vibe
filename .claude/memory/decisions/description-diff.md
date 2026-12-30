---
name: description-diff
description: Rules of the word diff in the "Pakeitimai" tab of every proposal
keywords: [diff, pakeitimai, proposal, word, paragraph, move, formatting, summary, collapse, marked]
source: repository owner, spec "word-level highlighting in the description diff"
updated: 2026-12-30
---

### Rule / Fact
- `src/features/description-diff` compares parsed Markdown blocks, not source lines. It reads the text with the same `MARKDOWN_OPTIONS` as `MarkdownView`.
- A changed paragraph is one block with removed and added words side by side, not an old block and a new block.
- `match-blocks.ts` pairs equal texts first, then exact moves, then similar paragraphs in the same place, then similar moved ones. A weaker match never takes the partner of an exact one.
- Bold, heading level, list type, alignment and line breaks are formatting. A link address is content, so a new address is a changed word.
- Punctuation is marked, but it is not counted as a word. A shifted list number and another bullet sign (`*` or `-`) are not changes.
- The summary follows the copy of the spec, "12 žodžių pridėta, 8 pašalinta".

### Why
The owner had to hunt for the difference in long text. A diff of source lines also showed formatting as changed words.

### How to apply
- Underline and strikethrough mean added and removed. Do not draw links or struck text with them in the diff.
- A new kind of Markdown block needs a shape in `block-format.ts` and a case in `blocks.ts`.
- `bun run e2e:diff` needs a build. It checks marks, navigation, contrast and three widths.

Related: [[calm-layout]], [[browser-checks]]
