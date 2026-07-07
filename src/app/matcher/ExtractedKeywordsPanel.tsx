import { Sparkles, Plus, Check } from 'lucide-react';

export default function ExtractedKeywordsPanel({
  suggestions,
  added,
  hasContext,
  onAdd,
  onAddAll,
}: {
  suggestions: string[];
  added: Set<string>;
  hasContext: boolean;
  onAdd: (keyword: string) => void;
  onAddAll: () => void;
}) {
  const pendingCount = suggestions.filter(s => !added.has(s)).length;

  return (
    <div className="h-fit rounded-2xl border border-zinc-800 bg-[#0b0e15] p-5 lg:sticky lg:top-6">
      <div className="flex items-center gap-2">
        <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
          Suggested keywords
        </p>
      </div>
      <p className="mt-1 text-[11px] text-zinc-600">
        Extracted from your script/context text.
      </p>

      {!hasContext && (
        <p className="mt-4 text-xs italic text-zinc-600">
          Type a script or context above to see suggested keywords here.
        </p>
      )}

      {hasContext && suggestions.length === 0 && (
        <p className="mt-4 text-xs italic text-zinc-600">
          No keywords detected yet — try adding more detail.
        </p>
      )}

      {suggestions.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {suggestions.map(kw => {
              const isAdded = added.has(kw);
              return (
                <button
                  key={kw}
                  type="button"
                  disabled={isAdded}
                  onClick={() => onAdd(kw)}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    isAdded
                      ? 'cursor-default bg-emerald-500/10 text-emerald-400'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-fuchsia-500/10 hover:text-fuchsia-300'
                  }`}
                >
                  {isAdded ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {kw}
                </button>
              );
            })}
          </div>

          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onAddAll}
              className="mt-3 flex items-center gap-1.5 text-xs font-medium text-fuchsia-400 hover:text-fuchsia-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Add all ({pendingCount})
            </button>
          )}
        </>
      )}
    </div>
  );
}
