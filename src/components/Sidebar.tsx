'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles, LayoutDashboard, TrendingUp, User, BookOpen, FileText, Wand2, Radar, Bookmark } from 'lucide-react';

const nav = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Viral Content Finder', href: '/research', icon: TrendingUp },
  { label: 'Profile Analyzer', href: '/profile', icon: User },
  { label: 'Transcript Extractor', href: '/transcript', icon: FileText },
  { label: 'Reel Matcher', href: '/matcher', icon: Wand2 },
  { label: 'Find Similar', href: '/similar', icon: Radar },
  { label: 'Client Boards', href: '/boards', icon: Bookmark },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-56 shrink-0 flex-col border-r border-zinc-800/60 bg-[#080b11]">
      {/* Logo */}
      <div className="flex items-center gap-2.5 border-b border-zinc-800/60 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-linear-to-tr from-violet-600 to-fuchsia-500 shadow-lg shadow-violet-500/20">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold leading-none text-white">IG Research</p>
          <p className="mt-0.5 text-[10px] text-zinc-500">Content Intelligence</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-4">
        <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
          Main
        </p>
        <ul className="space-y-0.5">
          {nav.map(({ label, href, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-violet-500/10 text-violet-400'
                      : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-violet-400' : 'text-zinc-500'}`} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mb-1.5 mt-6 px-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
          Docs
        </p>
        <ul className="space-y-0.5">
          <li>
            <a
              href="/build-plan.md"
              target="_blank"
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-zinc-800/50 hover:text-zinc-200"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-zinc-500" />
              Build Plan
            </a>
          </li>
        </ul>
      </nav>

      {/* Footer */}
      <div className="border-t border-zinc-800/60 px-4 py-3">
        <p className="text-[10px] text-zinc-600">Powered by Apify + Claude</p>
      </div>
    </aside>
  );
}
