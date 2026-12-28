"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ExternalLink,
  FileText,
  Globe,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { GetOverviewResponse, OpportunityItem, rpc } from "@/lib/rpc";
import { safeExternalUrl } from "@/lib/utils";
import type * as echarts from "echarts";

export default function OverviewDashboardPage() {
  const [overview, setOverview] = useState<GetOverviewResponse | null>(null);
  const [topOpp, setTopOpp] = useState<OpportunityItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.getOverview()
      .then((res) => setOverview(res))
      .catch((e) => setError(e instanceof Error ? e.message : "Backend not connected"));
    rpc.listOpportunities()
      .then((res) => {
        if (res.opportunities.length > 0) setTopOpp(res.opportunities[0]);
      })
      .catch(() => {});
  }, []);

  const hasTrends = (overview?.trends || []).length > 0;
  const hasSources = (overview?.source_breakdown || []).some((s) => s.count > 0);
  const hasIndustries = (overview?.industry_breakdown || []).some((i) => i.count > 0);

  const velocityOption: echarts.EChartsOption = useMemo(() => {
    const months = Array.from(new Set((overview?.trends || []).map((t) => t.month)));
    const totals = months.map((m) =>
      (overview?.trends || []).filter((t) => t.month === m).reduce((acc, t) => acc + t.count, 0)
    );
    return {
      tooltip: { trigger: "axis" },
      grid: { left: 36, right: 16, top: 18, bottom: 26 },
      xAxis: { type: "category", boundaryGap: false, data: months },
      yAxis: { type: "value", minInterval: 1 },
      series: [
        {
          name: "Reports",
          type: "line",
          smooth: 0.35,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { width: 2.5, color: "#ea580c" },
          itemStyle: { color: "#ea580c" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(234, 88, 12, 0.25)" },
                { offset: 1, color: "rgba(234, 88, 12, 0.0)" },
              ],
            },
          },
          data: totals,
        },
      ],
    };
  }, [overview]);

  const sourceBarOption: echarts.EChartsOption = useMemo(() => {
    const items = (overview?.source_breakdown || []).slice(0, 6);
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 125, right: 20, top: 10, bottom: 20 },
      xAxis: { type: "value", minInterval: 1 },
      yAxis: { type: "category", inverse: true, data: items.map((s) => s.name) },
      series: [
        {
          type: "bar",
          barMaxWidth: 18,
          data: items.map((s) => s.count),
          itemStyle: { color: "#ea580c", borderRadius: [0, 6, 6, 0] },
        },
      ],
    };
  }, [overview]);

  const industryDonutOption: echarts.EChartsOption = useMemo(() => {
    const items = overview?.industry_breakdown || [];
    return {
      tooltip: { trigger: "item" },
      legend: { orient: "vertical", right: 8, top: "center" },
      series: [
        {
          type: "pie",
          radius: ["54%", "78%"],
          center: ["34%", "50%"],
          padAngle: 3,
          itemStyle: { borderRadius: 6 },
          label: { show: false },
          data: items.map((i) => ({ name: i.name, value: i.count })),
        },
      ],
    };
  }, [overview]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Overview Dashboard</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Executive summary of collected research, regulatory alerts, and scored opportunities.
        </p>
      </div>

      {error && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              {error.includes("401")
                ? "Sign in to load live intelligence metrics from Neon."
                : `Backend offline (${error}). Start the Go server on port 8080 connected to Neon to load live metrics.`}
            </span>
            {error.includes("401") && (
              <Link href="/login" className={buttonVariants({ size: "xs" })}>
                Sign In →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Total Reports" value={overview?.kpis.total_documents ?? 0} icon={<FileText className="h-4 w-4 text-primary" />} pct={72} />
        <KpiCard label="Active Sources" value={overview?.kpis.active_sources ?? 0} icon={<Globe className="h-4 w-4 text-sky-500" />} pct={100} />
        <KpiCard label="Regulatory Alerts" value={overview?.kpis.regulatory_alerts ?? 0} icon={<ShieldAlert className="h-4 w-4 text-rose-500" />} pct={45} />
        <KpiCard label="Opportunities" value={overview?.kpis.active_opportunities ?? 0} icon={<Activity className="h-4 w-4 text-violet-500" />} pct={60} />
        <KpiCard label="Avg Score (S)" value={overview ? overview.kpis.avg_opportunity_score.toFixed(1) : "0.0"} icon={<TrendingUp className="h-4 w-4 text-emerald-500" />} pct={overview?.kpis.avg_opportunity_score ?? 0} />
      </div>

      {/* Main Velocity Chart + AI Insight Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-sm">Research Velocity Over Time</CardTitle>
            <CardDescription className="text-xs">
              Monthly publications ingested across monitored firms &amp; regulators
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EChartBox option={velocityOption} height={260} isEmpty={!hasTrends} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Sparkles className="h-4 w-4" /> AI Insight
            </CardTitle>
            {topOpp && <Badge variant="secondary">{topOpp.opportunity_score.toFixed(0)}/100</Badge>}
          </CardHeader>
          <CardContent className="pt-2">
            {topOpp ? (
              <div className="space-y-3">
                <div className="text-sm font-semibold">{topOpp.title}</div>
                <p className="text-xs leading-relaxed text-muted-foreground line-clamp-4">{topOpp.bottom_line}</p>
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>Opportunity Score</span>
                    <span className="font-semibold text-primary">{topOpp.opportunity_score.toFixed(1)}%</span>
                  </div>
                  <Progress value={topOpp.opportunity_score} />
                </div>
                <Link
                  href={`/opportunities/${topOpp.id}`}
                  className={buttonVariants({ size: "sm", className: "w-full" })}
                >
                  View Full Analysis →
                </Link>
              </div>
            ) : (
              <p className="py-6 text-xs text-muted-foreground">
                No scored opportunities yet. Sync sources to generate insights.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-sm">Reports by Source</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={sourceBarOption} height={220} isEmpty={!hasSources} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-sm">Documents by Industry</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={industryDonutOption} height={220} isEmpty={!hasIndustries} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">Recent Ingestions</CardTitle>
            <Link href="/research" className="text-xs text-primary hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent>
            <div className="space-y-2.5 text-xs">
              {(overview?.recent_documents || []).slice(0, 5).map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{d.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {d.source_name} • {d.published_at}
                    </div>
                  </div>
                  <a href={safeExternalUrl(d.url)} target="_blank" rel="noreferrer" aria-label={`Open ${d.title}`} className="shrink-0 text-primary hover:underline">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ))}
              {(overview?.recent_documents || []).length === 0 && (
                <div className="py-8 text-center text-muted-foreground">No reports ingested yet.</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  pct,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  pct: number;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription className="text-xs">{label}</CardDescription>
        {icon}
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="text-2xl font-bold">{value}</div>
        <Progress value={Math.min(100, Math.max(0, pct))} className="h-1.5" />
      </CardContent>
    </Card>
  );
}
