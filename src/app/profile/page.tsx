'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { User } from 'lucide-react';
import ResultsTable, { type ResultItem } from '../research/ResultsTable';

export default function ProfilePage() {
  const [url, setUrl] = useState('');
  const [contentType, setContentType] = useState('reels');
  const [resultsLimit, setResultsLimit] = useState(30);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAnalysis() {
    setLoading(true);
    setError(null);
    setResults([]);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, contentType, resultsLimit }),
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
        <div className="absolute -top-40 right-0 h-100 w-100 rounded-full bg-cyan-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-8 py-10">
        {/* Page header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Feature 2</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Profile Analyzer</h1>
        </motion.div>

        {/* Form */}
        <motion.form
          onSubmit={e => { e.preventDefault(); runAnalysis(); }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="mt-8 rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Instagram profile URL
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                <input
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  placeholder="https://www.instagram.com/username"
                  required
                  className="w-full rounded-xl border border-zinc-700 bg-[#07090e] py-2.5 pl-9 pr-3.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/20"
                />
              </div>
            </div>
            <div className="sm:w-36">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">Content type</label>
              <select
                value={contentType}
                onChange={e => setContentType(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-cyan-500/60"
              >
                <option value="reels">Reels</option>
                <option value="posts">Posts</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div className="sm:w-28">
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">Limit</label>
              <input
                type="number"
                min={1}
                max={100}
                value={resultsLimit}
                onChange={e => setResultsLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 outline-none transition focus:border-cyan-500/60"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 rounded-xl bg-linear-to-r from-cyan-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-600/20 transition-all hover:shadow-cyan-600/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <User className="h-4 w-4" />
              {loading ? 'Analyzing…' : 'Analyze profile'}
            </button>
            {results.length > 0 && !loading && (
              <span className="text-xs text-zinc-500">{results.length} posts found</span>
            )}
          </div>

          <p className="mt-3 text-xs text-zinc-600">
            Public profiles only. Results sorted by most recent first.
          </p>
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
            {[...Array(6)].map((_, i) => (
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
