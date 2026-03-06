/**
 * Worker runs outside Next.js, so it doesn't auto-load env files.
 * Load .env first, then .env.local to mirror Next.js precedence.
 */
import { config } from "dotenv";
import { resolve } from "path";

config({ path: resolve(process.cwd(), ".env") });
config({ path: resolve(process.cwd(), ".env.local"), override: true });
