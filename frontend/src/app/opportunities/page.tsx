"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Download, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OpportunityItem, rpc } from "@/lib/rpc";

export default function OpportunityDiscoveryPage() {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [minScore, setMinScore] = useState(0);
  const [exporting, setExporting] = useState(false);

  async function handleExportDigest() {
    setExporting(true);
    try {
      const res = await rpc.getWeeklyDigest();
      const blob = new Blob([res.markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `weekly-digest-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore if offline/unauthenticated
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    rpc.listOpportunities({ min_score: minScore })
      .then((res) => setOpportunities(res.opportunities))
      .catch(() => {});
  }, [minScore]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">What should I pursue? — Ranked Opportunities</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Scored via S = Σ(Wᵢ · Rᵢ) / 5 across Pain Severity, Market Demand, Willingness to Pay, Regulatory Urgency, Competition Gap, and Feasibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportDigest} disabled={exporting}>
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Weekly Digest (.md)"}
          </Button>
          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            aria-label="Filter opportunities by minimum score"
            className="h-9 rounded-md border border-input bg-card px-3 text-xs focus:border-primary focus:outline-none"
          >
            <option value={0}>All Scores (0+)</option>
            <option value={60}>Strong (60+)</option>
            <option value={80}>Elite (80+)</option>
          </select>
        </div>
      </div>

      {opportunities.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center text-sm text-muted-foreground">
            No scored opportunities yet. Once reports are analyzed by OpenRouter, ranked opportunities appear here.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {opportunities.map((opp) => {
            const tier =
              opp.opportunity_score >= 85
                ? { label: "ELITE", variant: "default" as const }
                : opp.opportunity_score >= 65
                ? { label: "STRONG", variant: "secondary" as const }
                : { label: "WATCH", variant: "outline" as const };

            return (
              <Link key={opp.id} href={`/opportunities/${opp.id}`} className="group block">
                <Card className="h-full transition hover:border-primary/50">
                  <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={tier.variant}>{tier.label}</Badge>
                        <span className="text-xs text-muted-foreground">{opp.industry}</span>
                      </div>
                      <CardTitle className="mt-2 text-base group-hover:text-primary">
                        {opp.title}
                      </CardTitle>
                    </div>

                    <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border-2 border-primary/60 bg-primary/10">
                      <span className="text-lg font-bold leading-none text-primary">
                        {Math.round(opp.opportunity_score)}
                      </span>
                      <span className="text-[9px] text-muted-foreground">/100</span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <CardDescription className="line-clamp-2 text-xs leading-relaxed">
                      {opp.summary}
                    </CardDescription>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5 text-sky-500" /> {opp.source_count} sources
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />{" "}
                          {opp.evidence_confidence.replace("_", " ")}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-medium text-primary">
                        View Memo <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
