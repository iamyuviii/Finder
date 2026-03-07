import { Queue, Worker, type Job } from "bullmq";
import type { JobSearchPayload, ApplyResult, UserProfile } from "@/automation/types";
import { searchLinkedInJobs } from "@/automation/linkedin/search";
import { applyToLinkedInJobs } from "@/automation/linkedin/apply";
import { mkdirSync, writeFileSync } from "fs";
import { resolve } from "path";

const connection = {
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT || "6379", 10),
  username: process.env.REDIS_USERNAME || undefined,
  password: process.env.REDIS_PASSWORD || undefined,
};

export const APPLY_QUEUE_NAME = "job-apply";
const REPORT_DIR = resolve(process.cwd(), "data", "reports");

type ApplyReport = {
  queueJobId: string;
  generatedAt: string;
  search: {
    platform: string;
    jobTitle: string;
    location?: string;
    filters: JobSearchPayload["filters"];
    maxApplications?: number;
  };
  totals: {
    attempted: number;
    success: number;
    failed: number;
  };
  jobs: Array<{
    jobId: string;
    jobTitle: string;
    company: string;
    success: boolean;
    failureReason: string | null;
  }>;
};

function buildApplyReport(
  queueJobId: string,
  searchInput: {
    platform: string;
    jobTitle: string;
    location?: string;
    filters: JobSearchPayload["filters"];
    maxApplications?: number;
  },
  results: ApplyResult[]
): ApplyReport {
  const success = results.filter((r) => r.success).length;
  const failed = results.length - success;
  return {
    queueJobId,
    generatedAt: new Date().toISOString(),
    search: searchInput,
    totals: {
      attempted: results.length,
      success,
      failed,
    },
    jobs: results.map((r) => ({
      jobId: r.jobId,
      jobTitle: r.jobTitle,
      company: r.company,
      success: r.success,
      failureReason: r.success ? null : r.error || "Unknown failure",
    })),
  };
}

function writeApplyReport(report: ApplyReport): string {
  mkdirSync(REPORT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `${stamp}-${report.queueJobId}.json`;
  const absolutePath = resolve(REPORT_DIR, fileName);
  writeFileSync(absolutePath, JSON.stringify(report, null, 2));
  return absolutePath;
}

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
    { results: ApplyResult[]; note?: string; reportPath?: string },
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
        const report = buildApplyReport(
          job.data.jobId,
          {
            platform,
            jobTitle,
            location,
            filters,
            maxApplications,
          },
          []
        );
        const reportPath = writeApplyReport(report);
        return { results: [], note: "No jobs found.", reportPath };
      }

      const results = await applyToLinkedInJobs({
        jobs: searchResults,
        headless,
        storageStatePath: sessionPath,
        phone: process.env.LINKEDIN_PHONE,
        userProfile: userProfile as UserProfile | undefined,
      });

      onJobComplete?.(job.data.jobId, results);
      const report = buildApplyReport(
        job.data.jobId,
        {
          platform,
          jobTitle,
          location,
          filters,
          maxApplications,
        },
        results
      );
      const reportPath = writeApplyReport(report);
      return { results, reportPath };
    },
    {
      connection,
      lockDuration: 300000, // 5 min - LinkedIn search/apply can be slow
      lockRenewTime: 60000, // Renew lock every 60s
    }
  );
}
