'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, ExternalLink, Trash2, X } from 'lucide-react';
import {
  CLIENT_ACCOUNTS,
  clearAccount,
  countFor,
  removeSaved,
  totalCount,
  useBoards,
  type ClientAccount,
  type SavedReel,
} from '@/lib/boards';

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

function SavedCard({
  reel,
  accountId,
  index,
}: {
  reel: SavedReel;
  accountId: string;
  index: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03 }}
      className="rounded-xl border border-zinc-800 bg-[#0b0e15] p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-100">
            {reel.ownerUsername ? `@${reel.ownerUsername}` : 'Unknown creator'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            {formatNumber(reel.views)} views · {formatNumber(reel.likes)} likes ·{' '}
            {formatNumber(reel.comments)} comments · {formatDate(reel.timestampIso)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {reel.url && (
            <a
              href={reel.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-violet-500/50 hover:text-violet-400"
            >
              <ExternalLink className="h-3 w-3" />
              Open
            </a>
          )}
          <button
            type="button"
            onClick={() => removeSaved(accountId, reel.code)}
            title="Remove from this board"
            className="flex items-center rounded-lg border border-zinc-700 bg-zinc-800/60 p-1.5 text-zinc-400 transition-colors hover:border-red-500/50 hover:text-red-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {reel.matchReason && (
        <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{reel.matchReason}</p>
      )}
      {reel.caption && (
        <p className="mt-2 line-clamp-2 text-xs text-zinc-500">{reel.caption}</p>
      )}
    </motion.div>
  );
}

function AccountSection({
  account,
  reels,
}: {
  account: ClientAccount;
  reels: SavedReel[];
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${account.text}`}
            style={{ backgroundColor: 'currentColor' }}
          />
          <h2 className="text-sm font-semibold text-zinc-200">{account.label}</h2>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
            {reels.length}
          </span>
        </div>
        {reels.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (confirm(`Clear all ${reels.length} saved reels from ${account.label}?`)) {
                clearAccount(account.id);
              }
            }}
            className="flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {reels.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 bg-[#0b0e15]/40 px-4 py-6 text-center text-xs text-zinc-600">
          Nothing saved for {account.label} yet. Hit “Save” on any result in Find Similar or
          Reel Matcher.
        </p>
      ) : (
        <div className="space-y-3">
          {reels.map((reel, i) => (
            <SavedCard key={reel.code} reel={reel} accountId={account.id} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function BoardsPage() {
  const boards = useBoards();
  const [filter, setFilter] = useState<string>('all');
  const total = totalCount(boards);

  const visibleAccounts =
    filter === 'all' ? CLIENT_ACCOUNTS : CLIENT_ACCOUNTS.filter(a => a.id === filter);

  return (
    <div className="relative min-h-full bg-[#07090e]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-20 h-100 w-100 rounded-full bg-violet-600/8 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-4xl px-8 py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Client Boards
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Saved reels by client</h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            {total > 0
              ? `${total} reel${total === 1 ? '' : 's'} tagged across your client accounts.`
              : 'Tag reels to a client from Find Similar or Reel Matcher, then collect them here.'}
          </p>
        </motion.div>

        {/* Filter tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition-colors ${
              filter === 'all'
                ? 'bg-zinc-800 text-zinc-100 ring-zinc-600'
                : 'bg-transparent text-zinc-500 ring-zinc-800 hover:text-zinc-300'
            }`}
          >
            All · {total}
          </button>
          {CLIENT_ACCOUNTS.map(acc => {
            const n = countFor(boards, acc.id);
            const active = filter === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setFilter(acc.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition-colors ${
                  active
                    ? `${acc.bg} ${acc.text} ${acc.ring}`
                    : 'bg-transparent text-zinc-500 ring-zinc-800 hover:text-zinc-300'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${acc.text}`}
                  style={{ backgroundColor: 'currentColor' }}
                />
                {acc.label} · {n}
              </button>
            );
          })}
        </div>

        {/* Content */}
        {total === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-zinc-800 bg-[#0b0e15]/40 px-6 py-16 text-center">
            <Bookmark className="mx-auto h-8 w-8 text-zinc-700" />
            <p className="mt-3 text-sm text-zinc-500">No saved reels yet.</p>
            <p className="mt-1 text-xs text-zinc-600">
              Run a search, then click “Save” on a result and pick a client account.
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            {visibleAccounts.map(acc => (
              <AccountSection key={acc.id} account={acc} reels={boards[acc.id] ?? []} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
