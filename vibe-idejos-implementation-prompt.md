# Vibe Ideas - full implementation prompt

Build a complete, production-quality web app called "Vibe idėjos" (Vibe Ideas).
It is a Trello-like board for developing product ideas with an AI assistant:
the user writes an idea, discusses it with AI, answers AI-generated questions
one by one, every answer becomes a recorded decision, and at the end the app
exports one precise, self-contained markdown description that another AI agent
can implement without any discussion context. After implementation, the app
tracks verification findings against the decisions until the idea is done.

The UI language is Lithuanian. AI answers are in Lithuanian, concise.
This prompt is the complete specification. Do not ask clarifying questions;
where something is unspecified, choose the simplest option that satisfies the
acceptance criteria and note it in the README.

## Stack (mandatory)

- Runtime and package manager: Bun. TypeScript everywhere, strict mode.
- Frontend: React + Vite (or Bun build if it works cleanly), Tailwind CSS.
- UI components: shadcn/ui ONLY. Every visible UI element (buttons, inputs,
  dialogs, menus, cards, badges, tabs, accordions, tooltips, toasts, progress
  bars, scroll areas, separators, skeletons) must be a shadcn component.
  No hand-styled divs pretending to be controls, no other component library,
  no emoji as icons. Icons: lucide-react (the shadcn default icon set).
  Every menu item and action button where space allows: icon + short label.
- Data: Evolu (local-first, end-to-end encrypted sync). All user data lives
  in the browser (Evolu SQLite WASM persisted in the browser) and syncs
  through an evolu-relay. There is NO server-side user database.
  Do not use bun:sqlite. The server is stateless.
- Server: Bun HTTP server serving the built SPA plus oRPC procedures.
  oRPC is used only for: health check, AI provider proxying (see AI below),
  and listing provider models. Nothing user-related is stored server-side.
- Server state / async: @tanstack/react-query for oRPC calls and AI jobs.
  Evolu queries for local data. Optimistic UI everywhere: local writes show
  instantly, AI work happens in the background with visible status.
- Markdown: WYSIWYG editor (Tiptap) with markdown serialization; rendering
  with marked + DOMPurify sanitization. The editor toolbar is shadcn buttons.
  Rich paste from web pages and documents must keep formatting, including
  tables and alignment. Toolbar buttons show active state and toggle off
  (including quote; Enter on an empty quote line exits the quote).
- Drag and drop: dnd-kit (or native HTML5 drag if simpler) for moving cards
  between columns with mouse and touch, plus an accessible "move to status"
  menu on every card as a fallback.
- Deployment: docker-compose with two services (app, evolu-relay), see below.
- PWA: installable, offline-capable shell. The board must fully work offline;
  AI jobs and sync resume when back online.

Before coding, check the current official Evolu documentation and the
official evolu-relay distribution. Use the real current APIs and package
names; do not invent Evolu APIs from memory. Pin exact versions.

## Deployment

docker-compose.yml with:

- `app`: built from the repo Dockerfile (Bun), serves SPA + oRPC on one port.
  Environment: `PORT`, `EVOLU_RELAY_URL` (public URL the browser uses to reach
  the relay), optional `APP_ACCESS_TOKEN` (if set, the oRPC AI proxy requires
  it; the SPA asks for it once and stores it locally).
- `evolu-relay`: the official relay, persistent named volume for its data,
  its own port, healthcheck.
- Both services: restart unless-stopped, healthchecks, no secrets in the repo.
- `.env.example` documenting every variable. README with: local dev commands,
  docker compose up instructions, how to put it behind a reverse proxy with
  HTTPS, backup notes (relay volume + in-app export), and the data model.

The app must also run with `bun install && bun run dev` for development,
with the relay optional in dev (local-only mode when no relay URL is set).

## Data model (Evolu schema)

All tables have Evolu ids and timestamps. Soft-delete via `isDeleted` where
Evolu convention requires it. Tables:

- `idea`: title, descriptionMarkdown, status (enum below), position
  (fractional index for board ordering), implementationUrl (nullable),
  acceptedPromptMarkdown (nullable, the analysis-corrected export),
  acceptedPromptStale (boolean), createdAt, updatedAt.
- `question`: ideaId, title, bodyMarkdown, status
  (open / resolved / cancelled), decisionMarkdown (nullable),
  decisionSource (ai-suggested / manual), needsReview (boolean),
  position, createdAt, resolvedAt.
- `comment`: questionId, author (user / ai), bodyMarkdown, isAcceptedDecision
  (boolean), createdAt.
- `ideaComment`: ideaId, author (user / ai), bodyMarkdown, createdAt.
  Used for the discussion in Idea status.
- `glossaryTerm`: ideaId, term, definitionMarkdown, source (manual / ai).
- `conflict`: ideaId, statementA, statementB, sourceA, sourceB,
  status (open / dismissed / turned-into-question), createdAt.
- `verificationItem`: ideaId, title, detailMarkdown, fixPromptMarkdown,
  status (waiting / done / rejected), position, createdAt, updatedAt.
- `attachment`: ideaId, ownerKind (description / verification / comment),
  ownerId, fileName, mimeType, byteSize, sha256, width, height,
  thumbnailAttachmentId (nullable), createdAt.
- `attachmentChunk`: attachmentId, index, dataBase64. Attachment bytes are
  split into chunks of at most 256 KB so they sync through Evolu like all
  other data. Content-addressed by sha256: identical files are stored once
  and referenced. Reassembly verifies the sha256 before showing the file.
- `jobLog`: ideaId (nullable), jobKind, attempt, status
  (queued / running / done / failed / stuck), queuedAt, startedAt,
  finishedAt, durationMs, contextChars, errorName, errorMessage, note.
- `setting`: key, value. Synced settings only (theme, language of AI answers,
  selected provider id and model id - never secrets).

Secrets are NOT in Evolu and never sync: AI API keys and OAuth tokens live in
a separate local-only IndexedDB store on the device, masked in the UI, never
written to logs, exports, or backups. State this clearly in Settings.

## Board and statuses

Trello-like board: horizontally scrollable columns, one per status, cards
with title (max 2 lines), description excerpt (max 3 lines, ellipsis),
reference image thumbnail if present, and small badges: open questions count,
conflicts count, verification waiting count. Column header shows count.
Statuses, in order:

1. Idėja (Idea) - discussion stage.
2. Klausimai (Questions) - AI asks, user decides.
3. Paruošta (Ready) - precise description is prepared and confirmed.
4. Analizuojama (Analyzing) - optional feasibility and prompt review.
5. Įgyvendinama (Implementing).
6. Baigta (Done) - verification against decisions.
7. Atšaukta (Cancelled).

The user moves cards by drag and drop or menu. Automation moves a card only
in these cases: when no serious questions remain, Klausimai -> Paruošta;
when analysis finds blockers, Analizuojama -> Klausimai. Nothing else moves
automatically. Creating an idea: dialog with title and description, closes
immediately on save (optimistic), card appears at once. The new-idea form and
every comment/decision editor autosave drafts to localStorage and restore
them after closing or reloading; drafts clear after successful submit; the
form has an "Išvalyti" (Clear) button and a subtle "draft saved" note.

Opening a card opens a large dialog (shadcn Dialog, full-screen on mobile)
with the idea detail; the URL reflects the open idea so it can be linked and
survives reload. Sections inside the detail collapse by relevance to the
current status (for example in Baigta, questions and glossary are collapsed
and verification is expanded); every section can be expanded manually.
Minimal visible text: explanations live behind (i) info icons with tooltips,
not as permanent paragraphs.

## Idea status: discussion

- A discussion section about the idea itself, plus an "Aptarti idėją"
  (Discuss the idea) button that starts an AI analysis of the idea:
  should it grow, shrink, does it already exist online in a better form
  (web search when the provider supports it), what is missing.
- The user can comment; AI replies concisely in the same thread.
- AI may propose description corrections. A proposal is shown as a diff-like
  preview with Patvirtinti / Atmesti (Confirm / Reject). The description
  changes only after confirmation. A rejected proposal is not offered again.
- The user moves the idea to Klausimai manually. No automation here.

## Questions status: one question at a time

- On entering Klausimai (and on "Paklausti dar" / Ask more), AI generates ONE
  question, knowing the description, glossary, and all decisions so far, so
  an answer that closes a topic prevents later questions about it.
- A question has a short title and a detailed body with concrete options and
  a recommendation. Unanswered questions are always on top.
- Under each question: discussion comments (user and AI), an AI-suggested
  decision, and a decision field that is collapsed by default (it is used
  rarely; commenting is the main path).
- The user can: accept the suggested decision with one click, write or edit
  a decision manually, cancel the question, or keep discussing. AI replies
  to comments concisely and may update its suggested decision.
- If the meaning of the user's answer makes the question worthless for the
  final description (the feature simply will not exist), AI proposes
  cancelling the question with one button instead of recording a decision.
  Judge by contextual meaning, not by matching phrases like "no, not needed".
  A meaningful restriction stays a decision.
- The accepted decision comment is visually marked (teal, badge
  "Priimtas sprendimas"); only the last matching comment is marked, and the
  mark disappears if the decision is later edited by hand so it no longer
  matches.
- Domain modeling discipline in question generation and discussion: sharpen
  fuzzy terms to one canonical term, call out conflicts with agreed terms
  immediately, test decisions with concrete edge-case scenarios, collect
  glossary terms from decisions, mark hard-to-reverse trade-off decisions
  with their reason. No meta talk: never discuss the final prompt, export, or
  wording-for-an-agent inside questions, comments, or decisions. A decision
  is a plain, self-contained product statement. Do not generate MVP or
  prompt-engineering questions unless the user asked.
- When AI judges that no serious questions remain, the idea moves itself to
  Paruošta. "Paklausti dar" always remains available to continue.

## Consistency checking and conflicts

- After each decision and before export, run a consistency check in the
  background: ONE AI call containing ONLY the description, the questions with
  their marked answers (decisions), and the glossary. Never send comment
  transcripts. Keep the instruction short; this call must stay fast.
- Conflicts are shown as warnings with both statements and where each came
  from. The user chooses which statement wins, dismisses the conflict, or
  confirms creating a conflict question (a question is created only after
  that confirmation). Changing a decision marks related questions
  needsReview; review marks are visible and clearable.
- Decisions always win over the description internally; a contradictory
  description part is treated as outdated, not as a second truth.

## Ready status: precise description

- Main element: an AI-prepared precise description built from all decisions
  and edge cases, shown as a proposal. The user can confirm it, edit it
  before confirming, or reject it. The original description changes only
  after confirmation. Questions and glossary are collapsed here.
- Changing a decision afterwards prepares a new proposal.
- Export (below) is available from Paruošta onward.

## Export

- Export produces a markdown file: title, the precise description, reference
  images list, and the glossary. Nothing else. In particular NO question and
  answer list, NO decision list, and NO meta instructions to the implementing
  agent (no "ask the user which statement wins", no coding-style rules, no
  file-size limits). The description must be self-contained: no references to
  discussion variants ("option A"), no "as discussed above".
- Export dialog: preview, Copy button, Download .md button, and
  "Sugeneruoti iš naujo" (Regenerate) which discards any older accepted
  prompt, re-runs the consistency check, clears review marks when there are
  no conflicts, and regenerates from the current description and glossary.
- Warnings (unresolved conflicts, non-self-contained formulations, stale
  prompt) are shown in the export dialog and never block copying or
  downloading. They are included in the file only if the user explicitly
  checks "include warnings", default off.
- Copy must work with a fallback: if the Clipboard API is blocked, show a
  dialog with the text selected for manual copying. Success feedback appears
  only after the copy verifiably happened.

## Analyzing status (optional, manual)

- The user moves the card here and presses Start. Nothing runs automatically,
  and the user may skip analysis entirely and go straight to Įgyvendinama.
- AI reads the full export and checks, with web search when available:
  feasibility, blockers, external API limits and pricing, plan or key
  requirements, and critically reviews the export itself as a stranger -
  flagging non-self-contained wording and references to discussion context.
  Internally it also compares the description against all decisions and
  reports anything missing from the description.
- Result: a report in the idea detail. If there are blockers, the idea
  returns to Klausimai and new questions are generated one by one. Analysis
  may propose a corrected export, shown next to the original, applied only
  after confirmation (stored as acceptedPromptMarkdown; later decision or
  description changes mark it stale).
- If the selected provider has no web search, say so plainly in the report
  and analyze from the text only. Never invent search results, prices, or
  limits.

## Implementing and Done: verification

- Įgyvendinama is a plain status; the user may store notes and the
  implementation URL already here.
- Baigta: the user enters the implementation URL. The app generates a
  self-contained testing prompt (copyable) containing the idea title, the
  URL, the precise description, decisions, and glossary, instructing a
  testing agent to verify the implementation against the decisions plus a
  UI/UX expert check (hierarchy, alignment, spacing, text density,
  empty/error states, touch targets at least 44px, first-time clarity,
  controls doing what their labels say, truncation, horizontal scrollbar on
  every screen, mobile width), and to return findings as JSON in a documented
  schema.
- Verification items list: waiting items always on top, done at the end,
  toggle "Slėpti atliktas / Rodyti atliktas (N)". Each item: title, detail,
  screenshot attachments, a collapsed fix prompt with a copy icon beside it,
  status buttons (Padaryta / Atmesta / Laukia). The user can add items
  manually and import the testing agent's JSON; import deduplicates by
  normalized title and updates existing items instead of creating copies.
- "Kopijuoti visus pataisymus (N)" copies one combined numbered prompt with
  all waiting items' fix prompts, excluding done and rejected.

## AI providers and authorization

Settings -> AI provider:

- Providers: OpenAI, Anthropic, Google Gemini, OpenRouter, and a custom
  OpenAI-compatible endpoint (base URL + key + model).
- Two authorization ways per provider where supported:
  1. "Authorize via AI client" - OAuth flow (for example OpenRouter OAuth
     with PKCE) when the provider offers it.
  2. API key entered by the user in a password field.
- Model picker: list models from the provider when the API allows it, with
  manual model id entry as fallback. "Test connection" button with a clear
  result. Capability flags per provider/model: web search, structured
  output, vision; the UI shows what the selected model can do and features
  degrade gracefully (see analysis) instead of failing silently.
- Keys and tokens: local-only storage on the device, masked display,
  delete button, never synced, never logged, never in exports or backups.
- Calls go through the oRPC AI proxy on the app server (the key is sent per
  request over HTTPS and is never stored or logged server-side), because
  direct browser calls hit CORS on several providers. If a provider supports
  direct browser calls, direct is acceptable; the proxy is the default.
- Structured results (questions, decisions, conflicts, glossary, analysis):
  use the provider's structured output / tool calling when available;
  otherwise request JSON, validate with zod, and retry once with the
  validation error before failing visibly.
- Every AI job: visible real status (queued / running) and elapsed time,
  for example "Amber ruošia kitą klausimą · praėjo 0:42". After 2 minutes
  add "užtrunka ilgiau nei įprasta". After 5 minutes stop the spinner and
  show a stuck state with elapsed time and buttons "Bandyti dar kartą"
  (Retry) and, for question generation, "Klausimas ranka" (Add question
  manually). A stuck or interrupted job never relaunches by itself; only the
  user's retry does. On page reload, a job that was running is marked
  interrupted with a retry button.
- Job logs: every background job writes a jobLog row (start, end, duration,
  attempt number, context size in characters, real error name and message).
  The idea detail has a collapsed "Fono darbų logai" section; each failure
  has a collapsed "Išsami priežastis" with the real error. Sanitize secrets
  (keys, tokens, Authorization headers, URL query strings) out of error text
  before storing. A generic "something went wrong" without the real reason
  available is a defect.
- Context discipline: each AI call receives only what it needs (the idea's
  description, decisions, glossary, and the relevant thread). Consistency
  checks never receive transcripts. Log contextChars for every call.

## Attachments

- Reference images can be attached to the description (file picker or
  paste), shown in the description, in a gallery, and as the card thumbnail.
  Verification items accept screenshot attachments. Comments accept images.
- Bytes sync through Evolu as chunks (see data model), deduplicated by
  sha256, with a generated thumbnail stored the same way. Originals load on
  demand; thumbnails load eagerly. Show upload/sync state per attachment.
- Warn before attaching a file over 10 MB; offer image downscaling to a
  sensible max dimension with the original kept only if the user chooses.
- Export lists reference images by file name; downloading the export can
  optionally bundle images into a zip.

## Settings and Stats

Settings pages (shadcn Tabs or sidebar, icon + short label per item):

- AI provider (above).
- Stats: a clear storage overview -
  - browser storage estimate and quota (navigator.storage.estimate) with a
    progress bar and percentage, warning state above 80 percent;
  - Evolu database size if measurable, counts per table (ideas, questions,
    comments, glossary terms, verification items, job logs);
  - attachments: total count and bytes, largest attachments, bytes per idea,
    with delete actions;
  - sync status: relay URL, connected or offline, last sync time, owner id;
  - AI usage: jobs run, failures, average duration, total context characters
    sent, per job kind.
- Data: show owner mnemonic (behind a confirm dialog, with a warning),
  restore from mnemonic, export full backup JSON (all tables, attachments
  included as base64, secrets excluded), import backup with a preview and
  confirmation, delete all local data (confirm dialog, type-to-confirm).
- Appearance: light / dark / system theme.

First run: a short onboarding explaining local-first storage, that the
mnemonic is the only way to restore on another device, and prompting to
configure an AI provider. The board works without AI configured; AI buttons
then lead to Settings with a clear explanation instead of erroring.

## UX rules (apply everywhere)

- Native platform affordance first, standard pattern second, custom build
  only when the native path demonstrably cannot work.
- Every visible control does what its label says, visibly, or is disabled
  with a reason. Success messages only after verifiable completion.
- Self-healing over error banners: prevent or absorb problems (lock inputs
  during generation, autosave drafts, resume sync) instead of blaming the
  user. Errors that must show are in plain Lithuanian with a recovery action.
- Complete states: empty, loading (skeletons), error, success, disabled.
  Touch targets at least 44px. Works at mobile width without horizontal
  page scroll; the board columns scroll horizontally by design.
- Optimistic UI for all local writes. No silent disappearance: anything
  removed or moved stays findable, with undo where feasible (toast with
  undo for deletes and status moves).
- Keyboard: Esc closes dialogs, focus is trapped in dialogs and restored on
  close, cards are focusable and movable by menu.

## Code structure

- Clean Code, small single-responsibility modules by domain
  (board, idea, questions, consistency, export, analysis, verification,
  ai providers, attachments, settings, stats). No god file; a file
  approaching roughly 400 lines is split by responsibility before more is
  added. One source of truth for shared facts (statuses, limits, provider
  capabilities). Intention-revealing names, no duplication, no dead code,
  no magic numbers scattered around. Comments explain why, never restate code.
- Tests (bun test) at minimum for: export generation and meta-text cleaning,
  consistency context building (proves transcripts are excluded), attachment
  chunking/reassembly/dedup, question flow state transitions, verification
  import deduplication, storage stats calculation, secret sanitization in
  job logs. Seed tests with deliberately stale data to prove hidden or stale
  values do not leak into exports or titles.

## Acceptance criteria

1. `docker compose up` brings up app and relay; the app works at the app
   port, data created in one browser appears in a second browser after
   restoring the same mnemonic, including attachments.
2. With the relay stopped, the app still works fully offline locally and
   syncs when the relay returns; sync status is visible.
3. Full flow works end to end: create idea, discuss, move to Klausimai,
   answer questions one by one with decisions, idea auto-moves to Paruošta,
   confirm the precise description, export a clean markdown file with no
   question list and no meta instructions, analyze, implement, verify with
   items and screenshots, copy all fix prompts as one prompt.
4. AI provider can be authorized by OAuth where supported or by API key;
   test connection works; keys never appear in Evolu data, logs, exports,
   or backups (verify by searching a backup and the job logs).
5. Consistency check sends only description, questions with answers, and
   glossary (proven by test and by contextChars in the job log), and a
   planted contradiction produces a conflict warning with both statements.
6. Stats page shows storage used, quota percentage, attachment bytes per
   idea, table counts, sync status, and AI job statistics, all matching the
   actual data.
7. Every background job shows status and elapsed time; a forced failure
   shows the real error in the log section; retry works; nothing relaunches
   by itself after reload.
8. UI audit: shadcn components only, icon + short label menus, no horizontal
   page scrollbar at desktop and mobile widths, touch targets at least
   44px, empty/loading/error states present, screenshots of board, idea
   detail in each status, export dialog, settings, and stats, desktop and
   mobile.
9. Typecheck, lint, tests, and production build pass. Report the measured
   structure: file list with line counts and the largest file named.

Deliver the repository with README, docker-compose.yml, .env.example, and a
short final report: what was built, how each acceptance criterion was
verified (PASS with evidence, or UNVERIFIED with the reason), and the
measured code structure.
