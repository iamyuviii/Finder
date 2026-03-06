/**
 * LinkedIn Easy Apply automation
 * Handles the Easy Apply modal flow
 */

import { chromium, type Page, type Locator } from "@playwright/test";
import { existsSync, mkdirSync } from "fs";
import { resolve } from "path";
import type { ApplyResult, JobListing } from "../types";

const DEBUG_DIR = resolve(process.cwd(), ".apply-debug");

export interface ApplyOptions {
  jobs: JobListing[];
  headless?: boolean;
  /** Path to saved session - use after `npm run linkedin:login` */
  storageStatePath?: string;
  /** Phone number for applications (required by many forms) */
  phone?: string;
  /** Called after each application attempt */
  onProgress?: (result: ApplyResult) => void;
}

/* ---------- helpers ---------- */

const log = (tag: string, msg: string) =>
  console.log(`[apply][${tag}] ${msg}`);

/** Save a screenshot for debugging when something fails */
async function debugScreenshot(page: Page, name: string) {
  try {
    mkdirSync(DEBUG_DIR, { recursive: true });
    const ts = Date.now();
    await page.screenshot({ path: resolve(DEBUG_DIR, `${name}-${ts}.png`), fullPage: false });
    log("debug", `Screenshot saved: .apply-debug/${name}-${ts}.png`);
  } catch {
    // ignore screenshot failures
  }
}

/** Dump all visible clickable elements (buttons AND links) to the console for debugging */
async function debugClickables(page: Page) {
  try {
    const items = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('button, a, [role="button"]'));
      return els.map((el) => ({
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || "").replace(/\s+/g, " ").trim().substring(0, 80),
        ariaLabel: el.getAttribute("aria-label"),
        href: (el as HTMLAnchorElement).href?.substring(0, 120) || null,
        visible: (el as HTMLElement).offsetParent !== null,
      }));
    });
    const visible = items.filter((b) => b.visible);
    log("debug", `Visible clickables (${visible.length}):\n${visible.map((b) => `  - <${b.tag}> "${b.text}" aria-label="${b.ariaLabel}"${b.href ? ` href="${b.href}"` : ""}`).join("\n")}`);
  } catch {
    log("debug", "Could not enumerate clickables");
  }
}

/** Dismiss cookie banners, messaging overlays, notification prompts, etc. */
async function dismissOverlays(page: Page) {
  // --- Close the messaging widget (bottom-right in screenshot) ---
  // This overlay intercepts clicks on the main page
  try {
    // Try to minimize / close the messaging overlay
    const msgCloseSelectors = [
      '.msg-overlay-bubble-header__control--close-btn',
      'button[data-control-name="overlay.close_overlay"]',
      '.msg-overlay-bubble-header button[aria-label*="close" i]',
      '.msg-overlay-bubble-header button[aria-label*="minimize" i]',
      '.msg-overlay-list-bubble button[aria-label*="close" i]',
      '.msg-overlay-list-bubble button[aria-label*="minimize" i]',
    ];
    for (const sel of msgCloseSelectors) {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 500 }).catch(() => false)) {
        await btn.click({ force: true, timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);
        log("overlay", `Closed messaging widget: ${sel}`);
      }
    }
  } catch {
    // ignore
  }

  // --- Also try to remove the messaging widget entirely via JS ---
  try {
    await page.evaluate(() => {
      const msgOverlays = document.querySelectorAll(
        '.msg-overlay-list-bubble, .msg-overlay-bubble-header, aside.msg-overlay-container, [class*="msg-overlay"]'
      );
      msgOverlays.forEach((el) => {
        (el as HTMLElement).style.display = "none";
      });
    });
  } catch {
    // ignore
  }

  const overlaySelectors = [
    // Cookie-consent / GDPR banners
    'button[action-type="DENY"]',
    'button:has-text("Reject")',
    'button:has-text("Accept cookies")',
    'button:has-text("Accept & Close")',
    // Notification prompts
    'button[aria-label="Dismiss"]',
    'button[aria-label="Close"]',
    // Premium upsell banners
    'button:has-text("Not now")',
    'button:has-text("No thanks")',
  ];
  for (const sel of overlaySelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 500 }).catch(() => false)) {
        await btn.click({ force: true, timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    } catch {
      // ignore
    }
  }
}

/** Wait for the job detail page to render (the right panel with apply button). */
async function waitForJobDetail(page: Page) {
  // First, wait for network to settle — the Easy Apply button is rendered by JS
  // after LinkedIn's API calls finish.
  try {
    await page.waitForLoadState("networkidle", { timeout: 15000 });
  } catch {
    log("wait", "networkidle timed out, continuing anyway");
  }

  // Now look for known detail-page markers
  const detailSelectors = [
    ".jobs-unified-top-card",
    ".job-details-jobs-unified-top-card__container--two-pane",
    ".jobs-details__main-content",
    ".jobs-details-top-card",
    ".job-details-segment-top-card",
    'button.jobs-apply-button',
    'button:has-text("Easy Apply")',
  ];
  for (const sel of detailSelectors) {
    try {
      await page.waitForSelector(sel, { timeout: 4000 });
      log("wait", `Job detail ready: ${sel}`);
      return;
    } catch {
      continue;
    }
  }

  // Role-based fallback — look for any button OR link with "apply" in its accessible name
  for (const role of ["link", "button"] as const) {
    try {
      const applyEl = page.getByRole(role, { name: /apply/i }).first();
      await applyEl.waitFor({ state: "visible", timeout: 5000 });
      log("wait", `Job detail ready (found Apply via getByRole('${role}'))`);
      return;
    } catch {
      continue;
    }
  }

  // Also check for the Easy Apply <a> tag directly
  try {
    await page.waitForSelector('a[aria-label*="Easy Apply" i]', { timeout: 5000 });
    log("wait", "Job detail ready (found <a> with aria-label Easy Apply)");
    return;
  } catch {
    // proceed anyway
  }

  // Last resort: just give the SPA a few more seconds
  log("wait", "No known detail selectors found, waiting 5s for SPA render");
  await page.waitForTimeout(5000);
}

/** Check if the user has already applied to this job. */
async function isAlreadyApplied(page: Page): Promise<boolean> {
  const markers = [
    page.locator('span:has-text("Applied")').first(),
    page.locator('li-icon[type="success-pebble-icon"]').first(),
    page.locator('.jobs-details-top-card__apply-status').first(),
  ];
  for (const m of markers) {
    if (await m.isVisible({ timeout: 800 }).catch(() => false)) {
      return true;
    }
  }
  return false;
}

/**
 * Click the Easy Apply / Apply element.
 *
 * IMPORTANT: LinkedIn renders Easy Apply as an <a> tag, NOT a <button>.
 * The element looks like:
 *   <a aria-label="Easy Apply to this job" href=".../apply/?openSDUIApplyFlow=true&...">
 *     <span><svg>...</svg><span>Easy Apply</span></span>
 *   </a>
 *
 * All strategies search both <a> and <button> elements, plus [role="button"].
 */
async function clickEasyApply(page: Page): Promise<boolean> {
  // Scroll to top so the apply element is in view
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);

  // Dismiss any overlays that might intercept the click
  await dismissOverlays(page);
  await page.waitForTimeout(400);

  // Helper: attempt to click a locator with force:true
  const forceClick = async (loc: Locator, label: string): Promise<boolean> => {
    try {
      if (!(await loc.isVisible({ timeout: 2000 }).catch(() => false))) return false;
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      await loc.click({ force: true, timeout: 5000 });
      log("click", `Clicked via ${label}`);
      return true;
    } catch (e) {
      log("click", `${label} threw: ${(e as Error)?.message?.substring(0, 80)}`);
      return false;
    }
  };

  // ============================================================
  // Strategy 1: <a> tag with aria-label containing "Easy Apply"
  // This is how LinkedIn renders it as of 2025-2026.
  // ============================================================
  if (await forceClick(
    page.locator('a[aria-label*="Easy Apply" i]').first(),
    'CSS: a[aria-label*="Easy Apply"]'
  )) return true;

  // Strategy 1b: <a> whose href contains /apply/ and openSDUIApplyFlow
  if (await forceClick(
    page.locator('a[href*="/apply/"][href*="openSDUIApplyFlow"]').first(),
    'CSS: a[href*="/apply/"][href*="openSDUIApplyFlow"]'
  )) return true;

  // ============================================================
  // Strategy 2: Role-based (searches both links and buttons)
  // ============================================================
  for (const role of ["link", "button"] as const) {
    if (await forceClick(
      page.getByRole(role, { name: /easy\s*apply/i }).first(),
      `getByRole("${role}", "Easy Apply")`
    )) return true;
  }

  // ============================================================
  // Strategy 3: CSS selectors for both <a> and <button>
  // ============================================================
  const cssSelectors = [
    // <a> selectors
    'a:has-text("Easy Apply")',
    'a[aria-label*="Apply" i]',
    'a[href*="/apply/"]',
    // <button> selectors (older LinkedIn layout)
    'button.jobs-apply-button',
    '.jobs-apply-button--top-card button',
    'button:has-text("Easy Apply")',
    'button:has-text("Apply now")',
    'button[aria-label*="Easy Apply" i]',
    'button[aria-label*="Apply" i]',
    // [role="button"] selectors
    '[role="button"]:has-text("Easy Apply")',
    '[role="button"][aria-label*="Easy Apply" i]',
  ];
  for (const sel of cssSelectors) {
    if (await forceClick(page.locator(sel).first(), `CSS: ${sel}`)) return true;
  }

  // ============================================================
  // Strategy 4: Scan ALL clickable elements (a, button, [role="button"])
  // ============================================================
  try {
    const allClickables = page.locator('a, button, [role="button"]');
    const count = await allClickables.count();
    log("click", `Scanning ${count} clickable elements for Apply text...`);

    // First pass: "Easy Apply"
    for (let i = 0; i < count; i++) {
      const el = allClickables.nth(i);
      try {
        if (!(await el.isVisible())) continue;
        const text = (await el.textContent())?.replace(/\s+/g, " ").trim() || "";
        const ariaLabel = (await el.getAttribute("aria-label")) || "";
        const href = (await el.getAttribute("href")) || "";
        const combined = `${text} ${ariaLabel} ${href}`;
        if (/easy\s*apply/i.test(combined) || /\/apply\/.*openSDUIApplyFlow/i.test(href)) {
          await el.scrollIntoViewIfNeeded().catch(() => {});
          await el.click({ force: true, timeout: 5000 });
          log("click", `Clicked element[${i}] via scan: <${await el.evaluate(e => e.tagName)}> "${text.substring(0, 50)}"`);
          return true;
        }
      } catch {
        continue;
      }
    }

    // Second pass: any "Apply" (less strict, exclude Save/Follow)
    for (let i = 0; i < count; i++) {
      const el = allClickables.nth(i);
      try {
        if (!(await el.isVisible())) continue;
        const text = (await el.textContent())?.replace(/\s+/g, " ").trim() || "";
        const ariaLabel = (await el.getAttribute("aria-label")) || "";
        const combined = `${text} ${ariaLabel}`;
        if (/\bapply\b/i.test(combined) && !/save|follow|dismiss|interested/i.test(combined)) {
          await el.scrollIntoViewIfNeeded().catch(() => {});
          await el.click({ force: true, timeout: 5000 });
          log("click", `Clicked element[${i}] via loose scan: "${text.substring(0, 50)}"`);
          return true;
        }
      } catch {
        continue;
      }
    }
  } catch {
    // ignore
  }

  // ============================================================
  // Strategy 5: Coordinate-based mouse click on any Apply element
  // ============================================================
  try {
    const box = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('a, button, [role="button"]'));
      for (const el of els) {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        const ariaLabel = el.getAttribute("aria-label") || "";
        const href = (el as HTMLAnchorElement).href || "";
        const combined = `${text} ${ariaLabel} ${href}`;
        const isApply = /easy\s*apply/i.test(combined) || /\/apply\/.*openSDUIApplyFlow/i.test(href);
        if (isApply && (el as HTMLElement).offsetParent !== null) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, text: text.substring(0, 60) };
          }
        }
      }
      return null;
    });
    if (box) {
      log("click", `Coordinate click at (${Math.round(box.x)}, ${Math.round(box.y)}) on: "${box.text}"`);
      await page.mouse.click(box.x, box.y);
      await page.waitForTimeout(800);
      return true;
    }
  } catch {
    // ignore
  }

  // ============================================================
  // Strategy 6: Direct navigation — extract the apply href and goto it
  // ============================================================
  try {
    const applyUrl = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/apply/"]'));
      for (const a of links) {
        const href = (a as HTMLAnchorElement).href;
        if (/openSDUIApplyFlow|easy.?apply/i.test(href) || /\/apply\//i.test(href)) {
          return href;
        }
      }
      return null;
    });
    if (applyUrl) {
      log("click", `Direct navigation to apply URL: ${applyUrl.substring(0, 100)}`);
      await page.goto(applyUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
      return true;
    }
  } catch {
    // ignore
  }

  // ============================================================
  // Strategy 7: Focus + Enter on the apply element
  // ============================================================
  try {
    const focused = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('a, button, [role="button"]'));
      for (const el of els) {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        const ariaLabel = el.getAttribute("aria-label") || "";
        if (/easy\s*apply|\bapply\b/i.test(`${text} ${ariaLabel}`) && !/save|follow|dismiss|interested/i.test(text) && (el as HTMLElement).offsetParent !== null) {
          (el as HTMLElement).focus();
          return text.substring(0, 60);
        }
      }
      return null;
    });
    if (focused) {
      log("click", `Focus+Enter on: "${focused}"`);
      await page.keyboard.press("Enter");
      return true;
    }
  } catch {
    // ignore
  }

  // All strategies failed — dump debug info
  log("click", "ALL strategies FAILED to click Easy Apply");
  await debugClickables(page);
  await debugScreenshot(page, "easy-apply-not-found");
  return false;
}

/**
 * Wait for the Easy Apply modal/dialog to appear after clicking the button.
 * Returns true if the modal was detected.
 */
async function waitForApplyModal(page: Page): Promise<boolean> {
  // Strategy 1: role-based
  try {
    const dialog = page.getByRole("dialog").first();
    await dialog.waitFor({ state: "visible", timeout: 8000 });
    log("modal", "Modal detected via getByRole('dialog')");
    return true;
  } catch {
    // continue
  }

  // Strategy 2: CSS selectors
  const modalSelectors = [
    '.jobs-easy-apply-modal',
    '.jobs-easy-apply-content',
    'div[data-test-modal-id="easy-apply-modal"]',
    '[aria-labelledby="jobs-apply-header"]',
    '.artdeco-modal--layer-default',
    '.artdeco-modal__content',
    'div[role="dialog"]',
    '.artdeco-modal',
    // 2025-2026 alternate structures
    'div[class*="easy-apply"]',
    'div[class*="artdeco-modal"]',
  ];
  for (const sel of modalSelectors) {
    try {
      await page.waitForSelector(sel, { timeout: 3000 });
      log("modal", `Modal detected via CSS: ${sel}`);
      return true;
    } catch {
      continue;
    }
  }

  // Strategy 3: check if the URL changed (some apply flows navigate to a new page)
  const currentUrl = page.url();
  if (/\/easy-apply\/|\/apply\//i.test(currentUrl)) {
    log("modal", `Apply flow detected via URL: ${currentUrl}`);
    return true;
  }

  log("modal", "Modal NOT detected after clicking Easy Apply");
  await debugScreenshot(page, "modal-not-found");
  return false;
}

/**
 * Dismiss / close the apply modal so the next job isn't blocked.
 */
async function dismissApplyModal(page: Page) {
  const closeSelectors = [
    'button[aria-label="Dismiss"]',
    'button[aria-label="Close"]',
    '.artdeco-modal__dismiss',
    '.artdeco-modal button[data-test-modal-close-btn]',
  ];
  for (const sel of closeSelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await btn.click({ timeout: 2000 });
        await page.waitForTimeout(500);
        break;
      }
    } catch {
      continue;
    }
  }
  // LinkedIn shows a "Discard" confirmation after closing the modal
  const discardBtn = page.locator(
    'button:has-text("Discard"), button[data-control-name="discard_application_confirm_btn"]'
  ).first();
  if (await discardBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await discardBtn.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(500);
  }
}

/**
 * Fill all visible form fields in the current Easy Apply step.
 * Handles: text inputs, phone, select dropdowns, radio buttons, textareas.
 */
async function fillFormFields(page: Page, phone?: string) {
  // --- Phone ---
  if (phone) {
    const phoneInput = page.locator(
      'input[type="tel"], input[id*="phone" i], input[name*="phone" i], input[placeholder*="phone" i], input[aria-label*="phone" i]'
    ).first();
    if (await phoneInput.isVisible().catch(() => false)) {
      const val = await phoneInput.inputValue().catch(() => "");
      if (!val?.trim()) {
        await phoneInput.fill(phone);
        await page.waitForTimeout(300);
      }
    }
  }

  // --- Empty required text / number inputs ---
  // LinkedIn marks required fields with an asterisk in the label or aria-required
  const textInputs = page.locator(
    '.jobs-easy-apply-modal input[type="text"], .jobs-easy-apply-modal input[type="number"], .jobs-easy-apply-modal input[type="email"], .artdeco-modal input[type="text"], .artdeco-modal input[type="number"], div[role="dialog"] input[type="text"], div[role="dialog"] input[type="number"]'
  );
  const inputCount = await textInputs.count().catch(() => 0);
  for (let i = 0; i < inputCount; i++) {
    const input = textInputs.nth(i);
    try {
      if (!(await input.isVisible())) continue;
      const val = await input.inputValue();
      if (val?.trim()) continue; // already filled

      // Try to derive a sensible default from the label / placeholder
      const label = await input.getAttribute("aria-label") || "";
      const placeholder = await input.getAttribute("placeholder") || "";
      const id = await input.getAttribute("id") || "";
      const hint = `${label} ${placeholder} ${id}`.toLowerCase();

      if (/city|location/i.test(hint)) {
        await input.fill(process.env.LINKEDIN_CITY || "New York");
      } else if (/year|experience/i.test(hint)) {
        await input.fill(process.env.LINKEDIN_YOE || "3");
      } else if (/salary|compensation|pay/i.test(hint)) {
        await input.fill("0"); // Prefer not to disclose
      } else if (/gpa|score/i.test(hint)) {
        await input.fill(process.env.LINKEDIN_GPA || "3.5");
      } else if (/linkedin|url|portfolio|website|github/i.test(hint)) {
        await input.fill(process.env.LINKEDIN_URL || "");
      }
      await page.waitForTimeout(200);
    } catch {
      continue;
    }
  }

  // --- Select / dropdown fields – pick first non-placeholder option ---
  const selects = page.locator(
    '.jobs-easy-apply-modal select, .artdeco-modal select, div[role="dialog"] select'
  );
  const selCount = await selects.count().catch(() => 0);
  for (let i = 0; i < selCount; i++) {
    try {
      const sel = selects.nth(i);
      if (!(await sel.isVisible())) continue;
      const current = await sel.inputValue().catch(() => "");
      if (current?.trim()) continue; // already has a value
      // Pick the first option that isn't empty / "Select an option"
      const options = await sel.locator("option").allTextContents();
      const firstReal = options.findIndex(
        (o) => o.trim() && !/select/i.test(o)
      );
      if (firstReal >= 0) {
        const optVal = await sel
          .locator("option")
          .nth(firstReal)
          .getAttribute("value");
        if (optVal) await sel.selectOption(optVal);
        await page.waitForTimeout(200);
      }
    } catch {
      continue;
    }
  }

  // --- Radio buttons – click the first unchecked radio group ---
  const radioGroups = page.locator(
    '.jobs-easy-apply-modal fieldset, .artdeco-modal fieldset, div[role="dialog"] fieldset'
  );
  const rgCount = await radioGroups.count().catch(() => 0);
  for (let i = 0; i < rgCount; i++) {
    try {
      const group = radioGroups.nth(i);
      if (!(await group.isVisible())) continue;
      const radios = group.locator('input[type="radio"]');
      const checked = await radios.evaluateAll((els: HTMLInputElement[]) =>
        els.some((e) => e.checked)
      );
      if (checked) continue; // already answered
      // Check the first radio (usually "Yes" for boolean questions)
      const first = radios.first();
      if (await first.isVisible().catch(() => false)) {
        await first.check({ force: true });
        await page.waitForTimeout(200);
      }
    } catch {
      continue;
    }
  }

  // --- Textareas – fill with a minimal answer if empty ---
  const textareas = page.locator(
    '.jobs-easy-apply-modal textarea, .artdeco-modal textarea, div[role="dialog"] textarea'
  );
  const taCount = await textareas.count().catch(() => 0);
  for (let i = 0; i < taCount; i++) {
    try {
      const ta = textareas.nth(i);
      if (!(await ta.isVisible())) continue;
      const val = await ta.inputValue();
      if (val?.trim()) continue;
      await ta.fill(
        process.env.LINKEDIN_COVER_NOTE ||
          "I am excited about this opportunity and believe my skills and experience make me a strong fit for this role."
      );
      await page.waitForTimeout(200);
    } catch {
      continue;
    }
  }

  // --- Checkboxes (e.g. "I agree to the terms") – check if unchecked ---
  const checkboxes = page.locator(
    '.jobs-easy-apply-modal input[type="checkbox"], .artdeco-modal input[type="checkbox"], div[role="dialog"] input[type="checkbox"]'
  );
  const cbCount = await checkboxes.count().catch(() => 0);
  for (let i = 0; i < cbCount; i++) {
    try {
      const cb = checkboxes.nth(i);
      if (!(await cb.isVisible())) continue;
      if (await cb.isChecked()) continue;
      await cb.check({ force: true });
      await page.waitForTimeout(200);
    } catch {
      continue;
    }
  }
}

/** Try to click a button matching one of the selectors. Returns true on success. */
async function tryClickButton(
  page: Page,
  selectors: string[],
  label: string
): Promise<boolean> {
  for (const sel of selectors) {
    try {
      const btn = page.locator(sel).first();
      if (!(await btn.isVisible({ timeout: 1200 }).catch(() => false))) continue;
      // Ensure the button is enabled (scroll it into view first)
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      const disabled = await btn.isDisabled().catch(() => true);
      if (disabled) {
        log(label, `Button visible but disabled: ${sel}`);
        continue;
      }
      await btn.click({ timeout: 3000 });
      log(label, `Clicked: ${sel}`);
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

/* ---------- main ---------- */

/**
 * Apply to a list of LinkedIn Easy Apply jobs
 * Note: User must be logged into LinkedIn - use persistent browser context
 * or inject cookies for session
 */
export async function applyToLinkedInJobs(
  options: ApplyOptions
): Promise<ApplyResult[]> {
  const { jobs, headless = true, storageStatePath, phone, onProgress } = options;

  const sessionPath = storageStatePath
    ? resolve(process.cwd(), storageStatePath)
    : resolve(process.cwd(), ".linkedin-session.json");

  const browser = await chromium.launch({
    headless,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const contextOptions: Parameters<typeof browser.newContext>[0] = {
    viewport: { width: 1280, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  };
  if (existsSync(sessionPath)) {
    contextOptions.storageState = sessionPath;
  }
  const context = await browser.newContext(contextOptions);

  const results: ApplyResult[] = [];
  const page = await context.newPage();

  try {
    for (const job of jobs) {
      const result: ApplyResult = {
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        success: false,
      };

      try {
        log(job.id, `Navigating to: ${job.title} @ ${job.company}`);

        // 1. Navigate and wait for the page to properly render
        await page.goto(job.url, {
          waitUntil: "domcontentloaded",
          timeout: 45000,
        });
        await waitForJobDetail(page);
        await dismissOverlays(page);

        // 2. Check if already applied
        if (await isAlreadyApplied(page)) {
          result.error = "Already applied";
          log(job.id, "Already applied – skipping");
          results.push(result);
          onProgress?.(result);
          continue;
        }

        // 3. Click Easy Apply
        const clicked = await clickEasyApply(page);
        if (!clicked) {
          // One more try: reload the page and wait longer
          log(job.id, "First attempt failed, reloading page...");
          await page.reload({ waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
          await page.waitForTimeout(3000);
          await dismissOverlays(page);
          const retryClick = await clickEasyApply(page);
          if (!retryClick) {
            result.error = "Easy Apply button not found (even after reload)";
            log(job.id, "Easy Apply button not found after retry");
            results.push(result);
            onProgress?.(result);
            continue;
          }
        }

        // 4. Wait for the modal to actually appear
        const modalVisible = await waitForApplyModal(page);
        if (!modalVisible) {
          result.error = "Apply modal did not appear after clicking Easy Apply";
          log(job.id, "Modal did not appear");
          await dismissApplyModal(page);
          results.push(result);
          onProgress?.(result);
          continue;
        }

        // 5. Step through the multi-page form
        let submitted = false;
        const maxSteps = 12;

        const submitSelectors = [
          'button[aria-label="Submit application"]',
          'button:has-text("Submit application")',
          'button[aria-label="Send application"]',
          'button.artdeco-button--primary:has-text("Submit")',
          'button:has-text("Submit")',
        ];

        const nextSelectors = [
          'button[aria-label="Continue to next step"]',
          'button.artdeco-button--primary:has-text("Next")',
          'button.artdeco-button--primary:has-text("Review")',
          'button:has-text("Next")',
          'button:has-text("Review")',
          'button:has-text("Continue")',
        ];

        for (let step = 0; step < maxSteps; step++) {
          await page.waitForTimeout(1200);

          // Try to fill all form fields on this step
          await fillFormFields(page, phone || process.env.LINKEDIN_PHONE);
          await page.waitForTimeout(600);

          // Check for submit button first
          if (await tryClickButton(page, submitSelectors, "submit")) {
            submitted = true;
            await page.waitForTimeout(3000);

            // Some forms show a final confirmation – check for "Done" button
            const doneBtn = page.locator(
              'button:has-text("Done"), button[aria-label="Done"]'
            ).first();
            if (await doneBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
              await doneBtn.click().catch(() => {});
            }
            break;
          }

          // Otherwise click Next / Review
          const clickedNext = await tryClickButton(page, nextSelectors, "next");
          if (!clickedNext) {
            // Buttons may be disabled because required fields are missing.
            // Try filling again (some fields appear after interaction) then retry.
            await fillFormFields(page, phone || process.env.LINKEDIN_PHONE);
            await page.waitForTimeout(800);
            const retry = await tryClickButton(page, [...submitSelectors, ...nextSelectors], "retry");
            if (!retry) {
              log(job.id, `Stuck at step ${step + 1} – no clickable button`);
              break;
            }
            if (submitSelectors.some((s) =>
              page.locator(s).first().isVisible({ timeout: 500 }).catch(() => false)
            )) {
              submitted = true;
              await page.waitForTimeout(3000);
              break;
            }
          }

          await page.waitForTimeout(1500);
        }

        result.success = submitted;
        if (!submitted) {
          result.error = "Could not complete application flow";
          log(job.id, "Failed to submit");
          // Clean up: close the modal so next job isn't blocked
          await dismissApplyModal(page);
        } else {
          log(job.id, "Successfully submitted!");
        }
      } catch (err) {
        result.error = err instanceof Error ? err.message : "Unknown error";
        log(job.id, `Error: ${result.error}`);
        // Attempt to close any open modals
        await dismissApplyModal(page).catch(() => {});
      }

      results.push(result);
      onProgress?.(result);
      await page.waitForTimeout(2500); // Rate limit between applications
    }

    return results;
  } finally {
    await browser.close();
  }
}
