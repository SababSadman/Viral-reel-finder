'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, SlidersHorizontal } from 'lucide-react';
import ResultsTable, { type ResultItem } from './ResultsTable';

type FormState = {
  query: string;
  maxPages: number;
  minViews: number;
  minLikes: number;
  minComments: number;
  postedWithinDays: number;
  location: string;
  sortBy: string;
};

const defaultForm: FormState = {
  query: '',
  maxPages: 10,
  minViews: 0,
  minLikes: 0,
  minComments: 0,
  postedWithinDays: 0,
  location: '',
  sortBy: 'engagementScore',
};

export default function ResearchPage() {
  const [form, setForm] = useState<FormState>(defaultForm);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  function update<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function runSearch() {
    setLoading(true);
    setError(null);
    setResults([]);
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setResults(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-full bg-[#07090e]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-20 h-100 w-100 rounded-full bg-violet-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-8 py-10">
        {/* Page header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Feature 1</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Viral Content Finder</h1>
        </motion.div>

        {/* Form */}
        <motion.form
          onSubmit={e => { e.preventDefault(); runSearch(); }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="mt-8 rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
        >
          {/* Primary row */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Search query
                <span className="ml-1.5 font-normal text-zinc-600">(keyword, #hashtag, topic)</span>
              </label>
              <input
                value={form.query}
                onChange={e => update('query', e.target.value)}
                placeholder="AI Automation"
                required
                className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/20"
              />
            </div>
            <div className="sm:w-36">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Max pages
                <span className="ml-1.5 font-normal text-zinc-600">(~10–15 reels each)</span>
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={form.maxPages}
                onChange={e => update('maxPages', Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-violet-500/60"
              />
            </div>
          </div>

          {/* Sort row */}
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-48">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">Sort results by</label>
              <select
                value={form.sortBy}
                onChange={e => update('sortBy', e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-violet-500/60"
              >
                <option value="engagementScore">Engagement score</option>
                <option value="views">Views</option>
                <option value="likes">Likes</option>
                <option value="comments">Comments</option>
              </select>
            </div>
            <p className="pb-2.5 text-xs text-zinc-600">
              Reels only · ~{form.maxPages * 10}–{form.maxPages * 15} results · sorted after fetch
            </p>
          </div>

          {/* Filters toggle */}
          <button
            type="button"
            onClick={() => setShowFilters(v => !v)}
            className="mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showFilters ? 'Hide filters' : 'Show filters'}
            <span className="ml-1 rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-500">
              applied client-side
            </span>
          </button>

          {showFilters && (
            <div className="mt-4 space-y-3 border-t border-zinc-800/60 pt-4">
              {/* Location filter */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                  Location
                  <span className="ml-1 text-zinc-600">(empty = all)</span>
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={e => update('location', e.target.value)}
                  placeholder="e.g. India, Germany, New York…"
                  className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
                />
                <p className="mt-1 text-[10px] text-zinc-600">Filters by tagged location on the reel — only reels with a matching location tag will show</p>
              </div>
              {/* Numeric filters */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Min views', field: 'minViews' as const },
                  { label: 'Min likes', field: 'minLikes' as const },
                  { label: 'Min comments', field: 'minComments' as const },
                  { label: 'Posted within (days)', field: 'postedWithinDays' as const },
                ].map(({ label, field }) => (
                  <div key={field}>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {label}
                      <span className="ml-1 text-zinc-600">(0 = any)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form[field]}
                      onChange={e => update(field, Number(e.target.value))}
                      className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 outline-none transition focus:border-violet-500/60"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Submit */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-linear-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition-all hover:shadow-violet-600/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Searching…' : 'Find viral reels'}
            </button>
            {results.length > 0 && !loading && (
              <span className="text-xs text-zinc-500">{results.length} results</span>
            )}
          </div>
        </motion.form>

        {/* Error */}
        {error && (
          <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="mt-6 space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-zinc-800/40" />
            ))}
          </div>
        )}

        {/* Results */}
        {!loading && results.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-6"
          >
            <ResultsTable items={results} />
          </motion.div>
        )}
      </div>
    </div>
  );
}
