/**
 * One-time LinkedIn login - saves session for search/apply.
 * Run: npm run linkedin:login
 * A browser will open. Log in to LinkedIn, then press Enter in the terminal.
 */

import "./../workers/load-env";
import { chromium } from "@playwright/test";
import { resolve } from "path";

const SESSION_PATH = resolve(process.cwd(), ".linkedin-session.json");

async function main() {
  console.log("Opening browser - please log in to LinkedIn...");
  console.log("After you see your LinkedIn feed or jobs page, return here and press Enter.\n");

  const browser = await chromium.launch({
    headless: false,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });

  const page = await context.newPage();
  await page.goto("https://www.linkedin.com/login", { waitUntil: "domcontentloaded" });

  // Wait for user to press Enter
  await new Promise<void>((resolvePromise) => {
    process.stdin.once("data", () => resolvePromise());
  });

  await context.storageState({ path: SESSION_PATH });
  console.log(`\nSession saved to .linkedin-session.json`);
  console.log("Search and auto-apply will now use your LinkedIn session.");
  await browser.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
