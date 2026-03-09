import { Queue, Worker, type Job } from "bullmq";
import type { JobSearchPayload, ApplyResult, UserProfile } from "@/automation/types";
import { searchLinkedInJobs } from "@/automation/linkedin/search";
import { applyToLinkedInJobs } from "@/automation/linkedin/apply";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";

const connection = {
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT || "6379", 10),
  username: process.env.REDIS_USERNAME || undefined,
  password: process.env.REDIS_PASSWORD || undefined,
};

export const APPLY_QUEUE_NAME = "job-apply";

/** Job data can optionally include the user profile for AI form filling */
type ApplyJobData = JobSearchPayload & {
  jobId: string;
  userProfile?: UserProfile;
};

let _queue: Queue<ApplyJobData> | null = null;

function getQueue() {
  if (!_queue) {
    _queue = new Queue<ApplyJobData>(
      APPLY_QUEUE_NAME,
      {
        connection,
        defaultJobOptions: {
          attempts: 1,
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 50 },
        },
      }
    );
  }
  return _queue;
}

export const applyQueue = {
  add: (...args: Parameters<Queue["add"]>) => getQueue().add(...args),
};

/**
 * Try to load a user profile from disk.
 * The profile is stored as JSON in a well-known location by the web UI.
 * Falls back to undefined if not found.
 */
function loadUserProfileFromDisk(): UserProfile | undefined {
  const possiblePaths = [
    resolve(process.cwd(), "data", "user-profile.json"),
  ];
  for (const p of possiblePaths) {
    if (existsSync(p)) {
      try {
        const raw = readFileSync(p, "utf-8");
        return JSON.parse(raw) as UserProfile;
      } catch {
        console.warn(`[queue] Could not parse profile from ${p}`);
      }
    }
  }
  return undefined;
}

export function createApplyWorker(
  onJobComplete?: (jobId: string, results: ApplyResult[]) => void
) {
  return new Worker<
    ApplyJobData,
    { results: ApplyResult[]; note?: string },
    string
  >(
    APPLY_QUEUE_NAME,
    async (job: Job<ApplyJobData>) => {
      const { platform, jobTitle, location, filters, maxApplications } =
        job.data;

      if (platform !== "linkedin") {
        throw new Error(`Unsupported platform: ${platform}`);
      }

      const sessionPath = process.env.LINKEDIN_SESSION_PATH || ".linkedin-session.json";
      const headless = process.env.HEADLESS !== "false";

      const searchResults = await searchLinkedInJobs({
        jobTitle,
        location,
        filters,
        maxResults: maxApplications ?? 25,
        headless,
        storageStatePath: sessionPath,
      });

      if (searchResults.length === 0) {
        onJobComplete?.(job.data.jobId, []);
        return { results: [], note: "No jobs found." };
      }

      // Use profile from job data if provided, otherwise try loading from disk
      const userProfile = job.data.userProfile ?? loadUserProfileFromDisk();
      if (userProfile) {
        console.log(`[worker] ✅ UserProfile loaded (name: "${userProfile.fullName || 'unnamed'}", source: ${job.data.userProfile ? 'queue data' : 'disk'})`);
      } else {
        console.warn(`[worker] ⚠️  No user profile found — AI form filling will be limited`);
      }

      console.log(`[worker] Found ${searchResults.length} jobs, starting apply...`);

      const results = await applyToLinkedInJobs({
        jobs: searchResults,
        headless,
        storageStatePath: sessionPath,
        phone: process.env.LINKEDIN_PHONE,
        userProfile,
      });

      onJobComplete?.(job.data.jobId, results);
      return { results };
    },
    {
      connection,
      lockDuration: 300000, // 5 min - LinkedIn search/apply can be slow
      lockRenewTime: 60000, // Renew lock every 60s
    }
  );
}
