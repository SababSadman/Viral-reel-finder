'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Radar, SlidersHorizontal, ExternalLink, Link2 } from 'lucide-react';
import MatchedResults, { type MatchedReel } from '../matcher/MatchedResults';

type QueryPlan = {
  extractedKeywords: string[];
  generatedQueries: string[];
  executedQueries: string[];
  cachedQueries?: string[];
  skippedQueries: string[];
  maxQueries: number;
  searchConcurrency: number;
  candidatePoolLimit: number;
  transcriptLimit: number;
};

type Seed = {
  url: string;
  code: string;
  ownerUsername: string;
  caption: string;
  transcript: string;
  views: number;
  likes: number;
  comments: number;
  timestampMs: number | null;
  timestampIso: string | null;
  derivedKeywords: string[];
};

type FormState = {
  reelUrl: string;
  extraKeywords: string;
  maxQueries: number;
  maxPages: number;
  candidatePoolLimit: number;
  transcriptLimit: number;
  minViews: number;
  postedWithinDays: number;
  location: string;
};

const defaultForm: FormState = {
  reelUrl: '',
  extraKeywords: '',
  maxQueries: 3,
  maxPages: 3,
  candidatePoolLimit: 120,
  transcriptLimit: 10,
  minViews: 0,
  postedWithinDays: 0,
  location: '',
};

function parseKeywords(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map(k => k.trim())
    .filter(Boolean);
}

function formatNumber(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

export default function SimilarPage() {
  const [form, setForm] = useState<FormState>(defaultForm);
  const [seed, setSeed] = useState<Seed | null>(null);
  const [items, setItems] = useState<MatchedReel[]>([]);
  const [queryPlan, setQueryPlan] = useState<QueryPlan | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm(f => ({ ...f, [field]: value }));
  }

  // Tick an elapsed-seconds counter while a search is in flight so a long
  // (60–120s) run doesn't look like a frozen page.
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(id);
  }, [loading]);

  async function runSearch() {
    if (!form.reelUrl.trim()) {
      setError('Paste an Instagram reel URL first.');
      return;
    }

    setLoading(true);
    setElapsed(0);
    setError(null);
    setSeed(null);
    setItems([]);
    setQueryPlan(null);
    setWarnings([]);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 290_000);

    try {
      const res = await fetch('/api/similar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reelUrl: form.reelUrl.trim(),
          extraKeywords: parseKeywords(form.extraKeywords),
          maxQueries: form.maxQueries,
          maxPages: form.maxPages,
          candidatePoolLimit: form.candidatePoolLimit,
          transcriptLimit: form.transcriptLimit,
          minViews: form.minViews,
          postedWithinDays: form.postedWithinDays,
          location: form.location,
        }),
        signal: controller.signal,
      });

      // Read as text first so a non-JSON error page (timeout, crash) surfaces a
      // real message instead of throwing an opaque JSON parse error.
      const raw = await res.text();
      let data: {
        error?: string;
        seed?: Seed;
        items?: MatchedReel[];
        queryPlan?: QueryPlan;
        warnings?: string[];
      };
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(`Server error ${res.status}: ${raw.slice(0, 140) || res.statusText}`);
      }
      if (!res.ok || data.error) {
        throw new Error(data.error || `Server error ${res.status}`);
      }

      setSeed(data.seed ?? null);
      setItems(data.items ?? []);
      setQueryPlan(data.queryPlan ?? null);
      setWarnings(data.warnings ?? []);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError(
          'That took too long and was cancelled. Try lowering Transcripts / Max pages in Advanced settings.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      }
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-full bg-[#07090e]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-20 h-100 w-100 rounded-full bg-violet-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-8 py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Feature 5</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Find Similar Reels</h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Paste a reel you like — we read its transcript + caption, then surface reels on the
            same topic, ranked by relevance + virality.
          </p>
        </motion.div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[380px_1fr]">
          {/* ── Left: controls + seed ─────────────────────────────────── */}
          <div className="space-y-6">
            <motion.form
              onSubmit={e => {
                e.preventDefault();
                runSearch();
              }}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
            >
              {/* Reel URL */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Reel URL
                  <span className="ml-1.5 font-normal text-zinc-600">(a reel you want more like)</span>
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                  <input
                    type="url"
                    value={form.reelUrl}
                    onChange={e => update('reelUrl', e.target.value)}
                    placeholder="https://www.instagram.com/reel/…"
                    className="w-full rounded-xl border border-zinc-700 bg-[#07090e] py-2.5 pl-9 pr-3.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/20"
                  />
                </div>
              </div>

              {/* Extra keywords */}
              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Extra keywords
                  <span className="ml-1.5 font-normal text-zinc-600">(optional nudge)</span>
                </label>
                <textarea
                  value={form.extraKeywords}
                  onChange={e => update('extraKeywords', e.target.value)}
                  rows={2}
                  placeholder="home workout, no gym"
                  className="w-full resize-y rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/20"
                />
              </div>

              {/* Advanced toggle */}
              <button
                type="button"
                onClick={() => setShowAdvanced(v => !v)}
                className="mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {showAdvanced ? 'Hide advanced' : 'Advanced settings'}
              </button>

              {showAdvanced && (
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800/60 pt-4">
                  <div className="col-span-2">
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      Location
                      <span className="ml-1 text-zinc-600">(tagged place)</span>
                    </label>
                    <input
                      type="text"
                      value={form.location}
                      onChange={e => update('location', e.target.value)}
                      placeholder="e.g. New York, London, Dubai"
                      className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
                    />
                  </div>
                  {[
                    { label: 'Max queries', field: 'maxQueries' as const, min: 1, max: 6, hint: '1–6' },
                    { label: 'Max pages / query', field: 'maxPages' as const, min: 1, max: 10, hint: '1–10' },
                    { label: 'Candidate pool', field: 'candidatePoolLimit' as const, min: 20, max: 150, hint: '20–150' },
                    { label: 'Transcripts', field: 'transcriptLimit' as const, min: 1, max: 25, hint: '1–25' },
                    { label: 'Min views', field: 'minViews' as const, min: 0, max: 100_000_000, hint: '0 = any' },
                    { label: 'Posted within (days)', field: 'postedWithinDays' as const, min: 0, max: 3650, hint: '0 = any' },
                  ].map(({ label, field, min, max, hint }) => (
                    <div key={field}>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                        {label}
                        <span className="ml-1 text-zinc-600">({hint})</span>
                      </label>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        value={form[field]}
                        onChange={e => update(field, Number(e.target.value))}
                        className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-violet-500/60"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition-all hover:shadow-violet-600/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Radar className="h-4 w-4" />
                {loading ? 'Searching…' : 'Find similar reels'}
              </button>
            </motion.form>

            {/* Seed preview */}
            {seed && !loading && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="rounded-2xl border border-violet-500/20 bg-[#0b0e15] p-5"
              >
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-violet-400/80">
                  Seed reel
                </p>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-zinc-100">
                    {seed.ownerUsername ? `@${seed.ownerUsername}` : 'Unknown creator'}
                  </p>
                  {seed.url && (
                    <a
                      href={seed.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open
                    </a>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {formatNumber(seed.views)} views · {formatNumber(seed.likes)} likes ·{' '}
                  {formatNumber(seed.comments)} comments
                </p>

                {seed.derivedKeywords.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {seed.derivedKeywords.map(kw => (
                      <span
                        key={kw}
                        className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}

                {seed.transcript ? (
                  <p className="mt-3 line-clamp-4 text-xs leading-relaxed text-zinc-400">
                    {seed.transcript}
                  </p>
                ) : seed.caption ? (
                  <p className="mt-3 line-clamp-4 text-xs leading-relaxed text-zinc-400">
                    {seed.caption}
                  </p>
                ) : (
                  <p className="mt-3 text-xs italic text-zinc-600">
                    No transcript or caption — matched on keywords only.
                  </p>
                )}
              </motion.div>
            )}
          </div>

          {/* ── Right: results ────────────────────────────────────────── */}
          <div>
            {error && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            {warnings.length > 0 && (
              <div className="mb-4 space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-400">
                {warnings.map((w, i) => (
                  <p key={i}>⚠ {w}</p>
                ))}
              </div>
            )}

            {queryPlan && !loading && (
              <div className="mb-4 rounded-xl border border-zinc-800 bg-[#0b0e15] px-4 py-3 text-xs">
                <p className="mb-2 font-semibold text-zinc-400">Searched for</p>
                <div className="flex flex-wrap gap-1.5">
                  {queryPlan.executedQueries.map(q => {
                    const cached = queryPlan.cachedQueries?.includes(q);
                    return (
                      <span
                        key={q}
                        title={cached ? 'Served from cache — no Apify credits used' : undefined}
                        className={`rounded-md px-2 py-0.5 font-medium ${
                          cached
                            ? 'bg-cyan-500/10 text-cyan-300'
                            : 'bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {cached ? '⚡' : '✓'} {q}
                        {cached && <span className="ml-1 text-cyan-500/70">cached</span>}
                      </span>
                    );
                  })}
                  {queryPlan.skippedQueries.map(q => (
                    <span
                      key={q}
                      className="rounded-md bg-zinc-800 px-2 py-0.5 font-medium text-zinc-500"
                    >
                      skipped: {q}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {loading && (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-40 animate-pulse rounded-2xl bg-zinc-800/40" />
                ))}
                <p className="text-center text-xs text-zinc-600">
                  Reading the reel, searching, and scoring — {elapsed}s elapsed (usually
                  60–120s).
                </p>
              </div>
            )}

            {!loading && items.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <p className="mb-3 text-xs text-zinc-500">{items.length} similar reels</p>
                <MatchedResults items={items} />
              </motion.div>
            )}

            {!loading && queryPlan && items.length === 0 && (
              <div className="rounded-2xl border border-zinc-800 bg-[#0b0e15] px-6 py-10 text-center">
                <p className="text-sm text-zinc-400">No similar reels found.</p>
                <p className="mt-1 text-xs text-zinc-600">
                  Try adding a few keywords, raising max pages, or lowering min views.
                </p>
              </div>
            )}

            {!loading && !queryPlan && !error && (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-[#0b0e15]/40 px-6 py-16 text-center">
                <Radar className="mx-auto h-8 w-8 text-zinc-700" />
                <p className="mt-3 text-sm text-zinc-500">
                  Paste a reel URL to find more like it.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
