import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 200;

const ACTOR_ENDPOINT =
  'https://api.apify.com/v2/actors/sian.agency~instagram-ai-transcript-extractor/run-sync-get-dataset-items';

type SpeakerSegment = {
  speaker: string;
  text: string;
  start?: number;
  end?: number;
};

type TranscriptItem = {
  id: string;
  url: string;
  ownerUsername: string;
  ownerFullName: string;
  caption: string;
  views: number;
  likes: number;
  comments: number;
  reshares: number;
  videoDuration: number;
  timestamp: string | null;
  language: string;
  transcript: string;
  speakers: SpeakerSegment[];
  words: { word: string; start: number; end: number }[];
};

function normalize(raw: Record<string, unknown>): TranscriptItem {
  const views = (raw.videoViewCount ?? raw.videoPlayCount ?? raw.playCount ?? raw.play_count ?? 0) as number;
  const likes = (raw.likesCount ?? raw.likes ?? raw.like_count ?? 0) as number;
  const comments = (raw.commentsCount ?? raw.comments ?? raw.comment_count ?? 0) as number;

  const caption = raw.caption as Record<string, unknown> | string | null;
  const captionText =
    typeof caption === 'object' && caption !== null
      ? String(caption.text ?? '')
      : String(caption ?? '');

  const owner = raw.owner as Record<string, unknown> | undefined;

  const transcriptRaw = raw.transcript ?? raw.transcription ?? raw.text ?? '';
  const transcript = typeof transcriptRaw === 'string' ? transcriptRaw : '';

  // Actor returns `segments` (not `speakers`) with speaker labels per segment
  const speakersRaw = raw.segments ?? raw.speakers ?? raw.diarization ?? [];
  const speakers: SpeakerSegment[] = Array.isArray(speakersRaw)
    ? speakersRaw.map((s: unknown) => {
        const seg = s as Record<string, unknown>;
        return {
          speaker: String(seg.speaker ?? seg.label ?? 'Speaker'),
          text: String(seg.text ?? seg.content ?? ''),
          start: seg.start as number | undefined,
          end: seg.end as number | undefined,
        };
      })
    : [];

  const wordsRaw = raw.words ?? raw.wordTimestamps ?? [];
  const words = Array.isArray(wordsRaw)
    ? wordsRaw.map((w: unknown) => {
        const wt = w as Record<string, unknown>;
        return {
          word: String(wt.word ?? wt.text ?? ''),
          start: (wt.start ?? 0) as number,
          end: (wt.end ?? 0) as number,
        };
      })
    : [];

  return {
    id: String(raw.id ?? raw.pk ?? raw.shortCode ?? Math.random()),
    url: String(raw.instagramUrl ?? raw.url ?? raw.postUrl ?? ''),
    ownerUsername: String(raw.ownerUsername ?? owner?.username ?? raw.username ?? ''),
    ownerFullName: String(raw.ownerFullName ?? ''),
    caption: captionText,
    views,
    likes,
    comments,
    reshares: (raw.reshareCount ?? 0) as number,
    videoDuration: (raw.videoDuration ?? 0) as number,
    timestamp: (raw.timestamp ?? raw.takenAt ?? null) as string | null,
    language: String(raw.detected_language ?? raw.language ?? raw.detectedLanguage ?? ''),
    transcript,
    speakers,
    words,
  };
}

export async function POST(req: NextRequest) {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'APIFY_TOKEN is not configured' }, { status: 500 });
  }

  const body = await req.json();
  const { urls, wordLevelTimestamps = false } = body as {
    urls: string[];
    wordLevelTimestamps: boolean;
  };

  if (!urls?.length) {
    return NextResponse.json({ error: 'At least one URL is required' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 190_000);

  try {
    const endpoint = `${ACTOR_ENDPOINT}?token=${token}&maxWaitSecs=185`;

    // Actor input field is `instagramUrl` (single) or `instagramUrls` (bulk)
    const actorInput =
      urls.length === 1
        ? { instagramUrl: urls[0], wordLevelTimestamps }
        : { instagramUrls: urls, wordLevelTimestamps };

    console.log('[/api/transcript] sending to Apify:', actorInput);

    const apifyRes = await fetch(endpoint, {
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
    const raw: Record<string, unknown>[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.items)
        ? payload.items
        : [];

    const items = raw.map(normalize);
    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Extraction timed out — try fewer URLs' },
        { status: 504 },
      );
    }
    console.error('[/api/transcript]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}
