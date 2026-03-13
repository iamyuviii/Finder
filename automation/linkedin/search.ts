/**
 * LinkedIn job search automation using Playwright
 * Supports filters: date posted, experience, job type, remote
 */

import { chromium } from "@playwright/test";
import { existsSync } from "fs";
import { resolve } from "path";
import type { JobListing, LinkedInSearchFilters } from "../types";
import {
  LINKEDIN_DATE_POSTED,
  LINKEDIN_EXPERIENCE,
  LINKEDIN_JOB_TYPE,
  LINKEDIN_REMOTE,
} from "../types";

const LINKEDIN_JOBS_BASE = "https://www.linkedin.com/jobs/search/";

function buildSearchUrl(
  keywords: string,
  location: string | undefined,
  filters: LinkedInSearchFilters
): string {
  const params = new URLSearchParams();

  if (keywords) params.set("keywords", keywords);
  if (location) params.set("location", location);

  // Date posted - e.g. past 24 hours
  const dateVal = LINKEDIN_DATE_POSTED[filters.datePosted];
  if (dateVal) params.set("f_TPR", dateVal);

  // Experience level (can be multiple)
  if (filters.experience?.length) {
    filters.experience.forEach((e) =>
      params.append("f_E", LINKEDIN_EXPERIENCE[e])
    );
  }

  // Job type (can be multiple)
  if (filters.jobType?.length) {
    filters.jobType.forEach((j) =>
      params.append("f_JT", LINKEDIN_JOB_TYPE[j])
    );
  }

  // Remote
  if (filters.remote?.length) {
    filters.remote.forEach((r) =>
      params.append("f_WT", LINKEDIN_REMOTE[r])
    );
  }

  // Easy Apply only
  if (filters.easyApplyOnly) {
    params.set("f_AL", "true");
  }

  const query = params.toString();
  return query ? `${LINKEDIN_JOBS_BASE}?${query}` : LINKEDIN_JOBS_BASE;
}

export interface SearchOptions {
  jobTitle: string;
  location?: string;
  filters: LinkedInSearchFilters;
  maxResults?: number;
  headless?: boolean;
  /** Path to saved session (cookies) - use after running `npm run linkedin:login` */
  storageStatePath?: string;
}

/**
 * Search LinkedIn jobs and return Easy Apply listings
 */
export async function searchLinkedInJobs(
  options: SearchOptions
): Promise<JobListing[]> {
  const {
    jobTitle,
    location,
    filters,
    maxResults = 25,
    headless = true,
    storageStatePath,
  } = options;

  const sessionPath =
    storageStatePath !== undefined
      ? resolve(process.cwd(), storageStatePath)
      : resolve(process.cwd(), ".linkedin-session.json");

  const url = buildSearchUrl(jobTitle, location, filters);

  const browser = await chromium.launch({
    headless,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  if (!existsSync(sessionPath)) {
    throw new Error(
      "LinkedIn session not found. Run `npm run linkedin:login` first to save your login, then restart the worker."
    );
  }

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    storageState: sessionPath,
  });

  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });

    // Wait for job list - LinkedIn structure changes often; try multiple selectors
    const containerSelectors = [
      ".scaffold-layout__list-container",
      ".jobs-search-results-list",
      ".jobs-search-results-list__list",
      "ul.jobs-search__results-list",
      ".scaffold-layout__list",
    ];
    let found = false;
    for (const sel of containerSelectors) {
      try {
        await page.waitForSelector(sel, { timeout: 5000 });
        found = true;
        break;
      } catch {
        continue;
      }
    }
    if (!found) {
      // Fallback: wait for any job link
      try {
        await page.waitForSelector('a[href*="/jobs/view/"]', { timeout: 8000 });
      } catch {
        // Check if we hit a login wall
        const hasSignIn = await page.locator('text=/Sign in|Log in|Join now/').isVisible().catch(() => false);
        if (hasSignIn) {
          throw new Error(
            "LinkedIn requires login to view jobs. The search runs without a session—consider using a session with cookies for authenticated access."
          );
        }
        throw new Error(
          "Could not find job listings. LinkedIn's page structure may have changed or the page failed to load."
        );
      }
    }

    const jobs: JobListing[] = [];
    const seenIds = new Set<string>();

    // Try multiple selectors - LinkedIn changes structure often
    const cardSelectors = [
      'li[data-occludable-job-id]',
      ".job-card-container",
      ".job-search-card",
      ".base-card",
      ".jobs-search-results-list__list-item",
      'div[data-job-id]',
    ];
    let jobCards: Awaited<ReturnType<typeof page.$$>> = [];
    for (const sel of cardSelectors) {
      jobCards = await page.$$(sel);
      if (jobCards.length > 0) break;
    }
    // Fallback: use job link containers
    if (jobCards.length === 0) {
      jobCards = await page.$$('a[href*="/jobs/view/"]');
    }

    for (let i = 0; i < Math.min(jobCards.length, maxResults); i++) {
      try {
        const card = jobCards[i];
        const jobId =
          (await card.getAttribute("data-occludable-job-id")) ||
          `job-${i}-${Date.now()}`;
        if (seenIds.has(jobId)) continue;
        seenIds.add(jobId);

        const titleEl =
          (await card.$(".job-card-list__title")) ||
          (await card.$(".base-search-card__title")) ||
          (await card.$("a[href*='/jobs/view/']"));
        const companyEl =
          (await card.$(".job-card-container__company-name")) ||
          (await card.$(".base-search-card__subtitle"));
        const locationEl =
          (await card.$(".job-card-container__metadata-item")) ||
          (await card.$(".job-search-card__location"));

        const cardText = await card.textContent();
        const easyApply =
          cardText?.toLowerCase().includes("easy apply") ?? false;

        let title = titleEl ? await titleEl.textContent() : "";
        let company = companyEl ? await companyEl.textContent() : "";
        const loc = locationEl ? await locationEl.textContent() : undefined;

        let href = "";
        const linkEl = await card.$('a[href*="/jobs/view/"]');
        if (linkEl) {
          href = (await linkEl.getAttribute("href")) || "";
          if (!title) title = (await linkEl.textContent()) || "";
        } else {
          const isAnchor = await card.evaluate((el) => el.tagName === "A").catch(() => false);
          if (isAnchor) {
            href = (await card.getAttribute("href")) || "";
            if (!title) title = (await card.textContent()) || "";
          }
        }
        const fullUrl = href?.startsWith("http")
          ? href
          : `https://www.linkedin.com${href || ""}`;

        if (title && fullUrl) {
          jobs.push({
            id: jobId,
            title: title.trim(),
            company: (company || "—").trim(),
            location: loc?.trim(),
            url: fullUrl,
            easyApply,
          });
        }
      } catch {
        // Skip failed cards
      }
    }

    // If easyApplyOnly is set, filter out non-Easy Apply jobs as a safety net
    if (filters.easyApplyOnly) {
      return jobs.filter((j) => j.easyApply);
    }
    return jobs;
  } finally {
    await browser.close();
  }
}
