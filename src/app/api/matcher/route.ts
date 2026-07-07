import { NextRequest, NextResponse } from 'next/server';
import type { MatchedReel, MatchMode, MatcherRequest } from '@/lib/matcher/types';
import {
  extractKeywordsFromContext,
  normalizeKeywords,
  generateQueries,
  buildScriptTerms,
} from '@/lib/matcher/text';
import { ApifyError, executeQueries, transcribeReels } from '@/lib/matcher/apify';
import { computePreScore, scoreReel } from '@/lib/matcher/score';
import { clamp, dedupe } from '@/lib/matcher/pool';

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

  let body: MatcherRequest;
  try {
    body = (await req.json()) as MatcherRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const context = (body.context ?? '').trim();
  const userKeywords = normalizeKeywords(Array.isArray(body.keywords) ? body.keywords : []);

  if (!context && userKeywords.length === 0) {
    return NextResponse.json(
      { error: 'Provide a script/context or at least one keyword' },
      { status: 400 },
    );
  }

  const maxQueries = clamp(body.maxQueries, 1, 6, 3);
  const maxPages = clamp(body.maxPages, 1, 10, 3);
  const candidatePoolLimit = clamp(body.candidatePoolLimit, 20, 150, 120);
  const transcriptLimit = clamp(body.transcriptLimit, 1, 25, 10);
  const minViews = Math.max(0, Number(body.minViews) || 0);
  const postedWithinDays = Math.max(0, Number(body.postedWithinDays) || 0);
  const location = (body.location ?? '').trim().toLowerCase();

  // "all" with no keywords can never match — fall back to script similarity.
  let matchMode: MatchMode = body.matchMode ?? 'any';
  if ((matchMode === 'all' || matchMode === 'any') && userKeywords.length === 0) {
    matchMode = 'script';
  }

  const warnings: string[] = [];
  const now = Date.now();

  // ── 1. Build the query plan ────────────────────────────────────────────
  const extractedKeywords = extractKeywordsFromContext(context);
  const generatedQueries = generateQueries(userKeywords, extractedKeywords);
  const scriptTerms = buildScriptTerms(context, userKeywords);

  if (generatedQueries.length === 0) {
    return NextResponse.json(
      { error: 'Could not derive any search queries from the input' },
      { status: 400 },
    );
  }

  const executedPlan = generatedQueries.slice(0, maxQueries);
  const skippedQueries = generatedQueries.slice(maxQueries);

  // Terms used for pre-scoring the pool before transcription.
  const preScoreTerms = userKeywords.length ? userKeywords : scriptTerms;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);

  try {
    // ── 2. Execute searches (bounded concurrency) ────────────────────────
    const { candidates, executedQueries, warnings: searchWarnings } = await executeQueries(
      executedPlan,
      maxPages,
      token,
      SEARCH_CONCURRENCY,
      controller.signal,
    );
    warnings.push(...searchWarnings);

    // ── 3. Merge, dedupe, cheap filters ──────────────────────────────────
    let pool = dedupe(candidates);

    if (minViews > 0) pool = pool.filter(c => c.views >= minViews);
    if (postedWithinDays > 0) {
      const cutoff = now - postedWithinDays * DAY_MS;
      // Reels without a parseable timestamp are excluded from this filter.
      pool = pool.filter(c => c.timestampMs !== null && c.timestampMs >= cutoff);
    }
    if (location) {
      // Reels without a location tag are excluded when a location is requested.
      pool = pool.filter(c => c.locationName.toLowerCase().includes(location));
    }

    if (pool.length === 0) {
      return NextResponse.json({
        queryPlan: {
          extractedKeywords,
          generatedQueries,
          executedQueries,
          skippedQueries,
          maxQueries,
          searchConcurrency: SEARCH_CONCURRENCY,
          candidatePoolLimit,
          transcriptLimit,
        },
        items: [],
        warnings: [...warnings, 'No reels matched the search + filter criteria'],
      });
    }

    // ── 4. Pre-score, cap pool, pick top for transcription ───────────────
    for (const c of pool) c.preScore = computePreScore(c, preScoreTerms, now);
    pool.sort((a, b) => b.preScore - a.preScore);
    pool = pool.slice(0, candidatePoolLimit);

    const toTranscribe = pool.slice(0, transcriptLimit).filter(c => c.url);

    // ── 5. Transcribe top candidates (best-effort) ───────────────────────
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

    // ── 6. Score everything in the capped pool ───────────────────────────
    const scored: MatchedReel[] = [];
    for (const c of pool) {
      const transcript = transcripts.get(c.code) ?? transcripts.get(c.url) ?? '';
      const { reel, passed } = scoreReel(c, transcript, {
        matchMode,
        userKeywords,
        scriptTerms,
        now,
      });
      if (passed) scored.push(reel);
    }

    scored.sort((a, b) => b.finalScore - a.finalScore);

    return NextResponse.json({
      queryPlan: {
        extractedKeywords,
        generatedQueries,
        executedQueries,
        skippedQueries,
        maxQueries,
        searchConcurrency: SEARCH_CONCURRENCY,
        candidatePoolLimit,
        transcriptLimit,
      },
      items: scored,
      warnings,
    });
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
    console.error('[/api/matcher]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}
