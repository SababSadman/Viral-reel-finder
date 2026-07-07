export type ResultItem = {
  id: string;
  type: string;
  caption: string;
  ownerUsername: string;
  views: number;
  likes: number;
  comments: number;
  timestamp: string | null;
  url: string;
  engagementScore?: number;
  locationName?: string;
};

function formatNumber(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function formatDate(ts: string | null) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ResultsTable({ items }: { items: ResultItem[] }) {
  if (!items.length) return null;

  return (
    <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#0b0e15]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-left text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <th className="px-4 py-3">#</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Account</th>
            <th className="px-4 py-3">Caption</th>
            <th className="px-4 py-3">Views</th>
            <th className="px-4 py-3">Likes</th>
            <th className="px-4 py-3">Comments</th>
            <th className="px-4 py-3">Location</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Link</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr
              key={item.id ?? i}
              className="border-b border-zinc-800/60 transition-colors hover:bg-zinc-800/20"
            >
              <td className="px-4 py-3 text-zinc-500">{i + 1}</td>
              <td className="px-4 py-3">
                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                  item.type === 'reels'
                    ? 'bg-violet-500/10 text-violet-400'
                    : 'bg-cyan-500/10 text-cyan-400'
                }`}>
                  {item.type}
                </span>
              </td>
              <td className="px-4 py-3 text-zinc-300">
                {item.ownerUsername ? `@${item.ownerUsername}` : '—'}
              </td>
              <td className="max-w-55 px-4 py-3 text-zinc-400">
                <span className="line-clamp-2">{item.caption || '—'}</span>
              </td>
              <td className="px-4 py-3 font-medium text-white">{formatNumber(item.views)}</td>
              <td className="px-4 py-3 text-zinc-300">{formatNumber(item.likes)}</td>
              <td className="px-4 py-3 text-zinc-300">{formatNumber(item.comments)}</td>
              <td className="px-4 py-3 text-zinc-500">
                {item.locationName
                  ? <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-xs">{item.locationName}</span>
                  : <span className="text-zinc-700">—</span>}
              </td>
              <td className="px-4 py-3 text-zinc-400">{formatDate(item.timestamp)}</td>
              <td className="px-4 py-3">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-violet-500/50 hover:text-violet-400"
                >
                  Open
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
