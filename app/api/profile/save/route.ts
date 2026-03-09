import { NextRequest, NextResponse } from "next/server";
import { writeFileSync, mkdirSync  } from "fs";
import { resolve } from "path";
import type { UserProfile } from "@/automation/types";

export const runtime = "nodejs";

const PROFILE_DIR = resolve(process.cwd(), "data");
const PROFILE_PATH = resolve(PROFILE_DIR, "user-profile.json");

/**
 * Save user profile to disk so the server-side worker can access it.
 * The profile is stored in localStorage in the browser, but the worker
 * runs server-side and cannot access localStorage. This endpoint bridges
 * that gap by persisting the profile as a JSON file.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const profile = body as UserProfile;
    
    if (!profile || typeof profile !== "object") {
      return NextResponse.json(
        { error: "Invalid profile data" },
        { status: 400 }
      );
    }

    mkdirSync(PROFILE_DIR, { recursive: true });
    writeFileSync(PROFILE_PATH, JSON.stringify(profile, null, 2), "utf-8");

    return NextResponse.json({
      message: "Profile saved successfully",
      path: PROFILE_PATH,
    });
  } catch (err) {
    console.error("Profile save error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save profile" },
      { status: 500 }
    );
  }
}
