import { NextRequest, NextResponse } from 'next/server';
import type { MatchedReel, SeedReel, SimilarRequest } from '@/lib/matcher/types';
import {
  extractKeywordsFromContext,
  normalizeKeywords,
  generateQueries,
  buildScriptTerms,
} from '@/lib/matcher/text';
import {
  ApifyError,
  executeQueries,
  fetchSeedReel,
  shortcodeFromUrl,
  transcribeReels,
} from '@/lib/matcher/apify';
import { clamp, dedupe } from '@/lib/matcher/pool';
import { computePreScore, scoreReel } from '@/lib/matcher/score';

export const maxDuration = 300;

// Fixed for the MVP — protects the Apify account's concurrent-run limit.
const SEARCH_CONCURRENCY = 2;
// Return a controlled error before the platform hard-kills the request.
const ROUTE_TIMEOUT_MS = 285_000;

const DAY_MS = 86_400_000;

export async function POST(req: NextRequest) {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'APIFY_TOKEN is not configured' }, { status: 500 });
  }

  let body: SimilarRequest;
  try {
    body = (await req.json()) as SimilarRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const reelUrl = (body.reelUrl ?? '').trim();
  const seedCode = shortcodeFromUrl(reelUrl);
  if (!reelUrl || !seedCode) {
    return NextResponse.json(
      {
        error:
          "That doesn't look like a reel link. Open the reel and copy the URL from the address bar (it should contain \"/reel/\").",
      },
      { status: 400 },
    );
  }
  // Send Apify a clean, canonical URL regardless of how the user pasted it
  // (profile-grid link, /share/ link, missing protocol, tracking params, …).
  const canonicalUrl = `https://www.instagram.com/reel/${seedCode}/`;

  const extraKeywords = normalizeKeywords(
    Array.isArray(body.extraKeywords) ? body.extraKeywords : [],
  );

  const maxQueries = clamp(body.maxQueries, 1, 6, 3);
  const maxPages = clamp(body.maxPages, 1, 10, 3);
  const candidatePoolLimit = clamp(body.candidatePoolLimit, 20, 150, 120);
  const transcriptLimit = clamp(body.transcriptLimit, 1, 25, 10);
  const minViews = Math.max(0, Number(body.minViews) || 0);
  const postedWithinDays = Math.max(0, Number(body.postedWithinDays) || 0);
  const location = (body.location ?? '').trim().toLowerCase();

  const warnings: string[] = [];
  const now = Date.now();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);

  try {
    // ── 1. Fetch + understand the seed reel ──────────────────────────────
    const seedBase = await fetchSeedReel(canonicalUrl, token, controller.signal);
    const seedText = `${seedBase.transcript}\n${seedBase.caption}`.trim();

    if (!seedText && extraKeywords.length === 0) {
      return NextResponse.json(
        {
          error:
            'That reel has no transcript or caption to learn from. Try another reel or add a few keywords.',
        },
        { status: 422 },
      );
    }

    // ── 2. Derive keywords + queries from the seed (reuses Feature 4) ─────
    const extractedKeywords = extractKeywordsFromContext(seedText);
    const scriptTerms = buildScriptTerms(seedText, extraKeywords);
    const generatedQueries = generateQueries(extraKeywords, extractedKeywords);

    if (generatedQueries.length === 0) {
      return NextResponse.json(
        { error: 'Could not derive any search terms from that reel. Add a few keywords.' },
        { status: 422 },
      );
    }

    const executedPlan = generatedQueries.slice(0, maxQueries);
    const skippedQueries = generatedQueries.slice(maxQueries);

    const seed: SeedReel = { ...seedBase, derivedKeywords: extractedKeywords.slice(0, 12) };

    // ── 3. Execute searches (bounded concurrency) ────────────────────────
    const { candidates, executedQueries, cachedQueries, warnings: searchWarnings } =
      await executeQueries(
        executedPlan,
        maxPages,
        token,
        SEARCH_CONCURRENCY,
        controller.signal,
      );
    warnings.push(...searchWarnings);

    // ── 4. Merge, dedupe, drop the seed, cheap filters ───────────────────
    let pool = dedupe(candidates).filter(
      c => c.code !== seed.code && c.url !== seed.url,
    );

    if (minViews > 0) pool = pool.filter(c => c.views >= minViews);
    if (postedWithinDays > 0) {
      const cutoff = now - postedWithinDays * DAY_MS;
      pool = pool.filter(c => c.timestampMs !== null && c.timestampMs >= cutoff);
    }
    if (location) {
      pool = pool.filter(c => c.locationName.toLowerCase().includes(location));
    }

    const queryPlan = {
      extractedKeywords,
      generatedQueries,
      executedQueries,
      cachedQueries,
      skippedQueries,
      maxQueries,
      searchConcurrency: SEARCH_CONCURRENCY,
      candidatePoolLimit,
      transcriptLimit,
    };

    if (pool.length === 0) {
      return NextResponse.json({
        seed,
        queryPlan,
        items: [],
        warnings: [...warnings, 'No similar reels matched the search + filter criteria'],
      });
    }

    // ── 5. Pre-score, cap pool, pick top for transcription ───────────────
    for (const c of pool) c.preScore = computePreScore(c, scriptTerms, now);
    pool.sort((a, b) => b.preScore - a.preScore);
    pool = pool.slice(0, candidatePoolLimit);

    const toTranscribe = pool.slice(0, transcriptLimit).filter(c => c.url);

    // ── 6. Transcribe top candidates (best-effort) ───────────────────────
    let transcripts = new Map<string, string>();
    try {
      transcripts = await transcribeReels(
        toTranscribe.map(c => c.url),
        token,
        controller.signal,
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      warnings.push(
        `Transcription failed: ${(err as Error).message}. Ranking on captions only.`,
      );
    }

    // ── 7. Score everything against the seed's terms (script similarity) ──
    const scored: MatchedReel[] = [];
    for (const c of pool) {
      const transcript = transcripts.get(c.code) ?? transcripts.get(c.url) ?? '';
      const { reel, passed } = scoreReel(c, transcript, {
        matchMode: 'script',
        userKeywords: extraKeywords,
        scriptTerms,
        now,
      });
      if (passed) scored.push(reel);
    }

    scored.sort((a, b) => b.finalScore - a.finalScore);

    return NextResponse.json({ seed, queryPlan, items: scored, warnings });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timed out — try fewer queries, pages, or transcripts' },
        { status: 504 },
      );
    }
    if (err instanceof ApifyError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[/api/similar]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}
