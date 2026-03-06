import { Queue, Worker, type Job } from "bullmq";
import type { JobSearchPayload, ApplyResult, UserProfile } from "@/automation/types";
import { searchLinkedInJobs } from "@/automation/linkedin/search";
import { applyToLinkedInJobs } from "@/automation/linkedin/apply";

const connection = {
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT || "6379", 10),
  username: process.env.REDIS_USERNAME || undefined,
  password: process.env.REDIS_PASSWORD || undefined,
};

export const APPLY_QUEUE_NAME = "job-apply";

let _queue: Queue<JobSearchPayload & { jobId: string; userProfile?: UserProfile }> | null = null;

function getQueue() {
  if (!_queue) {
    _queue = new Queue<JobSearchPayload & { jobId: string; userProfile?: UserProfile }>(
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

export function createApplyWorker(
  onJobComplete?: (jobId: string, results: ApplyResult[]) => void
) {
  return new Worker<
    JobSearchPayload & { jobId: string; userProfile?: UserProfile },
    { results: ApplyResult[]; note?: string },
    string
  >(
    APPLY_QUEUE_NAME,
    async (job: Job<JobSearchPayload & { jobId: string; userProfile?: UserProfile }>) => {
      const { platform, jobTitle, location, filters, maxApplications, userProfile } =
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

      const results = await applyToLinkedInJobs({
        jobs: searchResults,
        headless,
        storageStatePath: sessionPath,
        phone: process.env.LINKEDIN_PHONE,
        userProfile: userProfile as UserProfile | undefined,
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
