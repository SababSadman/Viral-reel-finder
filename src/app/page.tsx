'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { TrendingUp, User, Zap, DollarSign, ArrowRight, CheckCircle, FileText } from 'lucide-react';

const features = [
  {
    href: '/research',
    icon: TrendingUp,
    gradient: 'from-violet-600 to-fuchsia-600',
    glow: 'rgba(139,92,246,0.15)',
    badge: 'Feature 1',
    badgeColor: 'bg-violet-500/10 text-violet-400',
    title: 'Viral Content Finder',
    description: 'Search by keyword, hashtag, or content angle. Ranked by engagement score across thousands of reels and posts.',
    bullets: ['Keyword & hashtag discovery', 'Engagement scoring & ranking', 'Filters: views, likes, date range'],
    cta: 'Find viral content',
  },
  {
    href: '/profile',
    icon: User,
    gradient: 'from-cyan-600 to-blue-600',
    glow: 'rgba(6,182,212,0.15)',
    badge: 'Feature 2',
    badgeColor: 'bg-cyan-500/10 text-cyan-400',
    title: 'Profile Analyzer',
    description: 'Paste any public Instagram profile URL to pull their recent content, sorted by date with full engagement metrics.',
    bullets: ['Reels & posts breakdown', 'Views, likes, comments per post', 'Most recent content first'],
    cta: 'Analyze a profile',
  },
  {
    href: '/transcript',
    icon: FileText,
    gradient: 'from-emerald-600 to-teal-600',
    glow: 'rgba(16,185,129,0.15)',
    badge: 'Feature 3',
    badgeColor: 'bg-emerald-500/10 text-emerald-400',
    title: 'Transcript Extractor',
    description: 'Extract word-perfect AI transcripts from any public reel. Speaker diarization and language detection included.',
    bullets: ['AI-powered transcription', 'Speaker diarization', 'Bulk extraction support'],
    cta: 'Extract transcript',
  },
];

const actors = [
  {
    id: 'yODAxX2TEfBex0VwB',
    name: 'instagram-search-reels',
    by: 'data-slayer',
    role: 'Primary keyword → reel discovery',
    price: '$2.50 / 1,000',
    color: 'border-violet-500/20 bg-violet-500/5',
    dot: 'bg-violet-400',
  },
  {
    id: 'Ww9DiFRFtqVdwnoMZ',
    name: 'instagram-profile-scraper',
    by: 'apify',
    role: 'Profile posts & reels with engagement metrics',
    price: 'pay-per-result',
    color: 'border-cyan-500/20 bg-cyan-500/5',
    dot: 'bg-cyan-400',
  },
  {
    id: 'sian.agency~instagram-ai-transcript-extractor',
    name: 'instagram-ai-transcript-extractor',
    by: 'sian.agency',
    role: 'AI transcription, speaker diarization, language detection',
    price: '$25 / 1,000',
    color: 'border-emerald-500/20 bg-emerald-500/5',
    dot: 'bg-emerald-400',
  },
];

export default function DashboardPage() {
  return (
    <div className="relative min-h-full w-full bg-[#07090e]">
      {/* Background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-20 h-125 w-125 rounded-full bg-violet-600/8 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-100 w-100 rounded-full bg-cyan-500/6 blur-[120px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-8 py-10">
        {/* Page header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-600">Overview</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Instagram content research powered by Apify actors — no login required.
          </p>
        </motion.div>

        {/* Status bar */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="mt-6 flex flex-wrap items-center gap-3"
        >
          <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-[#0c0f17] px-3 py-1.5 text-xs text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Apify actors ready
          </div>
          <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-[#0c0f17] px-3 py-1.5 text-xs text-zinc-400">
            <Zap className="h-3 w-3 text-yellow-400" />
            Phase 4 complete — frontend live
          </div>
          <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-[#0c0f17] px-3 py-1.5 text-xs text-zinc-400">
            <DollarSign className="h-3 w-3 text-zinc-500" />
            ~$0.20–$0.38 per search
          </div>
        </motion.div>

        {/* Feature cards */}
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ href, icon: Icon, gradient, glow, badge, badgeColor, title, description, bullets, cta }, i) => (
            <motion.div
              key={href}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 + i * 0.07 }}
              className="group relative flex flex-col rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6 transition-all hover:border-zinc-700"
              style={{ boxShadow: `0 8px 30px -10px ${glow}` }}
            >
              <div className="flex items-start justify-between">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-tr ${gradient} shadow-md`}>
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeColor}`}>
                  {badge}
                </span>
              </div>

              <h2 className="mt-4 text-base font-bold text-white">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{description}</p>

              <ul className="mt-4 space-y-1.5">
                {bullets.map(b => (
                  <li key={b} className="flex items-center gap-2 text-xs text-zinc-500">
                    <CheckCircle className="h-3.5 w-3.5 shrink-0 text-zinc-700" />
                    {b}
                  </li>
                ))}
              </ul>

              <Link
                href={href}
                className={`mt-6 flex items-center justify-center gap-2 rounded-xl bg-linear-to-r ${gradient} px-4 py-2.5 text-sm font-semibold text-white opacity-90 transition-all hover:opacity-100`}
              >
                {cta}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>
          ))}
        </div>

        {/* Actors section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.28 }}
          className="mt-8"
        >
          <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-600">
            Apify actors configured
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {actors.map(a => (
              <div
                key={a.id}
                className={`flex items-start gap-3 rounded-xl border p-4 ${a.color}`}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.dot}`} />
                <div>
                  <p className="text-sm font-semibold text-zinc-200">{a.name}</p>
                  <p className="text-xs text-zinc-500">by {a.by} · {a.price}</p>
                  <p className="mt-1 text-xs text-zinc-400">{a.role}</p>
                  <p className="mt-1 font-mono text-[10px] text-zinc-600">{a.id}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Build progress */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.34 }}
          className="mt-8 rounded-2xl border border-zinc-800 bg-[#0b0e15] p-6"
        >
          <h2 className="text-sm font-semibold text-white">Build progress</h2>
          <div className="mt-4 space-y-2.5">
            {[
              { label: 'Phase 1 — Apify actors configured (data-slayer + apify)', done: true },
              { label: 'Phase 2 — APIFY_TOKEN in .env.local', done: true },
              { label: 'Phase 3 — API routes (/api/research, /api/profile)', done: true },
              { label: 'Phase 4 — Frontend pages & dashboard', done: true },
              { label: 'Phase 5 — normalize field verification', done: true },
            ].map(({ label, done }) => (
              <div key={label} className="flex items-center gap-3">
                <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-zinc-700 bg-zinc-800/40'
                }`}>
                  {done && <CheckCircle className="h-3 w-3 text-emerald-400" />}
                </div>
                <span className={`text-sm ${done ? 'text-zinc-300' : 'text-zinc-500'}`}>{label}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
