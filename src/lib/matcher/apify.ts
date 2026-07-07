import type { CandidateReel, SeedReel } from './types';
import { timestampFromRaw } from './timestamp';

const SEARCH_ENDPOINT =
  'https://api.apify.com/v2/actors/data-slayer~instagram-search-reels/run-sync-get-dataset-items';
const TRANSCRIPT_ENDPOINT =
  'https://api.apify.com/v2/actors/sian.agency~instagram-ai-transcript-extractor/run-sync-get-dataset-items';

export class ApifyError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApifyError';
    this.status = status;
  }
}

// ── Search-result cache ────────────────────────────────────────────────────
// Trending content doesn't shift minute-to-minute, so we cache each query's
// results and reuse them for a day — this cuts Apify credit spend on repeat
// runs (the single most expensive part of a search). In-memory only: the cache
// lives per warm server instance, which is exactly what a persistent server or
// local `next dev` gives you; cold serverless invocations simply start empty
// and refill. Keyed purely by the public query + page depth, so there is no
// per-user data to leak.
const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const MAX_CACHE_TTL_MS = 48 * 60 * 60 * 1000; // spec cap: 24–48h

function cacheTtlMs(): number {
  const raw = Number(process.env.SEARCH_CACHE_TTL_MS);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_CACHE_TTL_MS;
  return Math.min(raw, MAX_CACHE_TTL_MS);
}

type CacheEntry = { at: number; candidates: CandidateReel[] };
const searchCache = new Map<string, CacheEntry>();

function cacheKey(query: string, maxPages: number): string {
  return `${maxPages}::${query.trim().toLowerCase()}`;
}

// Clone on the way in and out so downstream mutation (preScore, etc.) can never
// corrupt a cached entry or leak state between requests. CandidateReel is a flat
// object of primitives, so a shallow copy per item is sufficient.
function cloneCandidates(candidates: CandidateReel[]): CandidateReel[] {
  return candidates.map(c => ({ ...c }));
}

/** Drop expired entries and return a fresh cached copy for `key`, if any. */
function readCache(key: string): CandidateReel[] | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > cacheTtlMs()) {
    searchCache.delete(key);
    return null;
  }
  return cloneCandidates(entry.candidates);
}

function toArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object' && Array.isArray((payload as Record<string, unknown>).items)) {
    return (payload as { items: Record<string, unknown>[] }).items;
  }
  return [];
}

/** Normalize a raw search-actor item into a CandidateReel (preScore filled later). */
function normalizeSearchItem(raw: Record<string, unknown>): CandidateReel {
  const views = Number(raw.play_count ?? raw.ig_play_count ?? 0) || 0;
  const likes = Number(raw.like_count ?? 0) || 0;
  const comments = Number(raw.comment_count ?? 0) || 0;

  const caption = raw.caption as Record<string, unknown> | string | null;
  const captionText =
    typeof caption === 'object' && caption !== null
      ? String(caption.text ?? '')
      : String(caption ?? '');

  const user = raw.user as Record<string, unknown> | undefined;
  const code = raw.code ? String(raw.code) : '';
  const loc = raw.location as Record<string, unknown> | null | undefined;
  const locationName = String(loc?.name ?? loc?.short_name ?? '');
  const { timestampMs, timestampIso } = timestampFromRaw(raw);

  return {
    id: String(raw.id ?? raw.pk ?? code ?? ''),
    code,
    url: code ? `https://www.instagram.com/reel/${code}/` : '',
    ownerUsername: String(user?.username ?? ''),
    caption: captionText,
    views,
    likes,
    comments,
    timestampMs,
    timestampIso,
    locationName,
    preScore: 0,
  };
}

/**
 * Run one search-actor call for a single query, served from the day-long cache
 * when a matching query was run recently. Throws {@link ApifyError} on non-OK
 * responses so the caller can decide how to aggregate failures. The `cached`
 * flag lets callers report which queries cost no Apify credits.
 */
export async function searchReels(
  query: string,
  maxPages: number,
  token: string,
  signal: AbortSignal,
): Promise<{ candidates: CandidateReel[]; cached: boolean }> {
  const key = cacheKey(query, maxPages);
  const hit = readCache(key);
  if (hit) return { candidates: hit, cached: true };

  const url = `${SEARCH_ENDPOINT}?token=${token}&maxWaitSecs=65`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: query.trim(),
      maxPages: Math.min(Math.max(maxPages, 1), 10),
    }),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApifyError(
      `Apify search returned ${res.status}: ${text.slice(0, 160)}`,
      res.status,
    );
  }

  const candidates = toArray(await res.json()).map(normalizeSearchItem);
  searchCache.set(key, { at: Date.now(), candidates: cloneCandidates(candidates) });
  return { candidates, cached: false };
}

export type QueryExecution = {
  candidates: CandidateReel[];
  executedQueries: string[];
  /** Subset of executedQueries that were served from cache (no Apify spend). */
  cachedQueries: string[];
  warnings: string[];
};

/**
 * Execute queries with a fixed concurrency limit. Individual failures become
 * warnings; the run only fails hard when *every* query fails.
 */
export async function executeQueries(
  queries: string[],
  maxPages: number,
  token: string,
  concurrency: number,
  signal: AbortSignal,
): Promise<QueryExecution> {
  const candidates: CandidateReel[] = [];
  const executedQueries: string[] = [];
  const cachedQueries: string[] = [];
  const warnings: string[] = [];
  let successCount = 0;

  let cursor = 0;
  async function worker() {
    while (cursor < queries.length) {
      const index = cursor++;
      const query = queries[index];
      try {
        const { candidates: results, cached } = await searchReels(query, maxPages, token, signal);
        successCount++;
        executedQueries.push(query);
        if (cached) cachedQueries.push(query);
        candidates.push(...results);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
        const status = err instanceof ApifyError ? err.status : 0;
        const detail = status === 429 ? 'rate limited (429)' : (err as Error).message;
        warnings.push(`Query "${query}" failed: ${detail}`);
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, queries.length) },
    () => worker(),
  );
  await Promise.all(workers);

  if (successCount === 0) {
    throw new ApifyError(
      'All Apify search queries failed. Check your APIFY_TOKEN and try again.',
      502,
    );
  }

  return { candidates, executedQueries, cachedQueries, warnings };
}

/**
 * Pull the shortcode out of an Instagram reel/post URL, if present. Tolerant of
 * the real-world formats people paste:
 *   - https://www.instagram.com/reel/CODE/
 *   - https://www.instagram.com/reels/CODE/?igsh=…   (query junk)
 *   - https://www.instagram.com/username/reel/CODE/  (profile-grid link)
 *   - https://www.instagram.com/share/reel/CODE/     (mobile Share button)
 *   - instagram.com/p/CODE  /  /tv/CODE  (no protocol)
 */
export function shortcodeFromUrl(url: string): string {
  const match = url.match(
    /instagram\.com\/(?:[^/?#]+\/)*?(?:reel|reels|p|tv)\/([^/?#]+)/i,
  );
  return match ? match[1] : '';
}

/**
 * Bulk-transcribe reel URLs. Returns a map keyed by shortcode (falling back to
 * the returned URL) so callers can match results back to candidates even when
 * the actor canonicalizes `/reel/` to `/p/` or vice versa.
 */
export async function transcribeReels(
  urls: string[],
  token: string,
  signal: AbortSignal,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!urls.length) return map;

  const endpoint = `${TRANSCRIPT_ENDPOINT}?token=${token}&maxWaitSecs=145`;
  const actorInput =
    urls.length === 1
      ? { instagramUrl: urls[0], wordLevelTimestamps: false }
      : { instagramUrls: urls, wordLevelTimestamps: false };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(actorInput),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApifyError(
      `Apify transcript returned ${res.status}: ${text.slice(0, 160)}`,
      res.status,
    );
  }

  for (const raw of toArray(await res.json())) {
    const url = String(raw.instagramUrl ?? raw.url ?? raw.postUrl ?? '');
    const transcriptRaw = raw.transcript ?? raw.transcription ?? raw.text ?? '';
    const transcript = typeof transcriptRaw === 'string' ? transcriptRaw : '';
    const code = shortcodeFromUrl(url) || String(raw.shortCode ?? raw.code ?? '');
    if (code) map.set(code, transcript);
    if (url) map.set(url, transcript);
  }

  return map;
}

/**
 * Fetch the "seed" reel a user pastes for the Reel Lookalike feature. Uses the
 * same transcript actor, which also returns caption + engagement + timestamp
 * from a single URL. Throws {@link ApifyError} (422) when the actor returns
 * nothing usable — e.g. a private, deleted, or non-reel URL.
 *
 * `derivedKeywords` is filled in by the caller after keyword extraction.
 */
export async function fetchSeedReel(
  reelUrl: string,
  token: string,
  signal: AbortSignal,
): Promise<Omit<SeedReel, 'derivedKeywords'>> {
  const endpoint = `${TRANSCRIPT_ENDPOINT}?token=${token}&maxWaitSecs=145`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instagramUrl: reelUrl, wordLevelTimestamps: false }),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApifyError(
      `Apify could not read the seed reel (${res.status}): ${text.slice(0, 160)}`,
      res.status === 429 ? 429 : 502,
    );
  }

  const items = toArray(await res.json());
  if (!items.length) {
    throw new ApifyError(
      'Could not read that reel. Make sure the link is a public Instagram reel.',
      422,
    );
  }
  const raw = items[0];

  const captionRaw = raw.caption as Record<string, unknown> | string | null;
  const caption =
    typeof captionRaw === 'object' && captionRaw !== null
      ? String(captionRaw.text ?? '')
      : String(captionRaw ?? '');

  const transcriptRaw = raw.transcript ?? raw.transcription ?? raw.text ?? '';
  const transcript = typeof transcriptRaw === 'string' ? transcriptRaw : '';

  const owner = raw.owner as Record<string, unknown> | undefined;
  const resolvedUrl = String(raw.instagramUrl ?? raw.url ?? raw.postUrl ?? reelUrl);
  const code =
    shortcodeFromUrl(resolvedUrl) ||
    shortcodeFromUrl(reelUrl) ||
    String(raw.shortCode ?? raw.code ?? '');

  const { timestampMs, timestampIso } = timestampFromRaw(raw);

  return {
    url: resolvedUrl,
    code,
    ownerUsername: String(raw.ownerUsername ?? owner?.username ?? raw.username ?? ''),
    caption,
    transcript,
    views: Number(raw.videoViewCount ?? raw.videoPlayCount ?? raw.playCount ?? raw.play_count ?? 0) || 0,
    likes: Number(raw.likesCount ?? raw.likes ?? raw.like_count ?? 0) || 0,
    comments: Number(raw.commentsCount ?? raw.comments ?? raw.comment_count ?? 0) || 0,
    timestampMs,
    timestampIso,
  };
}
