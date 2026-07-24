import { launchBrowser } from "./launchBrowser.ts";

const { browser, page } = await launchBrowser();
try {
  await page.goto("https://example.com", { waitUntil: "networkidle2", timeout: 30000 });
  const buf = await page.screenshot({ type: "png" });
  // Write raw PNG bytes to stdout
  process.stdout.write(Buffer.from(buf));
} finally {
  await browser.close();
}
