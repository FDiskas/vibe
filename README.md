# Vibe idėjos

A local-first board that turns a raw idea into a precise product description for an AI agent, and then helps you verify the result. The interface is in Lithuanian.

- Ideas live in the browser (Evolu, SQLite). The board works without a network.
- Devices sync through an Evolu relay, which sees only encrypted data.
- AI requests go from the browser straight to the provider, with the user's own key.
- The app server (Bun) only serves files and hands over pairing codes. It gets no ideas and no keys, so many people can use one small server.

## The guided path

An idea opens as a wizard: one screen, one question, one main button. [wizard-step.ts](src/features/wizard/wizard-step.ts) finds the next step from the stored rows alone, so every device shows the same one.

| Step | What the user does |
| --- | --- |
| New idea | Writes one sentence. The title comes from the text |
| Klausimai | Picks one of the offered answers, or **Kitaip**. **Praleisti** postpones the question |
| Prieštaravimai | Picks the right one of two statements. This step shows only when there is a contradiction |
| Aprašymas | Confirms or edits the precise description, or asks for a new one, with a word diff |
| Analizė | Reads the findings and picks the technologies |
| Eksportas | Copies or downloads the implementation task as Markdown. **Kiti variantai** has the other formats |
| Įgyvendinimas | Adds the link to the product and records the result of the tester |
| Baigta | Sees the outcome and can archive the idea |

- **Atgal** and the list **Žingsniai** open any completed step. The device remembers the step of each idea.
- Choices are radio groups. The arrow keys move, a number selects and Enter goes on. The recommended choice is preselected, and the decision keeps a note when it was accepted unchanged.
- A changed answer first shows which later steps become stale. Its notice has an undo.
- The progress names an exact total only when no more questions come. Before that it shows the usual range of your finished ideas, or only the number of the question.
- The tabs **Visa idėja** and **Aptarimas** hold the idea as a document, its history, the other actions and the discussion.

### Statuses

The board has four columns: **Idėja**, **Klausimai**, **Paruošta** and **Baigta**. The app moves an idea by itself and says so in a notice with an undo:

- All questions are answered: the idea moves to **Paruošta**.
- The link to the product is added: the idea gets the badge **Įgyvendinama**. A finished idea never has this badge.
- Every verification item is done: the app suggests **Baigta**.

The status menu stays as a manual way. Each card shows the next step in plain words, and **Laukia jūsų** when the idea waits for the user. Those cards come first, and a line above the board opens the next one.

**Archyvas** next to the board holds the ideas that you put away. **Grąžinti** gives an idea its last status back.

### Ideas from the version with seven statuses

[idea-status.ts](src/db/idea-status.ts) translates the old statuses each time it reads an idea. Analizuojama and Įgyvendinama become Paruošta, and Atšaukta goes to the archive. The update itself writes nothing, so a device that has not synced yet cannot lose a newer change. The database gets the new values when the user next moves the idea. `toLegacyStatus` is the way back.

## Start

You need [Bun](https://bun.com) 1.4.4 or newer and Docker Desktop.

1. `bun install`
2. Copy `.env.example` to `.env`.
3. `bun dev`, then open <http://localhost:3000>.

`bun dev` starts the Evolu relay in Docker on port 4000, and then the server with hot reload. Ctrl+C stops both. If a relay already runs at `EVOLU_RELAY_URL`, for example from another project, `bun dev` uses it and does not stop it. Without Docker the app still works, but it does not sync.

To run two projects at once, set another `PORT` in one of them.

| Command | Result |
| --- | --- |
| `bun dev` | Development server with hot reload, and the relay |
| `bun run build` | Production files in `dist/` |
| `bun run start` | Production server; needs a build first |
| `bun run test` | Unit tests |
| `bun run e2e` | Browser tests with a fake AI provider; needs a build, Docker and Chrome. `E2E_FIRST_PORT` moves them from port 3100. Only `e2e:devices` and `e2e:debug` need Docker. `e2e:wizard` and `e2e:budget` cover the guided path. `e2e:markdown` checks that no surface shows raw Markdown |
| `bun run benchmark:tokens` | Tokens of one whole idea, with a simulated Gemini |
| `bun run benchmark` | Ten-decision browser benchmark with a local test provider |
| `bun run verify` | Type check, lint, unit tests and build |

`.env.example` describes every environment variable.

## Dokploy

1. Create a **Compose** service from this repository. It uses `docker-compose.yml`.
2. In **Environment**, set `EVOLU_RELAY_URL` to the public address of the relay, for example `wss://relay.example.com`.
3. In **Domains**, add a domain for `vibe-app` (port 3000) and turn on HTTPS.
4. Deploy.

The app itself stores nothing on the server.

### Relay

One relay can serve several projects, for example this one and [filmai](https://github.com/FDiskas/filmai). The relay stores each message under the id of its account, and that id comes from the random secret of the account. Accounts of two projects therefore never mix. Use a separate recovery phrase in each project: with the same phrase, both projects write to one account and share its storage limit.

To run a separate relay instead, also set `COMPOSE_PROFILES=relay` and add a domain for `vibe-relay` (port 4000). The `evolu-relay-data` volume then holds its encrypted database.

Anyone who opens the address can make an account. `EVOLU_RELAY_MAX_OWNER_BYTES` limits the storage of each account (1 GiB by default). For a shared relay, set it in the project that runs the relay. Without it, a relay has no limit.

The Bun and relay images have the same tags as in filmai, so a server with both projects stores them once. Change a tag in both projects together.

HTTPS is required outside `localhost`. The browser database, the service worker and the clipboard work only on a secure page, and a secure page can connect only to a `wss://` relay. Any other reverse proxy works too when it passes WebSocket connections to the relay.

### Updates

Every build has a new id. The Evolu workers and the service worker cache carry it, so old and new files never mix. An open app looks for a new version every 5 minutes, when the tab becomes visible and when the network returns. It then reloads itself. If an AI job is running, it waits for the end of the job.

## AI providers

Each user connects their own account in **Nustatymai → Pagrindiniai**. The browser sends AI requests straight to the provider, so the app server never sees a key or an answer.

| Provider | Sign-in | Cost |
| --- | --- | --- |
| OpenRouter (Claude, GPT, Gemini and others) | **Prisijungti per OpenRouter**: allow access in the window that opens, and the key arrives by itself. Or paste an API key | OpenRouter credits |
| Anthropic, OpenAI, Google Gemini | Open the key page of the provider, create a key and paste it | Per use, at the provider |
| OpenAI-compatible | Address and optional key | Depends on the service |

The model list shows only models that can do the work of the app: text, structured answers and images. Any other model works by its typed ID. An OpenAI-compatible service does not tell what its models can do, so there the list leaves out only models for images and sound.

**Tikrinti ryšį** asks for a structured answer, as the AI jobs do. A failed test and a failed job show the original error of the provider and what to do about it.

An OpenAI-compatible service must allow requests from other websites (CORS). For Ollama on your own computer, set `OLLAMA_ORIGINS` to the address of this app. The address must start with `https://`, `http://localhost` or `http://127.0.0.1`.

### Choosing a model

**Nustatymai → Pagrindiniai → Atsakymų kokybė** has three presets: **Greita**, **Subalansuota** and **Geriausia**. **Išplėstiniai** below opens the rare settings, and the device remembers that choice. **Modelis kiekvienam darbui** there sets the tier of each job, and a cheaper model for the same provider. For a custom endpoint the cheap tier uses the selected model until you specify a different one.

A paid button shows a rounded price, and it asks once. The model, the tier and the exact price are only in **Išplėstiniai**. When a job fails, or the answer is invalid or has a confidence score below 0.6, the job stops and shows the reason in plain words. A retry on the same device and an escalation to an API are separate buttons, and an escalation first asks you to confirm the cost. Only a model whose id ends in `:free` repeats a bad answer once by itself, because it costs nothing.

**Išplėstiniai → Idėjos vidus** holds the internal context, the glossary and the job log of each idea. The internal context creates English hints on this device. Images are reduced to 1024 px for their reusable description.

### Contradictions

- An idea without contradictions shows nothing about them. Otherwise each one is a step of the wizard, with the topic in plain words and both statements side by side.
- A conflict is identified by its two sources and its two quotes, in any order. **Tinka abu** keeps that pair for the idea as no contradiction. Later checks tell the model about it, and the app drops the pair when a model still reports it. A changed text makes a new pair.
- The chosen text goes into the losing decision or term in the same step. When no text has to change, the pair counts as dismissed.
- **Visa idėja → Istorija** lists the settled pairs. **Grąžinti** opens a pair again and restores the replaced text, unless you changed that text later.
- A question about the work itself, such as "Kokie sprendimai jau priimti?", gets the mark **Meta**. Its answer stays out of the checks, the precise description and the export. [meta-question.ts](src/features/questions/meta-question.ts) holds the rules.
- An equal input gets the stored answer, and the job log says **Iš talpyklos**. The key covers the model, the provider and the texts, but not the hints for the model.
- A local answer that fails its checks gets one more attempt with a correction. After that the same input does not go to the same local model again.

### Technologies

Product decisions say what to build. Technology decisions say how to build it, and the analysis prepares them. The analysis is the wizard step after the description, and **Patikrinti įgyvendinamumą** starts it. Its report stays with the idea, so reading it again costs nothing.

- The analysis first checks the product. In the same request it then verifies the technologies that the idea names, or recommends some for the open areas: stack, runtime, storage and sync, libraries, hosting and external APIs.
- A named technology gets no replacement. If it has a blocker, the report suggests one question that holds the evidence. The next analysis asks about the next blocker.
- A suggested question changes nothing until you accept it. Then it opens, and the idea returns to **Klausimai**.
- A recommendation is only a proposal. Each area is a radio choice: the recommended technology, its alternatives, an own choice, or none. **Priimti visas** accepts what is selected. **Siūlyti kitas technologijas** is a separate, cheaper job that replaces only the items that still wait.
- An accepted item becomes a normal decision with the mark **ADR** and its reason. The code, not the AI, writes the accepted items into the section "Pasirinktos technologijos" of the precise description and the export.
- An export without technologies shows the note "Technologijos nepasirinktos" and still works. The app knows about a technology that only the description names after an analysis.

### Token limits and context

[job-limits.ts](src/features/routing/job-limits.ts) sets two limits for each job kind: thought tokens and answer tokens. Every request sends both.

| Job | Thoughts | Answer |
| --- | --- | --- |
| Question generation | 1,536 | 1,536 |
| Up to ten questions at once | 2,048 | 3,072 |
| Discussion of an idea | 1,024 | 2,048 |
| Suggested decision | 1,024 | 640 |
| Consistency, export check | 2,048 | 3,072 |
| Precise description | 4,096 | 8,192 |
| Analysis | 8,192 | 7,680 |
| Another technology variant | 4,096 | 4,096 |
| Glossary, summary | 512 | 768, 512 |

- [thinking.ts](src/features/ai/providers/thinking.ts) maps the thought limit to the control of the provider. Gemini 2.5, older Claude models and OpenRouter take a number of tokens. Gemini 3 and later, OpenAI and Claude 4.6 and later take only a level, such as `low`. A level is a request, not a hard limit. The hard limit is the output cap: the thought and answer limits together.
- The job log and the debug log show the limit, the control that the provider got and the output cap. If a model refuses the control, the request goes out once more without it, and the log says so.
- The length of each answer text is in its schema description. [answer-lengths.ts](src/features/ai/answer-lengths.ts) is the only place for these lengths.
- The answer schema is in a request once, as structured output. Only a model without structured output, such as a local model, gets it as text instead.
- Question, suggestion and discussion requests get one line for each decision, with more text for up to four related ones, and the names of the glossary terms. The precise description, the analysis, the technology recommendation and the consistency checks get whole decisions and definitions, because they apply or quote them.

`bun run benchmark:tokens` measures one whole idea and checks these rules. `BASELINE_DIST` names another build of the same interface to compare with.

### Automatic jobs

Automation is on by default. Until the user chooses, it runs at the level **Įprasta** with a cap of 5 € for a month, and the board says so. The question about the budget appears once, after the first idea, and never blocks it. **Nustatymai → Pagrindiniai → Automatika ir biudžetas** holds both choices.

| Level | What starts by itself |
| --- | --- |
| Išjungta | Nothing |
| Įprasta | The steps in the next table, without the analysis |
| Visa | The analysis too |

| When | Automatic jobs |
| --- | --- |
| A new idea | Title, then the first question |
| An answer | The next question, one ahead of the user |
| 30 seconds after the last answer, or at once when the questions end | Contradiction check |
| 10 seconds after the last decision | Glossary and summary |
| The questions end | Precise description, which waits for a confirmation |
| A message in a discussion | The reply |
| 5 seconds after the last change of the description images | Image notes, only with a local model that reads images |

- [pipeline.ts](src/features/automation/pipeline.ts) decides from the state of the idea, not from the last event. A job that failed or that the user stopped does not start again by itself.
- An automatic job shows one line in the wizard, with its time and a stop button. Glossary, summary and title run silently, and only the queue shows them.
- A job does not start when its price is unknown or when it could exceed the budget. One notice then tells that the automation stopped, and the buttons with a price stay.
- When a model runs on this device, it does the small jobs for free. Without one they go to the provider, inside the budget. Topic tags, embeddings and image notes run by themselves only on the device.
- Local jobs run one at a time. **Išplėstiniai → Darbas šiame įrenginyje** sets whether they pause in a hidden tab and at a low battery. Jobs at a provider always continue.
- **DI darbai** in the header shows the queue, and each job has a stop button. A job whose inputs changed is replaced by a new one.
- **Išplėstiniai** has a trigger for each job: **Rankinis** (button only), **Automatinis** or **Išjungtas** (not offered).

### Offline models

You choose the model that runs on your device in **Nustatymai → Pagrindiniai → Išplėstiniai → Šio įrenginio modeliai**. The choice belongs to this device and does not sync. The size of the downloaded models and the button to delete them stay outside **Išplėstiniai**.

- The list first shows the models that were tried with this app: Qwen3.5 0.8B, 2B, 4B and 9B, and Gemma 4 E2B and E4B. A search by name, or by `vision`, also covers the live [Transformers.js list on Hugging Face](https://huggingface.co/models?library=transformers.js).
- Each model has a badge for this device, from the limits that the browser reports. The badge is an advice. Only a missing WebGPU, or a buffer above the limit of the browser, blocks a model.
- WebGPU does not tell the memory of the graphics card. The memory needs in the list are estimates.
- The first job with a model asks before the download and shows its size. Several models can stay on the device.
- The card of the model shows the progress of its download. On other screens a small chip shows the percent and opens that card. Models download one at a time, also when the app is open in several tabs.
- A download that stops keeps its files, and the card shows their size. **Tęsti** continues after them, and **Ištrinti** deletes them. A short loss of the network repairs itself.
- A model that fails to load, or that stops the tab, is marked with its error. The app then goes back to a model that worked, and does not try the failed one until you pick it again.
- Until you choose, the app uses Qwen3.5 4B, 2B or 0.8B, by the capabilities of the device.

[Multilingual E5 small](https://huggingface.co/Xenova/multilingual-e5-small) compares decisions. It uses about 135 MB and runs on the processor through WASM. Without WebGPU the local tier is off, and Auto uses the cheaper API for internal tasks.

Two libraries run the models: Transformers.js for most of them, and [WebLLM](https://github.com/mlc-ai/web-llm) for Qwen3.5 9B, which has no build that Transformers.js can load.

Inference runs in a cancellable dedicated worker. Model files stay in the browser Cache API. Removing a model deletes its files on this device. For offline use, install from a production build while online so the service worker can save the inference runtime as well. An escalation to an API needs a connection.

### Cost accounting

Every call saves its amount in the job log. Nullable fields preserve existing rows. **Automatika ir biudžetas** shows what this month cost, as one rounded number, and warns with a fix when a price is unknown. The split by job kind and by idea is in **Išplėstiniai**. A price is unknown when the model is not in the price table or the provider sent no usage. When the usage leaves out the input tokens, the app takes the total without the thoughts and the answer, and marks the input as derived (**išvestinė**). Local calls, result cache hits, `:free` models and requests that the provider refused cost zero. Web search is off for `:free` models, because OpenRouter charges for it separately. Each estimate uses up to 20 recent priced calls for that job kind, tier and model, excluding cache hits. With no history it uses 1,500 input and up to 600 output tokens at the configured rate. OpenRouter estimates work differently, see below. The budget warns at 80%, and months are in UTC. Stats reports the mean absolute error of the estimates in euros. The table of AI jobs shows the share of thoughts in all tokens, and the average thoughts of a request next to its limit.

[prices.ts](src/features/costs/prices.ts) records effective dates and USD rates per million tokens from [OpenAI](https://developers.openai.com/api/docs/pricing), [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) and [Google](https://aistudio.google.com/docs/pricing). Set custom input, cached input and output rates in euros in the price table, under **Tarifai**. Each new call stores its price version and computed amount. Future changes leave historical totals intact. Provider invoices may differ due to exchange rates, search fees, taxes or discounts.

**OpenRouter prices.** With OpenRouter as the provider, the app downloads the public [model catalog](https://openrouter.ai/api/v1/models) and keeps a copy for 24 hours. The providers of the selected model, and their prices, come from its `endpoints` address. Without a connection the app uses the saved copy and shows its age. Without a copy you type the model id.

- Selecting a model saves its price with the date (`priceSnapshot`). A later price change adds a new row and does not change the old one.
- An estimate uses the input tokens of recent jobs of the same kind, the output cap of the job, and the cache price for the cached share. It is a range when providers have different prices. The cap is an upper limit, so the real cost is usually lower.
- The job log saves the charge that OpenRouter reports, in dollars. Without a reported charge the app multiplies the tokens by the saved price and marks the amount as derived.
- The cost stays unknown only when a request to OpenRouter got no answer, for example after a lost connection. OpenRouter can still charge for it.
- The range leaves out opt-in service tiers (`flex`, `priority`). Estimates leave out web search fees and the special prices for long prompts or certain hours.

**Currency.** Dollars are the saved truth for each priced call. Euros on the screen use the daily reference rate of the [European Central Bank](https://data-api.ecb.europa.eu), or your own rate from the price table. Stats show the rate and its date. A new rate changes only what the screen shows. Calls from before this feature, and prices that you entered in euros, keep their saved euros.

### Why there are no subscriptions

- [Anthropic](https://code.claude.com/docs/en/legal-and-compliance) and [Google](https://antigravity.google/terms) do not let other apps use a subscription login, also when it stays on the user's device.
- [OpenAI](https://developers.openai.com/siwc/token-sharing-open-source) allows it only when the app runs on the user's own computer. A hosted app must complete OpenAI's interest form first.

### Keys

- Keys are rows in the Evolu database of the browser. They sync to the user's other devices with end-to-end encryption, so the relay cannot read them.
- Keys are not part of exports, backups or job logs.
- Evolu keeps the history of deleted rows. To stop a key for certain, revoke it at the provider.
- The recovery phrase opens everything, including the keys. Keep it like a password.
- The security policy lets the page run only its own scripts. It allows connections to any `https` address, because users can enter their own AI service.

## More devices

**Nustatymai → Duomenys** offers two ways:

- **QR code.** Scan it with the phone camera. The link holds a 22-character code, works once and expires after 2 minutes. The browser encrypts the account data with a key made from that code. The server keeps only the encrypted text, in memory. The code follows `#` in the link, so it does not reach the server with the page request.
- **Recovery phrase.** It works without the app server's help, also after you lose every device.

A restart of the app server cancels QR codes that are still open. Run one instance of the app, because codes are not shared between instances.

## Backup

- **Atsisiųsti kopiją** saves all tables and images in one JSON file, without keys and without deleted items. **Atkurti iš kopijos** shows a preview first. The same file can be imported again without making copies.
- Back up the volume of the relay too if you want to keep the sync history. Without the relay, each device still has all of its data.

## Structure

| Folder | Content |
| --- | --- |
| `src/shared` | Common facts: statuses, limits, providers, the API contract, secret removal |
| `src/server` | Bun server, oRPC router, pairing store |
| `src/features/ai` | AI requests from the browser, with one adapter for each provider |
| `src/features/routing`, `local`, `costs` | Policy and generation controls, model workers, pricing and cost views |
| `src/features/jobs`, `automation` | The job queue and its status, and the events that start jobs automatically |
| `src/db` | Evolu schema and queries |
| `src/features/wizard` | The path of an idea: its next step, its progress and one screen for each step |
| `src/features/<domain>` | One folder per domain, with its logic, store and components |
| `src/app` | Shell, routes, theme, update handling |
| `src/components` | shadcn/ui parts and the Markdown editor and viewer |
| `build` | Production build and the Evolu worker files |
| `scripts` | Development start script |
| `tests`, `tests/e2e` | Unit tests and browser tests |

### Data model

`idea` is the parent of `question`, `ideaComment`, `glossaryTerm`, `conflict`, `verificationItem`, `proposal`, `analysisReport`, `technologyItem`, `attachment` and `jobLog`. `comment` belongs to a question. `attachmentChunk` holds the bytes of an attachment in parts of 192 KB, because the relay limits the size of one change. `setting` and `credential` belong to the account.

## Design choices

- **Paid requests run in the service worker.** They are stored as `jobLog` rows. A reload does not cancel a request and does not send it again: the page runs the job from its start, and the worker returns the running or stored answer. The worker keeps the answer on the device, without the key, until a page collects it.
- **The browser limits background work.** After the last tab closes, the browser can stop the worker, usually within minutes. Such a job shows as interrupted and waits for the user, because a new request can cost money.
- **Stopping a job** changes its `jobLog` row, so it works from any tab or device. The stop button in the header stops all jobs. On a phone it is in the list **DI darbai**.
- **`bun dev` has no service worker.** There, requests run in the page, and a reload interrupts them.
- **The consistency check** combines deterministic rules with a model review. It highlights changed decisions and leaves discussions out.
- **The export** is built from data by code, not written by AI. An accepted correction from the analysis replaces only the description part, and it is dropped when the description or a decision changes.
- **Export warnings** tell about an unconfirmed description, an unread analysis, open questions, and conflicts that are open or not checked. Each one has its fix beside it. They never block a copy or a download, and they go to the file only when the user ticks the box.
- **A new notice replaces the last one of its type**, and an open dialog makes room for it. All notices go through `src/lib/notify.ts`.
- **The font is Noto Sans**, served by the app. Segoe UI draws the hook of "Į" so thin that the letter looks cut.
- **A finding that is imported again** after it was marked done goes back to waiting. A rejected finding stays rejected.
- **An archive is not a deletion.** An archived idea keeps everything, and **Grąžinti** brings it back.
- **Deleted ideas** go to the trash and can be restored.
- **Cards move** by drag, or by the status menu on the card and in the idea.
- **A phone shows one column at a time.** A swipe or the tabs above the board change it.
- **Images** are reduced to at most 2560 px when the user agrees. The thumbnail then shows both sizes. Identical files are stored once.
- **One image strip** serves a new idea, a description, a comment and a finding. A bad file stays in it with its reason. An image that is there already is reported and not added again.
- **Text alignment** is saved as `<p align="…">`, because Markdown has no alignment for paragraphs.
