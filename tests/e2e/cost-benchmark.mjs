import { encode } from "gpt-tokenizer/encoding/o200k_base";
import { chromium } from "playwright";
import {
  button,
  chooseAction,
  chooseTier,
  createIdeaNamed,
  decideByHand,
  openAdvancedSettings,
  openFold,
  setStatus,
} from "./page-actions.ts";
const scenarios = [
  ["Kas gali rezervuoti laiką?", "Rezervuoja tik registruoti nariai."],
  ["Kiek laiko galioja rezervacija?", "Rezervacija galioja 30 minučių."],
  ["Kada galima atšaukti?", "Atšaukti galima likus bent valandai."],
  ["Kaip priminti?", "Likus dienai siunčiamas el. laiškas."],
  ["Ką daryti, jei vėluoja?", "Vėluojant 15 minučių vieta atlaisvinama."],
  ["Kaip elgtis sutapus laikams?", "Sutapus laikams laimi pirma patvirtinta rezervacija."],
  ["Kokia laiko juosta?", "Laikas rodomas pagal Vilniaus laiko juostą."],
  ["Kas mato vardus?", "Vardus mato tik administratorius."],
  ["Ar leidžiama keisti laiką?", "Laiką keisti galima kartą."],
  ["Ką rodyti, jei nėra vietų?", "Nesant vietų rodoma artimiausia laisva diena."],
];
const questions = scenarios.map(([title, decision]) => ({
  title,
  body: "Įvertinkite taisyklę ir jos išimtis.",
  suggestedDecision: decision,
}));
const description = "## Rezervacija\n\n" + scenarios.map((x) => x[1]).join(" ");
const browser = await chromium.launch({ channel: "chrome" });
const port = 3194;
const baseline = process.env.BASELINE_DIST;
const url = "http://localhost:" + port;
async function run(before) {
  const rows = [];
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    acceptDownloads: true,
  });
  await ctx.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(7500);
  let count = 0;
  const provider = Bun.serve({
    port: 3195,
    async fetch(req) {
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "POST,GET,OPTIONS",
      };
      if (req.method === "OPTIONS") return new Response(null, { headers });
      if (req.method === "GET")
        return Response.json({ data: [{ id: "gpt-5.4-mini" }] }, { headers });
      const body = await req.json();
      const text = body.messages
        .map((m) =>
          typeof m.content === "string" ? m.content : m.content.map((c) => c.text).join(""),
        )
        .join("\n");
      let result, task;
      if (text.includes("proposedDescription")) {
        task = "discussion";
        result = { reply: "Reikia tikslinti rezervavimo taisykles.", proposedDescription: null };
      } else if (text.includes("ten distinct")) {
        task = "batch";
        result = {
          questions: questions.map(({ title, body: detail }) => ({ title, body: detail })),
        };
      } else if (text.includes("next_question") || text.includes("suggestedDecision")) {
        task = "question";
        result = { question: questions[count++] ?? null, glossary: [] };
      } else if (text.includes("affectedLabels")) {
        task = "consistency";
        result = { conflicts: [], affectedLabels: [] };
      } else if (text.includes("precise and complete")) {
        task = "precise";
        result = { description };
      } else throw new Error(text.slice(0, 200));
      const content = JSON.stringify(result);
      if (task === "precise" && !scenarios.every(([, decision]) => text.includes(decision)))
        throw new Error("Missing decision in prompt");
      const input = encode(text).length,
        output = encode(content).length;
      rows.push({ task, input, output, chars: text.length });
      console.log(before ? "before" : "after", task, input, output);
      const completion = { id: "1", object: "chat.completion", created: 1, model: "gpt-5.4-mini" };
      if (body.stream) {
        const event = (delta, finish_reason) =>
          "data: " +
          JSON.stringify({
            ...completion,
            object: "chat.completion.chunk",
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          "\n\n";
        return new Response(
          event({ role: "assistant", content }, null) + event({}, "stop") + "data: [DONE]\n\n",
          { headers: { ...headers, "content-type": "text/event-stream" } },
        );
      }
      return Response.json(
        {
          ...completion,
          choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
          usage: { prompt_tokens: input, completion_tokens: output },
        },
        { headers },
      );
    },
  });
  const server = Bun.spawn(["bun", "src/server/index.ts"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      EVOLU_RELAY_URL: "",
      DIST_DIR: before ? baseline : "dist",
    },
  });
  try {
    await Bun.sleep(700);
    await page.goto(url);
    if (before) await button(page, "Pradėti be DI").click();
    await page.goto(url + "/settings/ai");
    await page.locator("#provider").click();
    await page.getByRole("option", { name: /suderinamas/i }).click();
    await page.getByLabel("Adresas").fill("http://localhost:3195/v1");
    await page.getByLabel("API raktas").fill("local-fake");
    await page.getByRole("button", { name: "Įrašyti" }).last().click();
    await page.getByRole("button", { name: "Modelis", exact: true }).click();
    await button(page, "gpt-5.4-mini").click();
    if (!before) {
      await openAdvancedSettings(page);
      await page.getByText(/Lokalūs modeliai neveikia: naršyklė neturi WebGPU/).waitFor();
      await page.locator("summary", { hasText: "Tarifai" }).click();
      const form = page.locator("form").filter({ hasText: "Išsaugoti tarifus" }).first();
      for (const [i, n] of [0.675, 0.0675, 4.05].entries())
        await form.locator("input").nth(i).fill(String(n));
      await form.locator("button").click();
      await page.waitForTimeout(500);
    }
    await page.goto(url);
    await createIdeaNamed(page, "Laiko rezervacija", "Klientai rezervuoja laiką internetu.");
    await page.getByRole("link", { name: "Laiko rezervacija" }).click();
    if (!before) {
      await openFold(page, "Vidinis kontekstas");
      const context = page.locator("[data-fold=context]");
      await context.getByText("Auto: Pigus gpt-5.4-mini").first().waitFor();
      await button(page, "Generuoti · Vidinė santrauka · pakopa vienam kartui").click();
      if (await page.getByRole("menuitemradio", { name: "Lokalus" }).last().isEnabled())
        throw Error("local enabled without GPU");
      await page.keyboard.press("Escape");
      await chooseTier(page, "Generuoti · Vidinė santrauka", "Pagrindinis");
      await context.getByText(/^Pagrindinis gpt-5.4-mini/).waitFor();
      if (rows.length) throw Error("unrequested work");
    }
    await button(page, "Aptarti idėją").click();
    await page.getByText("Reikia tikslinti").waitFor();
    if (before) await button(page, /Į „Klausimai/).click();
    else {
      await setStatus(page, "Klausimai");
      await chooseAction(page, "Keli klausimai iš karto");
    }
    for (const [title, decision] of scenarios) {
      await page
        .locator('[data-question-status="open"]')
        .filter({ hasText: title })
        .first()
        .waitFor();
      await decideByHand(page, title, decision);
    }
    if (before)
      await page
        .getByRole("combobox", { name: "Būsena" })
        .filter({ hasText: "Paruošta" })
        .waitFor();
    if (before) {
      await page.locator("h3 button", { hasText: "Prieštaravimai" }).click();
      await button(page, "Tikrinti prieštaravimus").click();
      await page.getByText("Atvirų prieštaravimų nėra").waitFor();
    } else {
      await chooseAction(page, "Tikrinti prieštaravimus");
      await page
        .getByText(/Prieštaravimų patikra baigta/)
        .first()
        .waitFor();
      await setStatus(page, "Paruošta");
      await chooseAction(page, "Paruošti tikslų aprašymą");
    }
    await button(page, "Patvirtinti").click();
    await page.getByText("Aprašymas patvirtintas ir").waitFor();
    await button(page, "Eksportuoti").click();
    await page.getByTestId("export-preview").waitFor();
    {
      await page
        .getByRole("dialog")
        .last()
        .getByRole("button", { name: /Tikrinti prieštaravimus/ })
        .first()
        .click();
      await page
        .getByRole("dialog")
        .last()
        .getByRole("button", { name: /Tikrinti prieštaravimus/ })
        .first()
        .waitFor({ state: "detached" });
    }
    const preview = await page.getByTestId("export-preview").innerText();
    if (
      !scenarios.every(
        ([title, decision]) => preview.includes(decision) && !preview.includes(title),
      )
    )
      throw Error("missing decision or leaked question");
    console.log("clean export", preview.length);
    await page.keyboard.press("Escape");
    if (!before) {
      const total =
        rows
          .reduce((s, x) => s + (0.675 * x.input + 4.05 * x.output) / 1e6, 0)
          .toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " €";
      await openFold(page, "DI darbų žurnalas");
      const entries = page
        .locator("li strong")
        .filter({ hasText: "Pagrindinis · custom / gpt-5.4-mini" });
      await entries.nth(rows.length - 1).waitFor({ state: "attached" });
      const prices = (await entries.allTextContents()).map((s) => s.split(" · ")[2]).toSorted();
      const expected = rows
        .map(
          (x) =>
            ((0.675 * x.input + 4.05 * x.output) / 1e6).toLocaleString("lt-LT", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 6,
            }) + " €",
        )
        .toSorted();
      if (JSON.stringify(prices) !== JSON.stringify(expected))
        throw Error("Log costs: " + prices + " expected " + expected);
      await page.keyboard.press("Escape");
      await page
        .getByText("DI " + total, { exact: true })
        .first()
        .waitFor();
      await page.goto(url + "/settings/stats");
      await page.getByText(total, { exact: true }).first().waitFor();
      await page.getByLabel(/Mėnesio biudžetas/).fill("0.001");
      await page.getByLabel(/Mėnesio biudžetas/).blur();
      await page
        .getByText(/Išnaudota/)
        .first()
        .waitFor();
      await page.goto(url + "/settings/ai");
      await openAdvancedSettings(page);
      await page.locator("summary", { hasText: "Tarifai" }).click();
      const form = page.locator("form").filter({ hasText: "Išsaugoti tarifus" }).first();
      await form.locator("input").first().fill("999");
      await form.locator("button").click();
      await page.waitForTimeout(500);
      await page.goto(url + "/settings/stats");
      await page.getByText(total, { exact: true }).first().waitFor();
      console.log("Matching totals", total);
    }
    const grouped = Object.groupBy(rows, (r) => r.task);
    grouped.total = rows;
    for (const [task, list] of Object.entries(grouped)) {
      const input = list.reduce((s, x) => s + x.input, 0),
        output = list.reduce((s, x) => s + x.output, 0);
      console.log(task, list.length, input, output, (0.675 * input + 4.05 * output) / 1e6);
    }
    return rows.reduce((s, x) => s + 0.675 * x.input + 4.05 * x.output, 0) / 1e6;
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-900));
    throw e;
  } finally {
    await ctx.close();
    server.kill();
    await server.exited;
    await provider.stop(true);
  }
}
try {
  const before = baseline && (await run(true));
  const after = await run(false);
  if (baseline && after > before / 2) throw Error("Cost reduction below 50%");
} finally {
  await browser.close();
}
