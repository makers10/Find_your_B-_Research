"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Database,
  Flame,
  GitFork,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Scale,
  Search,
  Sliders,
  Sun,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { AuthUser, clearAuthSession, getStoredUser } from "@/lib/rpc";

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const syncUser = () => setUser(getStoredUser());
    syncUser();
    window.addEventListener("auth-changed", syncUser);
    return () => window.removeEventListener("auth-changed", syncUser);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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

  function renderNavLinks() {
    return (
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
                    aria-current={active ? "page" : undefined}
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
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      {/* Desktop Left Sidebar */}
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
        {renderNavLinks()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground shadow-xl">
            <div className="flex items-center justify-between pb-3">
              <Link href="/" className="rounded-lg bg-white p-1.5">
                <img src="/logo.png" alt="Find your Billion$ Research" className="h-9 w-auto object-contain" />
              </Link>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close navigation menu">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <Separator className="mb-4" />
            {renderNavLinks()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-2 lg:hidden">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
              >
                <Menu className="h-4 w-4" />
              </Button>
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
                ref={searchInputRef}
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search reports, regulations, or pain points..."
                aria-label="Global search"
                className="h-8 pl-9 pr-12 text-xs"
              />
              <span className="pointer-events-none absolute right-2.5 top-1.5 hidden rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline-block">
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
                <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>
              </Button>

              <Link href="/sources" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Sources &amp; Sync
              </Link>

              {user ? (
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary" className="hidden sm:inline-flex">
                    {user.name} ({user.role})
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      clearAuthSession();
                      router.push("/login");
                    }}
                    aria-label="Sign out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <Link href="/login" className={buttonVariants({ size: "sm" })}>
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign In</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
