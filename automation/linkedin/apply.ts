/**
 * LinkedIn Easy Apply automation
 * Handles the Easy Apply modal flow
 * Enhanced with: job context, answer caching, structured reporting,
 * user-configurable EEO, improved typeahead handling, and deduped selects.
 */

import { chromium, type Page, type Locator } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "fs";
import { basename, resolve } from "path";
import type { ApplyResult, JobListing, RoleResume, UserProfile, JobContext } from "../types";
import { getFieldAnswer, pickBestOption, type FormFieldContext } from "@/lib/gemini";
import { clearAnswerCache, getCacheSize } from "@/lib/answer-cache";
import { createReportBuilder, type FieldReport } from "@/lib/apply-report";

const DEBUG_DIR = resolve(process.cwd(), ".apply-debug");

export interface ApplyOptions {
  jobs: JobListing[];
  headless?: boolean;
  /** Path to saved session - use after `npm run linkedin:login` */
  storageStatePath?: string;
  /** Phone number for applications (required by many forms) */
  phone?: string;
  /** Pre-filled user profile for AI-powered form filling */
  userProfile?: UserProfile;
  /** Called after each application attempt */
  onProgress?: (result: ApplyResult) => void;
  /** Keep browser open after run. Useful for debugging test scripts. */
  keepBrowserOpen?: boolean;
  /** Keep browser open only when at least one job fails. */
  keepBrowserOpenOnError?: boolean;
}

/* ---------- helpers ---------- */

const log = (tag: string, msg: string) =>
  console.log(`[apply][${tag}] ${msg}`);

const HUMANIZE_ACTIONS = process.env.APPLY_HUMANIZE !== "false";
const HUMAN_SLOW_FACTOR = Math.max(
  1,
  Number.parseFloat(process.env.APPLY_HUMAN_SLOW_FACTOR || "1.55") || 1.55
);
const STEP_ADVANCE_DELAY_MS = Math.max(
  0,
  Number.parseInt(process.env.APPLY_STEP_ADVANCE_DELAY_MS || "8000", 10) || 8000
);
const APPLY_PAGE_SETTLE_DELAY_MS = Math.max(
  0,
  Number.parseInt(process.env.APPLY_PAGE_SETTLE_DELAY_MS || "1400", 10) || 1400
);
const APPLY_PRE_EASY_APPLY_DELAY_MS = Math.max(
  0,
  Number.parseInt(process.env.APPLY_PRE_EASY_APPLY_DELAY_MS || "1200", 10) || 1200
);
const APPLY_POST_EASY_APPLY_DELAY_MS = Math.max(
  0,
  Number.parseInt(process.env.APPLY_POST_EASY_APPLY_DELAY_MS || "1200", 10) || 1200
);
const APPLY_STEP_START_DELAY_MS = Math.max(
  0,
  Number.parseInt(process.env.APPLY_STEP_START_DELAY_MS || "1000", 10) || 1000
);

function randomMs(min: number, max: number): number {
  const scaledMin = Math.max(1, Math.round(min * HUMAN_SLOW_FACTOR));
  const scaledMax = Math.max(scaledMin, Math.round(max * HUMAN_SLOW_FACTOR));
  return Math.floor(Math.random() * (scaledMax - scaledMin + 1)) + scaledMin;
}

async function humanPause(page: Page, min = 90, max = 260) {
  if (!HUMANIZE_ACTIONS) return;
  await page.waitForTimeout(randomMs(min, max));
}

async function deliberateDelay(page: Page, tag: string, ms: number, note: string) {
  if (ms <= 0) return;
  log(tag, `${note} (${ms}ms)`);
  await page.waitForTimeout(ms);
}

async function humanFillField(page: Page, field: Locator, value: string) {
  const text = value ?? "";
  await field.scrollIntoViewIfNeeded().catch(() => {});
  await field.click({ timeout: 2000 }).catch(() => {});
  await humanPause(page, 40, 120);
  await field.fill("");
  if (text) {
    try {
      await field.type(text, { delay: randomMs(18, 52) });
    } catch {
      await field.fill(text);
    }
  }
  await humanPause(page, 80, 220);
}

async function humanSelectOption(page: Page, field: Locator, optionValue: string) {
  await field.scrollIntoViewIfNeeded().catch(() => {});
  await humanPause(page, 50, 140);
  await field.selectOption(optionValue);
  await humanPause(page, 80, 220);
}

async function humanCheckOption(page: Page, field: Locator) {
  await field.scrollIntoViewIfNeeded().catch(() => {});
  await humanPause(page, 50, 120);
  await field.check({ force: true });
  await humanPause(page, 80, 220);
}

function normalizeFileToken(value: string): string {
  return value.toLowerCase().replace(/\.pdf$/i, "").replace(/[^a-z0-9]/g, "");
}

type ResumeStepStatus = {
  resumeStepDetected: boolean;
  resumeUploadAttempted: boolean;
  resumeUploadSucceeded: boolean;
  resumeMatch: boolean;
};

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
  // Remove the messaging widget entirely via JS (fastest approach)
  await page.evaluate(() => {
    const msgOverlays = document.querySelectorAll(
      '.msg-overlay-list-bubble, .msg-overlay-bubble-header, aside.msg-overlay-container, [class*="msg-overlay"]'
    );
    msgOverlays.forEach((el) => {
      (el as HTMLElement).style.display = "none";
    });
  }).catch(() => {});

  // Click-dismiss any visible overlays (all in parallel)
  const allOverlaySelectors = [
    '.msg-overlay-bubble-header__control--close-btn',
    'button[data-control-name="overlay.close_overlay"]',
    '.msg-overlay-bubble-header button[aria-label*="close" i]',
    '.msg-overlay-bubble-header button[aria-label*="minimize" i]',
    'button[action-type="DENY"]',
    'button:has-text("Reject")',
    'button:has-text("Accept cookies")',
    'button[aria-label="Dismiss"]',
    'button:has-text("Not now")',
    'button:has-text("No thanks")',
  ];
  await Promise.allSettled(
    allOverlaySelectors.map(async (sel) => {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 300 }).catch(() => false)) {
        await btn.click({ force: true, timeout: 800 }).catch(() => {});
      }
    })
  );
}

/** Wait for the job detail page to render (the right panel with apply button). */
async function waitForJobDetail(page: Page) {
  // Race all selectors at once instead of checking sequentially
  const selectors = [
    ".jobs-unified-top-card",
    ".job-details-jobs-unified-top-card__container--two-pane",
    ".jobs-details__main-content",
    ".jobs-details-top-card",
    ".job-details-segment-top-card",
    'button.jobs-apply-button',
    'button:has-text("Easy Apply")',
    'a[aria-label*="Easy Apply" i]',
    'a[href*="/apply/"][href*="openSDUIApplyFlow"]',
  ];

  const raceResult = await Promise.race([
    // Race all CSS selectors
    ...selectors.map((sel) =>
      page.waitForSelector(sel, { timeout: 8000 }).then(() => sel).catch(() => null)
    ),
    // Also race role-based checks
    page.getByRole("link", { name: /apply/i }).first()
      .waitFor({ state: "visible", timeout: 8000 }).then(() => "role:link").catch(() => null),
    page.getByRole("button", { name: /apply/i }).first()
      .waitFor({ state: "visible", timeout: 8000 }).then(() => "role:button").catch(() => null),
    // Absolute fallback: just wait 8s max
    new Promise<null>((r) => setTimeout(() => r(null), 8000)),
  ]);

  if (raceResult) {
    log("wait", `Job detail ready: ${raceResult}`);
  } else {
    log("wait", "No detail selectors matched within 8s, continuing anyway");
  }
}

/** Check if the user has already applied to this job. */
async function isAlreadyApplied(page: Page): Promise<boolean> {
  const markers = [
    page.locator('span:has-text("Applied")').first(),
    page.locator('li-icon[type="success-pebble-icon"]').first(),
    page.locator('.jobs-details-top-card__apply-status').first(),
  ];
  // Check all markers in parallel
  const results = await Promise.all(
    markers.map((m) => m.isVisible({ timeout: 300 }).catch(() => false))
  );
  return results.some(Boolean);
}

/**
 * Check if the job description or page contains "unpaid" keyword.
 * Immediately returns true for unpaid internships so they can be skipped.
 */
async function isUnpaidJob(page: Page): Promise<boolean> {
  try {
    return await page.evaluate(() => {
      // Check in the job detail area and the full page text
      const selectors = [
        '.jobs-description__content',
        '.jobs-description-content__text',
        '.jobs-box__html-content',
        '.job-details-segment-description',
        '.jobs-unified-description__content',
        'article',
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) {
          const text = (el.textContent || "").toLowerCase();
          if (/\bunpaid\b/.test(text)) return true;
        }
      }
      // Fallback: check the entire main content area
      const mainText = (document.querySelector('main')?.textContent || "").toLowerCase();
      return /\bunpaid\b/.test(mainText);
    });
  } catch {
    return false;
  }
}

/**
 * Check for "unpaid" text inside the apply form itself (e.g. in question labels).
 */
async function isUnpaidInForm(page: Page): Promise<boolean> {
  try {
    return await page.evaluate(() => {
      const formAreas = document.querySelectorAll(
        '.jobs-easy-apply-content, .artdeco-modal__content, div[role="dialog"], main'
      );
      for (const area of Array.from(formAreas)) {
        const text = (area.textContent || "").toLowerCase();
        if (/\bunpaid\b/.test(text)) return true;
      }
      return false;
    });
  } catch {
    return false;
  }
}

function selectResumeForJob(
  userProfile: UserProfile | undefined
): RoleResume | undefined {
  const resumes = userProfile?.resumes ?? [];
  if (!resumes.length) return undefined;
  // One resume per profile. If legacy data has multiple, use the latest uploaded.
  return [...resumes].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0];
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
  // Quick scroll to top + overlay dismiss (no extra waits)
  await page.evaluate(() => window.scrollTo(0, 0));
  await dismissOverlays(page);

  // Helper: attempt to click a locator with force:true (reduced timeouts)
  const forceClick = async (loc: Locator, label: string): Promise<boolean> => {
    try {
      if (!(await loc.isVisible({ timeout: 1000 }).catch(() => false))) return false;
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      await humanPause(page, 120, 280);
      await loc.click({ force: true, timeout: 3000 });
      await humanPause(page, 140, 300);
      log("click", `Clicked via ${label}`);
      return true;
    } catch (e) {
      log("click", `${label} threw: ${(e as Error)?.message?.substring(0, 80)}`);
      return false;
    }
  };

  // ============================================================
  // Strategy 1 (fast-track): <a> with aria-label "Easy Apply"
  // This is the known-working selector for LinkedIn 2025-2026.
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
    'a:has-text("Easy Apply")',
    'a[aria-label*="Apply" i]',
    'a[href*="/apply/"]',
    'button.jobs-apply-button',
    'button:has-text("Easy Apply")',
    'button[aria-label*="Easy Apply" i]',
    '[role="button"]:has-text("Easy Apply")',
  ];
  for (const sel of cssSelectors) {
    if (await forceClick(page.locator(sel).first(), `CSS: ${sel}`)) return true;
  }

  // ============================================================
  // Strategy 4: Scan ALL clickable elements by text content
  // ============================================================
  try {
    const clickResult = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('a, button, [role="button"]'));
      for (const el of els) {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        const ariaLabel = el.getAttribute("aria-label") || "";
        const href = (el as HTMLAnchorElement).href || "";
        const combined = `${text} ${ariaLabel} ${href}`;
        const isApply = /easy\s*apply/i.test(combined) || /\/apply\/.*openSDUIApplyFlow/i.test(href);
        if (isApply && (el as HTMLElement).offsetParent !== null) {
          (el as HTMLElement).click();
          return text.substring(0, 60);
        }
      }
      // Second pass: any "Apply" (less strict)
      for (const el of els) {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim();
        const ariaLabel = el.getAttribute("aria-label") || "";
        if (/\bapply\b/i.test(`${text} ${ariaLabel}`) && !/save|follow|dismiss|interested/i.test(text) && (el as HTMLElement).offsetParent !== null) {
          (el as HTMLElement).click();
          return text.substring(0, 60);
        }
      }
      return null;
    });
    if (clickResult) {
      log("click", `JS click on: "${clickResult}"`);
      return true;
    }
  } catch {
    // ignore
  }

  // ============================================================
  // Strategy 5: Direct navigation — extract the apply href and goto it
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
      await page.goto(applyUrl, { waitUntil: "domcontentloaded", timeout: 15000 });
      return true;
    }
  } catch {
    // ignore
  }

  // All strategies failed
  log("click", "ALL strategies FAILED to click Easy Apply");
  await debugClickables(page);
  await debugScreenshot(page, "easy-apply-not-found");
  return false;
}

/**
 * Wait for the Easy Apply form to be ready.
 * Handles BOTH modal dialogs AND full-page SDUI navigation.
 * LinkedIn 2025-2026 primarily uses full-page navigation to /apply/ URLs.
 */
async function waitForApplyForm(page: Page): Promise<boolean> {
  // First ensure any pending navigation has completed
  await page.waitForLoadState('domcontentloaded').catch(() => {});

  // Check if we already navigated to the full-page apply form
  if (/\/apply\//i.test(page.url())) {
    log("form", `Full-page apply mode detected: ${page.url().substring(0, 80)}`);
    // Wait for page to be fully interactive
    await page.waitForLoadState('networkidle').catch(() => {});
    // Wait for actual form elements to appear
    const hasForm = await page.locator(
      'button:has-text("Next"), button:has-text("Submit"), button:has-text("Review"), input, select, textarea'
    ).first().waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false);
    if (hasForm) {
      log("form", "Full-page form elements detected");
      return true;
    }
    // Even without form elements yet, the page is in apply mode
    log("form", "Full-page apply URL active, proceeding");
    return true;
  }

  // Race: navigation to /apply/ page  OR  modal appearing on current page
  const TIMEOUT = 12000;
  const modalSelectors = [
    '.jobs-easy-apply-modal',
    '.jobs-easy-apply-content',
    'div[data-test-modal-id="easy-apply-modal"]',
    '[aria-labelledby="jobs-apply-header"]',
    '.artdeco-modal__content',
    'div[role="dialog"]',
    '.artdeco-modal',
    'div[class*="easy-apply"]',
  ];

  const result = await Promise.race([
    // Full-page navigation detection
    page.waitForURL(/\/apply\//i, { timeout: TIMEOUT })
      .then(async () => {
        await page.waitForLoadState('networkidle').catch(() => {});
        return "fullpage:navigated";
      })
      .catch(() => null),
    // Modal dialog detection
    page.getByRole("dialog").first()
      .waitFor({ state: "visible", timeout: TIMEOUT })
      .then(() => "modal:role")
      .catch(() => null),
    ...modalSelectors.map((sel) =>
      page.waitForSelector(sel, { timeout: TIMEOUT }).then(() => `modal:${sel}`).catch(() => null)
    ),
    // Absolute fallback
    new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT + 500)),
  ]);

  if (result) {
    log("form", `Apply form detected: ${result}`);
    // If full-page, give React/JS time to render form elements
    if (result.startsWith("fullpage:")) {
      await page.waitForTimeout(1000);
    }
    return true;
  }

  // Last resort: check if any Next/Submit buttons are visible (form exists but no known container)
  const hasButtons = await page.locator(
    'button:has-text("Next"), button:has-text("Submit"), button:has-text("Review"), button:has-text("Continue")'
  ).first().isVisible({ timeout: 3000 }).catch(() => false);
  if (hasButtons) {
    log("form", "Form detected via button presence (no modal/nav detected)");
    return true;
  }

  log("form", "Form NOT detected after clicking Easy Apply");
  await debugScreenshot(page, "form-not-found");
  return false;
}

/**
 * Dismiss / close the apply form so the next job isn't blocked.
 * Handles both modal dialogs and full-page SDUI navigation.
 */
async function dismissApplyModal(page: Page) {
  // Full-page mode: navigate back to the job listing
  if (/\/apply\//i.test(page.url())) {
    try {
      // Strip /apply/... from the URL to get back to the job page
      const jobUrl = page.url().replace(/\/apply\/.*$/, '/');
      await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    } catch {
      await page.goBack({ timeout: 10000 }).catch(() => {});
    }
    return;
  }

  // Modal mode: close the dialog
  const closeSelectors = [
    'button[aria-label="Dismiss"]',
    'button[aria-label="Close"]',
    '.artdeco-modal__dismiss',
    '.artdeco-modal button[data-test-modal-close-btn]',
  ];
  for (const sel of closeSelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 500 }).catch(() => false)) {
        await btn.click({ timeout: 1000 });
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
    await discardBtn.click({ timeout: 1000 }).catch(() => {});
  }
}

// ── Experience-date parsing helpers ──────────────────────────────────────

const MONTH_NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const MONTH_ABBR: Record<string, number> = {};
MONTH_NAMES.forEach((m, i) => {
  MONTH_ABBR[m] = i;
  MONTH_ABBR[m.slice(0, 3)] = i; // Jan, Feb …
});

/**
 * Parse a free-form date string like "Jan 2022", "March 2021", "2023" into
 * { month?: string; year?: string } where month is the full English name and
 * year is a 4-digit string.
 */
function parseExperienceDate(raw: string | undefined): { month?: string; year?: string } {
  if (!raw) return {};
  const s = raw.trim().toLowerCase();
  if (/present|current|now|ongoing/i.test(s)) return { month: undefined, year: undefined };
  let month: string | undefined;
  let year: string | undefined;
  const yearMatch = s.match(/\b(19|20)\d{2}\b/);
  if (yearMatch) year = yearMatch[0];
  for (const [key, idx] of Object.entries(MONTH_ABBR)) {
    if (s.includes(key)) {
      month = MONTH_NAMES[idx].charAt(0).toUpperCase() + MONTH_NAMES[idx].slice(1);
      break;
    }
  }
  return { month, year };
}

/** Return true if the experience entry looks like the current/most-recent job (to = "Present" etc.) */
function isCurrentJob(exp: { from: string; to: string }): boolean {
  return /present|current|now|ongoing/i.test(exp.to) || !exp.to.trim();
}

/** Extract the visible label text for a form field via its associated <label> or aria-label. */
async function getFieldLabel(page: Page, el: Locator): Promise<string> {
  try {
    const ariaLabel = await el.getAttribute("aria-label") || "";
    if (ariaLabel.trim()) return ariaLabel.trim();
    const id = await el.getAttribute("id") || "";
    if (id) {
      const labelEl = page.locator(`label[for="${id}"]`).first();
      if (await labelEl.isVisible({ timeout: 200 }).catch(() => false)) {
        const text = await labelEl.textContent();
        if (text?.trim()) return text.trim();
      }
    }
    // Walk upward to find the closest label or legend
    const parentLabel = await el.evaluate((node) => {
      let cur = node.parentElement;
      for (let depth = 0; cur && depth < 5; depth++, cur = cur.parentElement) {
        const lbl = cur.querySelector("label, legend, .fb-dash-form-element__label");
        if (lbl?.textContent?.trim()) return lbl.textContent.trim();
      }
      return "";
    });
    if (parentLabel) return parentLabel;
    return await el.getAttribute("placeholder") || "";
  } catch {
    return "";
  }
}

/**
 * Match common EEO / legal dropdown questions to the correct option index.
 * Returns the index into realOptions, or null if no match.
 */
/**
 * Match common EEO / legal dropdown questions to the correct option index.
 * Uses user-configured eeoAnswers when available, falls back to safe defaults.
 */
function matchEEODropdown(labelLower: string, options: string[], userProfile?: UserProfile): number | null {
  const optsLower = options.map((o) => o.toLowerCase());
  const eeo = userProfile?.eeoAnswers;

  // Race / Ethnicity
  if (/race|ethnic/i.test(labelLower)) {
    const userRace = eeo?.race?.toLowerCase();
    if (userRace) {
      const idx = optsLower.findIndex((o) => o.includes(userRace) || userRace.includes(o.trim()));
      if (idx >= 0) return idx;
    }
    // Default: prefer not to say, then decline
    const declineIdx = optsLower.findIndex((o) => /prefer not|decline|don.?t wish/i.test(o));
    if (declineIdx >= 0) return declineIdx;
    const asianIdx = optsLower.findIndex((o) => /\basian\b/.test(o));
    if (asianIdx >= 0) return asianIdx;
  }
  // Disability
  if (/disabilit/i.test(labelLower)) {
    const userDisability = eeo?.disability?.toLowerCase();
    if (userDisability) {
      const idx = optsLower.findIndex((o) => o.includes(userDisability));
      if (idx >= 0) return idx;
    }
    const idx = optsLower.findIndex((o) => /\bno\b|don.?t have|no.?disabilit|without/i.test(o));
    if (idx >= 0) return idx;
  }
  // Veteran
  if (/veteran|vet\b/i.test(labelLower)) {
    const userVet = eeo?.veteran?.toLowerCase();
    if (userVet) {
      const idx = optsLower.findIndex((o) => o.includes(userVet));
      if (idx >= 0) return idx;
    }
    const idx = optsLower.findIndex((o) => /\bnot\b|\bno\b|am not|don.?t/i.test(o));
    if (idx >= 0) return idx;
  }
  // Sponsorship
  if (/sponsor/i.test(labelLower)) {
    const userSponsorship = eeo?.sponsorship?.toLowerCase();
    if (userSponsorship) {
      const idx = optsLower.findIndex((o) => o.trim() === userSponsorship);
      if (idx >= 0) return idx;
    }
    const idx = optsLower.findIndex((o) => /^\s*no\s*$/i.test(o));
    if (idx >= 0) return idx;
  }
  // Legally authorized
  if (/authorized|authorised|legal.*work/i.test(labelLower)) {
    const userAuth = eeo?.legallyAuthorized?.toLowerCase();
    if (userAuth) {
      const idx = optsLower.findIndex((o) => o.trim() === userAuth);
      if (idx >= 0) return idx;
    }
    const idx = optsLower.findIndex((o) => /^\s*yes\s*$/i.test(o));
    if (idx >= 0) return idx;
  }
  // Gender → prefer not to say (safe default)
  if (/gender|sex\b/i.test(labelLower)) {
    const userGender = eeo?.gender?.toLowerCase();
    if (userGender) {
      const idx = optsLower.findIndex((o) => o.includes(userGender));
      if (idx >= 0) return idx;
    }
    const idx = optsLower.findIndex((o) => /prefer not|decline|don.?t wish/i.test(o));
    if (idx >= 0) return idx;
  }
  return null;
}

/**
 * Match common EEO / legal radio questions to the correct option index.
 * Returns the index into radioLabels, or null if no match.
 */
/**
 * Match common EEO / legal radio questions to the correct option index.
 * Uses user-configured eeoAnswers when available, falls back to safe defaults.
 */
function matchEEORadio(questionLower: string, labels: string[], userProfile?: UserProfile): number | null {
  const labelsLower = labels.map((l) => l.toLowerCase());
  const eeo = userProfile?.eeoAnswers;

  // Sponsorship
  if (/sponsor/i.test(questionLower)) {
    const userVal = eeo?.sponsorship?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.trim() === userVal);
      if (idx >= 0) return idx;
    }
    const idx = labelsLower.findIndex((l) => /^\s*no\s*$/i.test(l));
    if (idx >= 0) return idx;
  }
  // Legally authorized
  if (/authorized|authorised|legal.*work/i.test(questionLower)) {
    const userVal = eeo?.legallyAuthorized?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.trim() === userVal);
      if (idx >= 0) return idx;
    }
    const idx = labelsLower.findIndex((l) => /^\s*yes\s*$/i.test(l));
    if (idx >= 0) return idx;
  }
  // Disability
  if (/disabilit/i.test(questionLower)) {
    const userVal = eeo?.disability?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.includes(userVal));
      if (idx >= 0) return idx;
    }
    const idx = labelsLower.findIndex((l) => /\bno\b|don.?t have|no.?disabilit|without/i.test(l));
    if (idx >= 0) return idx;
  }
  // Veteran
  if (/veteran|vet\b/i.test(questionLower)) {
    const userVal = eeo?.veteran?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.includes(userVal));
      if (idx >= 0) return idx;
    }
    const idx = labelsLower.findIndex((l) => /\bnot\b|\bno\b|am not|i.?m not/i.test(l));
    if (idx >= 0) return idx;
  }
  // Race / Ethnicity
  if (/race|ethnic/i.test(questionLower)) {
    const userVal = eeo?.race?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.includes(userVal));
      if (idx >= 0) return idx;
    }
    const declineIdx = labelsLower.findIndex((l) => /prefer not|decline|don.?t wish/i.test(l));
    if (declineIdx >= 0) return declineIdx;
  }
  // Gender
  if (/gender|sex\b/i.test(questionLower)) {
    const userVal = eeo?.gender?.toLowerCase();
    if (userVal) {
      const idx = labelsLower.findIndex((l) => l.includes(userVal));
      if (idx >= 0) return idx;
    }
    const idx = labelsLower.findIndex((l) => /prefer not|decline|don.?t wish/i.test(l));
    if (idx >= 0) return idx;
  }
  return null;
}

async function isResumeStep(page: Page, container: string): Promise<boolean> {
  const selectors = [
    `${container} h2:has-text("Resume")`,
    `${container} h3:has-text("Resume")`,
    `${container} button:has-text("Upload resume")`,
    `${container} input[type="file"]`,
    `${container} label:has-text("Be sure to include an updated resume")`,
  ];
  for (const selector of selectors) {
    if (await page.locator(selector).first().isVisible({ timeout: 200 }).catch(() => false)) {
      return true;
    }
  }
  return false;
}

async function uploadAndVerifyTargetResume(
  page: Page,
  container: string,
  resumePath?: string,
  resumeFileName?: string
): Promise<ResumeStepStatus> {
  const status: ResumeStepStatus = {
    resumeStepDetected: false,
    resumeUploadAttempted: false,
    resumeUploadSucceeded: false,
    resumeMatch: false,
  };
  if (!resumePath || !existsSync(resumePath)) return status;

  status.resumeStepDetected = await isResumeStep(page, container);
  if (!status.resumeStepDetected) return status;

  const fileInputs = page.locator(`${container} input[type="file"]`);
  const fileCount = await fileInputs.count().catch(() => 0);
  if (fileCount === 0) return status;

  const targetFileName = (resumeFileName || basename(resumePath)).trim();
  const targetToken = normalizeFileToken(targetFileName);

  for (let i = 0; i < fileCount; i++) {
    const input = fileInputs.nth(i);
    try {
      status.resumeUploadAttempted = true;
      await humanPause(page, 120, 260);
      await input.setInputFiles({
        name: targetFileName,
        mimeType: "application/pdf",
        buffer: readFileSync(resumePath),
      });
      status.resumeUploadSucceeded = true;
      log("resume", `Uploaded resume file: ${targetFileName}`);
      break;
    } catch {
      continue;
    }
  }
  if (!status.resumeUploadSucceeded) return status;

  // User-requested behavior: do NOT click row/circle after upload.
  // LinkedIn usually auto-selects the just-uploaded resume.
  await humanPause(page, 1200, 1900);

  const selectedText = await page.evaluate(() => {
    const selectedRadio = document.querySelector('input[type="radio"]:checked') as HTMLInputElement | null;
    if (selectedRadio) {
      const root = selectedRadio.closest("label, li, div") as HTMLElement | null;
      return (root?.innerText || selectedRadio.labels?.[0]?.innerText || "").trim();
    }
    const checked = document.querySelector('[aria-checked="true"], [aria-selected="true"]') as HTMLElement | null;
    return (checked?.innerText || "").trim();
  }).catch(() => "");

  const targetAppearsSelected = await page.evaluate(({ targetStem, containerSel }) => {
    const token = targetStem.toLowerCase();
    const root = document.querySelector(containerSel) || document.body;
    const blocks = Array.from(root.querySelectorAll("label, li, div"));
    for (const block of blocks) {
      const el = block as HTMLElement;
      const text = (el.innerText || "").toLowerCase();
      if (!text.includes(token)) continue;
      const hasCheckedRadio = !!el.querySelector('input[type="radio"]:checked');
      const hasAriaSelected =
        el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-selected") === "true";
      const className = (el.className || "").toLowerCase();
      const looksSelected = /selected|checked|active/.test(className);
      if (hasCheckedRadio || hasAriaSelected || looksSelected) return true;
    }
    return false;
  }, { targetStem: targetFileName.replace(/\.pdf$/i, ""), containerSel: container }).catch(() => false);

  status.resumeMatch =
    normalizeFileToken(selectedText).includes(targetToken) ||
    targetAppearsSelected;
  return status;
}

async function pickFirstLocationSuggestion(
  page: Page,
  input: Locator,
  container: string
): Promise<boolean> {
  await humanPause(page, 250, 500);
  const optionSelectors = [
    `${container} [role="listbox"] [role="option"]`,
    `${container} [role="option"]`,
    `${container} li[id*="result"]`,
    `${container} .artdeco-typeahead__result`,
    `${container} .basic-typeahead__selectable`,
  ];
  const options = page.locator(optionSelectors.join(", "));
  const first = options.first();
  if (await first.isVisible({ timeout: 1200 }).catch(() => false)) {
    try {
      await first.scrollIntoViewIfNeeded().catch(() => {});
      await first.click({ timeout: 2000 });
      await humanPause(page, 120, 260);
      return true;
    } catch {
      // continue to keyboard fallback
    }
  }

  // Keyboard fallback when LinkedIn renders suggestions in custom widgets.
  try {
    await input.press("ArrowDown");
    await humanPause(page, 100, 200);
    await input.press("Enter");
    await humanPause(page, 120, 260);
    return true;
  } catch {
    return false;
  }
}

/**
 * After filling a text input, check if LinkedIn shows a typeahead/autocomplete
 * dropdown and click the first suggestion. Many LinkedIn fields (city, company,
 * university, school, etc.) REQUIRE selecting from the dropdown — typed values alone
 * are rejected.
 */
async function clickTypeaheadSuggestion(page: Page, input: Locator, filledValue: string): Promise<boolean> {
  try {
    // Small delay for the dropdown to appear after typing
    await page.waitForTimeout(500);

    // LinkedIn typeahead selectors (various versions)
    const typeaheadSelectors = [
      'div[role="listbox"] div[role="option"]',
      '.basic-typeahead__triggered-content li',
      'ul.search-typeahead-v2__results li',
      '.fb-text-selectable__option',
      'div[data-test-veneer-typeahead-option]',
      '.typeahead-suggestion',
    ];

    for (const sel of typeaheadSelectors) {
      const suggestion = page.locator(sel).first();
      if (await suggestion.isVisible({ timeout: 2000 }).catch(() => false)) {
        await suggestion.click();
        log("fill", `Clicked typeahead suggestion for "${filledValue}"`);
        return true;
      }
    }
  } catch {
    // No typeahead appeared — that's fine
  }
  return false;
}

/**
 * Fill all visible form fields in the current Easy Apply step.
 * Uses AI when a user profile is provided to intelligently answer any question.
 * Falls back to heuristic defaults when no profile or AI fails.
 * Works in both modal and full-page SDUI apply modes via dynamic container detection.
 */
async function fillFormFields(
  page: Page,
  phone?: string,
  userProfile?: UserProfile,
  resumePath?: string,
  resumeFileName?: string,
  jobContext?: JobContext
): Promise<ResumeStepStatus> {
  const useAI = !!userProfile && !!process.env.GROQ_API_KEY;
  const stepStatus: ResumeStepStatus = {
    resumeStepDetected: false,
    resumeUploadAttempted: false,
    resumeUploadSucceeded: false,
    resumeMatch: false,
  };

  // Detect form container: modal dialog OR full-page apply content
  const isFullPage = /\/apply\//i.test(page.url());
  const containerCandidates = isFullPage
    ? ['.jobs-easy-apply-content', '.scaffold-layout__detail', 'main', 'body']
    : ['.jobs-easy-apply-modal', '.artdeco-modal', 'div[role="dialog"]', '.jobs-easy-apply-content', 'body'];

  let container = 'body';
  for (const cs of containerCandidates) {
    if (await page.locator(cs).first().isVisible({ timeout: 300 }).catch(() => false)) {
      container = cs;
      break;
    }
  }
  log("fill", `Form container: "${container}" (fullPage=${isFullPage})`);

  // Helper to build scoped selectors
  const scoped = (...sels: string[]) => sels.map(s => `${container} ${s}`).join(', ');

  // --- Phone ---
  if (phone || userProfile?.phone) {
    const phoneInput = page.locator(
      scoped('input[type="tel"]', 'input[id*="phone" i]', 'input[name*="phone" i]', 'input[placeholder*="phone" i]', 'input[aria-label*="phone" i]')
    ).first();
    if (await phoneInput.isVisible().catch(() => false)) {
      const val = await phoneInput.inputValue().catch(() => "");
      if (!val?.trim()) {
        await humanFillField(page, phoneInput, phone || userProfile?.phone || "");
      }
    }
  }

  // --- Resume step (upload-only mode) ---
  const resumeStatus = await uploadAndVerifyTargetResume(
    page,
    container,
    resumePath,
    resumeFileName
  );
  Object.assign(stepStatus, resumeStatus);

  // --- Empty required text / number / email inputs ---
  const textInputs = page.locator(
    scoped('input[type="text"]', 'input[type="number"]', 'input[type="email"]')
  );
  const inputCount = await textInputs.count().catch(() => 0);
  for (let i = 0; i < inputCount; i++) {
    const input = textInputs.nth(i);
    try {
      if (!(await input.isVisible())) continue;
      const val = await input.inputValue();
      if (val?.trim()) continue; // already filled

      const label = await getFieldLabel(page, input);
      const placeholder = await input.getAttribute("placeholder") || "";
      const id = await input.getAttribute("id") || "";
      const type = await input.getAttribute("type") || "text";
      const hint = `${label} ${placeholder} ${id}`.toLowerCase();

      if (useAI) {
        // Use AI to determine the answer, passing job context
        const fieldCtx: FormFieldContext = { label, placeholder, fieldType: type, elementId: id };
        const answer = await getFieldAnswer(userProfile!, fieldCtx, jobContext);
        if (answer && answer !== "N/A") {
          // For number inputs, validate the answer is numeric
          if (type === "number") {
            const numVal = answer.replace(/[^\d.-]/g, "");
            if (numVal) {
              await humanFillField(page, input, numVal);
              log("ai", `Filled "${label}" with AI answer: "${numVal}"`);
              continue;
            }
          } else {
            await humanFillField(page, input, answer);
            log("ai", `Filled "${label}" with AI answer: "${answer}"`);
            // Try to click typeahead for location/company/school/university fields
            if (/city|location|company|school|university|college|institute/i.test(hint)) {
              await clickTypeaheadSuggestion(page, input, answer);
            }
            continue;
          }
        }
      }

      // Fallback: heuristic defaults
      if (/city|location/i.test(hint)) {
        // User-requested behavior: always type Nagpur and pick first suggestion.
        const locationText = process.env.APPLY_LOCATION_TEXT?.trim() || "Nagpur";
        await humanFillField(page, input, locationText);
        const picked = await pickFirstLocationSuggestion(page, input, container);
        log("fill", `Location input -> "${locationText}" (pickedFirst=${picked})`);
      } else if (/current.?ctc|current.?cost/i.test(hint)) {
        await humanFillField(page, input, userProfile?.currentCTC || "0");
      } else if (/expected.?ctc|expected.?cost/i.test(hint)) {
        await humanFillField(page, input, userProfile?.expectedCTC || "0");
      } else if (/\bctc\b/i.test(hint)) {
        await humanFillField(page, input, userProfile?.expectedCTC || userProfile?.currentCTC || "0");
      } else if (/notice.?period|days.*notice|notice.*days/i.test(hint)) {
        await humanFillField(page, input, String(userProfile?.noticePeriodDays ?? 0));
      } else if (/year|experience/i.test(hint)) {
        await humanFillField(page, input, String(userProfile?.yearsOfExperience ?? process.env.LINKEDIN_YOE ?? "3"));
      } else if (/salary|compensation|pay/i.test(hint)) {
        await humanFillField(page, input, userProfile?.expectedSalary || "0");
      } else if (/gpa|score/i.test(hint)) {
        await humanFillField(page, input, userProfile?.education?.gpa || process.env.LINKEDIN_GPA || "3.5");
      } else if (/linkedin/i.test(hint)) {
        await humanFillField(page, input, userProfile?.linkedinUrl || process.env.LINKEDIN_URL || "");
      } else if (/github/i.test(hint)) {
        await humanFillField(page, input, userProfile?.githubUrl || "");
      } else if (/portfolio|website/i.test(hint)) {
        await humanFillField(page, input, userProfile?.portfolioUrl || userProfile?.websiteUrl || "");
      } else if (/sponsor/i.test(hint)) {
        await humanFillField(page, input, "No");
      } else if (/race|ethnic/i.test(hint)) {
        await humanFillField(page, input, "Asian");
      } else if (/disabilit/i.test(hint)) {
        await humanFillField(page, input, "No");
      } else if (/veteran|vet\b/i.test(hint)) {
        await humanFillField(page, input, "No");
      } else if (/current.?company|company.?name|employer/i.test(hint) && userProfile?.experience?.length) {
        await humanFillField(page, input, userProfile.experience[0].company);
      } else if (/current.?role|current.?title|job.?title|designation/i.test(hint) && userProfile?.experience?.length) {
        await humanFillField(page, input, userProfile.experience[0].role);
      } else if (/\btitle\b/i.test(hint) && userProfile?.experience?.length) {
        // Bare "Your title" or "Title" — map to most recent role
        await humanFillField(page, input, userProfile.experience[0].role);
        log("fill", `Filled "${label}" with experience role: "${userProfile.experience[0].role}"`);
      } else if (/\bcompany\b/i.test(hint) && userProfile?.experience?.length) {
        // Bare "Company" field — map to most recent company
        await humanFillField(page, input, userProfile.experience[0].company);
        log("fill", `Filled "${label}" with experience company: "${userProfile.experience[0].company}"`);
      }
    } catch {
      continue;
    }
  }

  // --- Select / dropdown fields ---
  const selects = page.locator(scoped('select'));
  const selCount = await selects.count().catch(() => 0);
  for (let i = 0; i < selCount; i++) {
    try {
      const sel = selects.nth(i);
      if (!(await sel.isVisible())) continue;

      // Check if a real (non-placeholder) option is already selected
      const selectedText = await sel.evaluate((el: HTMLSelectElement) => {
        return el.options[el.selectedIndex]?.text?.trim() || "";
      }).catch(() => "");
      const isPlaceholder = !selectedText || /^select/i.test(selectedText);
      if (!isPlaceholder) continue; // already has a real value

      const options = await sel.locator("option").allTextContents();
      const realOptions = options.filter((o) => o.trim() && !/select/i.test(o));

      if (useAI && realOptions.length > 0) {
        const label = await getFieldLabel(page, sel);
        const bestIdx = await pickBestOption(userProfile!, label, realOptions, jobContext);
        // Map back to the full option list to get the value
        const actualIdx = options.findIndex((o) => o.trim() === realOptions[bestIdx]?.trim());
        if (actualIdx >= 0) {
          const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
          if (optVal) {
            await humanSelectOption(page, sel, optVal);
            log("ai", `Selected "${realOptions[bestIdx]}" for "${label}"`);
            continue;
          }
        }
      }

      // Fallback: try to match employment date month/year dropdowns
      const label = await getFieldLabel(page, sel);
      const labelLower = label.toLowerCase();

      // Detect employment date context from parent headings (From / To sections)
      if (userProfile?.experience?.length && realOptions.length > 0) {
        const parentDateCtx = await sel.evaluate((el: HTMLSelectElement) => {
          let cur = el.parentElement;
          for (let depth = 0; cur && depth < 8; depth++, cur = cur.parentElement) {
            const text = cur.textContent?.toLowerCase() || "";
            // Check for "from" / "to" / "dates of employment" context
            if (/dates\s*of\s*employment|employment\s*date/i.test(text)) {
              // Determine if this is the "from" or "to" group
              // Walk back up to find the immediate legend/label
              let inner = el.parentElement;
              for (let d2 = 0; inner && d2 < 4; d2++, inner = inner.parentElement) {
                const lbl = inner.querySelector("legend, label, span");
                const lt = lbl?.textContent?.trim().toLowerCase() || "";
                if (/\bfrom\b/i.test(lt)) return "from";
                if (/\bto\b/i.test(lt)) return "to";
              }
              // Fallback: check position among sibling groups
              return "";
            }
          }
          return "";
        }).catch(() => "");

        // Also check label itself for from/to/month/year context
        const isMonthDropdown = realOptions.some(o => /january|february|march|april|may|june|july|august|september|october|november|december/i.test(o));
        const isYearDropdown = realOptions.some(o => /^(19|20)\d{2}$/.test(o.trim()));
        const isFromCtx = parentDateCtx === "from" || /\bfrom\b/i.test(labelLower);
        const isToCtx = parentDateCtx === "to" || /\bto\b/i.test(labelLower);

        if ((isMonthDropdown || isYearDropdown) && (isFromCtx || isToCtx)) {
          const exp = userProfile.experience[0];
          const dateStr = isFromCtx ? exp.from : exp.to;
          const parsed = parseExperienceDate(dateStr);
          const isCurrent = isToCtx && isCurrentJob(exp);

          if (!isCurrent) {
            const target = isMonthDropdown ? parsed.month : parsed.year;
            if (target) {
              const matchIdx = realOptions.findIndex(o => o.trim().toLowerCase() === target.toLowerCase());
              if (matchIdx >= 0) {
                const actualIdx = options.findIndex((o) => o.trim() === realOptions[matchIdx]?.trim());
                if (actualIdx >= 0) {
                  const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
                  if (optVal) {
                    await sel.selectOption(optVal);
                    log("fill", `Date match: selected "${realOptions[matchIdx]}" for "${label}" (${isFromCtx ? "from" : "to"} ${isMonthDropdown ? "month" : "year"})`);
                    continue;
                  }
                }
              }
            }
          }
        }
      }

      // Fallback: try to match comfortable locations, then pick first real option
      if (/location|city|relocat|onsite|on.?site|available.*work/i.test(labelLower) && userProfile?.comfortableLocations?.length) {
        // Try to match one of user's comfortable locations to an option
        const matchIdx = realOptions.findIndex((opt) =>
          userProfile.comfortableLocations.some((loc) =>
            opt.toLowerCase().includes(loc.toLowerCase()) || loc.toLowerCase().includes(opt.toLowerCase())
          )
        );
        if (matchIdx >= 0) {
          const actualIdx = options.findIndex((o) => o.trim() === realOptions[matchIdx]?.trim());
          if (actualIdx >= 0) {
            const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
            if (optVal) {
              await humanSelectOption(page, sel, optVal);
              log("fill", `Location match: selected "${realOptions[matchIdx]}" for "${label}"`);
              continue;
            }
          }
        }
      }
      // Heuristic: match common EEO / legal questions to known answers
      const eeoMatch = matchEEODropdown(labelLower, realOptions, userProfile);
      if (eeoMatch !== null) {
        const actualIdx = options.findIndex((o) => o.trim() === realOptions[eeoMatch]?.trim());
        if (actualIdx >= 0) {
          const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
          if (optVal) {
            await humanSelectOption(page, sel, optVal);
            log("fill", `EEO match: selected "${realOptions[eeoMatch]}" for "${label}"`);
            continue;
          }
        }
      }
      const firstReal = options.findIndex((o) => o.trim() && !/select/i.test(o));
      if (firstReal >= 0) {
        const optVal = await sel.locator("option").nth(firstReal).getAttribute("value");
        if (optVal) await humanSelectOption(page, sel, optVal);
      }
    } catch {
      continue;
    }
  }

  // --- LinkedIn SDUI custom dropdowns (non-native <select>) ---
  // These render as <select> elements that are visually styled but also sometimes
  // as custom div-based dropdowns. We also need to handle native selects that
  // still show "Select an option" because the earlier block may not have matched options
  // when Gemini was unavailable. Re-scan all selects and force-pick first real option.
  const allSelects = page.locator(scoped('select'));
  const allSelCount = await allSelects.count().catch(() => 0);
  for (let i = 0; i < allSelCount; i++) {
    try {
      const sel = allSelects.nth(i);
      if (!(await sel.isVisible())) continue;
      // Check if current value is the placeholder
      const currentVal = await sel.inputValue().catch(() => "");
      const currentText = await sel.evaluate((el: HTMLSelectElement) => {
        return el.options[el.selectedIndex]?.text || "";
      }).catch(() => "");
      const isPlaceholder = !currentVal?.trim() || /select/i.test(currentText);
      if (!isPlaceholder) continue; // already filled

      // Get all options
      const options = await sel.locator("option").allTextContents();
      const realOptions = options.filter((o) => o.trim() && !/select/i.test(o));
      if (realOptions.length === 0) continue;

      // With AI
      if (useAI && realOptions.length > 0) {
        const label = await getFieldLabel(page, sel);
        const bestIdx = await pickBestOption(userProfile!, label, realOptions);
        const actualIdx = options.findIndex((o) => o.trim() === realOptions[bestIdx]?.trim());
        if (actualIdx >= 0) {
          const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
          if (optVal) {
            await humanSelectOption(page, sel, optVal);
            log("ai", `Re-fill: selected "${realOptions[bestIdx]}" for dropdown`);
            continue;
          }
        }
      }

      // Heuristic: EEO / legal questions
      const label2 = await getFieldLabel(page, sel);
      const eeoMatch = matchEEODropdown(label2.toLowerCase(), realOptions);
      if (eeoMatch !== null) {
        const actualIdx = options.findIndex((o) => o.trim() === realOptions[eeoMatch]?.trim());
        if (actualIdx >= 0) {
          const optVal = await sel.locator("option").nth(actualIdx).getAttribute("value");
          if (optVal) {
            await humanSelectOption(page, sel, optVal);
            log("fill", `EEO re-fill: selected "${realOptions[eeoMatch]}" for dropdown`);
            continue;
          }
        }
      }
      // Fallback: pick first real option
      const firstReal = options.findIndex((o) => o.trim() && !/select/i.test(o));
      if (firstReal >= 0) {
        const optVal = await sel.locator("option").nth(firstReal).getAttribute("value");
        if (optVal) {
          await humanSelectOption(page, sel, optVal);
          log("fill", `Fallback: selected first option for dropdown`);
        }
      }
    } catch {
      continue;
    }
  }

  // --- Radio buttons ---
  const radioGroups = page.locator(scoped('fieldset'));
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

      if (useAI) {
        const radioLabels = await radios.evaluateAll((els: HTMLInputElement[]) =>
          els.map((e) => {
            const lbl = e.labels?.[0]?.textContent?.trim() || e.parentElement?.textContent?.trim() || e.value;
            return lbl;
          })
        );
        const questionLabel = await getFieldLabel(page, group);
        if (radioLabels.length > 0) {
          const bestIdx = await pickBestOption(userProfile!, questionLabel, radioLabels, jobContext);
          const target = radios.nth(bestIdx);
          if (await target.isVisible().catch(() => false)) {
            await humanCheckOption(page, target);
            log("ai", `Selected radio "${radioLabels[bestIdx]}" for "${questionLabel}"`);
            continue;
          }
        }
      }

      // Heuristic: EEO / legal radio questions
      const radioLabels2 = await radios.evaluateAll((els: HTMLInputElement[]) =>
        els.map((e) => {
          const lbl = e.labels?.[0]?.textContent?.trim() || e.parentElement?.textContent?.trim() || e.value;
          return lbl;
        })
      );
      const questionLabel2 = await getFieldLabel(page, group);
      const eeoRadio = matchEEORadio(questionLabel2.toLowerCase(), radioLabels2, userProfile);
      if (eeoRadio !== null) {
        const target = radios.nth(eeoRadio);
        if (await target.isVisible().catch(() => false)) {
          await humanCheckOption(page, target);
          log("fill", `EEO radio: selected "${radioLabels2[eeoRadio]}" for "${questionLabel2}"`);
          continue;
        }
      }
      // Fallback: check the first radio
      const first = radios.first();
      if (await first.isVisible().catch(() => false)) {
        await humanCheckOption(page, first);
      }
    } catch {
      continue;
    }
  }

  // --- Textareas ---
  const textareas = page.locator(scoped('textarea'));
  const taCount = await textareas.count().catch(() => 0);
  for (let i = 0; i < taCount; i++) {
    try {
      const ta = textareas.nth(i);
      if (!(await ta.isVisible())) continue;
      const val = await ta.inputValue();
      if (val?.trim()) continue;

      if (useAI) {
        const label = await getFieldLabel(page, ta);
        const placeholder = await ta.getAttribute("placeholder") || "";
        const id = await ta.getAttribute("id") || "";
        const fieldCtx: FormFieldContext = { label, placeholder, fieldType: "textarea", elementId: id };
        const answer = await getFieldAnswer(userProfile!, fieldCtx, jobContext);
        if (answer) {
          await humanFillField(page, ta, answer);
          log("ai", `Filled textarea "${label}" with AI answer`);
          continue;
        }
      }

      // Fallback
      await humanFillField(
        page,
        ta,
        userProfile?.coverNote ||
        process.env.LINKEDIN_COVER_NOTE ||
        "I am excited about this opportunity and believe my skills and experience make me a strong fit for this role."
      );
    } catch {
      continue;
    }
  }

  // --- Checkboxes (e.g. "I agree to the terms", "I currently work here") ---
  const checkboxes = page.locator(scoped('input[type="checkbox"]'));
  const cbCount = await checkboxes.count().catch(() => 0);
  for (let i = 0; i < cbCount; i++) {
    try {
      const cb = checkboxes.nth(i);
      if (!(await cb.isVisible())) continue;
      if (await cb.isChecked()) continue;

      // Detect "I currently work here" checkbox — only check if most recent experience is current
      const cbLabel = await getFieldLabel(page, cb);
      if (/currently\s*work|present.*work|work.*here/i.test(cbLabel)) {
        if (userProfile?.experience?.length && isCurrentJob(userProfile.experience[0])) {
          await humanCheckOption(page, cb);
          log("fill", `Checked "I currently work here" — most recent job is current`);
        }
        continue; // Skip this checkbox either way; don't auto-check if not current job
      }

      await humanCheckOption(page, cb);
    } catch {
      continue;
    }
  }

  return stepStatus;
}

/**
 * Count visible validation error messages on the current form step.
 * LinkedIn shows "Please enter a valid answer" next to unfilled required fields.
 */
async function countValidationErrors(page: Page): Promise<number> {
  try {
    return await page.evaluate(() => {
      // LinkedIn validation error patterns
      const errorSelectors = [
        '[data-test-form-element-error-message]',
        '.artdeco-inline-feedback--error',
        '.fb-dash-form-element__error-field',
        '.artdeco-text-input--error',
      ];
      let count = 0;
      for (const sel of errorSelectors) {
        const els = document.querySelectorAll(sel);
        for (const el of Array.from(els)) {
          if ((el as HTMLElement).offsetParent !== null) count++;
        }
      }
      // Also check for "Please enter a valid answer" text
      if (count === 0) {
        const allText = document.body.innerText || "";
        const matches = allText.match(/please enter a valid answer/gi);
        if (matches) count = matches.length;
      }
      return count;
    });
  } catch {
    return 0;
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
      const buttons = page.locator(sel);
      const count = await buttons.count().catch(() => 0);
      for (let i = 0; i < Math.min(count, 6); i++) {
        const btn = buttons.nth(i);
        if (!(await btn.isVisible({ timeout: 400 }).catch(() => false))) continue;
        await btn.scrollIntoViewIfNeeded().catch(() => {});
        const disabled = await btn.isDisabled().catch(() => false);
        const ariaDisabled = (await btn.getAttribute("aria-disabled").catch(() => "")) === "true";
        if (disabled || ariaDisabled) {
          log(label, `Button visible but disabled: ${sel} [index=${i}]`);
          continue;
        }
        await humanPause(page, 120, 260);
        try {
          await btn.click({ timeout: 3000 });
        } catch {
          await btn.click({ force: true, timeout: 3000 });
        }
        await humanPause(page, 140, 320);
        log(label, `Clicked: ${sel} [index=${i}]`);
        return true;
      }
    } catch {
      continue;
    }
  }

  // Last resort: click modal footer primary action by text.
  try {
    const clicked = await page.evaluate((modeLabel) => {
      const isTarget = (text: string) => {
        const t = text.toLowerCase();
        if (modeLabel.includes("submit")) return /submit|send/i.test(t);
        if (modeLabel.includes("next") || modeLabel.includes("retry")) return /next|review|continue/i.test(t);
        return /next|review|continue|submit|send/i.test(t);
      };
      const candidates = Array.from(
        document.querySelectorAll(
          '.artdeco-modal button, div[role="dialog"] button, .jobs-easy-apply-content button, button'
        )
      ) as HTMLButtonElement[];

      for (const btn of candidates) {
        const text = (btn.innerText || btn.textContent || "").trim();
        if (!isTarget(text)) continue;
        if (btn.disabled || btn.getAttribute("aria-disabled") === "true") continue;
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        btn.click();
        return text || "(no-text)";
      }
      return null;
    }, label);
    if (clicked) {
      log(label, `Clicked via JS fallback: ${clicked}`);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

async function waitForAnyEnabledButton(
  page: Page,
  selectors: string[],
  timeoutMs = 12000
): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    for (const sel of selectors) {
      const buttons = page.locator(sel);
      const count = await buttons.count().catch(() => 0);
      for (let i = 0; i < Math.min(count, 6); i++) {
        const btn = buttons.nth(i);
        if (!(await btn.isVisible({ timeout: 300 }).catch(() => false))) continue;
        const disabled = await btn.isDisabled().catch(() => false);
        const ariaDisabled = (await btn.getAttribute("aria-disabled").catch(() => "")) === "true";
        if (!disabled && !ariaDisabled) return true;
      }
    }
    await page.waitForTimeout(350);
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
  const {
    jobs,
    headless = true,
    storageStatePath,
    phone,
    userProfile,
    onProgress,
    keepBrowserOpen = false,
    keepBrowserOpenOnError = false,
  } = options;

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
      const selectedResume = selectResumeForJob(userProfile);
      const selectedResumePath = selectedResume
        ? resolve(process.cwd(), selectedResume.storagePath)
        : undefined;

      try {
        // Clear answer cache for each new job application
        clearAnswerCache();

        // Build job context for AI-powered form filling
        const jobCtx: JobContext = {
          title: job.title,
          company: job.company,
          location: job.location,
        };

        console.log(`\n${'═'.repeat(70)}`);
        console.log(`[apply] JOB ${jobs.indexOf(job) + 1}/${jobs.length}: ${job.title} @ ${job.company}`);
        console.log(`[apply] URL: ${job.url}`);
        console.log(`${'═'.repeat(70)}`);
        log(job.id, `Navigating to: ${job.title} @ ${job.company}`);
        if (selectedResume) {
          log(job.id, `Using resume file="${selectedResume.fileName}"`);
        }

        // 1. Navigate and wait for the page to properly render
        await page.goto(job.url, {
          waitUntil: "domcontentloaded",
          timeout: 45000,
        });

        // Verify we actually landed on the right page
        const currentUrl = page.url();
        if (!currentUrl.includes("linkedin.com")) {
          log(job.id, `Navigation failed — landed on: ${currentUrl}`);
          result.error = "Navigation failed";
          results.push(result);
          onProgress?.(result);
          continue;
        }

        await waitForJobDetail(page);
        await page.waitForLoadState("networkidle").catch(() => {});
        await dismissOverlays(page);
        await deliberateDelay(page, job.id, APPLY_PAGE_SETTLE_DELAY_MS, "Settling page before actions");

        // 2. Check for unpaid internship in JD
        if (await isUnpaidJob(page)) {
          result.error = "Unpaid internship – skipped";
          log(job.id, "Detected UNPAID in job description – skipping");
          results.push(result);
          onProgress?.(result);
          continue;
        }

        // 3. Check if already applied
        if (await isAlreadyApplied(page)) {
          result.error = "Already applied";
          log(job.id, "Already applied – skipping");
          results.push(result);
          onProgress?.(result);
          continue;
        }

        // 3. Click Easy Apply
        await deliberateDelay(page, job.id, APPLY_PRE_EASY_APPLY_DELAY_MS, "Waiting before clicking Easy Apply");
        const clicked = await clickEasyApply(page);
        if (!clicked) {
          // One more try: reload the page and wait longer
          log(job.id, "First attempt failed, reloading page...");
          await page.reload({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {});
          await waitForJobDetail(page);
          await page.waitForLoadState("networkidle").catch(() => {});
          await dismissOverlays(page);
          await deliberateDelay(page, job.id, APPLY_PRE_EASY_APPLY_DELAY_MS, "Waiting before retry Easy Apply click");
          const retryClick = await clickEasyApply(page);
          if (!retryClick) {
            result.error = "Easy Apply button not found (even after reload)";
            log(job.id, "Easy Apply button not found after retry");
            results.push(result);
            onProgress?.(result);
            continue;
          }
        }
        await deliberateDelay(page, job.id, APPLY_POST_EASY_APPLY_DELAY_MS, "Waiting after Easy Apply click");

        // 4. Wait for the form to be ready (modal OR full-page SDUI)
        const formReady = await waitForApplyForm(page);
        if (!formReady) {
          result.error = "Apply form did not appear after clicking Easy Apply";
          log(job.id, "Form did not appear");
          await debugScreenshot(page, `form-fail-${job.id}`);
          await dismissApplyModal(page);
          results.push(result);
          onProgress?.(result);
          continue;
        }

        // 5. Step through the multi-page form
        let submitted = false;
        let flowFailureReason: string | undefined;
        const maxSteps = 15;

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
          // Wait for the step content to render (DOM stability)
          await page.waitForLoadState('domcontentloaded').catch(() => {});
          await page.waitForTimeout(800);
          await deliberateDelay(page, job.id, APPLY_STEP_START_DELAY_MS, `Step ${step + 1} pre-fill delay`);

          // Scroll down inside the form to reveal any lazy-loaded fields
          await page.evaluate(() => {
            const scrollable = document.querySelector(
              '.jobs-easy-apply-content, .artdeco-modal__content, div[role="dialog"], main'
            );
            if (scrollable) scrollable.scrollTop = scrollable.scrollHeight;
          }).catch(() => {});
          await page.waitForTimeout(300);
          await page.evaluate(() => {
            const scrollable = document.querySelector(
              '.jobs-easy-apply-content, .artdeco-modal__content, div[role="dialog"], main'
            );
            if (scrollable) scrollable.scrollTop = 0;
          }).catch(() => {});

          // Fill all form fields on this step
          const initialFillStatus = await fillFormFields(
            page,
            phone || process.env.LINKEDIN_PHONE,
            userProfile,
            selectedResumePath,
            selectedResume?.fileName,
            jobCtx
          );
          if (
            initialFillStatus.resumeStepDetected &&
            initialFillStatus.resumeUploadAttempted &&
            !initialFillStatus.resumeMatch
          ) {
            log(job.id, "RESUME_WARNING: Could not confidently verify selected resume after upload. Continuing.");
            await debugScreenshot(page, `resume-mismatch-${job.id}`);
          }
          if (STEP_ADVANCE_DELAY_MS > 0) {
            log(job.id, `Waiting ${STEP_ADVANCE_DELAY_MS}ms before Next/Review/Submit click`);
            await page.waitForTimeout(STEP_ADVANCE_DELAY_MS);
          }
          await waitForAnyEnabledButton(page, [...submitSelectors, ...nextSelectors], 15000);

          // Check for "unpaid" keyword in form content
          if (await isUnpaidInForm(page)) {
            log(job.id, "Detected UNPAID in application form – aborting");
            result.error = "Unpaid internship – skipped";
            await dismissApplyModal(page);
            break;
          }

          // Check for submit button first
          if (await tryClickButton(page, submitSelectors, "submit")) {
            // After clicking submit, check if validation errors appeared
            await page.waitForTimeout(1000);
            const postSubmitErrors = await countValidationErrors(page);
            if (postSubmitErrors > 0) {
              log(job.id, `Submit clicked but ${postSubmitErrors} validation errors — form not accepted`);
              // Try filling once more, then give up if errors persist
              const refillStatus = await fillFormFields(
                page,
                phone || process.env.LINKEDIN_PHONE,
                userProfile,
                selectedResumePath,
                selectedResume?.fileName,
                jobCtx
              );
              if (
                refillStatus.resumeStepDetected &&
                refillStatus.resumeUploadAttempted &&
                !refillStatus.resumeMatch
              ) {
                log(job.id, "RESUME_WARNING: Could not confidently verify selected resume after upload. Continuing.");
                await debugScreenshot(page, `resume-mismatch-${job.id}`);
              }
              if (STEP_ADVANCE_DELAY_MS > 0) {
                log(job.id, `Waiting ${STEP_ADVANCE_DELAY_MS}ms before submit retry`);
                await page.waitForTimeout(STEP_ADVANCE_DELAY_MS);
              }
              const stillErrors = await countValidationErrors(page);
              if (stillErrors > 0) {
                log(job.id, `Still ${stillErrors} validation errors after re-fill, skipping job`);
                await debugScreenshot(page, `validation-fail-${job.id}`);
                break;
              }
              // Errors cleared, try submit again
              if (await tryClickButton(page, submitSelectors, "submit-retry")) {
                await page.waitForTimeout(1000);
                if (await countValidationErrors(page) === 0) {
                  submitted = true;
                }
              }
              if (!submitted) break;
            } else {
              submitted = true;
            }

            if (submitted) {
              await page.waitForTimeout(1000);
              // Some forms show a final confirmation – check for "Done" button
              const doneBtn = page.locator(
                'button:has-text("Done"), button[aria-label="Done"]'
              ).first();
              if (await doneBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
                await doneBtn.click().catch(() => {});
              }
            }
            break;
          }

          // Otherwise click Next / Review
          const clickedNext = await tryClickButton(page, nextSelectors, "next");
          if (!clickedNext) {
            // Check if required fields are still empty (validation errors visible)
            const errorCount = await countValidationErrors(page);
            if (errorCount > 0) {
              log(job.id, `Step ${step + 1}: ${errorCount} validation errors, fields incomplete — cannot proceed`);
              // Try ONE more fill attempt
              const retryFillStatus = await fillFormFields(
                page,
                phone || process.env.LINKEDIN_PHONE,
                userProfile,
                selectedResumePath,
                selectedResume?.fileName,
                jobCtx
              );
              if (
                retryFillStatus.resumeStepDetected &&
                retryFillStatus.resumeUploadAttempted &&
                !retryFillStatus.resumeMatch
              ) {
                log(job.id, "RESUME_WARNING: Could not confidently verify selected resume after upload. Continuing.");
                await debugScreenshot(page, `resume-mismatch-${job.id}`);
              }
              if (STEP_ADVANCE_DELAY_MS > 0) {
                log(job.id, `Waiting ${STEP_ADVANCE_DELAY_MS}ms before retry click`);
                await page.waitForTimeout(STEP_ADVANCE_DELAY_MS);
              }
              const errorsAfterRetry = await countValidationErrors(page);
              const retryClick = await tryClickButton(page, [...submitSelectors, ...nextSelectors], "retry-after-errors");
              if (!retryClick || errorsAfterRetry > 0) {
                log(job.id, `Still ${errorsAfterRetry} errors after retry — skipping this job`);
                await debugScreenshot(page, `incomplete-${step + 1}-${job.id}`);
                break;
              }
            } else {
              // No validation errors but button not clickable — legacy retry
              log(job.id, `Step ${step + 1}: Next button not found or disabled, retrying fill...`);
              await page.waitForTimeout(500);
              const legacyRetryStatus = await fillFormFields(
                page,
                phone || process.env.LINKEDIN_PHONE,
                userProfile,
                selectedResumePath,
                selectedResume?.fileName,
                jobCtx
              );
              if (
                legacyRetryStatus.resumeStepDetected &&
                legacyRetryStatus.resumeUploadAttempted &&
                !legacyRetryStatus.resumeMatch
              ) {
                log(job.id, "RESUME_WARNING: Could not confidently verify selected resume after upload. Continuing.");
                await debugScreenshot(page, `resume-mismatch-${job.id}`);
              }
              if (STEP_ADVANCE_DELAY_MS > 0) {
                log(job.id, `Waiting ${STEP_ADVANCE_DELAY_MS}ms before legacy retry click`);
                await page.waitForTimeout(STEP_ADVANCE_DELAY_MS);
              }

              const retry = await tryClickButton(page, [...submitSelectors, ...nextSelectors], "retry");
              if (!retry) {
                // Check if submit became visible after retry
                const submitNow = await page.locator(submitSelectors.join(', ')).first()
                  .isVisible({ timeout: 1000 }).catch(() => false);
                if (submitNow) {
                  await tryClickButton(page, submitSelectors, "submit-late");
                  submitted = true;
                  await page.waitForTimeout(2000);
                  const doneBtn = page.locator('button:has-text("Done"), button[aria-label="Done"]').first();
                  if (await doneBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
                    await doneBtn.click().catch(() => {});
                  }
                  break;
                }
                log(job.id, `Stuck at step ${step + 1} – no clickable button`);
                await debugScreenshot(page, `stuck-step-${step + 1}-${job.id}`);
                break;
              }
            }
          }

          // Wait for the next step to render before looping
          await page.waitForTimeout(600);
        }

        result.success = submitted;
        if (!submitted) {
          result.error = flowFailureReason || "Could not complete application flow";
          log(job.id, "Failed to submit");
          await dismissApplyModal(page);
        } else {
          log(job.id, "Successfully submitted!");
        }
      } catch (err) {
        result.error = err instanceof Error ? err.message : "Unknown error";
        log(job.id, `Error: ${result.error}`);
        await dismissApplyModal(page).catch(() => {});
      }

      results.push(result);
      onProgress?.(result);
      console.log(`[apply] Result: ${result.success ? '✅ SUBMITTED' : `❌ ${result.error || 'Failed'}`}`);
      await page.waitForTimeout(2000); // Rate limit between applications
    }

    return results;
  } finally {
    const hasFailures = results.some((r) => !r.success);
    const shouldHoldOpen = keepBrowserOpen || (keepBrowserOpenOnError && hasFailures);
    if (shouldHoldOpen) {
      console.log("[apply] Browser kept open for debugging. Press Enter to close.");
      await new Promise<void>((resolvePromise) => {
        process.stdin.once("data", () => resolvePromise());
      });
    }
    await browser.close();
  }
}
