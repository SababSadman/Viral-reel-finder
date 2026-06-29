import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 120;

const ACTOR_ENDPOINT =
  'https://api.apify.com/v2/actors/apify~instagram-profile-scraper/run-sync-get-dataset-items';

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
};

function normalizePost(raw: Record<string, unknown>, ownerUsername: string): ResultItem {
  const views = (raw.videoViewCount ?? raw.videoPlayCount ?? 0) as number;
  const likes = (raw.likesCount ?? raw.likes ?? 0) as number;
  const comments = (raw.commentsCount ?? raw.comments ?? 0) as number;
  const engagementScore =
    views > 0
      ? Math.round(((likes + comments) / views) * 10000) / 100
      : likes + comments;

  const productType = String(raw.productType ?? raw.type ?? '').toLowerCase();
  const type =
    productType === 'clips' || productType.includes('reel')
      ? 'reels'
      : productType === 'image' || (raw.type as string)?.toLowerCase() === 'image'
        ? 'posts'
        : 'posts';

  return {
    id: String(raw.id ?? raw.shortCode ?? Math.random()),
    type,
    caption: String(raw.caption ?? ''),
    ownerUsername: String(raw.ownerUsername ?? ownerUsername),
    views,
    likes,
    comments,
    timestamp: (raw.timestamp ?? null) as string | null,
    url: String(raw.url ?? ''),
    engagementScore,
  };
}

// Extract username from various URL/handle formats
function extractUsername(input: string): string {
  const clean = input.trim().replace(/\/+$/, '');
  // Handle full URL: https://www.instagram.com/username
  const match = clean.match(/instagram\.com\/([^/?#]+)/);
  if (match) return match[1];
  // Handle @username or bare username
  return clean.replace(/^@/, '');
}

export async function POST(req: NextRequest) {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'APIFY_TOKEN is not configured' }, { status: 500 });
  }

  const body = await req.json();
  const { url, contentType = 'reels', resultsLimit = 30 } = body as {
    url: string;
    contentType: string;
    resultsLimit: number;
  };

  if (!url?.trim()) {
    return NextResponse.json({ error: 'Profile URL is required' }, { status: 400 });
  }

  const username = extractUsername(url);
  if (!username) {
    return NextResponse.json({ error: 'Could not extract username from URL' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 115_000);

  try {
    const endpoint = `${ACTOR_ENDPOINT}?token=${token}&maxWaitSecs=110`;

    console.log('[/api/profile] scraping username:', username);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [username] }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { error: `Apify returned ${res.status}: ${text.slice(0, 200)}` },
        { status: 502 },
      );
    }

    const payload = await res.json();
    // Actor returns one profile object per username
    const profiles: Record<string, unknown>[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

    if (!profiles.length) {
      return NextResponse.json({ error: 'Profile not found or is private' }, { status: 404 });
    }

    const profile = profiles[0];
    const profileUsername = String(profile.username ?? username);

    // All recent content lives in latestPosts
    const latestPosts = (profile.latestPosts as Record<string, unknown>[] | undefined) ?? [];

    let items = latestPosts.map(p => normalizePost(p, profileUsername));

    // Filter by content type
    if (contentType === 'reels') {
      items = items.filter(i => i.type === 'reels');
    } else if (contentType === 'posts') {
      items = items.filter(i => i.type === 'posts');
    }
    // 'both' → no filter

    // Apply limit and sort newest first
    items = items
      .sort((a, b) => {
        if (!a.timestamp) return 1;
        if (!b.timestamp) return -1;
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      })
      .slice(0, resultsLimit);

    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timed out — try again' },
        { status: 504 },
      );
    }
    console.error('[/api/profile]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 },
    );
  } finally {
    clearTimeout(timeout);
  }
}
