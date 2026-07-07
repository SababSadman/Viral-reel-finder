# Feature 5 Plan: "Reel Lookalike" — paste a reel link, get similar reels

## Origin

Two ideas were raised:

- **Idea A** — search + transcribe found reels, rank by how well they match my current
  context, show results on the right.
- **Idea B** — paste a reel I like, and the app finds relevant / same-context reels.

**Decision:** Build **Idea B** as a new **Feature 5 (`/similar`)**. Do **not** build Idea A
as a separate feature — it overlaps Feature 4 (`/matcher`) by ~85%, and its distinctive
"transcribe every found reel" behavior is cost/time-prohibitive. The useful bits of A
(two-column layout, context-only ranking) are small tweaks that belong in Feature 4.

## Why B is feasible and cheap

The transcript actor already in use — `sian.agency~instagram-ai-transcript-extractor` —
returns **caption, hashtags, views, likes, comments, owner, timestamp, and language** from
a single reel URL, not just the transcript (see `src/app/api/transcript/route.ts`
`normalize()`). So understanding the seed reel costs exactly **one** Apify call, and
everything after that is Feature 4's existing pipeline.

Apify call budget per run:
- `1` seed transcript call
- `≤ maxQueries` (default 3) search calls — `data-slayer~instagram-search-reels`
- `1` bulk transcript call for the top-N candidates

Same profile as Feature 4 plus one seed call — comfortably inside `maxDuration = 300`.

## Reuse map (almost no new engine code)

| Concern | Reuse from | New? |
|---|---|---|
| Extract keywords/terms from seed text | `src/lib/matcher/text.ts` (`extractKeywordsFromContext`, `normalizeKeywords`, `generateQueries`, `buildScriptTerms`) | reuse |
| Search + bounded concurrency | `src/lib/matcher/apify.ts` (`executeQueries`) | reuse |
| Bulk transcribe top-N | `src/lib/matcher/apify.ts` (`transcribeReels`) | reuse |
| Dedupe / filter / pre-score / cap / score / rank | `src/app/api/matcher/route.ts` + `src/lib/matcher/score.ts` | reuse |
| Timestamp normalization | `src/lib/matcher/timestamp.ts` | reuse |
| **Fetch the seed reel's transcript + caption** | — | **new** helper |
| **Assemble seed context, exclude seed from results** | — | **new**, small |

## New pieces

### New helper: `fetchSeedReel(url, token, signal)`
In `src/lib/matcher/apify.ts`. Calls the transcript actor for one URL and returns the seed's
`transcript`, `caption`, `hashtags`, `ownerUsername`, `views/likes/comments`, `timestampMs`,
plus its `code` (via `shortcodeFromUrl`). Reuses the same actor + `maxWaitSecs` conventions.

### New route: `POST /api/similar`
`maxDuration = 300`, own abort timeout ~285s (mirror `/api/matcher`).

Request:
```ts
{
  reelUrl: string;          // required — the seed reel
  extraKeywords?: string[]; // optional — nudge the search
  maxQueries?: number;      // default 3, clamp 1-4
  maxPages?: number;        // default 3, clamp 1-10
  candidatePoolLimit?: number; // default 120, clamp 20-150
  transcriptLimit?: number; // default 10, clamp 1-25
  minViews?: number;
  postedWithinDays?: number;
  location?: string;        // reuse the Feature 4 location filter
}
```

Flow:
```txt
reelUrl
-> validate + shortcodeFromUrl (400 if not an instagram reel/post URL)
-> fetchSeedReel  (1 Apify transcript call)
-> seedText = seed.transcript + "\n" + seed.caption
-> if seedText is empty (music-only, no caption) -> 422 "couldn't read the seed reel"
-> extracted = extractKeywordsFromContext(seedText)
   scriptTerms = buildScriptTerms(seedText, extraKeywords + seed hashtags)
   queries = generateQueries(extraKeywords + seed hashtags, extracted)
-> executeQueries (concurrency 2)  ── identical to Feature 4 from here ──
-> merge + dedupe + cheap filters (minViews, postedWithinDays, location)
-> EXCLUDE the seed reel itself (by code/id/url)
-> pre-score, cap pool, transcribe top transcriptLimit
-> scoreReel against seed scriptTerms  (matchMode fixed to "script")
-> rank by finalScore
-> return { seed, queryPlan, items, warnings }
```

Response adds a `seed` block so the UI can show "finding reels like this one":
```ts
{
  seed: {
    url, code, ownerUsername, caption, transcript,
    views, likes, comments, timestampIso, derivedKeywords
  };
  queryPlan: { ...same as matcher... };
  items: MatchedReel[];   // reuse existing type (now includes locationName)
  warnings: string[];
}
```

### New UI: `/similar`
Sidebar item **"Find Similar"** (icon e.g. `Copy` / `GitCompare`).

- One prominent input: **Reel URL** (paste-and-go).
- A seed preview card once fetched: creator, caption, transcript snippet, derived keywords.
- Optional advanced (collapsed): extra keywords, maxQueries, maxPages, pool, transcripts,
  minViews, postedWithinDays, location.
- Results reuse `MatchedResults.tsx` unchanged.
- Two-column layout (seed + controls left, ranked results right) — this satisfies Idea A's
  "results on the right" want, on the feature where it actually makes sense.

## What to change in Feature 4 (from Idea A), optional & small

- Add a **"Context match only"** scoring preset — bias weights toward transcript+caption
  overlap and down-weight virality/recency. This is a weights tweak in `score.ts`, not a
  new feature.
- Optional two-column layout for `/matcher` results.

Both are nice-to-haves; skip unless wanted.

## Honest limits (read before building)

1. **"Similar" = shared topics/keywords, not semantic or visual similarity.** Scoring is
   literal term overlap. It's genuinely useful and free, but label it "topic match," not
   "vibe match."
2. **Seed must be public and have speech or a caption.** Music-only reels with empty
   captions yield no seed context → return a clear 422 and ask for a different reel.
3. **Search recall depends on `data-slayer~instagram-search-reels`.** We can only rank what
   that actor surfaces for the derived queries; a very niche seed may return thin results.
4. **No new visual/audio matching.** Apify won't give us "reels that look like this."

## Phase 2 (optional): real semantic matching

Swap literal overlap for **embedding cosine similarity**:
- Embed the seed text once and each candidate's transcript+caption.
- Rank by cosine similarity instead of substring overlap.
- Needs an embeddings API key (Voyage / OpenAI / Cohere / Claude) — breaks the current
  "no AI key" MVP rule, adds small per-reel cost.
- This is where "matches my context the **most**" becomes literally true.
- Cleanly swappable: only `overlapScore` in `score.ts` changes; the rest of the pipeline
  is untouched.

## Test plan

- Invalid / non-Instagram URL -> 400.
- Valid reel with speech -> seed transcript populated, similar reels returned.
- Music-only reel, empty caption -> 422 with helpful message.
- Seed reel never appears in its own results.
- `extraKeywords` bias the queries without breaking the seed-derived ones.
- All Feature 4 clamps still hold (maxQueries 1-4, etc.).
- Location / minViews / postedWithinDays filters behave as in Feature 4.
- One failed search query -> warning, others still produce results.
- All search queries fail -> 502.
- Seed transcript call fails/timspace out -> clear error, no crash.
- No APIFY_TOKEN visible in browser network responses.

## Assumptions

- Reuse existing `APIFY_TOKEN`; no new env var for Phase 1.
- Feature 4 engine (`src/lib/matcher/*`) stays the shared core; Feature 5 is a thin new
  entry point over it.
- Existing pages (Research, Profile, Transcript, Matcher) remain intact.
