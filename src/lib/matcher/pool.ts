import type { CandidateReel } from './types';

/** Coerce, round, and clamp a request field into [min, max], with a fallback. */
export function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
}

/** Dedupe candidates by code → id → url, keeping the highest-view copy. */
export function dedupe(candidates: CandidateReel[]): CandidateReel[] {
  const byKey = new Map<string, CandidateReel>();
  for (const c of candidates) {
    const key = c.code || c.id || c.url;
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing || c.views > existing.views) byKey.set(key, c);
  }
  return [...byKey.values()];
}
