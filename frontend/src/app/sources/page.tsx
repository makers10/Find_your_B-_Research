"use client";

import { useState } from "react";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { rpc } from "@/lib/rpc";

const SOURCES = [
  { name: "RBI Notifications", type: "Regulator", mode: "RSS", domain: "www.rbi.org.in", interval: "24h" },
  { name: "SEBI Circulars", type: "Regulator", mode: "RSS", domain: "www.sebi.gov.in", interval: "24h" },
  { name: "MeitY / PIB Releases", type: "Regulator", mode: "RSS", domain: "pib.gov.in", interval: "24h" },
  { name: "McKinsey Insights", type: "Consulting", mode: "RSS", domain: "www.mckinsey.com", interval: "24h" },
  { name: "BCG Insights", type: "Consulting", mode: "HTML", domain: "www.bcg.com", interval: "24h" },
  { name: "Capgemini Research", type: "Consulting", mode: "HTML", domain: "www.capgemini.com", interval: "24h" },
];

const WEIGHTS = [
  { factor: "Pain Severity (R1)", weight: 25, desc: "Quantified financial loss or operational breakdown" },
  { factor: "Market Demand (R2)", weight: 20, desc: "Recurring mentions across independent publishers" },
  { factor: "Willingness to Pay (R3)", weight: 20, desc: "Clear budget owner (CFO, CISO, CCO)" },
  { factor: "Regulatory Urgency (R4)", weight: 15, desc: "Mandatory legal deadlines or penalty exposure" },
  { factor: "Competition Gap (R5)", weight: 10, desc: "Current tools cited as missing or failing" },
  { factor: "Feasibility (R6)", weight: 10, desc: "Buildable as a focused software or service wedge" },
];

export default function SourcesAndScoringPage() {
  const [crawling, setCrawling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleSync(force = false) {
    setCrawling(true);
    setStatusMsg(null);
    try {
      const res = await rpc.triggerCrawl(force);
      setStatusMsg(`${res.message} — ${res.new_documents} new reports, ${res.new_pain_points} new signals.`);
    } catch {
      setStatusMsg("Go backend is not reachable on port 8080. Start it with Neon DATABASE_URL to run live crawls.");
    } finally {
      setCrawling(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Sources, Crawl Policies &amp; Scoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage monitored publishers, rate-limit safeguards, and the opportunity scoring formula.
          </p>
        </div>

        <Button onClick={() => handleSync(false)} disabled={crawling}>
          <RefreshCw className={`h-3.5 w-3.5 ${crawling ? "animate-spin" : ""}`} />
          {crawling ? "Syncing..." : "Sync Due Sources"}
        </Button>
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
            Checks robots.txt before every fetch, honors Retry-After on HTTP 429, and stops immediately on HTTP 403.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs text-primary">
              <Clock className="h-4 w-4" /> 24h Cooldown &amp; 12–15s Delay
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Each source is checked once every 24h (configurable to 6h) with 12–15s delay between requests to the same domain.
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
          <CardTitle className="text-base">Monitored Sources</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Publisher</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Domain</TableHead>
                <TableHead>Interval</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SOURCES.map((s) => (
                <TableRow key={s.name}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-muted-foreground">{s.type}</TableCell>
                  <TableCell><Badge variant="outline">{s.mode}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{s.domain}</TableCell>
                  <TableCell><Badge variant="secondary">{s.interval}</Badge></TableCell>
                </TableRow>
              ))}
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
