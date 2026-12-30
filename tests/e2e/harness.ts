import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import recordedRate from "../fixtures/ecb-usd-rate.json";

export const DESKTOP = { width: 1280, height: 800 };
export const PHONE = { width: 390, height: 844 };
const MIN_TOUCH_TARGET = 44;
const OPEN_ANIMATION_MS = 500;

export interface CheckResult {
  readonly name: string;
  readonly isPassed: boolean;
  readonly detail: string;
}

export const results: CheckResult[] = [];
export const check = (name: string, isPassed: boolean, detail: unknown = ""): void => {
  results.push({ name, isPassed, detail: String(detail) });
  console.log(`${isPassed ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  (${detail})`}`);
};

/** Chrome is already on developer machines, so the test does not download a browser. */
export const openBrowser = (): Promise<Browser> => chromium.launch({ channel: "chrome" });

export const problems: string[] = [];
export const newDevice = async (
  browser: Browser,
  name: string,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<{ context: BrowserContext; page: Page }> => {
  const context = await browser.newContext({
    viewport: DESKTOP,
    locale: "lt-LT",
    ...options,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Amounts in euros must not depend on the day of the test.
  await context.route("https://data-api.ecb.europa.eu/**", (route) =>
    route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: recordedRate }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${name}: ${message.text().slice(0, 300)}`);
  });
  return { context, page };
};

/** Finds what a person would notice: sideways scrolling and controls that are hard to touch. */
const auditLayout = (page: Page) =>
  page.evaluate((minimum) => {
    const { scrollWidth, clientWidth } = document.documentElement;
    const small = [
      ...document.querySelectorAll<HTMLElement>(
        "button, a[href], input, textarea, [role=switch], [role=checkbox]",
      ),
    ]
      .filter((element) => {
        const { width, height } = element.getBoundingClientRect();
        if (
          width === 0 ||
          height === 0 ||
          element.closest("[aria-hidden=true], [data-sonner-toaster]")
        )
          return false;
        // A label or a stretched link makes the touch area larger than the control itself.
        if (element.closest("label"))
          return element.closest("label")!.getBoundingClientRect().height < minimum;
        if (element.closest(".markdown, .markdown-inline, .tiptap")) return false;
        const isStretched = getComputedStyle(element, "::after").position === "absolute";
        return !isStretched && (height < minimum - 0.5 || width < minimum - 0.5);
      })
      .map((element) => {
        const { width, height } = element.getBoundingClientRect();
        return `${element.tagName} "${(element.ariaLabel ?? element.textContent ?? "").trim().slice(0, 30)}" ${Math.round(width)}x${Math.round(height)}`;
      });
    // A window that hides its overflow must not hold more than it shows, or the focus scrolls it.
    const hidden = [...document.querySelectorAll<HTMLElement>("[role=dialog]")]
      .filter((dialog) => getComputedStyle(dialog).overflowY === "hidden")
      .flatMap((dialog) => {
        const { bottom } = dialog.getBoundingClientRect();
        if (dialog.scrollHeight <= dialog.clientHeight + 1) return [];
        const outside = [...dialog.querySelectorAll<HTMLElement>("*")]
          .filter((element) => element.offsetParent === dialog || element.parentElement === dialog)
          .filter((element) => element.getBoundingClientRect().bottom > bottom + 1)
          .map((element) => `${element.tagName}.${element.className.toString().slice(0, 60)}`);
        return [`${dialog.scrollHeight - dialog.clientHeight}px: ${outside.join(", ")}`];
      });
    return { overflow: scrollWidth - clientWidth, small: [...new Set(small)], hidden };
  }, MIN_TOUCH_TARGET);

/** A busy computer opens a dialog slowly, and a control that still grows measures too small. */
export const waitForAnimations = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity);
    await Promise.allSettled(ending.map(({ finished }) => finished));
  });

export const outDir = path.resolve(process.env.E2E_OUT ?? "coverage/e2e");

const centre = (element: Element): void => element.scrollIntoView({ block: "center" });

export const createCamera = async () => {
  await mkdir(outDir, { recursive: true });
  const snap = async (page: Page, name: string): Promise<void> => {
    await page.waitForTimeout(OPEN_ANIMATION_MS);
    await waitForAnimations(page);
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
    const { overflow, small, hidden } = await auditLayout(page);
    if (hidden.length > 0) check(`layout ${name}: the window fits`, false, hidden.join("; "));
    if (overflow > 0) check(`layout ${name}: no sideways scroll`, false, `${overflow}px`);
    if (small.length > 0) check(`layout ${name}: touch targets`, false, small.join("; "));
  };
  /** Takes the same view at desktop and phone width. Another width can move the subject away. */
  return async (page: Page, name: string, subject?: Locator): Promise<void> => {
    const original = page.viewportSize() ?? DESKTOP;
    await page.setViewportSize(DESKTOP);
    await subject?.evaluate(centre);
    await snap(page, `${name}-desktop`);
    await page.setViewportSize(PHONE);
    await subject?.evaluate(centre);
    await snap(page, `${name}-phone`);
    await page.setViewportSize(original);
  };
};
