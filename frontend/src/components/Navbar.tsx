"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpen,
  Compass,
  Flame,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { rpc } from "@/lib/rpc";

const NAV_ITEMS = [
  {
    href: "/",
    title: "What is happening?",
    sub: "Research Library & Trends",
    icon: BookOpen,
  },
  {
    href: "/problems",
    title: "What problems matter?",
    sub: "Pain Points & Cost Centers",
    icon: Flame,
  },
  {
    href: "/opportunities",
    title: "What should I pursue?",
    sub: "Opportunity Discovery",
    icon: Compass,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [crawling, setCrawling] = useState(false);
  const [crawlMsg, setCrawlMsg] = useState<string | null>(null);

  async function handleSync(force = false) {
    setCrawling(true);
    setCrawlMsg(null);
    try {
      const res = await rpc.triggerCrawl(force);
      setCrawlMsg(`${res.message} (${res.new_documents} reports, ${res.new_pain_points} signals)`);
    } catch {
      setCrawlMsg("Backend offline — showing curated preview intelligence. Start Go server on :8080 for live Neon sync.");
    } finally {
      setCrawling(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-[#090b10] text-slate-100">
      {/* Left Sidebar (RiskLattice style) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[#1f2738] bg-[#0d111a] p-4 lg:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">SignalPulse</div>
              <div className="text-[11px] text-slate-400">Opportunity Intelligence</div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Decision Flow
            </div>
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition ${
                    active
                      ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                      : "text-slate-400 hover:bg-[#151b28] hover:text-slate-100"
                  }`}
                >
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-amber-400" : "text-slate-500"}`} />
                  <div>
                    <div className="text-xs font-semibold">{item.title}</div>
                    <div className="text-[11px] opacity-75">{item.sub}</div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Polite Crawl Guard Card (RiskLattice sidebar card style) */}
          <div className="rounded-2xl border border-[#1f2738] bg-[#121723] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              Polite Crawl Guard
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              24h cooldown • 12–15s domain delay • <code className="text-slate-300">robots.txt</code> + <code className="text-slate-300">ETag</code> active.
            </p>
            <button
              onClick={() => handleSync(false)}
              disabled={crawling}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
              {crawling ? "Syncing..." : "Sync Due Sources"}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#1f2738] bg-[#121723] p-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 font-medium text-slate-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Scoring Formula
          </div>
          <div className="mt-1 font-mono text-[11px] text-amber-300">
            S = Σ(Wᵢ · Rᵢ) / 5
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Pill Header (NeuroSphere style) */}
        <header className="sticky top-0 z-30 border-b border-[#1f2738] bg-[#090b10]/90 px-6 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 lg:hidden">
              <Radar className="h-5 w-5 text-amber-400" />
              <span className="text-sm font-bold text-white">SignalPulse</span>
            </div>

            <nav className="flex flex-wrap items-center gap-1 rounded-full border border-[#1f2738] bg-[#121723] p-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-amber-500 text-slate-950 font-semibold shadow-sm"
                        : "text-slate-300 hover:bg-[#1a2234] hover:text-white"
                    }`}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
                6 Sources • 24h Polite Mode
              </span>
              <button
                onClick={() => handleSync(false)}
                disabled={crawling}
                className="flex items-center gap-1.5 rounded-full border border-[#1f2738] bg-[#121723] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 lg:hidden"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
                Sync
              </button>
            </div>
          </div>

          {crawlMsg && (
            <div className="mx-auto mt-2 max-w-7xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
              {crawlMsg}
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
