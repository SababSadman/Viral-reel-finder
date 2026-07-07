'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, ChevronDown, MapPin, Bookmark, BookmarkCheck, Check } from 'lucide-react';
import { CLIENT_ACCOUNTS, accountIdsForCode, toggleSaved, useBoards } from '@/lib/boards';

export type MatchedReel = {
  id: string;
  code: string;
  url: string;
  ownerUsername: string;
  caption: string;
  views: number;
  likes: number;
  comments: number;
  timestampMs: number | null;
  timestampIso: string | null;
  locationName: string;
  transcript: string;
  matchedKeywords: string[];
  transcriptMatchScore: number;
  captionMatchScore: number;
  keywordCoverageScore: number;
  viralityScore: number;
  recencyScore: number;
  finalScore: number;
  matchReason: string;
};

function formatNumber(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function scoreColor(score: number) {
  if (score >= 70) return 'text-emerald-400';
  if (score >= 40) return 'text-amber-400';
  return 'text-zinc-500';
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[10px] text-zinc-500">
        <span>{label}</span>
        <span className={scoreColor(value)}>{value}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function SaveMenu({ reel }: { reel: MatchedReel }) {
  const boards = useBoards();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const savedIds = accountIdsForCode(boards, reel.code);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!reel.code) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
          savedIds.length
            ? 'border-violet-500/50 bg-violet-500/10 text-violet-300'
            : 'border-zinc-700 bg-zinc-800/60 text-zinc-300 hover:border-violet-500/50 hover:text-violet-400'
        }`}
      >
        {savedIds.length ? <BookmarkCheck className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />}
        {savedIds.length ? `Saved · ${savedIds.length}` : 'Save'}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-1.5 w-52 overflow-hidden rounded-xl border border-zinc-700 bg-[#0d111a] p-1 shadow-xl shadow-black/40">
          <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
            Save to client
          </p>
          {CLIENT_ACCOUNTS.map(acc => {
            const on = savedIds.includes(acc.id);
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => toggleSaved(acc.id, reel)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-300 transition-colors hover:bg-zinc-800/70"
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${acc.text}`}
                    style={{ backgroundColor: 'currentColor' }}
                  />
                  {acc.label}
                </span>
                {on && <Check className="h-3.5 w-3.5 text-violet-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ReelCard({ reel, index }: { reel: MatchedReel; index: number }) {
  const [showTranscript, setShowTranscript] = useState(false);
  const snippet = reel.transcript.slice(0, 240);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04 }}
      className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#0b0e15]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/60 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-violet-500/10">
            <span className={`text-sm font-bold ${scoreColor(reel.finalScore)}`}>
              {reel.finalScore}
            </span>
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-100">
              {reel.ownerUsername ? `@${reel.ownerUsername}` : 'Unknown creator'}
            </p>
            <p className="text-xs text-zinc-500">
              {formatNumber(reel.views)} views · {formatNumber(reel.likes)} likes ·{' '}
              {formatNumber(reel.comments)} comments · {formatDate(reel.timestampIso)}
            </p>
            {reel.locationName && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
                <MapPin className="h-3 w-3 shrink-0 text-zinc-600" />
                {reel.locationName}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SaveMenu reel={reel} />
          {reel.url && (
            <a
              href={reel.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-violet-500/50 hover:text-violet-400"
            >
              <ExternalLink className="h-3 w-3" />
              Open
            </a>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-[1fr_200px]">
        <div className="min-w-0">
          {/* Match reason */}
          <p className="text-xs leading-relaxed text-zinc-400">{reel.matchReason}</p>

          {/* Matched keywords */}
          {reel.matchedKeywords.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {reel.matchedKeywords.map(kw => (
                <span
                  key={kw}
                  className="rounded-md bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}

          {/* Caption */}
          {reel.caption && (
            <div className="mt-3">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
                Caption
              </p>
              <p className="line-clamp-2 text-xs text-zinc-400">{reel.caption}</p>
            </div>
          )}

          {/* Transcript snippet */}
          <div className="mt-3">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
              Transcript
            </p>
            {reel.transcript ? (
              <>
                <p className="text-xs leading-relaxed text-zinc-400">
                  {showTranscript ? reel.transcript : snippet}
                  {!showTranscript && reel.transcript.length > 240 ? '…' : ''}
                </p>
                {reel.transcript.length > 240 && (
                  <button
                    onClick={() => setShowTranscript(v => !v)}
                    className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-violet-400 hover:text-violet-300"
                  >
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${showTranscript ? 'rotate-180' : ''}`}
                    />
                    {showTranscript ? 'Show less' : 'Show full transcript'}
                  </button>
                )}
              </>
            ) : (
              <p className="text-xs italic text-zinc-600">
                No transcript — ranked on caption + engagement.
              </p>
            )}
          </div>
        </div>

        {/* Score breakdown */}
        <div className="space-y-2 border-t border-zinc-800/60 pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <ScoreBar label="Transcript" value={reel.transcriptMatchScore} />
          <ScoreBar label="Caption" value={reel.captionMatchScore} />
          <ScoreBar label="Keyword coverage" value={reel.keywordCoverageScore} />
          <ScoreBar label="Virality" value={reel.viralityScore} />
          <ScoreBar label="Recency" value={reel.recencyScore} />
        </div>
      </div>
    </motion.div>
  );
}

export default function MatchedResults({ items }: { items: MatchedReel[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-4">
      {items.map((reel, i) => (
        <ReelCard key={reel.id || i} reel={reel} index={i} />
      ))}
    </div>
  );
}
