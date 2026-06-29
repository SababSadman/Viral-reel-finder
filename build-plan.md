# Instagram Research Tool — Build Plan

## Project State

- Next.js 16 + Tailwind CSS v4 + Framer Motion is live with a dark "Antigravity Stack" landing page
- No API routes, no Apify integration, no `apify-client` package yet
- `walkthorugh.md` contains the full architecture guide and all code templates

---

## Actors Reference

### Sub-actors used in orchestration

| Actor | ID | Use case | Price |
|---|---|---|---|
| instagram-search-reels | `yODAxX2TEfBex0VwB` | PRIMARY keyword → reels. Cookieless, 125+ data points per reel | $2.50 / 1,000 |
| Instagram Scraper | `shu8hvrXbJbY3Eb9W` | Universal fallback — posts, reels, comments, hashtags, places, profiles | pay-per-result |
| apify/instagram-hashtag-scraper | named | Specific `#hashtag` → posts/reels | $1.90 / 1,000 |
| apify/instagram-post-scraper | named | Username → posts | $1.00 / 1,000 |
| apify/instagram-reel-scraper | named | Username → reels | $1.00 / 1,000 |
| apify/instagram-profile-scraper | named | Username → bio, follower count | $1.60 / 1,000 |
| apify/instagram-search-scraper | named | Keyword → discovers hashtags/profiles | included in search |

### Discovery routing logic

| Input type | Actor to call | Reason |
|---|---|---|
| keyword / contentAngle | `yODAxX2TEfBex0VwB` (instagram-search-reels) | Purpose-built for keyword → reel discovery, cookieless, richest data |
| hashtag | `apify/instagram-hashtag-scraper` | Best for a specific `#tag` |
| competitorProfile → reels | `apify/instagram-reel-scraper` | Scoped to one account |
| competitorProfile → posts | `apify/instagram-post-scraper` | Scoped to one account |
| mixed / fallback | `shu8hvrXbJbY3Eb9W` (Instagram Scraper) | Catches edge cases, handles any input type |

---

## Phase 1 — Apify Actor

Build `ig-research-actor/` as a separate project outside the Next.js repo.

### File structure

```
ig-research-actor/
├── .actor/
│   ├── actor.json
│   └── input_schema.json
├── src/
│   ├── main.js
│   ├── search-expander.js
│   ├── discovery.js
│   ├── normalize.js
│   ├── rank-and-filter.js
│   └── profile-analyzer.js
├── package.json
```

### Files to write

- `package.json` — `apify` ^3.2.0, `"type": "module"`
- `.actor/actor.json` — actor spec v1, points to input_schema
- `.actor/input_schema.json` — mode, searchType, query, contentType, location, limit, rawPoolSize, filters, sortBy
- `src/search-expander.js` — topic → hashtags/keywords/profiles. Uses Claude if `ANTHROPIC_API_KEY` is set, static fallback otherwise
- `src/discovery.js` — fans out to sub-actors based on expanded terms. Uses `yODAxX2TEfBex0VwB` as primary keyword path
- `src/normalize.js` — maps every sub-actor's field names to one unified shape (`id`, `shortCode`, `type`, `views`, `likes`, `comments`, `shares`, `timestamp`, `hashtags`)
- `src/rank-and-filter.js` — dedupe, filter (minViews/Likes/Comments, postedWithinDays, contentType), engagement scoring, sort + slice
- `src/profile-analyzer.js` — single profile mode, sorted by recency
- `src/main.js` — entry point, routes to discover vs profile mode

### instagram-search-reels input schema (confirmed from Apify Console)

This actor uses different input field names than the other apify/* actors — confirmed from the UI:

```json
{
  "searchQuery": "AI Automation",
  "maximumPages": 10
}
```

Do NOT use `search`, `query`, or `resultsLimit` — those are wrong for this actor. In `discovery.js`, call it like:

```js
Actor.call('data-slayer/instagram-search-reels', {
  searchQuery: keyword,
  maximumPages: Math.ceil(perKw / 30), // ~30 results per page
})
```

### normalize.js note

`instagram-search-reels` returns 125+ fields with different names than the named apify/* actors. Run it once with `maximumPages: 1` and diff a real output item against `normalize.js` before trusting it in production. This is the single most important verification step.

---

## Phase 2 — Next.js: Packages + Env

```bash
npm install apify-client
```

`.env.local`:
```
APIFY_TOKEN=apify_api_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
APIFY_ACTOR_ID=yourusername/ig-research-actor
ANTHROPIC_API_KEY=sk-ant-...   # optional, enables Claude topic expansion
```

---

## Phase 3 — API Routes

| File | Purpose |
|---|---|
| `src/app/api/research/route.ts` | Viral content finder + filters. Calls actor in `discover` mode |
| `src/app/api/profile/route.ts` | Profile analyzer. Validates URL, calls actor in `profile` mode |

Both use `client.actor(ACTOR_ID).call(input)` (blocking). For `rawPoolSize` above ~300, switch to `.start()` + polling or an Apify webhook on `ACTOR.RUN.SUCCEEDED`.

---

## Phase 4 — Frontend Pages

Keep the current landing page (`src/app/page.tsx`) as-is. Add routes:

| File | Purpose |
|---|---|
| `src/app/research/page.tsx` | Search form (topic, content type, location, limit, filters) + results |
| `src/app/research/ResultsTable.tsx` | Reusable results table (type, views, likes, comments, date, link) |
| `src/app/profile/page.tsx` | Instagram profile URL input + per-account content table sorted by date |

Add nav links to the existing header in `src/app/page.tsx` pointing to `/research` and `/profile`.

Match the existing dark aesthetic (`bg-[#07090e]`, `border-zinc-800`, violet/cyan accents).

---

## Phase 5 — normalize.js Verification

Before going to production, run each sub-actor with a small dataset and verify field name mappings:

| Sub-actor | Fields to verify |
|---|---|
| instagram-search-reels (`yODAxX2TEfBex0VwB`) | view/play count field name, shortCode equivalent, timestamp field |
| Instagram Scraper (`shu8hvrXbJbY3Eb9W`) | same as above, plus type detection for reels vs posts |
| apify/instagram-reel-scraper | `videoViewCount` vs `videoPlayCount` vs `playsCount` |
| apify/instagram-post-scraper | `likesCount` vs `likes`, `commentsCount` vs `comments` |

---

## Build Order

1. Run `instagram-search-reels` (`yODAxX2TEfBex0VwB`) manually with a small keyword query → confirm real field names → update `normalize.js`
2. Build and deploy the Apify actor, test end-to-end in Apify Console with `rawPoolSize: 20`
3. Wire up the **Profile Analyzer** first — simplest slice (one actor call, no ranking), validates the full Next.js ↔ Apify pipeline
4. Add **Viral Content Finder** with the keyword → reel discovery path
5. Add **Filters** — nearly free, already in `rank-and-filter.js`, just extra fields on the same input schema
6. Add **caching** (DB or in-memory, keyed by `query + contentType + location`, TTL 6–24h) before scaling `rawPoolSize` or opening to more users

---

## Operational Notes

**Cost control** — At $1–$1.90 per 1,000 results, a 200-item raw pool runs ~$0.20–$0.38 per search. Cache aggressively. Re-running the same query repeatedly without caching is pure waste.

**Async runs** — `client.actor(id).call()` blocks until done. Fine under ~60s. For larger pools, switch to `.start()` + poll `client.run(runId).get()` every few seconds, or use an Apify webhook.

**Language filtering** — Instagram scrapers don't expose a language field. Run caption text through `franc-min` inside `normalize.js`.

**Proxy** — All named apify actors run on Apify-managed residential proxies by default. If you hit blocks, enable/upgrade proxy on the actor — don't write custom anti-bot evasion.

**ToS** — All actors above operate on public pages only (no login required). Still a business-risk decision to review before this becomes a paid product.
