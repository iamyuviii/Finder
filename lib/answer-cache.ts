/**
 * In-memory LRU cache for AI form-field answers.
 * Keyed on a hash of (label + fieldType + options).
 * Avoids duplicate API calls for identical questions across multi-step forms.
 * Cache is cleared between job applications.
 */

interface CacheEntry {
  answer: string;
  timestamp: number;
}

const MAX_CACHE_SIZE = 200;
const cache = new Map<string, CacheEntry>();

/** Build a deterministic cache key from field context */
export function buildCacheKey(
  label: string,
  fieldType: string,
  options?: string[]
): string {
  const parts = [
    label.toLowerCase().trim(),
    fieldType.toLowerCase().trim(),
  ];
  if (options && options.length > 0) {
    parts.push(options.map((o) => o.toLowerCase().trim()).sort().join("|"));
  }
  return parts.join(":::");
}

/** Get a cached answer, or undefined if not cached */
export function getCachedAnswer(key: string): string | undefined {
  const entry = cache.get(key);
  if (entry) {
    return entry.answer;
  }
  return undefined;
}

/** Store an answer in cache */
export function setCachedAnswer(key: string, answer: string): void {
  // Evict oldest entries if at capacity
  if (cache.size >= MAX_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { answer, timestamp: Date.now() });
}

/** Clear the entire cache (call between job applications) */
export function clearAnswerCache(): void {
  cache.clear();
}

/** Get current cache size (for logging) */
export function getCacheSize(): number {
  return cache.size;
}
