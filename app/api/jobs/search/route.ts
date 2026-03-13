import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchLinkedInJobs } from "@/automation/linkedin/search";
import {
  LINKEDIN_DATE_POSTED,
  LINKEDIN_EXPERIENCE,
  LINKEDIN_JOB_TYPE,
  LINKEDIN_REMOTE,
} from "@/automation/types";

const SearchSchema = z.object({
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
  maxResults: z.coerce.number().min(1).max(100).optional(),
  easyApplyOnly: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SearchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { jobTitle, location, datePosted, experience, jobType, remote, maxResults } =
      parsed.data;

    const sessionPath = process.env.LINKEDIN_SESSION_PATH || ".linkedin-session.json";
    const headless = process.env.HEADLESS !== "false";

    const jobs = await searchLinkedInJobs({
      jobTitle,
      location,
      filters: { datePosted, experience, jobType, remote, easyApplyOnly: parsed.data.easyApplyOnly },
      maxResults: maxResults ?? 25,
      headless,
      storageStatePath: sessionPath,
    });

    return NextResponse.json({ jobs });
  } catch (err) {
    console.error("Search error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Search failed" },
      { status: 500 }
    );
  }
}
