import { launchBrowser } from "./launchBrowser.ts";
import { mkdirSync, writeFileSync } from "fs";

const { browser, page } = await launchBrowser();
try {
  await page.goto("https://news.ycombinator.com", {
    waitUntil: "networkidle2",
    timeout: 30000,
  });

  const screenshotBuffer = await page.screenshot({
    type: "png",
    fullPage: true,
  });

  // Save screenshot to workflow_storage for the analysis step
  const today = new Date().toISOString().split("T")[0];
  const screenshotsDir = "/storage/workflow-storage/screenshots";
  mkdirSync(screenshotsDir, { recursive: true });
  
  const filepath = `${screenshotsDir}/${today}.png`;
  writeFileSync(filepath, Buffer.from(screenshotBuffer));
  console.error(`Saved screenshot to ${filepath}`);

  // Output the date so downstream knows which screenshot to analyze
  console.log(today);
} finally {
  await browser.close();
}
