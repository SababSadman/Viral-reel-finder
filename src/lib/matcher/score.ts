import type { CandidateReel, MatchedReel, MatchMode } from './types';
import { toTokens } from './text';

const DAY_MS = 86_400_000;

type Haystack = { tokens: string[]; set: Set<string> };

function buildHaystack(text: string): Haystack {
  const tokens = toTokens(text);
  return { tokens, set: new Set(tokens) };
}

/**
 * Whether `term` appears in the tokenized haystack. Single words match on token
 * equality (no cross-boundary false positives like "gym" → "gymnastics"), with
 * a guarded substring fallback for distinctive long words so glued hashtags
 * (`#homeworkout`) still hit. Phrases match a contiguous token run, or — looser —
 * all component words present anywhere, catching reordered phrasings.
 */
function termHits(term: string, hay: Haystack): boolean {
  const parts = toTokens(term);
  if (parts.length === 0) return false;

  if (parts.length === 1) {
    const w = parts[0];
    if (hay.set.has(w)) return true;
    return w.length >= 5 && hay.tokens.some(t => t.includes(w));
  }

  const n = hay.tokens.length;
  for (let i = 0; i + parts.length <= n; i++) {
    if (parts.every((p, j) => hay.tokens[i + j] === p)) return true;
  }
  return parts.every(p => hay.set.has(p));
}

/** Fraction (0-1) of `terms` present in `text`, weighting phrases higher. */
function overlapScore(text: string, terms: string[]): number {
  if (!terms.length) return 0;
  const hay = buildHaystack(text);
  if (!hay.tokens.length) return 0;

  let totalWeight = 0;
  let matchedWeight = 0;
  for (const term of terms) {
    const weight = term.trim().includes(' ') ? 2 : 1;
    totalWeight += weight;
    if (termHits(term, hay)) matchedWeight += weight;
  }
  return totalWeight ? matchedWeight / totalWeight : 0;
}

/** Which of `terms` actually appear in the combined text. */
function matchedTerms(text: string, terms: string[]): string[] {
  const hay = buildHaystack(text);
  if (!hay.tokens.length) return [];
  return terms.filter(t => termHits(t, hay));
}

/** Views per day since posting; null when no usable timestamp. */
function viewsPerDay(candidate: CandidateReel, now: number): number | null {
  if (candidate.timestampMs === null) return null;
  const ageDays = Math.max((now - candidate.timestampMs) / DAY_MS, 0.5);
  return candidate.views / ageDays;
}

/** Virality 0-1 from views, engagement ratios, and velocity. */
export function viralityScore(candidate: CandidateReel, now: number): number {
  const { views, likes, comments } = candidate;

  // Log-scaled absolute reach: ~10M views saturates to 1.
  const viewsComponent = Math.min(1, Math.log10(views + 1) / 7);

  const likeRatio = views > 0 ? likes / views : 0;
  const commentRatio = views > 0 ? comments / views : 0;
  // 10% like rate and 1% comment rate are treated as "excellent".
  const likeComponent = Math.min(1, likeRatio / 0.1);
  const commentComponent = Math.min(1, commentRatio / 0.01);

  const vpd = viewsPerDay(candidate, now);
  const velocityComponent =
    vpd === null ? viewsComponent : Math.min(1, Math.log10(vpd + 1) / 6);

  return (
    viewsComponent * 0.4 +
    likeComponent * 0.25 +
    commentComponent * 0.15 +
    velocityComponent * 0.2
  );
}

/** Recency 0-1 with linear decay over a year; 0 when timestamp is missing. */
export function recencyScore(candidate: CandidateReel, now: number): number {
  if (candidate.timestampMs === null) return 0;
  const ageDays = (now - candidate.timestampMs) / DAY_MS;
  if (ageDays <= 0) return 1;
  return Math.max(0, 1 - ageDays / 365);
}

/**
 * Cheap pre-score computed before transcription so we can pick the top pool.
 * Uses only caption text + engagement + recency (no transcript yet).
 */
export function computePreScore(
  candidate: CandidateReel,
  matchTerms: string[],
  now: number,
): number {
  const captionOverlap = overlapScore(candidate.caption, matchTerms);
  const virality = viralityScore(candidate, now);
  const recency = recencyScore(candidate, now);
  return captionOverlap * 0.5 + virality * 0.4 + recency * 0.1;
}

function round100(value: number): number {
  return Math.round(Math.min(Math.max(value, 0), 1) * 100);
}

function ageLabel(candidate: CandidateReel, now: number): string | null {
  if (candidate.timestampMs === null) return null;
  const days = Math.round((now - candidate.timestampMs) / DAY_MS);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months <= 1 ? '1 month ago' : `${months} months ago`;
}

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export type ScoreOptions = {
  matchMode: MatchMode;
  /** Original user keywords, used for coverage and "all" mode. */
  userKeywords: string[];
  /** Fallback script terms used when in script mode or when keywords empty. */
  scriptTerms: string[];
  now: number;
};

/**
 * Fully score one candidate against its transcript. Returns the scored reel
 * plus whether it passes the requested match mode. Non-passing reels are
 * dropped by the caller.
 */
export function scoreReel(
  candidate: CandidateReel,
  transcript: string,
  opts: ScoreOptions,
): { reel: MatchedReel; passed: boolean } {
  const { matchMode, userKeywords, scriptTerms, now } = opts;

  const useScriptTerms = matchMode === 'script' || userKeywords.length === 0;
  const primaryTerms = useScriptTerms ? scriptTerms : userKeywords;
  const combinedText = `${candidate.caption}\n${transcript}`;

  const transcriptMatch = overlapScore(transcript, primaryTerms);
  const captionMatch = overlapScore(candidate.caption, primaryTerms);

  // Coverage is always measured against the user's keywords when present.
  const coverageTerms = userKeywords.length ? userKeywords : scriptTerms;
  const matched = matchedTerms(combinedText, coverageTerms);
  const keywordCoverage = coverageTerms.length
    ? matched.length / coverageTerms.length
    : 0;

  const virality = viralityScore(candidate, now);
  const recency = recencyScore(candidate, now);

  const finalRaw =
    transcriptMatch * 0.35 +
    captionMatch * 0.2 +
    keywordCoverage * 0.2 +
    virality * 0.2 +
    recency * 0.05;

  // Decide whether the reel passes the requested match mode.
  let passed: boolean;
  if (matchMode === 'all' && userKeywords.length) {
    passed = matched.length === userKeywords.length;
  } else if (matchMode === 'any' && userKeywords.length) {
    passed = matched.length >= 1;
  } else {
    // script mode (or empty keywords): require some textual overlap so a purely
    // viral-but-irrelevant reel doesn't slip through.
    passed = transcriptMatch > 0 || captionMatch > 0;
  }

  const reel: MatchedReel = {
    id: candidate.id,
    code: candidate.code,
    url: candidate.url,
    ownerUsername: candidate.ownerUsername,
    caption: candidate.caption,
    views: candidate.views,
    likes: candidate.likes,
    comments: candidate.comments,
    timestampMs: candidate.timestampMs,
    timestampIso: candidate.timestampIso,
    locationName: candidate.locationName,
    transcript,
    matchedKeywords: matched,
    transcriptMatchScore: round100(transcriptMatch),
    captionMatchScore: round100(captionMatch),
    keywordCoverageScore: round100(keywordCoverage),
    viralityScore: round100(virality),
    recencyScore: round100(recency),
    finalScore: round100(finalRaw),
    matchReason: buildReason({
      candidate,
      matched,
      transcriptMatch,
      captionMatch,
      hasTranscript: transcript.trim().length > 0,
      virality,
      now,
    }),
  };

  return { reel, passed };
}

function buildReason(args: {
  candidate: CandidateReel;
  matched: string[];
  transcriptMatch: number;
  captionMatch: number;
  hasTranscript: boolean;
  virality: number;
  now: number;
}): string {
  const { candidate, matched, transcriptMatch, captionMatch, hasTranscript, virality, now } = args;
  const parts: string[] = [];

  if (matched.length) {
    parts.push(`Matched: ${matched.slice(0, 5).join(', ')}`);
  } else {
    parts.push('No direct keyword match');
  }

  if (transcriptMatch >= 0.5) parts.push('strong transcript match');
  else if (transcriptMatch > 0) parts.push('partial transcript match');
  else if (!hasTranscript) parts.push('no transcript available');

  if (captionMatch >= 0.5) parts.push('strong caption match');

  if (virality >= 0.6) parts.push(`high virality (${formatViews(candidate.views)} views)`);
  else if (virality >= 0.35) parts.push(`solid engagement (${formatViews(candidate.views)} views)`);

  const age = ageLabel(candidate, now);
  if (age) parts.push(`posted ${age}`);

  return `${parts.join(' · ')}.`;
}
