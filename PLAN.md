# Full Setup Plan: Script/Keyword Reel Matcher Using Existing Apify Features

## Summary

Build a new **Reel Matcher** workflow that combines the current app's existing Apify features:

- Existing `/api/research`: finds Instagram reels through Apify.
- Existing `/api/transcript`: extracts transcripts for specific reel URLs.
- Existing `APIFY_TOKEN` in `.env.local`: keep server-only, never expose to browser.
- New feature: user enters a script/context and/or multiple keywords, the app finds related reels, extracts transcripts for the best candidates, scans transcript/caption for matches, then ranks results by relevance and virality.

Default decisions:

- Use a **rule-based MVP** first, no extra AI key required.
- Add a dedicated new page: `/matcher`.
- Extract transcripts for the **top 10 candidate reels** by default for cost control.
- Execute at most **3 generated search queries by default**, hard capped at **4**.
- Run at most **2 Apify search actor calls concurrently**.
- Cap the merged/deduped candidate pool at **120 reels** before transcription.

## Key Changes

### New UI: `/matcher`

Add a new sidebar item named **Reel Matcher**.

The page should include:

- Large textarea: `Script or context`
- Keyword input: comma/newline separated keywords
- Search controls:
  - `maxQueries`, default `3`, max `4`
  - `maxPages`, default `3`, max `10` per query
  - `searchConcurrency`, fixed at `2` for MVP
  - `candidatePoolLimit`, default `120`, max `150`
  - `transcriptLimit`, default `10`, max `25`
  - `minViews`, default `0`
  - `postedWithinDays`, default `0`
  - match mode: `Any keyword`, `All keywords`, `Script similarity`
- Result cards/table showing:
  - reel URL, creator, caption, views, likes, comments, normalized date
  - transcript snippet
  - matched keywords
  - transcript match score
  - caption match score
  - keyword coverage score
  - recency score
  - viral score
  - final score
  - explanation: why this reel matched

### New API: `POST /api/matcher`

Set the route duration explicitly:

```ts
export const maxDuration = 300;
```

The route should enforce its own abort timeout around **285 seconds** so it returns a controlled error before the platform kills the request.

Request body:

```ts
{
  context: string;
  keywords: string[];
  maxQueries?: number;        // default 3, clamp 1-4
  maxPages?: number;          // default 3, clamp 1-10 per query
  candidatePoolLimit?: number;// default 120, clamp 20-150
  transcriptLimit?: number;   // default 10, clamp 1-25
  minViews?: number;
  postedWithinDays?: number;
  matchMode?: "any" | "all" | "script";
}
```

Response body:

```ts
{
  queryPlan: {
    extractedKeywords: string[];
    generatedQueries: string[];
    executedQueries: string[];
    skippedQueries: string[];
    maxQueries: number;
    searchConcurrency: number;
    candidatePoolLimit: number;
    transcriptLimit: number;
  };
  items: MatchedReel[];
  warnings: string[];
}
```

`MatchedReel` should include normalized reel fields plus:

```ts
{
  transcript: string;
  matchedKeywords: string[];
  transcriptMatchScore: number;
  captionMatchScore: number;
  keywordCoverageScore: number;
  viralityScore: number;
  recencyScore: number;
  finalScore: number;
  matchReason: string;
}
```

## Server Logic

Create shared server helpers so the new route does not duplicate route-file logic:

- Apify search helper:
  - reuse the current `data-slayer~instagram-search-reels` endpoint.
  - accepts exactly one query per actor run.
  - sends `{ query, maxPages }` using the same field names already used by `/api/research`.
  - uses `maxWaitSecs=65` per search call.
  - returns normalized candidate reels.
- Query executor helper:
  - takes generated queries, slices to `maxQueries`, dedupes case-insensitively.
  - runs with fixed concurrency `2`.
  - if one query fails or returns 429, record a warning and continue if at least one query succeeds.
  - if all query calls fail, return a clear `502`.
- Apify transcript helper:
  - reuse the current `sian.agency~instagram-ai-transcript-extractor` endpoint.
  - transcribe only the top `transcriptLimit` URLs after dedupe, cheap filtering, and pool capping.
  - use one bulk call where possible, with `maxWaitSecs=145`.
- Text analyzer helper:
  - lowercases, removes punctuation, extracts hashtags, keyword phrases, repeated terms, and important words from script/context.
  - combines user keywords plus extracted keywords.
  - generates up to 12 candidate queries, but only the first `maxQueries` are executed.
- Timestamp helper:
  - normalize all source timestamps into `timestampMs: number | null` and `timestampIso: string | null`.
  - support `taken_at_date`, `timestamp`, `takenAt`, numeric seconds, numeric milliseconds, and ISO-like strings.
  - `postedWithinDays`, `viewsPerDay`, and `recencyScore` must use only `timestampMs`.
  - if a timestamp cannot be parsed, keep the reel but set `recencyScore = 0` and do not include it in `postedWithinDays` matches.
- Matcher helper:
  - compares keywords against transcript and caption.
  - `any`: at least one keyword match.
  - `all`: all user keywords must match somewhere.
  - `script`: weighted overlap between script/context terms and transcript/caption.
  - if `matchMode` is `"all"` but user keywords are empty, fall back to `"script"` instead of matching nothing.

Default flow:

```txt
User input
-> extract keywords/query plan
-> generate candidate queries
-> execute only maxQueries queries with concurrency 2
-> merge and dedupe by URL/code/id
-> normalize timestamps
-> apply cheap filters: minViews, postedWithinDays
-> pre-score by caption/keyword/engagement
-> cap merged candidate pool to candidatePoolLimit
-> sort candidate pool by pre-score
-> transcript top transcriptLimit
-> scan transcript + caption
-> score and rank
-> return final results plus warnings
```

Scoring:

```txt
finalScore =
  transcriptMatchScore * 0.35 +
  captionMatchScore * 0.20 +
  keywordCoverageScore * 0.20 +
  viralityScore * 0.20 +
  recencyScore * 0.05
```

Virality score should use:

- views
- likes/views ratio
- comments/views ratio
- views per day when `timestampMs` exists

## Setup Guide

1. Keep `.env.local` at project root:

```txt
APIFY_TOKEN=your_existing_apify_token
```

2. Do not add `NEXT_PUBLIC_APIFY_TOKEN`.

3. Run locally:

```bash
npm run dev
```

4. Open:

```txt
http://localhost:3000/matcher
```

5. Example test input:

```txt
Context:
I want reels about losing belly fat without going to the gym, focused on beginners and home workouts.

Keywords:
belly fat
home workout
no gym
beginner weight loss
```

Expected behavior:

- app generates multiple related search queries
- executes at most 3 queries by default
- never runs more than 2 Apify search actors at once
- caps the merged candidate pool before transcription
- extracts transcripts only for the top 10 candidates
- highlights matched keywords and transcript snippets
- ranks by relevance and virality

## Test Plan

Run:

```bash
npm run lint
npm run build
```

Manual tests:

- Empty context and empty keywords returns `400`.
- Context-only input generates search terms and returns results.
- Keywords-only input works.
- `matchMode: "all"` with no keywords falls back to `"script"`.
- `maxQueries` clamps to `1-4`.
- `maxPages` clamps to `1-10`.
- `candidatePoolLimit` clamps to `20-150`.
- `transcriptLimit` clamps to `1-25`.
- Multiple generated queries run with concurrency `2`, not sequential unbounded fan-out.
- One failed Apify search query records a warning while successful queries still produce results.
- All failed Apify search queries return `502`.
- 429/rate-limit responses do not trigger extra unbounded retries.
- Mixed timestamp fields normalize into comparable `timestampMs` values.
- Invalid timestamps do not crash scoring.
- `postedWithinDays` uses normalized timestamps only.
- Invalid/empty Apify token returns a clear server error.
- Transcript timeout returns a helpful message.
- Reels with no transcript still appear only if caption match is strong enough.
- No API key is visible in browser source or network responses.

## Assumptions

- Current `APIFY_TOKEN` in `.env.local` is valid and should be reused.
- MVP should avoid a new AI/LLM API key.
- Search fan-out must be bounded because each query is a separate Apify actor run.
- Apify account concurrent-run limits are protected by the fixed concurrency `2` limiter.
- Transcript extraction is the expensive step, so it only runs after dedupe, filters, pre-scoring, and pool capping.
- Instagram public reels are the primary target.
- Current Research, Profile Analyzer, and Transcript Extractor pages should remain intact.
- Next.js 16 local docs should be followed when implementing route handlers and env handling.
