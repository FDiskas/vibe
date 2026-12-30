---
name: markdown-display
description: One shared Markdown renderer for display; which component to use for blocks, lines, links and excerpts
keywords: [markdown, render, sanitize, dompurify, marked, inline, excerpt, bold, link, xss]
source: repository owner, spec "render markdown everywhere user content appears"
updated: 2026-12-30
---

### Rule / Fact
All user and AI text goes through `src/components/markdown`. Stored text, copies and exports keep the original Markdown.
- `MarkdownView`: full text with blocks.
- `InlineMarkdown`: one line or a card. Headings, lists, quotes and tables become lines of text.
- `UnlinkedMarkdown`: the same, but links are text. Use it inside a button or a link.
- `toPlainText`: excerpts, `title` and `aria-label`.

### Why
Cards showed literal `**` around glossary terms. Separate parsers in components would disagree with the editor.

### How to apply
- `dangerouslySetInnerHTML` is only for the two view components and the pairing QR code. `tests/markdown.test.ts` guards this.
- A contradiction statement can be one sentence cut from a bold passage. `stray-marks.ts` drops the mark that lost its other half.
- A link without a safe address has no `href`, and it must not look like a link.
- The `.txt` export has its own `withoutMarkdown` in the export code, so `__x__` can stay there.
- A new surface needs a row in `tests/e2e/markdown-seed.ts` and a view in `tests/e2e/markdown.ts`. `bun run e2e:markdown` needs a build.

Related: [[description-diff]], [[settled-contradictions]]
