/** Proves that sign-in and AI requests go from the browser to the provider, never through the app server. */
import type { BrowserContext, Page, Request } from "playwright";
import { check, createCamera, newDevice, PHONE, problems } from "./harness";
import { button } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const OAUTH_KEY = "sk-or-e2e-oauth-1234567890abcdef";
const MODEL = "anthropic/claude-opus-5.6";
const HTTP_UNAUTHORIZED = 401;
const capture = await createCamera();

interface KeyProvider {
  readonly name: string;
  readonly key: string;
  readonly keyHeader: string;
  readonly host: string;
}

const KEY_PROVIDERS: ReadonlyArray<KeyProvider> = [
  {
    name: "Anthropic",
    key: "sk-ant-e2e-1234567890abcdef",
    keyHeader: "x-api-key",
    host: "api.anthropic.com",
  },
  {
    name: "OpenAI",
    key: "sk-e2e-openai-1234567890abcdef",
    keyHeader: "authorization",
    host: "api.openai.com",
  },
  {
    name: "Google Gemini",
    key: "AIzaE2E1234567890abcdef1234",
    keyHeader: "x-goog-api-key",
    host: "generativelanguage.googleapis.com",
  },
];

const ANSWER = [
  {
    choices: [
      { index: 0, delta: { role: "assistant", content: '{"answer":"OK"}' }, finish_reason: null },
    ],
  },
  { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
]
  .map((chunk) => ({
    id: "1",
    object: "chat.completion.chunk",
    created: 1,
    model: MODEL,
    ...chunk,
  }))
  .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
  .join("");

/** Stands in for OpenRouter: agrees at once, trades the code for a key and answers. */
const fakeOpenRouter = async (context: BrowserContext): Promise<void> => {
  await context.route("https://openrouter.ai/**", (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case "/auth": {
        const back = `${url.searchParams.get("callback_url")}?code=e2e-code`;
        return route.fulfill({
          contentType: "text/html",
          body: `<a href="${back}">Authorize</a>`,
        });
      }
      case "/api/v1/auth/keys":
        return route.fulfill({ json: { key: OAUTH_KEY } });
      case "/api/v1/models":
        return route.fulfill({
          json: {
            data: [
              {
                id: MODEL,
                name: "Claude",
                pricing: { prompt: "0.000004", completion: "0.00002" },
                architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] },
                supported_parameters: ["tools", "structured_outputs"],
              },
            ],
          },
        });
      default:
        return route.fulfill({
          contentType: "text/event-stream",
          body: `${ANSWER}data: [DONE]\n\n`,
        });
    }
  });
};

const signInWithOpenRouter = async (context: BrowserContext, page: Page): Promise<void> => {
  await page.locator("#provider").click();
  await page.getByRole("option", { name: "OpenRouter" }).click();
  await page.getByRole("heading", { name: "API raktas" }).waitFor();
  check("choosing OpenRouter offers both ways in", context.pages().length === 1);
  await capture(page, "sign-in-two-ways");
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    button(page, "Prisijungti per OpenRouter").click(),
  ]);
  await popup.getByRole("link", { name: "Authorize" }).waitFor();
  check("the sign-in button opens the OpenRouter page in a window", popup.url().includes("/auth?"));
  const closed = popup.waitForEvent("close");
  await popup.getByRole("link", { name: "Authorize" }).click();
  await closed;
  await page.locator("code", { hasText: "cdef" }).waitFor();
  check("the window closes and the app has the key", true);
  await button(page, "Tikrinti ryšį").click();
  await page.getByText("Ryšys veikia").waitFor();
  check("the browser gets an answer straight from OpenRouter", true);
  await capture(page, "sign-in-openrouter");
};

const enterOwnKey = async (page: Page, provider: KeyProvider): Promise<void> => {
  const { name, key, keyHeader, host } = provider;
  const sent: Request[] = [];
  await page.context().route(`https://${host}/**`, (route) => {
    sent.push(route.request());
    return route.fulfill({
      status: HTTP_UNAUTHORIZED,
      json: {
        type: "error",
        error: { type: "x", code: HTTP_UNAUTHORIZED, message: "Fake refusal" },
      },
    });
  });
  await page.locator("#provider").click();
  await page.getByRole("option", { name, exact: true }).click();
  await button(page, `Atidaryti ${name} raktų puslapį`).waitFor();
  check(
    `${name}: no button promises a sign-in`,
    (await page.getByRole("button", { name: /Prisijungti/ }).count()) === 0,
  );
  await page.getByLabel("API raktas").fill(key);
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await button(page, "Tikrinti ryšį").click();
  await page.getByText("Ryšys neveikia").waitFor();
  const reason = (await page.getByRole("alert").first().textContent()) ?? "";
  const header = sent.length > 0 ? await sent.at(-1)!.headerValue(keyHeader) : null;
  check(`${name}: the browser sends the key to ${host}`, header?.includes(key) ?? false);
  check(
    `${name}: the app shows the provider's own reason`,
    reason.includes("Fake refusal") && reason.includes("nepriėmė rakto"),
    reason,
  );
};

const openKeyPage = async (context: BrowserContext, page: Page): Promise<void> => {
  await context.route("https://aistudio.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Keys</h1>" }),
  );
  await page.locator("summary", { hasText: "Keisti prieigą" }).click();
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    button(page, "Atidaryti Google Gemini raktų puslapį").click(),
  ]);
  await popup.getByRole("heading", { name: "Keys" }).waitFor();
  check("a provider without OAuth opens its key page in a window", true);
  check("that page has no access to the app", await popup.evaluate(() => window.opener === null));
  await popup.close();
};

const run = async ({ browser, url }: Stack): Promise<void> => {
  const { context, page } = await newDevice(browser, "phone", { viewport: PHONE });
  const keys = [OAUTH_KEY, ...KEY_PROVIDERS.map(({ key }) => key)];
  const leaks: string[] = [];
  context.on("request", (request) => {
    if (!request.url().startsWith(url)) return;
    const content = `${request.url()} ${JSON.stringify(request.headers())} ${request.postData() ?? ""}`;
    if (keys.some((key) => content.includes(key))) leaks.push(request.url());
  });
  await fakeOpenRouter(context);
  await page.goto(url);
  await button(page, "Nauja idėja").waitFor();
  await page.goto(`${url}/settings/ai`);
  await signInWithOpenRouter(context, page);
  for (const provider of KEY_PROVIDERS) await enterOwnKey(page, provider);
  await openKeyPage(context, page);
  await capture(page, "sign-in-key");
  check("no key ever reaches the app server", leaks.length === 0, leaks.join(", "));
  const blocked = problems.filter((problem) => problem.includes("Content Security Policy"));
  check("the security policy blocks no provider", blocked.length === 0, blocked.join("; "));
};

await runWithStack({ name: "sign-in", portOffset: 3, hasRelay: false }, run);
