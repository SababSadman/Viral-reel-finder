'use client';

import { useEffect, useState } from 'react';
import { Gauge, RefreshCw } from 'lucide-react';

type Balance = {
  usedUsd: number;
  limitUsd: number;
  remainingUsd: number;
  percentUsed: number;
  resetsAt: string | null;
};

function formatUsd(n: number) {
  return `$${n.toFixed(n < 10 ? 2 : 0)}`;
}

function barColor(percentUsed: number) {
  if (percentUsed >= 90) return 'bg-red-500';
  if (percentUsed >= 70) return 'bg-amber-500';
  return 'bg-emerald-500';
}

export default function ApiBalanceBar() {
  const [balance, setBalance] = useState<Balance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load() {
    fetch('/api/apify-balance')
      .then(res => res.json())
      .then(data => {
        if (data.error) throw new Error(data.error);
        setBalance(data);
        setError(null);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not load balance');
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  function refresh() {
    setLoading(true);
    setError(null);
    load();
  }

  return (
    <div className="flex h-9 shrink-0 items-center gap-3 border-b border-zinc-800/60 bg-[#080b11] px-4 text-xs">
      <Gauge className="h-3.5 w-3.5 shrink-0 text-zinc-500" />

      {loading && <span className="text-zinc-500">Checking Apify balance…</span>}

      {!loading && error && (
        <span className="text-zinc-600">Apify balance unavailable ({error})</span>
      )}

      {!loading && !error && balance && (
        <>
          <span className="font-medium text-zinc-300">
            {formatUsd(balance.remainingUsd)} remaining
          </span>
          <span className="text-zinc-600">
            of {formatUsd(balance.limitUsd)} this cycle · {formatUsd(balance.usedUsd)} used
          </span>
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all ${barColor(balance.percentUsed)}`}
              style={{ width: `${balance.percentUsed}%` }}
            />
          </div>
          <span className="text-zinc-600">{balance.percentUsed}%</span>
        </>
      )}

      <button
        onClick={refresh}
        disabled={loading}
        className="ml-auto flex items-center gap-1 text-zinc-500 transition-colors hover:text-zinc-300 disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
        Refresh
      </button>
    </div>
  );
}
