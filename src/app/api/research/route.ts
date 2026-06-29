import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 120; // Vercel: allow up to 2 min for actor run

const ACTOR_ENDPOINT =
  'https://api.apify.com/v2/actors/data-slayer~instagram-search-reels/run-sync-get-dataset-items';

type ResultItem = {
  id: string;
  type: string;
  caption: string;
  ownerUsername: string;
  views: number;
  likes: number;
  comments: number;
  timestamp: string | null;
  url: string;
  engagementScore: number;
  locationName: string;
};

function normalize(raw: Record<string, unknown>): ResultItem {
  const views = (raw.play_count ?? raw.ig_play_count ?? 0) as number;
  const likes = (raw.like_count ?? 0) as number;
  const comments = (raw.comment_count ?? 0) as number;
  const engagementScore =
    views > 0
      ? Math.round(((likes + comments) / views) * 10000) / 100
      : likes + comments;

  const caption = raw.caption as Record<string, unknown> | string | null;
  const captionText =
    typeof caption === 'object' && caption !== null
      ? String(caption.text ?? '')
      : String(caption ?? '');

  const user = raw.user as Record<string, unknown> | undefined;
  const code = raw.code as string | undefined;
  const loc = raw.location as Record<string, unknown> | null | undefined;
  const locationName = String(loc?.name ?? loc?.short_name ?? '');

  return {
    id: String(raw.id ?? raw.pk ?? Math.random()),
    type: 'reels',
    caption: captionText,
    ownerUsername: String(user?.username ?? ''),
    views,
    likes,
    comments,
    timestamp: (raw.taken_at_date ?? null) as string | null,
    url: code ? `https://www.instagram.com/reel/${code}/` : '',
    engagementScore,
    locationName,
  };
}

export async function POST(req: NextRequest) {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'APIFY_TOKEN is not configured' }, { status: 500 });
  }

  const body = await req.json();
  const {
    query,
    maxPages = 10,
    minViews = 0,
    minLikes = 0,
    minComments = 0,
    postedWithinDays = 0,
    location = '',
    sortBy = 'engagementScore',
  } = body as {
    query: string;
    maxPages: number;
    minViews: number;
    minLikes: number;
    minComments: number;
    postedWithinDays: number;
    location: string;
    sortBy: string;
  };

  if (!query?.trim()) {
    return NextResponse.json({ error: 'Search query is required' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 115_000);

  try {
    const url = `${ACTOR_ENDPOINT}?token=${token}&maxWaitSecs=110`;

    const actorInput = {
      query: query.trim(),
      maxPages: Math.min(Math.max(maxPages, 1), 50),
    };
    console.log('[/api/research] sending to Apify:', actorInput);

    const apifyRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(actorInput),
      signal: controller.signal,
    });

    if (!apifyRes.ok) {
      const text = await apifyRes.text();
      return NextResponse.json(
        { error: `Apify returned ${apifyRes.status}: ${text.slice(0, 200)}` },
        { status: 502 },
      );
    }

    const payload = await apifyRes.json();
    // Apify can return a raw array or { items: [...] }
    const raw: Record<string, unknown>[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

    let items = raw.map(normalize);

    // Client-side filters (actor doesn't support these natively)
    if (minViews > 0) items = items.filter(i => i.views >= minViews);
    if (minLikes > 0) items = items.filter(i => i.likes >= minLikes);
    if (minComments > 0) items = items.filter(i => i.comments >= minComments);
    if (location.trim()) {
      const loc = location.trim().toLowerCase();
      items = items.filter(i => i.locationName.toLowerCase().includes(loc));
    }
    if (postedWithinDays > 0) {
      const cutoff = Date.now() - postedWithinDays * 86_400_000;
      items = items.filter(
        i => i.timestamp !== null && new Date(i.timestamp).getTime() >= cutoff,
      );
    }

    // Sort
    const sortableKeys = ['views', 'likes', 'comments', 'engagementScore'] as const;
    type SortKey = (typeof sortableKeys)[number];
    if (sortableKeys.includes(sortBy as SortKey)) {
      const key = sortBy as SortKey;
      items.sort((a, b) => b[key] - a[key]);
    }

    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Search timed out — try reducing Max Pages' },
        { status: 504 },
      );
    }
    console.error('[/api/research]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}
