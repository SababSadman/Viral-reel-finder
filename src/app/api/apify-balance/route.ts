import { NextResponse } from 'next/server';

export const maxDuration = 15;

const LIMITS_ENDPOINT = 'https://api.apify.com/v2/users/me/limits';

type BalanceResponse = {
  usedUsd: number;
  limitUsd: number;
  remainingUsd: number;
  percentUsed: number;
  resetsAt: string | null;
};

/** Pull the first finite number found at any of the given dotted paths. */
function pickNumber(obj: unknown, paths: string[]): number | null {
  for (const path of paths) {
    let cur: unknown = obj;
    for (const key of path.split('.')) {
      if (cur === null || typeof cur !== 'object') {
        cur = undefined;
        break;
      }
      cur = (cur as Record<string, unknown>)[key];
    }
    const n = Number(cur);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function pickString(obj: unknown, paths: string[]): string | null {
  for (const path of paths) {
    let cur: unknown = obj;
    for (const key of path.split('.')) {
      if (cur === null || typeof cur !== 'object') {
        cur = undefined;
        break;
      }
      cur = (cur as Record<string, unknown>)[key];
    }
    if (typeof cur === 'string' && cur) return cur;
  }
  return null;
}

export async function GET() {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'APIFY_TOKEN is not configured' }, { status: 500 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(`${LIMITS_ENDPOINT}?token=${token}`, {
      signal: controller.signal,
      // Account limits change slowly — avoid hammering Apify on every page load.
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return NextResponse.json(
        { error: `Apify returned ${res.status}: ${text.slice(0, 200)}` },
        { status: 502 },
      );
    }

    const payload = await res.json();
    const data = payload?.data ?? payload;

    const usedUsd = pickNumber(data, [
      'current.monthlyUsageUsd',
      'current.monthlyUsageCycleUsdUsage',
      'monthlyUsageUsd',
      'current.usageUsd',
    ]);
    const limitUsd = pickNumber(data, [
      'limits.maxMonthlyUsageUsd',
      'limits.monthlyUsageUsd',
      'maxMonthlyUsageUsd',
    ]);
    const resetsAt = pickString(data, [
      'current.monthlyUsageCycle.endAt',
      'monthlyUsageCycle.endAt',
      'current.usageCycle.endAt',
    ]);

    if (usedUsd === null || limitUsd === null || limitUsd <= 0) {
      return NextResponse.json(
        { error: 'Apify did not return usable balance/limit data for this account' },
        { status: 502 },
      );
    }

    const remainingUsd = Math.max(0, limitUsd - usedUsd);
    const percentUsed = Math.min(100, Math.round((usedUsd / limitUsd) * 1000) / 10);

    const body: BalanceResponse = { usedUsd, limitUsd, remainingUsd, percentUsed, resetsAt };
    return NextResponse.json(body);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json({ error: 'Apify balance request timed out' }, { status: 504 });
    }
    console.error('[/api/apify-balance]', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}
