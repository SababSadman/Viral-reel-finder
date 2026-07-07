'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Wand2, SlidersHorizontal } from 'lucide-react';
import MatchedResults, { type MatchedReel } from './MatchedResults';
import ExtractedKeywordsPanel from './ExtractedKeywordsPanel';
import { extractKeywordsFromContext, normalizeKeywords } from '@/lib/matcher/text';

type MatchMode = 'any' | 'all' | 'script';

type QueryPlan = {
  extractedKeywords: string[];
  generatedQueries: string[];
  executedQueries: string[];
  skippedQueries: string[];
  maxQueries: number;
  searchConcurrency: number;
  candidatePoolLimit: number;
  transcriptLimit: number;
};

type FormState = {
  context: string;
  keywords: string;
  maxQueries: number;
  maxPages: number;
  candidatePoolLimit: number;
  transcriptLimit: number;
  minViews: number;
  postedWithinDays: number;
  location: string;
  matchMode: MatchMode;
};

const defaultForm: FormState = {
  context: '',
  keywords: '',
  maxQueries: 3,
  maxPages: 3,
  candidatePoolLimit: 120,
  transcriptLimit: 10,
  minViews: 0,
  postedWithinDays: 0,
  location: '',
  matchMode: 'any',
};

function parseKeywords(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map(k => k.trim())
    .filter(Boolean);
}

export default function MatcherPage() {
  const [form, setForm] = useState<FormState>(defaultForm);
  const [items, setItems] = useState<MatchedReel[]>([]);
  const [queryPlan, setQueryPlan] = useState<QueryPlan | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm(f => ({ ...f, [field]: value }));
  }

  // Live, client-side suggestions — same rule-based extraction the API uses,
  // scoped to the context/script text only (not the keywords box).
  const suggestedKeywords = useMemo(
    () => extractKeywordsFromContext(form.context),
    [form.context],
  );
  const addedKeywords = useMemo(
    () => new Set(normalizeKeywords(parseKeywords(form.keywords))),
    [form.keywords],
  );

  function addKeyword(keyword: string) {
    setForm(f => ({
      ...f,
      keywords: f.keywords.trim() ? `${f.keywords.trim()}\n${keyword}` : keyword,
    }));
  }

  function addAllKeywords() {
    const pending = suggestedKeywords.filter(k => !addedKeywords.has(k));
    if (!pending.length) return;
    setForm(f => ({
      ...f,
      keywords: f.keywords.trim()
        ? `${f.keywords.trim()}\n${pending.join('\n')}`
        : pending.join('\n'),
    }));
  }

  async function runMatch() {
    const keywords = parseKeywords(form.keywords);
    if (!form.context.trim() && keywords.length === 0) {
      setError('Enter a script/context or at least one keyword.');
      return;
    }

    setLoading(true);
    setError(null);
    setItems([]);
    setQueryPlan(null);
    setWarnings([]);

    try {
      const res = await fetch('/api/matcher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: form.context,
          keywords,
          maxQueries: form.maxQueries,
          maxPages: form.maxPages,
          candidatePoolLimit: form.candidatePoolLimit,
          transcriptLimit: form.transcriptLimit,
          minViews: form.minViews,
          postedWithinDays: form.postedWithinDays,
          location: form.location,
          matchMode: form.matchMode,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setItems(data.items ?? []);
      setQueryPlan(data.queryPlan ?? null);
      setWarnings(data.warnings ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-full bg-[#07090e]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-20 h-100 w-100 rounded-full bg-fuchsia-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-8 py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Feature 4</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Reel Matcher</h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            Describe your script or drop keywords — we find related reels, read their transcripts,
            and rank by relevance + virality.
          </p>
        </motion.div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_280px]">
          {/* Form */}
          <motion.form
          onSubmit={e => {
            e.preventDefault();
            runMatch();
          }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
        >
          {/* Context */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              Script or context
              <span className="ml-1.5 font-normal text-zinc-600">(what your content is about)</span>
            </label>
            <textarea
              value={form.context}
              onChange={e => update('context', e.target.value)}
              rows={4}
              placeholder="I want reels about losing belly fat without going to the gym, focused on beginners and home workouts."
              className="w-full resize-y rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-fuchsia-500/60 focus:ring-1 focus:ring-fuchsia-500/20"
            />
          </div>

          {/* Keywords */}
          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              Keywords
              <span className="ml-1.5 font-normal text-zinc-600">(comma or newline separated)</span>
            </label>
            <textarea
              value={form.keywords}
              onChange={e => update('keywords', e.target.value)}
              rows={3}
              placeholder={'belly fat\nhome workout\nno gym\nbeginner weight loss'}
              className="w-full resize-y rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-fuchsia-500/60 focus:ring-1 focus:ring-fuchsia-500/20"
            />
          </div>

          {/* Match mode */}
          <div className="mt-4 sm:w-64">
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Match mode</label>
            <select
              value={form.matchMode}
              onChange={e => update('matchMode', e.target.value as MatchMode)}
              className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-fuchsia-500/60"
            >
              <option value="any">Any keyword</option>
              <option value="all">All keywords</option>
              <option value="script">Script similarity</option>
            </select>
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
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800/60 pt-4 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3">
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Location
                  <span className="ml-1 text-zinc-600">(matches the reel&apos;s tagged place)</span>
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={e => update('location', e.target.value)}
                  placeholder="e.g. New York, London, Dubai"
                  className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-fuchsia-500/60"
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
                    className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-fuchsia-500/60"
                  />
                </div>
              ))}
              <p className="col-span-full text-[10px] text-zinc-600">
                Search concurrency is fixed at 2. Transcripts run only for the top candidates by
                pre-score, after dedupe + filtering.
              </p>
            </div>
          )}

          {/* Submit */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-linear-to-r from-fuchsia-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-fuchsia-600/20 transition-all hover:shadow-fuchsia-600/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Wand2 className="h-4 w-4" />
              {loading ? 'Matching…' : 'Find matching reels'}
            </button>
            {items.length > 0 && !loading && (
              <span className="text-xs text-zinc-500">{items.length} matches</span>
            )}
          </div>
          </motion.form>

          {/* Extracted keywords side panel */}
          <ExtractedKeywordsPanel
            suggestions={suggestedKeywords}
            added={addedKeywords}
            hasContext={!!form.context.trim()}
            onAdd={addKeyword}
            onAddAll={addAllKeywords}
          />
        </div>

        {/* Error */}
        {error && (
          <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Warnings */}
        {warnings.length > 0 && (
          <div className="mt-4 space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-400">
            {warnings.map((w, i) => (
              <p key={i}>⚠ {w}</p>
            ))}
          </div>
        )}

        {/* Query plan */}
        {queryPlan && !loading && (
          <div className="mt-4 rounded-xl border border-zinc-800 bg-[#0b0e15] px-4 py-3 text-xs">
            <p className="mb-2 font-semibold text-zinc-400">Query plan</p>
            <div className="flex flex-wrap gap-1.5">
              {queryPlan.executedQueries.map(q => (
                <span
                  key={q}
                  className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-300"
                >
                  ✓ {q}
                </span>
              ))}
              {queryPlan.skippedQueries.map(q => (
                <span
                  key={q}
                  className="rounded-md bg-zinc-800 px-2 py-0.5 font-medium text-zinc-500"
                >
                  skipped: {q}
                </span>
              ))}
            </div>
            <p className="mt-2 text-zinc-600">
              {queryPlan.executedQueries.length} queries · concurrency{' '}
              {queryPlan.searchConcurrency} · pool ≤ {queryPlan.candidatePoolLimit} · top{' '}
              {queryPlan.transcriptLimit} transcribed
            </p>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="mt-6 space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl bg-zinc-800/40" />
            ))}
            <p className="text-center text-xs text-zinc-600">
              Searching, transcribing, and scoring — this can take 1–3 minutes.
            </p>
          </div>
        )}

        {/* Results */}
        {!loading && items.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-6"
          >
            <MatchedResults items={items} />
          </motion.div>
        )}

        {/* Empty state */}
        {!loading && queryPlan && items.length === 0 && (
          <div className="mt-6 rounded-2xl border border-zinc-800 bg-[#0b0e15] px-6 py-10 text-center">
            <p className="text-sm text-zinc-400">No matching reels found.</p>
            <p className="mt-1 text-xs text-zinc-600">
              Try broadening your keywords, switching match mode, or lowering min views.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
