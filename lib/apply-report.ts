/**
 * Structured application report for debugging and analytics.
 * Captures what was filled, how, and the result for each application.
 */

import { mkdirSync, writeFileSync } from "fs";
import { resolve } from "path";

export interface FieldReport {
  label: string;
  fieldType: string;
  /** How the field was filled */
  method: "ai" | "heuristic" | "eeo" | "cached" | "custom-qa" | "skipped" | "pre-filled";
  /** The value that was filled */
  value: string;
  /** AI confidence or match quality */
  confidence?: number;
}

export interface StepReport {
  stepNumber: number;
  fields: FieldReport[];
  screenshotPath?: string;
}

export interface ApplicationReport {
  jobId: string;
  jobTitle: string;
  company: string;
  jobUrl: string;
  timestamp: string;
  steps: StepReport[];
  result: "submitted" | "failed" | "skipped" | "already-applied" | "unpaid";
  failureReason?: string;
  totalAICalls: number;
  totalCacheHits: number;
  durationMs: number;
}

const REPORTS_DIR = resolve(process.cwd(), ".apply-debug", "reports");

/** Save an application report to disk as JSON */
export function saveApplicationReport(report: ApplicationReport): string {
  mkdirSync(REPORTS_DIR, { recursive: true });
  const fileName = `${report.jobId}-${Date.now()}.json`;
  const filePath = resolve(REPORTS_DIR, fileName);
  writeFileSync(filePath, JSON.stringify(report, null, 2), "utf-8");
  return filePath;
}

/** Create a new report builder to accumulate data during an application */
export function createReportBuilder(
  jobId: string,
  jobTitle: string,
  company: string,
  jobUrl: string
) {
  const startTime = Date.now();
  const report: ApplicationReport = {
    jobId,
    jobTitle,
    company,
    jobUrl,
    timestamp: new Date().toISOString(),
    steps: [],
    result: "failed",
    totalAICalls: 0,
    totalCacheHits: 0,
    durationMs: 0,
  };

  let currentStep: StepReport | null = null;

  return {
    /** Start tracking a new form step */
    startStep(stepNumber: number) {
      currentStep = { stepNumber, fields: [] };
      report.steps.push(currentStep);
    },

    /** Log a field that was filled */
    addField(field: FieldReport) {
      if (currentStep) {
        currentStep.fields.push(field);
      }
    },

    /** Increment AI call counter */
    addAICall() {
      report.totalAICalls++;
    },

    /** Increment cache hit counter */
    addCacheHit() {
      report.totalCacheHits++;
    },

    /** Set the screenshot path for the current step */
    setStepScreenshot(path: string) {
      if (currentStep) {
        currentStep.screenshotPath = path;
      }
    },

    /** Set the result and optionally a failure reason */
    setResult(result: ApplicationReport["result"], reason?: string) {
      report.result = result;
      if (reason) report.failureReason = reason;
    },

    /** Finalize and save the report */
    save(): string {
      report.durationMs = Date.now() - startTime;
      return saveApplicationReport(report);
    },

    /** Get the current report data (for logging) */
    getReport(): ApplicationReport {
      report.durationMs = Date.now() - startTime;
      return report;
    },
  };
}
