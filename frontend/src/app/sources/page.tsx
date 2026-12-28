"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AuthUser, getStoredUser, rpc, SourceStatusItem } from "@/lib/rpc";

const WEIGHTS = [
  { factor: "Pain Severity (R1)", weight: 25, desc: "Quantified financial loss or operational breakdown" },
  { factor: "Market Demand (R2)", weight: 20, desc: "Recurring mentions across independent publishers" },
  { factor: "Willingness to Pay (R3)", weight: 20, desc: "Clear budget owner (CFO, CISO, CCO)" },
  { factor: "Regulatory Urgency (R4)", weight: 15, desc: "Mandatory legal deadlines or penalty exposure" },
  { factor: "Competition Gap (R5)", weight: 10, desc: "Current tools cited as missing or failing" },
  { factor: "Feasibility (R6)", weight: 10, desc: "Buildable as a focused software or service wedge" },
];

export default function SourcesAndScoringPage() {
  const [sources, setSources] = useState<SourceStatusItem[]>([]);
  const [crawling, setCrawling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  function loadSources() {
    rpc.listSources()
      .then((res) => setSources(res.sources))
      .catch((e) => setStatusMsg(e instanceof Error ? e.message : "Sign in to view live source status."));
  }

  useEffect(() => {
    setUser(getStoredUser());
    loadSources();
  }, []);

  async function handleSync(force = false) {
    setCrawling(true);
    setStatusMsg(null);
    try {
      const res = await rpc.triggerCrawl(force);
      setStatusMsg(res.message);
      setTimeout(loadSources, 2500);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Sync failed — sign in as Admin to run live crawls.");
    } finally {
      setCrawling(false);
    }
  }

  const isAdmin = user?.role === "admin";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Sources, Crawl Policies &amp; Scoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live monitored publishers, rate-limit safeguards, crawl history, and opportunity scoring formula.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadSources}>
            Refresh
          </Button>
          <Button
            onClick={() => handleSync(false)}
            disabled={crawling || !isAdmin}
            title={!isAdmin ? "Admin role required to trigger crawls" : undefined}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
            {crawling ? "Starting..." : isAdmin ? "Sync Due Sources" : "Admin Required to Sync"}
          </Button>
        </div>
      </div>

      {statusMsg && (
        <Alert>
          <AlertDescription className="text-xs">{statusMsg}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs text-emerald-500">
              <ShieldCheck className="h-4 w-4" /> robots.txt &amp; HTTP 403/429
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Checks robots.txt before every fetch (cached per domain), honors Retry-After on HTTP 429, and stops immediately on HTTP 403.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs text-primary">
              <Clock className="h-4 w-4" /> 1-Week Cooldown &amp; 12–15s Delay
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Each source is checked once every 7 days (168h) with a 12–15s delay between requests to the same domain and a 6-month lookback window.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs text-sky-500">
              <CheckCircle2 className="h-4 w-4" /> ETag &amp; Last-Modified
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sends conditional HTTP headers so unchanged feeds return 304 Not Modified without re-downloading.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monitored Sources &amp; Live Crawl Status</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Publisher</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Interval</TableHead>
                <TableHead>Last Crawled</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sources.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No live source data loaded yet. Sign in and ensure the Go backend is running.
                  </TableCell>
                </TableRow>
              ) : (
                sources.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      <div>{s.name}</div>
                      <div className="text-[11px] text-muted-foreground">{s.domain}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.source_type}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{s.fetch_mode.toUpperCase()}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{s.crawl_interval_hours}h</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.last_crawled_at || "Never"}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <Badge
                          variant={
                            s.blocked_reason || s.last_status === "failed" || s.last_status === "forbidden"
                              ? "destructive"
                              : s.last_status === "success" || s.last_status === "not_modified"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {s.blocked_reason ? "blocked (403)" : s.last_status}
                          {s.last_http_status > 0 ? ` (${s.last_http_status})` : ""}
                        </Badge>
                        {(s.last_error || s.blocked_reason) && (
                          <div className="max-w-xs truncate text-[10px] text-destructive" title={s.blocked_reason || s.last_error}>
                            {s.blocked_reason || s.last_error}
                          </div>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Opportunity Scoring Model</CardTitle>
            <CardDescription className="text-xs">
              Each factor Rᵢ is rated 0–5 and combined into a 0–100 score.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs text-primary">
            S = Σ(Wᵢ · Rᵢ) / 5
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {WEIGHTS.map((w) => (
              <div key={w.factor} className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{w.factor}</span>
                  <Badge variant="secondary">W = {w.weight}</Badge>
                </div>
                <p className="mt-1 text-muted-foreground">{w.desc}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
