/**
 * Normalize a variety of timestamp shapes into a comparable epoch-ms value.
 *
 * Handles:
 *  - numeric seconds (e.g. Instagram `taken_at` ~ 1.7e9)
 *  - numeric milliseconds (~ 1.7e12)
 *  - numeric strings of either scale
 *  - ISO-like date strings
 *
 * Returns `{ timestampMs: null, timestampIso: null }` when nothing parses.
 */
export type NormalizedTimestamp = {
  timestampMs: number | null;
  timestampIso: string | null;
};

// Values below this are assumed to be seconds, above are milliseconds.
// 1e12 ms ≈ year 2001, so any real IG timestamp in ms is well above it while
// second-scale timestamps (~1.7e9) stay below.
const MS_THRESHOLD = 1e12;

function fromNumber(value: number): NormalizedTimestamp {
  if (!Number.isFinite(value) || value <= 0) {
    return { timestampMs: null, timestampIso: null };
  }
  const ms = value < MS_THRESHOLD ? value * 1000 : value;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return { timestampMs: null, timestampIso: null };
  }
  return { timestampMs: ms, timestampIso: date.toISOString() };
}

/** Try each candidate source in order and return the first that parses. */
export function normalizeTimestamp(...sources: unknown[]): NormalizedTimestamp {
  for (const source of sources) {
    if (source === null || source === undefined) continue;

    if (typeof source === 'number') {
      const result = fromNumber(source);
      if (result.timestampMs !== null) return result;
      continue;
    }

    if (typeof source === 'string') {
      const trimmed = source.trim();
      if (!trimmed) continue;

      // Pure numeric string → treat as seconds/ms like a number.
      if (/^\d+(\.\d+)?$/.test(trimmed)) {
        const result = fromNumber(Number(trimmed));
        if (result.timestampMs !== null) return result;
        continue;
      }

      // Otherwise try ISO / Date-parsable string.
      const ms = Date.parse(trimmed);
      if (!Number.isNaN(ms)) {
        return { timestampMs: ms, timestampIso: new Date(ms).toISOString() };
      }
    }
  }

  return { timestampMs: null, timestampIso: null };
}

/** Extract a normalized timestamp from a raw Apify item across known fields. */
export function timestampFromRaw(raw: Record<string, unknown>): NormalizedTimestamp {
  return normalizeTimestamp(
    raw.taken_at_date,
    raw.taken_at,
    raw.timestamp,
    raw.takenAt,
    raw.device_timestamp,
  );
}
