import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { applyQueue } from "@/lib/queue";
import {
  LINKEDIN_DATE_POSTED,
  LINKEDIN_EXPERIENCE,
  LINKEDIN_JOB_TYPE,
  LINKEDIN_REMOTE,
} from "@/automation/types";
import { randomUUID } from "crypto";

const ApplySchema = z.object({
  jobTitle: z.string().min(1).max(200),
  location: z.string().optional(),
  datePosted: z.enum(
    Object.keys(LINKEDIN_DATE_POSTED) as [keyof typeof LINKEDIN_DATE_POSTED]
  ),
  experience: z
    .array(
      z.enum(
        Object.keys(LINKEDIN_EXPERIENCE) as [keyof typeof LINKEDIN_EXPERIENCE]
      )
    )
    .optional(),
  jobType: z
    .array(
      z.enum(Object.keys(LINKEDIN_JOB_TYPE) as [keyof typeof LINKEDIN_JOB_TYPE])
    )
    .optional(),
  remote: z
    .array(
      z.enum(Object.keys(LINKEDIN_REMOTE) as [keyof typeof LINKEDIN_REMOTE])
    )
    .optional(),
  easyApplyOnly: z.boolean().optional(),
  maxApplications: z.coerce.number().min(1).max(50).optional(),
  userProfile: z.record(z.any()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ApplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const jobId = randomUUID();
    await applyQueue.add(
      "apply",
      {
        platform: "linkedin",
        jobTitle: parsed.data.jobTitle,
        location: parsed.data.location,
        filters: {
          datePosted: parsed.data.datePosted,
          experience: parsed.data.experience,
          jobType: parsed.data.jobType,
          remote: parsed.data.remote,
          easyApplyOnly: parsed.data.easyApplyOnly,
        },
        maxApplications: parsed.data.maxApplications ?? 25,
        userProfile: parsed.data.userProfile,
        jobId,
      },
      { jobId }
    );

    return NextResponse.json({
      message: "Job queued! The worker will process it shortly. Check the worker terminal for progress.",
      jobId,
    });
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? (err as NodeJS.ErrnoException).code : null;
    const isRedisDown = code === "ECONNREFUSED";
    if (isRedisDown) {
      return NextResponse.json(
        {
          error:
            "Redis is not running. Auto-apply requires Redis. Start Redis with: docker run -d -p 6379:6379 redis",
        },
        { status: 503 }
      );
    }
    console.error("Queue error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to queue" },
      { status: 500 }
    );
  }
}
