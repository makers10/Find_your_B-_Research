"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Compass, Database, Flame, Layers } from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    title: "Research & Trends",
    sub: "What is happening?",
    icon: BookOpen,
  },
  {
    href: "/problems",
    title: "Pain Points & Costs",
    sub: "What problems matter?",
    icon: Flame,
  },
  {
    href: "/opportunities",
    title: "Opportunities",
    sub: "What should I pursue?",
    icon: Compass,
  },
  {
    href: "/sources",
    title: "Sources & Scoring",
    sub: "Crawlers & S formula",
    icon: Database,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-[#090b10] text-slate-100">
      {/* Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1f2738] bg-[#0d111a] p-4 lg:flex">
        <div className="flex items-center gap-3 px-2 pb-6 pt-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">B$ Research</div>
            <div className="text-[11px] text-slate-400">Opportunity Intelligence</div>
          </div>
        </div>

        <nav className="space-y-1.5">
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
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Nav */}
        <header className="sticky top-0 z-30 border-b border-[#1f2738] bg-[#090b10]/90 px-6 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-amber-400" />
              <span className="text-sm font-bold text-white">B$ Research</span>
            </div>
            <nav className="flex flex-wrap items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      active ? "bg-amber-500 text-slate-950" : "text-slate-300"
                    }`}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
