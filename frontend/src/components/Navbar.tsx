"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Radar, RefreshCw, Flame, Compass, BookOpen } from "lucide-react";
import { rpc } from "@/lib/rpc";

const NAV_ITEMS = [
  { href: "/", label: "What is happening?", sub: "Research & Trends", icon: BookOpen },
  { href: "/problems", label: "What problems matter?", sub: "Pain Points & Costs", icon: Flame },
  { href: "/opportunities", label: "What should I pursue?", sub: "Opportunity Discovery", icon: Compass },
];

export function Navbar() {
  const pathname = usePathname();
  const [crawling, setCrawling] = useState(false);
  const [crawlMsg, setCrawlMsg] = useState<string | null>(null);

  async function handleSync(force = false) {
    setCrawling(true);
    setCrawlMsg(null);
    try {
      const res = await rpc.triggerCrawl(force);
      setCrawlMsg(`${res.message} (${res.new_documents} docs, ${res.new_pain_points} signals)`);
    } catch (e) {
      setCrawlMsg(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setCrawling(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#222b3d] bg-[#0b0e14]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">SignalPulse Intel</div>
            <div className="text-xs text-slate-400">Research &amp; Regulatory Opportunity Engine</div>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5 rounded-full border border-[#222b3d] bg-[#121722] p-1">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-[#1a2232] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSync(false)}
            disabled={crawling}
            title="Checks only sources past their 6h/24h cooldown"
            className="flex items-center gap-1.5 rounded-lg border border-[#222b3d] bg-[#121722] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
            {crawling ? "Syncing..." : "Sync Due Sources"}
          </button>
        </div>
      </div>
      {crawlMsg && (
        <div className="border-t border-[#222b3d] bg-[#121722] px-6 py-1.5 text-center text-xs text-amber-300">
          {crawlMsg}
        </div>
      )}
    </header>
  );
}
