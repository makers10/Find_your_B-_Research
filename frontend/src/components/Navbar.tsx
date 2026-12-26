"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Database,
  Flame,
  GitFork,
  Moon,
  Scale,
  Search,
  Sliders,
  Sun,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

const NAV_GROUPS = [
  {
    group: "INTELLIGENCE",
    items: [
      { href: "/", title: "Overview Dashboard", icon: Activity },
      { href: "/research", title: "Research Monitor", icon: BookOpen },
      { href: "/regulatory", title: "Regulatory Intel", icon: Scale },
    ],
  },
  {
    group: "ANALYSIS",
    items: [
      { href: "/problems", title: "Pain Point Explorer", icon: Flame },
      { href: "/cross-source", title: "Cross-Source Graph", icon: GitFork },
    ],
  },
  {
    group: "OPPORTUNITY",
    items: [
      { href: "/opportunities", title: "Opportunity Radar", icon: Compass },
      { href: "/market", title: "Competitor & Market", icon: BarChart3 },
      { href: "/validation", title: "Validation & Builder", icon: Sliders },
    ],
  },
  {
    group: "SYSTEM",
    items: [{ href: "/sources", title: "Sources & Scoring", icon: Database }],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [quickQuery, setQuickQuery] = useState("");
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // ignore storage restrictions
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    router.push(`/research?q=${encodeURIComponent(quickQuery.trim())}`);
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground lg:flex">
        <div className="px-2 pb-4 pt-1">
          <Link
            href="/"
            className="flex w-full items-center justify-center rounded-xl bg-white p-3 shadow-sm ring-1 ring-border"
          >
            <img
              src="/logo.png"
              alt="Find your Billion$ Research"
              className="h-auto w-full max-w-[190px] object-contain"
            />
          </Link>
        </div>

        <Separator className="mb-4" />

        <nav className="flex-1 space-y-5 overflow-y-auto pr-1" aria-label="Main navigation">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group}>
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {grp.group}
              </div>
              <div className="space-y-0.5">
                {grp.items.map((item) => {
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? "border-l-2 border-primary bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
                      <span>{item.title}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-6 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="flex items-center gap-2 lg:hidden">
              <Link href="/" className="rounded-lg bg-white/95 p-1">
                <img
                  src="/logo.png"
                  alt="Find your Billion$ Research"
                  className="h-8 w-auto object-contain"
                />
              </Link>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search reports, regulations, or pain points..."
                className="h-8 pl-9 pr-12 text-xs"
              />
              <span className="absolute right-2.5 top-1.5 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                ⌘K
              </span>
            </form>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{isDark ? "Light" : "Dark"}</span>
              </Button>

              <Link href="/sources" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Sources &amp; Sync
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
