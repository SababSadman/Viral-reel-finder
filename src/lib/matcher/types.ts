export type MatchMode = 'any' | 'all' | 'script';

/** A reel candidate after normalization from an Apify search actor run. */
export type CandidateReel = {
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
  /** Cheap pre-score computed before transcription, used to pick the top pool. */
  preScore: number;
};

/** A fully scored reel returned to the client. */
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

export type QueryPlan = {
  extractedKeywords: string[];
  generatedQueries: string[];
  executedQueries: string[];
  /** Executed queries that were served from the 24h cache (no Apify spend). */
  cachedQueries?: string[];
  skippedQueries: string[];
  maxQueries: number;
  searchConcurrency: number;
  candidatePoolLimit: number;
  transcriptLimit: number;
};

export type MatcherRequest = {
  context?: string;
  keywords?: string[];
  maxQueries?: number;
  maxPages?: number;
  candidatePoolLimit?: number;
  transcriptLimit?: number;
  minViews?: number;
  postedWithinDays?: number;
  location?: string;
  matchMode?: MatchMode;
};

export type MatcherResponse = {
  queryPlan: QueryPlan;
  items: MatchedReel[];
  warnings: string[];
};

// ── Feature 5: Reel Lookalike ("find similar to this reel") ────────────────

/** Normalized details of the seed reel a user pastes to find lookalikes. */
export type SeedReel = {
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
  /** Terms pulled from the seed's transcript + caption that drove the search. */
  derivedKeywords: string[];
};

export type SimilarRequest = {
  reelUrl?: string;
  extraKeywords?: string[];
  maxQueries?: number;
  maxPages?: number;
  candidatePoolLimit?: number;
  transcriptLimit?: number;
  minViews?: number;
  postedWithinDays?: number;
  location?: string;
};

export type SimilarResponse = {
  seed: SeedReel;
  queryPlan: QueryPlan;
  items: MatchedReel[];
  warnings: string[];
};
