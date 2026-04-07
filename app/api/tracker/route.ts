import { NextResponse } from "next/server";
import { getAllApplications } from "@/lib/tracker-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const apps = await getAllApplications();
    return NextResponse.json({ applications: apps, total: apps.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load tracker";
    const isRedisDown = msg.includes("ECONNREFUSED");

    return NextResponse.json(
      {
        error: isRedisDown
          ? "Redis is not reachable. Ensure REDIS_HOST/REDIS_PORT are set correctly."
          : msg,
      },
      { status: isRedisDown ? 503 : 500 }
    );
  }
}
