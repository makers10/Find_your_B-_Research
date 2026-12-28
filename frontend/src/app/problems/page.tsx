"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Quote, Search } from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CostCenterStat, PainPointItem, rpc } from "@/lib/rpc";
import { safeExternalUrl } from "@/lib/utils";
import type * as echarts from "echarts";

export default function PainPointExplorerPage() {
  const [painPoints, setPainPoints] = useState<PainPointItem[]>([]);
  const [stats, setStats] = useState<CostCenterStat[]>([]);
  const [urgency, setUrgency] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PainPointItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.listPainPoints({ urgency_level: urgency, search })
      .then((res) => {
        setPainPoints(res.pain_points);
        setStats(res.cost_center_stats);
        setError(null);
        if (res.pain_points.length > 0) setSelected((p) => p ?? res.pain_points[0]);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend offline"));
  }, [urgency, search]);

  const donutOption: echarts.EChartsOption = useMemo(() => {
    const top = stats.slice(0, 5);
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "item" },
      legend: { orient: "vertical", right: 8, top: "center", textStyle: { fontSize: 11 } },
      series: [
        {
          type: "pie",
          radius: ["52%", "78%"],
          center: ["34%", "50%"],
          label: { show: false },
          data: top.length ? top.map((s) => ({ name: s.cost_center, value: s.current_count })) : [{ name: "No Data", value: 0 }],
        },
      ],
    };
  }, [stats]);

  const severityBarOption: echarts.EChartsOption = useMemo(() => {
    const low = painPoints.filter((p) => p.urgency_level === "low").length;
    const watch = painPoints.filter((p) => p.urgency_level === "watch").length;
    const crit = painPoints.filter((p) => p.urgency_level === "critical").length;
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 36, right: 16, top: 16, bottom: 26 },
      xAxis: { type: "category", data: ["Low", "Watch", "Critical"], axisLabel: { fontSize: 11 } },
      yAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } }, axisLabel: { fontSize: 11 } },
      series: [
        {
          type: "bar",
          barWidth: 36,
          data: [
            { value: low, itemStyle: { color: "#10b981", borderRadius: [6, 6, 0, 0] } },
            { value: watch, itemStyle: { color: "#f59e0b", borderRadius: [6, 6, 0, 0] } },
            { value: crit, itemStyle: { color: "#ef4444", borderRadius: [6, 6, 0, 0] } },
          ],
        },
      ],
    };
  }, [painPoints]);

  const maxCount = Math.max(...stats.map((s) => s.current_count), 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pain Point Explorer</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Extracted operational bottlenecks, cost centers, and verbatim evidence quotes.
        </p>
      </div>

      {error && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error.includes("401") ? "Sign in to view extracted pain points." : `Backend offline (${error}).`}</span>
            {error.includes("401") && (
              <Link href="/login" className={buttonVariants({ size: "xs" })}>
                Sign In →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm">Cost Center Volume (Last 30 Days)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {stats.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">No cost-center signals yet.</div>
            ) : (
              stats.slice(0, 5).map((s) => (
                <div key={s.cost_center} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span>{s.cost_center}</span>
                    <span className="font-semibold text-primary">{s.current_count} signals</span>
                  </div>
                  <Progress value={(s.current_count / maxCount) * 100} className="h-2" />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-sm">Cost Center Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={donutOption} height={220} isEmpty={stats.length === 0} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-sm">Pain Points by Severity</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={severityBarOption} height={220} isEmpty={painPoints.length === 0} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-sm">Selected Evidence Quote</CardTitle>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Select a row below to inspect its supporting quote.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-border bg-muted/40 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-primary">
                    <Quote className="h-3.5 w-3.5" /> {selected.claim_type} • {selected.page_section || "Excerpt"}
                  </div>
                  <p className="mt-2 italic leading-relaxed">&ldquo;{selected.evidence_quote}&rdquo;</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                  <span>
                    Buyer: <strong className="text-foreground">{selected.buyer_persona}</strong>
                  </span>
                  <a href={safeExternalUrl(selected.document_url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    {selected.document_title} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {selected.active_organizations && selected.active_organizations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-muted-foreground">Active Orgs / Startups:</span>
                    {selected.active_organizations.map((org) => (
                      <Badge key={org} variant="outline">{org}</Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-sm">Extracted Pain Points</CardTitle>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search pain point..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              aria-label="Filter by urgency level"
              className="h-8 rounded-md border border-input bg-background px-3 text-xs focus:border-primary focus:outline-none"
            >
              <option value="">All Urgency</option>
              <option value="critical">Critical</option>
              <option value="watch">Watch</option>
              <option value="low">Low</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pain Point</TableHead>
                <TableHead>Cost Center</TableHead>
                <TableHead>Buyer</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {painPoints.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No pain points extracted yet.
                  </TableCell>
                </TableRow>
              ) : (
                painPoints.map((pp) => (
                  <TableRow
                    key={pp.id}
                    tabIndex={0}
                    onClick={() => setSelected(pp)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(pp);
                      }
                    }}
                    className={`cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50 ${selected?.id === pp.id ? "bg-accent" : ""}`}
                  >
                    <TableCell className="max-w-md font-medium">{pp.pain_point}</TableCell>
                    <TableCell className="text-muted-foreground">{pp.cost_center}</TableCell>
                    <TableCell className="text-muted-foreground">{pp.buyer_persona}</TableCell>
                    <TableCell>
                      <Badge variant={pp.urgency_level === "critical" ? "destructive" : "secondary"}>
                        {pp.urgency_level}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{pp.source_name}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
