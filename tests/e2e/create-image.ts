import type { Browser } from "playwright";

/** A real picture with detail, so that its size and thumbnail behave as in daily use. */
export const createImage = async (
  browser: Browser,
  width: number,
  height: number,
): Promise<Buffer> => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<body style="margin:0;height:100vh;background:conic-gradient(teal,gold,crimson,teal);display:grid;place-items:center;font:80px sans-serif;color:#fff">${width} × ${height}</body>`,
  );
  const image = await page.screenshot({ type: "png" });
  await page.close();
  return image;
};
