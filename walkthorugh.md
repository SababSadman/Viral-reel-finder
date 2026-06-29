# Instagram & Social Content Research Actor — Full Walkthrough

A complete build guide for an Apify Actor that powers an Instagram content research tool (Viral Content Finder, Filters, and Profile Analyzer), wired into a Next.js + Tailwind frontend.

---

## 1. Architecture at a glance

```
Next.js form (topic, content type, filters)
        │
        ▼
Next.js API route  ──calls──►  Apify Actor (your code)
                                     │
                          ┌──────────┼──────────┐
                          ▼          ▼          ▼
                  search-expander  discovery   normalize
                  (topic → terms)  (fan out to  (one shape
                                   sub-actors)   for everything)
                                     │
                                     ▼
                          dedupe → filter → score → rank
                                     │
                                     ▼
                              Actor.pushData()
                                     │
                                     ▼
                       Next.js API route returns JSON
                                     │
                                     ▼
                         Tailwind results table
```

**The core decision this build relies on:** don't reverse-engineer Instagram's private API yourself. Instagram changes its anti-bot fingerprinting and internal endpoints constantly — that's a full-time maintenance burden, not a feature of your product. Instead, treat scraping as a solved sub-problem and call existing, maintained Apify actors from inside your own actor. Your actual code is the orchestration layer: search strategy, deduplication, scoring, and filtering. That's where the product value is.

### Sub-actors used (pricing checked late May 2026, pay-per-result)

| Actor | Use it for | Price |
|---|---|---|
| `apify/instagram-search-scraper` | Keyword → discovers hashtags, profiles, places, popular reels | included in search |
| `apify/instagram-hashtag-scraper` | A specific hashtag → posts/reels under it | $1.90 / 1,000 |
| `apify/instagram-post-scraper` | A username → all their posts (incl. reels) | $1.00 / 1,000 |
| `apify/instagram-reel-scraper` | A username or hashtag → reels w/ views, shares, transcript | $1.00 / 1,000 |
| `apify/instagram-profile-scraper` | A username → bio, follower count, etc. | $1.60 / 1,000 |
| `apify/instagram-scraper` | One-stop fallback for mixed input types | $1.50 / 1,000 |

Note: hashtag-based discovery is the most volatile of these (hashtag ranking pages change often on Instagram's end). Lean on `instagram-search-scraper` + `instagram-reel-scraper` as your primary discovery path; treat `instagram-hashtag-scraper` as a supplementary signal.

---

## 2. Prerequisites

- An Apify account + API token (Console → Settings → Integrations)
- Node.js 18+ and the Apify CLI: `npm install -g apify-cli`
- An existing Next.js (App Router) + Tailwind project
- Optional: an Anthropic API key, used only to expand a topic into related hashtags/keywords (e.g. "football" → `#football`, `soccer`, `fifa`, `premierleague`)

---

## 3. Step 1 — Scaffold the Actor

```bash
apify create ig-research-actor --template node-actor
cd ig-research-actor
```

Project structure:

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

### `package.json`

```json
{
  "name": "ig-research-actor",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node src/main.js"
  },
  "dependencies": {
    "apify": "^3.2.0"
  }
}
```



### `.actor/actor.json`

```json
{
  "actorSpecification": 1,
  "name": "ig-research-actor",
  "version": "1.0",
  "buildTag": "latest",
  "input": "./input_schema.json",


}
```

### `.actor/input_schema.json`

Covers the Viral Content Finder, Filters, and Profile Analyzer in one schema via a `mode` switch.

```json
{
  "title": "IG Research Actor Input",
  "type": "object",
  "schemaVersion": 1,
  "properties": {
    "mode": {
      "title": "Mode",
      "type": "string",
      "enum": ["discover", "profile"],
      "enumTitles": ["Viral content finder", "Profile analyzer"],
      "default": "discover"
    },
    "searchType": {
      "title": "Search type",
      "type": "string",
      "enum": ["keyword", "hashtag", "competitorProfile", "contentAngle"],
      "default": "keyword"
    },
    "query": {
      "title": "Topic / keyword / #hashtag / @profile / angle",
      "type": "string",
      "editor": "textfield"
    },
    "contentType": {
      "title": "Content type",
      "type": "string",
      "enum": ["reels", "posts", "both"],
      "default": "reels"
    },
    "location": {
      "title": "Location",
      "type": "string",
      "default": "worldwide"
    },
    "limit": {
      "title": "Max results to return",
      "type": "integer",
      "default": 20,
      "maximum": 200
    },
    "rawPoolSize": {
      "title": "Raw posts to pull before ranking",
      "type": "integer",
      "default": 200,
      "maximum": 1000
    },
    "minViews": { "title": "Minimum views", "type": "integer", "default": 0 },
    "minLikes": { "title": "Minimum likes", "type": "integer", "default": 0 },
    "minComments": { "title": "Minimum comments", "type": "integer", "default": 0 },
    "postedWithinDays": { "title": "Posted within (days)", "type": "integer", "default": 0 },
    "language": { "title": "Language filter (ISO code, blank = any)", "type": "string", "default": "" },
    "sortBy": {
      "title": "Sort by",
      "type": "string",
      "enum": ["views", "engagementScore", "likes", "comments"],
      "default": "engagementScore"
    }
  },
  "required": ["query"]
}
```

---

## 4. Step 2 — Orchestration modules

### `src/search-expander.js`

Turns a topic into the related hashtags/keywords you described (`football → #football, soccer, fifa, premierleague`). Uses a cheap Claude call when an API key is configured; falls back to a trivial heuristic otherwise so the actor never hard-fails on this step.

```javascript
export async function expandTopic(query, searchType) {
  if (searchType === 'hashtag') {
    return { hashtags: [normalizeHashtag(query)], keywords: [], profiles: [] };
  }

  if (searchType === 'competitorProfile') {
    return { hashtags: [], keywords: [], profiles: [extractUsername(query)] };
  }

  // keyword / contentAngle -> expand into related hashtags + keywords
  if (process.env.ANTHROPIC_API_KEY) {
    return expandWithClaude(query);
  }
  return expandWithStaticFallback(query);
}

async function expandWithClaude(query) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: `Given the topic "${query}", return ONLY a JSON object of the form ` +
          `{"hashtags": ["#x", ... 5-8 items], "keywords": ["x", ... 3-5 items]}. ` +
          `No prose, no markdown fences, just the JSON object.`,
      }],
    }),
  });
  const data = await res.json();
  const parsed = JSON.parse(data.content[0].text);
  return { hashtags: parsed.hashtags || [], keywords: parsed.keywords || [], profiles: [] };
}

function expandWithStaticFallback(query) {
  return { hashtags: [normalizeHashtag(query)], keywords: [query], profiles: [] };
}

function normalizeHashtag(q) {
  return '#' + q.replace(/^#/, '').replace(/\s+/g, '').toLowerCase();
}

function extractUsername(q) {
  return q.replace(/^@/, '').split('/').filter(Boolean).pop();
}
```

### `src/discovery.js`

Fans out to the right sub-actor(s) depending on what `search-expander.js` produced. `Actor.call()` runs another actor on your account and waits for it to finish; `Actor.newClient()` gives you a pre-authenticated client to read that run's dataset.

```javascript
import { Actor } from 'apify';

export async function runDiscovery(terms, opts) {
  const { hashtags = [], keywords = [], profiles = [] } = terms;
  const { contentType, rawPoolSize } = opts;
  const client = Actor.newClient();
  const calls = [];

  if (hashtags.length) {
    const perTag = Math.max(10, Math.ceil(rawPoolSize / hashtags.length));
    for (const tag of hashtags) {
      calls.push(
        Actor.call('apify/instagram-hashtag-scraper', {
          hashtags: [tag],
          resultsLimit: perTag,
        }).then(run => client.dataset(run.defaultDatasetId).listItems())
      );
    }
  }

  if (keywords.length) {
    const perKw = Math.max(10, Math.ceil(rawPoolSize / keywords.length));
    for (const kw of keywords) {
      calls.push(
        Actor.call('apify/instagram-search-scraper', {
          search: kw,
          searchType: 'hashtag',
          searchLimit: perKw,
        }).then(run => client.dataset(run.defaultDatasetId).listItems())
      );
    }
  }

  if (profiles.length) {
    const actorId = contentType === 'posts'
      ? 'apify/instagram-post-scraper'
      : 'apify/instagram-reel-scraper';
    calls.push(
      Actor.call(actorId, {
        usernames: profiles,
        resultsLimit: rawPoolSize,
      }).then(run => client.dataset(run.defaultDatasetId).listItems())
    );
  }

  const datasets = await Promise.all(calls);
  return datasets.flatMap(d => d.items);
}
```

### `src/normalize.js`

The most important file in the project. Every sub-actor returns slightly different field names; this is the only place that needs to know those differences. Everything downstream — filtering, scoring, the frontend table — works against one shape.

```javascript
// IMPORTANT: field names below are based on the documented output shape of
// each Apify Instagram actor as of mid-2026. Actor maintainers do change
// field names between versions — run each sub-actor once with a tiny
// resultsLimit (5-10) and diff a real output item against this file before
// trusting it in production.

export function normalize(item) {
  return {
    id: item.id || item.shortCode,
    shortCode: item.shortCode,
    type: inferType(item),
    url: item.url || `https://www.instagram.com/p/${item.shortCode}/`,
    caption: item.caption || '',
    ownerUsername: item.ownerUsername || item.owner?.username || '',
    views: firstDefined(item.videoViewCount, item.videoPlayCount, item.viewsCount, item.playsCount, 0),
    likes: firstDefined(item.likesCount, item.likes, 0),
    comments: firstDefined(item.commentsCount, item.comments, 0),
    shares: firstDefined(item.sharesCount, item.shares, 0),
    timestamp: item.timestamp || item.takenAt || null,
    hashtags: item.hashtags || extractHashtags(item.caption),
  };
}

function inferType(item) {
  if (item.productType === 'clips' || item.type === 'Video' || item.isVideo) return 'reels';
  return 'posts';
}

function firstDefined(...vals) {
  return vals.find(v => v !== undefined && v !== null) ?? 0;
}

function extractHashtags(caption = '') {
  return (caption.match(/#\w+/g) || []).map(h => h.toLowerCase());
}
```

### `src/rank-and-filter.js`

The actual "intelligence" of the product — this is where the Viral Content Finder and the Filters feature both live.

```javascript
export function dedupe(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = item.shortCode || item.id || item.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function applyFilters(items, f) {
  return items.filter(item => {
    if (f.minViews && (item.views || 0) < f.minViews) return false;
    if (f.minLikes && (item.likes || 0) < f.minLikes) return false;
    if (f.minComments && (item.comments || 0) < f.minComments) return false;
    if (f.postedWithinDays) {
      const ageDays = (Date.now() - new Date(item.timestamp)) / 86400000;
      if (ageDays > f.postedWithinDays) return false;
    }
    if (f.contentType && f.contentType !== 'both' && item.type !== f.contentType) return false;
    return true;
  });
}

// Weighted engagement score: views are the headline metric, but comments
// signal real engagement more than passive likes, so they're weighted up.
// Image posts have no view count, so they fall back to a likes/comments mix.
export function scoreEngagement(item) {
  const { views = 0, likes = 0, comments = 0 } = item;
  if (views === 0) return likes * 0.05 + comments * 0.5;
  return (likes * 1 + comments * 6) / views;
}

export function rankAndSlice(items, { sortBy, limit }) {
  const scored = items.map(i => ({ ...i, engagementScore: scoreEngagement(i) }));
  scored.sort((a, b) => (b[sortBy] ?? b.engagementScore) - (a[sortBy] ?? a.engagementScore));
  return scored.slice(0, limit);
}
```

### `src/profile-analyzer.js`

Powers the Profile Analyzer feature — same normalize step, no cross-post ranking, sorted by recency instead.

```javascript
import { Actor } from 'apify';
import { normalize } from './normalize.js';

export async function analyzeProfile({ query, contentType, rawPoolSize }) {
  const username = query.replace(/^@/, '').split('/').filter(Boolean).pop();
  const actorId = contentType === 'posts'
    ? 'apify/instagram-post-scraper'
    : 'apify/instagram-reel-scraper';

  const run = await Actor.call(actorId, {
    usernames: [username],
    resultsLimit: rawPoolSize,
  });

  const client = Actor.newClient();
  const { items } = await client.dataset(run.defaultDatasetId).listItems();

  return items
    .map(normalize)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}
```

### `src/main.js`

```javascript
import { Actor } from 'apify';
import { expandTopic } from './search-expander.js';
import { runDiscovery } from './discovery.js';
import { normalize } from './normalize.js';
import { dedupe, applyFilters, rankAndSlice } from './rank-and-filter.js';
import { analyzeProfile } from './profile-analyzer.js';

await Actor.init();
const input = await Actor.getInput();

try {
  if (input.mode === 'profile') {
    const rows = await analyzeProfile(input);
    await Actor.pushData(rows);
  } else {
    const terms = await expandTopic(input.query, input.searchType);
    const raw = await runDiscovery(terms, input);
    const normalized = raw.map(normalize);
    const deduped = dedupe(normalized);
    const filtered = applyFilters(deduped, input);
    const top = rankAndSlice(filtered, input);
    await Actor.pushData(top);
  }
} catch (err) {
  Actor.log.exception(err, 'Actor run failed');
  throw err;
} finally {
  await Actor.exit();
}
```

---

## 5. Step 3 — Test and deploy the Actor

```bash
# run locally with a sample input
apify run

# authenticate the CLI with your Apify account
apify login

# push the actor to your Apify account
apify push
```

In the Apify Console:

1. Open your pushed actor → **Settings → Environment variables** → add `ANTHROPIC_API_KEY` as a secret (only needed if you're using the Claude expansion path).
2. Run it manually once with a small `rawPoolSize` (e.g. 20) and `query: "AI Automation"` to confirm real output before wiring up the frontend.
3. **Open a couple of raw items from the underlying sub-actor datasets and compare field names against `normalize.js`** — this is the step most worth doing carefully, since it's the one place a silent mismatch (e.g. `videoPlayCount` vs `playsCount`) would quietly zero out your view counts without erroring.
4. Note the actor's full ID (`yourusername/ig-research-actor`) — you'll need it in Next.js.

---

## 6. Step 4 — Next.js integration

```bash
npm install apify-client
```

`.env.local`:

```
APIFY_TOKEN=apify_api_xxxxxxxxxxxxxxxxxxxxxxxxxxxx
APIFY_ACTOR_ID=yourusername/ig-research-actor
```

### `app/api/research/route.js` — Viral Content Finder + Filters

```javascript
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const ACTOR_ID = process.env.APIFY_ACTOR_ID;

export async function POST(req) {
  const body = await req.json();

  const input = {
    mode: 'discover',
    searchType: body.searchType || 'keyword',
    query: body.query,
    contentType: body.contentType || 'reels',
    location: body.location || 'worldwide',
    limit: body.limit || 20,
    rawPoolSize: body.rawPoolSize || 200,
    minViews: body.minViews || 0,
    minLikes: body.minLikes || 0,
    minComments: body.minComments || 0,
    postedWithinDays: body.postedWithinDays || 0,
    language: body.language || '',
    sortBy: body.sortBy || 'engagementScore',
  };

  try {
    // .call() blocks until the run finishes — fine for runs under ~60s.
    // For larger rawPoolSize values, switch to .start() + polling, or
    // an Apify webhook hitting a separate route on ACTOR.RUN.SUCCEEDED.
    const run = await client.actor(ACTOR_ID).call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return Response.json({ items, runId: run.id });
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Actor run failed' }, { status: 500 });
  }
}
```

### `app/api/profile/route.js` — Profile Analyzer

```javascript
import { ApifyClient } from 'apify-client';

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const ACTOR_ID = process.env.APIFY_ACTOR_ID;

const PROFILE_RE = /instagram\.com\/([A-Za-z0-9._]+)\/?$/;
const POST_RE = /instagram\.com\/(p|reel)\//;

export async function POST(req) {
  const { url, contentType } = await req.json();

  if (POST_RE.test(url)) {
    return Response.json(
      { error: 'That looks like a single post/reel URL, not a profile URL.' },
      { status: 400 }
    );
  }

  const match = url.match(PROFILE_RE);
  if (!match) {
    return Response.json({ error: 'Could not parse an Instagram profile URL.' }, { status: 400 });
  }

  const input = {
    mode: 'profile',
    query: match[1],
    contentType: contentType || 'reels',
    rawPoolSize: 50,
  };

  try {
    const run = await client.actor(ACTOR_ID).call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();
    return Response.json({ items, runId: run.id });
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Actor run failed' }, { status: 500 });
  }
}
```

### `app/research/page.jsx` — the form (Feature 1 + Feature 4)

```jsx
'use client';

import { useState } from 'react';
import ResultsTable from './ResultsTable';

export default function ResearchPage() {
  const [form, setForm] = useState({
    query: '',
    contentType: 'reels',
    location: 'worldwide',
    limit: 20,
    minViews: 0,
    minLikes: 0,
    minComments: 0,
    postedWithinDays: 0,
  });
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResults(data.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-4">Viral content finder</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4 mb-8">
        <div className="col-span-2">
          <label className="block text-sm font-medium mb-1">Topic / hashtag / @profile</label>
          <input
            className="w-full border rounded-md px-3 py-2"
            value={form.query}
            onChange={e => update('query', e.target.value)}
            placeholder="AI Automation"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Content type</label>
          <select
            className="w-full border rounded-md px-3 py-2"
            value={form.contentType}
            onChange={e => update('contentType', e.target.value)}
          >
            <option value="reels">Reels</option>
            <option value="posts">Posts</option>
            <option value="both">Both</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Location</label>
          <input
            className="w-full border rounded-md px-3 py-2"
            value={form.location}
            onChange={e => update('location', e.target.value)}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Limit</label>
          <input
            type="number"
            className="w-full border rounded-md px-3 py-2"
            value={form.limit}
            onChange={e => update('limit', Number(e.target.value))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Min views</label>
          <input
            type="number"
            className="w-full border rounded-md px-3 py-2"
            value={form.minViews}
            onChange={e => update('minViews', Number(e.target.value))}
          />
        </div>

        <div className="col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="bg-black text-white rounded-md px-4 py-2 disabled:opacity-50"
          >
            {loading ? 'Searching…' : 'Find viral content'}
          </button>
        </div>
      </form>

      {error && <p className="text-red-600 mb-4">{error}</p>}
      <ResultsTable items={results} />
    </div>
  );
}
```

### `app/research/ResultsTable.jsx`

```jsx
export default function ResultsTable({ items }) {
  if (!items.length) return null;

  return (
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="text-left border-b">
          <th className="py-2">#</th>
          <th className="py-2">Type</th>
          <th className="py-2">Views</th>
          <th className="py-2">Likes</th>
          <th className="py-2">Comments</th>
          <th className="py-2">Date</th>
          <th className="py-2">Link</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, i) => (
          <tr key={item.id} className="border-b">
            <td className="py-2">{i + 1}</td>
            <td className="py-2 capitalize">{item.type}</td>
            <td className="py-2">{formatNumber(item.views)}</td>
            <td className="py-2">{formatNumber(item.likes)}</td>
            <td className="py-2">{formatNumber(item.comments)}</td>
            <td className="py-2">{new Date(item.timestamp).toLocaleDateString()}</td>
            <td className="py-2">
              <a href={item.url} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                Open
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatNumber(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}
```

The Profile Analyzer page is the same pattern at a smaller scale: a single URL input, a regex check (shown in `app/api/profile/route.js` above), then the same `ResultsTable` component sorted by date instead of engagement.

---

## 7. Operational considerations

**Cost control.** At $1–$1.90 per 1,000 results, a 200-item raw pool per search runs roughly $0.20–$0.38. Fine per search, but cache aggressively — store normalized results in your own database keyed by `(query, contentType, location)` with a TTL (6–24h is reasonable), and only call the actor again on a cache miss. Re-running an identical search repeatedly in one day for the same topic is pure waste.

**Async runs for bigger pools.** `client.actor(id).call()` blocks until the run finishes — fine for quick runs, but a `rawPoolSize` above ~300 can take a couple of minutes. At that scale, switch to `client.actor(id).start(input)`, which returns immediately with a `runId`. Store that against the user's request, then either poll `client.run(runId).get()` every few seconds from the frontend, or register an Apify webhook on `ACTOR.RUN.SUCCEEDED` pointed at a route in your own app.

**Legal/ToS posture.** Instagram's terms restrict automated access to the platform, whether you scrape it yourself or via Apify — Apify's own actor pages flag this and link to their write-up on the legality of web scraping. None of the actors above require login, so they only read public pages, not private content. This is a business-risk decision for you rather than a technical blocker, but worth a read before this becomes a paid product — public Instagram data (usernames, captions) can still count as personal data under GDPR in some contexts.

**Don't build your own anti-bot evasion.** All the first-party actors above run on Apify-managed residential proxies by default — that's most of what you're actually paying for. If you hit blocks, the fix is "enable/upgrade proxy on the actor," not "write a stealth scraper," which is the trap that eats months of dev time on projects like this.

**Language filtering.** Instagram's scrapers don't expose a language field directly. Run caption text through a lightweight detector like `franc-min` inside `normalize.js` rather than expecting it from the source data.

---

## 8. Suggested build order

1. Run `instagram-search-scraper` and `instagram-reel-scraper` manually first and confirm real field names before trusting `normalize.js`.
2. Ship the Profile Analyzer first — it's the simplest end-to-end slice (one actor call, no ranking) and validates the whole Next.js ↔ Apify wiring.
3. Add the Viral Content Finder's discovery fan-out and ranking on top of the same pipeline.
4. The Filters feature is nearly free once `rank-and-filter.js` exists — they're just extra fields on the same input schema, already wired up above.
5. Add caching once you're confident in the data shape, before scaling up `rawPoolSize` or opening this to more users.