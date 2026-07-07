'use client';

import { useSyncExternalStore } from 'react';

/**
 * Client-account "boards": a localStorage-backed way to tag reels to a client
 * so the team can collect references per account. No backend — everything lives
 * in the browser under a single versioned key. When you later add Supabase, this
 * module is the seam to swap: keep the same function surface, change the storage.
 */

export type ClientAccount = {
  id: string;
  label: string;
  /** Tailwind text/bg accent classes used for chips and the active tab. */
  text: string;
  bg: string;
  ring: string;
};

// Fixed roster for the agency. Add/rename here — saved reels keep working as
// long as the `id` values are stable.
export const CLIENT_ACCOUNTS: ClientAccount[] = [
  { id: 'cpc', label: 'CPC Clinics', text: 'text-violet-300', bg: 'bg-violet-500/10', ring: 'ring-violet-500/40' },
  { id: 'budget-promotion', label: 'Budget Promotion', text: 'text-emerald-300', bg: 'bg-emerald-500/10', ring: 'ring-emerald-500/40' },
  { id: 'garagebox', label: 'GarageBox', text: 'text-amber-300', bg: 'bg-amber-500/10', ring: 'ring-amber-500/40' },
];

export function accountById(id: string): ClientAccount | undefined {
  return CLIENT_ACCOUNTS.find(a => a.id === id);
}

/** The slice of a reel we persist — enough to render a board card offline. */
export type SavedReel = {
  code: string;
  url: string;
  ownerUsername: string;
  caption: string;
  views: number;
  likes: number;
  comments: number;
  timestampIso: string | null;
  finalScore: number;
  matchReason: string;
  savedAt: number;
};

/** Any reel-shaped object can be tagged; we pick only the fields we store. */
type ReelLike = Omit<SavedReel, 'savedAt'>;

export function toSavedReel(reel: ReelLike): SavedReel {
  return {
    code: reel.code,
    url: reel.url,
    ownerUsername: reel.ownerUsername,
    caption: reel.caption,
    views: reel.views,
    likes: reel.likes,
    comments: reel.comments,
    timestampIso: reel.timestampIso,
    finalScore: reel.finalScore,
    matchReason: reel.matchReason,
    savedAt: Date.now(),
  };
}

/** accountId -> saved reels (most-recent first). */
export type BoardsState = Record<string, SavedReel[]>;

const STORAGE_KEY = 'ig-research:boards:v1';
const EMPTY: BoardsState = {};

let snapshot: BoardsState | null = null;
const listeners = new Set<() => void>();

function readStorage(): BoardsState {
  if (typeof window === 'undefined') return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as BoardsState) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function ensure(): BoardsState {
  if (snapshot === null) snapshot = readStorage();
  return snapshot;
}

function commit(next: BoardsState) {
  snapshot = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Quota or private-mode failure — keep the in-memory copy so the current
      // session still works.
    }
  }
  for (const l of listeners) l();
}

// Keep other tabs in sync: a write in one tab fires `storage` in the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY) {
      snapshot = readStorage();
      for (const l of listeners) l();
    }
  });
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** React hook: current boards state, re-rendering on any change (any tab). */
export function useBoards(): BoardsState {
  return useSyncExternalStore(subscribe, ensure, () => EMPTY);
}

export function isSaved(state: BoardsState, accountId: string, code: string): boolean {
  return (state[accountId] ?? []).some(r => r.code === code);
}

/** Which account ids currently hold this reel. */
export function accountIdsForCode(state: BoardsState, code: string): string[] {
  return CLIENT_ACCOUNTS.filter(a => isSaved(state, a.id, code)).map(a => a.id);
}

/** Add the reel to an account, or remove it if already there. */
export function toggleSaved(accountId: string, reel: ReelLike): void {
  const state = ensure();
  const list = state[accountId] ?? [];
  const exists = list.some(r => r.code === reel.code);
  const nextList = exists
    ? list.filter(r => r.code !== reel.code)
    : [toSavedReel(reel), ...list];
  commit({ ...state, [accountId]: nextList });
}

export function removeSaved(accountId: string, code: string): void {
  const state = ensure();
  const list = state[accountId] ?? [];
  commit({ ...state, [accountId]: list.filter(r => r.code !== code) });
}

export function clearAccount(accountId: string): void {
  const state = ensure();
  commit({ ...state, [accountId]: [] });
}

export function countFor(state: BoardsState, accountId: string): number {
  return (state[accountId] ?? []).length;
}

export function totalCount(state: BoardsState): number {
  return CLIENT_ACCOUNTS.reduce((sum, a) => sum + countFor(state, a.id), 0);
}
