/**
 * BullMQ worker - processes job apply jobs from the queue
 * Run: npm run worker (requires Redis)
 */

import "./load-env";
import { createApplyWorker } from "@/lib/queue";

const worker = createApplyWorker((jobId, results) => {
  const success = results.filter((r) => r.success).length;
  console.log(`[${jobId}] Completed: ${success}/${results.length} applications`);
});

worker.on("completed", (job, result) => {
  const count = result?.results?.length ?? 0;
  console.log(`Job ${job.id} completed:`, count, "applications");
  if (result?.note) console.log("  →", result.note);
  if (result?.reportPath) console.log("  → report:", result.reportPath);
});

worker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

console.log("Apply worker running. Waiting for jobs...");
