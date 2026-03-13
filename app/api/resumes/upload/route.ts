import { NextRequest, NextResponse } from "next/server";
import { mkdirSync, writeFileSync } from "fs";
import { resolve } from "path";
import pdfParse from "pdf-parse";
import type { RoleResume } from "@/automation/types";
import { parseResumeToProfilePatch } from "@/lib/gemini";
import {
  inferRoleFromFileName,
  sanitizeRole,
} from "@/lib/resume-parser";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB
const RESUME_DIR = resolve(process.cwd(), "data", "resumes");

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "GROQ_API_KEY is required for AI resume parsing. Add it to your .env file." },
        { status: 400 }
      );
    }

    const form = await req.formData();
    const file = form.get("file") as unknown;
    const roleRaw = form.get("role");

    if (
      !file ||
      typeof file === "string" ||
      typeof (file as Blob).arrayBuffer !== "function"
    ) {
      return NextResponse.json({ error: "PDF file is required." }, { status: 400 });
    }

    const blob = file as Blob & { name?: string };
    const uploadedName = (blob.name || "resume.pdf").trim() || "resume.pdf";
    if (!uploadedName.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Only PDF resumes are supported." },
        { status: 400 }
      );
    }
    const originalName = uploadedName;
    const safeOriginalName = safeName(uploadedName);

    const arr = await blob.arrayBuffer();
    const buffer = Buffer.from(arr);
    if (buffer.length > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Resume is too large. Max size is 8MB." },
        { status: 413 }
      );
    }

    const inferred = inferRoleFromFileName(safeOriginalName);
    const role =
      typeof roleRaw === "string" && roleRaw.trim()
        ? sanitizeRole(roleRaw)
        : inferred;

    mkdirSync(RESUME_DIR, { recursive: true });
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const storedName = `${role}_${id}.pdf`;
    const absolutePath = resolve(RESUME_DIR, storedName);
    const storagePath = `data/resumes/${storedName}`;
    writeFileSync(absolutePath, buffer);

    let parsedText = "";
    try {
      const parsed = await pdfParse(buffer);
      parsedText = parsed.text || "";
    } catch {
      // Keep resume upload successful even if text extraction fails.
      parsedText = "";
    }

    const profilePatch = await parseResumeToProfilePatch(parsedText);
    const resume: RoleResume = {
      id,
      role,
      fileName: originalName,
      storagePath,
      uploadedAt: new Date().toISOString(),
    };

    return NextResponse.json({ resume, profilePatch });
  } catch (err) {
    console.error("Resume upload error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload resume." },
      { status: 500 }
    );
  }
}
