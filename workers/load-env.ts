/**
 * Load .env.local before any queue/Redis code runs.
 * Worker runs outside Next.js, so it doesn't auto-load env files.
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env.local") });
