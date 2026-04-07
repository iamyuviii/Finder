/**
 * Application Tracker Store — Redis-backed, production-ready.
 *
 * Data model:
 *   Hash  tracker:app:{jobId}   → all fields for one tracked application
 *   ZSet  tracker:apps          → jobId members scored by appliedAt (unix ms)
 *
 * Uses the same ioredis connection config as lib/queue.ts.
 * Works identically from the local automation worker AND the deployed frontend
 * because both connect to the same Redis Cloud instance.
 */

import Redis from "ioredis";

export interface ScoreBreakdown {
  skills: number;
  experience: number;
  education: number;
}

export interface TrackedApplication {
  jobId: string;
  jobTitle: string;
  company: string;
  jobUrl: string;
  appliedAt: string;       // ISO timestamp
  result: "submitted" | "failed" | "skipped" | "already-applied" | "unpaid";
  failureReason?: string;
  durationMs: number;
  totalAICalls: number;
  score?: number;
  scoreBreakdown?: ScoreBreakdown;
  scoreSummary?: string;
}

const APPS_ZSET  = "tracker:apps";
const APP_PREFIX = "tracker:app:";

let _redis: Redis | null = null;

function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis({
      host:     process.env.REDIS_HOST     || "localhost",
      port:     parseInt(process.env.REDIS_PORT || "6379", 10),
      username: process.env.REDIS_USERNAME || undefined,
      password: process.env.REDIS_PASSWORD || undefined,
      tls:      process.env.REDIS_TLS === "true" ? {} : undefined,
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });

    _redis.on("error", (err) => {
      console.error("[tracker-store] Redis error:", err.message);
    });
  }
  return _redis;
}

/** Flatten a TrackedApplication into a Redis hash-compatible string map */
function serialize(app: TrackedApplication): Record<string, string> {
  return {
    jobId:         app.jobId,
    jobTitle:      app.jobTitle,
    company:       app.company,
    jobUrl:        app.jobUrl,
    appliedAt:     app.appliedAt,
    result:        app.result,
    failureReason: app.failureReason ?? "",
    durationMs:    String(app.durationMs),
    totalAICalls:  String(app.totalAICalls),
    score:         app.score !== undefined ? String(app.score) : "",
    scoreBreakdown: app.scoreBreakdown ? JSON.stringify(app.scoreBreakdown) : "",
    scoreSummary:   app.scoreSummary ?? "",
  };
}

/** Reconstruct a TrackedApplication from a Redis hash */
function deserialize(raw: Record<string, string>): TrackedApplication {
  return {
    jobId:        raw.jobId,
    jobTitle:     raw.jobTitle,
    company:      raw.company,
    jobUrl:       raw.jobUrl,
    appliedAt:    raw.appliedAt,
    result:       raw.result as TrackedApplication["result"],
    failureReason: raw.failureReason || undefined,
    durationMs:   Number(raw.durationMs) || 0,
    totalAICalls: Number(raw.totalAICalls) || 0,
    score:        raw.score !== "" ? Number(raw.score) : undefined,
    scoreBreakdown: raw.scoreBreakdown ? JSON.parse(raw.scoreBreakdown) : undefined,
    scoreSummary:  raw.scoreSummary || undefined,
  };
}

/** Save (upsert) a tracked application to Redis */
export async function saveApplication(app: TrackedApplication): Promise<void> {
  const redis = getRedis();
  const key   = APP_PREFIX + app.jobId;
  const score = new Date(app.appliedAt).getTime(); // unix ms for sorted set

  const pipeline = redis.pipeline();
  pipeline.hset(key, serialize(app));
  pipeline.zadd(APPS_ZSET, score, app.jobId);
  await pipeline.exec();
}

/** Retrieve all tracked applications, newest first */
export async function getAllApplications(): Promise<TrackedApplication[]> {
  const redis = getRedis();

  // Get all jobIds ordered newest → oldest
  const ids = await redis.zrevrange(APPS_ZSET, 0, -1);
  if (ids.length === 0) return [];

  const pipeline = redis.pipeline();
  for (const id of ids) {
    pipeline.hgetall(APP_PREFIX + id);
  }

  const results = await pipeline.exec();
  if (!results) return [];

  const apps: TrackedApplication[] = [];
  for (const [err, data] of results) {
    if (err || !data || typeof data !== "object") continue;
    try {
      apps.push(deserialize(data as Record<string, string>));
    } catch {
      // skip malformed entries
    }
  }
  return apps;
}

/** Persist score data back onto an existing tracked application */
export async function saveScore(
  jobId: string,
  score: number,
  breakdown: ScoreBreakdown,
  summary: string
): Promise<void> {
  const redis = getRedis();
  const key   = APP_PREFIX + jobId;

  await redis.hset(key, {
    score:          String(score),
    scoreBreakdown: JSON.stringify(breakdown),
    scoreSummary:   summary,
  });
}

/** Get a single application by jobId */
export async function getApplication(jobId: string): Promise<TrackedApplication | null> {
  const redis = getRedis();
  const raw   = await redis.hgetall(APP_PREFIX + jobId);
  if (!raw || Object.keys(raw).length === 0) return null;
  return deserialize(raw as Record<string, string>);
}
