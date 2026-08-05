import puppeteer from "puppeteer-core";

export async function launchBrowser() {
  const browser = await puppeteer.launch({
    browser: "firefox",
    executablePath: "./firefox/firefox-bin",
    headless: true,
    args: ["--no-remote"],
    acceptInsecureCerts: true,
    env: {
      ...process.env,
      MOZ_DISABLE_CONTENT_SANDBOX: "1",
      MOZ_CRASHREPORTER_DISABLE: "1",
    },
  });

  const page = await browser.newPage();
  return { browser, page };
}
