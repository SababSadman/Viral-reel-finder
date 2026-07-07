/**
 * Rule-based text analysis: extract keywords/terms from free-text context and
 * generate candidate search queries. No LLM required for the MVP.
 */

// Common English stopwords — kept small and focused on noise words that would
// otherwise dominate frequency counts.
const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'as', 'of', 'to',
  'in', 'on', 'at', 'by', 'for', 'with', 'about', 'from', 'into', 'over',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did',
  'have', 'has', 'had', 'having', 'i', 'me', 'my', 'we', 'our', 'you', 'your',
  'he', 'she', 'it', 'they', 'them', 'this', 'that', 'these', 'those', 'their',
  'what', 'which', 'who', 'whom', 'how', 'when', 'where', 'why', 'not', 'no',
  'can', 'will', 'just', 'up', 'out', 'want', 'get', 'got', 'like', 'go',
  'going', 'make', 'made', 'more', 'most', 'some', 'any', 'all', 'than', 'too',
  'very', 'also', 'there', 'here', 'because', 'without', 'focused', 'focus',
]);

function clean(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Split into word tokens, dropping punctuation. */
function tokenize(text: string): string[] {
  return clean(text)
    .replace(/[^\p{L}\p{N}\s#]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Pull hashtags (without the leading #) out of raw text. */
function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  return matches.map(h => h.slice(1).toLowerCase());
}

/** Normalize user-supplied keywords, keeping meaningful multi-word phrases. */
export function normalizeKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const kw of keywords) {
    const c = clean(kw).replace(/^#/, '');
    if (!c) continue;
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

/**
 * Extract keywords from free-text context: hashtags, meaningful single words
 * (by frequency), and adjacent bigrams that skip stopwords.
 */
export function extractKeywordsFromContext(context: string): string[] {
  if (!context.trim()) return [];

  const hashtags = extractHashtags(context);
  const tokens = tokenize(context).filter(t => !t.startsWith('#'));

  const freq = new Map<string, number>();
  for (const t of tokens) {
    if (t.length < 3 || STOPWORDS.has(t)) continue;
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }

  // Bigrams of consecutive content words (skip when either side is a stopword).
  const bigrams = new Map<string, number>();
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (STOPWORDS.has(a) || STOPWORDS.has(b)) continue;
    if (a.length < 3 || b.length < 3) continue;
    const phrase = `${a} ${b}`;
    bigrams.set(phrase, (bigrams.get(phrase) ?? 0) + 1);
  }

  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 10)
    .map(([w]) => w);

  const topBigrams = [...bigrams.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([p]) => p);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const term of [...hashtags, ...topBigrams, ...topWords]) {
    if (seen.has(term)) continue;
    seen.add(term);
    out.push(term);
  }
  return out;
}

/**
 * Build candidate search queries from user keywords + extracted keywords.
 * Produces up to 12 candidates; the caller executes only the first `maxQueries`.
 */
export function generateQueries(
  userKeywords: string[],
  extractedKeywords: string[],
): string[] {
  const seen = new Set<string>();
  // Order-insensitive dedupe for two-word phrases, so "love enough" and
  // "enough love" don't both burn a query slot on the same idea.
  const phraseSeen = new Set<string>();
  const queries: string[] = [];

  const push = (q: string) => {
    const c = clean(q);
    if (!c || c.length < 2) return;
    const key = c.toLowerCase();
    if (seen.has(key)) return;
    const words = key.split(' ');
    if (words.length === 2) {
      const canonical = [...words].sort().join(' ');
      if (phraseSeen.has(canonical)) return;
      phraseSeen.add(canonical);
    }
    seen.add(key);
    queries.push(c);
  };

  // 1. User keywords carry the most intent — run them first.
  for (const kw of userKeywords) push(kw);

  // 2. A focused combo of the two most salient user keywords.
  if (userKeywords.length >= 2) push(`${userKeywords[0]} ${userKeywords[1]}`);

  // 3. Extracted terms in salience order. extractKeywordsFromContext already
  //    front-loads hashtags — the strongest "same niche" signal on Instagram —
  //    ahead of generic transcript bigrams and loose single words, so we keep
  //    that order instead of forcing every multi-word phrase to the top (which
  //    previously buried niche hashtags below throwaway bigrams).
  for (const kw of extractedKeywords) push(kw);

  return queries.slice(0, 12);
}

/** Terms used for script-similarity scoring: user keywords + extracted terms. */
export function buildScriptTerms(
  context: string,
  userKeywords: string[],
): string[] {
  const extracted = extractKeywordsFromContext(context);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const term of [...userKeywords, ...extracted]) {
    const c = clean(term);
    if (!c || seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

/**
 * Very light English singularizer for loose term matching — folds common
 * regular plurals so "workouts" matches "workout" and vice-versa. Intentionally
 * conservative: it leaves short words and "-ss" words (e.g. "fitness") alone.
 */
export function singularizeWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(ses|xes|zes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ss')) return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** Split text into normalized, singularized word tokens (punctuation dropped). */
export function toTokens(text: string): string[] {
  return clean(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(singularizeWord);
}

export { clean as cleanText };
