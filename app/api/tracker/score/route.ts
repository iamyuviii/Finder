import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApplication, saveScore } from "@/lib/tracker-store";
import { scoreJobMatch } from "@/lib/gemini";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import pdfParse from "pdf-parse";

const ScoreSchema = z.object({
  jobId:          z.string().min(1),
  jobDescription: z.string().min(10, "Job description is too short"),
});

/** Load the user's default resume text from disk */
async function getResumeText(): Promise<string> {
  const profilePath = resolve(process.cwd(), "data", "user-profile.json");
  if (!existsSync(profilePath)) return "";

  try {
    const profile = JSON.parse(readFileSync(profilePath, "utf-8"));
    const resumes: Array<{ storagePath: string }> = profile.resumes ?? [];
    if (resumes.length === 0) return "";

    // Use the first (most recently uploaded) resume
    const resumePath = resolve(process.cwd(), resumes[0].storagePath);
    if (!existsSync(resumePath)) return "";

    const buf    = readFileSync(resumePath);
    const parsed = await pdfParse(buf);
    return parsed.text || "";
  } catch (err) {
    console.error("[tracker/score] Failed to read resume:", (err as Error).message);
    return "";
  }
}

export async function POST(req: NextRequest) {
  try {
    const body   = await req.json();
    const parsed = ScoreSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { jobId, jobDescription } = parsed.data;

    // Load the application to get job title
    const app = await getApplication(jobId);
    if (!app) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    // Extract resume text
    const resumeText = await getResumeText();
    if (!resumeText.trim()) {
      return NextResponse.json(
        { error: "No resume found. Upload a resume in your profile first." },
        { status: 422 }
      );
    }

    // Score via Groq
    const result = await scoreJobMatch(resumeText, jobDescription, app.jobTitle);

    // Persist back to Redis
    await saveScore(jobId, result.score, result.breakdown, result.summary);

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Scoring failed";
    console.error("[tracker/score] Error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
