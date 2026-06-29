'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Copy, Check, ExternalLink, Languages } from 'lucide-react';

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

function formatNumber(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function formatDate(ts: string | null) {
  if (!ts) return null;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function TranscriptCard({ item, index }: { item: TranscriptItem; index: number }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(item.transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const date = formatDate(item.timestamp);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.06 }}
      className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#0b0e15]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/60 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10">
            <FileText className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-100">
              {item.ownerFullName || (item.ownerUsername ? `@${item.ownerUsername}` : 'Unknown')}
            </p>
            <p className="text-xs text-zinc-500">
              {item.ownerUsername ? `@${item.ownerUsername}` : ''}
              {date ? ` · ${date}` : ''}
              {item.videoDuration > 0 ? ` · ${item.videoDuration.toFixed(1)}s` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {item.language && (
            <span className="flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
              <Languages className="h-3 w-3" />
              {item.language.toUpperCase()}
            </span>
          )}
          <div className="flex items-center gap-3 text-xs text-zinc-500">
            {item.views > 0 && <span>{formatNumber(item.views)} views</span>}
            {item.likes > 0 && <span>{formatNumber(item.likes)} likes</span>}
            {item.reshares > 0 && <span>{formatNumber(item.reshares)} shares</span>}
          </div>
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-400"
            >
              <ExternalLink className="h-3 w-3" />
              Open
            </a>
          )}
        </div>
      </div>

      {/* Caption */}
      {item.caption && (
        <div className="border-b border-zinc-800/60 px-5 py-3">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">Caption</p>
          <p className="line-clamp-2 text-sm text-zinc-400">{item.caption}</p>
        </div>
      )}

      {/* Transcript */}
      <div className="px-5 py-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-600">Transcript</p>
          <button
            onClick={copy}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-all hover:border-emerald-500/50 hover:text-emerald-400"
          >
            {copied
              ? <><Check className="h-3 w-3 text-emerald-400" />Copied!</>
              : <><Copy className="h-3 w-3" />Copy</>}
          </button>
        </div>

        {item.transcript ? (
          <div className="max-h-64 overflow-y-auto rounded-xl border border-zinc-800 bg-[#07090e] p-4">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">{item.transcript}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800/60 bg-[#07090e] p-4">
            <p className="text-sm italic text-zinc-600">
              No transcript returned — the reel may have no speech or music only.
            </p>
          </div>
        )}

        {/* Speaker diarization */}
        {item.speakers.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
              Speakers ({item.speakers.length})
            </p>
            <div className="space-y-1.5">
              {item.speakers.map((seg, i) => (
                <div key={i} className="flex gap-3 rounded-lg border border-zinc-800/60 bg-[#07090e] px-3 py-2">
                  <span className="shrink-0 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                    {seg.speaker}
                  </span>
                  <p className="text-xs leading-relaxed text-zinc-400">{seg.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function TranscriptPage() {
  const [singleUrl, setSingleUrl] = useState('');
  const [bulkUrls, setBulkUrls] = useState<string[]>([]);
  const [wordTimestamps, setWordTimestamps] = useState(false);
  const [results, setResults] = useState<TranscriptItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addBulkRow() {
    setBulkUrls(prev => [...prev, '']);
  }

  function updateBulkRow(i: number, val: string) {
    setBulkUrls(prev => prev.map((u, idx) => idx === i ? val : u));
  }

  function removeBulkRow(i: number) {
    setBulkUrls(prev => prev.filter((_, idx) => idx !== i));
  }

  const allUrls = [singleUrl, ...bulkUrls].map(u => u.trim()).filter(Boolean);
  const urlCount = allUrls.length;

  async function runExtraction() {
    if (!allUrls.length) return;

    const invalid = allUrls.filter(u => !u.includes('instagram.com'));
    if (invalid.length) {
      setError(`Not a valid Instagram URL: ${invalid[0]}`);
      return;
    }

    setLoading(true);
    setError(null);
    setResults([]);

    try {
      const res = await fetch('/api/transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: allUrls, wordLevelTimestamps: wordTimestamps }),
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
        <div className="absolute -top-40 left-1/2 h-100 w-100 -translate-x-1/2 rounded-full bg-emerald-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-8 py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Feature 3</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Transcript Extractor</h1>
        </motion.div>

        {/* Form */}
        <motion.form
          onSubmit={e => { e.preventDefault(); runExtraction(); }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="mt-8 rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
        >
          {/* Single URL */}
          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-zinc-400">
              <span className="text-base">📸</span> Single Instagram URL
            </label>
            <input
              value={singleUrl}
              onChange={e => setSingleUrl(e.target.value)}
              placeholder="https://www.instagram.com/p/DS46KJNjva9/"
              className="w-full rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20"
            />
          </div>

          {/* Bulk URLs */}
          <div className="mt-5">
            <label className="mb-2 flex items-center gap-2 text-xs font-medium text-zinc-400">
              <span className="text-base">🚀</span> Bulk Instagram URLs
              <span className="font-normal text-zinc-600">(Multiple Videos)</span>
            </label>

            {bulkUrls.length > 0 && (
              <div className="mb-2 space-y-2">
                {bulkUrls.map((url, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      value={url}
                      onChange={e => updateBulkRow(i, e.target.value)}
                      placeholder="https://www.instagram.com/reel/..."
                      className="flex-1 rounded-xl border border-zinc-700 bg-[#07090e] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => removeBulkRow(i)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/60 text-zinc-500 transition-colors hover:border-red-500/40 hover:text-red-400"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addBulkRow}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                + Add
              </button>
              {urlCount > 0 && (
                <span className="text-xs text-zinc-600">{urlCount} URL{urlCount !== 1 ? 's' : ''} queued</span>
              )}
            </div>
          </div>

          {/* Divider */}
          <div className="my-5 border-t border-zinc-800/60" />

          {/* Options */}
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={wordTimestamps}
                onChange={e => setWordTimestamps(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-emerald-500"
              />
              <span className="text-sm text-zinc-300">Word-Level Timestamps</span>
              <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">FREE</span>
            </label>
          </div>

          {/* Submit */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading || urlCount === 0}
              className="flex items-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 transition-all hover:shadow-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-4 w-4" />
              {loading
                ? 'Extracting…'
                : urlCount > 1
                  ? `Extract ${urlCount} transcripts`
                  : 'Extract transcript'}
            </button>
            {results.length > 0 && !loading && (
              <span className="text-xs text-zinc-500">{results.length} extracted</span>
            )}
          </div>

          <p className="mt-3 text-xs text-zinc-600">
            ~$0.025 per reel · AI-powered · speaker diarization · language detection · public reels only
          </p>
        </motion.form>

        {/* Error */}
        {error && (
          <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="mt-6 space-y-4">
            {[...Array(Math.max(urlCount, 1))].map((_, i) => (
              <div key={i} className="h-52 animate-pulse rounded-2xl bg-zinc-800/40" />
            ))}
            <p className="text-center text-xs text-zinc-600">
              AI transcription in progress — this can take 30–90 seconds per reel
            </p>
          </div>
        )}

        {/* Results */}
        {!loading && results.length > 0 && (
          <div className="mt-6 space-y-4">
            {results.map((item, i) => (
              <TranscriptCard key={item.id} item={item} index={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
