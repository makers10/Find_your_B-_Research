"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Calendar, ExternalLink, FileWarning, Globe, Scale } from "lucide-react";
import { EChartBox } from "@/components/EChartBox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PainPointItem, rpc } from "@/lib/rpc";
import { safeExternalUrl } from "@/lib/utils";
import type * as echarts from "echarts";

export default function RegulatoryIntelligencePage() {
  const [items, setItems] = useState<PainPointItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    rpc.listPainPoints()
      .then((res) => {
        setItems(res.pain_points.filter((p) => p.regulatory_trigger || p.urgency_level === "critical"));
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Backend offline"));
  }, []);

  const agencyDonutOption: echarts.EChartsOption = useMemo(() => {
    const counts: Record<string, number> = {};
    items.forEach((i) => {
      counts[i.source_name] = (counts[i.source_name] || 0) + 1;
    });
    const data = Object.entries(counts).map(([name, value]) => ({ name, value }));
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "item" },
      legend: { orient: "vertical", right: 12, top: "center", textStyle: { fontSize: 11 } },
      series: [
        {
          type: "pie",
          radius: ["54%", "80%"],
          center: ["34%", "50%"],
          label: { show: false },
          data: data.length ? data : [{ name: "No Data", value: 0 }],
        },
      ],
    };
  }, [items]);

  const timelineOption: echarts.EChartsOption = useMemo(() => {
    const byDate: Record<string, number> = {};
    items.forEach((i) => {
      byDate[i.created_at] = (byDate[i.created_at] || 0) + 1;
    });
    const dates = Object.keys(byDate).sort();
    return {
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      grid: { left: 36, right: 16, top: 18, bottom: 26 },
      xAxis: { type: "category", data: dates.length ? dates : ["No Data"], axisLabel: { fontSize: 11 } },
      yAxis: { type: "value", splitLine: { lineStyle: { type: "dashed" } }, axisLabel: { fontSize: 11 } },
      series: [
        {
          type: "line",
          smooth: true,
          lineStyle: { width: 2.5, color: "#10b981" },
          itemStyle: { color: "#10b981" },
          areaStyle: { color: "rgba(16, 185, 129, 0.18)" },
          data: dates.length ? dates.map((d) => byDate[d]) : [0],
        },
      ],
    };
  }, [items]);

  const deadlines = items.filter((i) => i.regulatory_deadline).length;
  const jurisdictions = new Set(items.map((i) => i.regulatory_jurisdiction).filter(Boolean)).size;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Regulatory Intelligence</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Compliance obligations, agency circulars (RBI, SEBI, MeitY), and enforcement deadlines.
        </p>
      </div>

      {error && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error.includes("401") ? "Sign in to view regulatory alerts." : `Backend offline (${error}).`}</span>
            {error.includes("401") && (
              <Link href="/login" className={buttonVariants({ size: "xs" })}>
                Sign In →
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RegKpi label="Regulatory Signals" value={items.length} icon={<Scale className="h-4 w-4 text-emerald-500" />} />
        <RegKpi label="Critical Triggers" value={items.filter((i) => i.urgency_level === "critical").length} icon={<FileWarning className="h-4 w-4 text-rose-500" />} />
        <RegKpi label="Upcoming Deadlines" value={deadlines} icon={<Calendar className="h-4 w-4 text-primary" />} />
        <RegKpi label="Jurisdictions" value={jurisdictions} icon={<Globe className="h-4 w-4 text-sky-500" />} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Changes by Agency / Source</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={agencyDonutOption} height={240} isEmpty={items.length === 0} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Regulatory Signals Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            <EChartBox option={timelineOption} height={240} isEmpty={items.length === 0} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recent Regulatory Triggers</CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No regulatory triggers collected yet.</div>
          ) : (
            <div className="divide-y divide-border">
              {items.map((it) => (
                <div key={it.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold">{it.regulatory_trigger || it.pain_point}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <Badge variant="secondary">{it.source_name}</Badge>
                      {it.regulatory_jurisdiction && <span>{it.regulatory_jurisdiction}</span>}
                      {it.regulatory_deadline && <Badge variant="outline">Deadline: {it.regulatory_deadline}</Badge>}
                    </div>
                  </div>
                  <a href={safeExternalUrl(it.document_url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    Read Circular <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RegKpi({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription className="text-xs">{label}</CardDescription>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}
